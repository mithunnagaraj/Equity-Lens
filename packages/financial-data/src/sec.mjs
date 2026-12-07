// Server-side SEC EDGAR financial fundamentals. No market quote API is implied.
import {normalizeQuarter} from './quarter.mjs';
const directoryUrl='https://www.sec.gov/files/company_tickers_exchange.json';
const cache=new Map(),inflight=new Map();
let nextSlot=0,queued=0;
export class DataError extends Error {constructor(message,status=422){super(message);this.status=status;}}
const day=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const accession=x=>typeof x==='string'&&/^\d{10}-\d{2}-\d{6}$/.test(x);
const numeric=x=>typeof x==='number'&&Number.isFinite(x)&&Math.abs(x)<=1e16;
const text=(x,max=160)=>typeof x==='string'?x.replace(/[\u0000-\u001f\u007f]/g,' ').slice(0,max):'';
export function validateTicker(v){return typeof v==='string'&&/^[A-Z0-9][A-Z0-9.-]{0,11}$/.test(v);}
function cikString(value){const s=String(value);if(!/^\d{1,10}$/.test(s)||Number(s)<1)throw new DataError('Invalid SEC issuer identifier.');return s.padStart(10,'0');}
export function resolveTicker(directory,ticker,exchange){
 if(!validateTicker(ticker))throw new DataError('Enter a valid US-listed ticker.',400);
 const f=directory?.fields,rows=directory?.data;
 if(!Array.isArray(f)||!Array.isArray(rows))throw new DataError('SEC issuer directory unavailable.',502);
 const i=['cik','name','ticker','exchange'].map(k=>f.indexOf(k));if(i.some(n=>n<0))throw new DataError('SEC directory format changed.',502);
 const matches=rows.filter(r=>Array.isArray(r)&&r[i[2]]===ticker&&(!exchange||String(r[i[3]]).toLowerCase()===exchange.toLowerCase()));
 if(matches.length!==1)throw new DataError(matches.length?'Ticker is ambiguous; specify the exact exchange.':'Ticker not found in SEC directory. Canadian-only listings and other securities are not supported.',404);
 const r=matches[0];return {symbol:ticker,cik:cikString(r[i[0]]),name:text(r[i[1]]),exchange:text(r[i[3]]),currency:'USD'};
}
export function annualFilings(submissions,asOf){
 const r=submissions?.filings?.recent;if(!r||!Array.isArray(r.form))throw new DataError('SEC filing metadata unavailable.',502);
 const filings=[],amendments=[];
 for(let i=0;i<r.form.length;i++){
  const a=r.accessionNumber?.[i],end=r.reportDate?.[i],filed=r.filingDate?.[i];
  if(!accession(a)||!day(end)||!day(filed)||end>filed||filed>asOf)continue;
  const item={accession:a,periodEnd:end,filed,form:r.form[i]};
  if(item.form==='10-K')filings.push(item);else if(item.form==='10-K/A')amendments.push(item);
 }
 filings.sort((a,b)=>b.periodEnd.localeCompare(a.periodEnd)||b.filed.localeCompare(a.filed)||b.accession.localeCompare(a.accession));
 const unique=[...new Map(filings.slice().reverse().map(f=>[f.periodEnd,f])).values()].sort((a,b)=>b.periodEnd.localeCompare(a.periodEnd)).slice(0,3);
 return unique.map(f=>({...f,amended:amendments.some(a=>a.periodEnd===f.periodEnd&&a.filed>=f.filed)}));
}
const mapping={
 revenue:{tags:['RevenueFromContractWithCustomerExcludingAssessedTax','Revenues','SalesRevenueNet'],unit:'USD',duration:true},
 grossProfit:{tags:['GrossProfit'],unit:'USD',duration:true},
 dilutedWeightedShares:{tags:['WeightedAverageNumberOfDilutedSharesOutstanding'],unit:'shares',duration:true,nonnegative:true},
 operatingIncome:{tags:['OperatingIncomeLoss'],unit:'USD',duration:true},
 netIncome:{tags:['NetIncomeLoss'],unit:'USD',duration:true},
 operatingCashFlow:{tags:['NetCashProvidedByUsedInOperatingActivities'],unit:'USD',duration:true},
 capitalExpenditure:{tags:['PaymentsToAcquirePropertyPlantAndEquipment'],unit:'USD',duration:true,nonnegative:true},
 dilutedEPS:{tags:['EarningsPerShareDiluted'],unit:'USD/shares',duration:true},
 depreciation:{tags:['DepreciationDepletionAndAmortization','DepreciationDepletionAndAmortizationPropertyPlantAndEquipment'],unit:'USD',duration:true,nonnegative:true},
 currentAssets:{tags:['AssetsCurrent'],unit:'USD',duration:false},
 currentLiabilities:{tags:['LiabilitiesCurrent'],unit:'USD',duration:false},
 cash:{tags:['CashAndCashEquivalentsAtCarryingValue'],unit:'USD',duration:false},
 assets:{tags:['Assets'],unit:'USD',duration:false},
 liabilities:{tags:['Liabilities'],unit:'USD',duration:false},
 equity:{tags:['StockholdersEquity'],unit:'USD',duration:false}
};
function durationDays(f){return (Date.parse(f.end)-Date.parse(f.start))/86400000+1;}
function selectFact(facts,spec,filing,source,expectedStart){
 for(const tag of spec.tags){
  const arr=facts?.[tag]?.units?.[spec.unit];if(!Array.isArray(arr))continue;
  const matches=arr.filter(f=>f&&f.accn===filing.accession&&f.form==='10-K'&&f.end===filing.periodEnd&&f.filed===filing.filed&&numeric(f.val)&&(!spec.nonnegative||f.val>=0)&&(spec.duration?day(f.start)&&durationDays(f)>=330&&durationDays(f)<=400&&(!expectedStart||f.start===expectedStart):!f.start));
  if(!matches.length)continue;
  if(new Set(matches.map(x=>JSON.stringify([x.start??null,x.val]))).size!==1)return {value:null,unit:spec.unit,asOf:filing.periodEnd,source,missingReason:'Conflicting values for this annual filing and unit.'};
  const f=matches[0];
  return {value:f.val,unit:spec.unit,asOf:f.end,periodStart:f.start??null,tag:'us-gaap:'+tag,source};
 }
 return {value:null,unit:spec.unit,asOf:filing.periodEnd,source,missingReason:'No unambiguous standard US GAAP fact in the selected annual filing.'};
}
export function normalizeAnnual(security,submissions,companyFacts,now=new Date()){
 if(cikString(submissions?.cik)!==security.cik||cikString(companyFacts?.cik)!==security.cik)throw new DataError('SEC issuer identity mismatch.',502);
 const retrievedAt=now.toISOString(),asOf=retrievedAt.slice(0,10),filings=annualFilings(submissions,asOf);
 if(!filings.length)throw new DataError('No recent standard Form 10-K was found. This first version does not normalize IFRS or fund filings.');
 const facts=companyFacts?.facts?.['us-gaap'];if(!facts||typeof facts!=='object')throw new DataError('Standard US GAAP company facts unavailable.');
 const statements=filings.map((filing,index)=>{
  const source={id:'F'+(index+1),publisher:'SEC EDGAR',url:'https://www.sec.gov/Archives/edgar/data/'+Number(security.cik)+'/'+filing.accession.replaceAll('-','')+'/'+filing.accession+'-index.htm',retrievedAt,periodEnd:filing.periodEnd,filed:filing.filed,accession:filing.accession,form:'10-K'};
  const cfo=selectFact(facts,mapping.operatingCashFlow,filing,source),revenue=selectFact(facts,mapping.revenue,filing,source);
  const start=cfo.periodStart??revenue.periodStart;
  const fields=Object.fromEntries(Object.entries(mapping).map(([name,spec])=>[name,selectFact(facts,spec,filing,source,start)]));
  return {periodEnd:filing.periodEnd,periodStart:start??null,currency:'USD',amended:filing.amended,source,fields};
 });
 const sic=String(submissions.sic??'');
 const recent=submissions.filings.recent;
 const recentFilings=recent.form.map((form,i)=>({form,accession:recent.accessionNumber?.[i],filed:recent.filingDate?.[i],periodEnd:recent.reportDate?.[i]}))
 .filter(f=>['10-K','10-K/A','10-Q','10-Q/A','8-K','8-K/A'].includes(f.form)&&accession(f.accession)&&day(f.filed)&&f.filed<=asOf)
 .sort((a,b)=>b.filed.localeCompare(a.filed)||b.accession.localeCompare(a.accession)).slice(0,8)
 .map(f=>({form:f.form,filed:f.filed,periodEnd:day(f.periodEnd)?f.periodEnd:null,url:'https://www.sec.gov/Archives/edgar/data/'+Number(security.cik)+'/'+f.accession.replaceAll('-','')+'/'+f.accession+'-index.htm'}));
 const quarterly=normalizeQuarter(security,submissions,facts,now,statements[0].periodEnd);
 const limitations=['Annual 10-K and eligible latest 10-Q three-month facts; no automatic live price, analyst consensus, technical indicators, news, or peer data.','Standard US GAAP tags only; issuer-specific custom tags, segment data and unresolved ambiguities are omitted.','Facts are tied to the original annual filing; later restatements may not be reflected.'];
 if(statements.some(s=>s.amended))limitations.push('An annual amendment was detected; valuation is disabled until the latest amended period is reconciled.');
 if((now-Date.parse(statements[0].periodEnd))/86400000>450)limitations.push('Latest annual period is older than 450 days.');
 return {security:{...security,name:text(submissions.name)||security.name,sic:/^\d{4}$/.test(sic)?sic:null,industry:text(submissions.sicDescription)},retrievedAt,statements,prices:[],recentFilings,quarterly,sources:[...statements.map(s=>s.source),...(quarterly.source?[quarterly.source]:[])],limitations};
}
async function boundedJson(response,maxBytes){
 if(!response.body)throw new DataError('Empty SEC response.',502);
 const reader=response.body.getReader();let total=0;const chunks=[];
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>maxBytes){await reader.cancel();throw new DataError('SEC response exceeded the development size limit.',502);}chunks.push(Buffer.from(value));}}finally{reader.releaseLock();}
 try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw new DataError('SEC returned invalid JSON.',502);}
}
async function load(url,contact,fetcher,maxBytes,ttl){
 const cached=cache.get(url);if(cached&&cached.until>Date.now())return cached.value;
 if(inflight.has(url))return inflight.get(url);
 if(queued>=8)throw new DataError('Financial data service is busy; retry later.',429);
 const task=(async()=>{
  queued++;try{
   const wait=Math.max(0,nextSlot-Date.now());nextSlot=Math.max(nextSlot,Date.now())+300;
   if(wait)await new Promise(r=>setTimeout(r,wait));
   const r=await fetcher(url,{headers:{'User-Agent':'EquityLens research '+contact,'Accept':'application/json'},redirect:'error',signal:AbortSignal.timeout(8000)});
   if(!r.ok)throw new DataError('SEC data temporarily unavailable.',r.status===429?429:502);
   const data=await boundedJson(r,maxBytes);
   if(cache.size>=12)cache.delete(cache.keys().next().value);
   cache.set(url,{until:Date.now()+ttl,value:data});return data;
  }catch(e){if(e instanceof DataError)throw e;throw new DataError('SEC connection failed or timed out.',502);}finally{queued--;}
 })();
 inflight.set(url,task);try{return await task;}finally{inflight.delete(url);}
}
export async function getAnnualEvidence(ticker,exchange,{contact,fetcher=fetch,now=new Date()}={}){
 if(!validateTicker(ticker))throw new DataError('Invalid ticker.',400);
 if(typeof contact!=='string'||!/^[^\s@]{1,100}@[^\s@]+\.[^\s@]+$/.test(contact)||contact.length>160)throw new DataError('Set EQUITYLENS_SEC_CONTACT to a real operator email address in .env.local.',503);
 const directory=await load(directoryUrl,contact,fetcher,8*1024*1024,3600000);
 const security=resolveTicker(directory,ticker,exchange);
 const [submissions,facts]=await Promise.all([load('https://data.sec.gov/submissions/CIK'+security.cik+'.json',contact,fetcher,12*1024*1024,600000),load('https://data.sec.gov/api/xbrl/companyfacts/CIK'+security.cik+'.json',contact,fetcher,32*1024*1024,600000)]);
 return normalizeAnnual(security,submissions,facts,now);
}
