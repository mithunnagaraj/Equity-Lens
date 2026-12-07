import {resolveSavedKey} from '../../../../lib/saved-key.mjs';
import {authorizeProviderRequest,AuthorizationError} from '../../../../lib/provider-auth.mjs';
import {validKey,validModel,ProviderError,publicError} from '@equitylens/ai-engine';
import {webResearchOpenAI} from '@equitylens/ai-engine/web-research';
import {identity,researchPrompt,normalizeResearchPartial,sourceURL} from '@equitylens/research-engine/hybrid';
export const runtime='nodejs';
export const maxDuration=60;
const reply=(b,status=200)=>Response.json(b,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
async function body(req){if(!req.body)throw Error();const r=req.body.getReader(),chunks=[];let n=0;try{while(true){const {done,value}=await r.read();if(done)break;n+=value.length;if(n>4096){await r.cancel();throw Error();}chunks.push(Buffer.from(value));}}finally{r.releaseLock();}return JSON.parse(Buffer.concat(chunks).toString('utf8'));}
export async function POST(req){
 const auth=req.headers.get('authorization')??'';
 if(!/^Bearer [A-Za-z0-9._-]{20,4096}$/.test(auth))return reply({error:'Sign in first.'},401);
 if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('sec-fetch-site')==='cross-site')return reply({error:'Cross-origin request denied.'},403);
 if(req.headers.get('content-type')?.split(';',1)[0].trim().toLowerCase()!=='application/json')return reply({error:'JSON required.'},415);
 let input,s;const now=new Date().toISOString().slice(0,10);
 try{input=await body(req);s=identity(input);if(input.asOf!==now||input.consent!==true||(input.useSaved===true?input.apiKey!==undefined:!validKey(input.apiKey))||!validModel(input.model))throw Error();}catch{return reply({error:'Choose a valid OpenAI model, one key source, current report date and explicit billing consent.'},400);}
 try{
  const user=await authorizeProviderRequest(auth);
  let key=input.apiKey;
  if(input.useSaved===true){try{key=await resolveSavedKey(user.id,'openai');}catch{return reply({error:'Saved OpenAI key unavailable. Open Settings to connect or replace your key.',code:'SAVED_KEY_UNAVAILABLE'},422);}}
  const result=await webResearchOpenAI(key,input.model,researchPrompt(s,now));
  const allowed=new Set();for(const u of result.urls){try{allowed.add(sourceURL(u));}catch{}}
  const {candidate,warnings}=normalizeResearchPartial(result.raw,s,now,{allowedUrls:allowed});
  if(JSON.stringify(candidate).includes(key))throw new ProviderError(422);
  const linked=[candidate.quote?.url,...candidate.observations.map(o=>o.url),...candidate.forward.map(f=>f.url)].filter(Boolean);
  const sourceCount=new Set(linked).size;
  const yahooReferenced=linked.some(u=>{const host=new URL(u).hostname;return host==='finance.yahoo.com'||host.endsWith('.finance.yahoo.com');});
  return reply({candidate,warnings,validation:{checkedAt:new Date().toISOString(),model:input.model,searchCalls:result.searchCalls,sourceCount,yahooReferenced},mode:'openai_web_search',warning:'Provider source links matched; factual accuracy and data rights are not independently verified. Review each source. Search and token charges may apply.'});
 }catch(e){
  if(e instanceof AuthorizationError)return reply({error:e.message,code:e.code},e.status);
  if(e instanceof ProviderError)return reply({error:publicError(e)+' A search attempt may have incurred charges.'},[400,401,402,403,404,422,429].includes(e.status)?e.status:502);
  return reply({error:'Web research did not pass source-link or input validation. No data applied; the provider may have charged for this attempt.'},422);
 }
}
