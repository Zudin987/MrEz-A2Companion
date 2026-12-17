// Dry run by default. Only delete branches whose exact tips are ancestors of main.
import {execFileSync,spawnSync} from 'node:child_process';
const run=(cmd,args)=>execFileSync(cmd,args,{encoding:'utf8',maxBuffer:16*1024*1024}).trim();
const git=(...args)=>run('git',args);
const repo='Zudin987/MrEz-A2Companion';
const remote=git('remote','get-url','origin');
if(!['https://github.com/'+repo+'.git','https://github.com/'+repo,'git@github.com:'+repo+'.git'].includes(remote))throw Error('Unexpected origin: '+remote);
if(git('rev-parse','--is-shallow-repository')!=='false')throw Error('Full history required');
if(process.argv.slice(2).some(x=>x!=='--apply'))throw Error('Only --apply is supported');
git('fetch','--prune','origin');
const main=git('rev-parse','refs/remotes/origin/main');
const prs=JSON.parse(run('gh',['pr','list','--repo',repo,'--state','open','--limit','1000','--json','headRefName,baseRefName']));
if(prs.length>=1000)throw Error('Open PR list may be incomplete');
const protectedRefs=new Set(prs.flatMap(p=>[p.headRefName,p.baseRefName]));
const refs=git('for-each-ref','--format=%(refname)%09%(objectname)','refs/remotes/origin/').split('\n');
let count=0;
for(const line of refs){
 const [ref,sha]=line.split('\t');if(!ref||!sha)continue;
 const name=ref.replace(/^refs\/remotes\/origin\//,'');
 if(!/^(feature|fix|perf)\//.test(name)||name.startsWith('fix/stabilization-')||protectedRefs.has(name))continue;
 const result=spawnSync('git',['merge-base','--is-ancestor',sha,main]);
 if(result.status===1){console.log('KEEP divergent '+name);continue;}
 if(result.status!==0)throw Error('Ancestry check failed for '+name);
 console.log('MERGED '+name+' '+sha);count++;
 if(process.argv.includes('--apply'))git('push','--force-with-lease=refs/heads/'+name+':'+sha,'origin',':refs/heads/'+name);
}
console.log(count+' safely merged candidates'+(process.argv.includes('--apply')?' processed':' (dry run; use --apply to delete)'));
