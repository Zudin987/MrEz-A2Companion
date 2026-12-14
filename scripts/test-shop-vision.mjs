import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const root={window:{}};
vm.runInNewContext(fs.readFileSync(new URL("../assistants/black-cloud-cards/shop-vision.js",import.meta.url),"utf8"),root);
const vision=root.window.CompanionShopVision;
const rect={x:100,y:40,width:1280,height:720};
const frame=(kind,area=rect)=>({rect:area,colors:Array.from({length:960},(_,i)=>{
 const x=i%40,y=Math.floor(i/40);
 if(kind==="blank")return 0;
 if(kind==="closed")return i%2?0x94ddef:0x816125;
 if(x>=14&&x<=26&&y>=6&&y<=17&&kind==="purchase")return (x+y)%2?0x782585:0x6b5f9c;
 return (x+y)%2?0x2a2c31:0x76664e;
})});
const layout=[{x:130,y:240,width:90,height:140}];
const blocked=vision.blockedPoints(rect,layout);
assert(blocked.size>0);
assert.equal(vision.learn([frame("grid"),frame("grid")],[frame("grid"),frame("grid")],blocked),null);
assert.equal(vision.learn([frame("grid"),frame("grid")],[frame("blank"),frame("blank")],blocked),null);
assert.equal(vision.learn([frame("grid"),frame("grid")],[frame("purchase"),frame("purchase",{...rect,width:1920})],blocked),null);
const profile=vision.learn([frame("grid"),frame("grid")],[frame("purchase"),frame("purchase")],blocked);
assert(vision.validProfile(profile));
assert(profile.differences.length<=40&&profile.differences.every(([i])=>!blocked.has(i)));
assert.equal(vision.classify(frame("grid"),profile),"grid");
assert.equal(vision.classify(frame("purchase"),profile),"purchase");
assert.equal(vision.classify(frame("closed"),profile),"unknown");
assert.equal(vision.classify(frame("blank"),profile),"unknown");
assert.equal(vision.classify(frame("grid",{x:0,y:0,width:2560,height:1440}),profile),"grid");
assert.equal(vision.classify(frame("grid"),{...profile,differences:[[10001,1,2]]}),"unknown");
console.log("Black Cloud pixel matching, capture guards and normalized viewport passed.");


 // Exercise the actual capture controller with deterministic timers.
 const nodes=new Map(), timers=new Map();let timerId=0, reads=0,writes=0,mode="grid",expiredCount=0,clock=10000;
 const get=id=>{if(!nodes.has(id))nodes.set(id,{textContent:"",dataset:{},hidden:false,disabled:false,closest:()=>null,focus(){}});return nodes.get(id)};
 const schedule=(fn,ms)=>{const id=++timerId;timers.set(id,{fn,ms});return id;};
 const clear=id=>timers.delete(id);
 const fakeWindow={CompanionShopVision:vision};
 new Function("window","setTimeout","clearTimeout","Date",fs.readFileSync(new URL("../assistants/black-cloud-cards/shop-visibility.js",import.meta.url),"utf8"))(fakeWindow,schedule,clear,{now:()=>clock});
 const controller=fakeWindow.createShopVisibility({get,sample:async()=>{reads++;return frame(mode)},storage:{get:async()=>profile,set:async()=>{writes++}},eligible:()=>true,blockedRegions:()=>[],change:()=>{},expired:()=>{expiredCount++},closeBadges:()=>{}});
 await controller.load();assert(controller.enabled());
 get("shop-vision-grid").onclick();assert.equal(get("shop-vision-cancel").hidden,false);
 get("shop-vision-cancel").onclick();assert.equal(get("shop-vision-cancel").hidden,true);
 for(const [id,t] of [...timers]){timers.delete(id);t.fn();}
 await Promise.resolve();await Promise.resolve();
 assert.equal(reads,0);assert.equal(writes,0);assert(controller.enabled());assert.match(get("shop-vision-status").textContent,/cancelled/i);
 controller.watch(true);
 const tick=async()=>{const [id,t]=[...timers][0];timers.delete(id);t.fn();for(let i=0;i<12;i++)await Promise.resolve();};
 await tick();assert.equal(controller.allowed(),false);
 await tick();assert.equal(controller.allowed(),true);assert.match(get("shop-live-status").textContent,/grid confirmed/i);
 controller.watch(false);assert.equal(timers.size,0);assert.match(get("shop-live-status").textContent,/detection idle/i);
 const savedStatus=get("shop-vision-status").textContent;mode="closed";controller.watch(true);await tick();clock+=2600;await tick();assert.equal(expiredCount,1);assert.equal(controller.allowed(),false);assert.equal(get("shop-vision-status").textContent,savedStatus);controller.watch(false);
 get("shop-vision-reset").onclick();assert.equal(get("shop-reset-review").hidden,false);
 get("shop-reset-keep").onclick();await get("shop-reset-confirm").onclick();assert.equal(writes,0);assert(controller.enabled());
 get("shop-vision-reset").onclick();await get("shop-reset-confirm").onclick();assert.equal(writes,1);assert(!controller.enabled());
 console.log("PASS shop cancel preserves saved calibration; actual polling stops when idle");
