import type {AIProviderId} from '@equitylens/shared';
import type {SingleReport} from './single.mjs';
export type Signal='favorable'|'unfavorable'|'mixed'|'uncertain';
export interface Selection {provider:AIProviderId;model:string;useSaved:boolean;apiKey?:string;}
export interface ResolvedSelection {provider:AIProviderId;model:string;key?:string;skip?:boolean;}
export interface Assessment {id:string;signal:Signal;}
export interface Interpretation {sections:Record<string,Array<{text:string;evidence:string[]}>>;assessments:Assessment[];}
export interface ModelResult {provider:AIProviderId;model:string;status:'completed'|'unavailable'|'quota_skipped';sections?:Interpretation['sections'];assessments?:Assessment[];warning?:string;}
export interface ComparisonRow {id:string;label:string;evidence:string[];votes:Array<{provider:AIProviderId;model:string;signal:Signal}>;classification:'aligned'|'opposing'|'different'|'shared_uncertainty'|'insufficient';coverage:{completed:number;requested:number};}
export interface ComparisonSummary {requested:number;completed:number;failed:number;skipped:number;rows:ComparisonRow[];aligned:number;opposing:number;different:number;uncertain:number;insufficient:number;warning:string;}
export interface Comparison {version:string;evidenceHash:string;maxOutputTokensPerModel:number;results:ModelResult[];summary:ComparisonSummary;}
export function validateSelections(value:unknown):Selection[];
export const comparisonSystem:string;
export function comparisonPacket(report:SingleReport):{prompt:string;evidenceHash:string};
export function validateComparisonInterpretation(raw:string,report:SingleReport):Interpretation;
export function summarizeComparison(report:SingleReport,results:ModelResult[]):ComparisonSummary;
export function runComparison(report:SingleReport,selections:ResolvedSelection[],options?:{generate?:(provider:AIProviderId,key:string,model:string,system:string,user:string)=>Promise<string>;packet?:{prompt:string;evidenceHash:string}}):Promise<Comparison>;
