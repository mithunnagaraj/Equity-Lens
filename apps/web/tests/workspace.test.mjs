import test from 'node:test';import assert from 'node:assert/strict';
import {normalizeItem,summarizeWorkspace} from '../lib/workspace.mjs';
const today='2026-12-07',base={slot:1,kind:'holding',list_name:'Sample',symbol:'TEST',exchange:'NASDAQ',currency:'USD',asset_type:'equity',sector:'Technology',quantity:'1.25',cost_total:'20.00',price:'24.12',price_date:'2026-12-04',price_source:'Synthetic QA',target_price:'24',direction:'above',thesis:'Review earnings',review_date:today};
test('fractional snapshots use exact decimals, separate CAD and USD and calculate only known gains',()=>{
 const r=summarizeWorkspace([base,{...base,slot:2,symbol:'OTHER',currency:'CAD',price:'40'}],today);
 assert.equal(r.groups.length,2);const usd=r.groups.find(x=>x.currency==='USD');assert.equal(usd.fullValue,30.15);assert.equal(usd.unrealizedGain,10.15);assert.equal(usd.largestWeight,1);assert.equal(usd.hhi,1);assert.equal(r.alerts.length,4);
});
test('missing or stale price suppresses complete totals, weights, stress and returns',()=>{
 const r=summarizeWorkspace([base,{...base,slot:2,symbol:'OTHER',price_date:'2026-11-01'}],today).groups[0];
 assert.equal(r.priced,1);assert.equal(r.fullValue,null);assert.equal(r.pricedSubtotal,30.15);assert.equal(r.largestWeight,null);assert.equal(r.stressChange,null);assert.equal(r.unrealizedGain,null);
});
test('reject future prices, malformed amounts, missing source, invalid identity; zero cost yields null percent',()=>{
 for(const bad of [{...base,price_date:'2026-12-08'},{...base,quantity:'-1'},{...base,quantity:'0'},{...base,price_source:''},{...base,symbol:'../bad'},{...base,price:'1e3'}])assert.throws(()=>normalizeItem(bad,today));
 const z=summarizeWorkspace([{...base,cost_total:'0'}],today).groups[0];assert.equal(z.unrealizedGain,30.15);assert.equal(z.unrealizedReturn,null);
});
test('watch items cannot create value; ETF exposure remains separate from direct sector exposure',()=>{
 const x=normalizeItem({...base,kind:'watch'},today);assert.equal(x.quantity,null);assert.equal(x.cost_total,null);
 const r=summarizeWorkspace([base,{...base,slot:2,symbol:'ETF',asset_type:'etf'}],today);assert.equal(r.groups[0].fullValue,60.3);assert.equal(r.groups[0].hhi,.5);assert.ok(r.groups[0].exposures.some(x=>x.label==='ETF (no look-through)'));
});
