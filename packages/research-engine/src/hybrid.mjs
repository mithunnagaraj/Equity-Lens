// Private, source-linked research candidates. Schema and citation matching are not factual verification.
import {buildMarketSupplement} from './market.mjs';
import {buildProjection,projectionTemplate,buildCandidateProjection} from './projection.mjs';
export const categories=['business','competition','management','earnings','analyst_consensus','institutional','technical','macro','catalyst','risk'];
const horizonMonths=[3,6,12,36,60],names=['bear','base','bull'];
const day=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const days=(a,b)=>(Date.parse(a)-Date.parse(b))/86400000;
const clean=(x,n)=>typeof x==='string'&&x.trim().length>0&&x.length<=n&&!/[<>\u0000-\u001f\u007f]/.test(x);
const pos=x=>typeof x==='number'&&Number.isFinite(x)&&x>0&&x<=1e12;
const fail=m=>{throw Error(m);};
function obj(x,keys){return x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===keys.slice().sort().join(',');}
export function sourceURL(v){
 if(typeof v!=='string'||v.length>1000||/[\s<>\u0000-\u001f]/.test(v))fail('Invalid source link.');
 let u;try{u=new URL(v);}catch{fail('Invalid source link.');}
 if(u.protocol!=='https:'||u.username||u.password||u.port||!u.hostname.includes('.')||/^(localhost|.*\.local|.*\.internal|\d+\.\d+\.\d+\.\d+)$/.test(u.hostname)||/[\[\]]/.test(u.hostname))fail('Source links must be public HTTPS pages.');
 for(const k of u.searchParams.keys())if(/token|api.?key|password|secret|signature|credential/i.test(k))fail('Source URL contains a sensitive parameter.');
 u.hash='';return u.href;
}
export function identity(input){
 if(!input||typeof input.symbol!=='string'||! /^[A-Z0-9][A-Z0-9.-]{0,11}$/.test(input.symbol)||typeof input.exchange!=='string'||! /^(NASDAQ|NYSE)$/i.test(input.exchange)||input.currency!=='USD')fail('Web research currently supports US Nasdaq/NYSE USD listings only.');
 return {symbol:input.symbol,exchange:input.exchange,currency:'USD'};
}
export function dateAt(date,months){const d=new Date(date+'T00:00:00Z'),n=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+months);d.setUTCDate(Math.min(n,new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate()));return d.toISOString().slice(0,10);}
export function researchPrompt(security,asOf){
 const s=identity(security);if(!day(asOf))fail('Invalid research date.');
 return 'Research the following listed security using current web search and public sources: '+JSON.stringify(s)+'. Research as of '+asOf+'. Return ONLY valid JSON, no markdown or citation markers inside strings. Use actual dated unadjusted regular-session closing price (not intraday, adjusted close, fair value or after-hours). Do not guess data, sources, upcoming dates, analyst estimates or ownership changes. Source URLs must be real HTTPS pages supporting the respective observations. Prefer company filings, investor relations, exchange data and reputable dated sources. When Yahoo Finance pages are available through authorized public web search, consider them for dated closing-price and analyst consensus references; cross-check against exchange or issuer information when available. Do not directly scrape or bypass access controls, claim Yahoo supplied a value if no matching source was found, or invent a Yahoo link. Quote must be within seven calendar days of research date. Use null for missing quote. Separate actual facts, third-party estimates and AI analytical opinions using the kind field. Summarize in original concise words, not copied articles. Institutional ownership filings are delayed; do not infer real-time flows. For short interest distinguish outstanding short interest from short sale volume. For forward inputs, only supply horizons supported by credible dated earnings estimates/guidance and justified assumed valuation multiples. The EPS is estimated next-twelve-month diluted EPS at the target date, not trailing EPS or a price target. Bear/base/bull EPS and P/E must be ordered low to high, positive, P/E <=200. Label assumptions as your conditional scenario, not actual consensus. For 3/6 months consider earnings events and revisions; 12 months forward estimates; 36/60 months long-run growth and margins; omit rows without evidence. Target date = close date plus months, clamped to month end. Do not assume same split/share basis. User must verify sources and share basis before using calculations. Return exactly this schema (example placeholders, NOT data): '+JSON.stringify({version:1,...s,asOf,quote:{price:null,asOf:'YYYY-MM-DD',url:'https://source.example/page'},observations:[{category:'business',kind:'fact',text:'Short original summary',asOf:'YYYY-MM-DD',url:'https://source.example/page'}],forward:[{months:12,targetDate:'YYYY-MM-DD',asOf:'YYYY-MM-DD',url:'https://source.example/page',rationale:'Explain evidence and assumed EPS/multiple',scenarios:names.map(name=>({name,eps:null,pe:null}))}]})+'. Allowed categories: '+categories.join(', ')+'. Kinds: fact, estimate, opinion. Up to 10 observations, one per category, up to 5 forward rows. Empty arrays and null quote are valid; never put placeholder strings or null numerics in included rows. Do not include recommendations or price forecasts themselves; EquityLens calculates those.';
}
function parseInput(raw){
 if(typeof raw==='string'){
  if(raw.length>32000)fail('Research JSON exceeds 32 KB. Copy the complete JSON response, not the prompt.');
  // Accept one complete fenced JSON block, but not prose, multiple blocks or an incomplete response.
  const trimmed=raw.trim().replace(/^\uFEFF/,'').trim(),fence=trimmed.match(/^```(?:json)?[ \t]*\r?\n([\s\S]*?)\r?\n```$/i);
  try{raw=JSON.parse(fence?fence[1]:trimmed);}catch{fail('Invalid JSON. Copy the entire response, including its opening and closing braces. A single JSON code block is accepted.');}
 }
 return raw;
}
export function normalizeResearch(raw,security,now,{allowedUrls=null}={}){
 const s=identity(security);if(!day(now))fail('Invalid research date.');
 raw=parseInput(raw);
 if(!obj(raw,['version','symbol','exchange','currency','asOf','quote','observations','forward'])||raw.version!==1)fail('Unexpected response structure. Use the current EquityLens prompt; the JSON must contain version, symbol, exchange, currency, asOf, quote, observations and forward.');
 if(raw.symbol!==s.symbol||typeof raw.exchange!=='string'||raw.exchange.toUpperCase()!==s.exchange.toUpperCase()||raw.currency!==s.currency)fail('The research security does not match this report. Generate the prompt for the same ticker, exchange and currency.');
 if(!day(raw.asOf)||raw.asOf!==now)fail('Research date must match the report UTC date ('+now+'). Copy the current prompt or generate a fresh report.');
 const url=v=>{const u=sourceURL(v);if(allowedUrls&&!allowedUrls.has(u))fail('A research URL was not returned in the provider search citations or sources.');return u;};
 const recent=(d,max)=>day(d)&&d<=now&&days(now,d)<=max;
 let quote=null;
 if(raw.quote!==null){
  const q=raw.quote;if(!obj(q,['price','asOf','url'])||!pos(q.price)||!recent(q.asOf,7))fail('A valid dated closing-price candidate is required (within seven calendar days).');
  quote={price:q.price,asOf:q.asOf,url:url(q.url)};
 }
 if(!Array.isArray(raw.observations)||raw.observations.length>10)fail('Provide at most ten research observations.');
 const seen=new Set();
 const observations=raw.observations.map((o,index)=>{
  if(!obj(o,['category','kind','text','asOf','url'])||!categories.includes(o.category)||seen.has(o.category)||!['fact','estimate','opinion'].includes(o.kind)||!clean(o.text,500)||!recent(o.asOf,365)||/\b(?:buy now|sell now|guaranteed return)\b/i.test(o.text))fail('Observation '+(index+1)+': invalid category, duplicate, missing/old date, kind, or text. Remove only unsupported rows or regenerate research.');
  seen.add(o.category);return {category:o.category,kind:o.kind,text:o.text.trim(),asOf:o.asOf,url:url(o.url)};
 });
 if(!Array.isArray(raw.forward)||raw.forward.length>5||!quote&&raw.forward.length)fail('Forward scenarios require a dated closing price and up to five horizon rows.');
 const months=new Set();
 const forward=raw.forward.map((f,index)=>{
  if(!obj(f,['months','targetDate','asOf','url','rationale','scenarios'])||!horizonMonths.includes(f.months)||months.has(f.months)||f.targetDate!==dateAt(quote.asOf,f.months)||!recent(f.asOf,30)||Math.abs(days(f.asOf,quote.asOf))>7||!clean(f.rationale,500)||!Array.isArray(f.scenarios)||f.scenarios.length!==3)fail('Forward row '+(index+1)+': invalid horizon, date, rationale or scenario count. The target date must be the close date plus the specified months. Omit unsupported horizons.');
  months.add(f.months);const scenarios=f.scenarios.map((a,i)=>{
   if(!obj(a,['name','eps','pe'])||a.name!==names[i]||!pos(a.eps)||!pos(a.pe)||a.pe>200)fail('Forward row '+(index+1)+': each bear/base/bull scenario needs positive EPS and P/E no greater than 200.');
   return {name:a.name,eps:a.eps,pe:a.pe};
  });
  if(scenarios.some((a,i)=>i&&(a.eps<scenarios[i-1].eps||a.pe<scenarios[i-1].pe)))fail('Bear/base/bull assumptions must be ordered.');
  return {months:f.months,targetDate:f.targetDate,asOf:f.asOf,url:url(f.url),rationale:f.rationale.trim(),scenarios};
 });
 if(!quote&&!observations.length)fail('No usable research candidates returned.');
 return {version:1,...s,asOf:now,quote,observations,forward};
}
export function applyResearch(report,candidate,{rightsConfirmed=false,quoteConfirmed=false,shareBasisConfirmed=false,forwardConfirmed=false}={}){
 if(!rightsConfirmed)fail('Confirm the source terms permit this private use.');
 const data=normalizeResearch(candidate,report.packet.security,report.generatedAt.slice(0,10));
 if(!quoteConfirmed)return {webResearch:{data,review:{rightsConfirmed:true,quoteConfirmed:false,shareBasisConfirmed:false,forwardConfirmed:false}},marketSupplement:report.marketSupplement??null,selection:null};
 if(!data.quote||!shareBasisConfirmed)fail('Review the source price and confirm its share/split basis first.');
 const q=data.quote,s=report.packet.security;
 // Do not silently combine old imported quote-relative observations with a new quote.
 const supplement=buildMarketSupplement(report,{symbol:s.symbol,exchange:s.exchange,currency:s.currency,rightsConfirmed:true,quote:{price:q.price,type:'end_of_day',sameShareBasis:true,asOf:q.asOf,source:{label:'Reviewed web closing-price candidate'}}});
 let selection=null;
 if(forwardConfirmed&&data.forward.length){
  const template=projectionTemplate({...report,marketSupplement:supplement});
  selection={mode:'forward',data:{...template,rightsConfirmed:true,shareBasisConfirmed:true,source:'Reviewed web research scenario assumptions',asOf:data.asOf,rows:data.forward.map(f=>({months:f.months,targetDate:f.targetDate,rationale:f.rationale,scenarios:f.scenarios}))}};
  // Run existing eligibility and deterministic arithmetic before accepting.
  const result=buildProjection({...report,marketSupplement:supplement},selection);
  if(!result.rows.some(r=>r.status==='calculated'))fail(result.rows[0].reason||'No eligible projection rows.');
 }
 return {webResearch:{data,review:{rightsConfirmed:true,quoteConfirmed:true,shareBasisConfirmed:true,forwardConfirmed:!!selection}},marketSupplement:supplement,selection};
}
export function cacheKey(security,asOf){const s=identity(security);return JSON.stringify([s.symbol,s.exchange,s.currency,asOf]);}

// Only the automated API path may retain independently valid rows from a partial model response.
// Never repair identity, dates, invented sources, assumptions or numbers.
export function normalizeResearchPartial(raw,security,now,options={}){
 const input=parseInput(raw),s=identity(security);
 if(!obj(input,['version','symbol','exchange','currency','asOf','quote','observations','forward'])||input.version!==1||input.symbol!==s.symbol||typeof input.exchange!=='string'||input.exchange.toUpperCase()!==s.exchange.toUpperCase()||input.currency!==s.currency||input.asOf!==now||!day(now)||!Array.isArray(input.observations)||input.observations.length>10||!Array.isArray(input.forward)||input.forward.length>5)fail('Invalid research envelope.');
 try{return {candidate:normalizeResearch(input,s,now,options),warnings:[]};}catch{}
 const warnings=[],empty={version:1,...s,asOf:now,quote:null,observations:[],forward:[]};
 let quote=null;if(input.quote!==null){try{quote=normalizeResearch({...empty,quote:input.quote},s,now,options).quote;}catch{warnings.push('Closing-price candidate omitted: invalid date, value or unmatched source link.');}}
 const observations=[];for(let i=0;i<input.observations.length;i++){
  const o=input.observations[i];
  if(input.observations.filter(x=>x?.category===o?.category).length>1){warnings.push('Observation '+(i+1)+' omitted: duplicate category.');continue;}
  try{observations.push(normalizeResearch({...empty,observations:[o]},s,now,options).observations[0]);}catch{warnings.push('Observation '+(i+1)+' omitted: invalid date, content or unmatched source.');}
 }
 const forward=[];for(let i=0;i<input.forward.length;i++){
  const f=input.forward[i];
  if(!quote||input.forward.filter(x=>x?.months===f?.months).length>1){warnings.push('Forward row '+(i+1)+' omitted: no eligible quote or duplicate horizon.');continue;}
  try{forward.push(normalizeResearch({...empty,quote,forward:[f]},s,now,options).forward[0]);}catch{warnings.push('Forward row '+(i+1)+' omitted: invalid date, assumptions or unmatched source.');}
 }
 return {candidate:normalizeResearch({...empty,quote,observations,forward},s,now,options),warnings};
}
export function provisionalProjection(report,candidate){
 const data=normalizeResearch(candidate,report.packet.security,report.generatedAt.slice(0,10));
 return buildCandidateProjection(report,data);
}
