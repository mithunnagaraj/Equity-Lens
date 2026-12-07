// Real local Supabase + Mailpit acceptance harness. No live provider calls.
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
import {parseRecoveryFragment,verifyRecovery} from '../apps/web/lib/recovery.mjs';

const readLocal=(name)=>{const u=new URL(process.env[name]||'http://invalid.invalid');if(u.protocol!=='http:'||!['localhost','127.0.0.1','[::1]'].includes(u.hostname)||u.username||u.password||u.pathname!=='/'||u.search||u.hash)throw Error(name+' must be an explicit loopback HTTP origin.');return u;};
const base=readLocal('EQUITYLENS_TEST_SUPABASE_URL'),mail=readLocal('EQUITYLENS_TEST_MAILPIT_URL'),site='http://localhost:3000';
const publishable=process.env.EQUITYLENS_TEST_PUBLISHABLE_KEY,service=process.env.EQUITYLENS_TEST_SERVICE_ROLE_KEY;
if(!publishable||!service||process.env.EQUITYLENS_ISOLATED_TEST!=='yes')throw Error('Configure dedicated local test variables and opt in explicitly.');
const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,flowType:'implicit'}};
const newClient=()=>createClient(base.origin,publishable,options);
const admin=createClient(base.origin,service,options);
const clients=[],ids=[];
const seen=new Set();
let phase='start';
function check(condition,message){if(!condition)throw Error(message);}
async function mailLink(email){
 for(let i=0;i<30;i++){
  const response=await fetch(mail.origin+'/api/v1/messages',{redirect:'error'});
  check(response.ok,'Mailpit list failed.');
  const {messages=[]}=await response.json();
  const match=messages.find(m=>!seen.has(m.ID)&&m.To?.some(t=>t.Address?.toLowerCase()===email));
  if(match){
   seen.add(match.ID);
   const r=await fetch(mail.origin+'/api/v1/message/'+encodeURIComponent(match.ID),{redirect:'error'});
   check(r.ok,'Mailpit message retrieval failed.');
   const message=await r.json();
   const raw=String(message.HTML||'')+' '+String(message.Text||'');
   const candidates=raw.match(/http:\/\/[^\s"'<>]+/g)||[];
   for(const candidate of candidates){
    try{const u=new URL(candidate.replaceAll('&amp;','&').replaceAll('&#38;','&'));
    if(['localhost','127.0.0.1','[::1]'].includes(u.hostname)&&u.port===base.port&&u.pathname==='/auth/v1/verify'&&!u.username&&!u.password)return u;
    }catch{}
   }
   throw Error('No local confirmation or recovery link found.');
  }
  await new Promise(resolve=>setTimeout(resolve,1000));
 }
 throw Error('No email arrived in the local Mailpit instance.');
}
async function followLocal(link){
 const r=await fetch(link,{redirect:'manual'});
 check([301,302,303,307,308].includes(r.status),'Verification request did not redirect.');
 const loc=new URL(r.headers.get('location')||'http://invalid.invalid');
 check(loc.origin===site&&!loc.searchParams.has('error')&&!new URLSearchParams(loc.hash.slice(1)).has('error'),'Verification redirect is invalid.');
 return loc;
}
async function signup(){
 const email='qa-'+randomUUID()+'@example.com',password='Qa-'+randomBytes(18).toString('hex');
 const c=newClient();clients.push(c);
 const r=await c.auth.signUp({email,password,options:{emailRedirectTo:site}});
 if(r.data?.user?.id)ids.push(r.data.user.id);
 check(!r.error&&r.data?.user?.id&&!r.data.session,'Signup failed or email confirmation disabled.');
 const before=await c.auth.signInWithPassword({email,password});check(!!before.error,'Unconfirmed login was accepted.');
 await followLocal(await mailLink(email));
 const login=await c.auth.signInWithPassword({email,password});
 check(!login.error&&login.data.session,'Confirmed login failed.');
 return {c,email,password,id:r.data.user.id,access:login.data.session.access_token};
}
try{
 phase='signup and confirmation';const a=await signup(),b=await signup();
 phase='recovery and new password';
 const reset=await a.c.auth.resetPasswordForEmail(a.email,{redirectTo:site});check(!reset.error,'Recovery email request failed.');
 const loc=await followLocal(await mailLink(a.email));
 const recovery=newClient();clients.push(recovery);
 const u=await verifyRecovery(recovery.auth,parseRecoveryFragment(loc.hash));check(u.id===a.id,'Recovery returned wrong account.');
 const newPassword='Qa-'+randomBytes(18).toString('hex');
 const changed=await recovery.auth.updateUser({password:newPassword});check(!changed.error,'Password update failed.');
 const out=await recovery.auth.signOut({scope:'global'});check(!out.error,'Global signout failed.');
 const old=await a.c.auth.signInWithPassword({email:a.email,password:a.password});check(!!old.error,'Old password accepted.');
 const newLogin=await a.c.auth.signInWithPassword({email:a.email,password:newPassword});check(!newLogin.error&&newLogin.data.session,'New password rejected.');
 a.access=newLogin.data.session.access_token;
 phase='RLS and session checks';
 const profile=await a.c.from('profiles').select('id');
 check(!profile.error&&profile.data.length===1&&profile.data[0].id===a.id,'Profile read isolation failed.');
 const denied=await a.c.from('profiles').update({display_name:'cross-user attempt'}).eq('id',b.id).select('id');
 check(!!denied.error||denied.data.length===0,'Cross-user profile write succeeded.');
 const own=await a.c.from('profiles').update({display_name:'Local QA'}).eq('id',a.id).select('id');
 check(!own.error&&own.data.length===1,'Own profile write failed.');
 const secret=await a.c.from('provider_credentials').select('provider');check(!!secret.error,'Client credential access was granted.');
 const session=await a.c.rpc('check_byok_session');check(!session.error&&session.data===true,'Verified session rejected.');
 phase='portfolio and watchlist RLS';
 const sample={slot:1,kind:'watch',list_name:'QA list',symbol:'TEST',exchange:'NASDAQ',currency:'USD',asset_type:'equity'};
 check(!(await a.c.from('workspace_items').insert(sample).select('slot').single()).error,'Own workspace insert failed.');
 check(!(await b.c.from('workspace_items').insert({...sample,symbol:'OTHER'}).select('slot').single()).error,'Second account workspace insert failed.');
 const ownItems=await a.c.from('workspace_items').select('symbol,user_id');check(!ownItems.error&&ownItems.data.length===1&&ownItems.data[0].symbol==='TEST'&&ownItems.data[0].user_id===a.id,'Workspace isolation failed.');
 const deniedItem=await a.c.from('workspace_items').insert({...sample,slot:2,user_id:b.id});check(!!deniedItem.error,'Spoofed owner accepted.');
 const deniedDelete=await a.c.from('workspace_items').delete().eq('user_id',b.id).select('slot');check(!!deniedDelete.error||deniedDelete.data.length===0,'Cross-tenant deletion succeeded.');
 const edited=await a.c.from('workspace_items').update({thesis:'QA note'}).eq('slot',1).select('thesis').single();check(!edited.error&&edited.data.thesis==='QA note','Workspace update failed.');
 phase='encrypted credential lifecycle';
 Object.assign(process.env,{NEXT_PUBLIC_SUPABASE_URL:base.origin,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:publishable,SUPABASE_SERVICE_ROLE_KEY:service,EQUITYLENS_CREDENTIAL_KEYS:JSON.stringify({'1':randomBytes(32).toString('base64'),'2':randomBytes(32).toString('base64')}),EQUITYLENS_ACTIVE_KEY_VERSION:'1'});
 const {POST}=await import('../apps/web/app/api/credentials/route.js');
 const call=async(user,body)=>POST(new Request(site+'/api/credentials',{method:'POST',headers:{origin:site,'content-type':'application/json',authorization:'Bearer '+user.access},body:JSON.stringify(body)}));
 const fakeA='local-test-key-aaaa',fakeB='local-test-key-bbbb';
 check((await call(a,{action:'save',provider:'gemini',apiKey:fakeA,consent:true,user_id:b.id})).status===200,'Save A failed.');
 check((await call(b,{action:'save',provider:'gemini',apiKey:fakeB,consent:true})).status===200,'Save B failed.');
 const list=await call(a,{action:'list',user_id:b.id});const data=await list.json();
 check(list.ok&&data.credentials.length===1&&data.credentials[0].last_four==='aaaa','Vault list isolation failed.');
 const atRest=await admin.from('provider_credentials').select('encrypted_key,nonce,auth_tag,key_version').eq('user_id',a.id).single();
 check(!atRest.error&&atRest.data.encrypted_key!==fakeA,'Encrypted record missing or contains plaintext.');
 process.env.EQUITYLENS_ACTIVE_KEY_VERSION='2';
 const rotation=await call(a,{action:'rotate',provider:'gemini'});check(rotation.ok&&(await rotation.json()).rotated===true,'Rotation failed.');
 phase='atomic quota concurrency';
 const results=await Promise.all(Array.from({length:24},()=>a.c.rpc('consume_byok_quota')));
 check(results.every(r=>!r.error),'Quota RPC returned an error.');
 check(results.filter(r=>r.data===true).length===18,'Quota did not enforce exactly 20 total requests (2 already consumed).');
 const independent=await b.c.rpc('consume_byok_quota');check(!independent.error&&independent.data===true,'Quota is not independent per user.');
 check((await call(a,{action:'delete',provider:'gemini'})).status===200,'Deletion should work even after quota exhausted.');
 const remaining=await admin.from('provider_credentials').select('user_id').in('user_id',[a.id,b.id]);
 check(!remaining.error&&remaining.data.length===1&&remaining.data[0].user_id===b.id,'Delete crossed tenant boundary.');
 phase='revoked session';
 const token=a.access;const signedOut=await a.c.auth.signOut({scope:'global'});check(!signedOut.error,'Signout failed.');
 const revoked=createClient(base.origin,publishable,{...options,global:{headers:{Authorization:'Bearer '+token}}});
 const deniedSession=await revoked.rpc('check_byok_session');
 check(!!deniedSession.error||deniedSession.data===false,'Revoked session still authorized.');
 const revokedItems=await revoked.from('workspace_items').select('slot');check(!!revokedItems.error||revokedItems.data.length===0,'Revoked session could read workspace.');
 console.log('PASS: isolated workspace CRUD and RLS; signup, confirmation, recovery, RLS, credential save/list/rotation/delete, concurrent quota and revoked sessions.');
}catch{
 console.error('FAIL: isolated QA phase — '+phase+'. Inspect local Auth/PostgREST/Mailpit logs without printing credentials.');process.exitCode=1;
}finally{
 for(const c of clients)try{await c.auth.signOut({scope:'local'});}catch{}
 for(const id of ids)try{const r=await admin.auth.admin.deleteUser(id);if(r.error)process.exitCode=1;}catch{process.exitCode=1;}
 if(process.exitCode)console.error('Check that the temporary QA users were removed from the isolated stack.');
}
