import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const pluginSource=fs.readFileSync(path.join(process.argv[2],'src-tauri/src/plugins/mod.rs'),'utf8');
assert(!pluginSource.includes('start_companion_objectives'),'Objective tracker must share the host heartbeat');
assert(pluginSource.includes('if objectives_enabled {companion_objectives_tick(&app,&state);}'),'Objective snapshot must be gated by its enabled state');
assert(pluginSource.includes('if id=="cleric-helper" && !enabled {state.data_storage.companion_cleric_disable();}'),'Disabling Cleric Helper releases its native caches immediately');
const widgetSource=fs.readFileSync(path.join(process.argv[2],'src-tauri/src/plugins/widgets.rs'),'utf8');
assert(widgetSource.includes('static CALLOUT_CLOSE_EPOCH'),'Callout idle retirement generation missing');
assert(widgetSource.includes('super::companion_policy::callout_retirement_allowed('),'Retirement must use canonical map gating');
assert(widgetSource.includes('if !outside_raid(){continue}')&&widgetSource.includes('if outside_raid(){break _opening}'),'Recheck map under the opening claim');
assert(widgetSource.includes('Duration::from_secs(60)'),'Callout renderer should retire only after an idle grace period');
assert(widgetSource.includes('if id=="boss-telegraph"&&name=="callout"'),'Callout-only retirement scope missing');
assert(widgetSource.includes('CALLOUT_CLOSE_EPOCH.fetch_add(1,std::sync::atomic::Ordering::Relaxed)'),'Callout reopen must cancel retirement');
const source=fs.readFileSync(path.join(process.argv[2],'public/src/js/pluginFrame.js'),'utf8');
assert(source.includes('convertFileSrc("", "mrezplugin")'));
assert(source.includes('a2plugin.cursor.'));
function harness(hello,id='hidden-cube-radar',docked=true){
 let timerId=0, created=0, removed=0, prepared=0;
 const timers=new Map(),listeners=new Set(),messages=[],frames=[],failures=[],invocations=[];
 const context={
  window:{__TAURI__:{core:{invoke:async(command,args)=>{invocations.push({command,args});return command==='plugin_companion_cleric_sound'?new ArrayBuffer(0):hello;},convertFileSrc:(_path,scheme)=>{assert.equal(scheme,'mrezplugin');return '/'}}},addEventListener:(n,fn)=>listeners.add(fn),removeEventListener:(n,fn)=>listeners.delete(fn)},
  document:{createElement(){created++;return {contentWindow:{postMessage:m=>messages.push(m)},attributes:{},setAttribute(k,v){this.attributes[k]=v;},remove(){removed++}}}},
  setTimeout(fn){timers.set(++timerId,fn);return timerId},clearTimeout(id){timers.delete(id)},
  localStorage:{getItem:()=>null,setItem(){}},console
 };
 vm.runInNewContext(source,context);
 const bridge=context.window.createPluginFrame({id,stage:{appendChild:f=>frames.push(f)},docked,onFailure:m=>failures.push(m),onReady:()=>prepared++});
 return {bridge,timers,listeners,frames,messages,failures,invocations,get prepared(){return prepared},get created(){return created},get removed(){return removed},async ready(){await this.request('ready');},async request(call){
  const fn=[...listeners][0];await fn({source:frames[0].contentWindow,data:{a2:1,id:1,call,args:[]}});
 }};
}
let resolve;const pending=new Promise(r=>resolve=r);const late=harness(pending);
const starting=late.bridge.start();late.bridge.destroy();resolve({manifest:{permissions:[]},replay:[]});await starting;
assert.equal(late.created,0);assert.equal(late.timers.size,0);assert.equal(late.listeners.size,0);
const flood=harness({});
for(let i=1;i<=300;i++)flood.bridge.receive({event:'decoded:example',seq:i,data:{}});
assert.equal(flood.failures.length,1);flood.bridge.destroy();assert.equal(flood.timers.size,0);assert.equal(flood.listeners.size,0);
const valid=harness({manifest:{permissions:['decoder:shop-map-loaded']},replay:[],run:'test',companionMap:1010,game:true});
await valid.bridge.start();assert.equal(valid.created,1);assert.equal(valid.frames[0].attributes.sandbox,"allow-scripts allow-downloads");assert.equal(valid.prepared,0);await valid.ready();await valid.ready();assert.equal(valid.prepared,1);
assert(valid.messages.some(m=>m.event==='decoded:shop-map-loaded'&&m.data.map===1010),'Initial map snapshot missing');
assert.equal(valid.timers.size,0);valid.bridge.destroy();assert.equal(valid.removed,1);assert.equal(valid.listeners.size,0);
const timeout=harness({});for(const fn of timeout.timers.values())fn();
assert.equal(timeout.failures.length,1);timeout.bridge.destroy();assert.equal(timeout.listeners.size,0);
console.log('PASS prepared bridge: cancellation, bounded queue, initial radar map, normal readiness and timeout cleanup.');

for(const [id,docked,permissions,allowed] of [
 ['cleric-helper',true,['storage','widgets'],true],
 ['cleric-helper',true,['widgets'],false],
 ['cleric-helper',false,['storage','widgets'],false],
 ['dps-meter',true,['storage'],false]
]){
 const picker=harness({manifest:{permissions},replay:[],run:'test'},id,docked);
 await picker.bridge.start();await picker.ready();await picker.request('cleric.sound');
 assert.equal(picker.invocations.filter(r=>r.command==='plugin_companion_cleric_sound').length,allowed?1:0,'native sound picker must be scoped to the Cleric settings frame with storage permission');
 picker.bridge.destroy();
}
console.log('PASS prepared bridge: native Cleric Helper sound picker permissions.');
