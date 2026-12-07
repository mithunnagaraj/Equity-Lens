'use client';
import {readApiResponse} from '../../lib/api-response.mjs';
import {useState,useRef,useEffect} from 'react';
import {buildProjection} from '@equitylens/research-engine/projection';
import {identity,normalizeResearch,cacheKey,provisionalProjection} from '@equitylens/research-engine/hybrid';
import InvestorSummary from './InvestorSummary.js';
import HybridResearch from './HybridResearch.js';
import MultiProviderPicker,{emptyProviders} from './MultiProviderPicker.js';
import ComparisonReport from './ComparisonReport.js';
import MarketSupplement from './MarketSupplement.js';
const initial=[{name:'bear',growth:0,discount:12,terminalGrowth:1},{name:'base',growth:5,discount:10,terminalGrowth:2},{name:'bull',growth:10,discount:9,terminalGrowth:3}];
const names={gemini:'Google Gemini',anthropic:'Anthropic Claude',xai:'xAI Grok',openai:'OpenAI'};
const format=(value,unit)=>value===null||value===undefined?'Unavailable':unit==='multiple'?new Intl.NumberFormat('en-US',{maximumFractionDigits:2}).format(value)+'x':unit==='shares'?new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:2}).format(value):unit==='ratio'?new Intl.NumberFormat('en-US',{style:'percent',maximumFractionDigits:1}).format(value):new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',notation:unit==='USD/share'||Math.abs(value)<1e6?'standard':'compact',maximumFractionDigits:2}).format(value);
export default function SingleResearch({getSession,researchIntent,catalog={},openSettings}){
 const secret=useRef(null),multiKeys=useRef({}),reportRef=useRef(null),marketRef=useRef(null),hybridRef=useRef(null),hybridCache=useRef(new Map()),runLock=useRef(false),webSecret=useRef(null),sessionWebKey=useRef(null);
 const [projectionSelection,setProjectionSelection]=useState(null),[automaticResearch,setAutomaticResearch]=useState(null),[webModel,setWebModel]=useState('gpt-6.2-astra'),[webConsent,setWebConsent]=useState(false),[retainWebKey,setRetainWebKey]=useState(false),[hasSessionKey,setHasSessionKey]=useState(false),[phase,setPhase]=useState('');
 const [multi,setMulti]=useState(emptyProviders);
 const selected=Object.entries(multi).filter(([,p])=>p.enabled);
 function updateMulti(id,patch){setMulti(old=>{const next={...old[id],...patch};if(patch.enabled===true&&catalog[id])Object.assign(next,{saved:true,models:catalog[id].models,model:catalog[id].model});return {...old,[id]:next};});setConsent(false);}
 function takeMultiKey(id){const el=multiKeys.current[id],value=el?.value.trim();if(el)el.value='';return value;}
 const [ticker,setTicker]=useState(''),[exchange,setExchange]=useState(''),[horizon,setHorizon]=useState(5),[scenarios,setScenarios]=useState(initial),[shares,setShares]=useState(''),[provider,setProvider]=useState(''),[model,setModel]=useState(''),[models,setModels]=useState([]),[saved,setSaved]=useState(false),[consent,setConsent]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[report,setReport]=useState(null);
 const connected=provider==='web'?catalog.openai:catalog[provider];
 const useWebSaved=provider==='web'&&!!catalog.openai;
 const connectedModels=connected?.models??[];
 useEffect(()=>{if(!provider||provider==='multi')return;if(provider==='web'){if(connected?.model)setWebModel(connected.model);return;}setSaved(!!connected);setModels(connected?.models??[]);setModel(connected?.model??'');},[provider,connected]);
 useEffect(()=>{if(researchIntent&&!runLock.current){setTicker(researchIntent.symbol);setExchange(researchIntent.exchange);setNotice('Selected '+researchIntent.symbol+' from your workspace. Analyze to retrieve current evidence.');}},[researchIntent]);
 async function request(path,body){
  const {data,error}=await getSession();if(error||!data.session)throw Error('Sign in again.');
  const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+data.session.access_token},body:JSON.stringify(body),cache:'no-store'});
  return readApiResponse(r);
 }
 function key(){const value=secret.current?.value.trim();if(secret.current)secret.current.value='';return value;}
 async function discover(){
  if(busy||!provider)return;const apiKey=saved?undefined:key();if(!saved&&!apiKey){setNotice('Enter the provider key first.');return;}
  setBusy(true);setNotice('');setModels([]);setModel('');
  try{const d=await request(saved?'/api/credentials':'/api/providers',{provider,apiKey,action:'models'});setModels(d.models??[]);setModel(d.models?.[0]??'');setNotice(saved?'Models retrieved from your saved connection.':'Models retrieved. Re-enter your request-only key before running research, or connect it in Settings.');}catch(e){setNotice(e.message);}finally{setBusy(false);}
 }
 async function discoverMulti(id){
  const p=multi[id];if(busy||!p?.enabled)return;
  const apiKey=p.saved?undefined:takeMultiKey(id);
  if(!p.saved&&!apiKey){setNotice('Enter the '+names[id]+' key first.');return;}
  setBusy(true);setNotice('');updateMulti(id,{models:[],model:''});
  try{const d=await request(p.saved?'/api/credentials':'/api/providers',{provider:id,apiKey,action:'models'});updateMulti(id,{models:d.models??[],model:d.models?.[0]??''});setNotice(names[id]+' models retrieved.');}catch(e){setNotice(e.message);}finally{setBusy(false);}
 }
 async function run(e){
  e.preventDefault();if(busy||runLock.current)return;
  const automatic=provider==='web';
  const comparing=provider==='multi';
  const apiKey=provider&&!automatic&&!comparing&&!saved?key():undefined;
  const typedWebKey=automatic?webSecret.current?.value.trim():undefined;
  const webApiKey=automatic&&!useWebSaved?(typedWebKey||sessionWebKey.current):undefined;
  if(automatic&&(!webConsent||!webModel.trim()||!useWebSaved&&!webApiKey)){setNotice('Enter a compatible OpenAI model ID and API key, and authorize web research charges.');return;}
  if(automatic&&webSecret.current){webSecret.current.value='';if(retainWebKey&&typedWebKey){sessionWebKey.current=typedWebKey;setHasSessionKey(true);}}
  let compareModels;
  if(comparing){
   compareModels=selected.map(([id,p])=>({provider:id,model:p.model,useSaved:p.saved,...(!p.saved?{apiKey:takeMultiKey(id)}:{})}));
   if(compareModels.length<2||!consent||compareModels.some(p=>!p.model||!p.useSaved&&!p.apiKey)){setNotice('Select at least two models, enter each request-only key, and authorize charges.');return;}
  }else if(provider&&!automatic&&(!model||!consent||!saved&&!apiKey)){setNotice('Choose a model, key source and billing consent.');return;}
  runLock.current=true;setBusy(true);setNotice('');setPhase('Retrieving SEC filings…');setReport(null);setProjectionSelection(null);setAutomaticResearch(null);
  try{
   const a={horizon,scenarios:scenarios.map(s=>({name:s.name,growth:Number(s.growth)/100,discount:Number(s.discount)/100,terminalGrowth:Number(s.terminalGrowth)/100})),shares:shares.trim()?Number(shares):null};
   if(scenarios.some(s=>['growth','discount','terminalGrowth'].some(k=>s[k]==='')))throw Error('Complete all assumption inputs.');
   const r=await request(comparing?'/api/research/compare':'/api/research',{ticker:ticker.trim().toUpperCase(),exchange:exchange.trim()||undefined,assumptions:a,...(comparing?{models:compareModels,consent}:provider&&!automatic?{provider,model,apiKey,useSaved:saved,consent}: {})});
   if(automatic){
    setPhase('Retrieving source-linked web research…');
    const secReport=r.report;
    try{
     const s=identity(secReport.packet.security),asOf=secReport.generatedAt.slice(0,10),cacheId=cacheKey(s,asOf);
     // Use only same-day candidates whose reuse was explicitly authorized by the user.
     const cached=null; // Model changes must execute a fresh request; explicit cache reuse remains in review.
     if(cached){setAutomaticResearch({candidate:normalizeResearch(cached.candidate,s,asOf),mode:cached.mode,reused:true});}
     else{
      const d=await request('/api/research/web',{...s,asOf,model:webModel.trim(),...(useWebSaved?{useSaved:true}:{apiKey:webApiKey}),consent:true});
      setAutomaticResearch({candidate:normalizeResearch(d.candidate,s,asOf),mode:'openai_web_search',warnings:d.warnings??[],validation:d.validation??null});
     }
    }catch(e){setAutomaticResearch({error:e.message||'Web search failed. SEC financial report retained.'});}
   }
   setReport(r.report);
  }catch(e){setNotice(e.message||'Research failed.');}finally{runLock.current=false;setConsent(false);setWebConsent(false);setPhase('');setBusy(false);}
 }
 function download(){
  if(!report)return;
  const blob=new Blob([JSON.stringify({...report,projection,...(provisional?{provisionalResearch:{candidate:automaticResearch.candidate,warnings:automaticResearch.warnings??[],validation:automaticResearch.validation??null,reused:automaticResearch.reused===true,projection:provisional}}:{})},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download='EquityLens-'+report.packet.security.symbol+'-'+report.generatedAt.slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 const fields=report?.packet.statements[0]?.fields??{};
 let projection=null,provisional=null;if(report){try{projection=buildProjection(report,projectionSelection);}catch{projection=buildProjection(report,null);}if(automaticResearch?.candidate){try{provisional=provisionalProjection(report,automaticResearch.candidate);}catch{}}}
 useEffect(()=>{if(report?.generatedAt){if(automaticResearch?.error&&hybridRef.current){hybridRef.current.open=true;}reportRef.current?.scrollIntoView({block:'start',behavior:'smooth'});}},[report?.generatedAt]);
 function openHybrid(){if(hybridRef.current){hybridRef.current.open=true;hybridRef.current.scrollIntoView({block:'start',behavior:'smooth'});}}
 function openMarket(){if(marketRef.current){marketRef.current.open=true;marketRef.current.scrollIntoView({block:'start',behavior:'smooth'});}}
 return <section className="research"><article className="panel"><p className="eyebrow">PHASE 2–3 / COMPANY RESEARCH</p><h2>Company research</h2><p>Enter a company ticker and choose how to analyze it. See a simple investment overview, five price-scenario horizons and supporting evidence. US GAAP companies only. Automatic web research retrieves source-linked closing-price candidates; a dedicated quote feed is not enabled.</p>
 <form onSubmit={run}><label>Ticker<input required maxLength={12} placeholder="AAPL" value={ticker} onChange={e=>setTicker(e.target.value.toUpperCase())}/></label><details className="research-detail"><summary>Advanced research and DCF settings</summary><div className="research-grid"><label>Exchange (optional)<input maxLength={40} placeholder="Nasdaq" value={exchange} onChange={e=>setExchange(e.target.value)}/></label><label>Projection horizon<select value={horizon} onChange={e=>setHorizon(Number(e.target.value))}>{[3,5,10].map(v=><option key={v} value={v}>{v} years</option>)}</select></label><label>Manual total economic share count (optional)<input type="number" min="1" max="10000000000000" step="1" value={shares} onChange={e=>setShares(e.target.value)} placeholder="Leave blank for total value only"/></label></div>
 <h3>Illustrative assumptions — edit before use</h3><p>Defaults are arbitrary examples, not company forecasts. Discount rate and growth are annual percentages. The model is not suitable for all industries.</p>
 <div className="research-scroll"><table><thead><tr><th>Scenario</th><th>Growth %</th><th>Discount %</th><th>Terminal growth %</th></tr></thead><tbody>{scenarios.map((s,i)=><tr key={s.name}><th>{s.name}</th>{['growth','discount','terminalGrowth'].map(k=><td key={k}><input aria-label={s.name+' '+k} type="number" step=".1" required value={s[k]} onChange={e=>setScenarios(old=>old.map((row,j)=>j===i?{...row,[k]:e.target.value}:row))}/></td>)}</tr>)}</tbody></table></div></details>
 <label>Research interpretation<select disabled={busy} value={provider} onChange={e=>{setProvider(e.target.value);setWebConsent(false);if(webSecret.current)webSecret.current.value='';setModel('');setModels([]);setConsent(false);if(secret.current)secret.current.value='';for(const el of Object.values(multiKeys.current))if(el)el.value='';setMulti(emptyProviders());}}><option value="">Financial data and calculations only (no AI charge)</option><option value="web">Automatic web research (OpenAI API)</option><option value="multi">Compare multiple AI providers (Phase 3)</option>{Object.entries(names).map(([id,n])=><option key={id} value={id}>{n}</option>)}</select></label>
 {provider==='multi'&&<MultiProviderPicker providers={multi} update={updateMulti} keyRefs={multiKeys} discover={discoverMulti} busy={busy} consent={consent} setConsent={setConsent}/>}
 {provider==='web'&&<><p>One click retrieves SEC evidence and current web research, displaying available provisional price scenarios immediately. Review sources before relying on values. Uses up to two EquityLens daily allowances (one for SEC and one for search; authorized same-day cached research may avoid the second). OpenAI API usage is billed separately from ChatGPT. No automatic retries or background searches. A successful live response will display its timestamp, model and source-link checks in the report.</p>{useWebSaved?<><p className="hybrid-status">OpenAI connected · saved key ending {connected.credential.last_four}</p>{connectedModels.length?<label>OpenAI model<select value={webModel} disabled={busy} onChange={e=>{setWebModel(e.target.value);setWebConsent(false);}}>{connectedModels.map(m=><option key={m}>{m}</option>)}</select></label>:<p>Refresh models in Settings to choose your preferred model.</p>}<button type="button" className="secondary" onClick={openSettings}>Manage AI connections</button></>:<><label>OpenAI web-search-capable Responses model ID<input required maxLength={160} placeholder="gpt-6.2-astra (account access required)" value={webModel} disabled={busy} onChange={e=>{setWebModel(e.target.value);setWebConsent(false);}}/></label><label>Request-only OpenAI API key<input required={!hasSessionKey} type="password" autoComplete="off" ref={webSecret} maxLength={512} disabled={busy} placeholder={hasSessionKey?'Session key available; enter only to replace it':''}/></label><label className="check"><input type="checkbox" checked={retainWebKey} disabled={busy} onChange={e=>{setRetainWebKey(e.target.checked);if(!e.target.checked){sessionWebKey.current=null;setHasSessionKey(false);}}}/>Remember this API key in memory for this signed-in tab only (cleared on reload or sign-out).</label>{hasSessionKey&&<button type="button" className="secondary" disabled={busy} onClick={()=>{sessionWebKey.current=null;setHasSessionKey(false);setRetainWebKey(false);}}>Forget session key</button>}<button type="button" className="secondary" onClick={openSettings}>Connect OpenAI once in Settings</button></>}<label className="check"><input type="checkbox" checked={webConsent} disabled={busy} onChange={e=>setWebConsent(e.target.checked)}/>Authorize one potentially billable web research request (up to three search calls and 3,000 output tokens).</label></>}
 {provider&&provider!=='multi'&&provider!=='web'&&<><label className="check"><input type="checkbox" checked={saved} onChange={e=>{setSaved(e.target.checked);setModels([]);setModel('');if(secret.current)secret.current.value='';}}/>Use my saved encrypted key</label>{!saved&&<button type="button" className="secondary" onClick={openSettings}>Connect provider in Settings</button>}{!saved&&<label>Request-only API key<input ref={secret} type="password" autoComplete="off" maxLength={512}/></label>}<button type="button" className="secondary" disabled={busy} onClick={discover}>Discover available models</button><label>Model ID<select value={model} onChange={e=>setModel(e.target.value)} required><option value="">Discover models first</option>{models.map(m=><option key={m}>{m}</option>)}</select></label><label className="check"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>I authorize a single potentially billable AI research request.</label></>}
 <button disabled={busy||(provider==='multi'?(selected.length<2||selected.some(([,p])=>!p.model)||!consent):provider==='web'?(!webConsent||!webModel.trim()||useWebSaved&&!connectedModels.includes(webModel)):!!provider&&(!model||!consent))}>{busy?(phase||'Retrieving evidence…'):provider==='web'?'Analyze stock with web research':'Analyze stock'}</button></form>{notice&&<p role="status">{notice}</p>}</article>
 {report&&<article className="panel research-report" ref={reportRef}><InvestorSummary key={report.generatedAt+'-'+report.packet.security.symbol} report={report} projection={projection} provisional={provisional} automaticResearch={automaticResearch} onSelect={selection=>{setProjectionSelection(selection);setReport(old=>old?.webResearch?{...old,webResearch:{...old.webResearch,review:{...old.webResearch.review,forwardConfirmed:false}}}:old);}} openMarket={openMarket} openHybrid={openHybrid}/>
 <details className="research-detail" ref={hybridRef}><summary>Daily web research — ChatGPT or OpenAI API</summary><HybridResearch key={report.generatedAt+'-'+report.packet.security.symbol} report={report} request={request} cache={hybridCache} automaticResearch={automaticResearch} connection={catalog.openai} openSettings={openSettings} onApply={result=>{if(result.webResearch.review.quoteConfirmed)setProjectionSelection(result.selection);setReport(old=>old&&old.generatedAt===report.generatedAt&&old.packet.security.symbol===report.packet.security.symbol?{...old,webResearch:result.webResearch,marketSupplement:result.marketSupplement}:old);}}/></details>
 <details className="research-detail" ref={marketRef}><summary>Market data, quote and extended valuation</summary> <MarketSupplement key={report.generatedAt+'-'+report.packet.security.symbol} report={report} request={request} onApply={value=>{setProjectionSelection(null);setReport(old=>old&&old.generatedAt===report.generatedAt&&old.packet.security.symbol===report.packet.security.symbol?{...old,marketSupplement:value,webResearch:old.webResearch?{...old.webResearch,review:{...old.webResearch.review,quoteConfirmed:false,shareBasisConfirmed:false,forwardConfirmed:false}}:null}:old);}}/>
</details>
 {report.comparison&&<details className="research-detail"><summary>Compare AI analyst interpretations</summary><ComparisonReport comparison={report.comparison}/></details>}
 <details className="research-detail"><summary>Detailed financial statements, calculations and filings</summary> <h3>Financial health</h3><div className="research-scroll"><table><thead><tr><th>Metric</th><th>Value</th><th>Source</th></tr></thead><tbody>{report.metrics.map(m=><tr key={m.id}><td>{m.id} · {m.label}</td><td>{format(m.value,m.unit)}</td><td>{m.evidence.join(', ')}</td></tr>)}</tbody></table></div>
 <h3>Annual financial history</h3><div className="research-scroll"><table><thead><tr><th>Field</th>{report.packet.statements.map(s=><th key={s.periodEnd}>{s.periodEnd} ({s.source.id})</th>)}</tr></thead><tbody>{Object.keys(fields).map(k=><tr key={k}><td>{k}</td>{report.packet.statements.map(s=><td key={s.periodEnd} title={s.fields[k]?.missingReason||s.fields[k]?.tag}>{format(s.fields[k]?.value,s.fields[k]?.unit==='USD/shares'?'USD/share':s.fields[k]?.unit==='shares'?'shares':'USD')}</td>)}</tr>)}</tbody></table></div>
 <h3>Valuation scenarios</h3><p>Projection: {report.assumptions.horizon} years. Economic share count: {report.assumptions.shares?.toLocaleString('en-US')??'Not supplied'} (manual).</p><div className="research-scroll"><table><thead><tr><th>Scenario</th><th>Growth</th><th>Discount</th><th>Terminal growth</th></tr></thead><tbody>{report.assumptions.scenarios.map(s=><tr key={s.name}><td>{s.name}</td><td>{format(s.growth,'ratio')}</td><td>{format(s.discount,'ratio')}</td><td>{format(s.terminalGrowth,'ratio')}</td></tr>)}</tbody></table></div><p>{report.valuation.method}. Present value of projected cash-flow proxy, not a forecast or target price.</p>{report.valuation.reasons.map(x=><p key={x}>{x}</p>)}<div className="research-scroll"><table><thead><tr><th>Scenario</th><th>Illustrative total PV</th><th>PV / manual share</th><th>Terminal PV share</th></tr></thead><tbody>{report.valuation.scenarios.map(s=><tr key={s.name}><td>{s.name}</td><td>{format(s.presentValue,'USD')}</td><td>{format(s.illustrativePerShare,'USD/share')}</td><td>{format(s.terminalValueShare,'ratio')}</td></tr>)}</tbody></table></div>
 <h3>Recent company filings</h3>{report.packet.recentFilings?.length?report.packet.recentFilings.map((f,i)=><p key={i}><a href={f.url} target="_blank" rel="noopener noreferrer">{f.form} · filed {f.filed}{f.periodEnd?' · period '+f.periodEnd:''}</a></p>):<p>Recent filing metadata unavailable.</p>}
</details>
 <details className="research-detail"><summary>AI evidence, limitations and source references</summary> <h3>AI interpretation</h3>{report.analysis.status==='completed'?<><p>{report.analysis.provider} / {report.analysis.model}. {report.analysis.warning}</p>{Object.entries(report.analysis.sections).map(([section,entries])=><div key={section}><h4>{section}</h4>{entries.map((item,i)=><p key={i}>{item.text} ({item.evidence.join(', ')})</p>)}</div>)}</>:<p>{report.analysis.warning||'No AI requested. Financial data and calculations are independent of AI.'}</p>}
 <h3>Limitations and assumptions</h3><ul>{report.limitations.map((l,i)=><li key={i}>{l}</li>)}</ul><h3>Source filings</h3>{report.packet.sources.map(s=><p key={s.id}><a href={s.url} target="_blank" rel="noopener noreferrer">{s.id}: Form {s.form}, period {s.periodEnd}, filed {s.filed}</a></p>)}</details><button type="button" onClick={download}>Export complete research JSON</button><p>Research and education only. Report stays in this browser session unless exported.</p></article>}</section>;
}
