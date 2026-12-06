import test from 'node:test';import assert from 'node:assert/strict';
import {POST} from '../app/api/research/compare/route.js';
import {defaultAssumptions} from '@equitylens/research-engine/single';
import {directory,submissions,companyFacts} from './fixtures/annual.mjs';
import {fixtureReport,validOutput,keyA,keyB} from './fixtures/comparison.mjs';
Object.assign(process.env,{NEXT_PUBLIC_SUPABASE_URL:'https://auth.example',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'fake-publishable-key',EQUITYLENS_SEC_CONTACT:'test@example.com'});
const origin='http://localhost:3000',token='a'.repeat(30),uid='8b612424-a24b-4a60-9c1b-cf22e4f5e55d';
const models=[{provider:'gemini',model:'test-gemini',useSaved:false,apiKey:keyA},{provider:'openai',model:'test-openai',useSaved:false,apiKey:keyB}];
const payload={ticker:'TEST',assumptions:defaultAssumptions,models,consent:true};
const req=(body=payload,headers={})=>new Request(origin+'/api/research/compare',{method:'POST',headers:{origin,authorization:'Bearer '+token,'content-type':'application/json',...headers},body:JSON.stringify(body)});
test('reject unauthorized, cross-origin, duplicate and unconsented comparisons before network',async t=>{
 t.mock.method(globalThis,'fetch',async()=>assert.fail('unexpected network'));
 for(const [body,headers,status] of [[payload,{authorization:''},401],[payload,{origin:'https://other.example'},403],[{...payload,consent:false},{},400],[{...payload,models:[models[0],models[0]]},{},400],[{...payload,models:[models[0]]},{},400],[{...payload,ticker:'../bad'},{},400]])assert.equal((await POST(req(body,headers))).status,status);
});
test('session and quotas gate parallel calls, identical evidence, partial failure and quota skip',async t=>{
 let verified=false,active=false,budget=0,checks=0,providerCalls=[],failOpenAI=false;
 t.mock.method(globalThis,'fetch',async(input,opts)=>{
  const u=new URL(input);
  if(u.pathname==='/auth/v1/user')return Response.json({id:uid,email_confirmed_at:verified?'2026-12-06':null});
  if(u.pathname.endsWith('/rpc/check_byok_session')){checks++;return Response.json(active);}
  if(u.pathname.endsWith('/rpc/consume_byok_quota'))return Response.json(budget>0?!!budget--:false);
  assert.ok(verified&&active);
  if(u.hostname.endsWith('sec.gov'))return Response.json(u.pathname.includes('company_tickers_exchange')?directory:u.pathname.includes('/submissions/')?submissions:companyFacts);
  const p=JSON.parse(opts.body),h=new Headers(opts.headers);
  const gemini=u.hostname==='generativelanguage.googleapis.com';
  assert.equal(h.get(gemini?'x-goog-api-key':'authorization'),gemini?keyA:'Bearer '+keyB);
  providerCalls.push({provider:gemini?'gemini':'openai',prompt:gemini?p.contents[0].parts[0].text:p.messages[1].content,system:gemini?p.systemInstruction.parts[0].text:p.messages[0].content});
  if(!gemini&&failOpenAI)return new Response('provider quota', {status:429});
  const output=JSON.stringify(validOutput(fixtureReport(),gemini?'favorable':'unfavorable'));
  return Response.json(gemini?{candidates:[{content:{parts:[{text:output}]}}]}:{choices:[{message:{content:output}}]});
 });
 assert.equal((await POST(req())).status,401);verified=true;
 assert.equal((await POST(req())).status,401);active=true;
 assert.equal((await POST(req())).status,429);assert.equal(providerCalls.length,0);
 budget=2;const both=await POST(req());assert.equal(both.status,200);assert.equal(both.headers.get('cache-control'),'no-store');const raw=await both.text();assert.ok(!raw.includes(keyA)&&!raw.includes(keyB));const report=JSON.parse(raw).report;
 assert.equal(report.comparison.summary.completed,2);assert.equal(report.comparison.summary.opposing,report.metrics.length);assert.equal(providerCalls.length,2);assert.equal(providerCalls[0].prompt,providerCalls[1].prompt);assert.equal(providerCalls[0].system,providerCalls[1].system);assert.equal(budget,0);assert.ok(checks>=2);
 budget=1;providerCalls=[];const limited=await POST(req());assert.equal(limited.status,200);const q=(await limited.json()).report.comparison.summary;assert.equal(q.completed,1);assert.equal(q.skipped,1);assert.equal(providerCalls.length,1);assert.equal(q.aligned,0);
 budget=2;providerCalls=[];failOpenAI=true;const failed=await POST(req());assert.equal(failed.status,200);const partial=(await failed.json()).report;assert.equal(partial.comparison.summary.completed,1);assert.equal(partial.comparison.summary.failed,1);assert.equal(partial.metrics.find(m=>m.id==='M5').value,200);
});
test('saved credential selection fails closed without server configuration and makes no provider calls',async t=>{
 const old=process.env.SUPABASE_SERVICE_ROLE_KEY;delete process.env.SUPABASE_SERVICE_ROLE_KEY;
 try{
 t.mock.method(globalThis,'fetch',async(input)=>{const u=new URL(input);if(u.pathname==='/auth/v1/user')return Response.json({id:uid,email_confirmed_at:'2026-12-06'});if(u.pathname.endsWith('/rpc/check_byok_session'))return Response.json(true);assert.fail('unexpected request');});
 const saved={provider:'gemini',model:'test-gemini',useSaved:true};assert.equal((await POST(req({...payload,models:[saved,models[1]]}))).status,422);
 }finally{if(old!==undefined)process.env.SUPABASE_SERVICE_ROLE_KEY=old;}
});
