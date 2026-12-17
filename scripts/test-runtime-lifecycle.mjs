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

{
 const widgetSource=fs.readFileSync(new URL("../assistants/shared/widget.js",import.meta.url),"utf8");
 let width=100,resolveFirst,calls=[],observerCallback,events=new Map(),timers=new Map(),id=0;
 const box={getBoundingClientRect:()=>({width,height:40}),addEventListener:()=>{}};
 const env={document:{querySelector:()=>box},window:{addEventListener:(n,fn)=>events.set(n,fn)},ResizeObserver:class{constructor(fn){observerCallback=fn}observe(){}disconnect(){}},a2:{widget:{area:rect=>{calls.push(rect.width);return calls.length===1?new Promise(r=>resolveFirst=r):Promise.resolve()},post:async()=>{}},on:()=>{},ready:async()=>{}},setTimeout:(fn,ms)=>{timers.set(++id,{fn,ms});return id},clearTimeout:id=>timers.delete(id),JSON,Math,Number,Promise};
 vm.runInNewContext(widgetSource,env);
 const flush=async()=>{for(let i=0;i<20;i++)await Promise.resolve()};
 const resize=async w=>{width=w;observerCallback();for(const [id,t] of timers){if(t.ms===40){timers.delete(id);t.fn();break;}}await flush();};
 await resize(100);await resize(110);await resize(120);assert.deepEqual(calls,[100]);
 resolveFirst();await flush();assert.deepEqual(calls,[100,120],"resize IPC must send only newest pending size");
 events.get("pagehide")();await resize(130);assert.deepEqual(calls,[100,120],"disposed widget must not send area");
}
console.log("PASS shared widget: coalesced resize IPC and disposal");
