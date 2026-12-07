import test from 'node:test';import assert from 'node:assert/strict';import {randomBytes} from 'node:crypto';
import {POST} from '../app/api/credentials/route.js';
import {seal,loadKeyring} from '../lib/credential-vault.mjs';
const uid='8b612424-a24b-4a60-9c1b-cf22e4f5e55d',other='d33f9348-465a-4ae2-91b7-1dc38d8f3c98',token='a'.repeat(30),key='fake-key-for-route-test-1234',origin='http://localhost:3000';
Object.assign(process.env,{NEXT_PUBLIC_SUPABASE_URL:'https://auth.example',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'test-publishable-key',SUPABASE_SERVICE_ROLE_KEY:'test-server-key',EQUITYLENS_CREDENTIAL_KEYS:JSON.stringify({'1':randomBytes(32).toString('base64')}),EQUITYLENS_ACTIVE_KEY_VERSION:'1'});
function req(body,headers={}){return new Request(origin+'/api/credentials',{method:'POST',headers:{origin,authorization:'Bearer '+token,'content-type':'application/json',...headers},body:JSON.stringify(body)});}
test('vault denies malformed and unauthorized requests without upstream calls',async t=>{t.mock.method(globalThis,'fetch',async()=>assert.fail('unexpected network'));assert.equal((await POST(req({action:'list'},{authorization:''}))).status,401);assert.equal((await POST(req({action:'list'},{origin:'https://other.example'}))).status,403);assert.equal((await POST(req({action:'save',provider:'gemini',apiKey:key}))).status,400);assert.equal((await POST(req({action:'test',provider:'gemini',model:'gemini-flash'}))).status,400);assert.equal((await POST(req({action:'list'},{'content-type':'application/jsonp'}))).status,415);});
test('vault checks verified session, owner scope, encrypted save and deletion without quota',async t=>{
 let verified=false,active=false,quota=false,saved=null,calls=[];
 t.mock.method(globalThis,'fetch',async(input,opts)=>{
  const u=new URL(input),h=new Headers(opts.headers);calls.push(u.pathname);
  if(u.pathname==='/auth/v1/user'){assert.equal(h.get('authorization'),'Bearer '+token);return Response.json({id:uid,email_confirmed_at:verified?'2026-12-06':null});}
  if(u.pathname.endsWith('/rpc/check_byok_session'))return Response.json(active);
  if(u.pathname.endsWith('/rpc/consume_byok_quota'))return Response.json(quota);
  assert.equal(u.pathname,'/rest/v1/provider_credentials');assert.equal(h.get('apikey'),'test-server-key');
  if(opts.method==='POST'){const payload=JSON.parse(opts.body);assert.equal(payload.user_id,uid);assert.equal(payload.provider,'gemini');assert.ok(!JSON.stringify(payload).includes(key));saved=payload;return Response.json({provider:'gemini',last_four:'1234',status:'unverified',key_version:1,updated_at:'now'});}
  assert.equal(u.searchParams.get('user_id'),'eq.'+uid);
  if(opts.method==='DELETE'){assert.equal(u.searchParams.get('provider'),'eq.gemini');return new Response(null,{status:204});}
  return Response.json([{provider:'gemini',last_four:'1234',status:'unverified',key_version:1,updated_at:'now'}]);
 });
 assert.equal((await POST(req({action:'list'}))).status,401);
 verified=true;assert.equal((await POST(req({action:'list'}))).status,401);
 active=true;assert.equal((await POST(req({action:'save',provider:'gemini',apiKey:key,consent:true}))).status,429);
 quota=true;const result=await POST(req({action:'save',provider:'gemini',apiKey:key,consent:true,user_id:other}));assert.equal(result.status,200);assert.ok(saved);assert.ok(!(await result.text()).includes(saved.encrypted_key));
 const list=await POST(req({action:'list',user_id:other}));assert.equal(list.status,200);const b=await list.json();assert.deepEqual(Object.keys(b.credentials[0]).sort(),['key_version','last_four','provider','rotation_required','status','updated_at']);
 quota=false;const before=calls.filter(x=>x.endsWith('/consume_byok_quota')).length;assert.equal((await POST(req({action:'delete',provider:'gemini',user_id:other}))).status,200);assert.equal(calls.filter(x=>x.endsWith('/consume_byok_quota')).length,before);
});
test('saved provider key is decrypted only after session and quota, and never returned',async t=>{
 const row={user_id:uid,provider:'gemini',status:'unverified',...seal(key,uid,'gemini',loadKeyring())};
 let quota=false,providerCalls=0;
 t.mock.method(globalThis,'fetch',async(input,opts)=>{const u=new URL(input);
 if(u.pathname==='/auth/v1/user')return Response.json({id:uid,email_confirmed_at:'2026-12-06'});
 if(u.pathname.endsWith('/rpc/check_byok_session'))return Response.json(true);
 if(u.pathname.endsWith('/rpc/consume_byok_quota'))return Response.json(quota);
 if(u.pathname==='/rest/v1/provider_credentials'){assert.equal(u.searchParams.get('user_id'),'eq.'+uid);assert.equal(u.searchParams.get('provider'),'eq.gemini');if(opts.method==='PATCH'){assert.equal(u.searchParams.get('nonce'),'eq.'+row.nonce);assert.equal(JSON.parse(opts.body).status,'validated');return Response.json([{...row,status:'validated',updated_at:'now'}]);}return Response.json([row]);}
 providerCalls++;assert.equal(u.hostname,'generativelanguage.googleapis.com');assert.equal(new Headers(opts.headers).get('x-goog-api-key'),key);return Response.json({models:[{name:'models/gemini-flash',supportedGenerationMethods:['generateContent']}]});
 });
 assert.equal((await POST(req({action:'models',provider:'gemini'}))).status,429);assert.equal(providerCalls,0);
 quota=true;const r=await POST(req({action:'models',provider:'gemini'}));assert.equal(r.status,200);const body=await r.json();assert.deepEqual(body.models,['gemini-flash']);assert.equal(body.credential.status,'validated');assert.ok(!JSON.stringify(body).includes(key));assert.equal(providerCalls,1);
});

test('connect validates model discovery before replacing stored key and rejects unauthorized save',async t=>{let allowed=false,writes=0; t.mock.method(globalThis,'fetch',async(input,opts)=>{const u=new URL(input);if(u.pathname==='/auth/v1/user')return Response.json({id:uid,email_confirmed_at:'2026-12-06'});if(u.pathname.endsWith('/rpc/check_byok_session')||u.pathname.endsWith('/rpc/consume_byok_quota'))return Response.json(true);if(u.hostname==='generativelanguage.googleapis.com')return allowed?Response.json({models:[{name:'models/gemini-flash',supportedGenerationMethods:['generateContent']}]}):Response.json({}, {status:401});assert.equal(u.pathname,'/rest/v1/provider_credentials');assert.equal(opts.method,'POST');writes++;const payload=JSON.parse(opts.body);assert.equal(payload.user_id,uid);assert.equal(payload.status,'validated');assert.ok(!JSON.stringify(payload).includes(key));return Response.json({provider:'gemini',status:'validated',last_four:'1234',updated_at:'now',key_version:1});});const input={action:'connect',provider:'gemini',apiKey:key,consent:true,user_id:other};assert.equal((await POST(req({...input,consent:false}))).status,400);assert.equal((await POST(req(input))).status,502);assert.equal(writes,0);allowed=true;const r=await POST(req(input));assert.equal(r.status,200);const result=await r.json();assert.equal(result.credential.status,'validated');assert.deepEqual(result.models,['gemini-flash']);assert.equal(writes,1);assert.ok(!JSON.stringify(result).includes(key));});

test('model check enforces cost preference, consent and key revision before generation',async t=>{const row={user_id:uid,provider:'gemini',status:'validated',updated_at:'revision1',...seal(key,uid,'gemini',loadKeyring())};let calls=0;t.mock.method(globalThis,'fetch',async(input,opts)=>{const u=new URL(input);if(u.pathname==='/auth/v1/user')return Response.json({id:uid,email_confirmed_at:'2026-12-06'});if(u.pathname.endsWith('/rpc/check_byok_session')||u.pathname.endsWith('/rpc/consume_byok_quota'))return Response.json(true);if(u.pathname==='/rest/v1/provider_credentials')return Response.json([row]);assert.equal(u.hostname,'generativelanguage.googleapis.com');assert.equal(new Headers(opts.headers).get('x-goog-api-key'),key);calls++;return Response.json({candidates:[{content:{parts:[{text:'OK'}]}}]});});const input={action:'verify_model',provider:'gemini',model:'gemini-3.5-flash-lite',mode:'free_project',capability:'text',revision:'revision1',consent:true};assert.equal((await POST(req({...input,model:'gemini-4-neon'}))).status,400);assert.equal((await POST(req({...input,mode:'blocked'}))).status,400);assert.equal((await POST(req({...input,consent:false}))).status,400);assert.equal((await POST(req({...input,revision:'old'}))).status,409);assert.equal(calls,0);const r=await POST(req(input));assert.equal(r.status,200);const data=await r.json();assert.equal(data.checked.model,input.model);assert.equal(data.checked.capability,'text');assert.ok(Number.isFinite(Date.parse(data.checked.at)));assert.equal(calls,1);assert.ok(!JSON.stringify(data).includes(key));});
