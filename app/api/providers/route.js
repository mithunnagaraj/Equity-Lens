import {callProvider,validProvider,normalizeKey,publicError} from '../../../lib/providers.mjs';
import {createClient} from '@supabase/supabase-js';
const SUPABASE_URL=process.env.NEXT_PUBLIC_SUPABASE_URL,KEY=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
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
 if(!req.headers.get('content-type')?.toLowerCase().startsWith('application/json'))return reply({error:'JSON required.'},415);
 let body;try{body=await readBounded(req);}catch{return reply({error:'Invalid or oversized request.'},400);}
 const {provider,apiKey,action,model,consent}=body??{};
 if(!validProvider(provider))return reply({error:'Select a supported AI provider.'},400);
 const key=normalizeKey(apiKey);
 if(!key)return reply({error:'Paste the API key value from your provider. API keys must contain 12–512 printable ASCII characters with no spaces.'},400);
 if(!['models','test'].includes(action))return reply({error:'Invalid provider action.'},400);
 if(action==='test'&&(consent!==true||typeof model!=='string'||!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/.test(model)))return reply({error:'Select a valid model and confirm consent before testing generation.'},400);
 if(!SUPABASE_URL||!KEY)return reply({error:'Configure Supabase in .env.local.'},503);
 try{
 const c=createClient(SUPABASE_URL,KEY,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 const {data,error}=await c.auth.getUser(auth.slice(7));
 if(error||!data.user||!data.user.email_confirmed_at)return reply({error:'A verified email account is required.'},401);
 const quota=await c.rpc('consume_byok_quota');
 if(quota.error)return reply({error:'Request authorization unavailable.'},503);
 if(quota.data!==true)return reply({error:'Daily request limit reached or session invalid.'},429);
 return reply(await callProvider(provider,key,action,model));
 }catch(e){return reply({error:publicError(e)},502);}
}
