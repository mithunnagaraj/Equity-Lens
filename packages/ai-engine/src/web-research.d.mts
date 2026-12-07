export function webResearchOpenAI(key:string,model:string,prompt:string,fetcher?:typeof fetch,options?:{probe?:boolean}):Promise<{raw:string;urls:string[];searchCalls:number}>;
