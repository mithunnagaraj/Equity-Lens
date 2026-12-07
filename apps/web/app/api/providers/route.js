import {callProvider,validProvider,validModel,validKey,publicError,ProviderError} from '../../../lib/providers.mjs';
import {authorizeProviderRequest,AuthorizationError} from '../../../lib/provider-auth.mjs';
export const runtime='nodejs';
export const maxDuration=30;
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
async function readBounded(req){
 if(!req.body)throw Error();
 const reader=req.body.getReader();let total=0,parts=[];
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>4096){await reader.cancel();throw Error();}parts.push(value);}}finally{reader.releaseLock();}
 const buf=new Uint8Array(total);let at=0;for(const p of parts){buf.set(p,at);at+=p.length;}return JSON.parse(new TextDecoder().decode(buf));
}
export async function POST(req){
 const auth=req.headers.get('authorization')??'';
 if(!/^Bearer [A-Za-z0-9._-]{20,4096}$/.test(auth))return reply({error:'Sign in first.'},401);
 if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('sec-fetch-site')==='cross-site')return reply({error:'Cross-origin request denied.'},403);
 if(req.headers.get('content-type')?.split(';',1)[0].trim().toLowerCase()!=='application/json')return reply({error:'JSON required.'},415);
 let body;try{body=await readBounded(req);}catch{return reply({error:'Invalid or oversized request.'},400);}
 const {provider,apiKey,action,model,consent}=body??{};
 const key=typeof apiKey==='string'?apiKey.trim().replace(/^(["'])(.*)\1$/,'$2').trim():null;
 if(!validProvider(provider))return reply({error:'Select a supported AI provider.'},400);
 if(!validKey(key))return reply({error:'Enter a valid API key.'},400);
 if(!['models','test'].includes(action))return reply({error:'Invalid provider action.'},400);
 if(action==='test'&&(consent!==true||!validModel(model)))return reply({error:'Select a valid model and confirm consent.'},400);
 try{
  await authorizeProviderRequest(auth);
  return reply(await callProvider(provider,key,action,model));
 }catch(e){
  if(e instanceof AuthorizationError)return reply({error:e.message,code:e.code},e.status);
  if(e instanceof ProviderError){
   const code=e.status===401||e.status===403?'PROVIDER_KEY_REJECTED':e.status===402||e.status===429?'PROVIDER_BILLING_OR_QUOTA':e.status===404?'PROVIDER_MODEL_UNAVAILABLE':e.status===400?'PROVIDER_INVALID_REQUEST':'PROVIDER_UNAVAILABLE';
   const status=[400,401,402,403,404,422,429].includes(e.status)?e.status:502;
   return reply({error:publicError(e),code},status);
  }
  return reply({error:'Provider validation failed. Try again.',code:'VALIDATION_UNAVAILABLE'},502);
 }
}
