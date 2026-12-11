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
for(const [map,npc] of [[20,2600068],[21,2600480],[23,2600152],[600081,2301038],[600082,2301014],[600083,2300290],[620021,2301059],[620022,2301090]]){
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
console.log('PASS five separate runtimes, no party health decoder, local HP across eight map/identity cases, and playback-linked text lifetime.');

// Test the actual generated local HP handler, not a second implementation.
const localCode=read('objective-tracker','plugin.js');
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
