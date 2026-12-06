import type { AIProviderId } from '@equitylens/shared';
import type { ConnectivityResult } from './contracts.js';
export function validModel(value: unknown): value is string;
export function validProvider(value: unknown): value is AIProviderId;
export function validKey(value: unknown): value is string;
export class ProviderError extends Error { status: number; constructor(status: number); }
export function buildRequest(provider: AIProviderId,key: string,action:'models'|'test',model?:string):{url:string;init:RequestInit};
export function callProvider(provider: AIProviderId,key:string,action:'models'|'test',model?:string,fetcher?:typeof fetch):Promise<ConnectivityResult>;
export function publicError(error:unknown):string;
