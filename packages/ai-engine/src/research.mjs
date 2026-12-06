import {buildRequest,validProvider,validKey,validModel,ProviderError} from './providers.mjs';
export async function generateInterpretation(provider,key,model,system,user,fetcher=fetch){
 if(!validProvider(provider)||!validKey(key)||!validModel(model)||typeof system!=='string'||typeof user!=='string'||system.length>3000||user.length>16000)throw new ProviderError(400);
 const {url,init}=buildRequest(provider,key,'test',model);
 const body=JSON.parse(init.body);
 if(provider==='gemini'){body.systemInstruction={parts:[{text:system}]};body.contents=[{role:'user',parts:[{text:user}]}];body.generationConfig={maxOutputTokens:1500,responseMimeType:'application/json'};}
 else if(provider==='anthropic'){body.system=system;body.messages=[{role:'user',content:user}];body.max_tokens=1500;}
 else{body.messages=[{role:'system',content:system},{role:'user',content:user}];if(provider==='openai')body.max_completion_tokens=1500;else body.max_tokens=1500;}
 let r;try{r=await fetcher(url,{...init,body:JSON.stringify(body),signal:AbortSignal.timeout(25000)});}catch{throw new ProviderError(502);}
 if(!r.ok)throw new ProviderError(r.status);
 let data;try{data=await r.json();}catch{throw new ProviderError(502);}
 const output=provider==='gemini'?data.candidates?.[0]?.content?.parts?.filter(p=>!p.thought&&typeof p.text==='string').map(p=>p.text).join(''):provider==='anthropic'?data.content?.filter(p=>p.type==='text').map(p=>p.text).join(''):data.choices?.[0]?.message?.content;
 if(typeof output!=='string'||!output.trim()||output.length>12000||output.includes(key))throw new ProviderError(422);
 return output;
}
