import test from 'node:test';import assert from 'node:assert/strict';
import {POST} from '../app/api/market/quote/route.js';
const origin='http://localhost:3000',key='synthetic-test-key';
const req=(body={ticker:'TEST',exchange:'Nasdaq',consent:true},headers={})=>new Request(origin+'/api/market/quote',{method:'POST',headers:{origin,authorization:'Bearer '+'a'.repeat(30),'content-type':'application/json',...headers},body:JSON.stringify(body)});
const config={NEXT_PUBLIC_SUPABASE_URL:'https://auth.example',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'test-publishable-key',EQUITYLENS_QUOTE_LICENSE_APPROVED:'yes',EQUITYLENS_ALPHA_VANTAGE_KEY:key,EQUITYLENS_QUOTE_INSTRUMENTS:JSON.stringify({'TEST|NASDAQ':'TEST'})};
test('disabled, unconsented, unauthenticated or unmapped quote requests never call a vendor',async t=>{
 const old={...process.env};t.after(()=>{for(const k of Object.keys(config))if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k];});
 Object.assign(process.env,config,{EQUITYLENS_QUOTE_LICENSE_APPROVED:'no'});
 t.mock.method(globalThis,'fetch',async()=>assert.fail('unexpected network'));
 assert.equal((await POST(req())).status,503);
 assert.equal((await POST(req({ticker:'TEST',exchange:'Nasdaq',consent:false}))).status,400);
 assert.equal((await POST(req(undefined,{authorization:''}))).status,401);
 assert.equal((await POST(req(undefined,{origin:'https://other.example'}))).status,403);
 Object.assign(process.env,config);assert.equal((await POST(req({ticker:'OTHER',exchange:'Nasdaq',consent:true}))).status,422);
 assert.equal(globalThis.fetch.mock.callCount(),0);
});
test('enabled quote route requires verified account and quota before one vendor call',async t=>{
 const old={...process.env};t.after(()=>{for(const k of Object.keys(config))if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k];});Object.assign(process.env,config);
 let confirmed=false,quota=false,calls=0;
 t.mock.method(globalThis,'fetch',async(input)=>{
  const u=new URL(input);if(u.pathname==='/auth/v1/user')return Response.json({id:'test',email_confirmed_at:confirmed?'2026-12-06':null});if(u.pathname.endsWith('/rpc/consume_byok_quota'))return Response.json(quota);
  assert.equal(u.origin,'https://www.alphavantage.co');calls++;return Response.json({'Global Quote':{'01. symbol':'TEST','05. price':'42.50','07. latest trading day':new Date().toISOString().slice(0,10)}});
 });
 assert.equal((await POST(req())).status,401);confirmed=true;assert.equal((await POST(req())).status,429);assert.equal(calls,0);
 quota=true;const r=await POST(req());assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');const raw=await r.text();assert.ok(!raw.includes(key));assert.equal(JSON.parse(raw).quote.price,42.5);assert.equal(calls,1);
});
