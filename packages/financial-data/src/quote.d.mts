export class QuoteError extends Error{status:number;constructor(message:string,status?:number);}
export interface QuoteConfig{key:string;map:Record<string,unknown>;}
export function quoteConfig(env?:Record<string,string|undefined>):QuoteConfig|null;
export function approvedSymbol(config:QuoteConfig|null,ticker:string,exchange:string):string;
export function fetchLicensedQuote(config:QuoteConfig,ticker:string,exchange:string,options?:{fetcher?:typeof fetch;now?:Date}):Promise<{symbol:string;exchange:string;currency:'USD';price:number;asOf:string;type:'end_of_day';source:{label:string};sameShareBasis:false}>;
