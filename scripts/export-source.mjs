import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
const src=path.resolve('.upstream'),out=path.resolve('source-export');
if(fs.existsSync(out))throw new Error('source-export already exists');
const files=execFileSync('git',['-C',src,'ls-files','-z'],{maxBuffer:32*1024*1024}).toString('utf8').split('\0').filter(Boolean);
files.push('src-tauri/src/plugins/companion_policy.rs','src-tauri/src/plugins/companion_workspace.rs','src-tauri/src/plugins/companion_dispatch.rs','src-tauri/src/companion_updates.rs','src-tauri/src/plugins/companion_performance.rs','src-tauri/src/plugins/companion_cooldowns.rs','src-tauri/src/plugins/companion_standby_photo.rs','src-tauri/src/plugins/companion_shop_vision.rs','src-tauri/src/combat/companion_meter.rs','public/plugin-widget.html','public/companion.html','public/companion.css','public/companion.js','public/companion-idle.html','public/companion-icon.png','src-tauri/companion-notices/LICENSE','src-tauri/companion-notices/THIRD-PARTY-NOTICES.md');
// Include all generated Companion modules (new files need not be manually enumerated).
for(const folder of ['src-tauri/src','src-tauri/src/plugins','src-tauri/src/combat']){
 for(const entry of fs.readdirSync(path.join(src,folder),{withFileTypes:true})){
  if(entry.isFile()&&/^companion_.*\.rs$/.test(entry.name))files.push(folder+'/'+entry.name);
 }
}
// Include the generated assistant source that actually ships, not just the
// inherited host. Audio clip payloads remain in the pinned original bundle.
const bundle=path.join(src,'src-tauri/companion-bundle');
function collect(dir){
 for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
  const file=path.join(dir,entry.name);
  if(entry.isSymbolicLink())throw Error('Unexpected symlink in assistant source');
  if(entry.isDirectory()){if(entry.name!=='clips')collect(file)}
  else if(entry.isFile())files.push(path.relative(src,file));
 }
}
if(fs.existsSync(bundle)){
 const expected=['black-cloud-cards','boss-telegraph','cleric-helper','combat-pulse','dps-meter','event-timers','heal-alert','hidden-cube-radar','objective-tracker','performance-monitor'];
 const entries=fs.readdirSync(bundle,{withFileTypes:true});
 const actual=entries.map(e=>e.name).sort();
 if(entries.some(e=>!e.isDirectory()||e.isSymbolicLink())||JSON.stringify(actual)!==JSON.stringify(expected))throw Error('Unexpected public assistant bundle entries: '+actual.join(', '));
 collect(bundle);
}
for(const f of new Set(files)){
 const from=path.resolve(src,f),to=path.resolve(out,f);
 if(!from.startsWith(src+path.sep)||!to.startsWith(out+path.sep))throw new Error('Unexpected source path');
 fs.mkdirSync(path.dirname(to),{recursive:true});fs.copyFileSync(from,to);
}
// Retain the exact Companion generation scripts for reproducible preparation.
const build=path.join(out,'companion-build');
fs.mkdirSync(build,{recursive:true});
for(const name of ['VERSION','Build-Windows.ps1','README.md','LICENSE','THIRD-PARTY-NOTICES.md']){
 fs.copyFileSync(path.resolve(name),path.join(build,name));
}
for(const dir of ['scripts','dashboard','native','docs','assistants']){
 fs.cpSync(path.resolve(dir),path.join(build,dir),{recursive:true});
}
console.log('Archived source list with UTF-8 filenames: '+new Set(files).size+' plus Companion preparation sources.');
