import type { SingleReport } from './single.mjs';
export const categories:readonly string[];
export function sourceURL(v:unknown):string;
export function identity(v:unknown):{symbol:string;exchange:string;currency:'USD'};
export function dateAt(date:string,months:number):string;
export function researchPrompt(security:unknown,asOf:string):string;
export function normalizeResearch(raw:unknown,security:unknown,now:string,options?:{allowedUrls?:Set<string>|null}):Record<string,unknown>;
export function applyResearch(report:SingleReport & {marketSupplement?:unknown},candidate:unknown,confirmations?:{rightsConfirmed?:boolean;quoteConfirmed?:boolean;shareBasisConfirmed?:boolean;forwardConfirmed?:boolean}):Record<string,unknown>;
export function cacheKey(security:unknown,asOf:string):string;

export function normalizeResearchPartial(raw:unknown,security:unknown,now:string,options?:{allowedUrls?:Set<string>|null}):{candidate:Record<string,unknown>;warnings:string[]};
export function provisionalProjection(report:SingleReport,candidate:unknown):Record<string,unknown>;
