import test from 'node:test';import assert from 'node:assert/strict';
import {normalizeAnnual} from '@equitylens/financial-data/sec';
import {buildReport,defaultAssumptions,interpretationPrompt} from '@equitylens/research-engine/single';
import {buildProjection} from '@equitylens/research-engine/projection';
import {normalizeResearch,normalizeResearchPartial,provisionalProjection,researchPrompt,sourceURL,applyResearch,cacheKey,dateAt} from '@equitylens/research-engine/hybrid';
import {security,submissions,companyFacts,now} from './fixtures/annual.mjs';
const report=()=>buildReport(normalizeAnnual(security,submissions,companyFacts,now),defaultAssumptions);
const date='2026-12-06',quoteDate='2026-12-04',url='https://example.com/quote',other='https://example.com/earnings';
const candidate=()=>({version:1,symbol:'TEST',exchange:'Nasdaq',currency:'USD',asOf:date,quote:{price:30,asOf:quoteDate,url},observations:[{category:'business',kind:'fact',text:'Synthetic issuer observation.',asOf:date,url:other}],forward:[{months:12,targetDate:'2027-12-04',asOf:date,url:other,rationale:'Synthetic forward scenario input.',scenarios:[{name:'bear',eps:1,pe:15},{name:'base',eps:2,pe:20},{name:'bull',eps:3,pe:25}]}]});
test('prompt is ticker/date specific, uses schema and avoids secret or private report content',()=>{
 const p=researchPrompt(security,date);assert.ok(p.includes('TEST'));assert.ok(p.includes(date));assert.ok(p.includes('Return ONLY valid JSON'));assert.ok(p.includes('omit rows without evidence'));assert.equal(dateAt('2026-11-30',3),'2027-02-28');
});
test('validate exact identity, fresh dates, strict schema and allowed search-source URLs',()=>{
 const c=candidate(),allowedUrls=new Set([url,other]);assert.deepEqual(normalizeResearch(JSON.stringify(c),security,date,{allowedUrls}),c);
 for(const bad of [{...c,symbol:'OTHER'},{...c,currency:'CAD'},{...c,asOf:'2026-12-05'},{...c,quote:{...c.quote,asOf:'2026-10-01'}},{...c,quote:{...c.quote,url:'https://fabricated.example/quote'}},{...c,observations:[c.observations[0],c.observations[0]]},{...c,forward:[{...c.forward[0],targetDate:'2027-12-05'}]},{...c,forward:[{...c.forward[0],scenarios:[{name:'bear',eps:5,pe:15},...c.forward[0].scenarios.slice(1)]}]},{...c,secret:'not accepted'}])assert.throws(()=>normalizeResearch(bad,security,date,{allowedUrls}));
 assert.throws(()=>normalizeResearch('not json',security,date));
});
test('no automatic link fetch; source links reject credentials, local URLs and unsafe protocols',()=>{
 for(const v of ['javascript:alert(1)','http://example.com','https://user:pass@example.com','https://127.0.0.1/a','https://foo.local/a','https://example.com/?api_key=secret','https://example.com:8443/a'])assert.throws(()=>sourceURL(v));
 assert.equal(sourceURL('https://example.com/a#part'),'https://example.com/a');
});
test('review required before price and forward assumptions are used; calculation remains deterministic',()=>{
 const r=report(),c=candidate();
 assert.throws(()=>applyResearch(r,c));
 assert.throws(()=>applyResearch(r,c,{rightsConfirmed:true,quoteConfirmed:true}));
 const obs=applyResearch(r,c,{rightsConfirmed:true});assert.equal(obs.marketSupplement,null);assert.equal(obs.selection,null);
 const q=applyResearch(r,c,{rightsConfirmed:true,quoteConfirmed:true,shareBasisConfirmed:true});assert.equal(q.marketSupplement.quote.usablePrice,30);assert.equal(q.selection,null);
 const a=applyResearch(r,c,{rightsConfirmed:true,quoteConfirmed:true,shareBasisConfirmed:true,forwardConfirmed:true});
 const p=buildProjection({...r,marketSupplement:a.marketSupplement},a.selection);assert.equal(p.rows[2].scenarios[1].price,40);assert.ok(Math.abs(p.rows[2].scenarios[1].priceChange-1/3)<1e-12);assert.equal(p.rows.filter(x=>x.status==='calculated').length,1);assert.equal(a.webResearch.data.forward[0].url,other);
 assert.equal(interpretationPrompt({...r,webResearch:a.webResearch,marketSupplement:a.marketSupplement}),interpretationPrompt(r));
 r.packet.security.sic='6021';assert.throws(()=>applyResearch(r,c,{rightsConfirmed:true,quoteConfirmed:true,shareBasisConfirmed:true,forwardConfirmed:true}));
});
test('unavailable quote and horizons stay unavailable, same-day cache identity is stable and date-specific',()=>{
 const c={...candidate(),quote:null,forward:[]};assert.equal(normalizeResearch(c,security,date).quote,null);assert.throws(()=>normalizeResearch({...c,forward:candidate().forward},security,date));
 assert.equal(cacheKey(security,date),cacheKey({...security,name:'Other label'},date));assert.notEqual(cacheKey(security,date),cacheKey(security,'2026-12-07'));
});

test('import accepts a single complete JSON fence and normalizes exchange capitalization; rejects incomplete or unrelated text',()=>{
 const c=candidate();assert.deepEqual(normalizeResearch('```json\n'+JSON.stringify(c)+'\n```',security,date),c);
 assert.deepEqual(normalizeResearch(JSON.stringify({...c,exchange:'NASDAQ'}),security,date),c);
 assert.throws(()=>normalizeResearch('Here is the result: '+JSON.stringify(c),security,date),/Invalid JSON/);
 assert.throws(()=>normalizeResearch(JSON.stringify(c).slice(0,-1),security,date),/Invalid JSON/);
 assert.throws(()=>normalizeResearch({...c,asOf:'2026-12-05'},security,date),/UTC date/);
 assert.throws(()=>normalizeResearch({...c,observations:[{...c.observations[0],asOf:'2023-01-01'}]},security,date),/Observation 1/);
 assert.throws(()=>normalizeResearch({...c,forward:[{...c.forward[0],targetDate:'2027-12-05'}]},security,date),/Forward row 1/);
});

test('automated partial research retains valid source-linked rows but never repairs identity or fabricates inputs',()=>{
 const c=candidate(),allowedUrls=new Set([url,other]);c.observations.push({category:'risk',kind:'fact',text:'Unsupported synthetic observation',asOf:date,url:'https://unmatched.example/page'});c.forward.push({...c.forward[0],months:36,targetDate:'2029-12-04',url:'https://unmatched.example/estimate'});
 const p=normalizeResearchPartial(c,security,date,{allowedUrls});assert.equal(p.candidate.quote.price,30);assert.equal(p.candidate.observations.length,1);assert.equal(p.candidate.forward.length,1);assert.equal(p.warnings.length,2);
 assert.throws(()=>normalizeResearchPartial({...c,symbol:'WRONG'},security,date,{allowedUrls}));
});
test('provisional calculation displays available horizon arithmetic without asserting rights, share basis or returns',()=>{
 const r=report(),p=provisionalProjection(r,candidate());assert.equal(p.method,'unreviewed_web_scenarios');assert.equal(p.referencePrice,30);assert.equal(p.rows[2].scenarios[1].price,40);assert.equal(p.rows[2].scenarios[1].priceChange,null);assert.equal(p.rows[2].scenarios[1].annualizedPriceChange,null);assert.equal(p.rows.filter(x=>x.status==='calculated').length,1);assert.equal(r.marketSupplement,undefined);
 r.packet.security.sic='6021';assert.ok(provisionalProjection(r,candidate()).rows.every(x=>x.status==='unavailable'));
});
