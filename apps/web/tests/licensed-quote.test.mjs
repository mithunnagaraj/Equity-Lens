import test from 'node:test';import assert from 'node:assert/strict';
import {quoteConfig,approvedSymbol,fetchLicensedQuote} from '@equitylens/financial-data/quote';
const env={EQUITYLENS_QUOTE_LICENSE_APPROVED:'yes',EQUITYLENS_ALPHA_VANTAGE_KEY:'synthetic-test-key',EQUITYLENS_QUOTE_INSTRUMENTS:JSON.stringify({'TEST|NASDAQ':'TEST'})};
const now=new Date('2026-12-06T12:00:00Z');
const data={'Global Quote':{'01. symbol':'TEST','05. price':'42.50','07. latest trading day':'2026-12-04'}};
test('licensed feed is disabled without approval, key and explicit verified listing map',()=>{
 assert.equal(quoteConfig({}),null);assert.equal(quoteConfig({...env,EQUITYLENS_QUOTE_LICENSE_APPROVED:'no'}),null);
 assert.equal(quoteConfig({...env,EQUITYLENS_QUOTE_INSTRUMENTS:'[]'}),null);
 const c=quoteConfig(env);assert.equal(approvedSymbol(c,'TEST','Nasdaq'),'TEST');assert.throws(()=>approvedSymbol(c,'TEST','NYSE'));assert.throws(()=>approvedSymbol(c,'OTHER','Nasdaq'));assert.throws(()=>approvedSymbol(c,'../test','Nasdaq'));
});
test('quote uses fixed host, exact approved symbol, recent date, no redirects or key in output',async()=>{
 const c=quoteConfig(env);const q=await fetchLicensedQuote(c,'TEST','Nasdaq',{now,fetcher:async(url,opts)=>{
  const u=new URL(url);assert.equal(u.origin,'https://www.alphavantage.co');assert.equal(u.pathname,'/query');assert.equal(u.searchParams.get('function'),'GLOBAL_QUOTE');assert.equal(u.searchParams.get('symbol'),'TEST');assert.equal(u.searchParams.get('apikey'),c.key);assert.equal(opts.redirect,'error');return Response.json(data);
 }});
 assert.equal(q.price,42.5);assert.equal(q.asOf,'2026-12-04');assert.equal(q.type,'end_of_day');assert.equal(q.sameShareBasis,false);assert.ok(!JSON.stringify(q).includes(c.key));
});
test('stale or wrong symbol, invalid prices, quota and provider errors are unavailable without raw payload or key',async()=>{
 const c=quoteConfig(env);
 for(const bad of [{Information:'secret '+c.key},{Note:'rate limit'}, {'Global Quote':{...data['Global Quote'],'07. latest trading day':'2026-10-01'}},{'Global Quote':{...data['Global Quote'],'01. symbol':'OTHER'}},{'Global Quote':{...data['Global Quote'],'05. price':'0'}},{'Global Quote':{...data['Global Quote'],'07. latest trading day':'2027-01-01'}}]){
  await assert.rejects(()=>fetchLicensedQuote(c,'TEST','Nasdaq',{now,fetcher:async()=>Response.json(bad)}),e=>!e.message.includes(c.key));
 }
 await assert.rejects(()=>fetchLicensedQuote(c,'TEST','Nasdaq',{now,fetcher:async()=>{throw Error('secret '+c.key);}}),e=>!e.message.includes(c.key));
});
