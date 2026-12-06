import test from 'node:test';import assert from 'node:assert/strict';
import {resolveTicker,annualFilings,normalizeAnnual,getAnnualEvidence,validateTicker} from '@equitylens/financial-data/sec';
import {directory,submissions,companyFacts,security,now} from './fixtures/annual.mjs';
test('ticker directory resolves a unique company and rejects ambiguity or unsupported ticker',()=>{
 assert.deepEqual(resolveTicker(directory,'TEST'),security);
 const d=structuredClone(directory);d.data.push([1235,'Other Corp','TEST','NYSE']);
 assert.throws(()=>resolveTicker(d,'TEST'),/ambiguous/);assert.equal(resolveTicker(d,'TEST','NYSE').cik,'0000001235');
 assert.throws(()=>resolveTicker(directory,'MISSING'),/not found/);assert.equal(validateTicker('../secret'),false);
});
test('annual filings exclude quarterly and future entries, annotate amendments',()=>{
 const d=structuredClone(submissions);for(const [k,v] of Object.entries({form:'10-K/A',accessionNumber:'0000001234-26-000003',reportDate:'2026-09-30',filingDate:'2026-12-01'}))d.filings.recent[k].push(v);
 const r=annualFilings(d,'2026-12-06');assert.equal(r.length,2);assert.equal(r[0].amended,true);assert.equal(r[1].amended,false);
});
test('normalization preserves filing-specific values and provenance',()=>{
 const p=normalizeAnnual(security,submissions,companyFacts,now);assert.equal(p.statements.length,2);const a=p.statements[0];assert.equal(a.fields.revenue.value,1000);assert.equal(a.fields.dilutedEPS.unit,'USD/shares');assert.equal(a.fields.cash.value,100);assert.equal(a.fields.operatingCashFlow.periodStart,'2025-10-01');assert.match(a.source.url,/sec\.gov\/Archives\/edgar\/data\/1234\/000000123426000001/);assert.equal(p.prices.length,0);assert.equal(p.security.sic,'3571');
});
test('exclude wrong accession, quarterly duration, wrong currency and conflicting annual values',()=>{
 const f=structuredClone(companyFacts),us=f.facts['us-gaap'];
 const original=us.RevenueFromContractWithCustomerExcludingAssessedTax.units.USD[0];
 us.RevenueFromContractWithCustomerExcludingAssessedTax.units.USD.push({...original,accn:'0000001234-27-000001',val:999999},{...original,start:'2026-07-01',val:7777});
 us.NetIncomeLoss.units.USD.push({...us.NetIncomeLoss.units.USD[0],val:9999});
 us.Assets.units.CAD=us.Assets.units.USD;delete us.Assets.units.USD;
 const s=normalizeAnnual(security,submissions,f,now).statements[0];
 assert.equal(s.fields.revenue.value,1000);assert.equal(s.fields.netIncome.value,null);assert.equal(s.fields.assets.value,null);
});
test('refuse identity mismatch and non US GAAP',()=>{assert.throws(()=>normalizeAnnual(security,{...submissions,cik:2},companyFacts,now),/identity mismatch/);assert.throws(()=>normalizeAnnual(security,submissions,{...companyFacts,facts:{}},now),/US GAAP/);});
test('EDGAR adapter uses fixed official hosts, contact, no redirects and no API token',async()=>{
 const requests=[];
 const p=await getAnnualEvidence('TEST',undefined,{contact:'test@example.com',now,fetcher:async(url,init)=>{requests.push(url);assert.equal(init.redirect,'error');assert.match(init.headers['User-Agent'],/test@example.com/);return Response.json(url.includes('company_tickers_exchange')?directory:url.includes('/submissions/')?submissions:companyFacts);}});
 assert.equal(p.statements[0].fields.revenue.value,1000);assert.equal(requests.length,3);assert.ok(requests.every(x=>['www.sec.gov','data.sec.gov'].includes(new URL(x).hostname)));
 await assert.rejects(()=>getAnnualEvidence('TEST',undefined,{contact:''}),/SEC_CONTACT/);
});
