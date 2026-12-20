import fs from 'node:fs';
import path from 'node:path';
const root=path.resolve(process.argv[2]);
const read=(id,f)=>fs.readFileSync(path.join(root,id,f),'utf8');
const write=(id,f,s)=>fs.writeFileSync(path.join(root,id,f),s);
function rep(s,a,b){if(s.split(a).length!==2)throw Error('Missing or ambiguous anchor: '+a.slice(0,120));return s.replace(a,b)}
const objective='objective-tracker',raid='boss-telegraph';
let catalog=read(objective,'catalog.js');
const from=catalog.indexOf('{'),to=catalog.lastIndexOf('}');
const defs=JSON.parse(catalog.slice(from,to+1));
for(const [npc,name] of [[2600079,'Dimensional Core'],[2600151,'Dimensional Core · Upper Abyss'],[2600152,'Dimensional Core · Upper Abyss'],[2600153,'Dimensional Core · Upper Abyss']])if(!defs[npc])defs[npc]={name,type:'corridor'};
write(objective,'catalog.js',catalog.slice(0,from)+JSON.stringify(defs,null,2)+catalog.slice(to+1));
let s=read(objective,'plugin.js');
s=rep(s,'const types = ["corridor", "abyss"];','const types = ["corridor", "abyss", "dungeon"];');
s=rep(s,'types: Array.isArray(src.types) ? types.filter((type) => src.types.includes(type)) : types,','types: Array.isArray(src.types) ? types.filter(type => src.types.includes(type) || type === "dungeon" && src.localScopeVersion !== 1) : types,\n      localScopeVersion:1,');
s=rep(s,'feed: true, primary:', 'feed: false, primary:');
s=rep(s,'"overlay", "age", "locked", "autoBoss"];','"overlay", "age", "locked", "autoBoss", "feed"];');
s=rep(s,'const scope = inAbyss ? "Abyss" : "Paused outside Abyss";','const scope = inAbyss ? "Abyss" : [600081,600082,600083,620021,620022].includes(tracker.map) ? "Sanctuary" : "Outside supported zones";');
s=rep(s,'Waiting for active boss reports. You can also pin any objective.','Waiting for live boss HP. Enter the objective area and engage the boss.');
s=rep(s,'const discover = settings.autoBoss && settings.types.includes("abyss");','const discover = false; // cloud reports never auto-create objectives');
s=rep(s,'(!tracker.items.size && !settings.autoBoss) || feedActive','true /* local-only: never fetch community HP */');
s=rep(s,'if (allLocal && !(key === "boss" && discover)) {','if (allLocal) {');
const a=s.indexOf('  a2.on("bossHp", (data) => {'),b=s.indexOf('  a2.on("second",',a);
if(a<0||b<a)throw Error('old local feed handler not found');
s=s.slice(0,a)+[
'  const seenLocal = new Map();',
'  a2.on("companionObjectiveHp", (data) => {',
'    if (running === false || !Number.isSafeInteger(data?.map) || data.map !== tracker.map || !Array.isArray(data.rows) || data.rows.length > 32) return;',
'    const now=Date.now();let dirty=false;',
'    if (seenLocal.size && [...seenLocal.values()].some(x=>x.generation!==tracker.generation)) seenLocal.clear();',
'    // Process valid timestamps oldest-first so snapshots containing old and new attempts converge.',
'    const rows=[600081,600082,600083].includes(tracker.map)?data.rows.slice().sort((a,b)=>(Number.isSafeInteger(a?.at)?a.at:0)-(Number.isSafeInteger(b?.at)?b.at:0)||((a?.entity||0)-(b?.entity||0))):data.rows;',
'    // A same-name Abyss boss is not a single NPC instance. Only confirmed own direct hits select among ambiguous entities.',
'    const abyss=Objective.isAbyss(tracker.map),preferred=Number.isSafeInteger(data.preferred)?data.preferred:null;',
'    const groups=new Map(),blocked=new Set();',
'    const objectiveName=r=>String(r.name||tracker.definition(r.npc)?.name||"").trim().toLowerCase();',
'    if(abyss){',
'      for(const r of rows){',
'        if(!r||!Number.isSafeInteger(r.entity)||r.entity<=0||!Number.isSafeInteger(r.npc)||!Number.isSafeInteger(r.at)||r.at<tracker.since||r.at>now+3000||now-r.at>15000||!Number.isSafeInteger(r.hp)||r.hp<=0||!Number.isSafeInteger(r.max)||r.hp>r.max)continue;',
'        const name=objectiveName(r);if(!name)continue;',
'        if(!groups.has(name))groups.set(name,new Set());groups.get(name).add(r.entity);',
'      }',
'      for(const ids of groups.values())if(ids.size>1){',
'        for(const id of ids)if(id!==preferred||!ids.has(preferred)){',
'          const old=tracker.items.get(id);if(old&&(old.pinned||settings.primary===id))continue;',
'          blocked.add(id);if(old){tracker.items.delete(id);tracker.candidates.delete(id);dirty=true;}',
'        }',
'      }',
'      // Own-hit target is considered first, even when the snapshot order changes.',
'      if(preferred!==null)rows.sort((a,b)=>Number(b?.entity===preferred)-Number(a?.entity===preferred));',
'    }',
'    for(const row of rows){',
'      if(!row||typeof row!=="object")continue;',
'      const {entity,npc,hp,max,at}=row;',
'      if(!Number.isSafeInteger(entity)||entity<=0||!Number.isSafeInteger(npc)||!Number.isSafeInteger(at)||at<tracker.since||at>now+3000||now-at>15000||',
'         !Number.isSafeInteger(hp)||hp<0||!Number.isSafeInteger(max)||max<=0||hp>max)continue;',
'      const inAbyss=Objective.isAbyss(tracker.map),inRaid=[600081,600082,600083,620021,620022].includes(tracker.map);',
'      let def=tracker.definition(npc);',
'      // A known but excluded NPC must not be reclassified as an unknown boss.',
'      if(!def&&!Object.hasOwn(CATALOG,npc)&&row.boss===true&&(inAbyss||inRaid)){',
'        const type=inAbyss?"abyss":"dungeon";',
'        if(settings.types.includes(type)&&typeof row.name==="string"&&row.name.trim())def={name:row.name.trim().slice(0,120),type,map:tracker.map};',
'      }',
'      if(!def)continue;',
'      const key=entity;',
'      if(dismissed.has(key)||blocked.has(key))continue;',
'      const prev=seenLocal.get(key);',
'      if(prev&&(at<prev.at||at===prev.at&&(prev.npc!==npc||tracker.items.has(key))))continue;',
'      if(prev&&prev.npc!==npc){dirty=tracker.items.delete(key)||dirty;tracker.candidates.delete(key);}',
'      const replacement=tracker.ludraReplacement(npc,key,hp,at,max);',
'      if(!replacement.accepted)continue;',
'      let item=tracker.items.get(key);',
'      if(replacement.previous!==null){',
'        const old=tracker.items.get(replacement.previous);',
'        if(old){',
'          tracker.items.delete(old.key);tracker.candidates.delete(old.key);',
'          item=tracker.track(key,{...def,approxMax:false},at,old.pinned);',
'          if(settings.primary===old.key){settings.primary=key;tracker.settings.primary=key;}',
'          dirty=true;',
'        }',
'      }',
'      // A manual pin receives local HP even when auto discovery is off.',
'      const matchingPin=!item&&tracker.findMatchingPin(def);',
'      if(!item&&(settings.autoBoss||matchingPin)&&hp>0){',
'        if(!matchingPin&&tracker.items.size>=settings.limit){',
'          const victim=[...tracker.items.values()].filter(x=>!x.pinned&&x.key!==settings.primary&&(!Objective.isLocalFresh(x,now)||abyss&&key===preferred)).sort((a,b)=>a.hpAt-b.hpAt)[0];',
'          if(victim){tracker.items.delete(victim.key);dirty=true;}else continue;',
'        }',
'        item=tracker.track(key,{...def,approxMax:false},at);',
'      }',
'      if(!item)continue;',
'      if(!seenLocal.has(key)&&seenLocal.size>=64)seenLocal.delete(seenLocal.keys().next().value);',
'      seenLocal.set(key,{at,npc,generation:tracker.generation});',
'      if(hp===0){tracker.defeat(item,at);dirty=true;continue;}',
'      if(item.diedAt){tracker.items.delete(key);item=tracker.track(key,{...def,approxMax:false},at,item.pinned);}',
'      if(item){item.def={...item.def,approxMax:false};tracker.sample(item,hp,max,at,"Local");lastOwnHp=Math.max(lastOwnHp||0,at);dirty=true;}',
'    }',
'    if(dirty)changed();',
'  });',
'' ].join('\n')+s.slice(b);
s=rep(s,'if (typeof row.key === "string") dismissed.add(row.key);','rememberDismissed(row.key);');
// A user-cleared set is independent of the rolling event history.
s=rep(s,'const dismissed = new Set();','const dismissed = new Set();\n  function rememberDismissed(key){if(dismissed.has(key))return;if(dismissed.size>=64)dismissed.delete(dismissed.values().next().value);dismissed.add(key); }');
s=rep(s,'for (const [key,def] of pins) if (def.type === "abyss") dismissed.add(`feed:${key}`); tracker.items.clear();','for(const key of tracker.items.keys())rememberDismissed(key); tracker.items.clear();');
s=rep(s,'Cleared; auto discovery resumes on map change or Refresh reports','Cleared; dismissed objectives stay hidden until the next map or Resume discovery');
s=rep(s,'lastManualRefresh = Date.now(); dismissed.clear();','lastManualRefresh = Date.now(); dismissed.clear();');
s=rep(s,'$("refresh-feed").addEventListener("click",','$("resume-discovery").addEventListener("click",()=>{dismissed.clear();lastDiscovery="";changed();});\n  $("refresh-feed").addEventListener("click",');
s=rep(s,'$("clear-all").disabled = !tracker.items.size;','$("clear-all").disabled = !tracker.items.size;\n      $("resume-discovery").disabled = !dismissed.size;');
s=rep(s,'if (tracker.items.size || previewUntil || viewSignature || settings.autoBoss && Objective.isAbyss(tracker.map))','if (tracker.items.size || previewUntil || viewSignature || settings.autoBoss && (Objective.isAbyss(tracker.map)||[600081,600082,600083,620021,620022].includes(tracker.map)))');
// The status and empty state describe the same location and discovery setting.
s=rep(s,'const scope = inAbyss ? "Abyss" : [600081,600082,600083,620021,620022].includes(tracker.map) ? "Sanctuary" : "Outside supported zones";',
 `const raid = [600081, 600082, 600083].includes(tracker.map);
      const sanctuary = [620021, 620022].includes(tracker.map);
      const scope = inAbyss ? "Abyss" : raid ? "Ludra" : sanctuary ? "Sanctuary" : "";
      const emptyHint = running === false ? "Start AION 2 to track objectives."
        : !tracker.map ? "Enter a map to start tracking."
        : !inAbyss && !raid && !sanctuary ? "Enter Abyss, Ludra or a supported Sanctuary raid."
        : !settings.autoBoss ? "Enable auto-discovery or open Manual tracking to pin an Abyss objective."
        : "Waiting for local HP updates from nearby objectives.";`);
s=rep(s,'tracker.map ? `${scope} · Map ${tracker.map}` : "Waiting for a map load"', 'scope ? `${scope} · Local HP · Map ${tracker.map}` : ""');
s=rep(s,'$("session-status").textContent = info;', 'if ($("session-status").textContent !== info) $("session-status").textContent = info;');
s=rep(s,'JSON.stringify([settings.primary, rows.map(presentation)])','JSON.stringify([settings.primary, rows.length ? null : emptyHint, rows.map(presentation)])');
s=rep(s,'        const content = document.createDocumentFragment();',`        const container = $("rows");
        const focused = container.contains(document.activeElement) ? document.activeElement : null;
        let replacement = null;
        const content = document.createDocumentFragment();`);
s=rep(s,'          tools.append(pinned, primary, dismiss);',`          for (const [button, action] of [[pinned, "pin"], [primary, "primary"], [dismiss, "dismiss"]]) {
            button.dataset.key = String(row.key);
            button.dataset.action = action;
            if (focused?.dataset.key === button.dataset.key && focused.dataset.action === action && !button.disabled) replacement = button;
          }
          tools.append(pinned, primary, dismiss);`);
s=rep(s,'settings.autoBoss ? "Waiting for live boss HP. Enter the objective area and engage the boss." : "Pin an Abyss boss or Corridor Core above."', 'emptyHint');
s=rep(s,'        $("rows").replaceChildren(content);',`        container.replaceChildren(content);
        if (focused) (replacement || container).focus({ preventScroll: true });`);
write(objective,'plugin.js',s);
s=read(objective,'logic.js');
s=rep(s,'    track(key, def, at, pinned = false) {','    findMatchingPin(def) {\n      return [...this.items.values()].find(other=>typeof other.key === "string" && !other.diedAt && sameReportedObjective(other.def,def));\n    }\n\n    track(key, def, at, pinned = false) {');
s=rep(s,'if (local?.hpAt && !item.diedAt && (isLocalFresh(item, now) || !item.hpAt || local.hpAt >= item.hpAt)) return local;','if (isLocalFresh(item,now)) return local || item;\n    if (local?.hpAt && !item.diedAt && (!item.hpAt || local.hpAt >= item.hpAt)) return local;');
s=rep(s,'    findMatchingPin(def) {',"    // Each catalogued Ludra boss is a single encounter slot per instance.\n    // Native snapshots may contain both the old and replacement entity for\n    // up to 15 seconds. Keep a bounded retirement barrier across snapshots.\n    ludraReplacement(npc,key,hp,at,max) {\n      const def=CATALOG[npc];\n      if(![600081,600082,600083].includes(this.map)||def?.map!==this.map||def.type!==\"dungeon\")return {accepted:true,previous:null};\n      if(!this.ludraSlots||this.ludraGeneration!==this.generation){\n        this.ludraSlots=new Map();this.ludraRetired=new Map();this.ludraGeneration=this.generation;\n      }\n      const active=this.ludraSlots.get(npc);\n      const retired=this.ludraRetired.get(key);\n      if(retired&&retired.npc===npc){\n        // An old cached sample cannot revive a retired card. A genuinely\n        // reused entity ID can begin a new full-HP attempt after the cache horizon.\n        if(at<=retired.at+15000||hp<=0||hp!==max)return {accepted:false,previous:null};\n        this.ludraRetired.delete(key);\n      }\n      if(!active){\n        if(hp>0)this.ludraSlots.set(npc,{key,at});\n        return {accepted:true,previous:null};\n      }\n      if(active.key===key){\n        if(at<active.at)return {accepted:false,previous:null};\n        active.at=at;return {accepted:true,previous:null};\n      }\n      if(hp<=0||at<active.at)return {accepted:false,previous:null};\n      if(this.ludraRetired.size>=64)this.ludraRetired.delete(this.ludraRetired.keys().next().value);\n      this.ludraRetired.set(active.key,{npc,at});\n      this.ludraSlots.set(npc,{key,at});\n      return {accepted:true,previous:active.key};\n    }\n\n    findMatchingPin(def) {");
write(objective,'logic.js',s);
// Lease test text to actual playback; keep live visual timings independent of speech.
s=read(raid,'logic.js');
s=rep(s,'w.say.forEach(s => s && hooks.say(s, "low"));\n      show({ key: "test", kind: "call", text: w.big, sub: w.sub, end: at + 1800, until: at + 1800, preview: true });\n      if (c.phase) previewPhase(c, 1800);',
'show({ key: "test", kind: "call", text: w.big, sub: w.sub, end: 0, until: at + 2500, preview: true });\n      w.say.forEach(s => s && hooks.say(s, "low", undefined, true));');
s=rep(s,'    return {\n      preview,','    function testLease(until) {\n      const item=items.find(x=>x.key==="test"&&x.preview);\n      if(!item)return;\n      item.until=Math.max(now()+100,until);hooks.show(items);\n    }\n    return {\n      canPreview,\n      testLease,\n      preview,');
write(raid,'logic.js',s);
s=read(raid,'plugin.js');
s=rep(s,'function say(text, prio = "high", valid) {','function say(text, prio = "high", valid, test = false) {');
// Preserve active speech at equal priority. Only urgent live cues may
// interrupt a lower-priority line when its remaining time is substantial.
s=rep(s,'let waiting = null;',`let waiting = null;
const voiceBacklog = [];
const VOICE_WAIT_LIMIT = 3;
function voiceFresh(cue) {
  return cue && (!cue.valid || cue.valid()) && Date.now()-cue.queuedAt <= 4500;
}
function queueVoice(cue) {
  const candidates=[waiting,...voiceBacklog,cue].filter(voiceFresh);
  const distinct=[];
  for(const item of candidates) {
    if(distinct.some(other=>other.text===item.text && other.test===item.test))continue;
    distinct.push(item);
  }
  distinct.sort((a,b)=>priorities[b.prio]-priorities[a.prio] || Number(a.test)-Number(b.test));
  waiting=distinct.shift()||null;
  voiceBacklog.splice(0,voiceBacklog.length,...distinct.slice(0,VOICE_WAIT_LIMIT-1));
}
function takeVoice() {
  const next=[waiting,...voiceBacklog].find(voiceFresh)||null;
  const rest=[waiting,...voiceBacklog].filter(cue=>cue!==next&&voiceFresh(cue));
  waiting=rest.shift()||null;
  voiceBacklog.splice(0,voiceBacklog.length,...rest);
  return next;
}`);
const oldVoiceQueue=`  if (playing && Date.now() > playing.until) stopPlaying();
  if (waiting?.valid && !waiting.valid()) waiting = null;
  if (prio === "urgent" || (prio === "high" && playing?.prio === "low")) {
    waiting = null;
    stopPlaying();
  }
  if (waiting && (prio === "low" || priorities[prio] < priorities[waiting.prio])) {
    if (!playing) playNext();
    return;
  }
  waiting = { text, clip, prio, valid };
  if (!playing) playNext();`;
s=rep(s,oldVoiceQueue,`  if (playing && Date.now() > playing.until) stopPlaying();
  if (playing?.text===text && playing.test===test) return;
  if (test && (playing&&!playing.test || waiting&&!waiting.test)) return;
  if (playing && !test && (playing.test || (prio==="urgent" && priorities[playing.prio]<priorities.urgent && playing.until-Date.now()>1800))) {
    stopPlaying();
  }
  queueVoice({text,clip,prio,valid,test,queuedAt:Date.now()});
  if (!playing) playNext();`);
s=rep(s,'  waiting = null;\n  deferredClip = null;\n  stopPlaying();','  waiting = null;\n  voiceBacklog.length=0;\n  deferredClip = null;\n  stopPlaying();');
s=rep(s,'  const next = waiting;\n  waiting = null;\n  if (!prefs.tts || !next || prefs.volume <= 0 || (next.valid && !next.valid())) return;','  if(playing)return;\n  const next = takeVoice();\n  if (!prefs.tts || !next || prefs.volume <= 0) return;');
s=rep(s,'if (key === "rate") say(MC.preview);','if (key === "rate" && engine.canPreview()) say(MC.preview,"low",()=>engine.canPreview(),true);');
s=rep(s,'els.volume.addEventListener("change", () => say(MC.preview));','els.volume.addEventListener("change", () => {if(engine.canPreview())say(MC.preview,"low",()=>engine.canPreview(),true);});');
s=rep(s,'const slot = { node: null, gain: null, webAudio: Boolean(next.clip), prio: next.prio, until: Date.now() + 5000 };','const slot = { node: null, gain: null, webAudio: Boolean(next.clip), prio: next.prio, text: next.text, test: next.test, until: Date.now() + 5000 };');
s=rep(s,'  playing = slot;\n  scheduleTick();','  playing = slot;\n  if(slot.test)engine.testLease(slot.until+650);\n  scheduleTick();');
s=rep(s,'    if (next.valid && !next.valid()) return complete(slot);','    if (!voiceFresh(next)) return complete(slot);');
s=rep(s,'  slot.until = Date.now() + 15_000;','  slot.until = Date.now() + 15_000;\n  if(slot.test)engine.testLease(slot.until+650);');
s=rep(s,'    slot.until = Date.now() + buffer.duration * 1000 + 1000;','    // The WSOLA buffer already includes the selected playback rate. Use its actual duration, not a second rate adjustment.\n    slot.until = Date.now() + buffer.duration * 1000 + 2000;\n    if(slot.test)engine.testLease(slot.until+650);');
s=rep(s,'  detachPlayback(slot);\n  playNext();','  detachPlayback(slot);\n  if(slot.test&&!waiting?.test)engine.testLease(Date.now()+650);\n  playNext();');
s=rep(s,'resetOverlayRetries();engine.test();scheduleTick();',`const status = $(".testStatus");
  if (!engine.canPreview()) {
    status.textContent = "A live mechanic is active. Try again when it ends.";
    return;
  }
  if (!prefs.enabled || (!prefs.tts && (!prefs.widget || !gameOpen))) {
    status.textContent = !prefs.enabled ? "Turn on live mechanic detection to run this test."
      : !gameOpen ? "Open AION 2 to see the callout overlay, or enable spoken callouts."
      : "Enable on-screen text or spoken callouts to run this test.";
    return;
  }
  status.textContent = gameOpen && prefs.widget ? "Playing a test callout." : "Playing a voice sample.";
  resetOverlayRetries();
  stopVoice();
  engine.test();
  scheduleTick();`);
write(raid,'plugin.js',s);
console.log('Objective live local samples and raid quick-test audio lifetime upgraded.');
