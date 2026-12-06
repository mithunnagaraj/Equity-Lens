import test from 'node:test';import assert from 'node:assert/strict';
import {generateInterpretation} from '@equitylens/ai-engine/research';
const key='fake-research-provider-key',model='test-model',system='Only evidence',prompt='{"metrics":[]}';
for(const [provider,host,header] of [['openai','api.openai.com','Authorization'],['xai','api.x.ai','Authorization'],['anthropic','api.anthropic.com','x-api-key'],['gemini','generativelanguage.googleapis.com','x-goog-api-key']]){
 test(provider+' sends bounded single-model prompt with correct authentication',async()=>{
  const result=await generateInterpretation(provider,key,model,system,prompt,async(url,init)=>{
   assert.equal(new URL(url).hostname,host);assert.ok(new Headers(init.headers).get(header).includes(key));assert.equal(init.redirect,'error');assert.ok(!init.body.includes(key));assert.ok(init.body.includes(system));assert.ok(init.body.includes('1500'));
   return Response.json(provider==='gemini'?{candidates:[{content:{parts:[{text:'{"ok":true}'}]}}]}:provider==='anthropic'?{content:[{type:'text',text:'{"ok":true}'}]}:{choices:[{message:{content:'{"ok":true}'}}]});
  });assert.equal(result,'{"ok":true}');
 });
}
test('reject secret echoed by provider',async()=>{await assert.rejects(()=>generateInterpretation('openai',key,model,system,prompt,async()=>Response.json({choices:[{message:{content:key}}]})));});
test('no retry on provider error',async()=>{let n=0;await assert.rejects(()=>generateInterpretation('openai',key,model,system,prompt,async()=>{n++;return new Response('private error',{status:429});}));assert.equal(n,1);});
