import {authorizeProviderRequest,AuthorizationError} from '../../../../lib/provider-auth.mjs';
import {quoteConfig,approvedSymbol,fetchLicensedQuote,QuoteError} from '@equitylens/financial-data/quote';
export const runtime='nodejs';
export const maxDuration=30;
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
async function read(req){
 if(!req.body)throw Error();
 const reader=req.body.getReader(),parts=[];let total=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>1024){await reader.cancel();throw Error();}parts.push(Buffer.from(value));}}finally{reader.releaseLock();}
 return JSON.parse(Buffer.concat(parts).toString('utf8'));
}
export async function POST(req){
 const auth=req.headers.get('authorization')??'';
 if(!/^Bearer [A-Za-z0-9._-]{20,4096}$/.test(auth))return reply({error:'Sign in first.'},401);
 if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('sec-fetch-site')==='cross-site')return reply({error:'Cross-origin request denied.'},403);
 if(req.headers.get('content-type')?.split(';',1)[0].trim().toLowerCase()!=='application/json')return reply({error:'JSON required.'},415);
 let body;try{body=await read(req);}catch{return reply({error:'Invalid or oversized request.'},400);}
 const {ticker,exchange,consent}=body??{};
 if(consent!==true)return reply({error:'Authorize one market-data request.'},400);
 const config=quoteConfig();
 if(!config)return reply({error:'Automatic quotes are not enabled. Market-data licensing and administrator configuration are pending. Enter a dated price instead.',code:'QUOTE_DISABLED'},503);
 try{
  approvedSymbol(config,ticker,exchange);
  await authorizeProviderRequest(auth);
  return reply({quote:await fetchLicensedQuote(config,ticker,exchange)});
 }catch(e){if(e instanceof QuoteError||e instanceof AuthorizationError)return reply({error:e.message},e.status);return reply({error:'Licensed quote unavailable.'},502);}
}
