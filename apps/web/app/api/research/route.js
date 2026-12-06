import {createClient} from '@supabase/supabase-js';
import {validProvider,validKey,validModel} from '../../../lib/providers.mjs';
import {getAnnualEvidence,DataError,validateTicker} from '@equitylens/financial-data/sec';
import {buildReport,validateAssumptions,interpretationPrompt,interpretationSystem,validateInterpretation} from '@equitylens/research-engine/single';
import {generateInterpretation} from '@equitylens/ai-engine/research';
import {loadKeyring,openCredential} from '../../../lib/credential-vault.mjs';
export const runtime='nodejs';
export const maxDuration=60;
const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
async function readBody(req){
 if(!req.body)throw Error();
 const reader=req.body.getReader(),chunks=[];let total=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>8192){await reader.cancel();throw Error();}chunks.push(Buffer.from(value));}}finally{reader.releaseLock();}
 return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
export async function POST(req){
 const auth=req.headers.get('authorization')??'';
 if(!/^Bearer [A-Za-z0-9._-]{20,4096}$/.test(auth))return reply({error:'Sign in first.'},401);
 if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('sec-fetch-site')==='cross-site')return reply({error:'Cross-origin request denied.'},403);
 if(req.headers.get('content-type')?.split(';',1)[0].trim().toLowerCase()!=='application/json')return reply({error:'JSON required.'},415);
 let body;try{body=await readBody(req);}catch{return reply({error:'Invalid or oversized request.'},400);}
 const {ticker,exchange,assumptions,provider,model,apiKey,useSaved,consent}=body??{};
 if(!validateTicker(ticker)||exchange!==undefined&&(typeof exchange!=='string'||!/^[-A-Za-z0-9 ]{1,40}$/.test(exchange)))return reply({error:'Enter a valid ticker and optional exchange.'},400);
 let input;try{input=validateAssumptions(assumptions);}catch(e){return reply({error:e.message},400);}
 const wantsAI=provider!==undefined&&provider!==null;
 if(wantsAI&&(!validProvider(provider)||!validModel(model)||consent!==true||useSaved!==true&&!validKey(apiKey)||useSaved===true&&apiKey!==undefined))return reply({error:'Choose one provider and model, authorize charges, and supply one key source.'},400);
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,publicKey=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
 if(!url||!publicKey)return reply({error:'Authentication unavailable.'},503);
 try{
  const c=createClient(url,publicKey,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const u=await c.auth.getUser(auth.slice(7));
  if(u.error||!u.data.user?.id||!u.data.user.email_confirmed_at)return reply({error:'Verified account required.'},401);
  const session=await c.rpc('check_byok_session');
  if(session.error)return reply({error:'Session check unavailable.'},503);
  if(session.data!==true)return reply({error:'Session invalid. Sign in again.'},401);
  const quota=await c.rpc('consume_byok_quota');
  if(quota.error)return reply({error:'Research authorization unavailable.'},503);
  if(quota.data!==true)return reply({error:'Daily request allowance exhausted.'},429);
  let key=apiKey;
  if(wantsAI&&useSaved===true){
   try{
    const service=process.env.SUPABASE_SERVICE_ROLE_KEY;if(!service||service===publicKey)throw Error();
    const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
    const r=await admin.from('provider_credentials').select('user_id,provider,encrypted_key,nonce,auth_tag,key_version,last_four,status').eq('user_id',u.data.user.id).eq('provider',provider).maybeSingle();
    if(r.error||!r.data||r.data.status==='revoked')throw Error();
    key=openCredential(r.data,u.data.user.id,provider,loadKeyring());
   }catch{return reply({error:'No usable saved credential. Enter a request-only key or configure your vault.'},422);}
  }
  const packet=await getAnnualEvidence(ticker,exchange,{contact:process.env.EQUITYLENS_SEC_CONTACT});
  const report=buildReport(packet,input);
  if(wantsAI){
   try{
    const raw=await generateInterpretation(provider,key,model,interpretationSystem,interpretationPrompt(report));
    report.analysis={status:'completed',provider,model,sections:validateInterpretation(raw,report),warning:'AI interpretation; references and format checked, semantic accuracy not guaranteed.'};
   }catch{report.analysis={status:'unavailable',provider,model,warning:'AI response unavailable or failed evidence-format validation. The provider may still have charged for the attempt. Deterministic report retained.'};}
  }
  return reply({report});
 }catch(e){if(e instanceof DataError)return reply({error:e.message},e.status);return reply({error:'Research unavailable. No report was produced.'},502);}
}
