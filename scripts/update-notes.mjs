// User-facing copy is deliberately separate from technical GitHub release notes.
import fs from 'node:fs';
import assert from 'node:assert/strict';
export const catalog=JSON.parse(fs.readFileSync(new URL('../docs/update-notes.json',import.meta.url),'utf8'));
export function validateNotes(notes){
 assert(Array.isArray(notes)&&notes.length<=5,'Use at most five short highlights');
 for(const {where,change} of notes){
  assert(typeof where==='string'&&where.trim()&&where.length<=64&&!/[\r\n]/.test(where));
  assert(typeof change==='string'&&change.trim()&&change.length<=140&&!/[\r\n]/.test(change));
 }
 return notes;
}
for(const [version,notes] of Object.entries(catalog)){
 assert.match(version,/^\d+\.\d+\.\d+$/);
 validateNotes(notes);
}
// Every documented release needs in-app highlights; catch missing notes before
// signed feed generation. Existing previously published installers are immutable.
const history=JSON.parse(fs.readFileSync(new URL('../docs/release-notes-history.json',import.meta.url),'utf8'));
const dedicated=fs.readdirSync(new URL('../docs/releases/',import.meta.url)).filter(f=>/^\d+\.\d+\.\d+\.md$/.test(f)).map(f=>f.slice(0,-3));
for(const version of new Set([...Object.keys(history),...dedicated])){
 assert(catalog[version]?.length,'Missing curated highlights for '+version);
}
if(process.argv[2]==='attach'){
 const file=process.argv[3],manifest=JSON.parse(fs.readFileSync(file,'utf8'));
 const notes=catalog[manifest.tag_name.slice(1)];
 if(!notes)console.warn('No curated in-app highlights for '+manifest.tag_name+'; app will show an honest fallback.');
 manifest.notes=validateNotes(notes||[]);
 fs.writeFileSync(file,JSON.stringify(manifest));
}
