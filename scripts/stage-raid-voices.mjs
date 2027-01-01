// Stage all four regenerated voices from one hash-pinned archive.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
const dir=path.join(path.resolve(process.argv[2]),'boss-telegraph');
const input=path.resolve(process.argv[3]);
const policy=JSON.parse(fs.readFileSync(new URL('./raid-voice-manifest.json',import.meta.url),'utf8'));
assert.equal(policy.schema,1);
const packs=policy.packs;
assert.deepEqual(Object.keys(packs),['yandere','demon-lord','sleepy-guardian','huss-huss-huss']);
const baseRows=JSON.parse(fs.readFileSync(path.join(input,'voice-lines.json'),'utf8'));
const hash=value=>createHash('sha256').update(value).digest('hex');
assert.equal(baseRows.length,policy.baseCount,'Invalid source voice count');
assert.equal(hash(JSON.stringify(baseRows)),policy.baseCatalogSha256,'Pinned source catalogue hash mismatch');
const additions=policy.additions;
const rows=[...baseRows,...additions.map(({id,text,quote})=>({id,text,quote}))];
assert(Array.isArray(rows)&&rows.length===policy.count&&rows.length<=999,'Invalid voice catalogue size');
const clips=Object.create(null),ids=new Set();
for(const [index,row] of rows.entries()){
 assert.equal(row.id,String(index+1).padStart(3,'0'));assert(!ids.has(row.id));ids.add(row.id);
 assert(typeof row.text==='string'&&row.text.trim()===row.text&&row.text.length>0);
 assert(row.quote===false&&!/^boss(?:\s+says)?\s*:/i.test(row.text));assert(!Object.hasOwn(clips,row.text));
 clips[row.text]=row.id;
}
const catalogHash=createHash('sha256').update(JSON.stringify(rows),'utf8').digest('hex');
assert.equal(catalogHash,policy.catalogSha256,'Pinned catalogue hash mismatch');
const output={},audioByKey=new Map();
for(const [key,label] of Object.entries(packs)){
 const info=JSON.parse(fs.readFileSync(path.join(input,key,'voice-info.json'),'utf8'));
 assert.equal(info.voice,key);assert.equal(info.count,baseRows.length);assert.equal(info.format,'opus');
 assert.equal(info.catalog_sha256,policy.baseCatalogSha256,'Voice catalog hash mismatch: '+key);
 const source=path.join(input,key,'clips');
 assert.deepEqual(fs.readdirSync(source).sort(),baseRows.map(row=>row.id+'.opus').sort());
 for(const id of ids){
  const addition=additions.find(row=>row.id===id);
  const audio=addition?fs.readFileSync(new URL('../data/raid-voice-additions/'+key+'-'+id+'.opus',import.meta.url)):fs.readFileSync(path.join(source,id+'.opus'));
  if(addition)assert.equal(hash(audio),addition.sha256[key],'Added clip checksum mismatch: '+key+'/'+id);
  assert(audio.length>100&&audio.subarray(0,4).toString()==='OggS'&&audio.includes(Buffer.from('OpusHead')),'Invalid Ogg Opus '+key+'/'+id);
  audioByKey.set(key+'/'+id,audio.toString('base64'));
 }
 output[key]={label,ready:true,clips};
}
// Verify legacy action phrases are covered by regenerated audio before replacing
// any old files. Never copy old recordings into the new packs.
const legacyContext=vm.createContext({});legacyContext.window=legacyContext;
vm.runInContext(fs.readFileSync(path.join(dir,'voice-packs.js'),'utf8'),legacyContext);
const oldMissing=Object.keys(legacyContext.BOSS_VOICE_PACKS.yandere.clips).filter(text=>!Object.hasOwn(clips,text));
assert.deepEqual(oldMissing,[],'Regenerated catalogue omitted legacy actions');
const previewPhrase='Collect only your assigned color orbs.';
assert.match(clips[previewPhrase]||'',/^\d{3}$/,'Missing offline voice preview');
const mechanicFile=path.join(dir,'mechanic-catalog.js');
let mechanic=fs.readFileSync(mechanicFile,'utf8');
const previewAnchor='const preview = "Breath swipe. Dodge.";';
assert.equal(mechanic.split(previewAnchor).length,2,'Voice preview catalogue anchor');
mechanic=mechanic.replace(previewAnchor,'const preview = '+JSON.stringify(previewPhrase)+';');
new vm.Script(mechanic);fs.writeFileSync(mechanicFile,mechanic);
fs.rmSync(path.join(dir,'clips'),{recursive:true,force:true});
for(const key of Object.keys(packs)){
 const dest=path.join(dir,'clips',key);fs.mkdirSync(dest,{recursive:true});
 for(const id of ids)fs.writeFileSync(path.join(dest,id+'.js'),'window.BossVoice.accept('+JSON.stringify(key+'/'+id)+','+JSON.stringify(audioByKey.get(key+'/'+id))+');\n');
}
const total=rows.length;
fs.writeFileSync(path.join(dir,'voice-manifest.json'),JSON.stringify({schema:1,packs:Object.keys(output),catalogSha256:catalogHash,generated:total,retained:[],retired:[],count:total},null,2)+'\n');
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
 // Decode directly into a byte array when WebView2 supports it; avoid per-byte
 // callback allocations on older engines too. The codec and PCM are unchanged.
rep('function clipBuffer(id, prefetch = false) {',`function decodeVoiceBytes(clip) {
  if (typeof Uint8Array.fromBase64 === "function") return Uint8Array.fromBase64(clip);
  const binary = atob(clip);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
function clipBuffer(id, prefetch = false) {`);
rep('const bytes = Uint8Array.from(atob(clip), c => c.charCodeAt(0));','const bytes = decodeVoiceBytes(clip);');
// Detach references held by completed/aborted playback slots, including those
// retained temporarily by an interrupted decode continuation. Keep stop order.
rep('  if (slot.utterance) slot.utterance.onstart = slot.utterance.onend = slot.utterance.onerror = null;\n}',`  if (slot.utterance) slot.utterance.onstart = slot.utterance.onend = slot.utterance.onerror = null;
  slot.node = slot.gain = slot.utterance = null;
}`);
rep('  detachPlayback(slot);\n  if (slot.node) {\n    try {\n      slot.node.stop();',`  const {node, utterance} = slot;
  detachPlayback(slot);
  if (node) {
    try {
      node.stop();`);
rep('  if (slot.utterance) synth.cancel();','  if (utterance) synth.cancel();');

// Same words, different punctuation: both Ludra orb triggers must play the
// regenerated recording, including profiles that use the raw mechanic text.
rep('function clipId(text) {','function clipId(text) {\n  if (text === "Catch blue orbs. Block red.") text = "Catch blue orbs, Block red";');

// Prioritize the shared audition clip in the existing bounded warmup.
rep('[clipId("Dodge."), clipId("Breath swipe. Dodge."), clipId(MC.preview)]','[clipId(MC.preview), clipId("Dodge."), clipId("Breath swipe. Dodge.")]');
// Migrate removed character packs to the equivalent retained voice; keep explicit
// installed Windows voice choices for accessibility and existing users.
rep('const previous=String(stored.voiceName||"");','const prior=String(stored.voiceName||"");\n    const previous=prior==="tsundere"?"yandere":prior==="anime-butler"?"demon-lord":prior;');
plugin=plugin.replaceAll('||"david"','||"yandere"');
new vm.Script(plugin);new vm.Script(loader);
fs.writeFileSync(pluginFile,plugin);
console.log('PASS '+Object.keys(output).length+' fully replaced voice packs, '+total+' new recordings each.');
