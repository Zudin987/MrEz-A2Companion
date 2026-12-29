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
{
 const f=fixture(),overlay=f.Companion.overlay("meter",{width:100,height:100});
 await overlay({value:1});
 f.events.get("companionComfort")({hidden:true});await f.tick();
 assert.equal(f.calls.at(-1),"close");
 const count=f.calls.length;
 await overlay({value:2});await overlay({value:3});
 assert.equal(f.calls.length,count);
 f.events.get("companionComfort")({hidden:false});await f.tick();
 assert.equal(f.calls.at(-1)[1].value,3,"restore only the latest eligible view");
 f.events.get("companionComfort")({hidden:true});await f.tick();
 await overlay(null);
 f.events.get("companionComfort")({hidden:false});await f.tick();
 assert.equal(f.calls.at(-1),"close","do not resurrect expired views");
}
{
 const f=fixture(),messages=[],overlay=f.Companion.overlay("meter",{width:100,height:100},m=>messages.push(m));
 await overlay({value:1});
 for(const delay of [300,600]){f.fire(7000);f.fire(delay);await f.tick();}
 f.fire(7000);await f.tick();
 assert.equal(f.calls.at(-1),"close","exhausted recovery must close stale overlay");
 assert.equal(f.timers.size,0);assert.match(messages.at(-1),/paused/);
 const count=f.calls.length;await overlay({value:2});assert.equal(f.calls.length,count);
 await overlay(null);await overlay({value:3});assert.equal(f.calls.at(-2),"open");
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

{
 const widgetSource=fs.readFileSync(new URL("../assistants/shared/widget.js",import.meta.url),"utf8");
 let width=100,height=40,handleVisible=true,observerCallback,id=0;
 const calls=[],timers=new Map(),events=new Map();
 const anchor={getBoundingClientRect:()=>handleVisible?{width:24,height:24,left:4,top:3,right:28,bottom:27}:{width:0,height:0}};
 const box={querySelector:()=>anchor,getBoundingClientRect:()=>({width,height}),addEventListener(){}};
 const env={document:{querySelector:()=>box},window:{addEventListener:(n,f)=>events.set(n,f)},ResizeObserver:class{constructor(f){observerCallback=f}observe(){}disconnect(){}},a2:{widget:{area:async r=>calls.push(["area",r]),areas:async r=>calls.push(["areas",r]),post:async()=>{}},ready:async()=>{},on(){}},setTimeout:(fn,ms)=>{timers.set(++id,{fn,ms});return id},clearTimeout:id=>timers.delete(id),JSON,Math,Number,Promise};
 vm.runInNewContext(widgetSource,env);
 const resize=async()=>{observerCallback();for(const [id,t] of timers){if(t.ms===40){timers.delete(id);t.fn();break;}}for(let i=0;i<20;i++)await Promise.resolve();};
 await resize();assert.equal(calls.at(-1)[0],"areas");assert.equal(calls.at(-1)[1].length,2);
 assert.equal(calls.at(-1)[1][1].width,24);
 handleVisible=false;await resize();assert.equal(calls.at(-1)[0],"area","notice-only must clear the interactive region");
 width=height=0;await resize();assert.equal(calls.at(-1)[0],"areas");assert.equal(calls.at(-1)[1].length,0,"empty HUD must clear the native region");
 width=100;height=40;handleVisible=true;await resize();assert.equal(calls.at(-1)[1].length,2,"visible events restore the drag region");
 events.get("pagehide")();const count=calls.length;await resize();assert.equal(calls.length,count);
}
console.log("PASS Event Timer handle: visible, notice-only, empty, restored and teardown");

{
 // Replay the live training-dummy geometry path from the reported glitch.
 // A content update is not a native viewport resize acknowledgement.
 const src=fs.readFileSync(new URL("../assistants/dps-meter/render-widget.js",import.meta.url),"utf8");
 const events=new Map(),windowEvents=new Map(),rootEvents=new Map(),frames=new Map(),calls=[];
 let natural=340,id=0;
 const child={offsetHeight:natural,scrollHeight:natural,hidden:false};
 const properties=new Map();
 const style={maxHeight:"",getPropertyValue:k=>properties.get(k)||"",setProperty:(k,v)=>properties.set(k,v)};
 const root={style,children:[child],hidden:false,scrollTop:0,setAttribute(){},classList:{toggle(){}},
  append(e){this.children.push(e);e.isConnected=true;},addEventListener:(n,f)=>rootEvents.set(n,f),
  getBoundingClientRect(){return {width:500,height:style.maxHeight==="none"?natural:Number.parseFloat(properties.get("--detail-height"))||760};}};
 const env={document:{getElementById:()=>root,documentElement:{classList:{add(){}}},createElement:()=>({isConnected:false,setAttribute(){},addEventListener(){}})},
  a2:{widget:{name:"player-details",post:async data=>{calls.push(data);}},on:(n,f)=>events.set(n,f)},
  window:{addEventListener:(n,f)=>windowEvents.set(n,f)},innerWidth:500,innerHeight:340,
  MeterDetails:{render(_root,detail){natural=detail.height;child.offsetHeight=child.scrollHeight=natural;}},
  requestAnimationFrame:f=>{frames.set(++id,f);return id;},cancelAnimationFrame:n=>frames.delete(n),Math,Number,Array};
 vm.runInNewContext(src,env);
 const flush=async()=>{for(let guard=0;guard<12;guard++){const current=[...frames.values()];frames.clear();for(const f of current)f();for(let i=0;i<8;i++)await Promise.resolve();if(!frames.size)return;}throw Error("Resize feedback loop");};
 const push=async height=>{events.get("widget")({autoFit:true,detailSession:1,detail:{height},view:{id:"dummy"}});await flush();};
 const sizes=()=>calls.filter(e=>e.action==="details-size");
 await push(340);assert.equal(sizes().at(-1).height,340);
 await push(510);assert.equal(sizes().at(-1).height,528);
 const count=sizes().length;
 env.innerHeight=528;windowEvents.get("resize")();await flush();
 await push(380);await push(510);assert.equal(sizes().length,count,"Live updates and native height acknowledgements must not shrink/reopen the window");
 await push(380);rootEvents.get("click")({target:{closest:()=>true}});await flush();
 assert.equal(sizes().at(-1).height,380,"Explicit section change may shrink");
 windowEvents.get("pagehide")();await push(800);assert.equal(sizes().at(-1).height,380,"Disposed detail window must not resize");
}
console.log("PASS Player Details auto-fit: grow-only live geometry, no height acknowledgement loop, explicit shrink and teardown");

// The same bridge handles local layouts and cross-PC display transfers.
{
 const layout=fs.readFileSync(new URL("../dashboard/assistant-layout.js",import.meta.url),"utf8");
 const section=layout.slice(layout.indexOf(" const sizes=["),layout.indexOf(" const pageRoutes="));
 const fields={
  lock:{type:"checkbox",checked:false},
  share:{type:"checkbox",checked:true},
  scale:{type:"range",value:"90",min:"65",max:"140"},
  retention:{type:"select-one",value:"never"},
  overlay:{type:"checkbox",checked:false},
  "capture-abyss":{type:"checkbox",checked:false},
  "meterKeys":{type:"select-one",value:"alt",options:[{value:"alt"},{value:"off"}]}
 };
 let listener,reply;
 for(const field of Object.values(fields))field.dispatchEvent=()=>{};
 vm.runInNewContext(section,{window:{a2:{on:(_,fn)=>listener=fn},parent:{postMessage:value=>reply=value}},
  roots:()=>[{getElementById:key=>fields[key]}],stopped:false,Event});
 listener({ticket:1,layout:true,patch:{lock:true,share:false,scale:"125",overlay:true}});
 assert.equal(reply.values.lock,false);
 assert.equal(fields.lock.checked,true);
 assert.equal(fields.scale.value,"125");
 assert.equal(fields.share.checked,true);
 assert.equal(fields.overlay.checked,false);
 listener({ticket:2,layout:false,patch:{share:false,scale:"900",retention:"day","capture-abyss":true,meterKeys:"unknown"}});
 assert.equal(fields.scale.value,"125");assert.equal(fields.share.checked,false);
 assert.equal(fields.retention.value,"never");assert.equal(fields["capture-abyss"].checked,false);
 assert.equal(fields.meterKeys.value,"alt");
 assert(!Object.hasOwn(reply.values,"retention"));
 console.log("PASS display transfer isolates tracking, storage and layout scope");
}
