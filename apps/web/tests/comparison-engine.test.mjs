import test from 'node:test';import assert from 'node:assert/strict';
import {validateSelections,comparisonPacket,validateComparisonInterpretation,runComparison} from '@equitylens/research-engine/compare';
import {fixtureReport,validOutput,selections,keyA,keyB} from './fixtures/comparison.mjs';
const requestSelections=()=>selections.map(s=>({provider:s.provider,model:s.model,useSaved:false,apiKey:s.key}));
test('require two to four distinct providers, one valid key source each',()=>{
 assert.equal(validateSelections(requestSelections()).length,2);
 const a=requestSelections()[0];for(const invalid of [[],[a],[a,a],[a,{...a,provider:'constructor'}],[a,{...requestSelections()[1],useSaved:true}],[a,{...requestSelections()[1],useSaved:'true'}],Array(5).fill(a)])assert.throws(()=>validateSelections(invalid));
 assert.equal(validateSelections([a,{provider:'openai',model:'test-model',useSaved:true}])[1].apiKey,undefined);
});
test('packet fingerprint is stable, changes with inputs, and contains no credential',()=>{
 const r=fixtureReport(),p=comparisonPacket(r);assert.equal(p.evidenceHash,comparisonPacket(r).evidenceHash);assert.match(p.evidenceHash,/^[a-f0-9]{64}$/);
 assert.ok(!p.prompt.includes(keyA));assert.ok(!p.prompt.includes(keyB));r.metrics[0].value++;assert.notEqual(p.evidenceHash,comparisonPacket(r).evidenceHash);
});
test('validate every available metric exactly once, reject invalid signals and unsupported claims',()=>{
 const r=fixtureReport(),v=validOutput(r);
 assert.equal(validateComparisonInterpretation(JSON.stringify(v),r).assessments.length,r.metrics.filter(m=>m.value!==null).length);
 for(const assessments of [v.assessments.slice(1),[...v.assessments,{id:'M999',signal:'favorable'}],v.assessments.map((a,i)=>i===0?{...a,signal:'buy'}:a),v.assessments.map((a,i)=>i===0?{...a,extra:true}:a),v.assessments.map((a,i)=>i===0?{...a,id:v.assessments[1].id}:a)])assert.throws(()=>validateComparisonInterpretation(JSON.stringify({...v,assessments}),r));
 assert.throws(()=>validateComparisonInterpretation(JSON.stringify({...v,risks:[{text:'Invented amount 999.',evidence:['M5']}]}),r));
});
test('models run independently in parallel against identical system and user messages',async()=>{
 const r=fixtureReport(),before=JSON.stringify(r),calls=[];
 let release;const gate=new Promise(resolve=>{release=resolve;});
 const pending=runComparison(r,selections,{generate:async(provider,key,model,system,prompt)=>{calls.push({provider,key,model,system,prompt});if(calls.length===2)release();await gate;return JSON.stringify(validOutput(r,provider==='gemini'?'favorable':'unfavorable'));}});
 const timeout=new Promise((_,reject)=>{const timer=setTimeout(()=>reject(Error('Models did not start concurrently')),500);timer.unref();});
 const result=await Promise.race([pending,timeout]);
 assert.equal(calls.length,2);assert.equal(calls[0].prompt,calls[1].prompt);assert.equal(calls[0].system,calls[1].system);assert.equal(calls[0].key,keyA);assert.equal(calls[1].key,keyB);
 assert.equal(JSON.stringify(r),before);assert.equal(result.summary.completed,2);assert.equal(result.summary.opposing,r.metrics.length);
 assert.ok(!JSON.stringify(result).includes(keyA));assert.ok(!JSON.stringify(result).includes(keyB));
});
test('agreement and uncertainty remain separate from correctness; one response is insufficient',async()=>{
 const r=fixtureReport();
 const same=await runComparison(r,selections,{generate:async()=>JSON.stringify(validOutput(r,'uncertain'))});
 assert.equal(same.summary.aligned,0);assert.equal(same.summary.uncertain,r.metrics.length);
 const aligned=await runComparison(r,selections,{generate:async()=>JSON.stringify(validOutput(r))});assert.equal(aligned.summary.aligned,r.metrics.length);
 const partial=await runComparison(r,selections,{generate:async(p)=>{if(p==='openai')throw Error('private error '+keyB);return JSON.stringify(validOutput(r));}});
 assert.equal(partial.summary.completed,1);assert.equal(partial.summary.failed,1);assert.equal(partial.summary.insufficient,r.metrics.length);assert.equal(partial.summary.aligned,0);assert.ok(!JSON.stringify(partial).includes(keyB));
});
test('quota-skipped provider is not called and a key echo is rejected',async()=>{
 const r=fixtureReport();let called=0;
 const result=await runComparison(r,[selections[0],{...selections[1],skip:true}],{generate:async()=>{called++;return JSON.stringify({...validOutput(r),summary:[{text:keyB,evidence:['M5']}]});}});
 assert.equal(called,1);assert.equal(result.summary.skipped,1);assert.equal(result.summary.failed,1);assert.equal(result.summary.completed,0);assert.ok(!JSON.stringify(result).includes(keyB));
});
