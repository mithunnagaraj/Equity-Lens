export const SITE=process.env.NEXT_PUBLIC_APP_URL||'https://equitylens-alpha.vercel.app';
export function parseRecoveryFragment(hash){
 const p=new URLSearchParams(hash.startsWith('#')?hash.slice(1):hash);
 if(p.has('error')||p.has('error_code'))return {kind:'error'};
 if(p.get('type')!=='recovery')return {kind:'none'};
 const token=p.get('token_hash'),access=p.get('access_token'),refresh=p.get('refresh_token');
 if(token&&/^[A-Za-z0-9_-]{16,512}$/.test(token)&&!access&&!refresh)return {kind:'hash',token};
 if(!token&&access&&refresh&&/^[A-Za-z0-9._-]{20,4096}$/.test(access)&&/^[A-Za-z0-9._-]{8,512}$/.test(refresh))return {kind:'session',access,refresh};
 return {kind:'error'};
}
export const passwordValid=(a,b)=>typeof a==='string'&&a.length>=12&&a.length<=128&&a===b;
export async function verifyRecovery(auth,fragment){
 let r;
 if(fragment.kind==='hash')r=await auth.verifyOtp({token_hash:fragment.token,type:'recovery'});
 else if(fragment.kind==='session')r=await auth.setSession({access_token:fragment.access,refresh_token:fragment.refresh});
 else throw Error('Invalid recovery link');
 if(r.error||!r.data?.session)throw Error('Invalid recovery session');
 const u=await auth.getUser();
 if(u.error||!u.data?.user?.email)throw Error('Invalid account');
 return u.data.user;
}
