import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const source=JSON.parse(fs.readFileSync(new URL('./raid-content-reference.json',import.meta.url),'utf8'));
// Explicit user exclusion: this retired encounter is never eligible for recovery.
const retiredBosses=new Set(['central-abyss-fusion-reactor']);
const retiredSkillIds=new Set([1802550]);
const isRetired=c=>retiredBosses.has(c.b)||retiredSkillIds.has(Number(c.id));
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
 const templeMaps=[610010,610011];
 const season2Temple=e=>e.group===templeGroup&&e.call.allowedMaps?.length===2&&templeMaps.every(id=>e.call.allowedMaps.includes(id));
 const intentionallyScopedCalls=new Map();
 const intentionallyExtendedBosses=new Map();
 d.contentKinds={};
 for(const e of source.entries){
  const c=e.call,b=source.bosses[e.boss],g=source.groups[e.group],temple=season2Temple(e);
  if(retiredBosses.has(e.boss)||isRetired(c)||!g||!b)continue;
  // Only the explicit Temple update may reconcile an existing boss/group.
  if(!temple&&(oldBosses.has(e.boss)||oldGroups.has(e.group)||used.has(c.k+'|'+c.id)))continue;
  if(!Array.isArray(c.allowedMaps)||!c.allowedMaps.length||c.allowedMaps.some(id=>!g.maps.includes(id)||!source.mapKinds[id]))continue;
  if(!d.groups[e.group])d.groups[e.group]={n:g.n==null?addText({en:e.group==='c:Other'?'Nightmare':'Additional expedition'}):remap(g.n),kind:'expanded',maps:g.maps};
  if(!d.bosses[e.boss])d.bosses[e.boss]={...b,n:remap(b.n)};
  if(temple){
   // Existing archive entries can already contain the same boss or trigger.
   // Preserve their keys, metadata and instructions, but explicitly scope
   // matching triggers to the two currently supported Temple stages.
   const existingBoss=d.bosses[e.boss],actualGroup=d.groups[existingBoss.g];
   assert(actualGroup&&templeMaps.every(id=>actualGroup.maps.includes(id)), 'Temple boss group does not cover supported stages: '+e.boss);
   if(!Array.isArray(existingBoss.s)||!existingBoss.s.includes(c.id)){
    existingBoss.s=[...new Set([...(existingBoss.s||[]),c.id])];
    if(oldBosses.has(e.boss))intentionallyExtendedBosses.set(e.boss,JSON.stringify(existingBoss));
   }
   const matching=d.calls.map((call,index)=>({call,index})).filter(({call})=>call.b===e.boss&&call.t===c.t&&Number(call.id)===Number(c.id));
   if(matching.length){
    for(const {call,index} of matching){
     // Scope only exact matching Temple events; leave other legacy triggers untouched.
     call.allowedMaps=[...templeMaps];
     if(index<initial)intentionallyScopedCalls.set(index,JSON.stringify(call));
    }
    for(const id of templeMaps)d.contentKinds[id]='transcendence';
    continue;
   }
  }
  const copy={...c,act:addText({en:e.action})};
  for(const k of ['line','n'])if(c[k]!=null)copy[k]=remap(c[k]);
  if(c.phase)copy.phase={...c.phase,label:remap(c.phase.label),n:remap(c.phase.n)};
  d.calls.push(copy);used.add(c.k+'|'+c.id);
  for(const id of c.allowedMaps)d.contentKinds[id]=source.mapKinds[id];
 }
 assert(d.calls.length>initial,'No verified callouts added');
 assert(d.calls.every(c=>!isRetired(c)),'Retired reactor call restored');
 assert([...retiredBosses].every(k=>!Object.hasOwn(d.bosses,k)),'Retired reactor boss restored');
 assert.deepEqual(d.calls.slice(0,initial).map(c=>JSON.stringify(c)),baselineCalls.map((c,i)=>intentionallyScopedCalls.get(i)??c),'Unrelated existing release callouts changed');
 for(const [k,v] of baselineBosses)assert.equal(JSON.stringify(d.bosses[k]),intentionallyExtendedBosses.get(k)??v,'Existing boss changed: '+k);
 for(const [k,v] of baselineGroups)assert.equal(JSON.stringify(d.groups[k]),v,'Existing content group changed: '+k);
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
    if(map===610010||map===610011)return 'text';
    if(voiceKinds.has(k))return v==='text'?'text':'both';
    return Object.hasOwn(CONTENT_LABELS,k)?'text':'off';
  }
  function mapKind(map) {`);
 logic=replace(logic,'return prefs().enabled !== false && mapGroups.has(sceneMap);','return prefs().enabled !== false && mapGroups.has(sceneMap) && contentMode(sceneMap,prefs()) !== "off";');
 logic=replace(logic,'return acceptsCombat() && bossInMap(c.b) &&','return acceptsCombat() && bossInMap(c.b) && (!c.allowedMaps || c.allowedMaps.includes(sceneMap)) &&');
 logic=logic.replaceAll('filter(c => bossInMap(c.b))','filter(c => bossInMap(c.b) && (!c.allowedMaps || c.allowedMaps.includes(sceneMap)))');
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
 plugin=plugin.replace(status,'  const mode=BossLogic.contentMode(map,prefs);\n  const reason=!prefs.enabled?"Callouts disabled":!map?"Waiting for map load":mode==="off"?"Callouts disabled for this content":engine.acceptsCombat()?"Active — "+(BossLogic.CONTENT_LABELS[kind]||kind)+" · "+(mode==="both"?"Text + voice":"Text only"):"No verified mechanics for this map";');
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
 const templeCalls=source.entries.filter(e=>e.group==='d:STR_Map_SunkenTemple');
 assert.equal(templeCalls.length,15);
 for(const e of templeCalls){
  assert.deepEqual(e.call.allowedMaps,[610010,610011]);
  assert(d.calls.some(c=>c.b===e.boss&&c.id===e.call.id&&c.t===e.call.t&&c.allowedMaps?.includes(610010)&&c.allowedMaps?.includes(610011)), 'Missing staged Temple warning: '+e.call.id);
 }
 for(const map of [610010,610011]){
  engine.mapLoaded({map},++now);assert.equal(ctx.BossLogic.mapKind(map),'transcendence');
  assert.equal(ctx.BossLogic.contentMode(map,{contentModes:{transcendence:'both'}}),'text');
  assert.equal(ctx.BossLogic.contentMode(map,{contentModes:{transcendence:'off'}}),'off');
  assert(engine.acceptsCombat());
 }
 assert(templeCalls.every(e=>!e.call.allowedMaps.includes(610012)&&!e.call.allowedMaps.includes(610013)));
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
