// Optional commercially entitled market quote. Disabled until operator approves rights and exact symbol mapping.
// This is a single EOD-oriented quote, not a real-time stream or independently verified share-basis assertion.
export class QuoteError extends Error{constructor(message,status=422){super(message);this.status=status;}}
const day=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const symbol=x=>typeof x==='string'&&/^[A-Z0-9][A-Z0-9.-]{0,11}$/.test(x);
export function quoteConfig(env=process.env){
 if(env.EQUITYLENS_QUOTE_LICENSE_APPROVED!=='yes')return null;
 const key=env.EQUITYLENS_ALPHA_VANTAGE_KEY;
 if(typeof key!=='string'||! /^[A-Za-z0-9_-]{8,128}$/.test(key))return null;
 let map;try{map=JSON.parse(env.EQUITYLENS_QUOTE_INSTRUMENTS||'{}');}catch{return null;}
 if(!map||Array.isArray(map)||typeof map!=='object'||Object.keys(map).length>500)return null;
 return {key,map};
}
export function approvedSymbol(config,ticker,exchange){
 if(!symbol(ticker)||typeof exchange!=='string'||! /^(NASDAQ|NYSE)$/i.test(exchange))throw new QuoteError('Only explicitly approved US Nasdaq/NYSE listings are supported.',400);
 const id=ticker+'|'+exchange.toUpperCase();
 if(!config||!Object.hasOwn(config.map,id)||!symbol(config.map[id]))throw new QuoteError('This listing has no operator-verified licensed quote mapping.',422);
 return config.map[id];
}
async function bounded(response){
 if(!response.body)throw new QuoteError('Market quote returned an empty response.',502);
 const reader=response.body.getReader(),chunks=[];let size=0;
 try{while(true){const {value,done}=await reader.read();if(done)break;size+=value.length;if(size>32768){await reader.cancel();throw new QuoteError('Market quote response exceeds limit.',502);}chunks.push(Buffer.from(value));}}finally{reader.releaseLock();}
 try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw new QuoteError('Market quote returned invalid data.',502);}
}
export async function fetchLicensedQuote(config,ticker,exchange,{fetcher=fetch,now=new Date()}={}){
 const vendorSymbol=approvedSymbol(config,ticker,exchange);
 const url=new URL('https://www.alphavantage.co/query');
 url.searchParams.set('function','GLOBAL_QUOTE');url.searchParams.set('symbol',vendorSymbol);url.searchParams.set('apikey',config.key);
 let data;
 try{
  const r=await fetcher(url.href,{method:'GET',headers:{Accept:'application/json'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000)});
  if(!r.ok)throw new QuoteError('Licensed market-data request failed.',r.status===429?429:502);
  data=await bounded(r);
 }catch(e){if(e instanceof QuoteError)throw e;throw new QuoteError('Licensed market-data connection unavailable.',502);}
 if(data?.Note||data?.Information||data?.['Error Message'])throw new QuoteError('Market-data entitlement, quota or symbol unavailable.',422);
 const q=data?.['Global Quote'],asOf=q?.['07. latest trading day'],raw=q?.['05. price'],price=typeof raw==='string'&&/^\d+(?:\.\d+)?$/.test(raw)?Number(raw):null;
 const today=now.toISOString().slice(0,10);
 if(q?.['01. symbol']!==vendorSymbol||!day(asOf)||asOf>today||(Date.parse(today)-Date.parse(asOf))/86400000>7||typeof price!=='number'||!Number.isFinite(price)||price<=0||price>1e12)throw new QuoteError('No eligible recent quote matching the approved listing.',422);
 return {symbol:ticker,exchange,currency:'USD',price,asOf,type:'end_of_day',source:{label:'Alpha Vantage Global Quote (dated; not guaranteed real time)'},sameShareBasis:false};
}
