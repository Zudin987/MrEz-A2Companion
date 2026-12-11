import fs from 'node:fs';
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
console.log('Staged Companion Event Timers, Performance and DPS Meter tools.');
