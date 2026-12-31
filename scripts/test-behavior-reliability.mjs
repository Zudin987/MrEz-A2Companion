import fs from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";
const read=p=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8");
const part=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+1);assert(i>=0&&j>i);return s.slice(i,j)};
const runtime=read("assistants/shared/runtime.js"),alignment=read("assistants/cleric-helper/alignment.js");
async function settle(){for(let i=0;i<30;i++)await Promise.resolve();}
{
 const visible=new Set(),timers=new Map(),events=[],calls=[];let id=0,fail=true;
 const ctx=vm.createContext({window:{addEventListener(){}},a2:{on(){},widgets:{
  async open(name){visible.add(name);calls.push("open "+name)},
  async close(name){calls.push("close "+name);if(fail&&name==="strip")throw Error("native close failed");visible.delete(name)},
  async send(){}}},setTimeout:(fn,ms)=>{timers.set(++id,{fn,ms});return id},clearTimeout:i=>timers.delete(i)});
 const {Companion,ClericAlignment}=vm.runInContext(runtime+"\n"+alignment+"\n({Companion,ClericAlignment})",ctx);
 const present=ClericAlignment.exclusiveOverlay({strip:Companion.overlay("strip",{},m=>events.push(m)),native:Companion.overlay("native",{})});
 await present("strip",{rows:[1]});const handoff=present("native",{rows:[2]});await settle();
 assert.deepEqual([...visible],["strip"]);assert(!calls.includes("open native"));
 const retry=[...timers].find(([,t])=>t.ms===300);assert(retry);
 fail=false;timers.delete(retry[0]);retry[1].fn();await handoff;
 assert.deepEqual([...visible],["native"]);
 assert(calls.indexOf("close strip")<calls.indexOf("open native"));
 // Under permanent closure failure, do not switch to a second surface.
 fail=true;
 const first=Companion.overlay("strip",{},m=>events.push(m));
 await first({rows:[3]});
 const close=first.closeConfirmed();await settle();
 for(const ms of [300,600]){const t=[...timers].find(([,t])=>t.ms===ms);assert(t);timers.delete(t[0]);t[1].fn();await settle();}
 assert.equal(await close,false);assert(events.some(m=>m.includes("Could not close")));
 assert(![...timers.values()].some(t=>t.ms===300||t.ms===600));
}
console.log("PASS overlay mode handoff waits for retry, refuses permanent failure and bounds retries");
{
 const now=Date.parse("2026-12-31T12:00:00Z"),item={id:"boss-nahma",fixedBoss:true,days:[4],starts:[1260],minutes:3};
 const tl=vm.runInNewContext(read("assistants/event-timers/timer-logic.js")+"\nTimerLogic");
 const local=new Map([["field:42",{state:"up",seen:now-1000}]]);
 const ctx=vm.createContext({mapBosses:new Set(),TimerLogic:tl,local,shared:new Map(),prefs:{community:false},game:true,server:1506});
 const source=read("assistants/event-timers/plugin.js");
 const timer=vm.runInContext(part(source,"function timer(item, now)","function star(item)")+"\ntimer",ctx);
 assert.equal(timer(item,now).label,"");
 assert.equal(timer(item,now-1000).label,null);
 assert.equal(tl.countdown(timer(item,now-1000).at,now-1000),"0m 01s");
 local.set("field:42",{state:"dead",seen:now+1000});
 assert.equal(timer(item,now+1000).active,true);
 local.set("field:42",{state:"up",seen:now+179999});
 assert.equal(timer(item,now+179999).active,true);
 assert.equal(timer(item,now+180000).active,false);
 const stale=tl.worldBoss({state:"up",seen:now-7200000},null,now,true);
 assert.equal(stale.label,"Last seen alive");assert.equal(tl.bossVisible(stale,now),false);
 assert.equal(tl.bossVisible(tl.worldBoss({state:"up",seen:now-1000},null,now,true),now),true);
 const gate=part(source,"const testing=!!","? {\n    rows:").replace("void overlay(","return (");
 const visible=new Function("alert","now","due","game","prefs",gate+")");
 assert(!visible({end:now+500,message:"Reminder"},now,[],true,{overlay:false}));
 assert(visible({test:true,end:now+500},now,[],false,{overlay:false}));
 assert(visible({end:now+500,message:"Reminder"},now,[],true,{overlay:true}));
}
console.log("PASS fixed Abyss boss windows, stale field reports and reminder visibility");
{
 const M=vm.runInNewContext(read("assistants/dps-meter/meter-logic.js")+"\nMeterLogic");
 const full={id:1,start:0,last:1000,targetName:"Boss",duration:1000,captureScope:"party",serverId:1,mapId:12,npc:1,initialHpPercent:100,rosterConfirmed:true,groupCoverage:true,captureIncomplete:false,partySize:1,rows:[{id:1,damage:100,own:true}]};
 let sent;const ctx=vm.createContext({MeterLogic:M,prefs:{classArtwork:true},detailOverlay:v=>sent=v,detailSize:1,detailSession:1,detailAutoFit:true});
 const plugin=read("assistants/dps-meter/plugin.js");
 const paint=vm.runInContext(part(plugin,"function paintDetails(current)","let buffSample=")+"\npaintDetails",ctx);paint({row:full.rows[0],view:full});
 assert.equal(M.coverage(full),"Good");assert.equal(M.coverage(sent.view),"Good");
 assert.equal(sent.view.serverId,1);
 const signature=vm.runInContext(part(plugin,"function saveSignature(view)","function remember(view,")+"\nsaveSignature",ctx);
 for(const patch of [{captureIncomplete:true},{rosterConfirmed:false},{groupCoverage:false},{initialHpPercent:30},{unresolvedActors:1},{skillDetailsComplete:false}]){
   assert.notEqual(signature(full),signature({...full,...patch}));
 }
 const resolve=new Function("live","manualLast","lastEncounter","retained","prefs","idleSince","MeterLogic","gameRunning","standbyTelemetry",part(plugin,"const currentDisplay=","function scheduleIdlePaint()")+"\nreturn currentDisplay()");
 const final={...full,idle:true,outcome:"kill"};
 assert.equal(resolve(final,false,null,null,{visibilityMode:"immediate"},Date.now(),M),null);
 assert.equal(resolve(final,false,null,null,{visibilityMode:"always"},Date.now(),M),final);
 assert.equal(resolve({...full,idle:false},false,null,null,{visibilityMode:"immediate"},null,M).id,full.id);
 const telemetry={mapId:full.mapId,combatVisibility:{lootVoting:true}};
 assert.equal(resolve(final,false,null,null,{visibilityMode:"immediate"},Date.now(),M,true,telemetry),final);
 assert.equal(resolve(final,false,null,null,{visibilityMode:"immediate"},Date.now(),M,false,telemetry),null);

}
console.log("PASS detached evidence, archive metadata changes and result retention");
{
 const native=read("native/companion_settings.rs");
 const ids=JSON.parse(part(native,"COMPANION_ASSISTANT_IDS: &[&str] = ",";").split(" = &")[1].replace(/,\s*\]/,"]"));
 assert.equal(new Set(ids).size,10);assert(ids.includes("combat-pulse")&&ids.includes("cleric-helper"));
 assert(native.includes('key.starts_with("meter-final-")'));
 assert(native.includes('"combat-combos-v1"'));
 const prepare=read("scripts/prepare.mjs");
 assert(prepare.includes('values.insert("dpsMeter.pluginsDisabled".into(), companion_all_disabled())'));
 assert(prepare.includes('state.settings.set_batch_durable(&[(DISABLED_KEY,value)])'));
}
console.log("PASS single default registry, recovery queue preservation and durable switch staging");
