// Five-horizon conditional price scenarios. Pure calculations, no AI or network calls.
// A historical EPS extrapolation is a sensitivity illustration, NOT a forward earnings forecast.
export const horizons=Object.freeze([{months:3,label:'3 months'},{months:6,label:'6 months'},{months:12,label:'1 year'},{months:36,label:'3 years'},{months:60,label:'5 years'}].map(Object.freeze));
const names=['bear','base','bull'];
const finite=x=>typeof x==='number'&&Number.isFinite(x)&&Math.abs(x)<=1e16;
const positive=x=>finite(x)&&x>0;
const day=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const days=(a,b)=>(Date.parse(a)-Date.parse(b))/86400000;
const text=(x,max=200)=>typeof x==='string'&&x.trim().length>0&&x.length<=max&&!/[\u0000-\u001f\u007f<>]/.test(x);
function targetDate(date,months){
 if(!day(date))return null;
 const d=new Date(date+'T00:00:00Z'),n=d.getUTCDate();
 d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+months);
 const last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();
 d.setUTCDate(Math.min(n,last));return d.toISOString().slice(0,10);
}
function unavailable(reason,asOf=null){return horizons.map(h=>({...h,targetDate:targetDate(asOf,h.months),status:'unavailable',reason,scenarios:[]}));}
function fail(msg){throw Error(msg);}
function marketContext(report){
 const q=report.marketSupplement?.input?.quote;
 const s=report.packet?.security,now=report.generatedAt?.slice(0,10);
 if(!day(now)||!s)return {reason:'Report date or issuer identity unavailable.'};
 if(!q)return {reason:'Add a dated market price to calculate price scenarios.'};
 const context=report.marketSupplement.input;
 if(context.symbol!==s.symbol||context.exchange!==s.exchange||context.currency!==s.currency||context.rightsConfirmed!==true)return {reason:'Imported price does not match the report identity.'};
 const asOf=q.source?.asOf;
 if(!positive(q.price)||!day(asOf)||asOf>now||days(now,asOf)>7||!text(q.source?.label,160))return {reason:'A valid sourced quote no more than seven calendar days old is required.'};
 if(q.sameShareBasis!==true)return {reason:'Confirm that the price and earnings use the same share/split basis.'};
 return {asOf,price:q.price,source:{label:q.source.label,asOf},currency:s.currency,now};
}
function eligible(report,m){
 const sic=report.packet?.security?.sic,latest=report.packet?.statements?.[0];
 if(!/^\d{4}$/.test(sic??'')||Number(sic)>=6000&&Number(sic)<=6999)return 'The earnings-multiple scenario is not enabled for financial/real-estate or unknown industry classifications. A sector-specific model is required.';
 if(!latest||latest.amended||!day(latest.periodEnd)||!day(latest.periodStart)||days(m.now,latest.periodEnd)>450||m.asOf<latest.periodEnd)return 'A current, unamended annual period and quote after period end are required.';
 if(!positive(latest.fields?.dilutedEPS?.value))return 'Positive annual diluted earnings per share are required for this P/E method.';
 return null;
}
function calculate(h,m,assumptions){
 const scenarios=assumptions.map(a=>{
  const price=a.eps*a.pe,priceChange=price/m.price-1,annualized=h.months>=12?Math.pow(price/m.price,12/h.months)-1:null;
  if(!positive(price)||!finite(priceChange)||annualized!==null&&!finite(annualized))fail('Scenario result exceeds calculation limits.');
  return {...a,price,priceChange,annualizedPriceChange:annualized};
 });
 if(scenarios.some((a,i)=>i&&(a.eps<scenarios[i-1].eps||a.pe<scenarios[i-1].pe||a.price<scenarios[i-1].price)))fail('Bear, base and bull assumptions must be ordered from lower to higher earnings and multiples.');
 return {...h,targetDate:targetDate(m.asOf,h.months),status:'calculated',scenarios};
}
export function buildProjection(report,selection=null){
 const m=marketContext(report);
 const warnings=['Conditional price scenarios, not probability ranges or investment recommendations. Prices exclude dividends, fees and taxes.','Imported quote and forward assumptions are not independently verified. Data are processed privately in the browser.'];
 const empty=reason=>({version:'1.0',method:'unavailable',asOf:m.asOf??null,referencePrice:m.price??null,currency:report.packet?.security?.currency??null,quoteSource:m.source??null,rows:unavailable(reason,m.asOf),warnings});
 if(m.reason)return empty(m.reason);
 const why=eligible(report,m);if(why)return empty(why);
 if(!selection)return empty('Choose a historical-growth illustration or import sourced forward earnings assumptions.');
 const common={version:'1.0',asOf:m.asOf,referencePrice:m.price,currency:m.currency,quoteSource:m.source,warnings};
 const latest=report.packet.statements[0],eps=latest.fields.dilutedEPS.value;
 if(selection.mode==='historical'){
  if(selection.shareHistoryConfirmed!==true)return empty('Confirm that historical annual EPS is on a consistent share/split basis.');
  const prior=report.packet.statements[1],old=prior?.fields?.dilutedEPS?.value;
  if(!prior||prior.amended||!day(prior.periodStart)||!day(prior.periodEnd)||!positive(old)||Math.abs(days(latest.periodEnd,prior.periodEnd)-365)>35)return empty('Two comparable positive annual EPS periods are required.');
  const growth=Math.pow(eps/old,365/days(latest.periodEnd,prior.periodEnd))-1,pe=m.price/eps;
  if(!finite(growth)||growth<-.42||growth>.42||!positive(pe)||pe>200)return empty('Historical growth or current annual P/E is outside the illustrative model guardrails. Use sourced horizon-specific assumptions.');
  const assumptions=[{name:'bear',growth:growth-.08,pe:pe*.8},{name:'base',growth,pe},{name:'bull',growth:growth+.08,pe:pe*1.2}];
  return {...common,method:'historical_sensitivity',input:{mode:'historical',shareHistoryConfirmed:true},historical:{eps,priorEps:old,growth,basePE:pe,periodEnd:latest.periodEnd,priorPeriodEnd:prior.periodEnd,evidence:[latest.source.id,prior.source.id],growthSpread:.08,multipleSpread:.2},rows:horizons.map(h=>calculate(h,m,assumptions.map(a=>({...a,eps:eps*Math.pow(1+a.growth,h.months/12)})))),warnings:[...warnings,'Historical EPS growth extrapolated at a constant annual rate; assumed P/E is anchored to the imported quote. Bear/bull spreads are arbitrary sensitivity inputs (±8 percentage points growth, ±20% multiple), not measured probabilities.','The 3- and 6-month values are mechanical what-if illustrations, not earnings-event, technical or momentum forecasts. Long-horizon growth is not independently forecast.']};
 }
 if(selection.mode!=='forward')fail('Unsupported projection method.');
 const f=selection.data,s=report.packet.security;
 if(!f||f.symbol!==s.symbol||f.exchange!==s.exchange||f.currency!==s.currency||f.rightsConfirmed!==true||f.shareBasisConfirmed!==true||f.epsBasis!=='forward_12_months_at_horizon'||!day(f.asOf)||f.asOf>m.now||days(m.now,f.asOf)>30||Math.abs(days(f.asOf,m.asOf))>7||!text(f.source,160))fail('Forward inputs must match the issuer, currency, share basis and quote date, with authorized dated sources.');
 if(!Array.isArray(f.rows)||f.rows.length>5)fail('Supply at most five horizon rows.');
 const map=new Map();
 for(const row of f.rows){
  const h=horizons.find(h=>h.months===row?.months);
  if(!h||map.has(h.months)||row.targetDate!==targetDate(m.asOf,h.months)||!Array.isArray(row.scenarios)||row.scenarios.length!==3||!text(row.rationale,500))fail('Each horizon requires a unique matching target date, source rationale and three scenarios.');
  const scenarios=names.map((name,i)=>{
   const a=row.scenarios[i];if(a?.name!==name||!positive(a.eps)||!positive(a.pe)||a.pe>200)fail('Each forward scenario requires positive forward EPS and a positive P/E no greater than 200.');
   return {name,eps:a.eps,pe:a.pe};
  });
  map.set(h.months,{months:h.months,targetDate:row.targetDate,rationale:row.rationale,scenarios});
 }
 return {...common,method:'sourced_forward_inputs',input:{mode:'forward',data:{symbol:s.symbol,exchange:s.exchange,currency:s.currency,rightsConfirmed:true,shareBasisConfirmed:true,epsBasis:f.epsBasis,asOf:f.asOf,source:f.source,rows:[...map.values()]}},rows:horizons.map(h=>map.has(h.months)?{...calculate(h,m,map.get(h.months).scenarios),rationale:map.get(h.months).rationale}:unavailable('No sourced forward assumptions for this horizon.',m.asOf).find(r=>r.months===h.months)),warnings:[...warnings,'Forward EPS means projected next-twelve-month earnings per share at the horizon date; multiply by the assumed P/E at that date. Source rationale and input assumptions are supplied by the importer, not independently estimated by EquityLens.']};
}
export function projectionTemplate(report){
 const m=marketContext(report);if(m.reason)fail(m.reason);
 const s=report.packet.security;
 return {symbol:s.symbol,exchange:s.exchange,currency:s.currency,rightsConfirmed:false,shareBasisConfirmed:false,epsBasis:'forward_12_months_at_horizon',asOf:m.asOf,source:'',rows:horizons.map(h=>({months:h.months,targetDate:targetDate(m.asOf,h.months),rationale:'',scenarios:names.map(name=>({name,eps:null,pe:null}))}))};
}

// Called only with normalized candidate data. No user attestation is inferred, no returns calculated.
export function buildCandidateProjection(report,data){
 const q=data.quote,s=report.packet.security,now=report.generatedAt.slice(0,10);
 const m={asOf:q?.asOf??null,price:q?.price??null,currency:s.currency,now};
 const reason=!q?'No eligible web closing-price candidate.':eligible(report,m);
 const rows=reason?unavailable(reason,m.asOf):horizons.map(h=>{
  const f=data.forward.find(x=>x.months===h.months);
  if(!f)return unavailable('No supported forward assumptions for this horizon.',m.asOf).find(x=>x.months===h.months);
  try{const r=calculate(h,m,f.scenarios);return {...r,rationale:f.rationale,url:f.url,scenarios:r.scenarios.map(a=>({...a,priceChange:null,annualizedPriceChange:null}))};}catch{return unavailable('Invalid scenario calculation.',m.asOf).find(x=>x.months===h.months);}
 });
 return {version:'1.0',method:'unreviewed_web_scenarios',asOf:m.asOf,referencePrice:m.price,currency:s.currency,quoteSource:q?{label:'Unreviewed web closing-price candidate',asOf:q.asOf,url:q.url}:null,rows,warnings:['Provisional scenario arithmetic only. AI-derived data, assumptions, source claims and share/split basis are not independently verified. Price-change percentages are withheld until reviewed. This is not an analyst consensus or a guarantee.']};
}
