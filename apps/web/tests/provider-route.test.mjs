import assert from 'node:assert/strict';
import test from 'node:test';

process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://auth.example';
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'test-publishable-key';
const { POST } = await import('../app/api/providers/route.js');

const origin = 'http://localhost:3000';
const key = 'fake-provider-key-for-tests';
const payload = { provider: 'gemini', apiKey: key, action: 'models' };

function request(body = payload, headers = {}) {
 return new Request(origin + '/api/providers', {
  method: 'POST',
  headers: {
   origin,
   authorization: 'Bearer ' + 'a'.repeat(30),
   'content-type': 'application/json',
   ...headers,
  },
  body: JSON.stringify(body),
 });
}

test('provider route rejects invalid requests before calling upstream', async t => {
 t.mock.method(globalThis, 'fetch', async () => assert.fail('Unexpected network request'));
 assert.equal((await POST(request(payload, { authorization: '' }))).status, 401);
 assert.equal((await POST(request(payload, { origin: 'https://other.example' }))).status, 403);
 assert.equal((await POST(request(payload, { 'sec-fetch-site': 'cross-site' }))).status, 403);
 assert.equal((await POST(request(payload, { 'content-type': 'application/jsonp' }))).status, 415);
 assert.equal((await POST(request({ ...payload, apiKey: 'x'.repeat(4096) }))).status, 400);
 assert.equal((await POST(request({ ...payload, action: 'test', model: 'gemini-flash' }))).status, 400);
 assert.equal((await POST(request({ ...payload, provider: 'constructor' }))).status, 400);
 assert.equal(globalThis.fetch.mock.callCount(), 0);
});

test('provider route requires confirmed auth and quota before contacting Gemini', async t => {
 let confirmed = false;
 let quota = false;
 t.mock.method(globalThis, 'fetch', async (input, options) => {
  const url = new URL(input);
  if (url.pathname === '/auth/v1/user') {
   assert.equal(new Headers(options.headers).get('authorization'), 'Bearer ' + 'a'.repeat(30));
   return Response.json({ id: 'test-user', email_confirmed_at: confirmed ? '2026-12-06' : null });
  }
  if (url.pathname === '/rest/v1/rpc/consume_byok_quota') {
   assert.equal(confirmed, true);
   return Response.json(quota);
  }
  assert.equal(confirmed && quota, true);
  assert.equal(url.hostname, 'generativelanguage.googleapis.com');
  assert.equal(new Headers(options.headers).get('x-goog-api-key'), key);
  return Response.json({ models: [
   { name: 'models/antigravity-preview', supportedGenerationMethods: ['generateContent'] },
   { name: 'models/gemini-2.5-pro', supportedGenerationMethods: ['generateContent'] },
   { name: 'models/gemini-3.1-flash-lite', supportedGenerationMethods: ['generateContent'] },
  ] });
 });

 assert.equal((await POST(request())).status, 401);
 assert.equal(globalThis.fetch.mock.callCount(), 1);
 confirmed = true;
 assert.equal((await POST(request())).status, 429);
 assert.equal(globalThis.fetch.mock.callCount(), 3);
 quota = true;
 const result = await POST(request({ ...payload, apiKey: ' "' + key + '" ' }));
 assert.equal(result.status, 200);
 assert.equal(result.headers.get('cache-control'), 'no-store');
 assert.deepEqual(await result.json(), { models: ['gemini-3.1-flash-lite', 'gemini-2.5-pro'] });
});

test('OpenAI project keys validate through stateless REST authorization; errors retain safe codes',async t=>{
 const projectKey='sk-proj-'+ 'A'.repeat(150);let upstreamStatus=200,authStatus=200,quota=true,calls=0;
 t.mock.method(globalThis,'fetch',async(input,options)=>{
  const u=new URL(input);
  if(u.pathname==='/auth/v1/user')return authStatus===200?Response.json({id:'test-user',email_confirmed_at:'2026-12-06'}):new Response('private auth error',{status:authStatus});
  if(u.pathname==='/rest/v1/rpc/consume_byok_quota')return Response.json(quota);
  assert.equal(u.hostname,'api.openai.com');assert.equal(new Headers(options.headers).get('authorization'),'Bearer '+projectKey);calls++;
  return upstreamStatus===200?Response.json({data:[{id:'gpt-test'}]}):new Response('private upstream '+projectKey,{status:upstreamStatus});
 });
 const p={provider:'openai',apiKey:projectKey,action:'models'};
 let r=await POST(request(p));assert.equal(r.status,200);assert.deepEqual(await r.json(),{models:['gpt-test']});
 upstreamStatus=401;r=await POST(request(p));assert.equal(r.status,401);let b=await r.json();assert.equal(b.code,'PROVIDER_KEY_REJECTED');assert.ok(!JSON.stringify(b).includes(projectKey));
 upstreamStatus=429;r=await POST(request(p));assert.equal(r.status,429);assert.equal((await r.json()).code,'PROVIDER_BILLING_OR_QUOTA');
 quota=false;r=await POST(request(p));assert.equal(r.status,429);assert.equal((await r.json()).code,'EQUITYLENS_QUOTA');assert.equal(calls,3);
 authStatus=401;r=await POST(request(p));assert.equal(r.status,401);assert.equal((await r.json()).code,'SESSION_INVALID');assert.equal(calls,3);
});
test('auth upstream malformed response and network failure return sanitized JSON',async t=>{
 t.mock.method(globalThis,'fetch',async()=>new Response('<html>secret trace</html>',{status:200}));
 let r=await POST(request());assert.equal(r.status,503);assert.equal((await r.json()).code,'AUTH_RESPONSE_INVALID');
 globalThis.fetch.mock.mockImplementation(async()=>{throw TypeError('dD is not a constructor');});
 r=await POST(request());assert.equal(r.status,503);assert.equal((await r.json()).code,'AUTH_UNAVAILABLE');
});
