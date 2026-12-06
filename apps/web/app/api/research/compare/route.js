import {createClient} from '@supabase/supabase-js';
import {getAnnualEvidence,DataError,validateTicker} from '@equitylens/financial-data/sec';
import {buildReport,validateAssumptions} from '@equitylens/research-engine/single';
import {validateSelections,comparisonPacket,runComparison} from '@equitylens/research-engine/compare';
import {loadKeyring,openCredential} from '../../../../lib/credential-vault.mjs';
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
 const {ticker,exchange,assumptions,models,consent}=body??{};
 if(!validateTicker(ticker)||exchange!==undefined&&(typeof exchange!=='string'||!/^[-A-Za-z0-9 ]{1,40}$/.test(exchange)))return reply({error:'Enter a valid ticker and optional exchange.'},400);
 if(consent!==true)return reply({error:'Authorize potentially billable calls for each selected provider.'},400);
 let input,selections;
 try{input=validateAssumptions(assumptions);selections=validateSelections(models);}catch(e){return reply({error:e.message},400);}
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,publishable=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
 if(!url||!publishable)return reply({error:'Authentication unavailable.'},503);
 try{
  const c=createClient(url,publishable,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const u=await c.auth.getUser(auth.slice(7));
  if(u.error||!u.data.user?.id||!u.data.user.email_confirmed_at)return reply({error:'Verified account required.'},401);
  const session=await c.rpc('check_byok_session');
  if(session.error)return reply({error:'Session check unavailable.'},503);
  if(session.data!==true)return reply({error:'Session invalid. Sign in again.'},401);
  // Resolve all credentials before reserving quotas or sending any billable requests.
  const resolved=[];
  try{
   let admin,ring;
   if(selections.some(s=>s.useSaved)){
    const service=process.env.SUPABASE_SERVICE_ROLE_KEY;
    if(!service||service===publishable)throw Error();
    admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
    ring=loadKeyring();
   }
   for(const s of selections){
    let key=s.apiKey;
    if(s.useSaved){
     const r=await admin.from('provider_credentials').select('user_id,provider,encrypted_key,nonce,auth_tag,key_version,last_four,status').eq('user_id',u.data.user.id).eq('provider',s.provider).maybeSingle();
     if(r.error||!r.data||r.data.status==='revoked')throw Error();
     key=openCredential(r.data,u.data.user.id,s.provider,ring);
    }
    resolved.push({provider:s.provider,model:s.model,key});
   }
  }catch{return reply({error:'A selected saved credential is unavailable. Check your vault or supply request-only keys.'},422);}
  // Existing atomic RPC reserves one unit per attempted model, including failed attempts.
  // Preserve selection order if remaining daily quota cannot cover every provider.
  let available=true,allocated=0;
  for(const s of resolved){
   if(!available){s.skip=true;continue;}
   const q=await c.rpc('consume_byok_quota');
   if(q.error)return reply({error:'Research authorization unavailable. No provider calls were started; allocated quota may have been consumed.'},503);
   if(q.data!==true){available=false;s.skip=true;}else allocated++;
  }
  if(!allocated)return reply({error:'Daily request allowance exhausted.'},429);
  const evidence=await getAnnualEvidence(ticker,exchange,{contact:process.env.EQUITYLENS_SEC_CONTACT});
  const report=buildReport(evidence,input);
  const packet=comparisonPacket(report);
  // Recheck session immediately before dispatch, after external data retrieval.
  const current=await c.rpc('check_byok_session');
  if(current.error)return reply({error:'Session check unavailable. No provider calls were started.'},503);
  if(current.data!==true)return reply({error:'Session invalid. No provider calls were started.'},401);
  report.comparison=await runComparison(report,resolved,{packet});
  report.analysis={status:'comparison',warning:'Independent model interpretations are shown in the comparison; deterministic metrics and valuation are unchanged.'};
  return reply({report});
 }catch(e){if(e instanceof DataError)return reply({error:e.message},e.status);return reply({error:'Comparison unavailable. No report was produced.'},502);}
}
