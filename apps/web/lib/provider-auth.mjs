// Stateless server-only Auth/PostgREST calls. No Supabase Realtime/WebSocket client is constructed.
export class AuthorizationError extends Error {
 constructor(status,code,message){super(message);this.status=status;this.code=code;}
}
function error(status,code,message){return new AuthorizationError(status,code,message);}
async function request(path,{url,publishable,authorization,method='GET',fetcher=fetch}){
 let base;try{base=new URL(url);if(!['https:','http:'].includes(base.protocol)||base.username||base.password||base.search||base.hash||base.pathname!=='/'||base.protocol==='http:'&&!['localhost','127.0.0.1','[::1]'].includes(base.hostname))throw Error();}catch{throw error(503,'AUTH_CONFIGURATION','Authentication service is not configured correctly.');}
 let response;try{response=await fetcher(new URL(path,base).href,{method,headers:{apikey:publishable,Authorization:authorization,Accept:'application/json',...(method==='POST'?{'Content-Type':'application/json'}:{})},...(method==='POST'?{body:'{}'}:{}),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(7000)});}catch{throw error(503,'AUTH_UNAVAILABLE','Authentication service is unavailable. Try again.');}
 if(response.status===401||response.status===403)throw error(401,'SESSION_INVALID','Your session is invalid or expired. Sign in again.');
 if(!response.ok)throw error(503,'AUTH_UNAVAILABLE','Authentication service is unavailable. Try again.');
 try{return await response.json();}catch{throw error(503,'AUTH_RESPONSE_INVALID','Authentication service returned an invalid response.');}
}
export async function authorizeProviderRequest(authorization,{url=process.env.NEXT_PUBLIC_SUPABASE_URL,publishable=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,fetcher=fetch}={}){
 if(!url||!publishable)throw error(503,'AUTH_CONFIGURATION','Configure the Supabase URL and public key.');
 const options={url,publishable,authorization,fetcher};
 const user=await request('/auth/v1/user',options);
 if(!user?.id||!user.email_confirmed_at)throw error(401,'EMAIL_UNVERIFIED','A verified email account is required.');
 const quota=await request('/rest/v1/rpc/consume_byok_quota',{...options,method:'POST'});
 if(quota===false)throw error(429,'EQUITYLENS_QUOTA','Daily EquityLens request limit reached or session invalid.');
 if(quota!==true)throw error(503,'AUTH_RESPONSE_INVALID','Request authorization returned an invalid response.');
 return user;
}
