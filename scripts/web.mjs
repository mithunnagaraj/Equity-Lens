import {existsSync} from 'node:fs';import {spawnSync} from 'node:child_process';
const command=process.argv[2];
if(!['dev','test','build','start'].includes(command))throw new Error('Unsupported web command');
// Preserve existing root .env.local setups after moving Next.js into apps/web.
// Unit tests use mocks and do not load developer credentials.
if(command!=='test'&&existsSync('.env.local'))process.loadEnvFile('.env.local');
const r=spawnSync(process.platform==='win32'?'npm.cmd':'npm',['run',command,'--workspace=@equitylens/web','--',...process.argv.slice(3)],{stdio:'inherit',env:process.env,shell:process.platform==='win32'});
process.exitCode=r.status??1;
