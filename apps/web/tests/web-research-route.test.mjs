import test from 'node:test';import assert from 'node:assert/strict';
import {webResearchOpenAI} from '@equitylens/ai-engine/web-research';
import {POST} from '../app/api/research/web/route.js';
import {seal,loadKeyring} from '../lib/credential-vault.mjs';
const key='sk-proj-synthetic-test-key',model='test-model',url='https://example.com/quote';
const today=new Date().toISOString().slice(0,10),payload={version:1,symbol:'TEST',exchange:'Nasdaq',currency:'USD',asOf:today,quote:{price:30,asOf:today,url},observations:[],forward:[]};
const result=(raw=JSON.stringify(payload),sources=[url])=>({status:'completed',output:[{type:'web_search_call',status:'completed',action:{sources:sources.map(url=>({url}))}},{type:'message',role:'assistant',content:[{type:'output_text',text:raw,annotations:[]}]}]});
test('OpenAI Responses requests web search explicitly with bounded tools, token cap, no storage and fixed origin',async()=>{
 const r=await webResearchOpenAI(key,model,'Research TEST',async(u,init)=>{
  assert.equal(u,'https://api.openai.com/v1/responses');assert.equal(init.headers.Authorization,'Bearer '+key);assert.equal(init.redirect,'error');const body=JSON.parse(init.body);
  assert.equal(body.model,model);assert.equal(body.tools[0].type,'web_search');assert.equal(body.tool_choice,'required');assert.equal(body.max_tool_calls,3);assert.equal(body.max_output_tokens,3000);assert.equal(body.store,false);assert.ok(!JSON.stringify(body).includes(key));return Response.json(result());
 });
 assert.equal(JSON.parse(r.raw).quote.price,30);assert.deepEqual(r.urls,[url]);assert.equal(r.searchCalls,1);
});
test('reject incomplete, tool-free, uncited and key-echo output without retry',async()=>{
 for(const v of [{...result(),status:'incomplete'},{...result(),output:result().output.slice(1)},result(JSON.stringify(payload),[]),result(key),result(JSON.stringify(payload),[url+'?key='+key])]){
  let calls=0;await assert.rejects(()=>webResearchOpenAI(key,model,'Research TEST',async()=>{calls++;return Response.json(v);}),e=>!e.message.includes(key));assert.equal(calls,1);
 }
});
const origin='http://localhost:3000',req=(body={symbol:'TEST',exchange:'Nasdaq',currency:'USD',asOf:today,model,apiKey:key,consent:true},headers={})=>new Request(origin+'/api/research/web',{method:'POST',headers:{origin,authorization:'Bearer '+'a'.repeat(30),'content-type':'application/json',...headers},body:JSON.stringify(body)});
test('web route rejects unauthenticated, cross-origin and unconsented calls before network',async t=>{
 t.mock.method(globalThis,'fetch',async()=>assert.fail('unexpected network'));
 assert.equal((await POST(req(undefined,{authorization:''}))).status,401);assert.equal((await POST(req(undefined,{origin:'https://other.example'}))).status,403);assert.equal((await POST(req({...payload,model,apiKey:key,consent:false}))).status,400);
});
test('web route enforces user verification and quota; rejects unmatched sources and returns no key',async t=>{
 const env={NEXT_PUBLIC_SUPABASE_URL:'https://auth.example',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'synthetic-publishable-key'},old={...process.env};Object.assign(process.env,env);t.after(()=>{for(const k of Object.keys(env))if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k];});
 let verified=false,quota=false,valid=true,calls=0;
 t.mock.method(globalThis,'fetch',async(u,init)=>{const p=new URL(u);if(p.pathname==='/auth/v1/user')return Response.json({id:'test-user',email_confirmed_at:verified?today:null});if(p.pathname.endsWith('/rpc/consume_byok_quota'))return Response.json(quota);assert.equal(p.hostname,'api.openai.com');calls++;return Response.json(result(JSON.stringify(payload),valid?[url]:['https://other.example/quote']));});
 assert.equal((await POST(req())).status,401);verified=true;assert.equal((await POST(req())).status,429);assert.equal(calls,0);quota=true;let r=await POST(req());assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');const raw=await r.text();const parsed=JSON.parse(raw);assert.equal(parsed.candidate.quote.price,30);assert.equal(parsed.validation.model,model);assert.equal(parsed.validation.searchCalls,1);assert.equal(parsed.validation.sourceCount,1);assert.equal(parsed.validation.yahooReferenced,false);assert.ok(Number.isFinite(Date.parse(parsed.validation.checkedAt)));assert.ok(!raw.includes(key));valid=false;r=await POST(req());assert.equal(r.status,422);assert.equal(calls,2);
});

test('live web research accepts saved key only, resolves it for authenticated owner, does not return it',async t=>{const uid='12345678-1234-4123-8123-123456789abc',env={NEXT_PUBLIC_SUPABASE_URL:'https://auth.example',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'synthetic-publishable-key',SUPABASE_SERVICE_ROLE_KEY:'synthetic-service-role',EQUITYLENS_CREDENTIAL_KEYS:JSON.stringify({'1':Buffer.alloc(32,3).toString('base64')}),EQUITYLENS_ACTIVE_KEY_VERSION:'1'},old={...process.env};Object.assign(process.env,env);t.after(()=>{for(const k of Object.keys(env))if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k];});const row={user_id:uid,provider:'openai',status:'validated',...seal(key,uid,'openai',loadKeyring(env))};let calls=0;t.mock.method(globalThis,'fetch',async(u,o)=>{const p=new URL(u);if(p.pathname==='/auth/v1/user')return Response.json({id:uid,email_confirmed_at:today});if(p.pathname.endsWith('/rpc/consume_byok_quota'))return Response.json(true);if(p.pathname.endsWith('/provider_credentials')){assert.equal(p.searchParams.get('user_id'),'eq.'+uid);return Response.json([row]);}assert.equal(o.headers.Authorization,'Bearer '+key);calls++;return Response.json(result());});const request={symbol:'TEST',exchange:'Nasdaq',currency:'USD',asOf:today,model,useSaved:true,consent:true};assert.equal((await POST(req({...request,apiKey:key}))).status,400);const r=await POST(req(request));assert.equal(r.status,200);assert.ok(!(await r.text()).includes(key));assert.equal(calls,1);});

test('explicit web capability probe uses at most one search call and 512 output tokens',async()=>{let called=0;const r=await webResearchOpenAI(key,model,'Find the SEC website',async(u,init)=>{called++;const body=JSON.parse(init.body);assert.equal(body.max_tool_calls,1);assert.equal(body.max_output_tokens,512);assert.equal(body.store,false);return Response.json(result());},{probe:true});assert.equal(r.searchCalls,1);assert.equal(called,1);});
