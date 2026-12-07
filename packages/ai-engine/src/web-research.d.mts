export function webResearchOpenAI(key:string,model:string,prompt:string,fetcher?:typeof fetch):Promise<{raw:string;urls:string[];searchCalls:number}>;
