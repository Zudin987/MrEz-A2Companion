import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
const src=path.resolve('.upstream'),out=path.resolve('source-export');
if(fs.existsSync(out))throw new Error('source-export already exists');
const files=execFileSync('git',['-C',src,'ls-files','-z'],{maxBuffer:32*1024*1024}).toString('utf8').split('\0').filter(Boolean);
files.push('src-tauri/src/plugins/companion_policy.rs','src-tauri/src/companion_updates.rs','public/companion.html','public/companion.css','public/companion.js','public/companion-idle.html','src-tauri/companion-notices/LICENSE','src-tauri/companion-notices/THIRD-PARTY-NOTICES.md');
for(const f of new Set(files)){
 const from=path.resolve(src,f),to=path.resolve(out,f);
 if(!from.startsWith(src+path.sep)||!to.startsWith(out+path.sep))throw new Error('Unexpected source path');
 fs.mkdirSync(path.dirname(to),{recursive:true});fs.copyFileSync(from,to);
}
console.log('Archived source list with UTF-8 filenames: '+files.length);
