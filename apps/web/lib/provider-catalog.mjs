// Only nonsecret model names and selection preferences are persisted on the user's device.
// Authoritative availability is always based on server-returned credential metadata.
const ids=['openai','gemini','anthropic','xai'];
const model=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/.test(x);
export function textModels(provider,models){
 const clean=[...new Set((Array.isArray(models)?models:[]).filter(model))].slice(0,150);
 if(provider==='openai')return clean.filter(x=>/^(gpt-|o[1-9])/.test(x)&&!/(embedding|audio|realtime|transcri|tts|image|moderation|instruct|search-preview)/i.test(x));
 return clean;
}
export function readCatalog(storage,userId,credentials){
 let cache={};try{cache=JSON.parse(storage.getItem('equitylens-models-v1:'+userId)||'{}');}catch{}
 return Object.fromEntries(credentials.filter(x=>ids.includes(x.provider)&&x.status!=='revoked').map(x=>{
  const c=cache?.[x.provider],models=c?.revision===x.updated_at?textModels(x.provider,c.models):[];
  return [x.provider,{credential:x,models,model:models.includes(c?.model)?c.model:models[0]??'',generationTested:c?.revision===x.updated_at&&c?.generationTested===true}];
 }));
}
export function writeCatalog(storage,userId,catalog){
 const data=Object.fromEntries(Object.entries(catalog).filter(([id,x])=>ids.includes(id)&&x?.credential).map(([id,x])=>[id,{revision:x.credential.updated_at,models:textModels(id,x.models),model:x.models.includes(x.model)?x.model:'',generationTested:x.generationTested===true}]));
 try{storage.setItem('equitylens-models-v1:'+userId,JSON.stringify(data));}catch{}
}
export function catalogEntry(credential,models,prior={},tested=false){
 const list=textModels(credential.provider,models);
 return {credential,models:list,model:list.includes(prior.model)?prior.model:list[0]??'',generationTested:tested};
}
