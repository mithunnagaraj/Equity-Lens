import test from 'node:test';import assert from 'node:assert/strict';
import {POST} from '../app/api/research/route.js';
import {defaultAssumptions} from '@equitylens/research-engine/single';
import {directory,submissions,companyFacts} from './fixtures/annual.mjs';
Object.assign(process.env,{NEXT_PUBLIC_SUPABASE_URL:'https://auth.example',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'fake-publishable-key',EQUITYLENS_SEC_CONTACT:'test@example.com'});
const origin='http://localhost:3000',token='a'.repeat(30),key='fake-research-provider-key';
const payload={ticker:'TEST',assumptions:defaultAssumptions};
const req=(body=payload,headers={})=>new Request(origin+'/api/research',{method:'POST',headers:{origin,authorization:'Bearer '+token,'content-type':'application/json',...headers},body:JSON.stringify(body)});
test('reject unauthorized requests, invalid assumptions and missing billing consent before network',async t=>{
 t.mock.method(globalThis,'fetch',async()=>assert.fail('unexpected network'));
 assert.equal((await POST(req(payload,{authorization:''}))).status,401);
 assert.equal((await POST(req(payload,{origin:'https://other.example'}))).status,403);
 assert.equal((await POST(req({...payload,ticker:'../bad'}))).status,400);
 assert.equal((await POST(req({...payload,provider:'openai',model:'m',apiKey:key}))).status,400);
 assert.equal((await POST(req({...payload,assumptions:{horizon:0}}))).status,400);
});
test('verified session and quota enforced, deterministic report survives invalid AI output',async t=>{
 let confirmed=false,active=false,quota=false,providerCalls=0;
 t.mock.method(globalThis,'fetch',async(input,opts)=>{
  const u=new URL(input);
  if(u.pathname==='/auth/v1/user')return Response.json({id:'8b612424-a24b-4a60-9c1b-cf22e4f5e55d',email_confirmed_at:confirmed?'2026-12-06':null});
  if(u.pathname.endsWith('/rpc/check_byok_session'))return Response.json(active);
  if(u.pathname.endsWith('/rpc/consume_byok_quota'))return Response.json(quota);
  assert.ok(confirmed&&active&&quota);
  if(u.hostname.endsWith('sec.gov'))return Response.json(u.pathname.includes('company_tickers_exchange')?directory:u.pathname.includes('/submissions/')?submissions:companyFacts);
  providerCalls++;assert.equal(u.hostname,'api.openai.com');assert.equal(new Headers(opts.headers).get('authorization'),'Bearer '+key);
  return Response.json({choices:[{message:{content:'unstructured unsupported result'}}]});
 });
 assert.equal((await POST(req())).status,401);confirmed=true;
 assert.equal((await POST(req())).status,401);active=true;
 assert.equal((await POST(req())).status,429);quota=true;
 const result=await POST(req());assert.equal(result.status,200);const b=await result.json();assert.equal(b.report.analysis.status,'not_requested');assert.equal(b.report.packet.security.symbol,'TEST');assert.equal(providerCalls,0);
 const ai=await POST(req({...payload,provider:'openai',model:'test-model',apiKey:key,consent:true}));assert.equal(ai.status,200);const raw=await ai.text();assert.ok(!raw.includes(key));assert.equal(JSON.parse(raw).report.analysis.status,'unavailable');assert.equal(providerCalls,1);
});
