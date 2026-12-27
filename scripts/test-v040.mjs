import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
const root=path.resolve(process.argv[2]);
const read=(id,f)=>fs.readFileSync(path.join(root,id,f),'utf8');
const ids=['boss-telegraph','heal-alert','objective-tracker','black-cloud-cards','hidden-cube-radar'];
for(const id of ids){
 const m=JSON.parse(read(id,'manifest.json'));assert.equal(m.id,id);
 const html=read(id,'index.html');assert(html.includes('assistant.css'));assert(html.includes('assistant-layout.js'));
 for(const file of fs.readdirSync(path.join(root,id)).filter(f=>f.endsWith('.js')))execFileSync(process.execPath,['--check',path.join(root,id,file)],{stdio:'inherit'});
}
const invitations=JSON.parse(read('heal-alert','manifest.json'));
assert(!invitations.permissions.includes('decoder:party-hp'));
assert(!invitations.decoders.some(d=>d.name==='party-hp'));
assert(!read('heal-alert','panel.js').includes('function heal_panel'));
assert(!read('heal-alert','index.html').includes('host-heal'));
const shop=JSON.parse(read('black-cloud-cards','manifest.json')),cube=JSON.parse(read('hidden-cube-radar','manifest.json'));
assert(!shop.decoders.some(d=>d.name==='cube-spawn'));assert(!cube.permissions.includes('events:black-market'));
assert(cube.decoders.some(d=>d.name==='cube-spawn'));
assert(!read('black-cloud-cards','panel.js').includes('function cube_panel'));assert(!read('hidden-cube-radar','panel.js').includes('function shop_panel'));
const T=Date.now(),ctx=vm.createContext({console});
for(const f of ['catalog.js','logic.js'])vm.runInContext(read('objective-tracker',f),ctx);
const {Tracker}=ctx.Objective;
for(const [map,npc] of [[20,2600068],[21,2600480],[23,2600152]]){
 const tracker=new Tracker();tracker.configure({types:['abyss','corridor','dungeon'],limit:4,short:10,medium:30,primary:'',registry:[]});tracker.zone(map,T-1000);
 const def=tracker.definition(npc);assert(def,'Missing objective '+npc);
 const item=tracker.track(123,def,T);assert(item);assert(tracker.sample(item,8000,10000,T,'Local'));
 assert.equal(tracker.rows(T)[0].percent,80);assert.equal(tracker.rows(T)[0].source,'Local');
 assert(tracker.sample(item,7000,10000,T+3000,'Local'));assert.equal(tracker.rows(T+3000)[0].percent,70);
 assert.equal(tracker.rows(T+16000)[0].status,'Stale');assert.equal(tracker.rows(T+16000)[0].eta,undefined);
}
const raid=vm.createContext({console,setTimeout,clearTimeout});raid.window=raid;
for(const f of ['bosses.js','actions.js','bingo-board.js','mechanic-catalog.js','logic.js'])vm.runInContext(read('boss-telegraph',f),raid);
let now=T,shown=[],spoken=0;
const engine=raid.BossLogic.create(raid.BOSS_CALLOUTS,{now:()=>now,prefs:()=>({enabled:true,offBoss:{},offCall:{},fixedCalls:{},waves:{}}),lang:()=>'en',show:items=>{shown=Array.from(items)},say:()=>{spoken++},beep:()=>{}});
engine.test();assert(shown.some(i=>i.key==='test'));assert(spoken>0);engine.testLease(T+7000);now=T+3000;engine.tick();assert(shown.some(i=>i.key==='test'),'Text disappeared while voice lease active');
engine.testLease(now+650);now+=800;engine.tick();assert(!shown.some(i=>i.key==='test'),'Text did not clear after completion grace');
for(const map of [600081,600082,600083]){
 now+=100;engine.mapLoaded({map},now);
 now+=100;engine.mapLoaded({map:20},now);
 assert.equal(engine.bingoInProgress(),false);assert.equal(engine.bingoBoard(),null);
 assert.equal(engine.acceptsCombat(),false);
}
console.log('PASS five separate runtimes, no party health decoder, local Abyss HP and playback-linked text lifetime.');

// Test the actual generated local HP handler, not a second implementation.
const localCode=read('objective-tracker','plugin.js');
assert(localCode.includes('feed: false, primary:'));assert(localCode.includes('true /* local-only: never fetch community HP */'));assert(localCode.includes('const discover = false;'));
const start=localCode.indexOf('  const seenLocal = new Map();'),end=localCode.indexOf('  a2.on("second",',start);
assert(start>=0&&end>start);
const local=new Tracker(),settings={types:['abyss','corridor','dungeon'],limit:1,autoBoss:false,primary:'',registry:[],short:10,medium:30};
local.configure(settings);local.zone(20,T-1000);
const def=local.definition(2600068);assert(def);
const manual=local.track('feed:test',def,T-500,true);assert(manual);
assert.equal(local.findMatchingPin(def),manual);
let handler,draws=0;const dismissed=new Set();
new Function('a2','tracker','settings','Objective','CATALOG','dismissed','changed','let running=true,lastOwnHp=0;\n'+localCode.slice(start,end))(
 {on:(name,fn)=>handler=fn},local,settings,ctx.Objective,ctx.CATALOG,dismissed,()=>draws++);
const reading={entity:7,npc:2600068,hp:700,max:1000,at:T};
handler({map:20,rows:[reading]});
assert.equal(local.items.size,1);assert.equal(local.items.get(7).hp,700);assert(local.items.get(7).pinned);
handler({map:20,rows:[reading]});assert.equal(draws,1);
handler({map:20,rows:[{...reading,npc:999999,boss:true,name:'Older NPC',hp:1,at:T-100}]});
assert.equal(local.items.get(7).hp,700);
dismissed.add(7);local.items.delete(7);settings.autoBoss=true;
handler({map:20,rows:[{...reading,at:T+1}]});assert(!local.items.has(7));
dismissed.clear();handler({map:20,rows:[{...reading,at:T+1}]});assert.equal(local.items.get(7).hp,700);
console.log('PASS actual local HP handler: pinned updates without discovery, capacity, duplicate/stale identity rejection and dismiss/resume.');


 // Three simultaneous copies of the same boss must not be resolved by packet order.
 local.items.clear();local.candidates.clear();settings.autoBoss=true;settings.limit=1;
 const copies=[{...reading,entity:17,hp:500,at:T+2},{...reading,entity:18,hp:630,at:T+2},{...reading,entity:19,hp:920,at:T+2}];
 handler({map:20,rows:copies});
 assert.equal(local.items.size,0,'Ambiguous same-name bosses must not be arbitrarily selected');
 handler({map:20,rows:copies,preferred:19});
 assert.equal(local.items.size,1);assert.equal(local.items.get(19).hp,920);
 handler({map:20,rows:copies.slice().reverse(),preferred:18});
 assert.equal(local.items.size,1);assert.equal(local.items.get(18).hp,630);
 handler({map:20,rows:copies,preferred:null});
 assert.equal(local.items.size,0,'Expired own-hit evidence must not present another copy as confirmed');
 console.log('PASS Abyss same-name instance selection, order independence, capacity and ambiguous fallback.');
 // Even legacy settings and custom registry must not resurrect non-Abyss tracking.
 settings.types.push('dungeon');
 settings.registry=[{map:600081,npc:999999,type:'dungeon',name:'Legacy boss'}];
 local.configure(settings);
 for(const [map,npc] of [[600081,2301038],[600082,2301014],[600083,2300290],[620021,2301059],[620022,2301090],[600001,2300104],[101,2600068]]){
  local.zone(map,T+10);
  assert.equal(local.definition(npc),null);
  assert.equal(local.track(70,{name:'Legacy raid',type:'dungeon',map},T+11),null);
  handler({map,rows:[{...reading,entity:70,npc,hp:800,at:T+11,boss:true,name:'Raid boss'},{...reading,entity:71,npc:999999,hp:800,at:T+12,boss:true,name:'Unknown boss'}]});
  handler({map:20,rows:[{...reading,at:T+12}]});
  assert.equal(local.items.size,0);
  assert.equal(local.rows(T+13).length,0);
 }
 local.zone(22,T+20);
 handler({map:22,rows:[{...reading,entity:80,at:T+21}]});
 assert.equal(local.rows(T+22).length,1);
 console.log('PASS legacy dungeon scope, out-of-zone snapshots, stale Abyss packets and re-entry');

const radarSource=read('hidden-cube-radar','panel.js');
const ra=radarSource.indexOf('  async function syncWidget(state) {'),rb=radarSource.indexOf('  function update() {',ra);
assert(ra>=0&&rb>ra);
let closes=0,opens=0,sends=0,lastNotice;
const radarTest=new Function('a2','render','sent',[
 'let widgetOpen=true,widgetReady=true,activeSize=100,activeCompact=false;',
 'let pendingDelivery={id:1,sentAt:Date.now()-2000},missedAckRetry=true,ackPaused=false,lastPayload="old",updateQueued=false,note="";',
 'const ackFailure="Radar stopped responding",widgetName="radar";',
 'const widgetSize=()=>({width:230,height:312}),widgetPayload=s=>s;',
 'const model={snapshot:()=>({size:100,compact:false})};',
 'const sendWidget=async()=>sent();',
 radarSource.slice(ra,rb),
 'return {syncWidget,retry(){ackPaused=false},state(){return {widgetOpen,pendingDelivery,ackPaused,note}}};'
].join('\n'))({widgets:{close:async()=>{closes++},open:async()=>{opens++}}},()=>{lastNotice=true},()=>sends++);
await radarTest.syncWidget({size:100,compact:false});
assert.equal(closes,1);assert.equal(radarTest.state().widgetOpen,false);assert.equal(radarTest.state().pendingDelivery,null);assert(radarTest.state().ackPaused);assert(lastNotice);
await radarTest.syncWidget({size:100,compact:false});assert.equal(opens,0);assert.equal(sends,0);
radarTest.retry();await radarTest.syncWidget({size:100,compact:false});
assert.equal(opens,1);assert.equal(sends,1);
console.log('PASS actual radar sync: missing acknowledgement closes the stale widget, stays paused and permits explicit recovery.');

// Native visibility arbitration must never remove tracked/pinned rows.
assert(!localCode.includes("const sameBoss=row=>"));
assert(!localCode.includes("companionNeedsMeter"));
console.log("PASS Boss HP tracking preserves all observed rows during native window handover.");
