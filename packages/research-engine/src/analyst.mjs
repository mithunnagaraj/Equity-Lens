// Deterministic analyst-oriented ratios, explicit source/date context, no subjective score.
const num=x=>typeof x==='number'&&Number.isFinite(x)&&Math.abs(x)<=1e18;
const get=(s,k)=>s?.fields?.[k]?.value??null;
const ratio=(a,b)=>num(a)&&num(b)&&b>0&&num(a/b)?a/b:null;
const delta=(a,b)=>num(a)&&num(b)&&num(a-b)?a-b:null;
const growth=(a,b)=>ratio(delta(a,b),b);
const days=(a,b)=>(Date.parse(a)-Date.parse(b))/86400000;
export function analystMetrics(packet){
 const a=packet.statements[0],p=packet.statements[1],q=packet.quarterly;
 const rows=[],current=[a.source.id];
 const comparable=p&&a.periodStart&&p.periodStart&&!a.amended&&!p.amended&&Math.abs(days(a.periodEnd,p.periodEnd)-365)<=35;
 const both=comparable?[a.source.id,p.source.id]:current;
 const fresh=!a.amended&&a.periodStart&&days(packet.retrievedAt.slice(0,10),a.periodEnd)<=450;
 const add=(id,label,value,unit,evidence,periodEnd)=>{if(num(value))rows.push({id,label,value,unit,evidence,periodEnd});};
 if(fresh){
  const revenue=get(a,'revenue'),cashflow=get(a,'operatingCashFlow'),income=get(a,'netIncome'),equity=get(a,'equity'),previous=get(p,'equity');
  add('A1','Annual gross margin',ratio(get(a,'grossProfit'),revenue),'ratio',current,a.periodEnd);
  // Current ratio can be misleading for banks and other financial companies.
  if(/^\d{4}$/.test(packet.security.sic??'')&&!(Number(packet.security.sic)>=6000&&Number(packet.security.sic)<=6999))add('A2','Annual current ratio',ratio(get(a,'currentAssets'),get(a,'currentLiabilities')),'multiple',current,a.periodEnd);
  add('A3','Annual operating cash flow / net income',ratio(cashflow,income),'multiple',current,a.periodEnd);
  if(comparable&&num(equity)&&equity>0&&num(previous)&&previous>0)add('A4','Annual return on average equity',ratio(income,(equity+previous)/2),'ratio',both,a.periodEnd);
  if(comparable)add('A5','Annual net income growth',growth(income,get(p,'netIncome')),'ratio',both,a.periodEnd);
  // Weighted-average diluted share movement is not period-end shares or a proof of dilution/buybacks.
  if(comparable)add('A6','Annual diluted weighted-average shares change (as filed; split basis not reconciled)',growth(get(a,'dilutedWeightedShares'),get(p,'dilutedWeightedShares')),'ratio',both,a.periodEnd);
 }
 if(q?.status==='available'&&!q.superseded&&!q.stale){
  const c=q.current,b=q.prior,ids=[q.source.id];
  add('Q1R','Latest three-month sales',get(c,'revenue'),'USD',ids,c.periodEnd);
  if(c.fields.revenue?.tag&&c.fields.revenue.tag===b?.fields?.revenue?.tag)add('Q1G','Latest three-month sales growth year over year',growth(get(c,'revenue'),get(b,'revenue')),'ratio',ids,c.periodEnd);
  add('Q1N','Latest three-month net profit margin',ratio(get(c,'netIncome'),get(c,'revenue')),'ratio',ids,c.periodEnd);
  add('Q1E','Latest three-month diluted EPS (reported, not annualized)',get(c,'dilutedEPS'),'USD/share',ids,c.periodEnd);
 }
 return rows;
}
