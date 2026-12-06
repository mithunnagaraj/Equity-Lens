import type { AIProviderId } from '@equitylens/shared';
export function generateInterpretation(provider:AIProviderId,key:string,model:string,system:string,user:string,fetcher?:typeof fetch):Promise<string>;
