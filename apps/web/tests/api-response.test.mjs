import test from 'node:test';import assert from 'node:assert/strict';
import {readApiResponse} from '../lib/api-response.mjs';
test('unexpected HTML and malformed JSON have safe actionable messages',async()=>{
 await assert.rejects(()=>readApiResponse(new Response('<html>private trace</html>',{status:500,headers:{'content-type':'text/html'}})),/unexpected response \(HTTP 500\)/);
 await assert.rejects(()=>readApiResponse(new Response('not json',{status:502,headers:{'content-type':'application/json'}})),/invalid JSON \(HTTP 502\)/);
 await assert.rejects(()=>readApiResponse(new Response(null,{status:204})),/unexpected response \(HTTP 204\)/);
 await assert.rejects(()=>readApiResponse(Response.json({error:'Provider rejected the key or its permissions.'},{status:401})),/Provider rejected the key/);
 assert.deepEqual(await readApiResponse(Response.json({models:['test-model']})),{models:['test-model']});
});
