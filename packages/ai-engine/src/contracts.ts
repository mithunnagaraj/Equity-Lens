import type { AIProviderId } from '@equitylens/shared';
export interface ModelInfo { id: string; displayName?: string; }
export interface AIRequest { model: string; systemPrompt: string; userPrompt: string; maxOutputTokens?: number; }
export interface AIResponse { provider: AIProviderId; model: string; text: string; inputTokens?: number; outputTokens?: number; requestId?: string; }
export interface AIProvider { id: AIProviderId; listModels(apiKey: string): Promise<ModelInfo[]>; generate(apiKey: string, request: AIRequest): Promise<AIResponse>; }
export type ConnectivityResult = { models: string[] } | { generated: true };
