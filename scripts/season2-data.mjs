import fs from 'node:fs';
import {gunzipSync} from 'node:zlib';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
// GPL-3.0 game metadata delta from taengu/A2Tools-DPS-Meter v2.1.30.
// Only game tables are merged, not upstream UI, plugins, or private modules.
const delta=JSON.parse(gunzipSync(fs.readFileSync(new URL('../data/season2-game-data.json.gz',import.meta.url))).toString('utf8'));
export function applySeason2Data(upstream){
 const pin=execFileSync('git',['-C',upstream,'rev-parse','HEAD'],{encoding:'utf8'}).trim();
 if(pin!==delta.base)throw Error('Season 2 data base mismatch: '+pin);
 for(const [name,{set,remove}] of Object.entries(delta.files)){
  if(!/^src\/data\/(?:abnormals\.json|dungeon_bosses\.json|i18n\/(?:abnormals|skills|dungeons|npcs)\/[\w-]+\.json)$/.test(name))throw Error('Unexpected S2 data path '+name);
  const file=path.join(upstream,name),old=JSON.parse(fs.readFileSync(file,'utf8'));
  if(Array.isArray(old)||!old||typeof old!=='object')throw Error('Unexpected S2 data structure '+name);
  for(const key of [...Object.keys(set),...remove])if(['__proto__','constructor','prototype'].includes(key))throw Error('Unsafe S2 key');
  const updated={...old,...set}; for(const key of remove)delete updated[key];
  fs.writeFileSync(file,JSON.stringify(updated,null,2)+'\n');
 }
 // December dungeon metadata: Emon is the final encounter, not Pydeon/Ellyde.
 // Preserve the older Emon ID and add the stage-specific and Bakarma variants.
 const bossesFile=path.join(upstream,'src/data/dungeon_bosses.json');
 const bosses=JSON.parse(fs.readFileSync(bossesFile,'utf8'));
 bosses.finalBosses=[...new Set([...bosses.finalBosses.filter(id=>![2301502,2301503].includes(id)),2301501,2300000,2300015,2300030,2301301,2311301,2321301])].sort((a,b)=>a-b);
 fs.writeFileSync(bossesFile,JSON.stringify(bosses,null,2)+'\n');
 console.log('Applied Season 2 game data: '+Object.keys(delta.files).length+' tables');
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))applySeason2Data(path.resolve(process.argv[2]));
