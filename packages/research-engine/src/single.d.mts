import type { AnnualEvidence } from '@equitylens/financial-data/sec';
export interface Scenario {name:'bear'|'base'|'bull';growth:number;discount:number;terminalGrowth:number;}
export interface Assumptions {horizon:3|5|10;scenarios:Scenario[];shares?:number|null;}
export interface DcfResult {presentValue:number;presentValueExplicit:number|null;presentValueTerminal:number|null;terminalValueShare:number|null;}
export interface Metric {id:string;label:string;value:number|null;unit:string;evidence:string[];periodEnd?:string;}
export interface SingleReport {version:string;generatedAt:string;packet:AnnualEvidence;metrics:Metric[];assumptions:Assumptions;valuation:{method:string;reasons:string[];scenarios:Array<Scenario&{presentValue:number|null;presentValueExplicit:number|null;presentValueTerminal:number|null;terminalValueShare:number|null;illustrativePerShare:number|null}>};limitations:string[];analysis:{status:string;provider?:string;model?:string;sections?:Record<string,Array<{text:string;evidence:string[]}>>;warning?:string};}
export const defaultAssumptions:Assumptions;
export function validateAssumptions(value:unknown):Assumptions;
export function cashFlowDcf(base:number,horizon:number,scenario:Scenario):DcfResult|null;
export function buildReport(packet:AnnualEvidence,input:Assumptions):SingleReport;
export function interpretationPrompt(report:SingleReport):string;
export const interpretationSystem:string;
export function validateInterpretation(raw:string,report:SingleReport):Record<string,Array<{text:string;evidence:string[]}>>;
