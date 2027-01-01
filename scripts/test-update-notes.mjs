import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {catalog,dates,formatDate,renderNotes,validateDate,validateNotes,assertMatchingNotes} from './update-notes.mjs';

const source=fs.readFileSync(new URL('../dashboard/companion.js',import.meta.url),'utf8');
const functions=source.slice(source.indexOf('function updateVersionNumber('),source.indexOf('let updateReminderVersion='));
function element(tag){
 return {tag,children:[],dataset:{},textContent:'',parent:null,
  append(...nodes){for(const n of nodes){n.remove();n.parent=this;this.children.push(n)}},
  replaceChildren(){for(const n of this.children)n.parent=null;this.children=[]},
  remove(){if(this.parent){this.parent.children=this.parent.children.filter(n=>n!==this);this.parent=null}},
  addEventListener(name,handler){assert.equal(name,'click');this.click=handler}
 };
}
const root=element('div'),installed=element('span');installed.textContent='v1.15.30';
const context=vm.createContext({installedUpdateHistory:{...catalog,'99.0.0':[{where:'Future',change:'Do not show'}]},installedUpdateDates:dates,document:{createElement:element},$:id=>id==='update-history'?root:installed});
vm.runInContext(functions+'\nrenderUpdateHistory()',context);
const versions=()=>root.children.filter(n=>n.tag==='article').map(n=>n.children[0].textContent);
assert.deepEqual(versions(),['1.15.30','1.15.29','1.15.28','1.15.27','1.15.26'].map((v,i)=>'v'+v+' · '+formatDate(dates[v])+(i===0?' · Installed':'')));
assert.equal(root.children.at(-1).textContent,'Show older releases');
root.children.at(-1).click();
assert.equal(versions().length,10);
while(root.children.at(-1)?.tag==='button')root.children.at(-1).click();
assert.equal(versions().length,Object.keys(catalog).filter(v=>v.localeCompare('1.15.30',undefined,{numeric:true})<=0).length);
assert.equal(new Set(versions()).size,versions().length);
assert.equal(versions().at(-1),'v1.0.0 · '+formatDate(dates['1.0.0']));
assert(versions().some(v=>v.includes('Date not recorded')),'Unknown historical dates must be labeled');
assert.equal(vm.runInContext('releaseVersionLabel("9.0.0","2027-01-01")',context),'v9.0.0 · 1 Jan 2027');
assert.equal(vm.runInContext('releaseVersionLabel("9.0.0","2027-02-30")',context),'v9.0.0');
assert.throws(()=>validateDate('2027-02-30'));
assert.throws(()=>validateNotes([]));
assert(!versions().some(v=>v.includes('99.0.0')));
vm.runInContext('renderUpdateHistory()',context);
assert.equal(versions().length,5,'History rerender must not duplicate entries');
console.log('PASS release-note coverage, current version, historical pagination and future-version filtering.');

const {backfillBody}=await import('./backfill-release-notes.mjs');
const fallback='## Changes in v1.15.29\n\nReview the [complete change history](https://github.com/Zudin987/MrEz-A2Companion/compare/v1.15.28...v1.15.29).\n\nUnsigned installer. Preserve this warning.';
const corrected=backfillBody('v1.15.29',fallback,'# v1.15.29\n\n- Notification hotfix.');
assert(corrected.startsWith('# v1.15.29\n\n- Notification hotfix.'));
assert(corrected.endsWith(fallback.split('\n\n').slice(1).join('\n\n')));
assert.equal(backfillBody('v1.15.29',corrected,'Other note'),null,'Idempotent');
assert.equal(backfillBody('v1.15.29','## Changes in v1.15.29\n\nCustom release text','Other note'),null);
assert.equal(backfillBody('v1.15.29',fallback,''),null);
console.log('PASS release description backfill preserves authored notes, comparisons and installer warnings.');

const rewritten=JSON.parse(fs.readFileSync(new URL('../docs/release-note-cleanup.json',import.meta.url),'utf8'));
const tags=new Set();
for(const row of rewritten){
 assert(!tags.has(row.tag),'duplicate rewrite tag');tags.add(row.tag);
 const version=row.tag.slice(1);validateDate(dates[version]);
 assert(row.body.startsWith(renderNotes(version)+'\n\n'),'published and installed notes differ: '+version);
 assert(/Unsigned(?:,| installer)/.test(row.body),'installer warning missing: '+version);
 assert(Number.isInteger(row.id)&&Array.isArray(row.assets)&&row.assets.length>0);
}
assert.equal(tags.size,108,'Historical release rewrite must cover the complete January 1 inventory');
console.log('PASS dated catalog, release body consistency and preserved installer warnings.');

// Windows checkout line endings must not block an otherwise identical release.
const sampleVersion='1.14.1',sampleNotes=renderNotes(sampleVersion);
assertMatchingNotes(sampleNotes+'\n',sampleVersion,'LF checkout');
assertMatchingNotes(sampleNotes.replace(/\n/g,'\r\n')+'\r\n',sampleVersion,'CRLF checkout');
assert.throws(()=>assertMatchingNotes(sampleNotes.replace('Improved','Changed'),sampleVersion,'Modified content'),assert.AssertionError);
assert.throws(()=>assertMatchingNotes(sampleNotes.replace(/\n/g,'\r'),sampleVersion,'Unexpected internal carriage returns'),assert.AssertionError);
console.log('PASS release-note LF/CRLF compatibility and strict content validation.');
