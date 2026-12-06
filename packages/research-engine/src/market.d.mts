import type {SingleReport} from './single.mjs';
export function movingAverage(closes:number[],n:number):number|null;
export function wilderRsi(closes:number[],n?:number):number|null;
export function normalizeMarket(input:unknown,report:SingleReport):Record<string,unknown>;
export function buildMarketSupplement(report:SingleReport,input:unknown):Record<string,unknown>;
