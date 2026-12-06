import test from 'node:test';import assert from 'node:assert/strict';
import {normalizeAnnual} from '@equitylens/financial-data/sec';
import {buildReport,cashFlowDcf,defaultAssumptions,validateAssumptions,validateInterpretation,interpretationPrompt} from '@equitylens/research-engine/single';
import {security,submissions,companyFacts,now} from './fixtures/annual.mjs';
const packet=()=>normalizeAnnual(security,submissions,companyFacts,now);
test('perpetuity with zero growth reproduces hand calculation',()=>{const d=cashFlowDcf(100,5,{growth:0,discount:.1,terminalGrowth:0});assert.ok(Math.abs(d.presentValue-1000)<1e-9);assert.ok(Math.abs(d.presentValueExplicit+d.presentValueTerminal-d.presentValue)<1e-9);});
test('cash flow, margins, revenue growth, debt proxy and monotonic scenarios',()=>{
 const r=buildReport(packet(),{...defaultAssumptions,shares:100});
 const m=Object.fromEntries(r.metrics.map(m=>[m.id,m.value]));
 assert.equal(m.M2,.25);assert.equal(m.M3,.2);assert.equal(m.M4,.15);assert.equal(m.M5,200);assert.equal(m.M6,.2);assert.equal(m.M7,.5);assert.equal(m.M8,1.5);
 const [bear,base,bull]=r.valuation.scenarios;assert.ok(bear.presentValue<base.presentValue&&base.presentValue<bull.presentValue);assert.equal(base.illustrativePerShare,base.presentValue/100);
 assert.equal(buildReport(packet(),defaultAssumptions).valuation.scenarios[0].illustrativePerShare,null);
});
test('nonpositive cash flow, financial industry, stale filing and amendments suppress valuation',()=>{
 for(const mutate of [p=>p.statements[0].fields.capitalExpenditure.value=1000,p=>p.security.sic='6021',p=>p.security.sic=null,p=>p.statements[0].amended=true,p=>p.retrievedAt='2029-01-01T00:00:00Z',p=>p.statements[0].periodStart=null,p=>p.statements[0].fields.operatingCashFlow.value=null]){
  const p=packet();mutate(p);const r=buildReport(p,defaultAssumptions);assert.ok(r.valuation.reasons.length);assert.ok(r.valuation.scenarios.every(s=>s.presentValue===null));
 }
});
test('missing values remain null and not zero, incomparable periods do not produce growth',()=>{
 const p=packet();p.statements[0].fields.revenue.value=null;let r=buildReport(p,defaultAssumptions);assert.equal(r.metrics.find(m=>m.id==='M3').value,null);
 const p2=packet();p2.statements[1].periodEnd='2023-09-30';r=buildReport(p2,defaultAssumptions);assert.equal(r.metrics.find(m=>m.id==='M2').value,null);
});
test('assumptions reject coercion, invalid terminal rate, scenario order and fractional shares',()=>{
 for(const a of [{...defaultAssumptions,horizon:'5'},{...defaultAssumptions,shares:1.5},{...defaultAssumptions,scenarios:defaultAssumptions.scenarios.map(s=>({...s,discount:.04,terminalGrowth:.04}))},{...defaultAssumptions,scenarios:[...defaultAssumptions.scenarios].reverse()}])assert.throws(()=>validateAssumptions(a));
 assert.equal(cashFlowDcf(100,5,{growth:0,discount:.02,terminalGrowth:.03}),null);
});
test('AI output validates known evidence IDs and rejects unsupported numeric or URL claims',()=>{
 const r=buildReport(packet(),defaultAssumptions),valid=Object.fromEntries(['summary','strengths','risks','reassessment'].map(k=>[k,[{text:'Consider cash generation in context.',evidence:['M5']}]]));
 assert.deepEqual(validateInterpretation(JSON.stringify(valid),r),valid);
 for(const entry of [{text:'Price target is 999.',evidence:['M5']},{text:'External evidence here.',evidence:['UNKNOWN']},{text:'Read https://example.org',evidence:['M5']},{text:'Buy this company.',evidence:['M5']}])assert.throws(()=>validateInterpretation(JSON.stringify({...valid,summary:[entry]}),r));
 const prompt=interpretationPrompt(r);assert.ok(prompt.includes('M5'));assert.ok(!prompt.includes('Fixture Corp'));
});
