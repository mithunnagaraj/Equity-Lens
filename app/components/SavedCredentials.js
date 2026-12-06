'use client';
import {useState,useRef} from 'react';
const names={gemini:'Google Gemini',anthropic:'Anthropic Claude',xai:'xAI Grok',openai:'OpenAI'};
export default function SavedCredentials({getSession}){
 const keyRef=useRef(null);
 const [provider,setProvider]=useState('gemini'),[stored,setStored]=useState([]),[models,setModels]=useState([]),[model,setModel]=useState(''),[allowStore,setAllowStore]=useState(false),[allowCharge,setAllowCharge]=useState(false),[allowDelete,setAllowDelete]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 async function request(action){
  if(busy)return;
  const apiKey=action==='save'?keyRef.current?.value.trim():undefined;
  if(keyRef.current)keyRef.current.value='';
  setBusy(true);setNotice('');
  try{
   const {data,error}=await getSession();
   if(error||!data.session)throw Error('Sign in again.');
   const response=await fetch('/api/credentials',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+data.session.access_token},body:JSON.stringify({action,provider,apiKey,model,consent:action==='save'?allowStore:action==='test'?allowCharge:undefined}),cache:'no-store'});
   const body=await response.json();
   if(!response.ok)throw Error(body.error||'Credential operation failed.');
   if(action==='list'){setStored(body.credentials??[]);setNotice('Saved credentials refreshed.');}
   if(action==='save'){setStored(old=>[...old.filter(x=>x.provider!==provider),body.credential]);setModels([]);setModel('');setNotice('Credential encrypted and saved; not yet validated.');}
   if(action==='delete'){setStored(old=>old.filter(x=>x.provider!==provider));setModels([]);setModel('');setNotice('Saved credential deleted. Revoke it separately in the provider dashboard if necessary.');}
   if(action==='rotate'){if(body.credential)setStored(old=>[...old.filter(x=>x.provider!==provider),body.credential]);setNotice(body.rotated?'Credential re-encrypted with the active key version.':'Credential already uses the active version.');}
   if(action==='models'){setModels(body.models??[]);setModel(body.models?.[0]??'');setNotice('Model discovery succeeded.');}
   if(action==='test')setNotice('Text generation test succeeded.');
  }catch(e){setNotice(e.message||'Credential operation failed.');}
  finally{setAllowStore(false);setAllowCharge(false);setAllowDelete(false);setBusy(false);}
 }
 return <article className="panel"><h2>Optional encrypted credentials</h2><p>Request-only mode remains available above. Only save dedicated restricted keys. This feature requires server-side vault configuration. Saving, rotation, model discovery and generation share the daily request allowance.</p><button disabled={busy} onClick={()=>request('list')}>Refresh saved providers</button><ul>{stored.map(x=><li key={x.provider}>{names[x.provider]} · ending {x.last_four} · encryption v{x.key_version}{x.rotation_required?' · rotation needed':''}</li>)}</ul><label>Provider<select value={provider} disabled={busy} onChange={e=>{setProvider(e.target.value);if(keyRef.current)keyRef.current.value='';setModels([]);setModel('');setNotice('');setAllowStore(false);setAllowCharge(false);setAllowDelete(false);}}>{Object.entries(names).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label><label>New API key<input ref={keyRef} type="password" autoComplete="off" spellCheck={false} maxLength={512} disabled={busy}/></label><label className="check"><input type="checkbox" checked={allowStore} disabled={busy} onChange={e=>setAllowStore(e.target.checked)}/>I agree to store this provider key encrypted on the server, replacing any saved key for this provider.</label><button disabled={busy||!allowStore} onClick={()=>request('save')}>Save or replace encrypted key</button><hr/><div className="test"><button disabled={busy} onClick={()=>request('models')}>Discover models using saved key</button><button className="secondary" disabled={busy} onClick={()=>request('rotate')}>Re-encrypt with active key version</button>{models.length>0&&<><label>Model<select value={model} disabled={busy} onChange={e=>setModel(e.target.value)}>{models.map(m=><option key={m}>{m}</option>)}</select></label><label className="check"><input type="checkbox" checked={allowCharge} disabled={busy} onChange={e=>setAllowCharge(e.target.checked)}/>I authorize a potentially billable text generation test.</label><button disabled={busy||!allowCharge||!model} onClick={()=>request('test')}>Test saved key</button></>}<label className="check"><input type="checkbox" checked={allowDelete} disabled={busy} onChange={e=>setAllowDelete(e.target.checked)}/>Delete this provider's saved credential.</label><button className="secondary" disabled={busy||!allowDelete} onClick={()=>request('delete')}>Delete saved key</button></div>{notice&&<p role="status">{notice}</p>}</article>;
}
