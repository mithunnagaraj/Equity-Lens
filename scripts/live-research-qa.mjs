// Opt-in developer acceptance tool. No hosted auth changes or automatic provider charges.
import {existsSync} from 'node:fs';
import {getAnnualEvidence} from '@equitylens/financial-data/sec';
import {buildReport,defaultAssumptions,interpretationSystem,interpretationPrompt,validateInterpretation} from '@equitylens/research-engine/single';
import {generateInterpretation} from '@equitylens/ai-engine/research';
import {validProvider,validKey,validModel} from '@equitylens/ai-engine';
if(existsSync('.env.local'))process.loadEnvFile('.env.local');
const ticker=(process.argv[2]||'AAPL').toUpperCase();
const provider=process.env.EQUITYLENS_QA_PROVIDER;
if(process.env.EQUITYLENS_LIVE_QA!=='yes'){console.error('Set EQUITYLENS_LIVE_QA=yes to authorize live SEC retrieval.');process.exit(1);}
if(provider&&(!validProvider(provider)||!validKey(process.env.EQUITYLENS_QA_KEY)||!validModel(process.env.EQUITYLENS_QA_MODEL)||process.env.EQUITYLENS_QA_ALLOW_CHARGE!=='yes')){console.error('Set a valid provider/model, local restricted key and explicit billing consent. No provider call made.');process.exit(1);}
let phase='SEC';
try{
 const packet=await getAnnualEvidence(ticker,undefined,{contact:process.env.EQUITYLENS_SEC_CONTACT});
 const report=buildReport(packet,defaultAssumptions);
 if(report.metrics.every(m=>m.value===null))throw Error('No usable metric.');
 console.log('SEC retrieval passed:',packet.security.symbol,packet.security.exchange,packet.statements[0].periodEnd);
 console.log('Verify these reported annual metrics against the original cited filing:');
 for(const m of report.metrics)console.log(m.id,m.label,m.value??'unavailable',m.unit,m.evidence.join(','));
 for(const s of packet.sources)console.log(s.id,s.url);
 if(provider){phase='AI';const text=await generateInterpretation(provider,process.env.EQUITYLENS_QA_KEY,process.env.EQUITYLENS_QA_MODEL,interpretationSystem,interpretationPrompt(report));validateInterpretation(text,report);console.log('Live model response passed format and evidence-reference validation:',provider,process.env.EQUITYLENS_QA_MODEL);}
 else console.log('No AI provider called.');
}catch{console.error('Live '+phase+' acceptance failed. Inspect local configuration and provider limits; no raw error or credential printed.');process.exitCode=1;}
