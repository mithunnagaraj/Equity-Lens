import test from 'node:test';import assert from 'node:assert/strict';import {buildRequest,callProvider,publicError,validProvider} from '../lib/providers.mjs';
const key='fake-key-testing-only-1234';
for(const [p,host,header] of [['openai','api.openai.com','Authorization'],['xai','api.x.ai','Authorization'],['anthropic','api.anthropic.com','x-api-key'],['gemini','generativelanguage.googleapis.com','x-goog-api-key']]){
 test(p+' list route and key header',()=>{let r=buildRequest(p,key,'models');assert.equal(new URL(r.url).host,host);assert.equal(r.init.method,'GET');assert.ok(r.init.headers[header].includes(key));assert.ok(!r.url.includes(key));assert.equal(r.init.redirect,'error');});
 test(p+' model normalization',async()=>{let data=p==='gemini'?{models:[{name:'models/model-1',supportedGenerationMethods:['generateContent']},{name:'models/embed',supportedGenerationMethods:['embedContent']}]}:{data:[{id:'model-1'},{id:'../bad'},{id:key}]};const r=await callProvider(p,key,'models',null,async()=>Response.json(data));assert.deepEqual(r.models,['model-1']);});
 test(p+' generation request',()=>{const r=buildRequest(p,key,'test','model-1');assert.equal(r.init.method,'POST');assert.ok(!r.init.body.includes(key));assert.equal(new URL(r.url).host,host);});
 test(p+' mocked generation response',async()=>{let data=p==='gemini'?{candidates:[{content:{parts:[{text:'OK'}]}}]}:p==='anthropic'?{content:[{type:'text',text:'OK'}]}:{choices:[{message:{content:'OK'}}]};assert.deepEqual(await callProvider(p,key,'test','model-1',async()=>Response.json(data)),{generated:true});});
}
test('unknown provider and prototype names rejected',()=>{assert.equal(validProvider('constructor'),false);assert.throws(()=>buildRequest('https://evil.example',key,'models'));});
test('model path traversal rejected',()=>assert.throws(()=>buildRequest('gemini',key,'test','../../secret')));
test('Gemini discovery omits Antigravity and defaults to a stable Flash model',async()=>{
 const names=['antigravity-preview-05-2026','gemini-2.5-pro','gemini-3.1-flash-lite'];
 const models=names.map(name=>({name:'models/'+name,supportedGenerationMethods:['generateContent']}));
 const result=await callProvider('gemini',key,'models',null,async()=>Response.json({models}));
 assert.deepEqual(result.models,['gemini-3.1-flash-lite','gemini-2.5-pro']);
 assert.throws(()=>buildRequest('gemini',key,'test',names[0]),{status:404});
});
test('provider raw error not disclosed',async()=>{try{await callProvider('openai',key,'models',null,async()=>new Response(key,{status:401}));assert.fail();}catch(e){assert.ok(!publicError(e).includes(key));assert.match(publicError(e),/rejected/);}});
test('network exception redacted',async()=>{try{await callProvider('xai',key,'models',null,async()=>{throw Error(key)});assert.fail();}catch(e){assert.ok(!publicError(e).includes(key));}});
test('no usable generation fails',async()=>{await assert.rejects(()=>callProvider('anthropic',key,'test','model-1',async()=>Response.json({content:[]})));});
