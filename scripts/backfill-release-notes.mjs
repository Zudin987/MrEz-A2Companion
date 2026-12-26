// Update existing comparison-only release descriptions; never publish, retag,
// alter assets, or overwrite a release's authored notes or installer warnings.
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

export function backfillBody(tag,body,notes){
 if(!/^v\d+\.\d+\.\d+$/.test(tag)||typeof body!=='string'||!notes?.trim())return null;
 const normalized=body.replace(/\r\n/g,'\n');
 const heading='## Changes in '+tag+'\n\n';
 if(!normalized.startsWith(heading))return null;
 const rest=normalized.slice(heading.length);
 // Exact release-workflow fallback. Keep the comparison and all safety text.
 if(!/^Review the \[complete change history\]\(https:\/\/github\.com\/[^\s]+\/compare\/[^\s]+\)\./.test(rest))return null;
 return notes.trim()+'\n\n'+rest;
}

function run(){
 const repo=process.env.GITHUB_REPOSITORY;
 assert.match(repo||'',/^[\w.-]+\/[\w.-]+$/);
 const history=JSON.parse(fs.readFileSync(new URL('../docs/release-notes-history.json',import.meta.url),'utf8'));
 const releases=JSON.parse(execFileSync('gh',['api','--paginate','--slurp','repos/'+repo+'/releases?per_page=100'],{encoding:'utf8',maxBuffer:32*1024*1024})).flat();
 for(const release of releases){
  if(release.draft||release.prerelease||!/^v\d+\.\d+\.\d+$/.test(release.tag_name))continue;
  const version=release.tag_name.slice(1),file=new URL('../docs/releases/'+version+'.md',import.meta.url);
  const note=fs.existsSync(file)?fs.readFileSync(file,'utf8'):history[version];
  const body=backfillBody(release.tag_name,release.body,note);
  if(body===null)continue;
  console.log((process.argv.includes('--apply')?'Updating ':'Would update ')+release.tag_name);
  if(process.argv.includes('--apply')){
   // PATCH only the body; leave all other release fields and assets untouched.
   execFileSync('gh',['api','--method','PATCH','repos/'+repo+'/releases/'+release.id,'--input','-'],{input:JSON.stringify({body}),encoding:'utf8',stdio:['pipe','ignore','inherit']});
  }
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)run();
