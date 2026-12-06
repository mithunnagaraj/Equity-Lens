// Phase 3: independent interpretations and deterministic comparison.
// No provider gets another provider's output; no additional synthesis model call.
import {createHash} from 'node:crypto';
import {interpretationPrompt,interpretationSystem,validateInterpretation} from './single.mjs';
import {generateInterpretation} from '@equitylens/ai-engine/research';
import {validProvider,validKey,validModel} from '@equitylens/ai-engine';
const signals=['favorable','unfavorable','mixed','uncertain'];
const MAX_MODELS=4;
export function validateSelections(value){
 if(!Array.isArray(value)||value.length<2||value.length>MAX_MODELS)throw Error('Select two to four distinct AI providers.');
 const seen=new Set();
 return value.map(s=>{
  if(!s||typeof s!=='object'||!validProvider(s.provider)||!validModel(s.model)||seen.has(s.provider))throw Error('Each selection must have a distinct provider and a valid model.');
  if(typeof s.useSaved!=='boolean'||s.useSaved&&s.apiKey!==undefined||!s.useSaved&&!validKey(s.apiKey))throw Error('Provide exactly one key source for each provider.');
  seen.add(s.provider);return {provider:s.provider,model:s.model,useSaved:s.useSaved,...(!s.useSaved?{apiKey:s.apiKey}:{})};
 });
}
export const comparisonSystem=interpretationSystem.replace('exactly four keys: summary, strengths, risks, reassessment','exactly five keys: summary, strengths, risks, reassessment, assessments').replace('Each value must be an array','Each of the first four values must be an array')+' The assessments value must be an array with exactly one object for each supplied metric ID. Each object must have exactly two fields: id (the supplied metric ID) and signal (one of favorable, unfavorable, mixed, uncertain). A signal describes your interpretation of this metric for financial health, not an investment recommendation. Use uncertain when context or a benchmark is missing. Do not infer facts outside the packet.';
export function comparisonPacket(report){
 const base=JSON.parse(interpretationPrompt(report));
 const prompt=JSON.stringify({...base,assumptions:{horizon:report.assumptions.horizon,scenarios:report.assumptions.scenarios},limitations:report.limitations});
 // A digest of the exact system/user messages, independent of credentials.
 const evidenceHash=createHash('sha256').update(JSON.stringify([comparisonSystem,prompt])).digest('hex');
 return {prompt,evidenceHash};
}
export function validateComparisonInterpretation(raw,report){
 if(typeof raw!=='string'||raw.length>12000)throw Error('Invalid comparison interpretation.');
 const data=JSON.parse(raw);
 if(!data||Array.isArray(data)||Object.keys(data).sort().join(',')!=='assessments,reassessment,risks,strengths,summary')throw Error('Invalid comparison sections.');
 const {assessments,...sections}=data;
 const validated=validateInterpretation(JSON.stringify(sections),report);
 const ids=report.metrics.filter(m=>m.value!==null).map(m=>m.id);
 if(!Array.isArray(assessments)||assessments.length!==ids.length)throw Error('Incomplete metric assessments.');
 const seen=new Set(),byId=new Map();
 for(const a of assessments){
  if(!a||Array.isArray(a)||Object.keys(a).sort().join(',')!=='id,signal'||!ids.includes(a.id)||seen.has(a.id)||!signals.includes(a.signal))throw Error('Invalid metric assessment.');
  seen.add(a.id);byId.set(a.id,a.signal);
 }
 return {sections:validated,assessments:ids.map(id=>({id,signal:byId.get(id)}))};
}
export function summarizeComparison(report,results){
 const completed=results.filter(r=>r.status==='completed');
 const rows=report.metrics.filter(m=>m.value!==null).map(m=>{
  const votes=completed.map(r=>({provider:r.provider,model:r.model,signal:r.assessments.find(a=>a.id===m.id).signal}));
  const unique=new Set(votes.map(v=>v.signal));
  let classification='insufficient';
  if(votes.length>=2){
   if(unique.size===1)classification=unique.has('uncertain')?'shared_uncertainty':'aligned';
   else if(unique.has('favorable')&&unique.has('unfavorable'))classification='opposing';
   else classification='different';
  }
  return {id:m.id,label:m.label,evidence:m.evidence,votes,classification,coverage:{completed:votes.length,requested:results.length}};
 });
 return {requested:results.length,completed:completed.length,failed:results.filter(r=>r.status==='unavailable').length,skipped:results.filter(r=>r.status==='quota_skipped').length,rows,aligned:rows.filter(r=>r.classification==='aligned').length,opposing:rows.filter(r=>r.classification==='opposing').length,different:rows.filter(r=>r.classification==='different').length,uncertain:rows.filter(r=>r.classification==='shared_uncertainty').length,insufficient:rows.filter(r=>r.classification==='insufficient').length,warning:'Agreement is overlap in model interpretations, not a probability, accuracy score or investment signal. Coverage excludes unavailable or skipped models. No semantic fact-check is implied.'};
}
export async function runComparison(report,selections,{generate=generateInterpretation,packet=comparisonPacket(report)}={}){
 // Selections are server-resolved with keys; public result objects never spread these selections.
 if(!Array.isArray(selections)||selections.length<2||selections.length>MAX_MODELS||new Set(selections.map(s=>s.provider)).size!==selections.length)throw Error('Invalid comparison selection.');
 const results=await Promise.all(selections.map(async s=>{
  const meta={provider:s.provider,model:s.model};
  if(s.skip)return {...meta,status:'quota_skipped',warning:'Not attempted because daily quota was exhausted.'};
  try{
   const raw=await generate(s.provider,s.key,s.model,comparisonSystem,packet.prompt);
   // Reject an echo of ANY selected key, not just the called provider's key.
   if(typeof raw!=='string'||selections.some(x=>typeof x.key==='string'&&x.key.length&&raw.includes(x.key)))throw Error('Invalid output.');
   const output=validateComparisonInterpretation(raw,report);
   return {...meta,status:'completed',...output};
  }catch{return {...meta,status:'unavailable',warning:'Provider failed or response did not pass format and evidence checks. The attempt may have incurred a charge.'};}
 }));
 return {version:'3.0-alpha',evidenceHash:packet.evidenceHash,maxOutputTokensPerModel:1500,results,summary:summarizeComparison(report,results)};
}
