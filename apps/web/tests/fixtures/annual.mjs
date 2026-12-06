// Synthetic issuer fixture, not real market data or an investment recommendation.
export const now=new Date('2026-12-06T12:00:00Z');
export const cik='0000001234',ticker='TEST';
export const directory={fields:['cik','name','ticker','exchange'],data:[[1234,'Fixture Corp','TEST','Nasdaq']]};
export const security={symbol:ticker,cik,name:'Fixture Corp',exchange:'Nasdaq',currency:'USD'};
export const recent={form:['10-K','10-K','10-Q'],accessionNumber:['0000001234-26-000001','0000001234-25-000001','0000001234-26-000002'],reportDate:['2026-09-30','2025-09-30','2026-12-31'],filingDate:['2026-11-10','2025-11-10','2027-02-01']};
export const submissions={cik:1234,name:'Fixture Corp',sic:'3571',sicDescription:'Computers',filings:{recent}};
const records=(values,duration=true)=>values.map((val,i)=>({val,accn:recent.accessionNumber[i],form:'10-K',filed:recent.filingDate[i],end:recent.reportDate[i],...(duration?{start:i===0?'2025-10-01':'2024-10-01'}:{})}));
const fact=(values,unit='USD',duration=true)=>({units:{[unit]:records(values,duration)}});
export const companyFacts={cik:1234,facts:{'us-gaap':{
 RevenueFromContractWithCustomerExcludingAssessedTax:fact([1000,800]),
 OperatingIncomeLoss:fact([200,140]),NetIncomeLoss:fact([150,100]),
 NetCashProvidedByUsedInOperatingActivities:fact([250,200]),
 PaymentsToAcquirePropertyPlantAndEquipment:fact([50,40]),
 EarningsPerShareDiluted:fact([1.5,1],'USD/shares'),
 CashAndCashEquivalentsAtCarryingValue:fact([100,90],'USD',false),
 Assets:fact([800,700],'USD',false),Liabilities:fact([400,350],'USD',false),
 StockholdersEquity:fact([400,350],'USD',false)
}}};
