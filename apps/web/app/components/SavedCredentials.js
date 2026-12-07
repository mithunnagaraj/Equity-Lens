'use client';
import {useState,useEffect,useRef} from 'react';
import {readApiResponse} from '../../lib/api-response.mjs';
import {readCatalog,writeCatalog,catalogEntry} from '../../lib/provider-catalog.mjs';
const names={openai:'OpenAI',gemini:'Google Gemini',anthropic:'Anthropic Claude',xai:'xAI Grok'};
export default function SavedCredentials({getSession,userId,onCatalog,catalog,active}){
 const keyRef=useRef(null),lock=useRef(false);
 const [provider,setProvider]=useState('openai'),[allowStore,setAllowStore]=useState(false),[allowCharge,setAllowCharge]=useState(false),[allowDelete,setAllowDelete]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[ready,setReady]=useState(false);
 const entry=catalog[provider],models=entry?.models??[],selected=entry?.model??'';
 function publish(next){writeCatalog(window.localStorage,userId,next);onCatalog(next);}
 async function request(action){
  if(lock.current)return;lock.current=true;setBusy(true);setNotice('');
  const apiKey=action==='connect'?keyRef.current?.value.trim():undefined;
  if(action==='connect'&&keyRef.current)keyRef.current.value='';
  try{
   const {data,error}=await getSession();if(error||!data.session||data.session.user.id!==userId)throw Error('Sign in again.');
   const response=await fetch('/api/credentials',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+data.session.access_token},body:JSON.stringify({action,provider,apiKey,model:selected,consent:action==='connect'?allowStore:action==='test'?allowCharge:undefined}),cache:'no-store'});
   const body=await readApiResponse(response);
   if(action==='list'){publish(readCatalog(window.localStorage,userId,body.credentials??[]));setReady(true);setNotice('Saved connections loaded.');}
   if(action==='connect'){publish({...catalog,[provider]:catalogEntry(body.credential,body.models)});setNotice('Connected and encrypted. Model discovery succeeded; generation has not been tested.');}
   if(action==='models'){publish({...catalog,[provider]:catalogEntry(body.credential,body.models,entry)});setNotice('Model list refreshed using your saved key.');}
   if(action==='test'){publish({...catalog,[provider]:catalogEntry(body.credential,models,entry,true)});setNotice('Live text generation succeeded for '+selected+'.');}
   if(action==='delete'){const next={...catalog};delete next[provider];publish(next);setNotice('Saved key removed. Revoke it separately in the provider dashboard if necessary.');}
  }catch(e){if(action==='list'){onCatalog({});setReady(false);}setNotice(e.message||'Connection operation failed.');}
  finally{setAllowStore(false);setAllowCharge(false);setAllowDelete(false);setBusy(false);lock.current=false;}
 }
 useEffect(()=>{request('list');},[userId]);
 function selectProvider(id){setProvider(id);if(keyRef.current)keyRef.current.value='';setAllowStore(false);setAllowCharge(false);setAllowDelete(false);setNotice('');}
 return <article className="panel"><h2>AI connections</h2><p>Connect each provider once. Keys are encrypted server-side, never saved in browser storage or returned to the browser. Model preferences are remembered on this device. Each live request may incur provider charges.</p>
 <div className="connection-grid">{Object.entries(names).map(([id,name])=><button key={id} type="button" className={provider===id?'nav-active':'secondary'} disabled={busy} onClick={()=>selectProvider(id)}>{name}<small>{catalog[id]?' · Connected':' · Not connected'}</small></button>)}</div>
 <h3>{names[provider]}</h3>{entry&&<p className="hybrid-status">Saved key ending {entry.credential.last_four} · {entry.credential.status==='validated'?'Provider accepted key':'Saved; validation pending'} {entry.generationTested?' · Text generation tested':''}</p>}
 {!ready&&<p>Encrypted vault must be configured before saving. Use Refresh connections after administrator setup.</p>}
 <details className="research-detail" open={!entry||undefined}><summary>{entry?'Replace API key':'Connect API key'}</summary><label>API key<input ref={keyRef} type="password" autoComplete="off" spellCheck={false} maxLength={512} disabled={busy} placeholder="Paste a restricted provider key"/></label><label className="check"><input type="checkbox" checked={allowStore} disabled={busy} onChange={e=>setAllowStore(e.target.checked)}/>Validate and save this key encrypted, replacing any existing connection for {names[provider]}.</label><button disabled={busy||!ready||!allowStore} onClick={()=>request('connect')}>{busy?'Connecting…':'Validate & connect'}</button></details>
 {entry&&<><label>Preferred model<select value={selected} disabled={busy||!models.length} onChange={e=>{publish({...catalog,[provider]:{...entry,model:e.target.value,generationTested:false}});setAllowCharge(false);}}><option value="">Choose a model</option>{models.map(m=><option key={m}>{m}</option>)}</select></label><button className="secondary" disabled={busy} onClick={()=>request('models')}>Refresh available models</button><p>Model discovery confirms account access to the listed models, not compatibility with every research endpoint. OpenAI web-search compatibility is checked by the actual research call.</p><label className="check"><input type="checkbox" checked={allowCharge} disabled={busy||!selected} onChange={e=>setAllowCharge(e.target.checked)}/>Authorize a small live text generation test.</label><button disabled={busy||!selected||!allowCharge} onClick={()=>request('test')}>Test selected model</button><details className="research-detail"><summary>Disconnect provider</summary><label className="check"><input type="checkbox" checked={allowDelete} disabled={busy} onChange={e=>setAllowDelete(e.target.checked)}/>Remove saved {names[provider]} credential.</label><button className="secondary" disabled={busy||!allowDelete} onClick={()=>request('delete')}>Disconnect</button></details></>}
 <button className="secondary" disabled={busy} onClick={()=>request('list')}>Refresh connections</button>{notice&&<p className="hybrid-status" role="status">{notice}</p>}</article>;
}
