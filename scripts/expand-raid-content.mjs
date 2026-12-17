import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import vm from 'node:vm';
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
function actionableEntries(){
 const entries=[];
 for(const e of source.entries){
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
 return entries;
}
// These variants share mechanic IDs, not a verified stage-to-direction mapping.
// Show the known mechanic identity rather than an unsafe direction or quote.
const templeMechanics=new Map([
 [1803570,'Storm phase — updraft mechanic'],[1803571,'Moving storm phase'],
 [1803600,'Soul-chain mechanic'],[1803610,'Rotating wall and souls'],
 [1803655,'Danger zone and trapped allies'],[1804640,'Bubble rescue mechanic'],
 [1804660,'Safe-circle sequence'],[1804680,'Water-wall mechanic'],
 [1804850,'Incoming waves'],[1804853,'Incoming waves'],
 [1804880,'Rotating wall mechanic'],[1804890,'Blue-stone cover mechanic'],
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
 const candidates=activeEntries.filter(season2Temple);
 function scopeTempleCall(call,e){
  call.allowedMaps=[...templeFamily];
  // The fixed mechanic renderer ignores dialogue-only entries, so supply a real display string.
  if(!d.texts[call.act]?.en?.trim())call.act=addText({en:e.action});
  const mechanic=templeMechanics.get(Number(e.call.id));
  assert(mechanic,'Missing Temple mechanic label: '+e.call.id);
  call.templeFallback=addText({en:mechanic});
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
  if(!temple&&!newFire&&(oldBosses.has(e.boss)||oldGroups.has(e.group)||used.has(c.k+'|'+c.id)))continue;
  if(newFire&&(oldBosses.has(e.boss)||used.has(c.k+'|'+c.id)||d.calls.some(x=>x.b===e.boss&&x.t===c.t&&Number(x.id)===Number(c.id))))continue;
  if(newFire&&oldGroups.has(e.group)&&!c.allowedMaps.every(id=>d.groups[e.group].maps?.includes(id)))continue;
  if(!Array.isArray(c.allowedMaps)||!c.allowedMaps.length||c.allowedMaps.some(id=>!g.maps.includes(id)||!source.mapKinds[id]))continue;
  if(!d.groups[e.group])d.groups[e.group]={n:g.n==null?addText({en:e.group==='c:Other'?'Nightmare':'Additional expedition'}):remap(g.n),kind:'expanded',maps:g.maps};
  if(!d.bosses[e.boss])d.bosses[e.boss]={...b,n:remap(b.n)};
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
 assert(d.calls.length>initial,'No verified callouts added');
 assert(d.calls.every(c=>!isRetired(c)),'Retired reactor call restored');
 assert([...retiredBosses].every(k=>!Object.hasOwn(d.bosses,k)),'Retired reactor boss restored');
 assert.deepEqual(d.calls.slice(0,initial).map(c=>JSON.stringify(c)),baselineCalls.map((c,i)=>intentionallyScopedCalls.get(i)??c),'Unrelated existing release callouts changed');
 for(const [k,v] of baselineBosses)assert.equal(JSON.stringify(d.bosses[k]),intentionallyExtendedBosses.get(k)??v,'Existing boss changed: '+k);
 for(const [k,v] of baselineGroups)assert.equal(JSON.stringify(d.groups[k]),intentionallyExtendedGroups.get(k)??v,'Existing content group changed: '+k);
 // Reject any prefixed dialogue accidentally imported as a live action.
 for(const c of d.calls)assert(!dialogueText(d.texts[c.act]?.en),'Dialogue used as an action: '+c.k);
 write('bosses.js',file.split(prefix)[0]+prefix+JSON.stringify(d)+';\n');
 let logic=read('logic.js');
 logic=replace(logic,'return mapGroups.get(map)?.kind ||','return root.BOSS_CALLOUTS?.contentKinds?.[map] || mapGroups.get(map)?.kind ||');
 logic=replace(logic,'  function mapKind(map) {',`  const CONTENT_LABELS={sanctuary:'Sanctuary / Raid','event-raid':'Event Raid',transcendence:'Transcendence',exploration:'Expedition / Exploration',conquest:'Conquest',nightmare:'Nightmare',field:'Open-world bosses',abyss:'Abyss bosses'};
  const voiceKinds=new Set(['sanctuary','event-raid','transcendence']);
  function contentMode(map,p){
    const k=map>=20&&map<=23?'abyss':mapKind(map);
    const v=p?.contentModes?.[k];
    if(v==='off')return 'off';
    // New Season 2 Temple warnings are text-only until Global mechanic validation.
    if(map>=610010&&map<=610019)return 'text';
    if(voiceKinds.has(k))return v==='text'?'text':'both';
    return Object.hasOwn(CONTENT_LABELS,k)?'text':'off';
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
        const big=own(c)||T(c.templeFallback);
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
 logic=replace(logic,'root.BossLogic = { create, callEnabled, mapKind };','root.BossLogic = { create, callEnabled, mapKind, contentMode, CONTENT_LABELS };');
 write('logic.js',logic);
 let plugin=read('plugin.js');
 plugin=replace(plugin,'enabled: true, widget: true, tts: true, bingoGrid: true,','enabled: true, widget: true, tts: true, bingoGrid: true, contentModes: {},');
 plugin=replace(plugin,'  for(const k of ["volume","bgOpacity"])','  prefs.contentModes=Object.fromEntries(Object.entries(prefs.contentModes&&typeof prefs.contentModes==="object"?prefs.contentModes:{}).filter(([k,v])=>Object.hasOwn(BossLogic.CONTENT_LABELS,k)&&["off","text","both"].includes(v)));\n  for(const k of ["volume","bgOpacity"])');
 plugin=replace(plugin,'function say(text, prio = "high", valid, test = false) {','function say(text, prio = "high", valid, test = false) {\n  if (!test && engine.currentMap() && BossLogic.contentMode(engine.currentMap(),prefs)!=="both") return;');
 plugin=replace(plugin,'function warmVoice() {','function warmVoice() {\n  if (BossLogic.contentMode(engine.currentMap(),prefs)!=="both") return;');
 // Wave beeps are sound as well: gate at the engine hook, independent of voice volume.
 const hook=/(\b beep:\s*|\bbeep:\s*)beep\b/;
 if(hook.test(plugin))plugin=plugin.replace(hook,'$1()=>{if(BossLogic.contentMode(engine.currentMap(),prefs)==="both")beep()}');
 else if(/function beep\(\) \{/.test(plugin))plugin=plugin.replace('function beep() {','function beep() {\n  if(BossLogic.contentMode(engine.currentMap(),prefs)!=="both")return;');
 else throw Error('Raid beep anchor missing');
 plugin=replace(plugin,'  const map = engine.currentMap();\n  const kind = BossLogic.mapKind(map);',`  renderContentModes();
  const map = engine.currentMap();
  const kind = map>=20&&map<=23?'abyss':BossLogic.mapKind(map);`);
 const status=/  const reason = !prefs\.enabled \? "Callouts disabled"[\s\S]*?unsupported instance \(Expedition, Conquest or other\)";/;
 if(!status.test(plugin))throw Error('Raid status anchor missing');
 plugin=plugin.replace(status,'  const mode=BossLogic.contentMode(map,prefs);\n  const reason=(!prefs.enabled?"Callouts disabled":!map?"Waiting for map load":mode==="off"?"Callouts disabled for this content":engine.acceptsCombat()?"Active — "+(BossLogic.CONTENT_LABELS[kind]||kind)+" · "+(mode==="both"?"Text + voice":"Text only"):"No verified mechanics for this map")+(map&&(kind==="transcendence"||!engine.acceptsCombat())?" · Map "+map:"");');
 const ui=`function renderContentModes(){
   const anchor=$(".mapStatus");if(!anchor)return;
   let section=document.getElementById("raid-content-modes");
   if(!section){
    section=document.createElement("details");section.id="raid-content-modes";
    const heading=document.createElement("summary");heading.textContent="Content preferences";section.append(heading);
    const hint=document.createElement("p");hint.textContent="Choose which activities show warnings. Only supported raids have voice options. Unsupported maps stay silent.";section.append(hint);
    const grid=document.createElement("div");grid.className="compact-settings";section.append(grid);
    for(const [key,label] of Object.entries(BossLogic.CONTENT_LABELS)){
     const row=document.createElement("label"),caption=document.createElement("span"),select=document.createElement("select");
     row.className="field";caption.textContent=label;select.dataset.contentKind=key;select.setAttribute("aria-label",label);
     const voice=["sanctuary","event-raid","transcendence"].includes(key);
     for(const [value,text] of [["off","Off"],["text","Text only"],...(voice?[["both","Text + voice"]]:[])]){
      const option=document.createElement("option");option.value=value;option.textContent=text;select.append(option);
     }
     select.addEventListener("change",()=>{
      prefs.contentModes={...(prefs.contentModes||{}),[key]:select.value};
      stopVoice();engine.clear(Date.now(),{preserveMap:true});engine.settingsChanged();save();showMapStatus();void placeWidget();void syncBingoWidget();scheduleTick();
     });row.append(caption,select);grid.append(row);
    }
    anchor.before(section);
   }
   for(const select of section.querySelectorAll("select[data-content-kind]")){
    const key=select.dataset.contentKind,voice=["sanctuary","event-raid","transcendence"].includes(key);
    const v=prefs.contentModes?.[key];select.value=v==="off"?"off":voice&&v!=="text"?"both":"text";select.disabled=!prefs.enabled;
   }
 }
 `;
 plugin=replace(plugin,'function showMapStatus() {',ui+'function showMapStatus() {');
 write('plugin.js',plugin);
 // Exercise the actual generated runtime, including exact map scopes, category
 // disable and text-only behavior, without needing a running game.
 const ctx=vm.createContext({console,setTimeout,clearTimeout});ctx.window=ctx;
 for(const f of ['bosses.js','actions.js','bingo-board.js','mechanic-catalog.js','logic.js'])vm.runInContext(read(f),ctx);
 let prefs={enabled:true,contentModes:{},fixedCalls:{},offBoss:{},offCall:{},waves:{}},now=100000;
 const engine=ctx.BossLogic.create(ctx.BOSS_CALLOUTS,{now:()=>now,prefs:()=>prefs,lang:()=>'en',show:()=>{},say:()=>{},beep:()=>{}});
 for(const [id,kind] of Object.entries(d.contentKinds)){
  engine.mapLoaded({map:Number(id)},++now);assert.equal(ctx.BossLogic.mapKind(Number(id)),kind);
  assert.equal(ctx.BossLogic.contentMode(Number(id),prefs),'text');assert.equal(engine.acceptsCombat(),true);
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
 const templeCalls=source.entries.filter(season2Temple);
 assert.equal(templeCalls.length,15);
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
  assert.equal(ctx.BossLogic.contentMode(map,{contentModes:{transcendence:'both'}}),'text');
  assert.equal(ctx.BossLogic.contentMode(map,{contentModes:{transcendence:'off'}}),'off');
  for(const e of templeCalls){
   let clock=300000,settings={enabled:true,contentModes:{},fixedCalls:{},offBoss:{},offCall:{},waves:{}},shown=[];
   const replay=ctx.BossLogic.create(ctx.BOSS_CALLOUTS,{now:()=>clock,prefs:()=>settings,lang:()=>'en',show:items=>{shown=items},say:()=>{},beep:()=>{}});
   const call=d.calls.find(c=>c.b===e.boss&&c.id===e.call.id&&c.t===e.call.t);
   const event={caster:101,skill:call.id};
   replay.mapLoaded({map},++clock);
   assert(replay.acceptsCombat(),'Temple map rejected: '+map);
   replay[call.t](event,++clock);
   const expected=d.texts[templeMaps.includes(map)?call.act:call.templeFallback].en;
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
  settings.enabled=true;replay.mapLoaded({map:20},++clock);assert.equal(replay.bingoBoard(),null,'Map change must clear the old board');
 }
 console.log('PASS decoded Ludra tile replay for all three difficulties, independent grid preference and map reset.');
 console.log('Raid content expansion: '+(d.calls.length-initial)+' scoped triggers, '+Object.keys(d.contentKinds).length+' additional maps; content gate tests passed.');
}
