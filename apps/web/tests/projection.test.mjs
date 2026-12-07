import test from 'node:test';import assert from 'node:assert/strict';
import {normalizeAnnual} from '@equitylens/financial-data/sec';
import {buildReport,defaultAssumptions,interpretationPrompt} from '@equitylens/research-engine/single';
import {buildMarketSupplement} from '@equitylens/research-engine/market';
import {buildProjection,projectionTemplate,horizons} from '@equitylens/research-engine/projection';
import {security,submissions,companyFacts,now} from './fixtures/annual.mjs';
const make=()=>buildReport(normalizeAnnual(security,submissions,companyFacts,now),defaultAssumptions);
const quote=(r,patch={})=>({...r,marketSupplement:buildMarketSupplement(r,{symbol:'TEST',exchange:'Nasdaq',currency:'USD',rightsConfirmed:true,quote:{price:30,type:'manual',sameShareBasis:true,asOf:'2026-12-04',source:{label:'Synthetic quote'},...patch}})});
const historical={mode:'historical',shareHistoryConfirmed:true};
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9, a+' != '+b);
function forward(r){
 const f=projectionTemplate(r);
 return {...f,rightsConfirmed:true,shareBasisConfirmed:true,source:'Synthetic forward assumptions',rows:f.rows.map((h,i)=>({...h,rationale:'Synthetic earnings and multiples',scenarios:[{name:'bear',eps:1+i*.2,pe:15},{name:'base',eps:2+i*.2,pe:20},{name:'bull',eps:3+i*.2,pe:25}]}))};
}
test('every report has five requested horizons with explicit unavailability when quote or assumptions are absent',()=>{
 const r=make(),p=buildProjection(r);assert.deepEqual(p.rows.map(x=>x.months),[3,6,12,36,60]);assert.ok(p.rows.every(x=>x.status==='unavailable'&&x.scenarios.length===0));assert.equal(p.referencePrice,null);
 const q=quote(r),next=buildProjection(q);assert.equal(next.referencePrice,30);assert.equal(next.rows[2].targetDate,'2027-12-04');assert.ok(next.rows.every(x=>x.status==='unavailable'));
});
test('historical illustration derives earnings growth and annual PE from actual fixture and reproduces all price horizons',()=>{
 const r=make();r.packet.statements[1].fields.dilutedEPS.value=1.25;
 const q=quote(r),p=buildProjection(q,historical);assert.equal(p.method,'historical_sensitivity');close(p.historical.growth,.2);assert.equal(p.historical.basePE,20);assert.deepEqual(p.historical.evidence,['F1','F2']);
 assert.equal(p.rows.length,5);
 for(const row of p.rows){assert.equal(row.status,'calculated');const t=row.months/12;
  close(row.scenarios[0].price,1.5*(1.12**t)*16);close(row.scenarios[1].price,1.5*(1.2**t)*20);close(row.scenarios[2].price,1.5*(1.28**t)*24);
  close(row.scenarios[1].priceChange,1.2**t-1);
  if(row.months<12)assert.equal(row.scenarios[1].annualizedPriceChange,null);else close(row.scenarios[1].annualizedPriceChange,.2);
 }
 assert.ok(p.warnings.some(w=>w.includes('mechanical what-if')));
});
test('historical model requires comparable share basis and suppresses excessive growth and missing EPS',()=>{
 const r=make(),q=quote(r);assert.ok(buildProjection(q,historical).rows.every(x=>x.status==='unavailable')); // 50% historical growth exceeds guardrail
 assert.ok(buildProjection(q,{mode:'historical'}).rows.every(x=>x.status==='unavailable'));
 r.packet.statements[1].fields.dilutedEPS.value=null;assert.ok(buildProjection(quote(r),historical).rows.every(x=>x.status==='unavailable'));
 r.packet.statements[1].fields.dilutedEPS.value=1.25;r.packet.statements[1].amended=true;assert.ok(buildProjection(quote(r),historical).rows.every(x=>x.status==='unavailable'));
});
test('ineligible annual facts and stale/incompatible quotes cannot produce forecasts',()=>{
 const r=make();
 for(const p of [{asOf:'2026-11-01'},{sameShareBasis:false}])assert.ok(buildProjection(quote(r,p),historical).rows.every(x=>x.status==='unavailable'));
 const s=make();s.packet.security.sic='6021';assert.ok(buildProjection(quote(s),historical).rows.every(x=>x.status==='unavailable'));
 const z=make();z.packet.statements[0].fields.dilutedEPS.value=-1;assert.ok(buildProjection(quote(z),historical).rows.every(x=>x.status==='unavailable'));
 const a=make();a.packet.statements[0].amended=true;assert.ok(buildProjection(quote(a),historical).rows.every(x=>x.status==='unavailable'));
});
test('forward input dates, formula, returns and partial horizon coverage are deterministic',()=>{
 const r=quote(make()),f=forward(r);f.rows=f.rows.filter(x=>x.months===12||x.months===60);
 const p=buildProjection(r,{mode:'forward',data:f});assert.equal(p.method,'sourced_forward_inputs');assert.equal(p.rows.filter(x=>x.status==='calculated').length,2);assert.equal(p.rows[0].status,'unavailable');
 const one=p.rows[2].scenarios[1];close(one.price,48);close(one.priceChange,.6);close(one.annualizedPriceChange,.6);
 const five=p.rows[4].scenarios[1];close(five.price,56);close(five.annualizedPriceChange,(56/30)**.2-1);assert.equal(p.input.data.source,f.source);
 const r2=quote(make(),{asOf:'2026-11-30'});assert.equal(projectionTemplate(r2).rows[0].targetDate,'2027-02-28');
});
test('forward input rejects wrong instrument, future or stale dates, incompatible basis, duplicate horizons and disordered scenarios',()=>{
 const r=quote(make()),f=forward(r);
 for(const bad of [{...f,symbol:'OTHER'},{...f,currency:'CAD'},{...f,exchange:'NYSE'},{...f,asOf:'2026-12-07'},{...f,asOf:'2026-10-01'},{...f,rightsConfirmed:false},{...f,shareBasisConfirmed:false},{...f,epsBasis:'trailing'},{...f,rows:[f.rows[0],f.rows[0]]},{...f,rows:[{...f.rows[0],targetDate:'2027-01-01'}]},{...f,rows:[{...f.rows[0],scenarios:[{name:'bear',eps:10,pe:30},...f.rows[0].scenarios.slice(1)]}]}])assert.throws(()=>buildProjection(r,{mode:'forward',data:bad}));
});
test('AI metadata does not affect scenario values, and private inputs stay outside AI prompts',()=>{
 const r=quote(make()),f=forward(r),selection={mode:'forward',data:f};const a=buildProjection(r,selection),b=buildProjection({...r,analysis:{status:'comparison'},comparison:{results:[{provider:'openai'}]}},selection);
 assert.deepEqual(a,b);assert.equal(interpretationPrompt({...r,projection:a}),interpretationPrompt(r));assert.ok(!interpretationPrompt(r).includes(f.source));
});
