// Normalize actual three-month facts and their prior-year comparatives from the SAME 10-Q.
// Do not treat YTD cash flows or six/nine-month income statements as quarterly results.
const day=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const acc=x=>typeof x==='string'&&/^\d{10}-\d{2}-\d{6}$/.test(x);
const days=(a,b)=>(Date.parse(a)-Date.parse(b))/86400000;
const finite=x=>typeof x==='number'&&Number.isFinite(x)&&Math.abs(x)<=1e16;
const specs={
 revenue:[['RevenueFromContractWithCustomerExcludingAssessedTax','Revenues','SalesRevenueNet'],'USD'],
 grossProfit:[['GrossProfit'],'USD'],
 operatingIncome:[['OperatingIncomeLoss'],'USD'],
 netIncome:[['NetIncomeLoss'],'USD'],
 dilutedEPS:[['EarningsPerShareDiluted'],'USD/shares'],
 dilutedWeightedShares:[['WeightedAverageNumberOfDilutedSharesOutstanding'],'shares']
};
function choose(facts,spec,f,periodEnd,start){
 const [tags,unit]=spec;
 for(const tag of tags){
  const xs=facts?.[tag]?.units?.[unit];
  if(!Array.isArray(xs))continue;
  const rows=xs.filter(x=>x&&x.accn===f.accession&&x.form==='10-Q'&&x.filed===f.filed&&day(x.end)&&day(x.start)&&x.end===periodEnd&&days(x.end,x.start)+1>=70&&days(x.end,x.start)+1<=110&&finite(x.val)&&(!start||x.start===start));
  if(!rows.length)continue;
  if(new Set(rows.map(x=>JSON.stringify([x.start,x.val]))).size!==1)return {value:null,unit,periodStart:null,periodEnd,missingReason:'Conflicting quarterly facts.'};
  return {value:rows[0].val,unit,periodStart:rows[0].start,periodEnd,tag:'us-gaap:'+tag};
 }
 return {value:null,unit,periodStart:null,periodEnd,missingReason:'No unambiguous three-month fact in the selected 10-Q.'};
}
export function normalizeQuarter(security,submissions,facts,now,annualEnd){
 const asOf=now.toISOString().slice(0,10),r=submissions.filings.recent;
 const candidates=r.form.map((form,i)=>({form,accession:r.accessionNumber?.[i],filed:r.filingDate?.[i],periodEnd:r.reportDate?.[i]})).filter(f=>['10-Q','10-Q/A'].includes(f.form)&&acc(f.accession)&&day(f.filed)&&day(f.periodEnd)&&f.periodEnd<=f.filed&&f.filed<=asOf);
 const latest=candidates.filter(f=>f.form==='10-Q').sort((a,b)=>b.periodEnd.localeCompare(a.periodEnd)||b.filed.localeCompare(a.filed)||b.accession.localeCompare(a.accession))[0];
 if(!latest)return {status:'unavailable',reason:'No eligible recent Form 10-Q found.'};
 const amended=candidates.some(f=>f.form==='10-Q/A'&&f.periodEnd===latest.periodEnd&&f.filed>=latest.filed);
 const source={id:'Q1',publisher:'SEC EDGAR',url:'https://www.sec.gov/Archives/edgar/data/'+Number(security.cik)+'/'+latest.accession.replaceAll('-','')+'/'+latest.accession+'-index.htm',retrievedAt:now.toISOString(),periodEnd:latest.periodEnd,filed:latest.filed,accession:latest.accession,form:'10-Q'};
 if(amended)return {status:'unavailable',reason:'Latest 10-Q has an unreconciled amendment.',source};
 // Prefer revenue to establish the current reporting window, then EPS if revenue missing.
 const rev=choose(facts,specs.revenue,latest,latest.periodEnd),ep=choose(facts,specs.dilutedEPS,latest,latest.periodEnd);
 const start=rev.periodStart??ep.periodStart;
 if(!start)return {status:'unavailable',reason:'Three-month reporting period could not be established.',source};
 if(day(annualEnd)&&latest.periodEnd>annualEnd&&start<=annualEnd)return {status:'unavailable',reason:'Quarter overlaps the latest annual reporting period; reporting windows need reconciliation.',source};
 const current={periodEnd:latest.periodEnd,periodStart:start,fields:Object.fromEntries(Object.entries(specs).map(([k,s])=>[k,choose(facts,s,latest,latest.periodEnd,start)]))};
 // Comparative quarter is identified by unique period end in same accession, not by calendar quarter.
 const ends=new Set();
 for(const [tags,unit] of [specs.revenue,specs.dilutedEPS]){
  for(const tag of tags){
   const arr=facts?.[tag]?.units?.[unit];
   if(!Array.isArray(arr))continue;
   for(const x of arr)if(x&&x.accn===latest.accession&&x.form==='10-Q'&&x.filed===latest.filed&&day(x.start)&&day(x.end)&&Math.abs(days(latest.periodEnd,x.end)-365)<=35&&Math.abs(days(start,x.start)-365)<=35&&Math.abs(days(x.end,x.start)-days(latest.periodEnd,start))<=7&&finite(x.val))ends.add(x.end);
  }
 }
 let prior=null;
 if(ends.size===1){
  const end=[...ends][0],rev=choose(facts,specs.revenue,latest,end),ep=choose(facts,specs.dilutedEPS,latest,end),pstart=rev.periodStart??ep.periodStart;
  if(pstart&&Math.abs(days(start,pstart)-365)<=35&&Math.abs(days(end,pstart)-days(latest.periodEnd,start))<=7)prior={periodEnd:end,periodStart:pstart,fields:Object.fromEntries(Object.entries(specs).map(([k,s])=>[k,choose(facts,s,latest,end,pstart)]))};
 }
 const superseded=latest.periodEnd<=annualEnd,stale=days(asOf,latest.periodEnd)>180;
 return {status:'available',source,current,prior,superseded,stale,warning:superseded?'This 10-Q predates or coincides with the latest annual filing. It is historical, not a newer earnings update.':stale?'The latest available 10-Q is older than 180 days.':null,limitations:['Three-month income statement facts only; no inferred fourth quarter, quarterly cash flow, TTM estimate, or management forecast.','Prior-year comparison comes from the same filed document; split-adjusted EPS comparability is not independently verified.']};
}
