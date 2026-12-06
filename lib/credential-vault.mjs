import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { validProvider, validKey } from './providers.mjs';

function invalid(){return new Error('Credential vault operation failed.');}
function decode(s, size){
 if(typeof s!=='string'||!/^[A-Za-z0-9+/]+={0,2}$/.test(s))throw invalid();
 const b=Buffer.from(s,'base64');
 if(b.toString('base64')!==s||size!==undefined&&b.length!==size)throw invalid();
 return b;
}
function version(v){if(!Number.isSafeInteger(v)||v<1||v>2147483647)throw invalid();return v;}
function aad(user,provider,v){
 if(typeof user!=='string'||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(user)||!validProvider(provider))throw invalid();
 return Buffer.from(JSON.stringify(['equitylens-byok',user.toLowerCase(),provider,version(v)]),'utf8');
}
export function loadKeyring(env=process.env){
 let raw;try{raw=JSON.parse(env.EQUITYLENS_CREDENTIAL_KEYS??'');}catch{throw invalid();}
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw invalid();
 const keys=new Map();
 for(const [v,k] of Object.entries(raw)){
  if(!/^[1-9][0-9]{0,9}$/.test(v))throw invalid();
  keys.set(version(Number(v)),decode(k,32));
 }
 const active=version(Number(env.EQUITYLENS_ACTIVE_KEY_VERSION));
 if(!keys.has(active))throw invalid();
 return {active,keys};
}
export function seal(key,user,provider,ring){
 if(!validKey(key))throw invalid();
 const v=version(ring.active), master=ring.keys.get(v);
 if(!Buffer.isBuffer(master)||master.length!==32)throw invalid();
 const nonce=randomBytes(12),cipher=createCipheriv('aes-256-gcm',master,nonce,{authTagLength:16});
 cipher.setAAD(aad(user,provider,v));
 const encrypted=Buffer.concat([cipher.update(key,'utf8'),cipher.final()]);
 return {encrypted_key:encrypted.toString('base64'),nonce:nonce.toString('base64'),auth_tag:cipher.getAuthTag().toString('base64'),key_version:v,last_four:key.slice(-4)};
}
export function openCredential(row,user,provider,ring){
 try{
  if(!row||row.user_id!==user||row.provider!==provider)throw invalid();
  const v=version(row.key_version), master=ring.keys.get(v);
  if(!Buffer.isBuffer(master)||master.length!==32)throw invalid();
  const nonce=decode(row.nonce,12), tag=decode(row.auth_tag,16), encrypted=decode(row.encrypted_key);
  if(encrypted.length<12||encrypted.length>512)throw invalid();
  const decipher=createDecipheriv('aes-256-gcm',master,nonce,{authTagLength:16});
  decipher.setAAD(aad(user,provider,v));decipher.setAuthTag(tag);
  const key=Buffer.concat([decipher.update(encrypted),decipher.final()]).toString('utf8');
  if(!validKey(key)||key.slice(-4)!==row.last_four)throw invalid();
  return key;
 }catch{throw invalid();}
}
