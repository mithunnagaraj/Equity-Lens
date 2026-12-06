import type { SecurityIdentity, SourcedFact } from '@equitylens/shared';
export interface FinancialStatement { periodEnd: string; currency: string; revenue: SourcedFact<number>; netIncome: SourcedFact<number>; operatingCashFlow: SourcedFact<number>; capitalExpenditure: SourcedFact<number>; }
export interface HistoricalPrice { date: string; close: SourcedFact<number>; volume: SourcedFact<number>; }
export interface FinancialDataProvider { resolveSecurity(symbol:string,exchange?:string):Promise<SecurityIdentity>; getFinancialStatements(security:SecurityIdentity):Promise<FinancialStatement[]>; getHistoricalPrices(security:SecurityIdentity,start:string,end:string):Promise<HistoricalPrice[]>; }
