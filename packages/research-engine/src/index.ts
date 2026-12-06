import type { SecurityIdentity, SourceReference, ResearchMode, AIProviderId } from '@equitylens/shared';
import type { FinancialStatement, HistoricalPrice } from '@equitylens/financial-data';
export interface ResearchPacket { security:SecurityIdentity; statements:FinancialStatement[]; prices:HistoricalPrice[]; retrievedAt:string; sources:SourceReference[]; limitations:string[]; }
export interface ValuationScenario { name:'bear'|'base'|'bull'; horizonMonths:number; assumptions:Record<string,number>; valueRange:[number,number]|null; currency:string; limitations:string[]; }
export interface ResearchRequest { mode:ResearchMode; securities:SecurityIdentity[]; horizonMonths:number; providers:{provider:AIProviderId;model:string}[]; }
export interface ResearchReport { request:ResearchRequest; evidence:ResearchPacket[]; scenarios:ValuationScenario[]; thesis:string; risks:string[]; sources:SourceReference[]; limitations:string[]; }
