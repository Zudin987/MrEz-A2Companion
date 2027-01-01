// Single player-facing catalog for the repository, installed app and signed feed.
import fs from 'node:fs';
import assert from 'node:assert/strict';
const url=p=>new URL('../'+p,import.meta.url);
const read=p=>JSON.parse(fs.readFileSync(url(p),'utf8'));
export const catalog=read('docs/update-notes.json');
export const dates=read('docs/release-dates.json');
const history=read('docs/release-notes-history.json');
const undated=new Set(['1.10.6','1.10.5','1.9.5','1.9.0','1.4.2','1.3.2','1.2.7']);
export function validateDate(date){
 assert(typeof date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(date),'Use a UTC date (YYYY-MM-DD)');
 assert.equal(new Date(date+'T00:00:00Z').toISOString().slice(0,10),date,'Invalid release date');
 return date;
}
export function validateNotes(notes){
 assert(Array.isArray(notes)&&notes.length>=1&&notes.length<=5,'Use one to five short highlights');
 for(const {where,change} of notes){
  assert(typeof where==='string'&&where===where.trim()&&where&&where.length<=64&&!/[\r\n]/.test(where));
  assert(typeof change==='string'&&change===change.trim()&&change&&change.length<=140&&!/[\r\n]/.test(change));
 }
 return notes;
}
export function formatDate(date){
 return date?new Date(validateDate(date)+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}):'Date not recorded';
}
export function renderNotes(version){
 assert.match(version,/^\d+\.\d+\.\d+$/);
 assert(Object.hasOwn(dates,version),'Missing release date for '+version);
 return '## v'+version+' · '+formatDate(dates[version])+'\n\n'+validateNotes(catalog[version]).map(n=>'- **'+n.where+':** '+n.change).join('\n');
}
for(const [version,notes] of Object.entries(catalog)){
 assert.match(version,/^\d+\.\d+\.\d+$/);
 validateNotes(notes);
 assert(Object.hasOwn(dates,version),'Missing release date for '+version);
 if(dates[version]===null)assert(undated.has(version),'Only known undated historical releases may use null: '+version);
 else validateDate(dates[version]);
}
for(const v of Object.keys(dates))assert(Object.hasOwn(catalog,v),'Date without notes: '+v);
const command=process.argv[2];
if(command==='sync'){
 const version=process.argv[3],notes=renderNotes(version);
 fs.writeFileSync(url('docs/releases/'+version+'.md'),notes+'\n');
 if(Object.hasOwn(history,version)){
  history[version]=notes;
  fs.writeFileSync(url('docs/release-notes-history.json'),JSON.stringify(history,null,2)+'\n');
 }
}
const dedicated=fs.readdirSync(url('docs/releases/')).filter(f=>/^\d+\.\d+\.\d+\.md$/.test(f)).map(f=>f.slice(0,-3));
for(const version of Object.keys(catalog))assert(Object.hasOwn(history,version)||dedicated.includes(version),'Missing repository notes: '+version);
// Git may check Markdown out with CRLF on Windows. Keep strict content validation.
export function assertMatchingNotes(body,version,message){
 assert.equal(body.replace(/\r\n/g,'\n').trim(),renderNotes(version),message);
}
for(const [v,body] of Object.entries(history))assertMatchingNotes(body,v,'History notes differ: '+v);
for(const v of dedicated)assertMatchingNotes(fs.readFileSync(url('docs/releases/'+v+'.md'),'utf8'),v,'Run update-notes.mjs sync '+v);
if(command==='render'){
 const v=process.argv[3],date=validateDate(dates[v]);
 if(process.argv.includes('--today'))assert.equal(date,new Date().toISOString().slice(0,10),'Set the actual UTC publication date and sync the notes before release.');
 fs.writeFileSync(process.argv[4],renderNotes(v)+'\n');
}
if(command==='attach'){
 const file=process.argv[3],manifest=JSON.parse(fs.readFileSync(file,'utf8')),version=manifest.tag_name.slice(1);
 manifest.notes=validateNotes(catalog[version]);
 manifest.release_date=validateDate(dates[version]);
 fs.writeFileSync(file,JSON.stringify(manifest));
}
