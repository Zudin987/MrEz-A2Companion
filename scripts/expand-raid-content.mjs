import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {reconcileRaidGaps,reconcileRaidLogic,testRaidGaps} from './raid-gap-reconciliation.mjs';
const source=JSON.parse(fs.readFileSync(new URL('./raid-content-reference.json',import.meta.url),'utf8'));
// Explicit user exclusion: this retired encounter is never eligible for recovery.
const retiredBosses=new Set(['central-abyss-fusion-reactor']);
const retiredSkillIds=new Set([1802550]);
const isRetired=c=>retiredBosses.has(c.b)||retiredSkillIds.has(Number(c.id));
// Dialogue remains evidence in the pinned source, never a shipped warning.
// Explicit in-game hints can be shortened without inventing a new mechanic.
const explicitHints=new Map([
 ['basilus-the-false|cast|1808975','Absorb the blades from up close'],
 ['vakron|use|1604393','Jump over the attack'],
 ['vakron|cast|1604426','Destroy the rocks and escape'],
 ['vakron|cast|1604500','Kill the Rafflesia to clear poison clouds'],
 ['decaying-durvati|use|1604330','Destroy the eggs before they hatch'],
 ['decaying-durvati|cast|1805115','Climb to the top of the stone pillar'],
 ['phantasmal-lakshmi|use|1605975','Kill the Handmaiden before she heals the boss'],
 ['transcendent-bakarma|cast|1800656','Stagger the boss now'],
 ['kromede-s-desire|cast|1801185','Sprint through the gaps between flame walls'],
 ['necromancer-duanka|cast|1607011','Collect altar soul orbs; defeat the Mau souls'],
 ['watchdog-kwapo|cast|1606932','Burst lightning orbs before the howl'],
 ['ultimate-berk|cast|1800050','Get behind a rock now'],
 ['divine-auldor|cast|1601035','Stack on the marked player'],
]);
const identity=e=>[e.boss,e.call.t,e.call.id].join('|');
// Follow-up review: Global November client effects/hints paired with pinned
// exact cast/use IDs. Future-dungeon rows are preparatory, not live-verified.
// Secondary reference footage: Aion2 Codex Citadel/Azure guides; Aion2Base Hall.
// No guessed NPC or Nightmare map ownership is introduced.
const reviewSources={
 "citadel": "https://aion2data.com/dungeons/citadel-of-the-fallen-daeva/guide",
 "vakron": "https://aion2data.com/dungeons/vakron-sky-island/guide",
 "azure": "https://aion2data.com/dungeons/azure-breath-island/guide",
 "draupnir": "https://aion2data.com/dungeons/draupnir/guide",
 "horn": "https://aion2data.com/dungeons/ferocious-horn-den/guide",
 "krao": "https://aion2data.com/dungeons/krao-cave/guide",
 "hall": "https://aion2data.com/dungeons/hall-of-illusion/guide",
 "urugugu": "https://aion2data.com/dungeons/urugugu-canyon/guide",
 "fire": "https://aion2.gg/guides/fire-temple-guide"
};
const reviewedRows=[
 [
  "basilus-the-false",
  "cast",
  1808880,
  [
   600144,
   600145,
   600146
  ],
  "Corruption aura attack — check your aura",
  "citadel"
 ],
 [
  "basilus-the-false",
  "cast",
  1808885,
  [
   600144,
   600145,
   600146
  ],
  "Judgment aura attack — check your aura",
  "citadel"
 ],
 [
  "basilus-the-false",
  "cast",
  1808890,
  [
   600144,
   600145,
   600146
  ],
  "Move onto the floor sector matching your color",
  "citadel"
 ],
 [
  "basilus-the-false",
  "cast",
  1808900,
  [
   600144,
   600145,
   600146
  ],
  "Occupy separate marked circles; clear remaining swords",
  "citadel"
 ],
 [
  "basilus-the-false",
  "cast",
  1808920,
  [
   600144,
   600145,
   600146
  ],
  "Match the orb color to the shield",
  "citadel"
 ],
 [
  "basilus-the-false",
  "use",
  1808950,
  [
   600145,
   600146
  ],
  "Judgment aura changed — check your color",
  "citadel"
 ],
 [
  "forbidden-hexbeast-griosa",
  "cast",
  1609030,
  [
   600146
  ],
  "Drop personal circles away; aim the cone over them",
  "citadel"
 ],
 [
  "willful-turgen",
  "cast",
  1806360,
  [
   600146
  ],
  "Aim targeted line through a planted sword",
  "citadel"
 ],
 [
  "thamon",
  "cast",
  1604660,
  [
   600071
  ],
  "Stop physical damage — it heals Thamon",
  "vakron"
 ],
 [
  "thamon",
  "cast",
  1604670,
  [
   600071
  ],
  "Stop magic damage — it heals Thamon",
  "vakron"
 ],
 [
  "tiere",
  "cast",
  1604500,
  [
   600073
  ],
  "Kill the flower; use its antidote zone",
  "vakron"
 ],
 [
  "vakron",
  "cast",
  1604380,
  [
   600071,
   600073
  ],
  "Marked: separate; allies free trapped players",
  "vakron"
 ],
 [
  "awakened-alturadon",
  "cast",
  1806180,
  [
   600141,
   600142,
   600143
  ],
  "Full-power lightning wave — use defensive skills",
  "azure"
 ],
 [
  "wise-baumnute",
  "cast",
  1805880,
  [
   600141,
   600142,
   600143
  ],
  "Move off the ore before chain lightning",
  "azure"
 ],
 [
  "wise-baumnute",
  "cast",
  1805940,
  [
   600141,
   600142,
   600143
  ],
  "Get behind the boss and stagger",
  "azure"
 ],
 [
  "phantasmal-lakshmi",
  "cast",
  1605910,
  [
   600031
  ],
  "Stop attacking while reflection is active",
  "draupnir"
 ],
 [
  "phantasmal-lakshmi",
  "cast",
  1605970,
  [
   600031
  ],
  "Kill the healing Handmaiden first",
  "draupnir"
 ],
 [
  "transcendent-bakarma",
  "cast",
  1800655,
  [
   600031
  ],
  "Jump incoming waves, then stagger the boss",
  "draupnir"
 ],
 [
  "ferocious-horn-nuakum",
  "use",
  1802020,
  [
   600091,
   600093
  ],
  "Block the clone; small circle stack, large circle spread",
  "horn"
 ],
 [
  "ferocious-horn-nuakum",
  "cast",
  1802150,
  [
   600091,
   600093
  ],
  "Bait the boss attack through Fafnite energy",
  "horn"
 ],
 [
  "ferocious-horn-nuakum",
  "cast",
  1802154,
  [
   600093
  ],
  "Bait the boss attack through Fafnite energy",
  "horn"
 ],
 [
  "ferocious-horn-nuakum",
  "cast",
  1802162,
  [
   600091,
   600093
  ],
  "Alternate players to block the two hits",
  "horn"
 ],
 [
  "necromancer-duanka",
  "use",
  1607010,
  [
   600091,
   600093
  ],
  "Collect altar orbs and kill the Mau souls",
  "horn"
 ],
 [
  "necromancer-duanka",
  "cast",
  1607050,
  [
   600093
  ],
  "Move away and dodge lightning souls",
  "horn"
 ],
 [
  "watchdog-kwapo",
  "use",
  1606930,
  [
   600091,
   600093
  ],
  "Destroy lightning orbs before the howl",
  "horn"
 ],
 [
  "ultimate-berk",
  "cast",
  1800053,
  [
   600002
  ],
  "Stay behind the rock",
  "krao"
 ],
 [
  "ultimate-berk",
  "cast",
  1800141,
  [
   600002
  ],
  "Use stagger skills now",
  "krao"
 ],
 [
  "glassvein",
  "use",
  1805250,
  [
   600131,
   600132,
   600133
  ],
  "Illusion barrage incoming — avoid the attack patterns",
  "hall"
 ],
 [
  "glassvein",
  "cast",
  1805350,
  [
   600132,
   600133
  ],
  "Escape the pull and avoid ground effects",
  "hall"
 ],
 [
  "nathara",
  "cast",
  1805490,
  [
   600131,
   600132,
   600133
  ],
  "Use crystal fragments to stop the boss absorbing light",
  "hall"
 ],
 [
  "nathara",
  "cast",
  1805530,
  [
   600131,
   600132,
   600133
  ],
  "Bring both illusions low; defeat them together",
  "hall"
 ],
 [
  "nazarak",
  "cast",
  1805680,
  [
   600131,
   600132,
   600133
  ],
  "Lead chasing shadows into the light circles",
  "hall"
 ],
 [
  "guardian-captain-raur",
  "cast",
  1504450,
  [
   600011,
   600012,
   600013
  ],
  "Stop attacking — damage reflection",
  "urugugu"
 ]
];
const reviewedActions=new Map(reviewedRows.map(([boss,event,id,maps,action,evidence])=>[[boss,event,id].join('|'),{maps,action,evidence:reviewSources[evidence]}]));
const dialogueText=s=>typeof s==='string'&&/^\s*boss(?:\s+says)?\s*:/i.test(s);
const mapDifficulty=new Map();
// Only learn a difficulty from an approved single-difficulty map.
for(const e of source.entries){
 if(e.verification==='client-dialogue'||e.scope?.difficulties?.length!==1)continue;
 for(const map of e.call.allowedMaps||[]){
  const diff=e.scope.difficulties[0];
  mapDifficulty.set(map,mapDifficulty.has(map)&&mapDifficulty.get(map)!==diff?null:diff);
 }
}
function globalAction(e,map){
 const kind=source.mapKinds[map],diff=kind==='exploration'?'exploration':mapDifficulty.get(map);
 const candidates=source.reference.regionalEntries.filter(r=>{
  const scope=r.scope||{},categories=scope.categories||[],difficulties=scope.difficulties||[];
  if(!r.enabled||r.referenceOnly||r.verification!=='guide-exact'||r.bossKey!==e.boss||Number(r.id)!==Number(e.call.id)||!scope.regions?.includes('Global')||scope.stages?.length)return false;
  if(/^(cast|use|abnormal):/.test(r.k)&&!r.k.startsWith(e.call.t+':'))return false;
  if(!/^(cast|use|abnormal):/.test(r.k)&&!source.entries.some(a=>identity(a)===identity(e)&&a.verification!=='client-dialogue'&&a.action===r.text))return false;
  if(!(kind==='exploration'?categories.includes('conquest')||categories.includes('exploration'):categories.includes(kind)))return false;
  if(!difficulties.length)return false;
  return diff?difficulties.includes(diff):kind==='conquest'&&difficulties.includes('normal')&&difficulties.includes('hard');
 });
 const texts=[...new Set(candidates.map(r=>r.text?.trim()).filter(Boolean))];
 return texts.length===1?texts[0]:null;
}
// Roadmap review: staged before Global release using exact archived skill IDs,
// map database and regional walkthroughs. New maps intentionally remain text-only.
const roadmapActions=[
 [
  "mirror",
  "rotar",
  1608080,
  "cast",
  [
   610023
  ],
  "Find the floor symbol matching yours"
 ],
 [
  "mirror",
  "rotar",
  1608110,
  "cast",
  [
   610023
  ],
  "Break the tethered orbs to free your ally"
 ],
 [
  "mirror",
  "rotar",
  1608130,
  "cast",
  [
   610023
  ],
  "Destroy the pillar matching your own symbol"
 ],
 [
  "mirror",
  "robstino",
  1806430,
  "cast",
  [
   610023
  ],
  "Drop your circle on flowers, away from allies"
 ],
 [
  "mirror",
  "robstino",
  1806450,
  "cast",
  [
   610023
  ],
  "If targeted, bait the charge along the edge"
 ],
 [
  "mirror",
  "kromede-s-desolation",
  1807056,
  "use",
  [
   610023
  ],
  "Rotate pink-heart pickups; avoid blue hearts"
 ],
 [
  "mirror",
  "kromede-s-desolation",
  1807061,
  "use",
  [
   610023
  ],
  "Rotate pink-heart pickups; avoid blue hearts"
 ],
 [
  "mirror",
  "kromede-s-desolation",
  1807062,
  "use",
  [
   610023
  ],
  "Rotate pink-heart pickups; avoid blue hearts"
 ],
 [
  "mirror",
  "kromede-s-desolation",
  1807100,
  "use",
  [
   610023
  ],
  "Marked: place your zone away from allies"
 ],
 [
  "mirror",
  "kromede-s-desolation",
  1807110,
  "cast",
  [
   610023
  ],
  "Rotate farthest targets; join the final share"
 ],
 [
  "mirror",
  "kromede-s-desolation",
  1807130,
  "cast",
  [
   610020,
   610021,
   610022,
   610023
  ],
  "Choose the mirror without a reflection"
 ],
 [
  "mirror",
  "kromede-s-desolation",
  1807131,
  "cast",
  [
   610020,
   610021,
   610022,
   610023
  ],
  "Choose the mirror without a reflection"
 ],
 [
  "mirror",
  "kromede-s-desolation",
  1807132,
  "cast",
  [
   610020,
   610021,
   610022,
   610023
  ],
  "Choose the mirror without a reflection"
 ],
 [
  "mirror",
  "kromede-s-desolation",
  1807133,
  "cast",
  [
   610020,
   610021,
   610022,
   610023
  ],
  "Choose the mirror without a reflection"
 ],
 [
  "mirror",
  "kromede-s-desolation",
  1807140,
  "cast",
  [
   610023
  ],
  "Separate domes; regroup and rotate through them"
 ],
 [
  "mirror",
  "kromede-s-desolation",
  1807150,
  "cast",
  [
   610020,
   610021,
   610022,
   610023
  ],
  "Complete the mirror puzzle before time expires"
 ],
 [
  "mirror",
  "kromede-s-desolation",
  1807162,
  "cast",
  [
   610020,
   610021,
   610022,
   610023
  ],
  "Complete the mirror puzzle before time expires"
 ],
 [
  "muspel",
  "iscariel",
  1808110,
  "cast",
  [
   620021
  ],
  "Remember your color; separate matching bombs"
 ],
 [
  "muspel",
  "iscariel",
  1808120,
  "cast",
  [
   620021
  ],
  "Push matching bombs outward; enter matching safe circles"
 ],
 [
  "muspel",
  "iscariel",
  1808140,
  "cast",
  [
   620021
  ],
  "Push matching bombs into portals; dodge black holes"
 ],
 [
  "muspel",
  "iscariel",
  1808143,
  "cast",
  [
   620021
  ],
  "Push matching bombs into portals; dodge black holes"
 ],
 [
  "muspel",
  "kaldrix",
  1806620,
  "cast",
  [
   620021
  ],
  "Pass the fireball to a fresh receiver; never take it twice"
 ],
 [
  "muspel",
  "kaldrix",
  1806621,
  "cast",
  [
   620021
  ],
  "Pass the fireball to a fresh receiver; never take it twice"
 ],
 [
  "muspel",
  "kaldrix",
  1806630,
  "cast",
  [
   620021,
   620022
  ],
  "Rotate orb colors to match the outer ring"
 ],
 [
  "muspel",
  "kaldrix",
  1806640,
  "cast",
  [
   620021,
   620022
  ],
  "Stack behind the bound player; aim lines outward"
 ],
 [
  "muspel",
  "kaldrix",
  1806690,
  "cast",
  [
   620021,
   620022
  ],
  "Destroy every fire vein orb; dodge lava waves"
 ],
 [
  "mirror",
  "kromede-s-desolation",
  1807110,
  "cast",
  [
   610020,
   610022
  ],
  "Lovesick: rotate targets; avoid a second stack"
 ]
];
const roadmapPolish={"afflicted-bakarma|cast|1804210":"Stack in the spear's rectangular share","afflicted-bakarma|cast|1804240":"Avoid the tear; move into the safe gap","afflicted-bakarma|cast|1804241":"Avoid the tear; move into the safe gap","afflicted-bakarma|cast|1804290":"Group inside the marked player's safe ring","afflicted-bakarma|cast|1804300":"Move away from the targeted player","afflicted-bakarma|cast|1804350":"Move together to the green circle under Bakarma","multiverse-veltiras|cast|1802220":"Place your targeted circle on an energy orb; move away","multiverse-veltiras|cast|1802270":"Enter the dome matching your own mark","solemn-valkan|cast|1804100":"Marked: aim the charge through the called-color pillar","broodkeeper-nayatman|use|1605370":"Linked: separate to break tether, then reunite","manager-nasium|cast|1606200":"Hide behind a stone pillar to block the blade","decaying-durvati|cast|1604230":"Drop poison on small eggs; keep rocks clear; return close","decaying-durvati|cast|1604330":"Kill small hatchlings before they destroy shelter","decaying-durvati|cast|1805110":"Climb an intact outer rock","decaying-durvati|cast|1805120":"Climb to the top of a tall rock","nathara|cast|1805490":"Pick up a mirror fragment; guard toward incoming light","nathara|cast|1805530":"Split by number; bring both clones low and kill together","nazarak|cast|1805680":"Lead your ghost into a separate white circle; return close","wise-baumnute|cast|1805940":"Get behind the boss; use stagger skills","expanding-xyrepe|cast|1607970":"Pass through your spore color; dodge the other","awakened-alturadon|use|1806100":"Collect small energy orbs before the boss absorbs them","awakened-alturadon|cast|1806170":"Dodge alternating clone lanes inside the safe arena","awakened-alturadon|use|1806190":"Marked: bait the dash away from crystal pillars"};
const stageThreeTempleActions={"1803570":"Use an outer updraft; glide toward the inner safe area","1803571":"Stay airborne; follow the moving boss","1803610":"Collect assigned souls while avoiding the rotating wall","1804640":"Jump into a teammate's bubble to free them","1804850":"Move sideways and jump each incoming ring","1804853":"Move sideways and jump each incoming ring","1804890":"Wait for rotation to stop; enter the blue safe cone","1804891":"Wait for rotation to stop; enter the blue safe cone","1804892":"Wait for rotation to stop; enter the blue safe cone","1804893":"Wait for rotation to stop; enter the blue safe cone"};
function roadmapEntries(){
 const groups={
  mirror:{key:'d:STR_Map_MirrorHeart',name:'Mirror of Scarlet Desire',maps:[610020,610021,610022,610023],kind:'transcendence'},
  muspel:{key:'d:STR_Map_MusphelHolyGrail',name:'Chalice of Muspel',maps:[620021,620022],kind:'sanctuary'},
 };
 const names={'rotar':'Rotar','robstino':'Robstino','kromede-s-desolation':"Kromede's Desolation",'iscariel':'Iscariel','kaldrix':'Kaldrix'};
 const textIndex=en=>{const i=source.texts.findIndex(t=>t.en===en);return i>=0?i:source.texts.push({en})-1;};
 for(const g of Object.values(groups)){
  source.groups[g.key]={n:textIndex(g.name),maps:g.maps};
  for(const map of g.maps)source.mapKinds[map]=g.kind;
 }
 return roadmapActions.map(([group,boss,id,t,allowedMaps,action])=>{
  const g=groups[group];
  const match=source.reference.regionalEntries.find(e=>e.bossKey===boss&&Number(e.id)===id&&e.k.startsWith(t+':')&&e.enabled&&!e.referenceOnly);
  assert(match,'Roadmap trigger missing from pinned registry: '+boss+'/'+id);
  assert(allowedMaps.every(map=>g.maps.includes(map)),'Invalid roadmap scope');
  if(!source.bosses[boss])source.bosses[boss]={n:textIndex(names[boss]),g:g.key,s:[]};
  const b=source.bosses[boss];if(!b.s?.includes(id))b.s=[...(b.s||[]),id];
  return {boss,group:g.key,action,verification:'roadmap-reference',call:{k:t+':'+id+':'+boss+':roadmap',t,id,b:boss,allowedMaps}};
 });
}
function actionableEntries(){
 const entries=[];
 for(const e of source.entries){
  // Deep Sea Pydeon's rotating-wall trigger is a confirmed false positive in Global; suppress it.
  if(e.boss==='deep-sea-pydeon'&&Number(e.call?.id)===1804880)continue;
  if(e.verification!=='client-dialogue'&&!dialogueText(e.action)){entries.push(e);continue;}
  const explicit=explicitHints.get(identity(e));
  const byAction=new Map();
  for(const map of e.call.allowedMaps||[]){
   const reviewed=reviewedActions.get(identity(e));
   const action=(reviewed?.maps.includes(map)?reviewed.action:null)||explicit||globalAction(e,map);
   if(!action||dialogueText(action))continue;
   if(!byAction.has(action))byAction.set(action,[]);
   byAction.get(action).push(map);
  }
  // Unmatched maps remain reference-only, not speculative instructions.
  for(const [action,maps] of byAction){
   const key=byAction.size===1?e.call.k:e.call.k+':maps-'+maps.join('-');
   entries.push({...e,action,call:{...e.call,k:key,allowedMaps:maps}});
  }
 }
 // New Fire Temple warnings, exact boss owner and skill ID corroborated by
 // Global client geometry and archived audit. No HP triggers or guessed timer.
 const group='d:STR_Map_Fire_Temple',maps=[600021,600022,600023];
 for(const [boss,name,id,action] of [
  ['black-smoke-murute','Black Smoke Murute',1600720,'Move outside the expanding earthquake circles'],
  ['red-spark-ignus','Red Spark Ignus',1600850,'Move close to the boss, inside the fire ring'],
  ['red-spark-ignus','Red Spark Ignus',1600840,'If marked, drop the fire bomb away from allies'],
 ]){
  if(!source.bosses[boss]){
   const n=source.texts.length;source.texts.push({en:name});
   source.bosses[boss]={n,g:group,s:[]};
  }
  const b=source.bosses[boss];if(!b.s.includes(id))b.s.push(id);
  entries.push({boss,group,action,verification:'global-client-skill-geometry',evidence:reviewSources.fire,call:{k:'cast:'+id+':'+boss,t:'cast',id,b:boss,allowedMaps:maps}});
 }
 // Polish only existing scoped instructions, never expand their map scope.
 for(const e of entries){
  const improved=roadmapPolish[identity(e)];
  if(improved)e.action=improved;
  // The second raised poison flood is explicitly Hard-only in the uploaded guide.
  if(e.boss==='decaying-durvati'&&e.call.id===1805120)e.call={...e.call,allowedMaps:e.call.allowedMaps.filter(m=>m===610044)};
  if(e.boss==='decaying-durvati'&&e.call.id===1805110&&e.call.allowedMaps.includes(610044)){
   const other=e.call.allowedMaps.filter(m=>m!==610044);
   if(other.length)e.call={...e.call,allowedMaps:other};
   else e.action='Climb your own intact outer rock; avoid allies';
   if(other.length)entries.push({...e,action:'Climb your own intact outer rock; avoid allies',call:{...e.call,k:e.call.k+':hard',allowedMaps:[610044]}});
  }
 }
 return [...entries.filter(e=>e.call.allowedMaps?.length),...roadmapEntries()];
}
// These variants share mechanic IDs, not a verified stage-to-direction mapping.
// Show the known mechanic identity rather than an unsafe direction or quote.
const templeMechanics=new Map([
 [1803570,'Storm phase — updraft mechanic'],[1803571,'Moving storm phase'],
 [1803650,'Spin mechanic'],[1804830,'Dodge mechanic'],[1804860,'Rotating attack'],[1804870,'Rotating attack reverses'],[1804620,'Inside then outside'],
 [1803600,'Soul-chain mechanic'],[1803610,'Rotating wall and souls'],
 [1803655,'Danger zone and trapped allies'],[1804640,'Bubble rescue mechanic'],
 [1804660,'Safe-circle sequence'],[1804680,'Water-wall mechanic'],
 [1804850,'Incoming waves'],[1804853,'Incoming waves'],
 [1804890,'Blue-stone cover mechanic'],
 [1804891,'Blue-stone cover mechanic'],[1804892,'Blue-stone cover mechanic'],
 [1804893,'Blue-stone cover mechanic'],
]);
export function expandRaidContent(bundle){
 const dir=path.join(bundle,'boss-telegraph'),read=f=>fs.readFileSync(path.join(dir,f),'utf8'),write=(f,s)=>fs.writeFileSync(path.join(dir,f),s);
 function replace(s,a,b){if(s.split(a).length!==2)throw Error('Raid expansion anchor: '+a.slice(0,120));return s.replace(a,b)}
 let file=read('bosses.js'),prefix='window.BOSS_CALLOUTS = ',d=JSON.parse(file.split(prefix)[1].trim().replace(/;$/,''));
 // The old asset archive can contain retired records even when they are not intended
 // to appear in the released assistant. Do not carry those records into the new catalog.
 d.calls=d.calls.filter(c=>!isRetired(c));
 for(const key of retiredBosses)delete d.bosses[key];
 const baselineCalls=d.calls.map(c=>JSON.stringify(c));
 const initial=d.calls.length,oldBosses=new Set(Object.keys(d.bosses)),oldGroups=new Set(Object.keys(d.groups));
 const baselineBosses=new Map(Object.entries(d.bosses).map(([k,b])=>[k,JSON.stringify(b)]));
 const baselineGroups=new Map(Object.entries(d.groups).map(([k,g])=>[k,JSON.stringify(g)]));
 const texts=new Map(d.texts.map((t,i)=>[JSON.stringify(t),i]));
 function addText(t){if(!t||typeof t.en!=='string')throw Error('Invalid raid reference text');const key=JSON.stringify(t);if(!texts.has(key)){texts.set(key,d.texts.length);d.texts.push(t)}return texts.get(key)}
 const remap=i=>i==null?i:addText(source.texts[i]);
 const used=new Set(d.calls.map(c=>c.k+'|'+c.id));
 const templeGroup='d:STR_Map_SunkenTemple';
 const templeMaps=[610010,610011]; // Existing provisional directional scope; not a verified stage-to-map mapping.
 // Exact Temple family from the current dungeon catalog. Do not infer stage from the suffix.
 const templeFamily=[610010,610011,610012,610013,610014,610015,610016,610017,610018,610019];
 const templeLegacyMaps=[610010,610011,610012,610013];
 const season2Temple=e=>e.group===templeGroup&&e.call.allowedMaps?.length===2&&templeMaps.every(id=>e.call.allowedMaps.includes(id));
 const suppressedPydeonCall=e=>e.boss==='deep-sea-pydeon'&&Number(e.call?.id)===1804880;
 const intentionallyScopedCalls=new Map();
 const intentionallyExtendedBosses=new Map();
 const intentionallyExtendedGroups=new Map();
 d.contentKinds={};
 // Keep legacy non-candidate calls inside their old map scope when extending the group.
 const originalTempleGroup=d.groups[templeGroup];
 if(originalTempleGroup){
  assert(templeLegacyMaps.every(id=>originalTempleGroup.maps.includes(id)),'Unexpected original Temple maps');
  for(const [key,group] of Object.entries(d.groups))if(key!==templeGroup)assert(!group.maps?.some(id=>templeFamily.includes(id)),'Temple map overlaps another group: '+key);
  originalTempleGroup.maps=[...new Set([...originalTempleGroup.maps,...templeFamily])];
  intentionallyExtendedGroups.set(templeGroup,JSON.stringify(originalTempleGroup));
 }
 for(const id of templeFamily)d.contentKinds[id]='transcendence';
 const activeEntries=actionableEntries();

 const newFireEntries=activeEntries.filter(e=>e.verification==='global-client-skill-geometry');
 const futureEntries=activeEntries.filter(e=>e.verification==='roadmap-reference');
 const candidates=activeEntries.filter(e=>season2Temple(e)&&!suppressedPydeonCall(e));
 function scopeTempleCall(call,e){
  call.allowedMaps=[...templeFamily];
  // The fixed mechanic renderer ignores dialogue-only entries, so supply a real display string.
  if(!d.texts[call.act]?.en?.trim())call.act=addText({en:e.action});
  const mechanic=templeMechanics.get(Number(e.call.id));
  assert(mechanic,'Missing Temple mechanic label: '+e.call.id);
  call.templeFallback=addText({en:mechanic});
  if(stageThreeTempleActions[e.call.id])call.templeStageThree=addText({en:stageThreeTempleActions[e.call.id]});
 }
 for(const [index,call] of d.calls.entries())if(d.bosses[call.b]?.g===templeGroup&&!candidates.some(e=>e.boss===call.b&&e.call.t===call.t&&Number(e.call.id)===Number(call.id))){
  call.allowedMaps=call.allowedMaps?call.allowedMaps.filter(id=>templeLegacyMaps.includes(id)):[...templeLegacyMaps];
  intentionallyScopedCalls.set(index,JSON.stringify(call));
 }
 for(const e of activeEntries){
  const c=e.call,b=source.bosses[e.boss],g=source.groups[e.group],temple=season2Temple(e);
  if(retiredBosses.has(e.boss)||isRetired(c)||!g||!b)continue;
  // Only the explicit Temple update may reconcile an existing boss/group.
  const newFire=e.verification==='global-client-skill-geometry';
  const roadmap=e.verification==='roadmap-reference';
  if(!temple&&!newFire&&!roadmap&&(oldBosses.has(e.boss)||oldGroups.has(e.group)||used.has(c.k+'|'+c.id)))continue;
  if(roadmap){
   // Never duplicate an already shipped trigger or override an existing boss's group.
   if(d.bosses[e.boss]&&d.bosses[e.boss].g!==e.group)continue;
   if(d.calls.some(x=>x.b===e.boss&&x.t===c.t&&Number(x.id)===Number(c.id)&&(!x.allowedMaps||x.allowedMaps.some(m=>c.allowedMaps.includes(m)))))continue;
   if(d.groups[e.group]&&!c.allowedMaps.every(m=>d.groups[e.group].maps?.includes(m)))continue;
   if(Object.entries(d.groups).some(([key,v])=>key!==e.group&&v.maps?.some(m=>c.allowedMaps.includes(m))))continue;
  }
  if(newFire&&(oldBosses.has(e.boss)||used.has(c.k+'|'+c.id)||d.calls.some(x=>x.b===e.boss&&x.t===c.t&&Number(x.id)===Number(c.id))))continue;
  if(newFire&&oldGroups.has(e.group)&&!c.allowedMaps.every(id=>d.groups[e.group].maps?.includes(id)))continue;
  if(!Array.isArray(c.allowedMaps)||!c.allowedMaps.length||c.allowedMaps.some(id=>!g.maps.includes(id)||!source.mapKinds[id]))continue;
  if(!d.groups[e.group])d.groups[e.group]={n:g.n==null?addText({en:e.group==='c:Other'?'Nightmare':'Additional expedition'}):remap(g.n),kind:'expanded',maps:g.maps};
  if(!d.bosses[e.boss])d.bosses[e.boss]={...b,n:remap(b.n)};
  else if(roadmap&&!d.bosses[e.boss].s?.includes(c.id)){
   const boss=d.bosses[e.boss];boss.s=[...(boss.s||[]),c.id];
   if(oldBosses.has(e.boss))intentionallyExtendedBosses.set(e.boss,JSON.stringify(boss));
  }
  if(temple){
   // Existing archive entries can already contain the same boss or trigger.
   // Preserve their keys and existing instructions. Extend exact known trigger
   // coverage to the named map family; other variants use mechanic labels only.
   const existingBoss=d.bosses[e.boss],actualGroup=d.groups[existingBoss.g];
   assert(existingBoss.g===templeGroup&&actualGroup,'Unexpected Temple boss group: '+e.boss);
   actualGroup.maps=[...new Set([...actualGroup.maps,...templeFamily])];
   if(oldGroups.has(templeGroup))intentionallyExtendedGroups.set(templeGroup,JSON.stringify(actualGroup));
   if(!Array.isArray(existingBoss.s)||!existingBoss.s.includes(c.id)){
    existingBoss.s=[...new Set([...(existingBoss.s||[]),c.id])];
    if(oldBosses.has(e.boss))intentionallyExtendedBosses.set(e.boss,JSON.stringify(existingBoss));
   }
   const matching=d.calls.map((call,index)=>({call,index})).filter(({call})=>call.b===e.boss&&call.t===c.t&&Number(call.id)===Number(c.id));
   if(matching.length){
    for(const {call,index} of matching){
     scopeTempleCall(call,e);
     if(index<initial)intentionallyScopedCalls.set(index,JSON.stringify(call));
    }
    for(const id of templeMaps)d.contentKinds[id]='transcendence';
    continue;
   }
  }
  const copy={...c,act:addText({en:e.action})};
  for(const k of ['line','n'])if(c[k]!=null)copy[k]=remap(c[k]);
  if(c.phase)copy.phase={...c.phase,label:remap(c.phase.label),n:remap(c.phase.n)};
  if(temple)scopeTempleCall(copy,e);
  d.calls.push(copy);used.add(c.k+'|'+c.id);
  for(const id of c.allowedMaps)d.contentKinds[id]=source.mapKinds[id];
 }
 // Global capture review (December 17–19): only boss windups, not clone hits.
 const captureCalls=[
  ['submerged-emon',1803650,'Spin mechanic'],
  ['deep-sea-pydeon',1804830,'Dodge the incoming attack'],
  ['deep-sea-pydeon',1804860,'Rotating attack'],
  // Pre-#110: 1804870 was the reversal fallback on maps 610012–610019.
  // The same ID had a false directional warning on 610010/610011; keep it off there.
  ['deep-sea-pydeon',1804870,'Rotating attack reverses'],
  ['singing-ellyde',1804620,'Inside, then outside'],
  ['solemn-valkan',1804010,'Targeted jump — dodge on impact'],
  ['solemn-valkan',1804060,'Two expanding circle attacks'],
  ['afflicted-bakarma',1804270,'Cleave — avoid the front'],
  ['afflicted-bakarma',1804271,'Cleave — avoid the front'],
  ['afflicted-bakarma',1804273,'Cleave — avoid the front'],
  ['afflicted-bakarma',1804274,'Cleave — avoid the front'],
 ];
 for(const [boss,id,action] of captureCalls){
  const b=d.bosses[boss];assert(b,'Capture boss missing: '+boss);
  const temple=b.g===templeGroup;
  const allowedMaps=temple?(boss==='deep-sea-pydeon'&&id===1804870?templeFamily.filter(m=>!templeMaps.includes(m)):[...templeFamily]):[600121,600122,600123].filter(m=>d.groups[b.g].maps.includes(m));
  if(!allowedMaps.length)continue;
  if(d.calls.some(c=>c.b===boss&&c.t==='cast'&&Number(c.id)===id))continue;
  b.s=[...new Set([...(b.s||[]),id])];
  if(oldBosses.has(boss))intentionallyExtendedBosses.set(boss,JSON.stringify(b));
  const call={k:'cast:'+id+':'+boss+':december-capture',t:'cast',id,b:boss,allowedMaps,act:addText({en:action})};
  if(temple){call.templeFallback=addText({en:templeMechanics.get(id)});}
  d.calls.push(call);
 }
 // Promote the two existing Ludra warnings to standard calls in all three
 // difficulties. Keep their IDs, words, caster verification and user overrides.
 for(const id of [1803350,1803380]){
  const matches=d.calls.map((call,index)=>({call,index})).filter(({call})=>call.b==='eternal-ludra'&&call.t==='cast'&&call.id===id);
  assert.equal(matches.length,1,'Missing or duplicate Ludra warning '+id);
  const {call,index}=matches[0];
  delete call.optIn;
  delete call.normalLudra;
  call.allowedMaps=Object.values(d.ludraBingo.modes).map(mode=>mode.map);
  intentionallyScopedCalls.set(index,JSON.stringify(call));
 }
 reconcileRaidGaps(d,addText,initial,intentionallyScopedCalls);
 // Remove the shipped false-positive Deep Sea Pydeon rotating-wall trigger (1804880).
 // It lives in the pinned base data, so filtering only newly generated entries is insufficient.
 const pydeonWallIndex=d.calls.findIndex(c=>c.b==='deep-sea-pydeon'&&Number(c.id)===1804880);
 if(pydeonWallIndex>=0){
  d.calls.splice(pydeonWallIndex,1);
  const boss=d.bosses['deep-sea-pydeon'];
  if(boss?.s)boss.s=boss.s.filter(id=>Number(id)!==1804880);
  if(oldBosses.has('deep-sea-pydeon'))intentionallyExtendedBosses.set('deep-sea-pydeon',JSON.stringify(boss));
 }
 assert(d.calls.length>initial,'No verified callouts added');
 assert(d.calls.every(c=>!isRetired(c)),'Retired reactor call restored');
 assert([...retiredBosses].every(k=>!Object.hasOwn(d.bosses,k)),'Retired reactor boss restored');
 const expectedBaseline=baselineCalls.flatMap((raw,i)=>{const c=JSON.parse(raw);return c.b==='deep-sea-pydeon'&&Number(c.id)===1804880?[]:[intentionallyScopedCalls.get(i)??raw]});
 assert.deepEqual(d.calls.slice(0,initial-1).map(c=>JSON.stringify(c)),expectedBaseline,'Unrelated existing release callouts changed');

 for(const [k,v] of baselineBosses)assert.equal(JSON.stringify(d.bosses[k]),intentionallyExtendedBosses.get(k)??v,'Existing boss changed: '+k);
 for(const [k,v] of baselineGroups)assert.equal(JSON.stringify(d.groups[k]),intentionallyExtendedGroups.get(k)??v,'Existing content group changed: '+k);
 // Reject any prefixed dialogue accidentally imported as a live action.
 for(const c of d.calls)assert(!dialogueText(d.texts[c.act]?.en),'Dialogue used as an action: '+c.k);
 write('bosses.js',file.split(prefix)[0]+prefix+JSON.stringify(d)+';\n');
 let logic=read('logic.js');
 logic=replace(logic,'return mapGroups.get(map)?.kind ||','return root.BOSS_CALLOUTS?.contentKinds?.[map] || mapGroups.get(map)?.kind ||');
 logic=replace(logic,'  function mapKind(map) {',`  const CONTENT_LABELS={sanctuary:'Sanctuary / Raid','event-raid':'Event Raid',transcendence:'Transcendence',exploration:'Expedition / Exploration',conquest:'Conquest',nightmare:'Nightmare',field:'Open-world bosses',abyss:'Abyss bosses'};
  function contentMode(map,p){
    const k=map>=20&&map<=23?'abyss':mapKind(map);
    const v=p?.contentModes?.[k];
    if(v==='off')return 'off';
    if(!Object.hasOwn(CONTENT_LABELS,k))return 'off';
    return v==='text'?'text':'both';
  }
  function mapKind(map) {`);
 logic=replace(logic,'return prefs().enabled !== false && mapGroups.has(sceneMap);','return prefs().enabled !== false && mapGroups.has(sceneMap) && contentMode(sceneMap,prefs()) !== "off";');
 logic=replace(logic,'return acceptsCombat() && bossInMap(c.b) &&','return acceptsCombat() && bossInMap(c.b) && (!c.allowedMaps || c.allowedMaps.includes(sceneMap)) &&');
 logic=logic.replaceAll('filter(c => bossInMap(c.b))','filter(c => bossInMap(c.b) && (!c.allowedMaps || c.allowedMaps.includes(sceneMap)))');
 // Mechanic-specific labels, not regional directional advice or an inferred cast countdown,
 // for the additional exact Temple variants. Preserve explicit custom text.
 logic=replace(logic,'    function words(c, variant = c) {',`    function templeLabelOnly(c){return c.templeFallback!=null && sceneMap>=610012 && sceneMap<=610019;}
    function words(c, variant = c) {
      if(templeLabelOnly(c)){
        const big=own(c)||T(sceneMap===610012&&c.templeStageThree!=null?c.templeStageThree:c.templeFallback);
        return {big,sub:"",say:big?[big]:[]};
      }
      const result=mechanicWords(c,variant);
      const actions=[T(c.act),T(variant.act)].filter(Boolean);
      const lines=[T(c.line),T(variant.line)].filter(Boolean);
      const quote=value=>typeof value==="string"&&(/^\\s*boss(?:\\s+says)?\\s*:/i.test(value)||lines.some(line=>!actions.includes(line)&&(value.trim()===line.trim()||(line.length>15&&value.includes(line)))));
      if(!result)return result;
      const big=quote(result.big)?actions.find(value=>!quote(value))||"":result.big;
      return {...result,big,sub:quote(result.sub)?"":result.sub,say:(result.say||[]).filter(value=>!quote(value))};
    }
    function mechanicWords(c, variant = c) {`);
 logic=replace(logic,'      const preview = entity < 0;\n      if (!preview && (!acceptsCombat() || !bossInMap(c.b))) return;','      const preview = entity < 0;\n      if (!preview && (!acceptsCombat() || !bossInMap(c.b))) return;\n      if (!preview && templeLabelOnly(c)) lead=0;');
 // The standalone Bingo grid preference controls the tile overlay. Do not
 // require the individual spoken/text mechanic to be enabled as well.
 // Explicitly disabled content and the master switch still suppress it.
 logic=replace(logic,'if (!acceptsCombat() || !grid || !ludraScene() || !on(bingo.call)) return null;','if (!acceptsCombat() || !grid || !ludraScene() || prefs().bingoGrid === false) return null;');
 // Preserve the original map and encounter gates. Reconcile decoded event
 // delivery order using event timestamps, not the order callbacks arrived.
 let bingoBoard=read('bingo-board.js');
 bingoBoard=replace(bingoBoard,
  'const latest = burstAt ?? Math.max(...tiles.filter(tile => tile.firstAt <= at).map(tile => tile.firstAt));\n      if (at - latest > PREFETCH_MS) return;',
  'const latest = Math.max(burstAt ?? -Infinity, ...tiles.map(tile => tile.firstAt));\n      if (!Number.isFinite(latest) || now() - latest > PREFETCH_MS) return;\n      at = Math.max(at, latest);');
 bingoBoard=replace(bingoBoard,'      hasState: () => Boolean(floor || followup || spawns.size || removed.size),',
  '      status: () => ({cached:spawns.size,round:Boolean(floor),validated:floor?.solution?.count || 0}),\n      hasState: () => Boolean(floor || followup || spawns.size || removed.size),');
 write('bingo-board.js',bingoBoard);
 logic=replace(logic,'      const caster = activeLudra(at);\n      if (grid.spawn(d, at, caster)',
  '      const caster = activeLudra(at) || activeLudra(now());\n      if (grid.spawn(d, at, caster)');
 logic=replace(logic,'      bingoInProgress: () => acceptsCombat() && (grid?.active(now()) ?? false),',
  '      bingoStatus: () => acceptsCombat() && ludraScene() && prefs().bingoGrid !== false ? {encounter:Boolean(activeLudra(now())),...grid.status()} : null,\n      bingoInProgress: () => acceptsCombat() && (grid?.active(now()) ?? false),');
 logic=replace(logic,'root.BossLogic = { create, callEnabled, mapKind };','root.BossLogic = { create, callEnabled, mapKind, contentMode, CONTENT_LABELS };');
 logic=reconcileRaidLogic(logic,replace);
 write('logic.js',logic);
 let plugin=read('plugin.js');
 // Adjust the final playback gain and keep the user's individual volume.
 plugin=plugin.replaceAll('volumeGain(prefs.volume)','(volumeGain(prefs.volume)*(window.companionVolume??1))');
 plugin=replace(plugin,'enabled: true, widget: true, tts: true, bingoGrid: true,','enabled: true, widget: true, tts: true, bingoGrid: true, contentModes: {},');
 plugin=replace(plugin,'  for(const k of ["volume","bgOpacity"])','  prefs.contentModes=Object.fromEntries(Object.entries(prefs.contentModes&&typeof prefs.contentModes==="object"?prefs.contentModes:{}).filter(([k,v])=>Object.hasOwn(BossLogic.CONTENT_LABELS,k)&&["off","text","both"].includes(v)));\n  for(const k of ["volume","bgOpacity"])');
 plugin=replace(plugin,'function say(text, prio = "high", valid, test = false) {','function say(text, prio = "high", valid, test = false) {\n  if (!test && engine.currentMap() && BossLogic.contentMode(engine.currentMap(),prefs)!=="both") return;');
 plugin=replace(plugin,'function warmVoice() {','function warmVoice() {\n  if (BossLogic.contentMode(engine.currentMap(),prefs)!=="both") return;');
 // Wave beeps are sound as well: gate at the engine hook, independent of voice volume.
 const hook=/(\b beep:\s*|\bbeep:\s*)beep\b/;
 if(hook.test(plugin))plugin=plugin.replace(hook,'$1()=>{if(BossLogic.contentMode(engine.currentMap(),prefs)==="both"&&window.companionVolume!==0)beep()}');
 else if(/function beep\(\) \{/.test(plugin))plugin=plugin.replace('function beep() {','function beep() {\n  if(BossLogic.contentMode(engine.currentMap(),prefs)!=="both"||window.companionVolume===0)return;');
 else throw Error('Raid beep anchor missing');
 plugin=replace(plugin,'  const map = engine.currentMap();\n  const kind = BossLogic.mapKind(map);',`  renderContentModes();
  const map = engine.currentMap();
  const kind = map>=20&&map<=23?'abyss':BossLogic.mapKind(map);
  const coverage=document.getElementById("raid-coverage");
  if(coverage){
   const groups=Object.values(window.BOSS_CALLOUTS.groups).filter(group=>group.maps.includes(map));
   const label=!map?"Waiting for an encounter":!groups.length?"No catalog entry for this map. Boss mechanics may have no warning.":groups.length+" catalog entries · Only listed mechanics can trigger alerts";
   if(coverage.textContent!==label)coverage.textContent=label;
  }`);
 const status=/  const reason = !prefs\.enabled \? "Callouts disabled"[\s\S]*?unsupported instance \(Expedition, Conquest or other\)";/;
 if(!status.test(plugin))throw Error('Raid status anchor missing');
 plugin=plugin.replace(status,'  const mode=BossLogic.contentMode(map,prefs);\n  const reason=(!prefs.enabled?"Callouts disabled":!map?"Waiting for map load":mode==="off"?"Callouts disabled for this content":engine.acceptsCombat()?"Active — "+(BossLogic.CONTENT_LABELS[kind]||kind)+" · "+(mode==="both"?"Text + voice":"Text only"):"No verified mechanics for this map")+(map?" · Map "+map:"");');
 const ui=`function renderContentModes(){
   const anchor=$(".mapStatus");if(!anchor)return;
   let section=document.getElementById("raid-content-modes");
   if(!section){
    section=document.createElement("section");section.id="raid-content-modes";
    const heading=document.createElement("h3");heading.textContent="Content preferences";section.append(heading);
    const hint=document.createElement("p");hint.textContent="Choose how each activity warns you. Only catalogued mechanics trigger alerts.";section.append(hint);
    const grid=document.createElement("div");grid.className="raid-content-grid";section.append(grid);
    for(const [key,label] of Object.entries(BossLogic.CONTENT_LABELS)){
     const row=document.createElement("div"),caption=document.createElement("div"),segments=document.createElement("div");
     row.className="raid-content-card";row.dataset.contentKind=key;caption.className="raid-content-label";caption.textContent=label;
     segments.className="raid-mode-segments";segments.setAttribute("role","group");segments.setAttribute("aria-label",label);
     for(const [value,text] of [["off","Off"],["text","Text"],["both","Text + voice"]]){
      const button=document.createElement("button");button.type="button";button.dataset.mode=value;button.textContent=text;
      button.setAttribute("aria-pressed","false");button.addEventListener("click",()=>{
       if(!prefs.enabled||button.getAttribute("aria-pressed")==="true")return;
       prefs.contentModes={...(prefs.contentModes||{}),[key]:value};
       stopVoice();engine.clear(Date.now(),{preserveMap:true});engine.settingsChanged();save();showMapStatus();void placeWidget();void syncBingoWidget();scheduleTick();
      });segments.append(button);
     }
     row.append(caption,segments);grid.append(row);
    }
    anchor.before(section);
   }
   for(const row of section.querySelectorAll("[data-content-kind]")){
    const key=row.dataset.contentKind,v=prefs.contentModes?.[key],mode=v==="off"?"off":v==="text"?"text":"both";
    for(const button of row.querySelectorAll("button[data-mode]")){
     button.setAttribute("aria-pressed",String(button.dataset.mode===mode));button.disabled=!prefs.enabled;
    }
   }
 }
 `;
 plugin=replace(plugin,'function showMapStatus() {',ui+'function showMapStatus() {');
 // Retry failures per board rather than permanently pausing subsequent rounds.
 plugin=replace(plugin,'let bingoRetryAt = 0;','let bingoRetryAt = 0;\nlet bingoRetryRound = "";');
 plugin=replace(plugin,'  if (bingoSyncing || bingoFailures>=3 || Date.now() < bingoRetryAt) return;\n  let payload = bingoPayload();',
  '  if (bingoSyncing) return;\n  let payload = bingoPayload();\n  const round = payload ? (payload.preview ? "preview:" : "live:") + payload.until : "";\n  if (round !== bingoRetryRound) { bingoRetryRound=round; bingoFailures=0; bingoRetryAt=0; }\n  if (bingoFailures>=3 || Date.now() < bingoRetryAt) return;');
 // This line is rendered only in the existing authorized assistant, on a known
 // Ludra map. It contains aggregate state, no raw packets or player information.
 plugin=replace(plugin,'function showMapStatus() {',`function updateBingoStatus() {
  const anchor=$(".mapStatus");
  if(!anchor)return;
  let line=document.getElementById("raid-grid-status");
  const state=engine.bingoStatus();
  if(!state){if(line)line.hidden=true;return;}
  if(!line){line=document.createElement("div");line.id="raid-grid-status";line.className="raid-grid-status";anchor.after(line);}
  line.hidden=false;
  const message="Grid: "+(state.encounter?"encounter ready":"waiting for encounter")+" · "+state.cached+" tile records · "+(state.validated?state.validated+" validated":state.round?"validating":"waiting for round")+" · "+(bingoFailures>=3?"overlay retry paused":bingoReady?"overlay ready":"overlay idle");
  if(line.textContent!==message)line.textContent=message;
 }
 function showMapStatus() {
  updateBingoStatus();`);
 plugin=replace(plugin,'    apply(data, atOf(meta));\n    scheduleTick();',
  '    apply(data, atOf(meta));\n    if (name === "raid-npc-spawn" || name === "raid-bingo-tile-spawn" || name === "raid-entity-gone" || name === "boss-cast" || name === "boss-skill") updateBingoStatus();\n    scheduleTick();');
 plugin=replace(plugin,'    bingoSyncing = false;\n    // Reconcile','    bingoSyncing = false;\n    updateBingoStatus();\n    // Reconcile');
 write('plugin.js',plugin);
 // Exercise the actual generated runtime, including exact map scopes, category
 // disable and text-only behavior, without needing a running game.
 const ctx=vm.createContext({console,setTimeout,clearTimeout});ctx.window=ctx;
 for(const f of ['bosses.js','actions.js','bingo-board.js','mechanic-catalog.js','logic.js'])vm.runInContext(read(f),ctx);
 testRaidGaps(d,ctx);
 // Regress the two rotation casts independently, preserving the former fallback-only
 // 1804870 scope and checking that the false warning never plays.
 assert(!d.calls.some(c=>c.b==='deep-sea-pydeon'&&c.id===1804810),'Removed Pydeon warning 1804810');
 const reversal=d.calls.filter(c=>c.b==='deep-sea-pydeon'&&c.id===1804870);
 assert.equal(reversal.length,1);
 assert.deepEqual(reversal[0].allowedMaps,templeFamily.filter(m=>!templeMaps.includes(m)));
 for(const map of templeFamily){
  let clock=400000,spoken=[];
  const settings={enabled:true,contentModes:{},fixedCalls:{},offBoss:{},offCall:{},waves:{}};
  const replay=ctx.BossLogic.create(ctx.BOSS_CALLOUTS,{now:()=>clock,prefs:()=>settings,lang:()=>'en',show:()=>{},say:text=>spoken.push(text),beep:()=>{}});
  replay.mapLoaded({map},++clock);
  replay.cast({caster:101,skill:1804810},++clock);
  assert.equal(replay.items().length,0,'Removed Pydeon warning on '+map);
  assert.equal(spoken.length,0);
  replay.cast({caster:101,skill:1804860},++clock);
  assert(replay.items().some(item=>item.text==='Rotating attack'),'Normal rotation call on '+map);
  assert.deepEqual(spoken,['Rotating attack']);
  replay.clear(++clock,{preserveMap:true});spoken=[];
  replay.cast({caster:101,skill:1804870},++clock);
  if(templeMaps.includes(map)){
   assert.equal(replay.items().length,0,'False rotation trigger on '+map);
   assert.equal(spoken.length,0);
  }else{
   assert(replay.items().some(item=>item.text==='Rotating attack reverses'),'Reversal call on '+map);
   assert.deepEqual(spoken,['Rotating attack reverses']);
  }
  replay.clear(++clock,{preserveMap:true});spoken=[];
  const expected=map===610010||map===610011?'Get behind the blue stone.':map===610012?'Wait for rotation to stop; enter the blue safe cone':'Blue-stone cover mechanic';
  replay.cast({caster:101,skill:1804890},++clock);
  assert(replay.items().some(item=>item.text===expected),'Incorrect blue-stone call on '+map);
  assert(spoken.includes(expected),'Incorrect blue-stone voice on '+map);
 }
 for(const mode of Object.values(d.ludraBingo.modes)){
  let clock=500000,spoken=[];
  const settings={enabled:true,contentModes:{},fixedCalls:{},offBoss:{},offCall:{},waves:{}};
  const replay=ctx.BossLogic.create(ctx.BOSS_CALLOUTS,{now:()=>clock,prefs:()=>settings,lang:()=>'en',show:()=>{},say:text=>spoken.push(text),beep:()=>{}});
  replay.mapLoaded({map:mode.map},++clock);
  replay.npcSpawn({entity:101,npc:mode.npc},++clock);
  for(const [skill,expected] of [[1803350,'Watch for tornadoes.'],[1803380,'Rectangle. Dodge twice.']]){
   const call=d.calls.find(c=>c.b==='eternal-ludra'&&c.id===skill);
   assert(ctx.BossLogic.callEnabled(call,{}),'Ludra warning not enabled by default');
   replay.cast({caster:101,skill},++clock);
   assert(spoken.includes(expected),'Missing Ludra voice '+skill+' on '+mode.map);
   assert(replay.items().some(item=>item.text===expected));
   settings.offCall[call.k]=true;
   const count=spoken.length;clock+=10000;
   replay.cast({caster:101,skill},++clock);
   assert.equal(spoken.length,count,'Explicit disabled Ludra warning spoke');
  }
  settings.offCall={};replay.mapLoaded({map:20},++clock);
  spoken=[];replay.cast({caster:101,skill:1803380},++clock);
  assert.equal(spoken.length,0,'Ludra warning leaked outside encounter');
 }
 console.log('PASS Pydeon normal rotation, scoped reversal, removed warning and blue-stone variants; default Ludra warnings in all three difficulties.');
 let prefs={enabled:true,contentModes:{},fixedCalls:{},offBoss:{},offCall:{},waves:{}},now=100000;
 const engine=ctx.BossLogic.create(ctx.BOSS_CALLOUTS,{now:()=>now,prefs:()=>prefs,lang:()=>'en',show:()=>{},say:()=>{},beep:()=>{}});
 for(const [id,kind] of Object.entries(d.contentKinds)){
  engine.mapLoaded({map:Number(id)},++now);assert.equal(ctx.BossLogic.mapKind(Number(id)),kind);
  assert.equal(ctx.BossLogic.contentMode(Number(id),prefs),'both');assert.equal(engine.acceptsCombat(),true);
  assert.equal(ctx.BossLogic.contentMode(Number(id),{contentModes:{[kind]:'text'}}),'text');
  prefs.contentModes={[kind]:'off'};assert.equal(engine.acceptsCombat(),false);prefs.contentModes={};
 }
 // Require all newly scoped Temple warnings to be present in the prepared bundle.
 // Check each new Fire Temple trigger survived catalog generation or is
 // already represented by an exact baseline trigger. No duplicate boss/id/event.
 for(const e of newFireEntries){
  const matching=d.calls.filter(c=>c.b===e.boss&&c.t===e.call.t&&Number(c.id)===e.call.id);
  assert(matching.length===1,'Missing/duplicate Fire Temple warning '+e.call.id);
  assert(d.texts[matching[0].act]?.en,'Missing Fire Temple action '+e.call.id);
 }
 // Verify every proposed roadmap trigger is present on each explicitly scoped
 // map, either through the existing exact trigger or a newly generated action.
 for(const e of futureEntries){
  for(const map of e.call.allowedMaps){
   const matching=d.calls.filter(c=>c.b===e.boss&&c.t===e.call.t&&Number(c.id)===e.call.id&&(!c.allowedMaps||c.allowedMaps.includes(map)));
   assert(matching.length>=1,'Missing roadmap trigger '+e.boss+'/'+e.call.id+' on '+map);
   const added=matching.find(c=>c.k===e.call.k);
   if(added){
    let clock=400000,shown=[],spoken=0;
    const settings={enabled:true,contentModes:{},fixedCalls:{},offBoss:{},offCall:{},waves:{}};
    const replay=ctx.BossLogic.create(ctx.BOSS_CALLOUTS,{now:()=>clock,prefs:()=>settings,lang:()=>'en',show:items=>{shown=items},say:()=>{spoken++},beep:()=>{}});
    replay.mapLoaded({map},++clock);
    assert(replay.acceptsCombat(),'Roadmap map rejected: '+map);
    replay[added.t]({caster:101,skill:added.id},++clock);
    assert(shown.some(item=>item.text===e.action),'Missing roadmap action '+e.boss+'/'+e.call.id+' on '+map);
    replay.mapLoaded({map:600081},++clock);
    replay[added.t]({caster:101,skill:added.id},++clock);
    assert(!replay.items().some(item=>item.text===e.action),'Roadmap warning leaked to Ludra');
   }
  }
 }
 console.log('PASS roadmap cast/use map-scope replay for '+futureEntries.length+' candidate records.');
 const templeCalls=source.entries.filter(e=>season2Temple(e)&&!suppressedPydeonCall(e));
 assert.equal(templeCalls.length,14);
 assert(!d.calls.some(c=>c.b==='deep-sea-pydeon'&&Number(c.id)===1804880),'False-positive Pydeon rotating-wall callout must stay disabled');
 assert(!d.bosses['deep-sea-pydeon']?.s?.some(id=>Number(id)===1804880),'Removed Pydeon rotating-wall skill must not remain in boss skill list');
 assert(!stageThreeTempleActions[1804880]&&!templeMechanics.has(1804880),'Pydeon false-positive must not re-enter through Temple fallback');
 for(const e of templeCalls){
  assert.deepEqual(e.call.allowedMaps,templeMaps);
  const matching=d.calls.filter(c=>c.b===e.boss&&c.id===e.call.id&&c.t===e.call.t);
  assert.equal(matching.length,1,'Duplicate or missing Temple mechanic: '+e.call.id);
  assert.deepEqual(matching[0].allowedMaps,templeFamily);
  assert(d.texts[matching[0].act]?.en,'Missing displayable Temple action: '+e.call.id);
  assert.equal(d.texts[matching[0].templeFallback]?.en,templeMechanics.get(Number(e.call.id)));
 }
 // Synthetic decoded-event replays, through the real trigger engine, not a preview.
 // These test the entire known map family but do not assert live Global event IDs.
 for(const map of templeFamily){
  assert.equal(ctx.BossLogic.mapKind(map),'transcendence');
  assert.equal(ctx.BossLogic.contentMode(map,{contentModes:{transcendence:'both'}}),'both');
  assert.equal(ctx.BossLogic.contentMode(map,{contentModes:{transcendence:'text'}}),'text');
  assert.equal(ctx.BossLogic.contentMode(map,{contentModes:{transcendence:'off'}}),'off');
  for(const e of templeCalls){
   let clock=300000,settings={enabled:true,contentModes:{},fixedCalls:{},offBoss:{},offCall:{},waves:{}},shown=[];
   const replay=ctx.BossLogic.create(ctx.BOSS_CALLOUTS,{now:()=>clock,prefs:()=>settings,lang:()=>'en',show:items=>{shown=items},say:()=>{},beep:()=>{}});
   const call=d.calls.find(c=>c.b===e.boss&&c.id===e.call.id&&c.t===e.call.t);
   const event={caster:101,skill:call.id};
   replay.mapLoaded({map},++clock);
   assert(replay.acceptsCombat(),'Temple map rejected: '+map);
   replay[call.t](event,++clock);
   const expected=d.texts[templeMaps.includes(map)?call.act:map===610012&&call.templeStageThree!=null?call.templeStageThree:call.templeFallback].en;
   assert(shown.some(item=>item.text===expected),'No visible Temple warning: '+map+'/'+call.id);
   if(!templeMaps.includes(map))assert(shown.some(item=>item.text===expected&&!item.end),'Unverified countdown shown: '+map+'/'+call.id);
   settings.contentModes={transcendence:'off'};
   replay.clear(++clock,{preserveMap:true});replay[call.t](event,++clock);
   assert.equal(replay.items().length,0,'Disabled Temple category emitted a warning');
   settings.contentModes={};
   replay.mapLoaded({map:600081},++clock);replay[call.t](event,++clock);
   assert(!replay.items().some(item=>item.text===expected),'Temple warning leaked to Ludra');
  }
 }
 console.log('PASS 150 synthetic Temple cast/use replays across 10 exact maps, including display text, category disable and isolation.');
 engine.mapLoaded({map:600081},++now);assert.equal(engine.acceptsCombat(),true);assert.equal(ctx.BossLogic.contentMode(600081,prefs),'both');
 engine.mapLoaded({map:20},++now);assert.equal(engine.acceptsCombat(),false);
 // Replay decoded events against the final engine (not an injected board).
 // Coordinates are synthetic, following the archived 600 cm grid spacing;
 // NPCs, map IDs and mechanic IDs come directly from the pinned archive.
 const bingo=d.ludraBingo;
 const wordView=new DataView(new ArrayBuffer(4));
 const word=v=>{wordView.setFloat32(0,v,true);return wordView.getUint32(0,true);};
 for(const [difficulty,info] of Object.entries(bingo.modes)){
  let clock=200000,settings={enabled:true,bingoGrid:true,contentModes:{},fixedCalls:{},offBoss:{[bingo.call.b]:true},offCall:{},waves:{}};
  const replay=ctx.BossLogic.create(ctx.BOSS_CALLOUTS,{now:()=>clock,prefs:()=>settings,lang:()=>'en',show:()=>{},say:()=>{},beep:()=>{}});
  replay.mapLoaded({map:info.map},++clock);
  assert(replay.acceptsCombat(),difficulty+' Ludra not accepted');
  replay.npcSpawn({entity:101,npc:info.npc},++clock);
  for(let tile=0;tile<36;tile++){
   replay.bingoTileSpawn({entity:1000+tile,npc:tile===16?bingo.safeNpc:bingo.unsafeNpc,x:word(10000+600*(tile%6)),y:word(20000+600*Math.floor(tile/6)),z:word(100)},++clock);
   if(tile<35)assert.equal(replay.bingoBoard(),null,difficulty+' incomplete fallback board');
  }
  const board=replay.bingoBoard();
  assert(board,difficulty+' decoded spawn replay did not produce a grid');
  assert.equal(board.safe,16,difficulty+' incorrect safe tile');
  assert.equal(replay.items().length,0,'Disabled individual boss callouts must remain silent');
  settings.bingoGrid=false;assert.equal(replay.bingoBoard(),null,'Grid preference must still work');
  settings.bingoGrid=true;assert.equal(replay.bingoBoard()?.safe,16);
  settings.contentModes={sanctuary:'off'};assert.equal(replay.bingoBoard(),null,'Respect explicit content disable');
  settings.contentModes={};settings.enabled=false;assert.equal(replay.bingoBoard(),null,'Respect master disable');
  settings.enabled=true;
  // A later round can recover from reordered callbacks with original timestamps.
  const end=++clock;
  replay.use({caster:101,skill:bingo.completeSkill},end);
  assert.equal(replay.bingoBoard(),null,difficulty+' first round must retire');
  clock+=6500;
  const start=clock;
  for(let tile=35;tile>=0;tile--){
   const event={entity:2000+tile,npc:tile===7?bingo.safeNpc:bingo.unsafeNpc,x:word(10000+600*(tile%6)),y:word(20000+600*Math.floor(tile/6)),z:word(100)};
   clock++;
   replay.bingoTileSpawn(event,start+tile);
   replay.bingoTileSpawn(event,start+tile); // duplicate delivery
  }
  assert.equal(replay.bingoBoard()?.safe,7,difficulty+' reordered second round');
  assert.equal(replay.bingoStatus()?.validated,36);
  replay.mapLoaded({map:20},++clock);
  assert.equal(replay.bingoStatus(),null,'Diagnostics must not remain on another map');
  assert.equal(replay.bingoBoard(),null);
  // No board from tiles alone when encounter identity is missing.
  replay.mapLoaded({map:info.map},++clock);
  for(let tile=0;tile<36;tile++){
   replay.bingoTileSpawn({entity:3000+tile,npc:tile===20?bingo.safeNpc:bingo.unsafeNpc,x:word(10000+600*(tile%6)),y:word(20000+600*Math.floor(tile/6)),z:word(100)},++clock);
  }
  assert.equal(replay.bingoBoard(),null,difficulty+' require encounter');
  assert.equal(replay.bingoStatus()?.cached,36);
  replay.npcSpawn({entity:102,npc:info.npc},++clock);
  assert.equal(replay.bingoBoard()?.safe,20,difficulty+' late encounter recovery');
 }
 console.log('PASS decoded Ludra replays: three difficulties, duplicate/reordered second round, late encounter, independent grid preference and map reset.');
 console.log('Raid content expansion: '+(d.calls.length-initial)+' scoped triggers, '+Object.keys(d.contentKinds).length+' additional maps; content gate tests passed.');
}
