import fs from 'node:fs';
import {createHash} from 'node:crypto';
import path from 'node:path';

const bundle = path.resolve(process.argv[2]);
const src = new URL('../assistants/', import.meta.url);
const tools = ['event-timers', 'performance-monitor', 'dps-meter'];

for (const id of tools) {
 const dest = path.join(bundle, id);
 fs.cpSync(new URL(id+'/', src), dest, {recursive:true, errorOnExist:true, force:false});
 for (const name of ['runtime.js','widget.js','widget.css','tools.css']) {
  fs.copyFileSync(new URL('shared/'+name, src), path.join(dest, name));
 }
 for (const name of ['assistant.css','assistant-layout.js']) {
  fs.copyFileSync(new URL('../dashboard/'+name, src), path.join(dest, name));
 }
}
// Keep the user's original event PNGs in one source folder; stage them for the timer assistant.
fs.cpSync(new URL('dps-meter/assets/events/',src),path.join(bundle,'event-timers','assets','events'),{recursive:true});
fs.rmSync(path.join(bundle,'dps-meter','assets','events'),{recursive:true,force:true});
console.log('Staged Companion Event Timers, Performance and DPS Meter tools.');

// Fingerprint every shipped assistant AFTER all transformations. The marker is
// separate from the public manifest version and from the user's plugin-data.
function fingerprint(dir){
 const hash=createHash('sha256');
 function walk(rel=''){for(const name of fs.readdirSync(path.join(dir,rel)).sort()){
  if(name==='companion-build.sha256')continue;
  const child=path.join(rel,name),file=path.join(dir,child),stat=fs.lstatSync(file);
  if(stat.isDirectory())walk(child);else if(stat.isFile()){const bytes=fs.readFileSync(file);hash.update(JSON.stringify([child.split(path.sep).join('/'),bytes.length]));hash.update(bytes);}
  else throw Error('Unexpected assistant resource '+file);
 }}walk();return hash.digest('hex');
}
for(const id of ['boss-telegraph','heal-alert','objective-tracker','black-cloud-cards','hidden-cube-radar','event-timers','performance-monitor','dps-meter']){
 const dir=path.join(bundle,id);fs.writeFileSync(path.join(dir,'companion-build.sha256'),fingerprint(dir)+'\n');
}
