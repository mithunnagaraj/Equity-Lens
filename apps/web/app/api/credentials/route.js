import {createClient} from '@supabase/supabase-js';
import {validProvider,validKey,validModel,callProvider,publicError} from '../../../lib/providers.mjs';
import {policyAllows} from '../../../lib/model-policy.mjs';
import {webResearchOpenAI} from '@equitylens/ai-engine/web-research';
import {loadKeyring,seal,openCredential} from '../../../lib/credential-vault.mjs';
export const runtime='nodejs';
export const maxDuration=60;
const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const meta='provider,last_four,status,key_version,updated_at';
const secretFields='user_id,provider,encrypted_key,nonce,auth_tag,key_version,last_four,status,updated_at';
async function readBody(req){
 if(!req.body)throw Error();
 const reader=req.body.getReader();let total=0;const chunks=[];
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>4096){await reader.cancel();throw Error();}chunks.push(Buffer.from(value));}}finally{reader.releaseLock();}
 return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
function cleanMetadata(row,active){
 return {provider:row.provider,last_four:row.last_four,status:row.status,key_version:row.key_version,updated_at:row.updated_at,rotation_required:row.key_version!==active};
}
export async function POST(req){
 const auth=req.headers.get('authorization')??'';
 if(!/^Bearer [A-Za-z0-9._-]{20,4096}$/.test(auth))return reply({error:'Sign in first.'},401);
 if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('sec-fetch-site')==='cross-site')return reply({error:'Cross-origin request denied.'},403);
 if(req.headers.get('content-type')?.split(';',1)[0].trim().toLowerCase()!=='application/json')return reply({error:'JSON required.'},415);
 let body;try{body=await readBody(req);}catch{return reply({error:'Invalid or oversized request.'},400);}
 const {action,provider,apiKey,model,consent,mode,capability,revision}=body??{};
 if(!['list','save','connect','delete','rotate','models','test','verify_model'].includes(action)||action!=='list'&&!validProvider(provider))return reply({error:'Invalid credential action.'},400);
 if(['save','connect'].includes(action)&&(!validKey(apiKey)||consent!==true))return reply({error:'A valid key and explicit storage consent are required.'},400);
 if(action==='test'&&(!validModel(model)||consent!==true))return reply({error:'Select a model and confirm potential charges.'},400);
 if(action==='verify_model'&&(consent!==true||!policyAllows(provider,model,mode,capability)||typeof revision!=='string'||revision.length>64))return reply({error:'Select a model allowed by your cost preference and authorize a single test.'},400);
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,publishable=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,service=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!publishable)return reply({error:'Authentication unavailable.'},503);
 try{
  const c=createClient(url,publishable,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const {data,error}=await c.auth.getUser(auth.slice(7));
  if(error||!data.user?.id||!data.user.email_confirmed_at)return reply({error:'Verified account required.'},401);
  const session=await c.rpc('check_byok_session');
  if(session.error)return reply({error:'Session check unavailable.'},503);
  if(session.data!==true)return reply({error:'Session no longer valid. Sign in again.'},401);
  if(!service||service===publishable)return reply({error:'Encrypted credential vault is not configured.'},503);
  let ring;
  // Deletion remains available even when the encryption keyring is unavailable.
  if(action!=='delete'){try{ring=loadKeyring();}catch{return reply({error:'Encrypted credential vault is not configured.'},503);}}
  const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const uid=data.user.id;
  const scoped=()=>admin.from('provider_credentials');
  if(action==='list'){
   const r=await scoped().select(meta).eq('user_id',uid).order('provider');
   if(r.error)throw Error();
   return reply({credentials:(r.data??[]).map(row=>cleanMetadata(row,ring.active))});
  }
  if(action==='delete'){
   const r=await scoped().delete().eq('user_id',uid).eq('provider',provider);
   if(r.error)throw Error();
   return reply({deleted:true});
  }
  const quota=await c.rpc('consume_byok_quota');
  if(quota.error)return reply({error:'Request authorization unavailable.'},503);
  if(quota.data!==true)return reply({error:'Daily request limit reached or session invalid.'},429);
  if(action==='save'||action==='connect'){
   let models;
   if(action==='connect'){try{const found=await callProvider(provider,apiKey,'models');models=found.models;if(!Array.isArray(models)||!models.length)return reply({error:'No supported models were returned. Existing saved key unchanged.'},422);}catch(e){return reply({error:publicError(e)+' Existing saved key unchanged.'},502);}}
   const payload={user_id:uid,provider,...seal(apiKey,uid,provider,ring),status:action==='connect'?'validated':'unverified'};
   const r=await scoped().upsert(payload,{onConflict:'user_id,provider'}).select(meta).single();
   if(r.error||!r.data)throw Error();
   return reply({credential:cleanMetadata(r.data,ring.active),...(models?{models}:{})});
  }
  const current=await scoped().select(secretFields).eq('user_id',uid).eq('provider',provider).maybeSingle();
  if(current.error)throw Error();
  if(!current.data||current.data.status==='revoked')return reply({error:'No usable saved credential.'},404);
  const row=current.data;
  const key=openCredential(row,uid,provider,ring);
  if(action==='verify_model'){
   if(row.updated_at!==revision)return reply({error:'Saved key changed. Refresh connections before testing.'},409);
   try{
    if(capability==='web')await webResearchOpenAI(key,model,'Use web search to find the official SEC EDGAR website. Return its HTTPS address only.',fetch,{probe:true});
    else await callProvider(provider,key,'test',model);
    return reply({checked:{model,capability,at:new Date().toISOString()},credential:cleanMetadata(row,ring.active)});
   }catch(e){return reply({error:publicError(e)+' Model not enabled. A test may consume provider quota or credits.'},502);}
  }
  if(action==='rotate'){
   if(row.key_version===ring.active)return reply({rotated:false,key_version:ring.active});
   const next=seal(key,uid,provider,ring);
   // Optimistic concurrency: a concurrent replacement or deletion must not be overwritten.
   const r=await scoped().update(next).eq('user_id',uid).eq('provider',provider).eq('nonce',row.nonce).eq('key_version',row.key_version).select(meta).maybeSingle();
   if(r.error)throw Error();
   if(!r.data)return reply({error:'Credential changed; reload and retry.'},409);
   return reply({rotated:true,credential:cleanMetadata(r.data,ring.active)});
  }
  let output;
  try{output=await callProvider(provider,key,action,model);}catch(e){return reply({error:publicError(e)},502);}
  if(action==='models'||action==='test'){const updated=await scoped().update({status:'validated'}).eq('user_id',uid).eq('provider',provider).eq('nonce',row.nonce).select(meta).maybeSingle();if(updated.error||!updated.data)return reply({error:'Credential changed or could not be updated; reload and retry.'},409);return reply({...output,credential:cleanMetadata(updated.data,ring.active)});}
  return reply(output);
 }catch{return reply({error:'Credential operation failed.'},502);}
}
