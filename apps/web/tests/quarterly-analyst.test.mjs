import test from 'node:test';import assert from 'node:assert/strict';
import {normalizeAnnual} from '@equitylens/financial-data/sec';
import {buildReport,defaultAssumptions,interpretationPrompt} from '@equitylens/research-engine/single';
import {comparisonPacket} from '@equitylens/research-engine/compare';
import {security,submissions,companyFacts,now} from './fixtures/annual.mjs';
const accession='0000001234-26-000009',filed='2027-02-12',end='2026-12-31',start='2026-10-01',priorEnd='2025-12-31',priorStart='2025-10-01';
const asOf=new Date('2027-02-20T12:00:00Z');
function fixture(){
 const sub=structuredClone(submissions),f=structuredClone(companyFacts),us=f.facts['us-gaap'];
 for(const values of Object.values(sub.filings.recent))values.splice(2,1); // Remove unrelated future fixture 10-Q.
 for(const [k,v] of Object.entries({form:'10-Q',accessionNumber:accession,reportDate:end,filingDate:filed}))sub.filings.recent[k].push(v);
 // Synthetic quarterly facts (no real issuer data). The quarter is later than the fixture's annual period.
 const rec=(val,st,en)=>({val,start:st,end:en,accn:accession,form:'10-Q',filed});
 const put=(tag,unit,a,b)=>{us[tag]??={units:{}};us[tag].units[unit]??=[];us[tag].units[unit].push(rec(a,start,end),rec(b,priorStart,priorEnd));};
 put('RevenueFromContractWithCustomerExcludingAssessedTax','USD',300,240);
 put('OperatingIncomeLoss','USD',60,40);put('NetIncomeLoss','USD',45,30);
 put('EarningsPerShareDiluted','USD/shares',.45,.30);
 us.RevenueFromContractWithCustomerExcludingAssessedTax.units.USD.push(rec(900,'2026-02-15',end));
 return {sub,f,us};
}
const normalize=({sub,f})=>normalizeAnnual(security,sub,f,asOf);
const m=(r,id)=>r.metrics.find(x=>x.id===id);
test('quarterly normalization uses exact filing and 3-month dates, ignores YTD and compares same accession',()=>{
 const q=normalize(fixture()).quarterly;
 assert.equal(q.status,'available');assert.equal(q.current.fields.revenue.value,300);assert.equal(q.prior.fields.revenue.value,240);
 assert.equal(q.current.fields.dilutedEPS.value,.45);assert.equal(q.prior.fields.dilutedEPS.value,.30);
 assert.equal(q.source.form,'10-Q');assert.equal(q.source.id,'Q1');assert.match(q.source.url,/000000123426000009/);assert.equal(q.superseded,false);
});
test('quarterly evidence rejects mismatched currency, conflicting facts, and future or amended filings',()=>{
 const a=fixture();a.us.NetIncomeLoss.units.USD.push({...a.us.NetIncomeLoss.units.USD.at(-2),val:999});
 const r=normalize(a);assert.equal(r.quarterly.current.fields.netIncome.value,null);
 const b=fixture();for(const [k,v] of Object.entries({form:'10-Q/A',accessionNumber:'0000001234-26-000010',reportDate:end,filingDate:'2027-02-15'}))b.sub.filings.recent[k].push(v);
 assert.equal(normalize(b).quarterly.status,'unavailable');assert.match(normalize(b).quarterly.reason,/amendment/);
 const c=fixture();c.sub.filings.recent.filingDate[c.sub.filings.recent.filingDate.length-1]='2027-03-01';
 assert.equal(normalize(c).quarterly.status,'unavailable');
 const d=fixture();d.us.NetIncomeLoss.units.USD=d.us.NetIncomeLoss.units.USD.filter(x=>x.accn!==accession);
 assert.equal(normalize(d).quarterly.current.fields.netIncome.value,null);
});
test('analyst metrics are numeric, dated, evidence-linked and identical in single and comparison packets',()=>{
 const r=buildReport(normalize(fixture()),defaultAssumptions);
 assert.equal(m(r,'Q1R').value,300);assert.equal(m(r,'Q1G').value,.25);assert.equal(m(r,'Q1N').value,.15);assert.equal(m(r,'Q1E').value,.45);
 assert.equal(m(r,'A3').value,250/150);assert.equal(m(r,'A4').value,.4);assert.equal(m(r,'A5').value,.5);
 assert.equal(m(r,'A2'),undefined);assert.equal(m(r,'A6'),undefined);
 const a=JSON.parse(interpretationPrompt(r));const b=JSON.parse(comparisonPacket(r).prompt);
 assert.deepEqual(a.metrics,b.metrics);assert.equal(a.metrics.find(x=>x.id==='Q1R').periodEnd,end);assert.deepEqual(m(r,'Q1R').evidence,['Q1']);
 assert.equal(r.packet.sources.find(x=>x.id==='Q1').periodEnd,end);
});
test('stale or superseded quarters are labeled and omitted from current AI metrics',()=>{
 const p=normalize(fixture());p.quarterly.superseded=true;
 assert.equal(m(buildReport(p,defaultAssumptions),'Q1R'),undefined);
 p.quarterly.superseded=false;p.quarterly.stale=true;
 assert.equal(m(buildReport(p,defaultAssumptions),'Q1R'),undefined);
});
test('annual current ratio, gross margin and weighted-average shares use original facts; banks suppress current ratio',()=>{
 const p=normalizeAnnual(security,submissions,companyFacts,now);
 const [a,b]=p.statements;const set=(s,k,value)=>{s.fields[k]={value};};
 set(a,'grossProfit',400);set(a,'currentAssets',200);set(a,'currentLiabilities',100);set(a,'dilutedWeightedShares',100);set(b,'dilutedWeightedShares',110);
 let r=buildReport(p,defaultAssumptions);
 assert.equal(m(r,'A1').value,.4);assert.equal(m(r,'A2').value,2);assert.ok(Math.abs(m(r,'A6').value+10/110)<1e-12);
 p.security.sic='6021';r=buildReport(p,defaultAssumptions);assert.equal(m(r,'A2'),undefined);
});

test('overlapping annual and quarterly periods fail closed; differing revenue tags do not imply comparable growth',()=>{
 const p=fixture();for(const tag of Object.values(p.us))for(const rows of Object.values(tag.units))for(const x of rows)if(x.accn===accession&&x.start===start)x.start='2026-09-29';
 assert.equal(normalize(p).quarterly.status,'unavailable');assert.match(normalize(p).quarterly.reason,/overlaps/);
 const r=normalize(fixture());r.quarterly.prior.fields.revenue.tag='us-gaap:DifferentRevenueConcept';assert.equal(m(buildReport(r,defaultAssumptions),'Q1G'),undefined);
});
