// Filing-backed reconciliation fixture, manually transcribed numeric facts.
// The Company Facts response shape is constructed; it is NOT a live API capture.
// Source: https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/aapl-20260926.htm
// FY ended 2026-09-26; filing date 2026-11-03; statements pp. 32, 34, 36.
import test from 'node:test';import assert from 'node:assert/strict';
import {normalizeAnnual} from '@equitylens/financial-data/sec';
import {buildReport,defaultAssumptions} from '@equitylens/research-engine/single';
const accession='0000320193-26-000026',periodEnd='2026-09-26',filed='2026-11-03';
const issuer={symbol:'AAPL',cik:'0000320193',exchange:'Nasdaq',currency:'USD',name:'Apple Inc.'};
const submissions={cik:320193,name:'Apple Inc.',sic:'3571',sicDescription:'Computers',filings:{recent:{form:['10-K'],accessionNumber:[accession],reportDate:[periodEnd],filingDate:[filed]}}};
function fact(val,unit='USD',duration=true){return {units:{[unit]:[{val,accn:accession,form:'10-K',filed,end:periodEnd,...(duration?{start:'2025-09-28'}:{})}]}};}
const mm=x=>x*1000000;
const facts={cik:320193,facts:{'us-gaap':{
 RevenueFromContractWithCustomerExcludingAssessedTax:fact(mm(478834)),
 OperatingIncomeLoss:fact(mm(158063)),NetIncomeLoss:fact(mm(132175)),
 EarningsPerShareDiluted:fact(8.98,'USD/shares'),
 NetCashProvidedByUsedInOperatingActivities:fact(mm(145097)),PaymentsToAcquirePropertyPlantAndEquipment:fact(mm(9041)),
 DepreciationDepletionAndAmortization:fact(mm(13423)),Assets:fact(mm(404548),'USD',false),
 Liabilities:fact(mm(292455),'USD',false),StockholdersEquity:fact(mm(112093),'USD',false),
 AssetsCurrent:fact(mm(173857),'USD',false),LiabilitiesCurrent:fact(mm(169915),'USD',false)
}}};
test('reconcile Apple FY2026 filing-backed numeric fixture with deterministic report',()=>{
 const r=buildReport(normalizeAnnual(issuer,submissions,facts,new Date('2026-12-06T12:00:00Z')),defaultAssumptions);
 const m=Object.fromEntries(r.metrics.map(m=>[m.id,m.value]));
 assert.equal(m.M1,478834000000);assert.equal(m.M5,136056000000);assert.equal(m.M8,8.98);
 assert.ok(Math.abs(m.M3-158063/478834)<1e-12);assert.ok(Math.abs(m.M4-132175/478834)<1e-12);
 assert.ok(Math.abs(m.M7-292455/404548)<1e-12);
 assert.equal(m.M2,null);assert.equal(r.packet.statements[0].fields.depreciation.value,13423000000);
 assert.equal(r.packet.sources[0].filed,'2026-11-03');assert.equal(r.packet.sources[0].periodEnd,'2026-09-26');
});
