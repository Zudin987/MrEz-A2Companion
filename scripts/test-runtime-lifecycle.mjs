import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const source=fs.readFileSync(new URL("../assistants/shared/runtime.js",import.meta.url),"utf8");
function fixture(overrides={}){
 let timerId=0,now=100000;
 const timers=new Map(),events=new Map(),windowEvents=new Map(),calls=[];
 const widgets={open:async()=>{calls.push("open")},close:async()=>{calls.push("close")},recover:async()=>{calls.push("recover")},send:async(name,payload)=>{calls.push(["send",payload])},...overrides};
 const Companion=vm.runInNewContext(source+"\nCompanion",{
  a2:{widgets,on:(name,fn)=>events.set(name,fn)},window:{addEventListener:(name,fn)=>windowEvents.set(name,fn)},
  Date:{now:()=>now},Math,JSON,setTimeout:(fn,ms)=>{const id=++timerId;timers.set(id,{fn,ms});return id;},clearTimeout:id=>timers.delete(id)
 });
 const tick=async()=>{for(let i=0;i<20;i++)await Promise.resolve()};
 return {Companion,timers,events,windowEvents,calls,tick,fire(ms){for(const [id,t] of timers)if(t.ms===ms){timers.delete(id);now+=ms;t.fn();return;}throw Error("No timer "+ms);}};
}
{
 const f=fixture(),overlay=f.Companion.overlay("meter",{width:100,height:100});
 await overlay({value:1});assert.equal(f.calls[0],"open");
 const packet=f.calls[1][1];assert(packet.companionDelivery>0);
 f.events.get("widget-message")({name:"meter",data:{companionDelivery:packet.companionDelivery}});
 assert.equal(f.timers.size,0);
 await overlay({value:1});assert.equal(f.calls.length,2,"unchanged state suppressed");
 await overlay(null);assert.equal(f.calls.at(-1),"close");
}
{
 let resolveOpen;const f=fixture({open:()=>new Promise(r=>resolveOpen=r)}),overlay=f.Companion.overlay("meter",{width:100,height:100});
 const opening=overlay({value:1});await overlay(null);resolveOpen();await opening;
 assert.deepEqual(f.calls,["close"],"off during open cannot send stale content");
 assert.equal(f.timers.size,0);
}
{
 let attempts=0;const f=fixture({recover:async()=>{attempts++;if(attempts===1)throw Error("temporary host failure");}}),overlay=f.Companion.overlay("meter",{width:100,height:100});
 await overlay({value:1});f.fire(7000);f.fire(300);await f.tick();
 assert.equal(attempts,1);f.fire(600);await f.tick();assert.equal(attempts,2,"recovery must be retried before sending");
 assert.equal(f.calls.filter(x=>Array.isArray(x)).length,2);
 f.windowEvents.get("pagehide")();assert.equal(f.timers.size,0);const count=f.calls.length;await overlay({value:2});assert.equal(f.calls.length,count,"destroyed iframe cannot restart overlays");
}
console.log("PASS shared runtime: acknowledgement, deduplication, off-during-open, failed recovery retry and teardown");
