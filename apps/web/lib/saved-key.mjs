import {loadKeyring,openCredential} from './credential-vault.mjs';
import {validProvider} from './providers.mjs';
// Server-only. User identity MUST come from verified authorization, never request JSON.
export async function resolveSavedKey(uid,provider,{env=process.env,fetcher=fetch}={}){
 const service=env.SUPABASE_SERVICE_ROLE_KEY,url=env.NEXT_PUBLIC_SUPABASE_URL;
 if(!service||service===env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||!url||!validProvider(provider)||typeof uid!=='string'||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(uid))throw Error('Encrypted credential vault is unavailable.');
 const ring=loadKeyring(env),base=new URL(url);
 if(base.username||base.password||base.search||base.hash||base.pathname!=='/'||!(base.protocol==='https:'||base.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(base.hostname)))throw Error('Invalid vault configuration.');
 const endpoint=new URL('/rest/v1/provider_credentials',base);
 endpoint.searchParams.set('select','user_id,provider,encrypted_key,nonce,auth_tag,key_version,last_four,status');
 endpoint.searchParams.set('user_id','eq.'+uid);endpoint.searchParams.set('provider','eq.'+provider);endpoint.searchParams.set('limit','2');
 const headers={apikey:service,Accept:'application/json'};
 if(!service.startsWith('sb_secret_'))headers.Authorization='Bearer '+service;
 const r=await fetcher(endpoint.href,{method:'GET',headers,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(7000)});
 if(!r.ok)throw Error('Saved credential unavailable.');
 const rows=await r.json();if(!Array.isArray(rows)||rows.length!==1||rows[0].status==='revoked')throw Error('Saved credential unavailable.');
 return openCredential(rows[0],uid,provider,ring);
}
