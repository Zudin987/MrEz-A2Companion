import fs from 'node:fs';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {iconColor} from './icon-palette.mjs';
import {stageShopVision} from './stage-shop-vision.mjs';
import {simplifyAssistants} from './simplify-assistants.mjs';
import {stageCombatIcons} from './combat-icon-pack.mjs';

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
// Replace the historical invitation slot AFTER legacy archive transformations.
// Keep its host ID for compatibility but ship no invitation scripts or decoders.
const cooldownDest=path.join(bundle,'heal-alert');
fs.rmSync(cooldownDest,{recursive:true,force:true});
fs.mkdirSync(cooldownDest,{recursive:true});
for(const name of ['manifest.json','index.html','plugin.js','widget.html','render-widget.js'])fs.copyFileSync(new URL('cooldown-tracker/'+name,src),path.join(cooldownDest,name));
for(const name of ['runtime.js','widget.js','widget.css','tools.css'])fs.copyFileSync(new URL('shared/'+name,src),path.join(cooldownDest,name));
for(const name of ['assistant.css','assistant-layout.js'])fs.copyFileSync(new URL('../dashboard/'+name,src),path.join(cooldownDest,name));
// Keep the user's original event PNGs in one source folder; stage them for the timer assistant.
fs.cpSync(new URL('dps-meter/assets/events/',src),path.join(bundle,'event-timers','assets','events'),{recursive:true});
fs.rmSync(path.join(bundle,'dps-meter','assets','events'),{recursive:true,force:true});
console.log('Staged Companion Event Timers, Performance and DPS Meter tools.');

// Match the actual class artwork, including user replacements.
const meterDir=path.join(bundle,'dps-meter'),palette={};
for(const file of fs.readdirSync(path.join(meterDir,'assets','classes')).filter(n=>n.endsWith('.png'))){
 try{const job=file.slice(0,-4);palette[job==='brawler'?'fighter':job==='spiritmaster'?'elementalist':job]=iconColor(path.join(meterDir,'assets','classes',file));}catch(err){console.warn('Using fallback class color for '+file+': '+err.message);}
}
const logicPath=path.join(meterDir,'meter-logic.js');fs.writeFileSync(logicPath,fs.readFileSync(logicPath,'utf8').replace('/* ICON_PALETTE */ null',JSON.stringify(palette)));
console.log('DPS icon palette:',palette);
stageShopVision(bundle);
simplifyAssistants(bundle);
import {hardenAssistants} from './assistant-lifecycle.mjs';
hardenAssistants(bundle);
for(const name of ['panel.js','widget.js']){
 const file=path.join(bundle,'black-cloud-cards',name),old=fs.readFileSync(file,'utf8');
 if(!old.includes('Order in the A2Tools feed'))throw Error('Shop branding label missing: '+name);
 fs.writeFileSync(file,old.replaceAll('Order in the A2Tools feed','Order in the shop stock feed'));
}
// Content filters use the pinned upstream game catalog.
const meterLogicPath=path.join(bundle,'dps-meter','meter-logic.js');
const upstream=path.resolve(bundle,'..','..');
if(fs.existsSync(meterLogicPath)){
 const maps=JSON.parse(fs.readFileSync(path.join(upstream,'src/data/i18n/dungeons/en.json'),'utf8'));
 const npcs=JSON.parse(fs.readFileSync(path.join(upstream,'src/data/i18n/npcs/en.json'),'utf8'));
 const stageFamilies=new Set(Object.values(npcs).filter(n=>n&&typeof n==='object'&&n.dungeonId&&/\d/.test(String(n.tier||''))).map(n=>Math.floor(Number(n.dungeonId)/10)*10));
 const content={};
 for(const [key,row] of Object.entries(maps)){
   const id=Number(key),family=Math.floor(id/10)*10;
   if(stageFamilies.has(family))content[id]='transcendence';
   else if(row.difficulty==='exploration')content[id]='exploration';
   else if(['normal','hard'].includes(row.difficulty))content[id]='conquest';
   else if(id>=600000&&id<610000&&Object.keys(maps).filter(k=>Math.floor(Number(k)/10)*10===family).length<9){
     const type={1:'exploration',2:'conquest',3:'conquest'}[id%10];if(type)content[id]=type;
   }
 }
 fs.writeFileSync(meterLogicPath,'globalThis.MeterHistoryContent='+JSON.stringify(content)+';\n'+fs.readFileSync(meterLogicPath,'utf8'));
}
// Shared runtime and private local artwork, before the bundle fingerprint.
for(const id of ['dps-meter','heal-alert'])for(const name of ['combat-icons.js','combat-icons.css'])fs.copyFileSync(new URL('shared/'+name,src),path.join(bundle,id,name));
stageCombatIcons(bundle,upstream,process.argv[3]);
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
