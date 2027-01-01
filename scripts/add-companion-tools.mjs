import fs from 'node:fs';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {iconColor} from './icon-palette.mjs';
import {stageShopVision} from './stage-shop-vision.mjs';
import {simplifyAssistants} from './simplify-assistants.mjs';
import {stageCombatIcons} from './combat-icon-pack.mjs';
import {mergeSkillIcons,runtimeSkillFiles} from './skill-icon-index.mjs';
import {buildHistoryContent} from './history-content-catalog.mjs';

const bundle = path.resolve(process.argv[2]);
const src = new URL('../assistants/', import.meta.url);
const tools = ['event-timers', 'performance-monitor', 'dps-meter', 'combat-pulse', 'cleric-helper'];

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
for(const name of ['manifest.json','index.html','plugin.js','widget.html','render-widget.js','combo-model.js','combo-controller.js','combat-tracker.css'])fs.copyFileSync(new URL('cooldown-tracker/'+name,src),path.join(cooldownDest,name));
for(const name of ['runtime.js','widget.js','widget.css','tools.css'])fs.copyFileSync(new URL('shared/'+name,src),path.join(cooldownDest,name));
for(const name of ['assistant.css','assistant-layout.js'])fs.copyFileSync(new URL('../dashboard/'+name,src),path.join(cooldownDest,name));
// Keep the approved event PNGs in one source folder; stage them for the timer assistant.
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
// Keep the legacy objective tracker archive intact; stage the live fill renderer after
// its existing transformations and before computing the shipped bundle fingerprint.
const objectiveDir=path.join(bundle,'objective-tracker');
fs.copyFileSync(new URL('dps-meter/bar-motion.js',src),path.join(objectiveDir,'bar-motion.js'));
fs.copyFileSync(new URL('objective-tracker/smooth-overlay.js',src),path.join(objectiveDir,'smooth-overlay.js'));
const objectiveHtml=path.join(objectiveDir,'widget.html'),objectiveWidget=path.join(objectiveDir,'widget.js');
const oldHtml=fs.readFileSync(objectiveHtml,'utf8'),oldWidget=fs.readFileSync(objectiveWidget,'utf8');
if(!oldHtml.includes('<script src="render.js" defer></script>')||!oldWidget.includes('root.replaceChildren(Render.overlay(data));')||!oldWidget.includes('root.replaceChildren();'))throw Error('Objective motion insertion anchor missing');
fs.writeFileSync(objectiveHtml,oldHtml.replace('<script src="render.js" defer></script>','<script src="render.js" defer></script><script src="bar-motion.js" defer></script><script src="smooth-overlay.js" defer></script>'));
fs.writeFileSync(objectiveWidget,oldWidget.replace('root.replaceChildren(Render.overlay(data));','ObjectiveMotion.render(root,data);').replace('root.replaceChildren();','ObjectiveMotion.clear(root);root.replaceChildren();'));
import {testCubeRadar} from './test-cube-radar.mjs';
await testCubeRadar(bundle);
import {expandRaidContent} from './expand-raid-content.mjs';
expandRaidContent(bundle);
import {smartDefaults} from "./smart-defaults.mjs";
smartDefaults(bundle);
for(const name of ['panel.js','widget.js']){
 const file=path.join(bundle,'black-cloud-cards',name),old=fs.readFileSync(file,'utf8');
 if(!old.includes('Order in the A2Tools feed'))throw Error('Shop branding label missing: '+name);
 fs.writeFileSync(file,old.replaceAll('Order in the A2Tools feed','Order in the shop stock feed'));
}
// Content filters use explicit boss categories and dungeon difficulty.
const meterLogicPath=path.join(bundle,'dps-meter','meter-logic.js');
const upstream=path.resolve(bundle,'..','..');
const maps=JSON.parse(fs.readFileSync(path.join(upstream,'src/data/i18n/dungeons/en.json'),'utf8'));
const npcs=JSON.parse(fs.readFileSync(path.join(upstream,'src/data/i18n/npcs/en.json'),'utf8'));
fs.writeFileSync(meterLogicPath,'globalThis.MeterHistoryContent='+JSON.stringify(buildHistoryContent(maps,npcs))+';\n'+fs.readFileSync(meterLogicPath,'utf8'));
// Shared runtime and private local artwork, before the bundle fingerprint.
for(const id of ['dps-meter','heal-alert','combat-pulse'])for(const name of ['combat-icons.js','combat-icons.css'])fs.copyFileSync(new URL('shared/'+name,src),path.join(bundle,id,name));
stageCombatIcons(bundle,upstream,process.argv[3]);
// The supplied skill pack is staged with the meter, independent of the optional legacy cache.
const skillDir=path.join(meterDir,'assets','skills');
const legacySkillIndex=JSON.parse(fs.readFileSync(path.join(skillDir,'skill-index.json'),'utf8'));
const screenshots=JSON.parse(fs.readFileSync(path.join(skillDir,'MrEz_Screenshot_Skill_Lookup.json'),'utf8'));
const skillCatalog=JSON.parse(fs.readFileSync(path.join(upstream,'src/data/i18n/skills/en.json'),'utf8'));
const upstreamSkillIcons=JSON.parse(fs.readFileSync(path.join(upstream,'src/data/skill_icons.json'),'utf8'));
const skillIndex=mergeSkillIcons(legacySkillIndex,screenshots,skillCatalog,upstreamSkillIcons,fs.readdirSync(skillDir));
// Use the same pinned game catalogue as the meter, not a second network feed.
const trackerCatalog=Object.entries(skillCatalog).filter(([id,name])=>/^1[1-9]\d{6}$/.test(id)&&typeof name==='string'&&name.trim()).map(([id,name])=>[Number(id),name]);
fs.writeFileSync(path.join(cooldownDest,'combo-catalog.js'),'globalThis.CompanionComboCatalog='+JSON.stringify(trackerCatalog)+';\n');

const runtimeSkills=runtimeSkillFiles(skillIndex);
for(const file of new Set([...runtimeSkills,...Object.values(screenshots.byClassName).flatMap(Object.values)])){
 if(typeof file!=='string'||!/^[A-Za-z0-9_]+\.webp$/.test(file)||!fs.statSync(path.join(skillDir,file)).isFile())throw Error('Missing or invalid local skill icon: '+file);
 const bytes=fs.readFileSync(path.join(skillDir,file));
 if(bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WEBP')throw Error('Invalid WebP: '+file);
}
fs.appendFileSync(path.join(meterDir,'combat-icons-data.js'),'globalThis.CompanionSkillIndex='+JSON.stringify(skillIndex)+';\n');
// The source lookup manifests have already been validated and embedded above.
// Keep them in the repository, not in either installed assistant.
for(const file of ['skill-index.json','MrEz_Screenshot_Skill_Lookup.json'])fs.unlinkSync(path.join(skillDir,file));
// Only reachable artwork ships. Preserve source images for future catalogue refreshes.
let prunedSkillCount=0, prunedSkillBytes=0;
for(const file of fs.readdirSync(skillDir)){
 if(!file.endsWith('.webp')||runtimeSkills.has(file))continue;
 const target=path.join(skillDir,file);prunedSkillBytes+=fs.statSync(target).size;fs.unlinkSync(target);prunedSkillCount++;
}
console.log(`Pruned ${prunedSkillCount} unreachable skill images (${prunedSkillBytes*2} raw bytes across two assistants).`);
// The floater uses the exact same local icon index as the meter.
const pulseDir=path.join(bundle,'combat-pulse');
// Ship only the six approved transparent impact textures.
const impactDir=path.join(pulseDir,'assets','impact');
for(const name of ['divine','fire','water','crystal','lightning','wing']){const bytes=fs.readFileSync(path.join(impactDir,name+'.webp'));if(bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WEBP')throw Error('Invalid floater texture '+name);}
fs.cpSync(skillDir,path.join(pulseDir,'assets','skills'),{recursive:true});
fs.cpSync(path.join(meterDir,'assets','classes'),path.join(pulseDir,'assets','classes'),{recursive:true});
fs.copyFileSync(path.join(meterDir,'combat-icons-data.js'),path.join(pulseDir,'combat-icons-data.js'));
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
for(const id of ['boss-telegraph','heal-alert','objective-tracker','black-cloud-cards','hidden-cube-radar','event-timers','performance-monitor','dps-meter','combat-pulse','cleric-helper']){
 const dir=path.join(bundle,id);fs.writeFileSync(path.join(dir,'companion-build.sha256'),fingerprint(dir)+'\n');
}



