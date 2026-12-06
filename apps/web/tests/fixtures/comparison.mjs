import {normalizeAnnual} from '@equitylens/financial-data/sec';
import {buildReport,defaultAssumptions} from '@equitylens/research-engine/single';
import {security,submissions,companyFacts,now} from './annual.mjs';
export const fixtureReport=()=>buildReport(normalizeAnnual(security,submissions,companyFacts,now),defaultAssumptions);
export function validOutput(report,signal='favorable'){
 return {...Object.fromEntries(['summary','strengths','risks','reassessment'].map(k=>[k,[{text:'Consider cash generation in context.',evidence:['M5']}]])),assessments:report.metrics.filter(m=>m.value!==null).map(m=>({id:m.id,signal}))};
}
export const keyA='fake-comparison-key-for-gemini',keyB='fake-comparison-key-for-openai';
export const selections=[{provider:'gemini',model:'test-gemini',key:keyA},{provider:'openai',model:'test-openai',key:keyB}];
