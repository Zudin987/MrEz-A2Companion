// Rebuild the base packs and stage the supplemental offline packs from hash-pinned Opus archives.
// Run after legacy archive tests; never modify the upstream source archive.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
const dir=path.join(path.resolve(process.argv[2]),'boss-telegraph');
const input=path.resolve(process.argv[3]);
const supplementalInputs={
 'sleepy-guardian':path.resolve(process.argv[4]),
 'huss-huss-huss':path.resolve(process.argv[5])
};
const policy=JSON.parse(fs.readFileSync(new URL('./raid-voice-manifest.json',import.meta.url),'utf8'));
assert.equal(policy.schema,1);const packs=policy.packs;
assert.deepEqual(Object.keys(packs),['yandere','demon-lord']);
const supplemental=policy.supplementalPacks;
assert.deepEqual(Object.keys(supplemental),Object.keys(supplementalInputs));
const retain=new Set(policy.retainLegacy),retire=new Set(policy.retireLegacy);
assert.equal(retain.size,policy.retainLegacy.length);assert.equal(retire.size,policy.retireLegacy.length);
assert([...retain].every(text=>!retire.has(text)&&typeof text==='string'&&!/^boss(?:\s+says)?\s*:/i.test(text)));
const raw=fs.readFileSync(path.join(input,'voice-lines.json'));
const rows=JSON.parse(raw);
assert(Array.isArray(rows)&&rows.length>0&&rows.length<=999,'Invalid voice catalogue size');
const clips=Object.create(null),ids=new Set();
for(const row of rows){
 assert.match(row.id,/^\d{3}$/);assert(!ids.has(row.id));ids.add(row.id);
 assert(typeof row.text==='string'&&row.text.trim()===row.text&&row.text.length>0);
 assert(!row.quote&&!/^boss(?:\s+says)?\s*:/i.test(row.text));assert(!Object.hasOwn(clips,row.text));
 clips[row.text]=row.id;
}
const catalogHash=createHash('sha256').update(JSON.stringify(rows),'utf8').digest('hex');
const output={};
for(const [key,label] of Object.entries(packs)){
 const info=JSON.parse(fs.readFileSync(path.join(input,key,'voice-info.json'),'utf8'));
 assert.equal(info.voice,key);assert.equal(info.count,rows.length);assert.equal(info.format,'opus');
 assert.equal(info.catalog_sha256,catalogHash,'Voice catalog hash mismatch: '+key);
 const source=path.join(input,key,'clips');
 assert.deepEqual(fs.readdirSync(source).sort(),[...ids].map(id=>id+'.opus').sort());
 output[key]={label,ready:true,clips};
}
// Preserve any previous exact, action-only phrase absent from the regenerated
// catalogue. These two legacy recordings prevent a formerly working warning
// (or a stored personal phrase matching it) from becoming silent.
const legacyContext=vm.createContext({});legacyContext.window=legacyContext;
vm.runInContext(fs.readFileSync(path.join(dir,'voice-packs.js'),'utf8'),legacyContext);
const oldPacks=legacyContext.BOSS_VOICE_PACKS;
const oldMissing=Object.keys(oldPacks.yandere.clips).filter(text=>!Object.hasOwn(clips,text));
const unclassified=oldMissing.filter(text=>!retain.has(text)&&!retire.has(text));
assert.deepEqual(unclassified,[],'Classify omitted legacy phrases as retained or intentionally retired before staging');
const retained=new Map(),legacyIds=new Map();
let next=Math.max(...[...ids].map(Number))+1;
for(const phrase of oldMissing.filter(text=>retain.has(text))){
 while(ids.has(String(next).padStart(3,'0')))next++;
 assert(next<=999,'Voice clip ID space exhausted');
 const newId=String(next++).padStart(3,'0');legacyIds.set(phrase,newId);
 for(const key of Object.keys(packs)){
  const id=oldPacks[key].clips[phrase];assert.match(id||'',/^\d{3}$/);
  const code=fs.readFileSync(path.join(dir,'clips',key,id+'.js'),'utf8');
  const ctx=vm.createContext({});ctx.window=ctx;let base64=null;
  ctx.BossVoice={accept:(name,data)=>{assert.equal(name,key+'/'+id);base64=data;}};
  vm.runInContext(code,ctx);assert(typeof base64==='string'&&base64.length>100);
  retained.set(key+'/'+newId,base64);
 }
}
// The new pack must match every existing phrase and ID, including retained legacy.
const finalClips={...clips,...Object.fromEntries(legacyIds)};
// All voice profiles, including Windows voices, audition the same longer mechanic.
const previewPhrase='Collect only your assigned color orbs.';
assert.match(finalClips[previewPhrase]||'',/^\d{3}$/,'Missing offline voice preview');
const mechanicFile=path.join(dir,'mechanic-catalog.js');
let mechanic=fs.readFileSync(mechanicFile,'utf8');
const previewAnchor='const preview = "Breath swipe. Dodge.";';
assert.equal(mechanic.split(previewAnchor).length,2,'Voice preview catalogue anchor');
mechanic=mechanic.replace(previewAnchor,'const preview = '+JSON.stringify(previewPhrase)+';');
new vm.Script(mechanic);
fs.writeFileSync(mechanicFile,mechanic);
const finalRows=[...rows,...[...legacyIds].map(([text,id])=>({id,text,quote:false}))];
const supplementalHash=createHash('sha256').update(JSON.stringify(finalRows),'utf8').digest('hex');
const supplementalAudio=new Map();
for(const [key,label] of Object.entries(supplemental)){
 const supplementalInput=supplementalInputs[key];
 const supplementalRows=JSON.parse(fs.readFileSync(path.join(supplementalInput,'voice-lines.json'),'utf8'));
 assert.deepEqual(supplementalRows,finalRows,'Supplemental voice catalogue differs from the final callouts: '+key);
 const info=JSON.parse(fs.readFileSync(path.join(supplementalInput,key,'voice-info.json'),'utf8'));
 assert.equal(info.voice,key);assert.equal(info.count,finalRows.length);assert.equal(info.format,'opus');
 assert.equal(info.base_catalog_sha256,catalogHash,'Supplemental base catalogue hash mismatch');
 assert.equal(info.catalog_sha256,supplementalHash,'Supplemental catalogue hash mismatch');
 const source=path.join(supplementalInput,key,'clips');
 assert.deepEqual(fs.readdirSync(source).sort(),finalRows.map(row=>row.id+'.opus').sort());
 for(const {id} of finalRows){
  const audio=fs.readFileSync(path.join(source,id+'.opus'));
  assert(audio.length>100&&audio.subarray(0,4).toString()==='OggS'&&audio.includes(Buffer.from('OpusHead')),'Invalid Ogg Opus '+key+'/'+id);
  supplementalAudio.set(key+'/'+id,audio.toString('base64'));
 }
 output[key]={label,ready:true,clips:finalClips};
}
fs.rmSync(path.join(dir,'clips'),{recursive:true,force:true});
for(const key of Object.keys(packs)){
 const dest=path.join(dir,'clips',key);fs.mkdirSync(dest,{recursive:true});
 for(const id of ids){
  const audio=fs.readFileSync(path.join(input,key,'clips',id+'.opus'));
  assert(audio.length>100&&audio.subarray(0,4).toString()==='OggS'&&audio.includes(Buffer.from('OpusHead')),'Invalid Ogg Opus '+key+'/'+id);
  fs.writeFileSync(path.join(dest,id+'.js'),'window.BossVoice.accept('+JSON.stringify(key+'/'+id)+','+JSON.stringify(audio.toString('base64'))+');\n');
 }
}
for(const key of Object.keys(packs)){
 for(const [phrase,id] of legacyIds){
  fs.writeFileSync(path.join(dir,'clips',key,id+'.js'),'window.BossVoice.accept('+JSON.stringify(key+'/'+id)+','+JSON.stringify(retained.get(key+'/'+id))+');\n');
 }
 output[key]={...output[key],clips:{...clips,...Object.fromEntries(legacyIds)}};
}
for(const key of Object.keys(supplemental)){
 const dest=path.join(dir,'clips',key);fs.mkdirSync(dest,{recursive:true});
 for(const {id} of finalRows){
  fs.writeFileSync(path.join(dest,id+'.js'),'window.BossVoice.accept('+JSON.stringify(key+'/'+id)+','+JSON.stringify(supplementalAudio.get(key+'/'+id))+');\n');
 }
}
const total=rows.length+legacyIds.size;
fs.writeFileSync(path.join(dir,'voice-manifest.json'),JSON.stringify({schema:1,packs:Object.keys(output),catalogSha256:catalogHash,supplementalCatalogSha256:supplementalHash,generated:rows.length,retained:[...legacyIds].map(([text,id])=>({text,id})),retired:oldMissing.filter(text=>retire.has(text)),count:total},null,2)+'\n');
const indexFile=path.join(dir,'index.html'),index=fs.readFileSync(indexFile,'utf8');
assert(index.includes('data-voice-recordings'));
fs.writeFileSync(indexFile,index.replaceAll('data-voice-recordings>Recording count pending','data-voice-recordings>'+total+' recordings'));
fs.writeFileSync(path.join(dir,'voice-packs.js'),'window.BOSS_VOICE_PACKS = '+JSON.stringify(output)+';\n');
const file=path.join(dir,'voice-loader.js');let loader=fs.readFileSync(file,'utf8');
assert(loader.includes('yandere|tsundere|demon-lord|anime-butler'));
loader=loader.replace('yandere|tsundere|demon-lord|anime-butler',Object.keys(output).join('|'));fs.writeFileSync(file,loader);
const pluginFile=path.join(dir,'plugin.js');let plugin=fs.readFileSync(pluginFile,'utf8');
function rep(a,b){assert.equal(plugin.split(a).length,2,'Voice integration anchor '+a);plugin=plugin.replace(a,b);}
rep('voiceName: "david"','voiceName: "yandere"');
// Prioritize the shared audition clip in the existing bounded warmup.
rep('[clipId("Dodge."), clipId("Breath swipe. Dodge."), clipId(MC.preview)]','[clipId(MC.preview), clipId("Dodge."), clipId("Breath swipe. Dodge.")]');
// Migrate removed character packs to the equivalent retained voice; keep explicit
// installed Windows voice choices for accessibility and existing users.
rep('const previous=String(stored.voiceName||"");','const prior=String(stored.voiceName||"");\n    const previous=prior==="tsundere"?"yandere":prior==="anime-butler"?"demon-lord":prior;');
plugin=plugin.replaceAll('||"david"','||"yandere"');
new vm.Script(plugin);new vm.Script(loader);
fs.writeFileSync(pluginFile,plugin);
console.log('PASS '+Object.keys(output).length+' voice packs, '+rows.length+' generated and '+legacyIds.size+' retained recordings per pack ('+total+' each).');
