// SPA auth persistence: tab storage by default, opt-in device storage. Never store provider keys.
export const LOGIN_KEY='equitylens-auth-v1';
export const REMEMBER_KEY='equitylens-remember-v1';
export function rememberDevice(local){try{return local.getItem(REMEMBER_KEY)==='yes';}catch{return false;}}
export function setRememberDevice(local,value){try{if(value)local.setItem(REMEMBER_KEY,'yes');else local.removeItem(REMEMBER_KEY);}catch{}}
export function clearLogin(local,tab){
 for(const store of [local,tab])for(const key of [LOGIN_KEY,LOGIN_KEY+'-code-verifier',LOGIN_KEY+'-user',REMEMBER_KEY])try{store.removeItem(key);}catch{}
}
export function authStorage(local,tab,chooseRemember){
 const memory=new Map(),selected=()=>chooseRemember()?local:tab,other=()=>chooseRemember()?tab:local;
 return {getItem(k){try{return selected().getItem(k);}catch{return memory.get(k)??null;}},
 setItem(k,v){memory.set(k,v);try{selected().setItem(k,v);}catch{}try{other().removeItem(k);}catch{}},
 removeItem(k){memory.delete(k);for(const s of [local,tab])try{s.removeItem(k);}catch{}}};
}
