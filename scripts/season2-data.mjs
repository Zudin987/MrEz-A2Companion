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
 // A2Tools 2.1.32 / df1da2a: Global Dec 30 localized name corrections only.
 const dec30Names={
  "src/data/i18n/abnormals/en.json": {
    "1626001": "Stigma: Magic Block Lv. +9",
    "5003480": "Special: Revitalizing Steps"
  },
  "src/data/i18n/abnormals/fr.json": {
    "40015901": "Contaminant au Drana"
  },
  "src/data/i18n/npcs/de.json": {
    "2941019": "Teleportturm (Westwurzel von Latesran)"
  },
  "src/data/i18n/npcs/fr.json": {
    "2300403": "Saraswati le prédateur",
    "2310403": "Saraswati le prédateur",
    "2320403": "Saraswati le prédateur",
    "2330403": "Saraswati le prédateur",
    "2920048": "Saraswati le prédateur"
  },
  "src/data/i18n/npcs/pt.json": {
    "2101422": "Espírito da Pedra Sólido",
    "2301062": "Estátua Guardiã de Muspel",
    "2301068": "Estátua Guardiã de Muspel",
    "2301092": "Estátua Guardiã de Muspel",
    "2301098": "Estátua Guardiã de Muspel",
    "2406158": "Estátua de Guardião do Templo do Fogo",
    "2702559": "Estátua Guardiã Nobre",
    "2702565": "Estátua Guardiã Esquecida",
    "2921262": "Estátua Guardiã de Muspel",
    "2921274": "Estátua Guardiã de Muspel",
    "2921280": "Estátua Guardiã de Muspel",
    "2921315": "Estátua Guardiã de Muspel"
  },
  "src/data/i18n/npcs/ru.json": {
    "2300155": "Гнилая Дурбати",
    "2300509": "Гнилая Дурбати",
    "2310509": "Гнилая Дурбати",
    "2320509": "Гнилая Дурбати",
    "2321509": "Гнилая Дурбати",
    "2322509": "Гнилая Дурбати",
    "2323509": "Гнилая Дурбати",
    "2324509": "Гнилая Дурбати",
    "2325509": "Гнилая Дурбати",
    "2326509": "Гнилая Дурбати",
    "2327509": "Гнилая Дурбати",
    "2328509": "Гнилая Дурбати",
    "2329509": "Гнилая Дурбати",
    "2406138": "Падальщик Иральсиг",
    "2920313": "Гнилая Дурбати",
    "2920356": "Гнилая Дурбати",
    "2920357": "Гнилая Дурбати",
    "2920358": "Гнилая Дурбати",
    "2920359": "Гнилая Дурбати",
    "2920376": "Гнилая Дурбати",
    "2920384": "Гнилая Дурбати",
    "2920500": "Гнилая Дурбати",
    "2920985": "Гнилая Дурбати"
  },
  "src/data/i18n/skills/en.json": {
    "5003480": "Revitalizing Steps"
  }
};
 for(const [name,changes] of Object.entries(dec30Names)){
  const file=path.join(upstream,name),table=JSON.parse(fs.readFileSync(file,'utf8'));
  for(const [id,value] of Object.entries(changes)){
   if(!Object.hasOwn(table,id)){console.warn("Dec 30 metadata record absent: "+name+" "+id);continue;}
   if(name.includes("/npcs/")){if(!table[id]||typeof table[id]!=="object")throw Error("Unexpected NPC record "+id);table[id].name=value;}
   else table[id]=value;
  }
  fs.writeFileSync(file,JSON.stringify(table,null,2)+'\n');
 }
 // Global Dec 30 skill-effect labels, independently confirmed by aion2-combat-meter #55.
 // Metadata names only, not stack/damage or player classification logic.
 const cloudFile=path.join(upstream,'src/data/i18n/abnormals/en.json');
 const cloud=JSON.parse(fs.readFileSync(cloudFile,'utf8'));
 for(let i=1;i<=12;i++)cloud[String(162200000+i)]=`Cursed Cloud [${i<=5||i===9?'Player':'NPC'}]`;
 fs.writeFileSync(cloudFile,JSON.stringify(cloud,null,2)+'\n');
 // December dungeon metadata: Emon is the final encounter, not Pydeon/Ellyde.
 // Preserve the older Emon ID and add the stage-specific and Bakarma variants.
 const bossesFile=path.join(upstream,'src/data/dungeon_bosses.json');
 const bosses=JSON.parse(fs.readFileSync(bossesFile,'utf8'));
 bosses.finalBosses=[...new Set([...bosses.finalBosses.filter(id=>![2301502,2301503].includes(id)),2301501,2300000,2300015,2300030,2301301,2311301,2321301])].sort((a,b)=>a-b);
 fs.writeFileSync(bossesFile,JSON.stringify(bosses,null,2)+'\n');
 console.log('Applied Season 2 game data: '+Object.keys(delta.files).length+' tables');
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))applySeason2Data(path.resolve(process.argv[2]));
