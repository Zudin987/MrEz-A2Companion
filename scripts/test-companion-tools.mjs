import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {runtimeSkillFiles} from './skill-icon-index.mjs';

const bundle = path.resolve(process.argv[2]);
const read = (id, name) => fs.readFileSync(path.join(bundle, id, name), 'utf8');
for (const id of ['event-timers', 'performance-monitor', 'dps-meter', 'combat-pulse']) {
 const manifest = JSON.parse(read(id, 'manifest.json'));
 assert.equal(manifest.id, id);
 for (const name of fs.readdirSync(path.join(bundle, id)).filter(name => name.endsWith('.js'))) {
  new vm.Script(read(id, name), {filename:name});
 }
}
const script = ['catalog.js','timer-logic.js'].map(name=>read('event-timers',name)).join('\n');
const {events, bosses, logic} = vm.runInNewContext(script+'\n;({events:EVENTS,bosses:BOSSES,logic:TimerLogic})');
const time = value => Date.parse(value);
const zone = logic.timezone(1506);
assert.equal(zone,'Asia/Seoul');
assert.equal(logic.timezone(1304),'Europe/Berlin');
assert.equal(logic.timezone(0), null);
const shugo = events.find(event => event.id === 'festival-elyos');
assert.equal(logic.nextOf(shugo,zone,time('2026-12-11T01:54:00Z')).at,time('2026-12-11T02:00:00Z'));
const reset = events.find(event => event.id === 'daily');
assert.equal(logic.nextOf(reset,null,time('2026-12-11T06:59:00Z')).at,time('2026-12-11T07:00:00Z'));
assert.equal(logic.nextOf(reset,null,time('2026-12-11T07:00:03Z')).at,time('2026-12-11T07:00:00Z'));
assert(!events.some(event=>event.id === 'boss-king'),'Argo needs a map observation');
assert(bosses.some(boss=>boss.id === 'field:2001'));
const now = time('2026-12-11T01:55:00Z');
const local = logic.observation({state:'dead',reportedAt:now/1000,nextSpawn:now/1000+120},now);
const shared = logic.observation({state:'up',reportedAt:now/1000+1},now);
assert.equal(logic.worldBoss(local,shared,now,true).at, now+120_000);
assert.equal(logic.worldBoss(local,null,now+121_000,true).label,'Due');
assert.equal(logic.worldBoss(local,shared,now+60_000,true).label,'Last seen alive');
assert.equal(logic.worldBoss(null,null,now,true).label,'Unknown');
assert.equal(logic.worldBoss(logic.observation({state:'dead',reportedAt:now/1000,nextSpawn:0},now),null,now,true).label,'No spawn time');
assert.equal(logic.countdown(now+59_850,now),'1m 00s');
assert.equal(logic.countdownDeadline({at:now+60000},true,now),now+60000);
assert.equal(logic.countdownDeadline({at:now-30000,end:now+90000,active:true},false,now),now+90000);
assert.equal(logic.countdownDeadline({at:now-30000,active:true},true,now),Infinity);
console.log('PASS new companion tools, regional time, UTC resets, local priority and overdue field boss states.');
{
 const middle=events.find(e=>e.id==="artifact"), nahma=events.find(e=>e.id==="boss-nahma"), outland=events.find(e=>e.id==="abyss-outland"), post=events.find(e=>e.id==="boss-post-siege");
 const group=[...events,...bosses].filter(e=>e.fixedBoss);
 assert.equal(group.length,4);assert.equal(post.members.length,6);assert.equal(nahma.members.length,2);assert.equal(middle.members.length,2);
 for(const e of group){assert.equal(e.minutes,3);assert(!e.serverStartOffsetMinutes&&!e.regionalStartOffsetMinutes);}
 assert.equal(outland.minutes,20);assert.equal(outland.scheduledWindowMinutes,20);
 assert.deepEqual(Array.from(outland.starts),[670,700,730,760,790,820,1210,1240,1270,1300,1330,1360,1390,1420]);
 const start=(e,server,from)=>new Date(logic.nextOf(e,logic.timezone(server),time(from),server).at).toISOString();
 assert.equal(start(middle,1506,"2026-12-31T00:00:00Z"),"2026-12-31T12:00:00.000Z"); // 20:00 MYT
 assert.equal(start(middle,1507,"2026-12-31T00:00:00Z"),"2026-12-31T12:00:00.000Z");
 assert.equal(start(middle,1306,"2026-12-31T00:00:00Z"),"2026-12-31T20:00:00.000Z");
 assert.equal(start(middle,1106,"2026-12-31T00:00:00Z"),"2027-01-01T02:00:00.000Z");
 assert.equal(start(middle,1206,"2026-12-31T00:00:00Z"),"2027-01-01T05:00:00.000Z");
 assert.equal(start(middle,1406,"2026-12-31T00:00:00Z"),"2027-01-01T00:00:00.000Z");
 assert.equal(start(middle,1306,"2027-07-01T00:00:00Z"),"2027-07-01T19:00:00.000Z"); // summer DST
 assert.equal(start(middle,1106,"2027-07-01T00:00:00Z"),"2027-07-02T01:00:00.000Z");
 assert.equal(start(nahma,1506,"2027-01-01T00:00:00Z"),"2027-01-01T12:00:00.000Z");
 assert.equal(start(outland,1506,"2026-12-31T00:00:00Z"),"2026-12-31T02:10:00.000Z"); // 10:10 MYT
 assert.equal(start(outland,1506,"2026-12-31T05:00:00Z"),"2026-12-31T11:10:00.000Z"); // break
 assert.equal(start(outland,1506,"2026-12-31T15:00:00Z"),"2027-01-01T02:10:00.000Z");
 assert.deepEqual(Array.from(post.days),[4,6]);assert.equal(start(post,1506,"2026-12-31T00:00:00Z"),"2026-12-31T12:30:00.000Z");
 const old=events.find(e=>e.id==="artifact");assert.equal(start(old,1506,"2026-12-31T00:00:00Z"),"2026-12-31T12:00:00.000Z");
 // Same regional server clock for the shared schedule; both factions and DST.
 for(const server of [1106,1206,1306,1406,1505,1506,2506]){
  for(const day of ["2026-12-31","2027-07-01"]){
   const from=time(day+"T00:00:00Z");
   const z=logic.timezone(server);
   for(const e of group){
    const spawn=logic.nextOf(e,z,from,server).at;
    assert.equal(logic.fixedBossState(logic.nextOf(e,z,spawn-1,server),spawn-1).active,false);
    const active=logic.fixedBossState(logic.nextOf(e,z,spawn,server),spawn);
    assert.equal(active.label,"");assert.equal(active.end,spawn+180000);
    assert(logic.showReminder(active,spawn));
    assert.equal(logic.fixedBossState(logic.nextOf(e,z,spawn+179999,server),spawn+179999).active,true);
    const ended=logic.fixedBossState(logic.nextOf(e,z,spawn+180000,server),spawn+180000);
    assert.equal(ended.active,false);assert(ended.at>spawn);assert(!logic.showReminder(ended,spawn+180000));
   }
  }
 }
 const opening=time("2026-12-31T02:10:00Z"),active=logic.nextOf(outland,zone,opening+60000,1506);
 assert.equal(active.end,opening+20*60000);assert.equal(logic.outlandState(active,opening+60000).active,true);
 assert.equal(logic.outlandState(logic.nextOf(outland,zone,active.end,1506),active.end).active,false);
 console.log("PASS Dec 30 Global schedule, all regional clocks, DST, Outland windows and uniform regional baseline");
}

{
 const source=read("event-timers","plugin.js"),start=source.indexOf("const fired = new Map(), snoozed"),end=source.indexOf("const feedback",start);
 assert(start>=0&&end>start);
 let at=1000;
 const control=vm.runInNewContext(source.slice(start,end)+";({snoozed,snoozeRemaining})",{clock:()=>at});
 control.snoozed.set("one",at+15*60000);
 assert.equal(control.snoozeRemaining("one"),900000);assert.equal(control.snoozeRemaining("two"),0);
 at+=900000;assert.equal(control.snoozeRemaining("one"),0);assert.equal(control.snoozed.size,0);
 assert(source.includes("if(snoozeRemaining(item.id,now))continue;"),"snoozed alert phases must not be delivered");
 console.log("PASS individual timer snooze expiry and event isolation");
}
const art=vm.runInNewContext(read("event-timers","event-art.js")+"\nEventArt");assert.equal(art.category(events.find(e=>e.id==="artifact")),"abyss");assert.equal(art.category(events.find(e=>e.id==="abyss-outland")),"general");assert.equal(art.icon(events.find(e=>e.id==="abyss-outland"),true),"Abyss_Outland.png");assert(logic.presetPins("minmax-elyos",events,art.category).includes("abyss-outland"));assert(!logic.presetPins("elyos",events,art.category).includes("abyss-outland"));assert.equal(art.icon(events.find(e=>e.id==="artifact"),false),"Artifact_Siege.png");assert.equal(art.category({id:"field:101002",side:"elyos"}),"elyos");assert.equal(art.category({id:"field:111001",side:"asmodian"}),"asmodian");assert.equal(art.category({id:"field:2001"}),"abyss");assert.equal(art.category({id:"festival-elyos"}),"general");assert.equal(art.icon({id:"festival-elyos"},true),"Shugo_Festival_Active.png");

for(const id of ['boss-telegraph','heal-alert','objective-tracker','black-cloud-cards','hidden-cube-radar','event-timers','performance-monitor','dps-meter','combat-pulse'])assert.match(read(id,'companion-build.sha256').trim(),/^[a-f0-9]{64}$/);

// Validate the final packaged raid runtime, not the earlier pre-expansion stage.
{
 const id='boss-telegraph',dir=path.join(bundle,id);
 const voice=vm.createContext({});voice.window=voice;vm.runInContext(read(id,'voice-packs.js'),voice);
 const packs=voice.BOSS_VOICE_PACKS;
 const preview='Collect only your assigned color orbs.';
 const catalog=vm.createContext({});catalog.window=catalog;
 vm.runInContext(read(id,'mechanic-catalog.js'),catalog);
 assert.equal(catalog.MechanicCatalog.preview,preview,'All voice previews must use the shared audition line');
 const voiceManifest=JSON.parse(read(id,'voice-manifest.json'));
 assert.equal(voiceManifest.schema,1);assert.equal(voiceManifest.count,voiceManifest.generated+voiceManifest.retained.length);assert.match(voiceManifest.catalogSha256,/^[a-f0-9]{64}$/);
 assert.deepEqual(Object.keys(packs),['yandere','demon-lord','sleepy-guardian','huss-huss-huss']);
 assert.deepEqual(Object.keys(packs),voiceManifest.packs);
 assert.equal(voiceManifest.count,300);
 assert.equal(voiceManifest.generated,300);
 assert.deepEqual(voiceManifest.retained,[]);
 assert.equal(packs.yandere.label,'Playful');
 assert(read(id,'index.html').includes('<b>Playful</b>'));
 assert(!read(id,'index.html').includes('<b>Yandere</b>'));
 assert.deepEqual(packs['demon-lord'].clips,packs.yandere.clips);
 for(const phrase of ['Stack up. Jump.','Target red pillar.','Target blue pillar.','Catch blue orbs, Block red','Break the tethered orbs to free your ally.'])assert.match(packs.yandere.clips[phrase]||'',/^\d{3}$/,'Missing new mechanic phrase '+phrase);
 assert.equal(packs['sleepy-guardian'].label,'Sleepy Guardian');
 assert.equal(packs['huss-huss-huss'].label,'Huss Huss Huss');
 assert.deepEqual(packs['huss-huss-huss'].clips,packs.yandere.clips);
 assert.deepEqual(packs['sleepy-guardian'].clips,packs.yandere.clips);
 assert(read(id,'voice-loader.js').includes('yandere|demon-lord|sleepy-guardian|huss-huss-huss'));
 assert.deepEqual(fs.readdirSync(path.join(dir,'clips')).sort(),['demon-lord','huss-huss-huss','sleepy-guardian','yandere']);
 for(const [key,pack] of Object.entries(packs)){
  assert.match(pack.clips[preview]||'',/^\d{3}$/,'Missing audition clip for '+key);
  assert(fs.existsSync(path.join(dir,'clips',key,pack.clips[preview]+'.js')),'Missing audition audio for '+key);
  assert.equal(pack.clips['Rotating attack'],'300');
  assert.equal(pack.clips['Rotating attack reverses'],'290');
  assert.equal(pack.clips['Rotating attack — watch for reversal'],'291');
  assert.equal(pack.clips['Five-wave mechanic'],'284');
  assert.equal(Object.keys(pack.clips).length,voiceManifest.count);
  assert.equal(new Set(Object.values(pack.clips)).size,voiceManifest.count);
  for(const {text,id} of voiceManifest.retained)assert.equal(pack.clips[text],id);
  assert.equal(fs.readdirSync(path.join(dir,'clips',key)).length,voiceManifest.count);
  for(const clip of Object.values(pack.clips))assert(fs.existsSync(path.join(dir,'clips',key,clip+'.js')));
 }
 assert(!/tsundere|anime-butler/.test(read(id,'voice-loader.js')));
 console.log('PASS final packaged '+(voiceManifest.count*voiceManifest.packs.length)+' offline clips in four packs.');
 // Exercise the actual packaged speech admission logic, independently of OS audio.
 const speech=read(id,'plugin.js');
 // Decode the same bytes on both the native and legacy WebView2 paths.
 const decodeStart=speech.indexOf('function decodeVoiceBytes('),decodeEnd=speech.indexOf('function clipBuffer(',decodeStart);
 assert(decodeStart>=0&&decodeEnd>decodeStart);
 const encoded=Buffer.from([0,1,127,128,255]).toString('base64');
 const decodeSource=speech.slice(decodeStart,decodeEnd)+'\n decodeVoiceBytes(input)';
 const fromBase64=clip=>Uint8Array.from(Buffer.from(clip,'base64'));
 const nativeBytes=vm.runInNewContext(decodeSource,{input:encoded,Uint8Array:{fromBase64}});
 const fallbackBytes=vm.runInNewContext(decodeSource,{input:encoded,atob:clip=>Buffer.from(clip,'base64').toString('latin1')});
 assert.deepEqual(Array.from(nativeBytes),[0,1,127,128,255]);
 assert.deepEqual(Array.from(fallbackBytes),Array.from(nativeBytes));
 const detachStart=speech.indexOf('function detachPlayback('),detachEnd=speech.indexOf('function stopVoice(',detachStart);
 assert(detachStart>=0&&detachEnd>detachStart);
 const disposal=vm.runInNewContext(speech.slice(detachStart,detachEnd)+`
  const actions=[];
  let playing={node:{onended:()=>{},disconnect(){actions.push('node-disconnect')},stop(){actions.push('stop')}},gain:{disconnect(){actions.push('gain-disconnect')}},utterance:{onstart:()=>{},onend:()=>{},onerror:()=>{}}};
  const synth={cancel(){actions.push('cancel')}};
  const slot=playing; const utterance=slot.utterance; const node=slot.node;
  stopPlaying();
  ({actions,cleared:playing===null&&slot.node===null&&slot.gain===null&&slot.utterance===null&&node.onended===null&&utterance.onend===null});
 `);
 assert(disposal.cleared);
 assert.deepEqual(Array.from(disposal.actions),['node-disconnect','gain-disconnect','stop','cancel']);
 console.log('PASS voice byte decoding parity and playback disposal.');

 assert(speech.includes('if (text === "Catch blue orbs. Block red.") text = "Catch blue orbs, Block red";'),'Ludra punctuation variant must use the regenerated clip');
 assert(speech.includes('stopVoice(); say(MC.preview, "low",()=>engine.canPreview(),true);'),'Play selected voice must use the shared catalogue phrase');
 assert(speech.includes('[clipId(MC.preview), clipId("Dodge."), clipId("Breath swipe. Dodge.")]'),'Warm the audition clip first');
 const begin=speech.indexOf('const priorities ='),end=speech.indexOf('// The built-in voice',begin);
 assert(begin>=0&&end>begin);
 let now=10000,stops=0;
 const voiceQueue=vm.runInNewContext(speech.slice(begin,end)+`
  function stopPlaying(){stops();playing=null;}
  function playNext(){const cue=takeVoice();if(cue)playing={...cue,until:Date.now()+3000};}
  returnValue={say,active:()=>playing?.text,finish:()=>{playing=null;playNext();},queued:()=>[waiting,...voiceBacklog].filter(Boolean).map(c=>c.text)};
 `,{Date:{now:()=>now},prefs:{tts:true,volume:1},engine:{currentMap:()=>1},BossLogic:{contentMode:()=>"both"},builtIn:()=>true,clipId:x=>x,canUseSystemVoice:()=>true,stops:()=>stops++,returnValue:null});
 // vm returns the assignment expression; active equal-priority warning must finish.
 voiceQueue.say('First urgent','urgent');voiceQueue.say('Second urgent','urgent');
 assert.equal(voiceQueue.active(),'First urgent');assert.equal(stops,0);
 voiceQueue.say('Second urgent','urgent');assert.equal(voiceQueue.queued().length,1);
 voiceQueue.finish();assert.equal(voiceQueue.active(),'Second urgent');
 voiceQueue.say('Expired','high',()=>now<12000);now=15000;voiceQueue.finish();assert.equal(voiceQueue.active(),undefined);
 voiceQueue.say('Preview','low',undefined,true);voiceQueue.say('Live urgent','urgent');assert.equal(voiceQueue.active(),'Live urgent');assert.equal(stops,1);
 for(let i=0;i<10;i++)voiceQueue.say('Burst '+i,'high');assert(voiceQueue.queued().length<=3);
 assert(speech.includes('buffer.duration * 1000 + 2000'),'Watchdog follows the already time-stretched buffer');
 assert(speech.includes('if (!playing || Date.now() < playing.until) return;'),'Once audible, a cue must not be cut off by visual mechanic expiry');
 assert(!speech.includes('playing.valid()'),'Queued validity must not cancel active voice playback');
 console.log('PASS raid speech: equal priorities finish, duplicate suppression, stale cue rejection, urgent preview preemption and bounded queue.');
 const manifest=JSON.parse(read(id,'manifest.json'));
 const required=['raid-map-loaded','raid-npc-spawn','raid-bingo-tile-spawn','boss-cast','boss-skill','raid-entity-gone'];
 for(const name of required){
  assert.equal(manifest.decoders.filter(d=>d.name===name).length,1,'Missing or duplicate live raid decoder: '+name);
  assert(manifest.permissions.includes('decoder:'+name),'Missing live raid permission: '+name);
 }
 const npc=manifest.decoders.find(d=>d.name==='raid-npc-spawn'),tile=manifest.decoders.find(d=>d.name==='raid-bingo-tile-spawn');
 assert.equal(tile.opcode,npc.opcode,'Original same-opcode spawn decoders must both be retained');
 assert.deepEqual(tile.fields.filter(f=>['entity','npc','x','y','z'].includes(f.name)).map(f=>f.name),['entity','npc','x','y','z']);
 assert(!fs.existsSync(path.join(dir,'navigation.js')),'Experimental navigation must not ship in the raid assistant');
 for(const file of ['index.html','widget.html','plugin.js','widget.js','logic.js','bingo-board.js']){
  assert(!/DirectionNavigation|safe-tile-navigation|syncNavigation\(/.test(read(id,file)),'Unexpected raid navigation coupling: '+file);
 }
 const raid=vm.createContext({console,setTimeout,clearTimeout});raid.window=raid;
 for(const file of ['bosses.js','actions.js','bingo-board.js','mechanic-catalog.js','logic.js'])vm.runInContext(read(id,file),raid,{filename:file});
 let stamp=Date.now(),shown=[],spoken=0;
 const prefs={enabled:true,contentModes:{},offBoss:{},offCall:{},fixedCalls:{},waves:{}};
 const engine=raid.BossLogic.create(raid.BOSS_CALLOUTS,{now:()=>stamp,prefs:()=>prefs,lang:()=>'en',show:items=>{shown=Array.from(items)},say:()=>{spoken++},beep:()=>{}});
 engine.test();assert(shown.some(i=>i.key==='test'));assert(spoken>0);
 engine.testLease(stamp+7000);stamp+=3000;engine.tick();assert(shown.some(i=>i.key==='test'));
 engine.testLease(stamp+650);stamp+=800;engine.tick();assert(!shown.some(i=>i.key==='test'));
 for(const map of [600081,600082,600083]){
  engine.mapLoaded({map},++stamp);assert(engine.acceptsCombat(),'Legacy raid no longer accepts combat: '+map);
  engine.mapLoaded({map:20},++stamp);assert(!engine.acceptsCombat());assert.equal(engine.bingoBoard(),null);
 }
 assert(!raid.BOSS_CALLOUTS.calls.some(c=>Number(c.id)===1802550),'Retired reactor must stay excluded');
 console.log('PASS final packaged raid runtime, preview delivery, legacy map gates and navigation isolation.');
}

// Classic scripts share their top-level lexical scope in the actual WebView.
for(const id of ['event-timers','performance-monitor','dps-meter','combat-pulse']){
 const doc=read(id,'widget.html');const scripts=[...doc.matchAll(/<script src="([^"]+)"/g)].map(m=>m[1]).filter(p=>!p.startsWith('/'));
 new vm.Script(scripts.map(p=>read(id,p)).join('\n;\n'),{filename:id+' combined widget scripts'});
}

assert.equal(logic.reminderPhase(now+300000,now),'before');assert.equal(logic.reminderPhase(now,now),'start');assert.equal(logic.reminderPhase(now+300001,now),null);assert.equal(logic.showReminder({at:now+600000},now),false);assert.equal(logic.showReminder({at:now-1000,end:now+179000},now),true);assert.equal(events.find(e=>e.id==='artifact').minutes,15);

const start=Date.parse('2026-12-11T02:00:00Z');assert.equal(logic.nextOf(shugo,zone,start+179000).end,start+180000);assert(logic.nextOf(shugo,zone,start+180000).at>start);assert.equal(logic.reminderPhase(start,start+8001),null);assert.equal(logic.showReminder({at:start,end:start+180000},start+180000),false);

// Delivery acknowledgements do not delay the first paint, and a stuck
// renderer is recreated twice before polling stops.
const sent=[], handlers={}, timers=new Map(), overlayStatus=[];
let timerId=0;
const runtime=vm.runInNewContext(read("event-timers","runtime.js")+"\nCompanion",{
 a2:{on:(event,fn)=>handlers[event]=fn,widgets:{
  open:async(name)=>sent.push(["open",name]),
  send:async(name,data)=>sent.push(["send",name,data]),
  close:async(name)=>sent.push(["close",name]),
  recover:async(name)=>sent.push(["recover",name])
 }},
 window:{addEventListener(){}},
 setTimeout:(fn,delay)=>{timers.set(++timerId,{fn,delay});return timerId;},
 clearTimeout:id=>timers.delete(id)
});
const runTimer=async delay=>{
 const entry=[...timers].find(([,timer])=>timer.delay===delay);
 assert(entry,"expected timer "+delay);
 timers.delete(entry[0]);
 entry[1].fn();
 for(let i=0;i<8;i++)await Promise.resolve();
};
const send=runtime.overlay("event-timers",{width:440,height:156},message=>overlayStatus.push(message));
const payload={rows:[{name:"Shugo Festival",time:"5m 00s"}]};
await send(payload);
assert.equal(sent[1][0],"send");
handlers["widget-message"]({name:"event-timers",data:{companionDelivery:sent[1][2].companionDelivery}});
assert.equal(timers.size,0);
await send(null);
assert.equal(sent[2][0],"close");
await send(payload);
await runTimer(7000);await runTimer(300);
await runTimer(7000);await runTimer(600);
await runTimer(7000);
assert.equal(sent.filter(operation=>operation[0]==="recover").length,2);
assert.match(overlayStatus.at(-1),/Overlay paused/);
assert.equal(timers.size,0);
await send(null);

assert.equal(art.teleport({id:"field:101014",side:"elyos"},1506),"42");assert.equal(art.teleport({id:"field:101013",side:"elyos"},1506),"43");assert.equal(art.teleport({id:"field:111001",side:"asmodian"},2506),"5");assert.equal(art.teleport({id:"field:2001",side:null},1506),"");assert.equal(logic.bossVisible(logic.worldBoss(local,null,now+600000,true),now+600000),false);const killed=logic.observation({state:"up",reportedAt:now/1000,hp:0,hpAt:now/1000+1},now);assert.equal(killed.state,"dead");assert.equal(logic.bossVisible(logic.worldBoss(null,killed,now+1000,true),now+1000),false);

const objectiveCatalog=vm.runInNewContext(read("objective-tracker","catalog.js")+"\nCATALOG");
for(const [id,name] of [[2600520,"Executioner Dramos"],[2600521,"Turncoat Ducal"],[2600522,"Ravager Marakha"]]){assert.equal(objectiveCatalog[id].name,name);assert.equal(objectiveCatalog[id].type,"abyss");assert.equal(objectiveCatalog[id].map,22);}
const localHp=read("objective-tracker","plugin.js");
assert.match(localHp,/return; \/\/ Companion local HP only; never request remote reports\./);
assert(!read("objective-tracker","index.html").includes('id="feed"'));
assert.match(read("black-cloud-cards","index.html"),/id="shop-diagnostics" hidden/);
assert.match(read("dps-meter","meter-logic.js"),/globalThis\.MeterHistoryContent=/);
const contentLogic=vm.runInNewContext(read("dps-meter","meter-logic.js")+"\nMeterLogic");
for(const id of [600081,600082,600083,620011,620021,620022,620025,620026,620027])assert.equal(contentLogic.historyContent({mapId:id}),"sanctuary");
assert.equal(contentLogic.historyContent({npc:2300282}),"sanctuary");
assert.equal(contentLogic.historyContent({targetName:"Eternal Ludra"}),"sanctuary");
assert.equal(contentLogic.historyContent({targetName:"Isolation Specialist Rahu"}),"sanctuary");
assert.equal(contentLogic.historyContent({targetName:"Submerged Emon"}),"transcendence");
assert.equal(contentLogic.historyContent({npc:2300188}),"exploration");
assert.equal(contentLogic.historyContent({npc:2300104}),"conquest");
assert.equal(contentLogic.historyContent({mapId:600002,targetName:"Enhanced Harcon"}),"exploration");
assert.equal(contentLogic.historyContent({mapId:600001,targetName:"Enhanced Harcon"}),"conquest");
assert.equal(contentLogic.historyContent({targetName:"Enhanced Harcon"}),"other","ambiguous name cannot identify difficulty");
assert.equal(contentLogic.historyContent({dummy:true,targetName:"Eternal Ludra"}),"dummy");
assert.equal(contentLogic.historyContent({targetName:"Unrecognized boss"}),"other");
assert(!read("dps-meter","index.html").includes('value="raid">Ludra'));
assert.match(read("dps-meter","meter-render.js"),/Direct hit rate \(Accuracy\)/);
console.log("PASS history classification by map, NPC and legacy boss name; ambiguous difficulty stays unknown.");
// Local assets are optional; effect IDs and skill families must never collide.
const iconCode=read("dps-meter","combat-icons.js");
const iconApi=vm.runInNewContext(iconCode+"\nCombatIcons",{CompanionCombatIcons:{skills:{"1701":"ICON_CL_SKILL_001.png"},effects:{"1701":"ICON_Abnormal_DotHp.png","12":"../invalid.png"}}});
assert.equal(iconApi.resolve(17010001),"assets/combat-icons/ICON_CL_SKILL_001.png");
assert.equal(iconApi.resolve("1701","effect"),"assets/combat-icons/ICON_Abnormal_DotHp.png");
assert.equal(iconApi.resolve(17010001,"effect"),null);
assert.equal(iconApi.resolve("12","effect"),null);
assert.equal(iconApi.resolve("https://example.com/a.png"),null);
assert.equal(iconApi.resolve(99999999),null);
const iconFallback=vm.runInNewContext(iconCode+"\nCombatIcons",{});
assert.equal(iconFallback.resolve(17010001),null);
for(const id of ["dps-meter","heal-alert"])assert.match(read(id,"combat-icons-data.js"),/^globalThis\.CompanionCombatIcons=/);
const localIcons=vm.runInNewContext(iconCode+"\nCombatIcons",{CompanionSkillIndex:{byId:{"17010000":"exact.webp"},byName:{"voice of doom":"name.webp","bad":"../bad.webp"}}});
assert.equal(localIcons.resolve(17010000,"skill","Voice of Doom"),"assets/skills/exact.webp");
assert.equal(localIcons.resolve(99999999,"skill","  VOICE   OF DOOM "),"assets/skills/name.webp");
assert.equal(localIcons.resolve(17010001),null);
assert.equal(localIcons.resolve(1,"skill","bad"),null);
assert.equal(localIcons.resolve(1,"effect","Voice of Doom"),null);
assert.match(read("dps-meter","combat-icons-data.js"),/globalThis\.CompanionSkillIndex=/);
console.log("PASS combat icon lookup: local exact IDs, normalized names, legacy effect IDs, missing assets and unsafe paths.");

// The build must stage the merged index for both the meter and damage floater.
const mergedIcons=vm.runInNewContext(read("dps-meter","combat-icons-data.js")+"\nCompanionSkillIndex");
for(const id of ["dps-meter","combat-pulse"]){
 for(const file of ["skill-index.json","MrEz_Screenshot_Skill_Lookup.json"])assert.equal(fs.existsSync(path.join(bundle,id,"assets","skills",file)),false,"build-only lookup manifest must not ship");
 const skillDir=path.join(bundle,id,"assets","skills"),referenced=runtimeSkillFiles(mergedIcons);
 for(const file of referenced)assert.ok(fs.statSync(path.join(skillDir,file)).isFile(),"missing runtime icon "+file);
 assert.deepEqual(fs.readdirSync(skillDir).filter(file=>file.endsWith(".webp")).sort(),[...referenced].sort(),"only reachable skill images may ship");
}
assert.equal(Object.keys(mergedIcons.byClassName).length,9);
for(const map of Object.values(mergedIcons.byClassName))assert.equal(Object.keys(map).length,35);
assert(Object.keys(mergedIcons.byId).length>4000);
assert.equal(mergedIcons.byId["12040000"],"icon_te_skill_006.webp");
assert.equal(mergedIcons.byId["19200000"],"brawler_exploding_fist.webp");
const mergedApi=vm.runInNewContext(iconCode+"\nCombatIcons",{CompanionSkillIndex:mergedIcons});
assert.equal(mergedApi.resolve(19200000),"assets/skills/brawler_exploding_fist.webp");
const boltArt="assets/skills/"+mergedIcons.byClassName.cleric.bolt;
for(const id of [17060000,17060001,17060002,17060003,17060013,17063451,17063452,17063453])assert.equal(mergedApi.resolve(id),boltArt,"Cleric Bolt exact catalogue variant "+id);
assert.equal(mergedApi.resolve(17069999),null,"Unlisted skill variant must not inherit artwork");
assert.equal(mergedApi.resolve(99999999,"skill","Exploding Fist","Fighter"),"assets/skills/brawler_exploding_fist.webp");
assert.equal(mergedApi.resolve(99999999,"skill","Defiance","Brawler"),"assets/skills/brawler_defiance.webp");
assert.equal(mergedApi.resolve(99999999,"skill","Defiance"),null);
assert.equal(mergedApi.resolve(99999999,"skill","Exploding Fist","Cleric"),null);
assert.equal(mergedApi.resolve(99999999,"skill","Earth’s Retribution","Cleric"),"assets/skills/"+mergedIcons.byClassName.cleric["earth's retribution"]);
assert.equal(mergedApi.resolve(99999999,"skill","Condemnation","Cleric"),"assets/skills/icon_cl_skill_035.webp");
assert.equal(mergedApi.resolve(99999999,"skill","Unknown skill"),null);
assert.equal(read("combat-pulse","combat-icons-data.js"),read("dps-meter","combat-icons-data.js"));
// Verify the catalogue-wide pulse path against actual staged resources.
const pinnedSkillCatalog=JSON.parse(fs.readFileSync(path.resolve(bundle,"..","..","src/data/i18n/skills/en.json"),"utf8"));
let pulseSkillArt=0,pulseClassArt=0;
for(const [id,name] of Object.entries(pinnedSkillCatalog)){
 if(!/^1[1-9]\d{6}$/.test(id)||typeof name!=="string")continue;
 const url=mergedApi.resolvePulse(id,name);
 assert(url&&fs.statSync(path.join(bundle,"combat-pulse",url)).isFile(),"Missing staged Pulse artwork: "+id+" / "+name);
 if(url.startsWith("assets/skills/"))pulseSkillArt++;else pulseClassArt++;
}
assert(pulseSkillArt>5800,"Catalogue skill-art coverage regressed");
for(const id of [15060001,15060002,15060003,15060026,15063453])assert.equal(mergedApi.resolvePulse(id),"assets/skills/icon_so_skill_006.webp","Hellfire rank/proc "+id);
console.log("PASS Combat Pulse full catalogue: "+pulseSkillArt+" skill images and "+pulseClassArt+" class fallback images.");
console.log("PASS merged screenshot lookup, nine classes, exact catalogue variants, class aliases and ambiguous names.");

const colored=vm.runInNewContext(read("dps-meter","meter-logic.js")+"\nMeterLogic");for(const job of ["templar","gladiator","assassin","ranger","sorcerer","elementalist","cleric","chanter","fighter"])assert.match(colored.color(job),/^#[0-9a-f]{6}$/i);

assert.equal(events.filter(x=>x.id==="boss-post-siege").length,1);assert.equal(events.filter(x=>x.id.startsWith("boss-executor-")||x.id.startsWith("boss-middle-")).length,0);assert.equal(bosses.find(x=>x.id==="field:2001").starts.join(","),"630,1350");


// Uniform Global regional server-clock starts: Asia 21:00 siege / 21:30 Executors
// (20:00 / 20:30 MYT). No obsolete Asia-specific five-minute offsets.
for(const day of ["2026-12-10","2026-12-12"]){
 for(const [id,minute] of [["artifact","00"],["boss-post-siege","30"]]){
  const event=events.find(x=>x.id===id);
  const expected=Date.parse(day+"T12:"+minute+":00Z");
  const before=expected-300000;
  const next=logic.nextOf(event,zone,before);
  assert.equal(next.at,expected,id+" Asia start");
  assert.equal(next.end,expected+(id==="artifact"?1800000:180000),id+" duration");
  assert.equal(logic.reminderPhase(expected,before),"before");
  assert.equal(logic.reminderPhase(expected,expected),"start");
  assert.equal(logic.reminderPhase(expected,before-1000),null);
  assert.equal(logic.nextOf(event,zone,expected).at,expected);
  assert(logic.nextOf(event,zone,next.end).at>expected);
  const berlin=Date.parse(day+"T20:"+minute+":00Z");
  assert.equal(logic.nextOf(event,"Europe/Berlin",berlin-60000).at,berlin,id+" Berlin");
 }
}
const siege=events.find(e=>e.id==="artifact");
for(const [time,phase,label] of [["11:59:59","prep","Prep in"],["12:00:00","preparation","Battle in"],["12:09:59","preparation","Battle in"],["12:10:00","battle","Battle window"],["12:29:59","battle","Battle window"],["12:30:00","prep","Prep in"]]){
 const state=logic.siegeState(siege,zone,Date.parse("2026-12-12T"+time+"Z"));
 assert.equal(state.phase,phase,time);assert(state.label.startsWith(label),time);
}
// Ariel Dec 30 map countdown: scheduled siege 20:00 MYT, Executors 20:30. Existing prep duration retained provisionally.
for(const day of ["2026-12-31","2027-01-02"]){
 const at=t=>Date.parse(day+"T"+t+"Z");
 for(const [id,base,actual] of [["artifact","12:00:00","12:00:00"],["boss-post-siege","12:30:00","12:30:00"]]){
  const event=events.find(e=>e.id===id);
  const now=at("12:00:00");
  assert.equal(logic.nextOf(event,zone,now,1506).at,at(actual),id+" Ariel");
  assert.equal(logic.nextOf(event,zone,now,1505).at,at(base),id+" other AS server");
  assert.equal(logic.nextOf(event,zone,now,1506).at,at(actual),id+" cache after server switch");
  assert.equal(logic.reminderPhase(at(actual),at(actual)-300000),"before");
 }
 for(const [time,phase] of [["11:59:59","prep"],["12:00:00","preparation"],["12:09:59","preparation"],["12:10:00","battle"],["12:29:59","battle"],["12:30:00","prep"]]){
  assert.equal(logic.siegeState(siege,zone,at(time),1506).phase,phase,day+" "+time);
 }
}
console.log("PASS Asia uniform schedule and Artifact Siege phase boundaries.");

const nahma=events.find(e=>e.id==="boss-nahma");assert.equal(nahma.starts[0],1260);
for(const day of ["2027-01-01","2027-01-03"]){
 const at=t=>Date.parse(day+"T"+t+"Z");
 assert.equal(logic.nextOf(nahma,zone,at("12:00:00"),1506).at,at("12:00:00"));
 assert.equal(logic.nextOf(nahma,zone,at("12:00:00"),1505).at,at("12:00:00"));
 assert.equal(logic.nextOf(nahma,zone,at("12:00:00"),1506).at,at("12:00:00"));
 assert.equal(logic.reminderPhase(at("12:00:00"),at("11:55:00")),"before");
}
console.log("PASS Asia Nahma Friday/Sunday schedule and server switching.");
// Dec 30 Wednesday map screenshot: Kaira 18:00 MYT and Argo 21:30 MYT.
const screenshotTime=time("2026-12-30T10:02:59Z");
assert.equal(logic.nextOf(events.find(e=>e.id==="boss-kaira"),zone,screenshotTime,1506).at,time("2026-12-30T10:00:00Z"));
assert.equal(logic.nextOf(events.find(e=>e.id==="boss-kaira"),zone,time("2026-12-30T10:03:00Z"),1506).at,time("2026-12-30T13:00:00Z"));
assert.equal(logic.nextOf(bosses.find(e=>e.id==="field:2001"),zone,screenshotTime,1506).at,time("2026-12-30T13:30:00Z"));
const inv=events.find(e=>e.id==="invasion-elyos");const chance=logic.nextOf(inv,zone,now);const unconfirmed=logic.invasionState(inv,zone,chance.at+1000,null);assert.equal(unconfirmed.active,false);assert(unconfirmed.at>chance.at);const confirmed=logic.invasionState(inv,zone,chance.at+1000,{id:inv.id,at:chance.at,end:chance.at+180000});assert.equal(confirmed.active,true);assert.equal(confirmed.source,"Game confirmed");assert.equal(logic.invasionState(inv,zone,chance.at+180001,{id:inv.id,at:chance.at,end:chance.at+180000}).active,false);

assert.equal(logic.reminderPhase(now+600000,now,600000),"before");
assert.equal(logic.reminderPhase(now+600001,now,600000),null);
assert.equal(logic.reminderPhase(now+300001,now),null);
assert.equal(logic.reminderPhase(now+300000,now),"before");
assert.equal(logic.reminderPhase(now,now,60000),"start");
assert.equal(logic.showReminder({at:now+600000},now,600000),true);
assert.equal(logic.showReminder({at:now+600001},now,600000),false);

assert.equal(logic.bossVisible({at:now+600000},now,600000),true);
assert.equal(logic.bossVisible({at:now+600001},now,600000),false);
assert.equal(logic.bossVisible({at:now+600000},now),false);

// Invasion art is always selected by active state; no legacy fallback image is needed.
assert.equal(art.icon({id:"invasion-elyos"},true),"DImensional_Invasion_Active.png");
assert.equal(art.icon({id:"invasion-elyos"},false),"DImensional_Invasion_Upcoming.png");
for(const [id,file] of [["abyss-outland","Abyss_Outland.png"],["rift","Spacetime_Rift.png"],["daily","Reset.png"],["weekly","Reset.png"]]){const item=events.find(e=>e.id===id);for(const active of [false,true])assert.equal(art.icon(item,active),file);assert(fs.existsSync(path.join(bundle,"event-timers","assets","events",file)),file+" missing");}
for (const file of ["DImensional_Invasion_Active.png","DImensional_Invasion_Upcoming.png"]) assert(fs.existsSync(path.join(bundle,"event-timers","assets","events",file)),file+" missing");

// Coalesced preference writes preserve the last intended value; failed writes remain visible and retryable.
const sharedSource=read("performance-monitor","runtime.js");
const makeSave=()=>{const status={textContent:""},retry={hidden:true,addEventListener(_,cb){this.click=cb}},root={dataset:{},querySelector:s=>s.includes("status")?status:retry};return {root,status,retry}};
const api=new Function(sharedSource+"\nreturn Companion")();
const saveUi=makeSave(),writes=[];let failSave=true;
const save=api.preference(async v=>{writes.push(v);if(failSave)throw Error("disk full")},saveUi.root);
await save({value:1});assert.equal(saveUi.root.dataset.state,"error");assert.equal(saveUi.retry.hidden,false);failSave=false;saveUi.retry.click();await new Promise(r=>setTimeout(r,0));assert.equal(saveUi.root.dataset.state,"saved");assert.equal(writes.length,2);
let unblock;const deferredUi=makeSave(),deferredWrites=[];const queued=api.preference(async v=>{deferredWrites.push(v.value);if(v.value===1)await new Promise(r=>unblock=r)},deferredUi.root);const initial=queued({value:1});const later={value:2};await queued(later);later.value=99;await queued({value:3});unblock();await initial;assert.deepEqual(deferredWrites,[1,3]);assert.equal(deferredUi.root.dataset.state,"saved");
console.log("PASS premium preference failure, retry and coalescing");

const timerSource=read("event-timers","plugin.js");
const restoreTimers=new Function("CHIMES","byId","items","TimerLogic",
 timerSource.slice(timerSource.indexOf("const defaults"),timerSource.indexOf("const items"))+
 timerSource.slice(timerSource.indexOf("function restore(raw)"),timerSource.indexOf("function rememberCache()"))+
 timerSource.slice(timerSource.indexOf("function validServer"),timerSource.indexOf("function switchServer"))+
 "\nreturn restore")({},new Map([...events,...bosses].map(item=>[item.id,item])),[...events,...bosses],logic);
assert.equal(restoreTimers(null).preset,"minimal");
assert.equal(restoreTimers({pins:[]}).preset,"custom");
for(const preset of ["minimal","elyos","asmodian","all"])assert.equal(restoreTimers({preset}).preset,preset);
assert.equal(restoreTimers({preset:"invalid"}).preset,"custom");
assert.equal(restoreTimers(null).community,true);
assert.deepEqual(restoreTimers(null).pins,["festival-elyos","invasion-elyos"]);
assert.equal(restoreTimers(null).autoFactionPins,true);
assert.equal(restoreTimers({pins:[]}).autoFactionPins,false);
assert.equal(new Set(restoreTimers(null).pins).size,2);
assert.equal(restoreTimers({pins:[]}).pins.length,0);
assert.deepEqual(Array.from(restoreTimers({pins:["artifact","artifact-middle","boss-middle-nahma","boss-executor-argo","boss-middle-ducal","rift"]}).pins),["artifact","boss-nahma","boss-post-siege","rift"]);
assert.equal(restoreTimers({visualVersion:1}).community,true);
assert.equal(restoreTimers({visualVersion:1,community:true}).community,true);
assert.equal(restoreTimers({communityVersion:1}).community,true);
assert.equal(restoreTimers({communityVersion:1,community:true}).community,true);
assert.equal(restoreTimers({community:false}).community,true);
console.log("PASS community reports remain enabled for new and legacy preferences");

const perfSource=read("performance-monitor","plugin.js");
const dailyCsv=new Function(perfSource.slice(perfSource.indexOf("function dailyCsv"),perfSource.indexOf('$("export-csv").onclick'))+"\nreturn dailyCsv")();
assert.equal(dailyCsv([{day:"2026-12-12",ping:{average:80,min:60,max:100,count:4}}]).split("\r\n")[1],"2026-12-12,80,60,100,4,,,,");
assert.equal(dailyCsv([{day:"=cmd",fps:{average:100}}]).split("\r\n").length,1);
console.log("PASS performance export preserves missing samples and rejects invalid dates");
const dailyModel=new Function("const days=new Map(),dirtyDays=new Set();"+perfSource.slice(perfSource.indexOf("function daySignature"),perfSource.indexOf("const feedback"))+perfSource.slice(perfSource.indexOf("function setDay"),perfSource.indexOf("let trendSignature"))+";return {days,dirtyDays,setDay}")();
const day={day:"2026-12-12",ping:{average:80,min:60,max:100,count:4}};
dailyModel.setDay(day);assert(dailyModel.dirtyDays.has(day.day));dailyModel.dirtyDays.clear();
dailyModel.setDay({...day,ping:{...day.ping}});assert.equal(dailyModel.dirtyDays.size,0);
dailyModel.setDay({...day,ping:{...day.ping,count:5}});assert(dailyModel.dirtyDays.has(day.day));
for(let i=0;i<75;i++){const d=new Date(Date.UTC(2026,0,i+1)).toISOString().slice(0,10);dailyModel.setDay({...day,day:d});}
assert.equal(dailyModel.days.size,60);assert(dailyModel.dirtyDays.size<=60);
console.log("PASS performance history dirty-row tracking and bounds");

// Exact IDs must not fall through to potentially ambiguous class or name matches.
const exactPriority=vm.runInNewContext(iconCode+"\nCombatIcons",{CompanionSkillIndex:{byId:{"1234":"valid.webp","1235":"../bad.webp"},byName:{bolt:"fallback.webp"},byClassName:{cleric:{bolt:"cleric.webp"}},ambiguousNames:["bolt"]}});
assert.equal(exactPriority.resolve(1234,"skill","Bolt","Cleric"),"assets/skills/valid.webp");
assert.equal(exactPriority.resolve(1235,"skill","Bolt","Cleric"),null);
assert.equal(exactPriority.resolve(1236,"skill","Bolt","Cleric"),"assets/skills/cleric.webp");
assert.equal(exactPriority.resolve(1236,"skill","Bolt","Ranger"),null);

const readAppearance=new Function(perfSource.slice(perfSource.indexOf("async function readAppearance("),perfSource.indexOf("let appearanceTimer="))+"\nreturn readAppearance")();
let lockCalls=0;
await assert.rejects(readAppearance({get:async()=>{throw Error("disk failure");}},async()=>{lockCalls++;}),/disk failure/);
assert.equal(lockCalls,0);
await assert.rejects(readAppearance({get:async()=>({overlay:true,lock:true})},async()=>{throw Error("lock failure");}),/lock failure/);
assert.deepEqual(await readAppearance({get:async()=>({overlay:true,lock:true})},async value=>{assert.equal(value,true);lockCalls++;}),{overlay:true,lock:true});
assert.deepEqual(await readAppearance({get:async()=>null},async()=>{throw Error("no lock expected");}),{overlay:false,lock:false});
console.log("PASS appearance read failures and lock failures do not apply default preferences");


// Exercise the actual packaged catalog/card factory, not mock presentation data.
{
 const panel=read('black-cloud-cards','panel.js');
 const begin=panel.indexOf('const marketCatalog = {');
 const end=panel.indexOf('function previewMarket()',begin);
 assert(begin>=0&&end>begin,'shop catalog/card factory missing');
 const context=vm.createContext({window:{}});
 vm.runInContext(read('black-cloud-cards','shop-grid.js'),context);
 const {catalog,makeCard}=vm.runInContext(panel.slice(begin,end)+'\n;({catalog:marketCatalog,makeCard:makeMarketCard})',context);
 const present=context.window.CompanionShopGrid.presentation;
 const pairs=[[535711131,10001109,535710001],[535711132,10002109,535710009],[535711133,10006109,535710041],[535711134,10007109,535710049],[535711135,10008109,535710057],[535711137,10010109,535710073],[535711138,10011109,535710081],[535711139,10012109,535710089],[535711140,10013109,535710097],[535711141,10014109,535710105],[535711142,10015109,535710113],[535711143,10016109,535710121],[535711144,10017109,535710129],[535711145,10018109,535710137],[535711146,10019109,535710145],[535711148,10022109,535710169],[535711149,10024109,535710185],[535711150,10025109,535710193],[535711151,10026109,535710201],[535711155,10033109,535710257],[535711159,10039109,535710305],[535711162,10043109,535710337],[535711163,10047109,535710369],[535711164,10048109,535710377],[535711165,10049109,535710385],[535711166,10051109,535710401],[535711167,10052109,535710409],[535711169,10055109,535710433],[535711172,10059109,535710465],[535711173,10060109,535710473],[535711174,10064109,535710505],[535711176,10066109,535710521],[535711177,10067109,535710529],[535711180,10079109,535710625],[535711181,10081109,535710641],[535711182,10084109,535710665],[535711184,10097109,535710769]];
 for(const [voucher,skin,original] of pairs){
  const item=catalog[voucher],base=catalog[original];
  assert.equal(item.kind,'skin');
  assert.equal(item.id,skin);
  assert.equal(item.grade,base.grade);
  assert.equal(item.name,base.name.replace('Greatsword','Fist'));
  const row={itemId:voucher,price:50,originalPrice:100};
  const owned=makeCard(row,0,catalog,{skin:new Set([skin])});
  assert.equal(owned.kind,'Skin');
  assert.equal(owned.note,'Owned');
  assert.equal(present(owned).dim,true);
  const unowned=makeCard(row,0,catalog,{skin:new Set([base.id])});
  assert.equal(unowned.note,'Not owned','owning another weapon does not grant the Fist design');
  assert.equal(present(unowned).dim,false);
  assert.equal(present(unowned).sale.featured,true);
  const unknown=makeCard(row,0,catalog,{});
  assert.equal(unknown.note,'Collection not synced');
  assert.equal(present(unknown).dim,true);
  const old=makeCard({itemId:original},0,catalog,{skin:new Set([base.id])});
  assert.equal(old.note,'Owned');
  assert.equal(present(old).dim,true);
 }
 assert.equal(makeCard({itemId:535711999},0,catalog,{}).kind,'Item');
 console.log('PASS 37 Brawler skin vouchers, Closet ownership, unknown state and existing weapon regression');
}
