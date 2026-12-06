export type AIProviderId = 'gemini' | 'anthropic' | 'xai' | 'openai';
export type ResearchMode = 'single' | 'compare' | 'watchlist' | 'portfolio' | 'monitor' | 'reassess';
export interface SecurityIdentity { symbol: string; exchange: string; currency: string; name: string; }
export interface SourceReference { url: string; publisher: string; retrievedAt: string; periodEnd?: string; }
export interface SourcedFact<T> { value: T | null; unit: string; asOf: string; source: SourceReference; missingReason?: string; }
