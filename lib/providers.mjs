const origins={openai:'https://api.openai.com/v1',xai:'https://api.x.ai/v1',anthropic:'https://api.anthropic.com/v1',gemini:'https://generativelanguage.googleapis.com/v1beta'};
const validModel=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/.test(x);
const isGeminiAgent=model=>model.startsWith('antigravity-');
const isStableGeminiFlash=model=>/^gemini-\d+(?:\.\d+)?-flash(?:-lite)?$/.test(model);
export const validProvider=p=>typeof p==='string'&&Object.hasOwn(origins,p);
export const validKey=k=>typeof k==='string'&&/^[!-~]{12,512}$/.test(k);
export function normalizeKey(value){
 if(typeof value!=='string')return null;
 const trimmed=value.trim();
 const key=trimmed.replace(/^(["'])(.*)\1$/,'$2').trim();
 return validKey(key)?key:null;
}
export class ProviderError extends Error {constructor(status){super('Provider request failed');this.status=status;}}
export function buildRequest(provider,key,action,model){
 if(!validProvider(provider)||!validKey(key)||!['models','test'].includes(action)||action==='test'&&!validModel(model))throw new ProviderError(400);
 if(provider==='gemini'&&action==='test'&&isGeminiAgent(model))throw new ProviderError(404);
 const base=origins[provider],headers={'Content-Type':'application/json','Accept':'application/json'};
 if(provider==='gemini')headers['x-goog-api-key']=key;
 else if(provider==='anthropic'){headers['x-api-key']=key;headers['anthropic-version']='2023-06-01';}
 else headers.Authorization='Bearer '+key;
 const init={headers,redirect:'error',cache:'no-store'};
 if(action==='models')return {url:base+'/models',init:{...init,method:'GET'}};
 const prompt='Reply with exactly the word OK. This is a connectivity test.';
 let path='/chat/completions',body={model,messages:[{role:'user',content:prompt}]};
 if(provider==='openai')body.max_completion_tokens=64;
 else if(provider==='xai')body.max_tokens=64;
 else if(provider==='anthropic'){path='/messages';body={model,max_tokens:64,messages:[{role:'user',content:prompt}]};}
 else{path='/models/'+encodeURIComponent(model)+':generateContent';body={contents:[{parts:[{text:prompt}]}],generationConfig:{maxOutputTokens:64}};}
 return {url:base+path,init:{...init,method:'POST',body:JSON.stringify(body)}};
}
export async function callProvider(provider,key,action,model,fetcher=fetch){
 const {url,init}=buildRequest(provider,key,action,model);
 let response;
 try{response=await fetcher(url,{...init,signal:AbortSignal.timeout(20000)});}catch{throw new ProviderError(502);}
 if(!response.ok)throw new ProviderError(response.status);
 let data;try{data=await response.json();}catch{throw new ProviderError(502);}
 if(action==='models'){
 const raw=provider==='gemini'?data.models:data.data;
 if(!Array.isArray(raw))throw new ProviderError(502);
 const ids=raw.filter(x=>x&&typeof x==='object'&&(provider!=='gemini'||x.supportedGenerationMethods?.includes('generateContent'))).map(x=>provider==='gemini'?String(x.name??'').replace(/^models\//,''):x.id).filter(x=>validModel(x)&&!x.includes(key));
 const models=[...new Set(ids)].sort();
 if(provider==='gemini'){
 const textModels=models.filter(model=>!isGeminiAgent(model));
 return {models:[
 ...textModels.filter(isStableGeminiFlash),
 ...textModels.filter(model=>!isStableGeminiFlash(model)),
 ].slice(0,150)};
 }
 return {models:models.slice(0,150)};
 }
 const ok=provider==='gemini'?Array.isArray(data.candidates)&&data.candidates.some(x=>Array.isArray(x.content?.parts)&&x.content.parts.some(p=>typeof p.text==='string'&&p.text.trim())):provider==='anthropic'?Array.isArray(data.content)&&data.content.some(x=>x.type==='text'&&typeof x.text==='string'&&x.text.trim()):Array.isArray(data.choices)&&data.choices.some(x=>typeof x.message?.content==='string'&&x.message.content.trim());
 if(!ok)throw new ProviderError(422);
 return {generated:true};
}
export function publicError(e){
 const code=e instanceof ProviderError?e.status:502;
 if(code===400)return 'Invalid request or provider rejected the request.';
 if(code===401||code===403)return 'Provider rejected the key or its permissions.';
 if(code===404)return 'Model is unavailable for this account.';
 if(code===402||code===429)return 'Provider quota, billing or rate limit reached.';
 if(code===422)return 'Provider responded without a usable text result.';
 return 'Provider is unavailable or the connection timed out.';
}
