import test from 'node:test';import assert from 'node:assert/strict';
import {normalizeAnnual} from '@equitylens/financial-data/sec';
import {buildReport,defaultAssumptions,interpretationPrompt} from '@equitylens/research-engine/single';
import {buildMarketSupplement,normalizeMarket,movingAverage,wilderRsi} from '@equitylens/research-engine/market';
import {security,submissions,companyFacts,now} from './fixtures/annual.mjs';
const report=()=>buildReport(normalizeAnnual(security,submissions,companyFacts,now),{...defaultAssumptions,shares:100});
const source={label:'Synthetic licensed fixture'};
const input=()=>({symbol:'TEST',exchange:'Nasdaq',currency:'USD',rightsConfirmed:true,quote:{price:15,type:'end_of_day',sameShareBasis:true,asOf:'2026-12-04',source}});
const peer=(symbol,pe,pb)=>({symbol,exchange:'NYSE',currency:'USD',periodEnd:'2026-09-30',asOf:'2026-12-04',source,comparable:true,pe,pb});
const fcff=()=>({periodEnd:'2026-09-30',bridgeDate:'2026-09-30',taxRate:.25,depreciation:30,deltaOperatingWorkingCapital:10,interestBearingDebt:100,excessCash:30,otherEquityBridge:0,normalized:true,asOf:'2026-12-04',source});
test('quote ratios use annual facts and explicit share count; input provenance preserved',()=>{
 const r=report(),m=buildMarketSupplement(r,input());
 assert.equal(m.multiples.pe,10);assert.equal(m.multiples.marketCap,1500);assert.equal(m.multiples.pb,3.75);assert.equal(m.multiples.pSales,1.5);assert.equal(m.multiples.roe,.4);
 assert.equal(m.input.quote.source.asOf,'2026-12-04');assert.equal(m.input.quote.source.label,source.label);
 assert.equal(buildMarketSupplement({...r,assumptions:{...r.assumptions,shares:null}},input()).multiples.pb,null);
});
test('reject wrong identity, missing rights, unknown quote type, future date and invalid numbers',()=>{
 for(const i of [{...input(),symbol:'OTHER'},{...input(),currency:'CAD'},{...input(),exchange:'NYSE'},{...input(),rightsConfirmed:false},{...input(),quote:{...input().quote,type:'live'}},{...input(),quote:{...input().quote,asOf:'2027-01-01'}},{...input(),quote:{...input().quote,price:-1}}])assert.throws(()=>normalizeMarket(i,report()));
});
test('stale, incompatible or amended data suppress annual price-based measures',()=>{
 const r=report();let m=buildMarketSupplement(r,{...input(),quote:{...input().quote,asOf:'2026-11-01'}});assert.equal(m.quote.usablePrice,null);assert.equal(m.multiples.pe,null);
 m=buildMarketSupplement(r,{...input(),quote:{...input().quote,sameShareBasis:false}});assert.equal(m.multiples.pe,null);assert.equal(m.multiples.marketCap,null);
 r.packet.statements[0].amended=true;assert.equal(buildMarketSupplement(r,input()).multiples.pe,null);
});
test('relative valuation requires at least two aligned peers; median and difference reproducible',()=>{
 const r=report(),a=peer('PEER1',12,3),b=peer('PEER2',16,5);
 let m=buildMarketSupplement(r,{...input(),peers:[a,b]});assert.equal(m.relativeValuation.pe.median,14);assert.equal(m.relativeValuation.pe.illustrativePerShare,21);assert.ok(Math.abs(m.relativeValuation.pe.relativeDifference-(10/14-1))<1e-10);assert.equal(m.relativeValuation.pb.illustrativePerShare,16);
 m=buildMarketSupplement(r,{...input(),peers:[a,{...b,asOf:'2026-11-01'}]});assert.equal(m.relativeValuation.pe.median,null);assert.throws(()=>buildMarketSupplement(r,{...input(),peers:[a,a]}));
});
test('technical calculations are based on consistent imported closes, not calendar days',()=>{
 const rows=Array.from({length:21},(_,i)=>({date:new Date(Date.UTC(2026,10,14+i)).toISOString().slice(0,10),close:100+i}));
 const h={rows,adjustment:'split_adjusted',completeSessions:true,source};
 const m=buildMarketSupplement(report(),{...input(),history:h});
 assert.equal(m.technical.sma20,110.5);assert.equal(m.technical.sma50,null);assert.equal(m.technical.rsi14,100);assert.equal(m.technical.range20.low,101);assert.ok(Math.abs(m.technical.return20-.2)<1e-10);
 assert.equal(wilderRsi(Array(15).fill(20)),50);assert.equal(wilderRsi(Array.from({length:15},(_,i)=>20-i)),0);assert.equal(movingAverage([1,2],3),null);
 assert.throws(()=>buildMarketSupplement(report(),{...input(),history:{...h,rows:[rows[0],rows[0]]}}));
 assert.throws(()=>buildMarketSupplement(report(),{...input(),history:{...h,adjustment:'unknown'}}));
});
test('FCFF uses after-tax EBIT, D&A, capex and working capital with explicit equity bridge',()=>{
 const r=report(),m=buildMarketSupplement(r,{...input(),fcff:fcff()});
 assert.equal(m.fcff.baseCashFlow,120);assert.equal(m.fcff.bridge,-70);assert.equal(m.fcff.sensitivity.length,9);
 const b=m.fcff.scenarios.find(s=>s.name==='base');assert.ok(b.enterpriseValue>0);assert.equal(b.equityValue,b.enterpriseValue-70);assert.equal(b.perShare,b.equityValue/100);
 const center=m.fcff.sensitivity.find(s=>s.discount===.1&&s.terminalGrowth===.02);assert.equal(center.equityValue,b.equityValue);
 assert.throws(()=>buildMarketSupplement(r,{...input(),fcff:{...fcff(),interestBearingDebt:null}}));
 assert.throws(()=>buildMarketSupplement(r,{...input(),fcff:{...fcff(),bridgeDate:'2026-09-29'}}));
 r.packet.security.sic='6021';assert.ok(buildMarketSupplement(r,{...input(),fcff:fcff()}).fcff.scenarios.every(s=>s.enterpriseValue===null));
});
test('analyst snapshot and business note are labeled unverified; private context excluded from AI prompt',()=>{
 const r=report(),before=interpretationPrompt(r);
 const analyst={meanTarget:18,count:5,horizonMonths:12,currency:'USD',source,asOf:'2026-12-03'};
 const m=buildMarketSupplement(r,{...input(),analyst,business:{description:'Synthetic private business context',source,asOf:'2026-12-03'}});
 assert.ok(Math.abs(m.analyst.impliedDifference-.2)<1e-10);
 assert.equal(buildMarketSupplement(r,{...input(),analyst:{...analyst,asOf:'2026-10-01'}}).analyst.impliedDifference,null);
 r.marketSupplement=m;assert.equal(interpretationPrompt(r),before);assert.ok(!interpretationPrompt(r).includes('Synthetic private'));
});
test('official filing metadata excludes future filings and uses fixed SEC links',()=>{
 const r=report();assert.equal(r.packet.recentFilings.length,2);assert.ok(r.packet.recentFilings.every(f=>f.url.startsWith('https://www.sec.gov/Archives/edgar/data/1234/')));assert.equal(r.packet.statements[0].fields.depreciation.value,null);
});
