'use client';
import {choices} from '../../lib/provider-catalog.mjs';
const names={gemini:'Google Gemini',anthropic:'Anthropic Claude',xai:'xAI Grok',openai:'OpenAI'};
export const emptyProviders=()=>Object.fromEntries(Object.keys(names).map(id=>[id,{enabled:false,saved:false,models:[],model:''}]));
export default function MultiProviderPicker({providers,catalog,update,busy,consent,setConsent}){
 const count=Object.values(providers).filter(p=>p.enabled).length;
 return <div className="multi-picker"><h3>Choose independent verified models</h3><p>Each selected model receives the same financial evidence. Each request may consume quota or credits; no automatic retries.</p>
 {Object.entries(names).filter(([id])=>choices(catalog[id]).length).map(([id,label])=>{const p=providers[id],models=choices(catalog[id]);return <fieldset key={id} className="multi-provider" disabled={busy}><label className="check"><input type="checkbox" checked={p.enabled} onChange={e=>update(id,{enabled:e.target.checked,saved:true})}/>{label}</label>{p.enabled&&<label>Model<select required value={p.model} onChange={e=>update(id,{model:e.target.value})}><option value="">Choose verified model</option>{models.map(m=><option key={m}>{m}</option>)}</select></label>}</fieldset>;})}
 <label className="check"><input type="checkbox" disabled={busy||count<2} checked={consent} onChange={e=>setConsent(e.target.checked)}/>Authorize up to {count} potentially billable research calls.</label></div>;
}
