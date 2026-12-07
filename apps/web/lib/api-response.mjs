// Client-safe response parsing: do not expose raw HTML, exception details, or credentials.
export async function readApiResponse(response){
 const status=response.status;
 const type=response.headers.get('content-type')??'';
 if(!/^application\/(?:json|[a-z0-9.+-]+\+json)(?:\s*;|$)/i.test(type)){
  throw Error('EquityLens returned an unexpected response (HTTP '+status+'). Try again; if it persists, report the HTTP status.');
 }
 let data;
 try{data=await response.json();}catch{throw Error('EquityLens returned invalid JSON (HTTP '+status+'). Try again.');}
 if(!data||typeof data!=='object'||Array.isArray(data))throw Error('EquityLens returned an invalid response (HTTP '+status+').');
 if(!response.ok){
  // Server application endpoints deliberately return safe public messages.
  const message=typeof data.error==='string'&&data.error.length<=240&&!/[<>\r\n]/.test(data.error)?data.error:'Request failed (HTTP '+status+').';
  throw Error(message);
 }
 return data;
}
