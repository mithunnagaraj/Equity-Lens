import {eligibleText,policyAllows} from './model-policy.mjs';
const ids=['openai','gemini','anthropic','xai'],TTL=7*86400000;
export function textModels(provider,models){return [...new Set((Array.isArray(models)?models:[]).filter(x=>eligibleText(provider,x)))].slice(0,150);}
export function choices(entry,capability='text',now=Date.now()){
 if(!entry||!Array.isArray(entry.candidates))return [];
 return entry.candidates.filter(m=>{
  const checked=entry.checked?.[m]?.[capability],t=Date.parse(checked??'');
  return policyAllows(entry.credential.provider,m,entry.mode,capability)&&Number.isFinite(t)&&t<=now&&now-t<=TTL;
 });
}
export function availableCandidates(entry,capability='text'){return (entry?.candidates??[]).filter(m=>policyAllows(entry.credential.provider,m,entry.mode,capability));}
export function withMode(entry,mode){return finalize({...entry,mode,checked:mode===entry.mode?entry.checked:{}});}
function finalize(e){const models=choices(e),webModels=choices(e,'web');return {...e,models,webModels,model:models.includes(e.model)?e.model:models[0]??'',webModel:webModels.includes(e.webModel)?e.webModel:webModels[0]??''};}
export function catalogEntry(credential,models,prior={}){
 return finalize({credential,candidates:textModels(credential.provider,models),mode:prior.mode??'blocked',checked:{},model:'',webModel:''});
}
export function markChecked(entry,model,capability,checkedAt){
 if(!availableCandidates(entry,capability).includes(model))return entry;
 return finalize({...entry,checked:{...entry.checked,[model]:{...entry.checked?.[model],[capability]:checkedAt}}});
}
export function clearChecked(entry,model,capability){
 const checked={...entry.checked,[model]:{...entry.checked?.[model]}};delete checked[model][capability];return finalize({...entry,checked});
}
export function readCatalog(storage,userId,credentials){
 let cache={};try{cache=JSON.parse(storage.getItem('equitylens-models-v2:'+userId)||'{}');}catch{}
 return Object.fromEntries(credentials.filter(x=>ids.includes(x.provider)&&x.status!=='revoked').map(x=>{
  const c=cache?.[x.provider],same=c?.revision===x.updated_at;
  const entry=finalize({credential:x,candidates:same?textModels(x.provider,c.candidates):[],mode:same&&['free_project','paid'].includes(c.mode)?c.mode:'blocked',checked:same?c.checked??{}:{},model:same?c.model:'',webModel:same?c.webModel:''});
  return [x.provider,entry];
 }));
}
export function writeCatalog(storage,userId,catalog){
 const data=Object.fromEntries(Object.entries(catalog).filter(([id,x])=>ids.includes(id)&&x?.credential).map(([id,x])=>[id,{revision:x.credential.updated_at,candidates:textModels(id,x.candidates),mode:x.mode,checked:x.checked,model:x.model,webModel:x.webModel}]));
 try{storage.setItem('equitylens-models-v2:'+userId,JSON.stringify(data));}catch{}
}
