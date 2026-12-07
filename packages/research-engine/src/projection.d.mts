import type {SingleReport} from './single.mjs';
export const horizons:ReadonlyArray<Readonly<{months:number;label:string}>>;
export function buildProjection(report:SingleReport & {marketSupplement?:unknown},selection?:unknown):Record<string,unknown>;
export function projectionTemplate(report:SingleReport & {marketSupplement?:unknown}):Record<string,unknown>;

export function buildCandidateProjection(report:SingleReport,data:unknown):Record<string,unknown>;
