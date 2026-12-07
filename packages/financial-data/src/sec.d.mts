import type { SecurityIdentity, SourceReference } from '@equitylens/shared';
export interface FilingSource extends SourceReference { id:string; filed:string; accession:string; form:'10-K'|'10-Q'; periodEnd:string; }
export interface AnnualFact {value:number|null;unit:string;asOf:string;periodStart?:string|null;tag?:string;source:FilingSource;missingReason?:string;}
export interface AnnualStatement {periodEnd:string;periodStart:string|null;currency:'USD';amended:boolean;source:FilingSource;fields:Record<string,AnnualFact>;}
export interface AnnualEvidence {security:SecurityIdentity&{cik:string;sic:string|null;industry:string};retrievedAt:string;statements:AnnualStatement[];prices:[];quarterly?:{status:'available'|'unavailable';source?:FilingSource;current?:unknown;prior?:unknown;superseded?:boolean;stale?:boolean;reason?:string;warning?:string|null;limitations?:string[]};recentFilings?:Array<{form:string;filed:string;periodEnd:string|null;url:string}>;sources:FilingSource[];limitations:string[];}
export class DataError extends Error {status:number;constructor(message:string,status?:number);}
export function validateTicker(value:unknown):value is string;
export function resolveTicker(directory:unknown,ticker:string,exchange?:string):SecurityIdentity&{cik:string};
export function annualFilings(submissions:unknown,asOf:string):Array<{accession:string;periodEnd:string;filed:string;form:string;amended:boolean}>;
export function normalizeAnnual(security:SecurityIdentity&{cik:string},submissions:unknown,companyFacts:unknown,now?:Date):AnnualEvidence;
export function getAnnualEvidence(ticker:string,exchange:string|undefined,options:{contact?:string;fetcher?:typeof fetch;now?:Date}):Promise<AnnualEvidence>;
