// Decimal snapshot calculations. No mixed-currency aggregate or implied FX.
const dates=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const age=(a,b)=>(Date.parse(a)-Date.parse(b))/86400000;
const txt=(x,n)=>typeof x==='string'&&x.trim().length>0&&x.length<=n&&!/[<>\u0000-\u001f\u007f]/.test(x);
const fail=m=>{throw Error(m);};
function scaled(v,dp,limit,zero=false){
 const s=typeof v==='number'?String(v):v;
 if(typeof s!=='string'||!new RegExp('^\\d{1,12}(?:\\.\\d{1,'+dp+'})?$').test(s))fail('Enter a valid decimal number with at most '+dp+' decimal places.');
 const [a,b='']=s.split('.'),n=BigInt(a)*10n**BigInt(dp)+BigInt(b.padEnd(dp,'0'));
 if(n>BigInt(limit)*10n**BigInt(dp)||n<0n||!zero&&n===0n)fail('Number is outside the permitted range.');
 return n;
}
const optional=(v,dp,max,zero=false)=>v===null||v===undefined||v===''?null:scaled(v,dp,max,zero);
const decimal=(n,dp)=>n===null?null:(Number(n)/10**dp);
export function normalizeItem(raw,today){
 if(!dates(today))fail('Invalid snapshot date.');
 const kind=raw.kind;
 if(!['holding','watch'].includes(kind)||!txt(raw.list_name,60)||! /^[A-Z0-9][A-Z0-9.-]{0,11}$/.test(raw.symbol??'')||!txt(raw.exchange,40)||!['USD','CAD'].includes(raw.currency)||!['equity','etf','other'].includes(raw.asset_type)||!txt(raw.sector,60))fail('Provide a valid list, ticker, exchange, currency and asset type.');
 const q=kind==='holding'?scaled(raw.quantity,6,100000000):null,c=kind==='holding'?optional(raw.cost_total,2,100000000000,true):null,p=optional(raw.price,6,10000000),target=optional(raw.target_price,6,10000000);
 if(p!==null&&(!dates(raw.price_date)||raw.price_date>today||!txt(raw.price_source,160)))fail('A price requires a dated source, not a future date.');
 if(target!==null&&!['above','below'].includes(raw.direction))fail('Select a target direction.');
 if(raw.review_date&&!dates(raw.review_date))fail('Invalid review date.');
 if(typeof raw.thesis!=='string'||raw.thesis.length>2000||/[<>\u0000-\u001f\u007f]/.test(raw.thesis))fail('Use plain text for the thesis (max 2,000 characters).');
 return {kind,list_name:raw.list_name.trim(),symbol:raw.symbol,exchange:raw.exchange.trim(),currency:raw.currency,asset_type:raw.asset_type,sector:raw.sector.trim(),quantity:decimal(q,6),cost_total:decimal(c,2),price:decimal(p,6),price_date:p===null?null:raw.price_date,price_source:p===null?null:raw.price_source.trim(),target_price:decimal(target,6),direction:target===null?null:raw.direction,thesis:raw.thesis.trim(),review_date:raw.review_date||null};
}
export function summarizeWorkspace(items,today,shock=-10){
 if(!dates(today)||!Number.isFinite(shock)||shock< -100||shock>100||!Number.isInteger(shock))fail('Invalid snapshot or stress assumption.');
 const groups=new Map(),alerts=[],rows=[];
 for(const raw of items){
  let a;try{a=normalizeItem(raw,today);}catch{rows.push({slot:raw.slot,status:'invalid',value:null,gain:null});continue;}
  const fresh=a.price!==null&&age(today,a.price_date)<=7;
  const target=a.target_price!==null&&fresh&&(a.direction==='above'?a.price>=a.target_price:a.price<=a.target_price);
  if(target)alerts.push({slot:raw.slot,symbol:a.symbol,list:a.list_name,message:'Dated manual price meets '+a.direction+' '+a.target_price+' '+a.currency,asOf:a.price_date});
  if(a.review_date&&a.review_date<=today)alerts.push({slot:raw.slot,symbol:a.symbol,list:a.list_name,message:'Thesis review due',asOf:a.review_date});
  if(a.kind!=='holding'){rows.push({slot:raw.slot,status:fresh?'priced':'missing_or_stale',value:null,gain:null});continue;}
  const key=JSON.stringify([a.list_name,a.currency]);let g=groups.get(key);if(!g){g={name:a.list_name,currency:a.currency,count:0,priced:0,costCovered:0,total:0n,matchedValue:0n,cost:0n,values:[]};groups.set(key,g);}
  g.count++;
  // Six decimal quantities and prices, multiply exactly; round only position subtotal to cents.
  const v=fresh?(scaled(a.quantity,6,100000000)*scaled(a.price,6,10000000)+5000000000n)/10000000000n:null;
  const cost=a.cost_total===null?null:scaled(a.cost_total,2,100000000000,true);
  if(v!==null){g.priced++;g.total+=v;g.values.push({slot:raw.slot,symbol:a.symbol,sector:a.sector,asset:a.asset_type,value:v});if(cost!==null){g.costCovered++;g.matchedValue+=v;g.cost+=cost;}}
  rows.push({slot:raw.slot,status:fresh?'priced':'missing_or_stale',value:decimal(v,2),gain:v!==null&&cost!==null?decimal(v-cost,2):null});
 }
 return {rows,alerts,groups:[...groups.values()].map(g=>{
  const complete=g.count===g.priced,fullCost=complete&&g.costCovered===g.count,positive=g.total>0n;
  const w=complete&&positive?g.values.map(x=>({...x,value:decimal(x.value,2),weight:Number(x.value)/Number(g.total)})):null;
  const exposures=w?Object.entries(w.reduce((o,x)=>{const k=x.asset==='etf'?'ETF (no look-through)':x.sector;o[k]=(o[k]??0)+x.weight;return o;},Object.create(null))).map(([label,weight])=>({label,weight})):null;
  return {name:g.name,currency:g.currency,count:g.count,priced:g.priced,pricedSubtotal:decimal(g.total,2),fullValue:complete?decimal(g.total,2):null,unrealizedGain:fullCost?decimal(g.matchedValue-g.cost,2):null,unrealizedReturn:fullCost&&g.cost>0n?Number(g.matchedValue-g.cost)/Number(g.cost):null,largestWeight:w?Math.max(...w.map(x=>x.weight)):null,hhi:w?w.reduce((s,x)=>s+x.weight*x.weight,0):null,weights:w,exposures,stressChange:complete?decimal(g.total*BigInt(shock)/100n,2):null};
 })};
}
