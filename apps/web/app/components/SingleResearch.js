'use client';
import {useState,useRef} from 'react';
const initial=[{name:'bear',growth:0,discount:12,terminalGrowth:1},{name:'base',growth:5,discount:10,terminalGrowth:2},{name:'bull',growth:10,discount:9,terminalGrowth:3}];
const names={gemini:'Google Gemini',anthropic:'Anthropic Claude',xai:'xAI Grok',openai:'OpenAI'};
const format=(value,unit)=>value===null||value===undefined?'Unavailable':unit==='ratio'?new Intl.NumberFormat('en-US',{style:'percent',maximumFractionDigits:1}).format(value):new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',notation:unit==='USD/share'||Math.abs(value)<1e6?'standard':'compact',maximumFractionDigits:2}).format(value);
export default function SingleResearch({getSession}){
 const secret=useRef(null);
 const [ticker,setTicker]=useState(''),[exchange,setExchange]=useState(''),[horizon,setHorizon]=useState(5),[scenarios,setScenarios]=useState(initial),[shares,setShares]=useState(''),[provider,setProvider]=useState(''),[model,setModel]=useState(''),[models,setModels]=useState([]),[saved,setSaved]=useState(false),[consent,setConsent]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[report,setReport]=useState(null);
 async function request(path,body){
  const {data,error}=await getSession();if(error||!data.session)throw Error('Sign in again.');
  const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+data.session.access_token},body:JSON.stringify(body),cache:'no-store'});
  const d=await r.json();if(!r.ok)throw Error(d.error||'Research request failed.');return d;
 }
 function key(){const value=secret.current?.value.trim();if(secret.current)secret.current.value='';return value;}
 async function discover(){
  if(busy||!provider)return;const apiKey=saved?undefined:key();if(!saved&&!apiKey){setNotice('Enter the provider key first.');return;}
  setBusy(true);setNotice('');setModels([]);setModel('');
  try{const d=await request(saved?'/api/credentials':'/api/providers',{provider,apiKey,action:'models'});setModels(d.models??[]);setModel(d.models?.[0]??'');setNotice('Models retrieved. Re-enter your request-only key before running research.');}catch(e){setNotice(e.message);}finally{setBusy(false);}
 }
 async function run(e){
  e.preventDefault();if(busy)return;
  const apiKey=provider&&!saved?key():undefined;
  if(provider&&(!model||!consent||!saved&&!apiKey)){setNotice('Choose a model, key source and billing consent.');return;}
  setBusy(true);setNotice('');setReport(null);
  try{
   const a={horizon,scenarios:scenarios.map(s=>({name:s.name,growth:Number(s.growth)/100,discount:Number(s.discount)/100,terminalGrowth:Number(s.terminalGrowth)/100})),shares:shares.trim()?Number(shares):null};
   if(scenarios.some(s=>['growth','discount','terminalGrowth'].some(k=>s[k]==='')))throw Error('Complete all assumption inputs.');
   const r=await request('/api/research',{ticker:ticker.trim().toUpperCase(),exchange:exchange.trim()||undefined,assumptions:a,...(provider?{provider,model,apiKey,useSaved:saved,consent}: {})});
   setReport(r.report);
  }catch(e){setNotice(e.message||'Research failed.');}finally{setConsent(false);setBusy(false);}
 }
 function download(){
  if(!report)return;
  const blob=new Blob([JSON.stringify(report,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download='EquityLens-'+report.packet.security.symbol+'-'+report.generatedAt.slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 const fields=report?.packet.statements[0]?.fields??{};
 return <section className="research"><article className="panel"><p className="eyebrow">PHASE 2 / SINGLE COMPANY</p><h2>Company research</h2><p>SEC annual fundamentals, reproducible cash-flow scenarios and optional single-model interpretation. US GAAP Form 10-K companies only. No live price or analyst data. One daily request allowance is used per report; a provider call may incur charges.</p>
 <form onSubmit={run}><div className="research-grid"><label>Ticker<input required maxLength={12} placeholder="AAPL" value={ticker} onChange={e=>setTicker(e.target.value.toUpperCase())}/></label><label>Exchange (optional)<input maxLength={40} placeholder="Nasdaq" value={exchange} onChange={e=>setExchange(e.target.value)}/></label><label>Projection horizon<select value={horizon} onChange={e=>setHorizon(Number(e.target.value))}>{[3,5,10].map(v=><option key={v} value={v}>{v} years</option>)}</select></label><label>Manual total economic share count (optional)<input type="number" min="1" max="10000000000000" step="1" value={shares} onChange={e=>setShares(e.target.value)} placeholder="Leave blank for total value only"/></label></div>
 <h3>Illustrative assumptions — edit before use</h3><p>Defaults are arbitrary examples, not company forecasts. Discount rate and growth are annual percentages. The model is not suitable for all industries.</p>
 <div className="research-scroll"><table><thead><tr><th>Scenario</th><th>Growth %</th><th>Discount %</th><th>Terminal growth %</th></tr></thead><tbody>{scenarios.map((s,i)=><tr key={s.name}><th>{s.name}</th>{['growth','discount','terminalGrowth'].map(k=><td key={k}><input aria-label={s.name+' '+k} type="number" step=".1" required value={s[k]} onChange={e=>setScenarios(old=>old.map((row,j)=>j===i?{...row,[k]:e.target.value}:row))}/></td>)}</tr>)}</tbody></table></div>
 <label>Research interpretation<select value={provider} onChange={e=>{setProvider(e.target.value);setModel('');setModels([]);setConsent(false);if(secret.current)secret.current.value='';}}><option value="">Financial data and calculations only (no AI charge)</option>{Object.entries(names).map(([id,n])=><option key={id} value={id}>{n}</option>)}</select></label>
 {provider&&<><label className="check"><input type="checkbox" checked={saved} onChange={e=>{setSaved(e.target.checked);setModels([]);setModel('');if(secret.current)secret.current.value='';}}/>Use my saved encrypted key (vault must be configured)</label>{!saved&&<label>Request-only API key<input ref={secret} type="password" autoComplete="off" maxLength={512}/></label>}<button type="button" className="secondary" disabled={busy} onClick={discover}>Discover available models</button><label>Model ID<select value={model} onChange={e=>setModel(e.target.value)} required><option value="">Discover models first</option>{models.map(m=><option key={m}>{m}</option>)}</select></label><label className="check"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>I authorize a single potentially billable AI research request.</label></>}
 <button disabled={busy||!!provider&&(!model||!consent)}>{busy?'Retrieving evidence…':'Generate research report'}</button></form>{notice&&<p role="status">{notice}</p>}</article>
 {report&&<article className="panel research-report"><p className="eyebrow">EVIDENCE-BACKED RESEARCH / DEVELOPMENT ALPHA</p><h2>{report.packet.security.name} ({report.packet.security.symbol})</h2><p>{report.packet.security.exchange} · USD · {report.packet.security.industry||'Industry unavailable'} · retrieved {report.generatedAt}</p><p>Annual period ended {report.packet.statements[0].periodEnd}. No current market price or return target is supplied.</p>
 <h3>Financial health</h3><div className="research-scroll"><table><thead><tr><th>Metric</th><th>Value</th><th>Source</th></tr></thead><tbody>{report.metrics.map(m=><tr key={m.id}><td>{m.id} · {m.label}</td><td>{format(m.value,m.unit)}</td><td>{m.evidence.join(', ')}</td></tr>)}</tbody></table></div>
 <h3>Annual financial history</h3><div className="research-scroll"><table><thead><tr><th>Field</th>{report.packet.statements.map(s=><th key={s.periodEnd}>{s.periodEnd} ({s.source.id})</th>)}</tr></thead><tbody>{Object.keys(fields).map(k=><tr key={k}><td>{k}</td>{report.packet.statements.map(s=><td key={s.periodEnd} title={s.fields[k]?.missingReason||s.fields[k]?.tag}>{format(s.fields[k]?.value,s.fields[k]?.unit==='USD/shares'?'USD/share':'USD')}</td>)}</tr>)}</tbody></table></div>
 <h3>Valuation scenarios</h3><p>{report.valuation.method}. Present value of projected cash-flow proxy, not a forecast or target price.</p>{report.valuation.reasons.map(x=><p key={x}>{x}</p>)}<div className="research-scroll"><table><thead><tr><th>Scenario</th><th>Illustrative total PV</th><th>PV / manual share</th><th>Terminal PV share</th></tr></thead><tbody>{report.valuation.scenarios.map(s=><tr key={s.name}><td>{s.name}</td><td>{format(s.presentValue,'USD')}</td><td>{format(s.illustrativePerShare,'USD/share')}</td><td>{format(s.terminalValueShare,'ratio')}</td></tr>)}</tbody></table></div>
 <h3>AI interpretation</h3>{report.analysis.status==='completed'?<><p>{report.analysis.provider} / {report.analysis.model}. {report.analysis.warning}</p>{Object.entries(report.analysis.sections).map(([section,entries])=><div key={section}><h4>{section}</h4>{entries.map((item,i)=><p key={i}>{item.text} ({item.evidence.join(', ')})</p>)}</div>)}</>:<p>{report.analysis.warning||'No AI requested. Financial data and calculations are independent of AI.'}</p>}
 <h3>Limitations and assumptions</h3><ul>{report.limitations.map((l,i)=><li key={i}>{l}</li>)}</ul><h3>Source filings</h3>{report.packet.sources.map(s=><p key={s.id}><a href={s.url} target="_blank" rel="noopener noreferrer">{s.id}: Form {s.form}, period {s.periodEnd}, filed {s.filed}</a></p>)}<button onClick={download}>Export complete research JSON</button><p>Research and education only. Report stays in this browser session unless exported.</p></article>}</section>;
}
