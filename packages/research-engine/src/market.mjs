// Private, user-supplied dated market context. No network calls or AI requests.
import {cashFlowDcf} from './single.mjs';
const finite=x=>typeof x==='number'&&Number.isFinite(x)&&Math.abs(x)<=1e16;
const pos=x=>finite(x)&&x>0;
const safe=x=>typeof x==='number'&&Number.isFinite(x)&&Math.abs(x)<=1e18?x:null;
const ratio=(a,b)=>finite(a)&&pos(b)?safe(a/b):null;
const date=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const age=(newer,older)=>(Date.parse(newer)-Date.parse(older))/86400000;
const clean=(s,n=160)=>typeof s==='string'&&s.trim().length>0&&s.length<=n&&!/[\u0000-\u001f\u007f<>]/.test(s);
const optionalNumber=(x,nonnegative=false)=>x===undefined||x===null?null:finite(x)&&(!nonnegative||x>=0)?x:fail('Invalid numeric input.');
function fail(message){throw Error(message);}
function source(s,asOf,now){
 if(!s||!clean(s.label)||!date(asOf)||asOf>now)fail('Each input needs a dated source label, not a future date.');
 // The label is plain text, not a link or a fetch instruction.
 return {label:s.label.trim(),asOf};
}
function currentFact(report,name){const v=report.packet.statements[0]?.fields?.[name]?.value;return finite(v)?v:null;}
function median(xs){const a=xs.slice().sort((a,b)=>a-b);return a.length%2?a[(a.length-1)/2]:(a[a.length/2-1]+a[a.length/2])/2;}
const mean=a=>a.reduce((x,y)=>x+y,0)/a.length;
export function movingAverage(closes,n){return closes.length>=n?safe(mean(closes.slice(-n))):null;}
export function wilderRsi(closes,n=14){
 if(closes.length<n+1)return null;
 let gain=0,loss=0;
 for(let i=1;i<=n;i++){const d=closes[i]-closes[i-1];gain+=Math.max(d,0);loss+=Math.max(-d,0);}
 gain/=n;loss/=n;
 for(let i=n+1;i<closes.length;i++){const d=closes[i]-closes[i-1];gain=(gain*(n-1)+Math.max(d,0))/n;loss=(loss*(n-1)+Math.max(-d,0))/n;}
 return loss===0?(gain===0?50:100):gain===0?0:100-100/(1+gain/loss);
}
export function normalizeMarket(input,report){
 if(!input||typeof input!=='object'||Array.isArray(input)||input.rightsConfirmed!==true)fail('Confirm you are authorized to use the imported data.');
 const now=report.generatedAt.slice(0,10),identity=report.packet.security;
 if(input.symbol!==identity.symbol||typeof input.exchange!=='string'||input.exchange.toLowerCase()!==identity.exchange.toLowerCase()||input.currency!==identity.currency)fail('Market data must match the report ticker, exchange and currency exactly.');
 const result={symbol:identity.symbol,exchange:identity.exchange,currency:identity.currency,rightsConfirmed:true,quote:null,history:null,peers:[],analyst:null,business:null,fcff:null};
 if(input.quote!==undefined&&input.quote!==null){
  const q=input.quote;if(!pos(q.price)||!['manual','delayed','end_of_day'].includes(q.type)||typeof q.sameShareBasis!=='boolean')fail('Invalid quote or share-basis declaration.');
  result.quote={price:q.price,type:q.type,sameShareBasis:q.sameShareBasis,source:source(q.source,q.asOf,now)};
 }
 if(input.history!==undefined&&input.history!==null){
  const h=input.history;
  if(!Array.isArray(h.rows)||h.rows.length<2||h.rows.length>260||h.adjustment!=='split_adjusted'||h.completeSessions!==true)fail('History requires 2–260 consecutive trading-session closes on a consistent split-adjusted basis.');
  const rows=h.rows.map(r=>{if(!r||!date(r.date)||r.date>now||!pos(r.close))fail('Invalid history row.');return {date:r.date,close:r.close};}).sort((a,b)=>a.date.localeCompare(b.date));
  if(new Set(rows.map(r=>r.date)).size!==rows.length||rows.some((r,i)=>i&&age(r.date,rows[i-1].date)>10))fail('History has duplicate dates or a gap exceeding ten calendar days.');
  result.history={rows,adjustment:h.adjustment,completeSessions:true,source:source(h.source,rows.at(-1).date,now)};
 }
 if(input.peers!==undefined){
  if(!Array.isArray(input.peers)||input.peers.length>8)fail('Supply at most eight comparable peers.');
  const seen=new Set();
  result.peers=input.peers.map(p=>{
   if(!p||typeof p.symbol!=='string'||! /^[A-Z0-9][A-Z0-9.-]{0,11}$/.test(p.symbol)||!clean(p.exchange,40)||!['USD','CAD'].includes(p.currency)||p.comparable!==true||!date(p.periodEnd)||p.periodEnd>p.asOf||!date(p.asOf)||p.asOf>now)fail('Each peer requires identity, comparable annual period and explicit comparability confirmation.');
   const id=p.symbol+'|'+p.exchange.toLowerCase();if(seen.has(id)||p.symbol===identity.symbol&&p.exchange.toLowerCase()===identity.exchange.toLowerCase())fail('Duplicate peer or target issuer.');
   seen.add(id);
   const pe=optionalNumber(p.pe,true),pb=optionalNumber(p.pb,true);
   if(pe===0||pb===0||pe===null&&pb===null)fail('Each peer must have at least one positive multiple.');
   return {symbol:p.symbol,exchange:p.exchange,currency:p.currency,periodEnd:p.periodEnd,pe,pb,comparable:true,source:source(p.source,p.asOf,now)};
  });
 }
 if(input.analyst!==undefined&&input.analyst!==null){
  const a=input.analyst;if(!pos(a.meanTarget)||!Number.isSafeInteger(a.count)||a.count<1||a.count>1000||a.horizonMonths!==12||a.currency!==identity.currency)fail('Analyst snapshot requires a positive mean, count, currency and twelve-month horizon.');
  result.analyst={meanTarget:a.meanTarget,count:a.count,horizonMonths:12,currency:a.currency,source:source(a.source,a.asOf,now)};
 }
 if(input.business!==undefined&&input.business!==null){
  const b=input.business;if(!clean(b.description,1800))fail('Business context must be concise plain text.');
  result.business={description:b.description.trim(),source:source(b.source,b.asOf,now)};
 }
 if(input.fcff!==undefined&&input.fcff!==null){
  const f=input.fcff,period=report.packet.statements[0].periodEnd;
  if(f.periodEnd!==period||!finite(f.taxRate)||f.taxRate<0||f.taxRate>.5||f.normalized!==true)fail('FCFF requires the selected annual period, an explicit normalized tax rate and input confirmation.');
  const da=optionalNumber(f.depreciation,true),deltaNwc=optionalNumber(f.deltaOperatingWorkingCapital),debt=optionalNumber(f.interestBearingDebt,true),cash=optionalNumber(f.excessCash,true),other=optionalNumber(f.otherEquityBridge);
  if([da,deltaNwc,debt,cash,other].some(x=>x===null))fail('All FCFF bridge inputs are required; enter an explicit zero only when supported.');
  if(f.bridgeDate!==period)fail('The debt/cash bridge must use the same annual balance sheet date.');
  result.fcff={periodEnd:period,bridgeDate:f.bridgeDate,taxRate:f.taxRate,depreciation:da,deltaOperatingWorkingCapital:deltaNwc,interestBearingDebt:debt,excessCash:cash,otherEquityBridge:other,normalized:true,source:source(f.source,f.asOf,now)};
 }
 return result;
}
export function buildMarketSupplement(report,input){
 const data=normalizeMarket(input,report),now=report.generatedAt.slice(0,10),latest=report.packet.statements[0],prior=report.packet.statements[1],period=latest.periodEnd;
 const warnings=['Imported context is user-supplied and not independently verified. It is not sent to any AI provider. Data rights and comparability are the importer’s responsibility.','No real-time price feed, automatic analyst feed, total-return history, or recommendation is implied.'];
 const q=data.quote,price=q&&age(now,q.source.asOf)<=7?q.price:null;
 if(q&&price===null)warnings.push('Quote exceeds the seven-calendar-day freshness threshold; price-based ratios are suppressed.');
 const validAnnual=!latest.amended&&age(now,period)<=450&&!!latest.periodStart;
 const basis=price!==null&&q.sameShareBasis&&q.source.asOf>=period&&validAnnual;
 if(q&&price!==null&&!basis)warnings.push('Annual valuation ratios require a current annual period, a quote after period end and confirmed identical share/split basis.');
 const shares=report.assumptions.shares??null,eps=currentFact(report,'dilutedEPS'),equity=currentFact(report,'equity'),income=currentFact(report,'netIncome');
 const pe=basis?ratio(price,eps):null;
 const marketCap=basis&&pos(shares)?safe(price*shares):null;
 const pb=marketCap!==null?ratio(marketCap,equity):null;
 const pSales=marketCap!==null?ratio(marketCap,currentFact(report,'revenue')):null;
 const priorEquity=prior?.fields?.equity?.value??null,comparablePrior=prior&& !prior.amended&&Math.abs(age(period,prior.periodEnd)-365)<=35;
 const roe=validAnnual&&comparablePrior&&pos(equity)&&pos(priorEquity)?ratio(income,(equity+priorEquity)/2):null;
 const financial=/^[0-9]{4}$/.test(report.packet.security.sic??'')&&Number(report.packet.security.sic)>=6000&&Number(report.packet.security.sic)<=6999;
 const method=financial?'P/B and ROE for financial/insurance/real-estate classifications; further industry-specific analysis required.':'Annual P/E, P/B and P/S; not forward or trailing-twelve-month metrics.';
 const peerRows=data.peers.map(p=>({...p,eligible:validAnnual&&age(now,p.source.asOf)<=7&&age(p.source.asOf,p.periodEnd)<=450&&Math.abs(age(period,p.periodEnd))<=90&&price!==null&&Math.abs(age(q.source.asOf,p.source.asOf))<=3}));
 const relative=(field,subject,denominator)=>{
  const peers=peerRows.filter(p=>p.eligible&&pos(p[field])).map(p=>p[field]);
  if(peers.length<2||!pos(subject)||!pos(denominator))return {peerCount:peers.length,median:null,relativeDifference:null,illustrativePerShare:null};
  const m=median(peers);
  return {peerCount:peers.length,median:m,relativeDifference:safe(subject/m-1),illustrativePerShare:safe(m*denominator)};
 };
 const relativeValuation={pe:relative('pe',pe,eps),pb:relative('pb',pb,pos(shares)?ratio(equity,shares):null),peers:peerRows};
 const h=data.history;let technical=null;
 if(h){
  const closes=h.rows.map(r=>r.close),last=closes.at(-1),stale=age(now,h.source.asOf)>7;
  if(stale)warnings.push('Historical series is stale; technical indicators suppressed.');
  const sma=n=>stale?null:movingAverage(closes,n);
  technical={asOf:h.source.asOf,sessions:closes.length,stale,lastClose:last,sma20:sma(20),sma50:sma(50),sma200:sma(200),rsi14:stale?null:wilderRsi(closes),range20:stale||closes.length<20?null:{low:Math.min(...closes.slice(-20)),high:Math.max(...closes.slice(-20))},return20:stale||closes.length<21?null:safe(last/closes.at(-21)-1)};
 }
 let fcff=null;
 if(data.fcff){
  const f=data.fcff,ebit=currentFact(report,'operatingIncome'),capex=currentFact(report,'capitalExpenditure'),reasons=[];
  if(financial||!report.packet.security.sic)reasons.push('FCFF not appropriate for this or an unknown industry classification.');
  if(!validAnnual)reasons.push('Annual filing is stale, amended or period ambiguous.');
  if(!finite(ebit)||!finite(capex)||capex<0)reasons.push('Operating income or capital expenditure unavailable.');
  const base=reasons.length?null:safe(ebit*(1-f.taxRate)+f.depreciation-capex-f.deltaOperatingWorkingCapital);
  if(base===null||base<=0)reasons.push('Positive normalized FCFF is required.');
  const bridge=f.excessCash-f.interestBearingDebt+f.otherEquityBridge;
  const calc=s=>{
   const d=reasons.length?null:cashFlowDcf(base,report.assumptions.horizon,s);
   const enterpriseValue=d?.presentValue??null,equityValue=enterpriseValue===null?null:safe(enterpriseValue+bridge);
   return {enterpriseValue,equityValue,perShare:equityValue!==null&&equityValue>=0&&pos(shares)?safe(equityValue/shares):null,terminalValueShare:d?.terminalValueShare??null};
  };
  const baseScenario=report.assumptions.scenarios.find(s=>s.name==='base');
  fcff={baseCashFlow:base,bridge,reasons,method:'Illustrative FCFF (annual EBIT × (1−tax) + D&A − capex − change in operating NWC); discount rates interpreted as WACC.',scenarios:report.assumptions.scenarios.map(s=>({name:s.name,...calc(s)})),sensitivity:[-.01,0,.01].flatMap(w=>[-.005,0,.005].map(g=>({discount:baseScenario.discount+w,terminalGrowth:baseScenario.terminalGrowth+g,...calc({...baseScenario,discount:baseScenario.discount+w,terminalGrowth:baseScenario.terminalGrowth+g})})))};
 }
 const a=data.analyst,analyst=a?{...a,stale:age(now,a.source.asOf)>30,impliedDifference:price!==null&&age(now,a.source.asOf)<=30&&Math.abs(age(q.source.asOf,a.source.asOf))<=7?safe(a.meanTarget/price-1):null}:null;
 return {version:'2.1-alpha',input:data,quote:{reportedPrice:q?.price??null,usablePrice:price},multiples:{method,pe,pb,pSales,marketCap,roe},relativeValuation,technical,fcff,analyst,warnings};
}
