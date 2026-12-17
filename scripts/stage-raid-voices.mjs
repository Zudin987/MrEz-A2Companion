// Rebuild the two offline voice packs from the user-supplied, hash-pinned Opus archive.
// Run after legacy archive tests; never modify the upstream source archive.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
const dir=path.join(path.resolve(process.argv[2]),'boss-telegraph');
const input=path.resolve(process.argv[3]);
const packs={'yandere':'Yandere','demon-lord':'Demon Lord'};
const raw=fs.readFileSync(path.join(input,'voice-lines.json'));
const rows=JSON.parse(raw);
assert.equal(rows.length,274);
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
assert.deepEqual(oldMissing,['Lasers up. Watch the floor.']);
const retained=new Map();
for(const key of Object.keys(packs)){
 const id=oldPacks[key].clips[oldMissing[0]];
 const code=fs.readFileSync(path.join(dir,'clips',key,id+'.js'),'utf8');
 const ctx=vm.createContext({});ctx.window=ctx;let base64=null;
 ctx.BossVoice={accept:(name,data)=>{assert.equal(name,key+'/'+id);base64=data;}};
 vm.runInContext(code,ctx);assert(typeof base64==='string');
 retained.set(key,base64);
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
 fs.writeFileSync(path.join(dir,'clips',key,'275.js'),'window.BossVoice.accept('+JSON.stringify(key+'/275')+','+JSON.stringify(retained.get(key))+');\n');
 output[key]={...output[key],clips:{...clips,[oldMissing[0]]:'275'}};
}
fs.writeFileSync(path.join(dir,'voice-packs.js'),'window.BOSS_VOICE_PACKS = '+JSON.stringify(output)+';\n');
const file=path.join(dir,'voice-loader.js');let loader=fs.readFileSync(file,'utf8');
assert(loader.includes('yandere|tsundere|demon-lord|anime-butler'));
loader=loader.replace('yandere|tsundere|demon-lord|anime-butler','yandere|demon-lord');fs.writeFileSync(file,loader);
const pluginFile=path.join(dir,'plugin.js');let plugin=fs.readFileSync(pluginFile,'utf8');
function rep(a,b){assert.equal(plugin.split(a).length,2,'Voice integration anchor '+a);plugin=plugin.replace(a,b);}
rep('voiceName: "david"','voiceName: "yandere"');
// Migrate removed character packs to the equivalent retained voice; keep explicit
// installed Windows voice choices for accessibility and existing users.
rep('const previous=String(stored.voiceName||"");','const prior=String(stored.voiceName||"");\n    const previous=prior==="tsundere"?"yandere":prior==="anime-butler"?"demon-lord":prior;');
plugin=plugin.replaceAll('||"david"','||"yandere"');
new vm.Script(plugin);new vm.Script(loader);
fs.writeFileSync(pluginFile,plugin);
console.log('PASS two voice packs, 548 new Opus recordings plus 2 exact legacy clips (550 total).');
