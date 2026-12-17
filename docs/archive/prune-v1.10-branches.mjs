// One-time, owner-authorized v1.10.0 branch reconciliation cleanup.
// Run only after publication; exact leases protect newly changed branches.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
const repo="Zudin987/MrEz-A2Companion";
const expected=[
  [
    "companion-updater",
    "8132cfdc5590840d0a35a45f5c6435e5f1bbebf9"
  ],
  [
    "companion-v020",
    "7e7a401f422cf89eb122f56310f3a666273b1f9f"
  ],
  [
    "companion-v021",
    "e23498d71d34078d66781c70a34dbede9d33600c"
  ],
  [
    "companion-v030",
    "8e83deb4d422c25ce67ddb8226b9f7f855bfeadc"
  ],
  [
    "companion-v040",
    "3cd1597cba2e3932756af9d15de58fc8185062dd"
  ],
  [
    "companion-v041",
    "80a1c2e0709d6324b439cc91c95571cc57e6203f"
  ],
  [
    "companion-v042",
    "c69c78d0f03bfda83f6e2f8ab309c22f1d664641"
  ],
  [
    "companion-v042-repair",
    "1e74f87778ce7abb1a7e8c2e5ec0b85936ad06a0"
  ],
  [
    "companion-v043",
    "e2eb29fce7f41da29c9854f966d2556dfb45823f"
  ],
  [
    "companion-v044",
    "e12afc818d868e88e3be2baa26114c3c4b3130ca"
  ],
  [
    "feature/beginner-ux-overhaul",
    "badffe32e7e0603b8627d63ca95d012f716135d0"
  ],
  [
    "feature/black-cloud-visual-detection",
    "b3b4b1455d15b33588e8312703b79f26f07fcf80"
  ],
  [
    "feature/combat-effectiveness",
    "06d91aaa77b3a4f10ad6e8dc46649c0afe95bba8"
  ],
  [
    "feature/compact-combat-analysis",
    "d55c7c90bd9353c734c98449095f303fc77e4b07"
  ],
  [
    "feature/companion-dps-meter",
    "955881885376c03625b73eb97bb73b64f0d32796"
  ],
  [
    "feature/experimental-event-input",
    "46eb91e466f8274f2525bb183a96a1c84a893ebe"
  ],
  [
    "feature/extended-combat-engine",
    "e7da196783029408dc859b942ea0483d74fd387d"
  ],
  [
    "feature/premium-polish-followup",
    "1d7a9648e4fa76c9f44c1b97ccacb3d21486a9f3"
  ],
  [
    "feature/q01-q13-combat-roadmap",
    "485a2ac292493af0f8dd0c29969bdab9101f86a1"
  ],
  [
    "feature/rounded-combat-preset",
    "3025fe13fbf1de6b41c4682ca34912e2cb83120c"
  ],
  [
    "feature/settings-visibility-timer-review",
    "ee9dea03b978b2ab58f5fe738119e17f3a826e0d"
  ],
  [
    "feature/shop-tracker-performance",
    "376fb5be3a8ffb83333d7619bf3d658b73ccaa48"
  ],
  [
    "feature/visual-studio-timeline",
    "01024b338ec250ed8aed37dd12ae53602c5a88b6"
  ],
  [
    "fix/dps-meter-appearance-ui",
    "41741939cc86af2b45421fd67573560a6c549e42"
  ],
  [
    "pre-1.0-audit",
    "db85a27db809ac5f0b5cce94b48f24917df80858"
  ],
  [
    "codex/pre-release-ui-review",
    "5ddde6020bcbabda03952e63452fe55e775da3ed",
    1,
    "0d6eeba9e788a2463b3ef3414c7792a4e53efcb4"
  ],
  [
    "codex/v1-release",
    "c280206a4656ac391dd8860361db07d3fda56b5c",
    2,
    "37510ccd211a9800b70c2ee70a15a41cb18a56a2"
  ],
  [
    "codex/publish-v1-artifacts",
    "333468d7e4b1c41b05a7aed26d2bea44e991ae8a",
    3,
    "e4b04a546958fb43f70d87ba3d1cf943a48cba69"
  ],
  [
    "codex/timers-performance",
    "819564ad6dabcef3c497ab975d76b0963f1316c7",
    4,
    "17434696d334f17cc9da54421d0504614473514b"
  ],
  [
    "feature/lean-feature-refinement",
    "737dd3941ccf85245d0a26bb1ee4e4ed438ace7c"
  ],
  [
    "feature/post-audit-ux-assurance",
    "fe88f7232c419dde0bf2d3c0dfd6584462621c2c"
  ],
  [
    "feature/pve-stat-check",
    "dd0713f5db27d8f71709a359be007d156329fbbc"
  ]
];
const shaPattern=/^[0-9a-f]{40}$/;
const branchPattern=/^[A-Za-z0-9][A-Za-z0-9/_.-]*$/;
function safe(row,refs,open){
 const [name,tip]=row;
 return name!=='main'&&branchPattern.test(name)&&shaPattern.test(tip)&&refs.get('refs/heads/'+name)===tip&&!open.has(name);
}
function parseRefs(text){return new Map(text.trim().split(/\r?\n/).filter(Boolean).map(line=>{const [sha,ref]=line.split('\t');return [ref,sha];}));}
function checkList(){assert.equal(new Set(expected.map(row=>row[0])).size,expected.length);for(const row of expected){assert(branchPattern.test(row[0])&&row[0]!=='main'&&shaPattern.test(row[1]));if(row.length>2){assert(Number.isSafeInteger(row[2])&&shaPattern.test(row[3]));}}}
checkList();
if(process.argv.includes('--self-test')){
 const [name,tip]=expected[0],ref='refs/heads/'+name;
 assert(safe(expected[0],new Map([[ref,tip]]),new Set()));
 assert(!safe(expected[0],new Map([[ref,'0'.repeat(40)]]),new Set()));
 assert(!safe(expected[0],new Map([[ref,tip]]),new Set([name])));
 assert(!safe(['main',tip],new Map([['refs/heads/main',tip]]),new Set()));
 assert.equal(parseRefs(tip+'\t'+ref+'\n').get(ref),tip);
 console.log('PASS branch cleanup allowlist, exact SHA and open PR guards');
 process.exit(0);
}
const target=process.env.RELEASE_TARGET;
if(process.env.GITHUB_REPOSITORY!==repo||process.env.GITHUB_REF!=='refs/heads/main'||process.env.GITHUB_EVENT_NAME!=='push'||process.env.RELEASE_PUSH_MESSAGE!=='Publish release v1.10.0'||!shaPattern.test(target||''))throw Error('Cleanup requires the explicit v1.10.0 publication run.');
function run(exe,args){return execFileSync(exe,args,{encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:60000,maxBuffer:8*1024*1024});}
function api(path,paginate=false){return JSON.parse(run('gh',['api',path,...(paginate?['--paginate','--slurp']:[])]));}
const release=api('repos/'+repo+'/releases/tags/v1.10.0');
if(release.draft!==false||release.tag_name!=='v1.10.0')throw Error('Published release not confirmed.');
const refs=parseRefs(run('git',['ls-remote','origin','refs/heads/*','refs/tags/v1.10.0','refs/tags/v1.10.0^{}']));
if(refs.get('refs/heads/main')!==target||(refs.get('refs/tags/v1.10.0^{}')||refs.get('refs/tags/v1.10.0'))!==target)throw Error('Main or release tag changed; no branches were deleted.');
function openBranches(){
 const pages=api('repos/'+repo+'/pulls?state=open&per_page=100',true);
 if(!Array.isArray(pages)||pages.some(p=>!Array.isArray(p)))throw Error('Open PR list unavailable.');
 const refs=new Set();
 for(const p of pages.flat()){if(p.head?.repo?.full_name===repo)refs.add(p.head.ref);if(p.base?.repo?.full_name===repo)refs.add(p.base.ref);}
 return refs;
}
function ancestor(tip){const c=api('repos/'+repo+'/compare/'+target+'...'+tip+'?per_page=1');return c.ahead_by===0&&(c.status==='behind'||c.status==='identical');}
const deleted=[],skipped=[];
for(const row of expected){
 const [name,tip,pr,merge]=row;
 try{
  if(!safe(row,refs,openBranches())){skipped.push(name+' (absent, changed, or open PR)');continue;}
  if(pr){const p=api('repos/'+repo+'/pulls/'+pr);if(p.merged!==true||p.head?.sha!==tip||p.merge_commit_sha!==merge||!ancestor(merge)){skipped.push(name+' (historical merge not confirmed)');continue;}}
  else if(!ancestor(tip)){skipped.push(name+' (not an ancestor of the release)');continue;}
  const ref='refs/heads/'+name;
  // Do not remove a branch if its head has moved since the review.
  run('git',['push','--porcelain','--force-with-lease='+ref+':'+tip,'origin',':'+ref]);
  deleted.push(name);console.log('Deleted '+name);
 }catch{skipped.push(name+' (verification or deletion failed)');}
}
const summary=['## One-time branch cleanup','Deleted '+deleted.length+' of '+expected.length+' reviewed branches.','',...deleted.map(x=>'- Deleted: '+x),...skipped.map(x=>'- Retained: '+x)].join('\n')+'\n';
console.log(summary);
if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,summary);
if(skipped.length)process.exitCode=1;
