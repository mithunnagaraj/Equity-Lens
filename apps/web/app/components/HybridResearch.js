'use client';
import {useState,useRef,useEffect} from 'react';
import {researchPrompt,normalizeResearch,applyResearch,cacheKey,identity} from '@equitylens/research-engine/hybrid';
const money=x=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(x);
const labels={business:'Business model',competition:'Competition and moat',management:'Management and capital allocation',earnings:'Earnings outlook',analyst_consensus:'Analyst consensus',institutional:'Institutional / insider activity',technical:'Technical trends',macro:'Macro and regulation',catalyst:'Catalysts',risk:'Risks'};
const today=()=>new Date().toISOString().slice(0,10);
export default function HybridResearch({report,request,cache,onApply,automaticResearch=null,connection,openSettings}){
 const security=report.packet.security,asOf=report.generatedAt.slice(0,10);
 const [candidate,setCandidate]=useState(()=>automaticResearch?.candidate??null),[mode,setMode]=useState(()=>automaticResearch?.candidate?(automaticResearch.mode??'openai_web_search'):null),[raw,setRaw]=useState(''),[notice,setNotice]=useState(()=>automaticResearch?.error??(automaticResearch?.candidate?'Automatic research retrieved. Review the source links below.':'')),[error,setError]=useState(()=>!!automaticResearch?.error),[busy,setBusy]=useState(false),[model,setModel]=useState(''),[consent,setConsent]=useState(false),[rights,setRights]=useState(false),[quoteReviewed,setQuoteReviewed]=useState(false),[basis,setBasis]=useState(false),[forwardReviewed,setForwardReviewed]=useState(false),[replace,setReplace]=useState(false),[cacheConsent,setCacheConsent]=useState(false);
 const key=useRef(null),promptRef=useRef(null),reviewRef=useRef(null),statusRef=useRef(null),searchLock=useRef(false),reviewRequested=useRef(false);
 useEffect(()=>{if(candidate&&reviewRequested.current)reviewRef.current?.scrollIntoView({block:'start',behavior:'smooth'});},[candidate]);
 useEffect(()=>{if(connection?.model)setModel(connection.model);},[connection]);
 let prompt='',id='';try{identity(security);prompt=researchPrompt(security,asOf);id=cacheKey(security,asOf);}catch{}
 const applied=report.webResearch;
 const hasAdvanced=report.marketSupplement?.input&&(report.marketSupplement.input.history||report.marketSupplement.input.peers?.length||report.marketSupplement.input.analyst||report.marketSupplement.input.business||report.marketSupplement.input.fcff);
 const cached=id&&cache.current.get(id);
 const current=asOf===today();
 function resetReview(){setRights(false);setQuoteReviewed(false);setBasis(false);setForwardReviewed(false);setReplace(false);setCacheConsent(false);}
 function stage(value,origin){const normalized=normalizeResearch(value,security,asOf);reviewRequested.current=true;setError(false);setCandidate(normalized);setMode(origin);resetReview();setNotice('Research candidate ready. Review the source pages before applying.');}
 async function copy(){
  setError(false);try{await navigator.clipboard.writeText(prompt);setNotice('Prompt copied. Paste it into a web-enabled chat and copy its JSON response back here.');}catch{promptRef.current?.focus();promptRef.current?.select();setNotice('Select and copy the prompt manually.');}
 }
 function paste(){setCandidate(null);setMode(null);resetReview();setError(false);try{stage(raw.trim(),'external_chat');setRaw('');}catch(e){setError(true);setNotice(e.message||'Invalid research JSON.');}}
 async function search(){
  if(busy||searchLock.current||!consent||!current)return;
  const useSaved=!!connection,apiKey=useSaved?undefined:key.current?.value.trim();if(key.current)key.current.value='';
  if(!useSaved&&!apiKey||!model.trim()){setError(true);setNotice('Enter an OpenAI API key and a web-search-capable Responses API model ID.');return;}
  searchLock.current=true;setBusy(true);setError(false);setNotice('');setCandidate(null);resetReview();
  try{const d=await request('/api/research/web',{...identity(security),asOf,model:model.trim(),...(useSaved?{useSaved:true}:{apiKey}),consent:true});stage(d.candidate,'openai_web_search');}catch(e){setError(true);setNotice(e.message||'Search unavailable; try the manual prompt.');}finally{searchLock.current=false;setConsent(false);setBusy(false);}
 }
 function accept(){
  setError(false);setNotice('');
  try{
   if(!current)throw Error('Refresh the company report for today before applying research.');
   if(quoteReviewed&&hasAdvanced&&!replace)throw Error('Confirm replacement of existing advanced market inputs.');
   const result=applyResearch(report,candidate,{rightsConfirmed:rights,quoteConfirmed:quoteReviewed,shareBasisConfirmed:basis,forwardConfirmed:forwardReviewed});
   result.webResearch.mode=mode;
   if(cacheConsent){cache.current.set(id,{candidate:result.webResearch.data,mode});for(const k of [...cache.current.keys()]){if(JSON.parse(k)[3]!==asOf)cache.current.delete(k);}while(cache.current.size>12)cache.current.delete(cache.current.keys().next().value);}
   onApply(result);
   setNotice(result.selection?'Reviewed assumptions applied. See the calculated five-horizon scenarios above.':quoteReviewed?'Reviewed closing price applied. Choose or import assumptions to calculate price scenarios.':'Reviewed research observations attached; existing price calculations unchanged.');
  }catch(e){setError(true);setNotice(e.message||'Unable to apply research.');}
 }
 if(!prompt)return <section><p>Hybrid research supports USD Nasdaq and NYSE companies only.</p></section>;
 return <section className="hybrid-research"><p>Research using your existing ChatGPT account, or optionally run OpenAI web search inside EquityLens. No automatic searches or extra market-data subscription. Links and dates are validated, but source claims and data rights are not independently verified.</p>
 {!current&&<p role="alert">This report is from an earlier UTC date. Generate a fresh report before searching or applying new research.</p>}
 <h4>Option A — Use ChatGPT directly (no EquityLens AI API call)</h4><p>Copy this ticker-specific prompt into ChatGPT with web search, then paste the JSON response here. You can use another web-enabled chat if it follows the same schema.</p>
 <button type="button" className="secondary" onClick={copy}>Copy research prompt</button>
 <details className="research-detail"><summary>View prompt</summary><textarea ref={promptRef} value={prompt} readOnly rows={8} aria-label="Research prompt"/></details>
 <label>Paste the research JSON<textarea rows={5} value={raw} maxLength={32000} onChange={e=>setRaw(e.target.value)} placeholder="Paste JSON only, without code fences or API keys."/></label>
 <button type="button" disabled={!raw.trim()||busy||!current} onClick={paste}>Review imported research</button>
 {notice&&<p ref={statusRef} className={error?'hybrid-error':'hybrid-status'} role={error?'alert':'status'}>{notice}</p>}
 <details className="research-detail"><summary>Option B — Search inside EquityLens (optional paid API usage)</summary><p>Uses one request-only OpenAI API key and one Responses API request with up to three hosted search tool calls and 3,000 output tokens. Search and token fees may apply; ChatGPT subscriptions do not cover API usage. No automatic retry. One EquityLens daily allowance is consumed. Use a model with web search support.</p>
 {connection?<><p>Using saved OpenAI key ending {connection.credential.last_four}.</p><label>OpenAI model<select value={model} onChange={e=>{setModel(e.target.value);setConsent(false);}} disabled={busy}><option value="">Choose a model</option>{connection.models.map(m=><option key={m}>{m}</option>)}</select></label><button type="button" className="secondary" onClick={openSettings}>Manage AI connections</button></>:<><label>OpenAI Responses model ID<input value={model} maxLength={160} onChange={e=>setModel(e.target.value)} placeholder="Enter a web-search-capable model ID" disabled={busy}/></label><label>Request-only OpenAI API key<input type="password" autoComplete="off" spellCheck={false} ref={key} maxLength={512} disabled={busy}/></label>
 </>}
 <label className="check"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)} disabled={busy}/>Authorize the search and potential provider charges; only issuer identity and research date are sent, not portfolio or imported data.</label>
 <button type="button" disabled={!consent||!model.trim()||busy||!current} onClick={search}>{busy?'Searching sources…':'Run web research'}</button></details>
 {cached&&current&&<div><button type="button" className="secondary" disabled={busy} onClick={()=>stage(cached.candidate,cached.mode)}>Reuse today's session research (no API call)</button><button type="button" className="text" onClick={()=>{cache.current.delete(id);setNotice('Cached candidate removed. Applied report is unchanged.');}}>Clear cached candidate</button></div>}
 {candidate&&<div className="hybrid-review" ref={reviewRef}><h4>Review research before applying</h4><p>{mode==='openai_web_search'?'OpenAI search-source URLs matched; not independently fact-checked.':'External chat import; links are user-supplied and not independently checked.'} Research date: {candidate.asOf} UTC.</p>
 {candidate.quote?<p><strong>Closing-price candidate: {money(candidate.quote.price)}</strong> ({candidate.quote.asOf}) · <a href={candidate.quote.url} target="_blank" rel="noopener noreferrer">Review price source</a></p>:<p>No sourced closing price; projections cannot be calculated from this import alone.</p>}
 {candidate.observations.map(o=><div className="hybrid-observation" key={o.category}><strong>{labels[o.category]}</strong> <small>({o.kind} · {o.asOf})</small><p>{o.text} <a href={o.url} target="_blank" rel="noopener noreferrer">Source</a></p></div>)}
 {candidate.forward.length>0&&<details className="research-detail"><summary>Review proposed earnings and valuation assumptions ({candidate.forward.length} horizons)</summary>{candidate.forward.map(f=><div key={f.months}><h4>{f.months} months · {f.targetDate}</h4><p>{f.rationale} <a href={f.url} target="_blank" rel="noopener noreferrer">Assumption source ({f.asOf})</a></p><div className="research-scroll"><table><thead><tr><th>Case</th><th>Forward EPS</th><th>Exit P/E</th></tr></thead><tbody>{f.scenarios.map(s=><tr key={s.name}><td>{s.name}</td><td>{money(s.eps)}</td><td>{s.pe}x</td></tr>)}</tbody></table></div></div>)}<p>These are model-proposed conditional assumptions, not verified analyst forecasts or consensus.</p></details>}
 <label className="check"><input type="checkbox" checked={rights} onChange={e=>setRights(e.target.checked)}/>I reviewed the linked observations and have permission to use them privately.</label>
 {candidate.quote&&<><label className="check"><input type="checkbox" checked={quoteReviewed} onChange={e=>{setQuoteReviewed(e.target.checked);setBasis(false);setForwardReviewed(false);setReplace(false);}}/>Use the closing price: I checked the ticker, regular-session close, currency, date and linked price source.</label>
 {quoteReviewed&&<><label className="check"><input type="checkbox" checked={basis} onChange={e=>{setBasis(e.target.checked);setForwardReviewed(false);}}/>I verified the price and annual/forward EPS use the same share class and split basis.</label>
 {candidate.forward.length>0&&<label className="check"><input type="checkbox" checked={forwardReviewed} disabled={!basis} onChange={e=>setForwardReviewed(e.target.checked)}/>I reviewed the forward EPS, source rationale and exit P/E assumptions. Calculate conditional scenarios using these inputs.</label>}
 {hasAdvanced&&<label className="check"><input type="checkbox" checked={replace} onChange={e=>setReplace(e.target.checked)}/>Replace previous market context (including advanced imported data) with this reviewed closing price.</label>}</>}</>}
 <label className="check"><input type="checkbox" checked={cacheConsent} onChange={e=>setCacheConsent(e.target.checked)}/>My source rights permit reuse; keep this candidate in memory for today's research in this signed-in session.</label>
 <button type="button" disabled={!rights||busy||!current||quoteReviewed&&(!basis||hasAdvanced&&!replace)} onClick={accept}>Apply reviewed research</button></div>}
 {applied&&<p>Applied research: {applied.data.asOf} · {applied.mode==='openai_web_search'?'OpenAI web search':'External chat'} · {applied.review.forwardConfirmed?'conditional forward inputs used':applied.review.quoteConfirmed?'closing price used':'observations only'}. Source verification remains your responsibility.</p>}
 {notice&&candidate&&<p className={error?'hybrid-error':'hybrid-status'} role={error?'alert':'status'}>{notice}</p>}</section>;
}
