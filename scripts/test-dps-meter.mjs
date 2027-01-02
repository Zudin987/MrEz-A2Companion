import assert from "node:assert/strict";import vm from "node:vm";import fs from "node:fs";
const s=fs.readFileSync(new URL("../assistants/dps-meter/meter-logic.js",import.meta.url),"utf8");
const m=vm.runInNewContext(s+"\nMeterLogic");assert.equal(m.retentionStart("invalid"),0);
assert.equal(m.retentionStart("never"),0);
const wednesday=new Date(2026,11,9,13,30);
assert.equal(m.retentionStart("week",+wednesday),+new Date(2026,11,7));
assert.equal(m.retentionStart("day",+wednesday),+new Date(2026,11,9));
assert.equal(m.fmt(323000),"323K");assert.equal(m.elapsed(272000),"04:32");assert.equal(m.job("Elementalist"),"elementalist");assert.equal(m.job("Guardian"),"templar");assert.notEqual(m.color("Fighter"),m.color("Gladiator"));
assert.equal(m.rows({rows:Array.from({length:100},(_,id)=>({id,damage:100}))}).length,20);
let h=[];for(let i=0;i<100;i++)h=m.archive(h,{id:String(i),rows:[{damage:100}]});assert.equal(h.length,30);
h=m.archive(h,{id:"99",rows:[{damage:200}]});assert.equal(h.length,30);assert.equal(h[0].rows[0].damage,200);
const large={id:"large",rows:[{damage:1,skills:Array.from({length:96},()=>({name:"x".repeat(1024)}))}]};let big=[];for(let i=0;i<10;i++)big=m.archive(big,{...large,id:String(i)});assert(JSON.stringify(big).length<=225000);console.log("Meter model bounds passed");
assert.equal(m.fmt(1.2e12),'1.20T');assert.equal(m.fmt(1.2e15),'1.20Q');

const rate=m.rates({hits:90,crits:45,misses:5,resists:5});assert.equal(rate.crit,50);assert.equal(rate.hit,90);assert.equal(m.rates({skills:[{hits:10,crits:3}]}).hit,null);let acc=m.sample(null,{id:"1",last:1,ping:40,fps:100});acc=m.sample(acc,{id:"1",last:1,ping:90,fps:20});acc=m.sample(acc,{id:"1",last:2,ping:60,fps:80});assert.equal(m.averages(acc).ping,50);assert.equal(m.averages(acc).fps,90);assert.equal(m.retentionStart("never"),0);

for(const [metric,value,expected] of [["ping",99,"good"],["ping",100,"warn"],["ping",150,"warn"],["ping",151,"bad"],["fps",29,"bad"],["fps",30,"warn"],["fps",60,"warn"],["fps",61,"good"],["ping",null,"unknown"],["fps",NaN,"unknown"]])assert.equal(m.telemetryTone(metric,value),expected);

const ranked=Array.from({length:10},(_,id)=>({id,own:id===9}));assert.deepEqual(Array.from(m.filtered(ranked,"top5"),r=>r.id),[0,1,2,3,9]);assert.equal(m.filtered(ranked,"mine")[0].id,9);assert.equal(m.enrage({mapId:1,npc:2,duration:60000,killEta:90000,boss:true,captureScope:"self",initialHpPercent:100,hpStale:false,hpAgeMs:0},{"1:2":300}).margin,150000);assert.equal(m.enrage({mapId:1,npc:2,duration:60000},{}),null);

const sampleRows=[{id:1,damage:100,dps:50,share:50},{id:2,damage:60,dps:30,share:30},{id:3,damage:40,dps:20,share:20}];
assert.equal(m.ratio(sampleRows[0],"dps",50,"leader"),1);
assert.equal(m.ratio(sampleRows[1],"dps",50,"leader"),.6);
assert.equal(m.ratio(sampleRows[1],"dps",50,"share"),.3);
assert.equal(m.percentage(sampleRows[1],"dps",50,"share"),"30.0%");
assert.equal(m.percentage(sampleRows[1],"dps",50,"leader"),"60.0%");
assert.equal(m.percentage(sampleRows[1],"dps",0,"leader"),"—");
assert.equal(m.ratio({dps:0},"dps",0,"leader"),0);
assert.equal(m.format(833333,"full"),"833,333");
assert.equal(m.format(833333,"compact"),"833.3K");
assert.equal(m.format(833333,"millions"),"0.83M");
const sanitized=m.appearance({barShape:"rounded",barOpacity:200,rowHeight:15,record:false,lock:true,width:640,animation:"nope"});
assert.deepEqual(JSON.parse(JSON.stringify(sanitized)),{barShape:"rounded",barOpacity:100,rowHeight:20});
assert.equal(m.appearance({rowHeight:0}).rowHeight,0);
 assert.equal(m.appearance({animation:"legacy",motion:false}).animation,"instant");
 assert.equal(m.appearance({animation:"slow"}).animation,"smooth");
 assert.equal(m.appearance({numberFormat:"compact"}).numberFormat,"original");
 assert.equal(m.appearance({numberFormat:"millions",barDirection:"right"}).numberFormat,"millions");
assert.equal(m.appearance({barOpacity:-1}).barOpacity,-1);
console.log("Appearance calculations, formats and preset bounds passed");

const rolling={rollingPerformance:{ping:61,fps:60,windows:{30:{ping:51,fps:64},60:{ping:52,fps:63},300:{ping:58,fps:62}}}};
for (const [window,ping] of [[30,51],[60,52],[300,58],[600,61]])assert.equal(m.rollingPerformance(rolling,window).ping,ping);
assert.equal(m.rollingPerformance({rollingPerformance:{ping:61}},30).ping,undefined);
assert.equal(m.performanceWindow("60"),60);
assert.equal(m.performanceLabel(42),"10 min");
for(const width of [320,398,470,640])assert(!m.visibleColumns(width,{showNow:true}).now,"Recent DPS belongs in tooltips");
assert.equal(m.visibleColumns(470,{showDamage:true}).damage,true);
assert.equal(m.visibleColumns(470,{showDamage:true,metric:"damage"}).damage,false);

assert.equal(m.appearanceDefaults.meterStyle,"standard");
assert.equal(m.appearanceDefaults.headerStyle,"original");
assert.equal(m.appearanceDefaults.barFill,"original");
assert.deepEqual(JSON.parse(JSON.stringify(m.cosmeticPatch({headerStyle:"portrait",barFill:"satin",record:false}))),{barFill:"satin",headerStyle:"portrait"});
assert.equal(m.appearance({headerStyle:"silk"}).headerStyle,"silk");
assert.equal(m.appearance({headerStyle:"unknown"}).headerStyle,undefined);
assert.equal(m.appearance({meterStyle:"combat"}).meterStyle,"combat");
assert.equal(m.appearance({meterStyle:"unknown"}).meterStyle,undefined);

const historySource=fs.readFileSync(new URL('../assistants/dps-meter/history-storage.js',import.meta.url),'utf8');
const History=new Function(historySource+'\nreturn CompanionHistory;')();
const stored=new Map();
let blocked=null;
const disk={
 get:async key=>structuredClone(stored.get(key)??null),
 set:async(key,value)=>{
  if(key===blocked)throw Error("simulated failed write");
  if(value===null)stored.delete(key);else stored.set(key,structuredClone(value));
 }
};
const reopen=()=>History.open(disk,f=>({id:f.id,key:History.fightKey(f.id),last:f.last}));
const fight={id:"fight:123",last:123,rows:[]};
blocked="meter-history-index-v2";
await assert.rejects(reopen().save(fight),/failed write/);
assert(stored.has(History.fightKey(fight.id)),"fight file must survive the failed index write");
blocked=null;
assert.deepEqual((await reopen().recover()).map(f=>f.id),[fight.id]);
assert(!stored.has("meter-history-intent-v1"));
blocked=History.fightKey(fight.id);
await assert.rejects(reopen().remove([fight]),/failed write/);
assert(stored.has(blocked),"interrupted deletion must retain the cleanup intent");
blocked=null;
assert.deepEqual(await reopen().recover(),[]);
assert(!stored.has(History.fightKey(fight.id)));
const prior={...fight,last:50};
await reopen().save(prior);
blocked=History.fightKey(prior.id);
await assert.rejects(reopen().save(fight),/failed write/);
blocked=null;
assert.equal((await reopen().recover())[0].last,prior.last,"do not index a write that never committed");
console.log("PASS fight history recovers interrupted saves and deletions");

// Durable final intent: crash after intent, before record or index commit.
const finalFight={...fight,last:456,ended:true};
blocked=History.fightKey(fight.id);
await assert.rejects(reopen().save(finalFight,{durable:true}),/failed write/);
assert.equal(stored.get("meter-history-intent-v1").record.last,456);
blocked=null;
assert.equal((await reopen().recover())[0].last,456);
assert.equal(stored.get(History.fightKey(fight.id)).ended,true);
assert(!stored.has("meter-history-intent-v1"));
blocked="meter-history-index-v2";
await assert.rejects(reopen().save({...finalFight,last:789},{durable:true}),/failed write/);
blocked=null;
assert.equal((await reopen().recover())[0].last,789);
// Explicitly deleting a pending final must not resurrect the record.
blocked=History.fightKey(fight.id);
await assert.rejects(reopen().save({...finalFight,last:900},{durable:true}),/failed write/);
blocked=null;
assert.deepEqual(await reopen().remove([fight]),[]);
assert(!stored.has(History.fightKey(fight.id)));
assert(!stored.has("meter-history-intent-v1"));
// A user can remove a different saved record to free room for a blocked final.
const other={id:"other",last:10,rows:[]};
await reopen().save(other);
blocked=History.fightKey(fight.id);
await assert.rejects(reopen().save(finalFight,{durable:true}),/failed write/);
await assert.rejects(reopen().remove([other]),/failed write/);
assert(!stored.has(History.fightKey(other.id)));
assert.equal(stored.get("meter-history-intent-v1").record.id,fight.id);
blocked=null;
assert.deepEqual((await reopen().recover()).map(f=>f.id),[fight.id]);
assert(!stored.has("meter-history-intent-v1"));
// A failed intent write must never claim the new final is durable.
blocked="meter-history-intent-v1";
await assert.rejects(reopen().save({...finalFight,last:999},{durable:true}),/failed write/);
blocked=null;
assert.equal((await reopen().recover())[0].last,456);
console.log("PASS durable final intent replay, explicit deletion, space recovery and failed journal write");

// Model the distinct normal and transaction budgets at a tiny scale. The
// normal record quota can block a save while the intent still fits; deleting
// a different record must recover the final, not silently discard it.
const quotaFiles=new Map();
const normalBudget=700,transactionBudget=1800;
const bytes=v=>Buffer.byteLength(JSON.stringify(v));
const quotaDisk={
 get:async k=>structuredClone(quotaFiles.get(k)??null),
 set:async(k,v)=>{
  if(v===null){quotaFiles.delete(k);return;}
  const metadata=k==="meter-history-index-v2"||k==="meter-history-intent-v1";
  const used=[...quotaFiles].reduce((n,[key,value])=>n+(key===k?0:bytes(value)),0);
  if(used+bytes(v)>(metadata?transactionBudget:normalBudget))throw Error("simulated storage full");
  quotaFiles.set(k,structuredClone(v));
 }
};
const quotaOpen=()=>History.open(quotaDisk,f=>({id:f.id,key:History.fightKey(f.id),last:f.last}));
const q1={id:"quota-old",last:1,rows:[],payload:"x".repeat(450)};
const q2={id:"quota-new",last:2,rows:[],payload:"y".repeat(230)};
await quotaOpen().save(q1);
await assert.rejects(quotaOpen().save(q2,{durable:true}),/storage full/);
assert.equal(quotaFiles.get("meter-history-intent-v1").record.id,q2.id);
assert.equal((await quotaOpen().remove([q1]))[0].id,q2.id);
assert(!quotaFiles.has(History.fightKey(q1.id)));
assert(!quotaFiles.has("meter-history-intent-v1"));
console.log("PASS reserved transaction quota supports explicit cleanup and recovery");


const historyFixtures=[{id:"a",targetName:"Boss A",last:1000,ownDps:100,ownDamage:500,total:1000,duration:5000,outcome:"kill",players:["Example"],ownClass:"cleric",dummy:false,partySize:4,performance:{ping:50}},{id:"b",targetName:"Boss B",last:2000,ownDps:200,duration:10000,outcome:"wipe",players:["Other"],ownClass:"ranger",dummy:true,partySize:1},{id:"legacy",targetName:"Boss A",last:3000}];
assert.deepEqual(m.historyFilter(historyFixtures,{boss:"Boss A",sort:"recent"}).map(x=>x.id),["legacy","a"]);
assert.deepEqual(m.historyFilter(historyFixtures,{player:"example",job:"cleric",outcome:"kill",party:"group",type:"boss"}).map(x=>x.id),["a"]);
assert.deepEqual(m.historyFilter(historyFixtures,{minDps:150,sort:"dps"}).map(x=>x.id),["b"]);
assert.deepEqual(m.historyFilter(historyFixtures,{sort:"ping"}).map(x=>x.id),["a","legacy","b"]);
assert.equal(m.historyMetadata({rows:[{name:"Cleric",job:"cleric",own:true,damage:1}]}).ownClass,"cleric");
assert.equal(m.compareFights({targetName:"A",rows:[{name:"A",job:"cleric",own:true,damage:1,dps:1}]},{targetName:"A",rows:[{name:"A",job:"cleric",own:true,damage:2,dps:2}]}).dps,1);
console.log("PASS encounter filters, missing legacy metadata and comparison");

assert.equal(m.rows({captureScope:"nearby",rows:Array.from({length:100},(_,id)=>({id,damage:100}))}).length,32);
const pbView={initialHpPercent:100,rosterConfirmed:true,groupCoverage:true,serverId:7,npc:7,mapId:600001,captureScope:"party",rows:[{name:"Me",job:"Cleric",own:true,damage:100,dps:100}]};
const pbRecord={initialHpPercent:100,rosterConfirmed:true,groupCoverage:true,serverId:7,id:"good",npc:7,mapId:600001,captureScope:"party",ownClass:"cleric",ownName:"Me",ownDps:100,outcome:"kill"};
assert.equal(m.personalBest([pbRecord,{...pbRecord,id:"different",captureScope:"nearby",ownDps:999},{...pbRecord,id:"truncated",truncated:true,ownDps:999}],pbView).id,"good");
assert.equal(m.personalBest([{...pbRecord,truncated:true}],pbView),null);
console.log("PASS extended actor bounds and matching-record personal bests");

const effectRow={hits:3,damage:255,effectsV1:[3,2,1,1,1,1,1,1,1,1,1,180,50,25,100,80,0]};
const eff=m.effectiveness(effectRow);assert.equal(eff.double,50);assert.equal(eff.multi,50);assert.equal(eff.criticalAverage,100);assert.equal(eff.noncriticalAverage,80);assert.deepEqual({...eff.composition},{primary:180,extra:50,dot:25});assert.equal(m.effectiveness({hits:3,damage:255}),null);assert.equal(m.effectiveness({...effectRow,hits:4}),null);assert.equal(m.effectiveness({...effectRow,effectsV1:[...effectRow.effectsV1.slice(0,16),1]}).composition,null);
const dummy={serverId:7,outcome:"timed",dummySeconds:60,targetName:"Dummy",npc:7,mapId:100001,dummy:true,duration:60000,captureScope:"self",rows:[{...effectRow,name:"Me",job:"cleric",own:true,dps:100}]};
const dummy2={...dummy,rows:[{...dummy.rows[0],effectsV1:[3,2,1,2,1,1,1,1,1,1,1,180,50,25,100,80,0]}]};
const diff=m.compareFights(dummy,dummy2);assert.equal(diff.changes.double,50);assert.equal(diff.training,true);assert.equal(diff.sameDuration,true);assert.equal(diff.comparable,true);assert.equal(m.compareFights(dummy,{...dummy2,truncated:true}).comparable,false);
console.log("PASS decoded effectiveness, composition, legacy compatibility and dummy comparison");

const visibilityFixture={id:"retained",duration:10000,elapsed:12000,idle:true,rows:[{id:1,damage:100,currentDps:10}]};
const frozen=m.freezeEncounter(visibilityFixture);assert.equal(frozen.retained,true);assert.equal(frozen.rows[0].currentDps,0);
assert.equal(m.visibleEncounter(null,frozen,{visibilityMode:"always",preserveEncounter:true},0,1000000),frozen);
assert.equal(m.visibleEncounter(null,frozen,{visibilityMode:"always",preserveEncounter:false},0,1000000),null);
assert.equal(m.visibleEncounter(visibilityFixture,null,{visibilityMode:"30"},1000,30999),visibilityFixture);
assert.equal(m.visibleEncounter(visibilityFixture,null,{visibilityMode:"30"},1000,31000),null);
assert.equal(m.visibilityMode(undefined,true),"immediate");
console.log("PASS visibility retention");
// The native menu exception must also keep the combat view, rather than
// allowing the independent after-combat timeout to replace it with Standby.
{
 const result={...visibilityFixture,id:"boss:1",mapId:600081,ended:true,outcome:"kill",total:100,rows:[{id:1,own:true,damage:100,dead:false}]};
 const prefs={overlay:true,preserveEncounter:true,visibilityMode:"30"};
 const now=60_000,select=(live,last,context,settings=prefs,mapId=600081)=>m.visibleEncounter(live,last,settings,1000,now,{mapId,combatVisibility:context});
 const vote={lootVoting:true,protectedEncounter:null},clear={lootVoting:false,protectedEncounter:result.id};
 const output=(shown,patch={})=>m.meterOutput({prefs,gameRunning:true,hasIdentity:true,live:result,shown,standbyForIdle:false,...patch}).kind;
 assert.equal(output(select(result,null,vote)),"fight","vote outlasts idle timeout");
 assert.equal(select(result,null,vote,{...prefs,visibilityMode:"immediate"}),result,"vote takes priority over immediate standby");
 assert.equal(output(select(result,null,clear)),"fight","unclassified boss-clear menu protects result");
 assert.equal(output(select(result,null,{})),"standby","normal timer resumes when menu/vote ends");
 assert.equal(output(select(result,null,vote),{standbyForIdle:true}),"standby","manual standby still wins");
 assert.equal(output(select(result,null,vote),{prefs:{...prefs,overlay:false}}),"hidden");
 const frozen=m.freezeEncounter(result);
 assert.equal(select(null,frozen,vote),frozen,"vote keeps retained result after target removal");
 assert.equal(select(null,frozen,vote,{...prefs,preserveEncounter:false}),null);
 assert.equal(select(null,frozen,vote,prefs,600082),null,"no stale result from another map");
 assert.equal(select(null,null,vote),null,"reset cannot resurrect a result");
 assert.equal(select({...result,dummy:true},null,vote),null,"training result not protected");
 const dead={...result,id:"boss:2",idle:false,ended:false,outcome:null,rows:[{id:1,own:true,dead:true},{id:2,own:false,damage:500}]};
 const continued={...dead,total:800,rows:[...dead.rows.slice(0,1),{id:2,own:false,damage:800}]};
 assert.equal(select(dead,null,{}),dead);
 assert.equal(select(continued,null,{}),continued,"party damage continues while own player is dead");
 const wipe={...continued,idle:true,ended:true,outcome:"wipe"};
 assert.equal(output(select(wipe,null,{protectedEncounter:wipe.id}),{live:wipe}),"fight","resurrection menu preserves wipe");
 assert.equal(select(wipe,null,{protectedEncounter:result.id}),null,"old encounter protection cannot carry over");
 assert.equal(select(wipe,null,{}),null,"revival/menu close restores timeout");
 const next={...dead,id:"boss:3",rows:[{id:1,own:true,dead:false}],total:10};
 assert.equal(select(next,wipe,clear),next,"new pull takes priority");
}
console.log("PASS voting/death result protection, standby, manual override and encounter resets");


const paceFixture={mapId:600082,npc:7,boss:true,groupSize:4,groupCoverage:true,rosterConfirmed:true,initialHpPercent:100,hpAgeMs:0,groupCurrentDps:100000,groupAverageDps:100000,captureScope:"party",hpCurrent:20000000,hpMax:30000000,hpStale:false,elapsed:100000};
const paceDurations={"600082:7":300,"600081:7":300,"600083:7":240};
const easyFixture={...paceFixture,mapId:600081,hpPercent:66,initialHpPercent:100,staggerPercent:50};
assert.equal(m.enrage(easyFixture,paceDurations),null);assert.equal(m.groupPace(easyFixture,paceDurations).required,null);assert.equal(m.bossIndicators(easyFixture,paceDurations).pace,null);assert.equal(m.bossIndicators(easyFixture,paceDurations).stagger,50);assert.equal(m.enrage({...paceFixture,mapId:600083},paceDurations).remaining,140000);assert.equal(m.groupPace(paceFixture,paceDurations).required,100000);assert.equal(m.groupPace(paceFixture,paceDurations).tone,"warn");
assert.equal(m.groupPace({...paceFixture,groupCurrentDps:89000},paceDurations).tone,"bad");assert.equal(m.groupPace({...paceFixture,groupCurrentDps:111000,groupSize:8},paceDurations).tone,"good");assert.equal(m.groupPace({...paceFixture,groupSize:8},paceDurations).label,"Force DPS");
assert.equal(m.groupPace({...paceFixture,hpStale:true},paceDurations).tone,"unknown");assert.equal(m.groupPace({...paceFixture,groupCoverage:false},paceDurations).tone,"unknown");assert.equal(m.groupPace({...paceFixture,mapId:20},paceDurations),null);assert.equal(m.groupPace({...paceFixture,mapId:100001},paceDurations),null);assert.equal(m.groupPace({...paceFixture,idle:true},paceDurations).tone,"unknown");assert.equal(m.groupPace(paceFixture,{}).tone,"unknown");assert.equal(m.groupPace({...paceFixture,retained:true},paceDurations),null);
const separate=m.groupPace({...paceFixture,groupCurrentDps:50000,smoothedDps:120000},paceDurations);
assert.equal(separate.current,50000);assert.equal(separate.paceRate,120000);assert.equal(separate.tone,"good");assert.equal(separate.ratio,1.2);
const badPace=m.groupPace({...paceFixture,groupCurrentDps:50000},paceDurations);
let stable=m.stablePace(null,separate,"fight:1",100000);assert.equal(stable.tone,"good");
stable=m.stablePace(stable,badPace,"fight:1",101000);assert.equal(stable.tone,"good");assert.equal(stable.pending,"bad");
stable=m.stablePace(stable,badPace,"fight:1",104000);assert.equal(stable.tone,"bad");
stable=m.stablePace(stable,{tone:"unknown",active:true},"fight:1",105000);assert.equal(stable.tone,"unknown");
assert.equal(m.stablePace(stable,separate,"fight:2",10000).tone,"good");
console.log("PASS enrage group pace and Raid Focus stability");

const indicatorFixture={...paceFixture,hpPercent:66.7,initialHpPercent:100,hpAgeMs:0,staggerPercent:78.4};
assert(Math.abs(m.bossIndicators(indicatorFixture,paceDurations).pace-100*2/3)<1e-9);
assert.equal(m.bossIndicators(indicatorFixture,paceDurations).stagger,78.4);
assert.equal(m.bossIndicators({...indicatorFixture,elapsed:300000},paceDurations).pace,0);
assert.equal(m.bossIndicators({...indicatorFixture,initialHpPercent:90},paceDurations).pace,null);
assert.equal(m.bossIndicators({...indicatorFixture,initialHpPercent:undefined},paceDurations).pace,null);
assert.equal(m.bossIndicators(indicatorFixture,{}).pace,null);
assert.equal(m.bossIndicators(indicatorFixture,paceDurations,false).pace,null);
assert.equal(m.bossIndicators({...indicatorFixture,staggerPercent:0},paceDurations).stagger,0);
assert.equal(m.bossIndicators({...indicatorFixture,staggerPercent:100},paceDurations).stagger,100);
for(const value of [null,undefined,-1,101,NaN,"70"])assert.equal(m.bossIndicators({...indicatorFixture,staggerPercent:value},paceDurations).stagger,null);
for(const patch of [{hpAgeMs:5001},{hpStale:true},{ended:true},{idle:true},{retained:true},{boss:false},{dummy:true},{hpPercent:0}]){
 const result=m.bossIndicators({...indicatorFixture,...patch},paceDurations);assert.equal(result.pace,null);assert.equal(result.stagger,null);
}
console.log("PASS boss pace and observed stagger visibility");

await import("./test-roadmap.mjs");
// A weighted rate and a leave-one-out change answer different questions.
{
 const skill=(code,hits,crits,dot=false)=>({code,hits,crits,dot,damage:1000,
  effectsV1:[hits,dot?0:hits,dot?0:crits,...Array(14).fill(0)]});
 const high=skill(1,40,40),low=skill(2,60,12),ticks=skill(3,50,0,true);
 const player={...skill(4,150,52),name:"Sol",own:true,id:4,misses:5,resists:1,skills:[high,low,ticks]};
 player.effectsV1[1]=100;
 const d=m.breakdown(player);
 assert.equal(d.crit,52);assert.equal(d.up.s,high);assert.equal(d.up.without,20);assert.equal(d.up.impact,32);
 assert.equal(d.down.s,low);assert.equal(d.down.impact,-48);assert.equal(d.data.get(ticks).impact,null);
 assert.equal(d.all.hit,15000/156);assert.equal(d.directHit,10000/106);assert.equal(d.periodic,50);
 assert.equal(m.breakdown({...player,skills:[high]}).up,null);
 assert.equal(m.breakdown({...player,omitted:100}).down,null);
 assert.equal(m.breakdown({...player,partialSkills:true}).down,null);
 assert.equal(m.breakdown({...high,skills:[high]}).up,null);
 assert.equal(m.breakdown({hits:0,crits:0,misses:1,resists:0}).crit,null);
 assert.equal(m.breakdown({hits:12,skills:[]}).crit,null);
 const old=m.breakdown({hits:150,crits:52,skills:[high,low,ticks]});
 assert.equal(old.flags,null);assert.equal(old.crit,5200/150);
 const watch=m.playerWatch(),v={id:"first",serverId:2,rows:[player]};
 watch.select(v,player);assert.equal(watch.update(v).status,"Live");
 assert.equal(watch.update({...v,idle:true}).status,"Final");
 assert.equal(watch.update(null).status,"Waiting");
 assert.equal(watch.update({...v,rows:[{...player,name:"Someone else"}]}).status,"Waiting");
 assert.equal(watch.update({...v,serverId:3}).status,"Waiting");
 assert.equal(watch.update({...v,id:"new",rows:[{...player,id:21}]}).row.id,21);
 const other={...player,own:false};watch.select(v,other);
 assert.equal(watch.update({...v,rows:[other]},true).status,"History");
 assert.equal(watch.update({...v,rows:[{...other,name:"Someone else"}]}).status,"Waiting");
 watch.clear();assert.equal(watch.update(v),null);
 console.log("PASS detail card: direct and periodic events, weighted impact, missing data, player identity and new pulls");
}

{const source=fs.readFileSync(new URL("../assistants/dps-meter/plugin.js",import.meta.url),"utf8");const start=source.indexOf("const captureDefaults="),end=source.indexOf("function syncTrackingPreset",start);const p=new Function(source.slice(start,end)+"return {captureDefaults,trackingPresets,trackingPreset}")();assert.deepEqual(Object.keys(p.trackingPresets),["party","all","abyss"]);assert.equal(p.trackingPreset({...p.captureDefaults,scope:"self"}),"custom");for(const [key,policy] of Object.entries(p.trackingPresets)){assert.equal(p.trackingPreset(policy),key);assert.equal(policy.protect,true);}assert.equal(p.trackingPresets.party.dummy,true);assert.equal(p.trackingPresets.party.targets,"boss");assert.equal(p.trackingPresets.abyss.abyss,true);assert.equal(p.trackingPresets.abyss.world,true);assert.equal(p.trackingPresets.abyss.targets,"all");assert.equal(p.trackingPresets.all.abyss,false);console.log("PASS tracking presets preserve safety and map to distinct capture policies");}

{const {buildSettingsIndex}=await import("./ux-settings-index.mjs");const os=await import("node:os"),path=await import("node:path");const dir=fs.mkdtempSync(path.join(os.tmpdir(),"companion-ux-index-"));try{fs.mkdirSync(path.join(dir,"dps-meter"));fs.writeFileSync(path.join(dir,"dps-meter","index.html"),'<label><span><b>Training duration</b><small>Reset after a trial</small></span><select id="capture-dummySeconds"></select></label><label><b>Invalid</b><input id="a.b"></label><button id="preview">Preview</button><label for="barOpacity">Bar opacity</label><input id="barOpacity"><label>Abyss<input id="capture-abyss"></label><label>Abyss<select id="theme-abyss"></select></label><button id="retention-confirm">Apply retention</button>');fs.writeFileSync(path.join(dir,"dps-meter","plugin.js"),'const cardLabels={standbyPhoto:"Show photo"};');const idx=buildSettingsIndex(dir);assert(idx.some(x=>x.task==="control-id:capture-dummySeconds"&&x.name.includes("Training duration")));assert(idx.some(x=>x.task==="control-id:standbyPhoto"));assert(!idx.some(x=>x.task.includes("a.b")||x.task.includes("retention-confirm")));assert(idx.some(x=>x.task==="control-id:barOpacity"));assert.equal(idx.filter(x=>x.name.includes("Abyss")).length,2);assert.equal(new Set(idx.map(x=>x.name)).size,idx.length);console.log("PASS static settings search indexes safe packaged control labels");}finally{fs.rmSync(dir,{recursive:true,force:true});}}

// Post-audit: only explicitly listed cosmetics may enter a cosmetic patch.
const cosmetic=m.cosmeticPatch({...m.appearanceDefaults,barShape:"rounded",barBasis:"leader",percentBasis:"leader",scale:125,overall:20,opacity:10,showHeader:false,showColumnLabels:false,showPerformance:false,standbyEnergy:false,standbyOpacity:10,iconStyle:"hidden",record:false,scope:"nearby"});
assert.equal(cosmetic.barShape,"rounded");
for(const key of ["barBasis","percentBasis","scale","overall","opacity","showHeader","showColumnLabels","showPerformance","standbyEnergy","standbyOpacity","iconStyle","record","scope"])assert(!Object.hasOwn(cosmetic,key),key+" must never enter cosmetic patch");
assert(m.cosmeticKeys.every(k=>m.appearanceKeys.includes(k)));console.log("PASS explicit cosmetic allowlist preserves protected settings");

const idleBase={prefs:{overlay:true,standby:true,standbyHideAbyss:true},gameRunning:true,hasIdentity:true,telemetry:{mapId:101},live:null,shown:null,quickFight:null,standbyForIdle:false};
for(const [label,patch,expected] of [
 ["idle field",{},"standby"],["Abyss",{telemetry:{mapId:20,outside:true}},"standby"],["unknown map",{telemetry:null},"standby"],["dungeon",{telemetry:{mapId:600081}},"standby"],["hidden dungeon",{telemetry:{mapId:600081},prefs:{...idleBase.prefs,standbyHideDungeon:true}},"standby"],["hidden world",{prefs:{...idleBase.prefs,standbyHideWorld:true}},"standby"],["disabled standby",{prefs:{...idleBase.prefs,standby:false}},"standby"],["Abyss allowed",{telemetry:{mapId:20},prefs:{...idleBase.prefs,standbyHideAbyss:false}},"standby"],["no character",{hasIdentity:false},"hidden"],["game closed",{gameRunning:false},"hidden"],["overlay off",{prefs:{...idleBase.prefs,overlay:false}},"hidden"],["live fight",{shown:{idle:false},live:{idle:false}},"fight"],["retained",{shown:{idle:true}},"fight"],["manual standby",{shown:{idle:true},standbyForIdle:true},"standby"],["saved encounter",{quickFight:{id:1}},"fight"]
])assert.equal(m.meterOutput({...idleBase,...patch}).kind,expected,label);
assert.equal(m.visibilityMode(undefined),"30");
for(const mode of ["full","energy","energy-ping","energy-average","ping","average","both","identity"]){
 const look=m.standbyLook({...m.appearanceDefaults,standbyInfo:mode,standbyPhoto:false,standbyIdentity:false,standbyRadius:0,standbyFollowScale:false});
 assert.equal(look.standbyInfo,mode);assert.equal(look.standbyPhoto,true);assert.equal(look.standbyIdentity,true);assert.equal(look.standbyRadius,9);assert.equal(look.standbyFollowScale,true);
}
assert.equal(m.standbyMode(undefined,{standbyEnergy:false,standbyPerformance:true}),"both");
assert.deepEqual([...m.standbySelection("metrics:energy,ping,fps,avgfps,jitter")],["energy","ping","fps"]);
assert.deepEqual([...m.standbySelection("metrics:fps,fps,invalid,jitter,event")],["fps","jitter","event"]);
assert.equal(m.standbyMode("metrics:energy,ping,average"),"full");
assert.equal(m.standbyMode("metrics:energy,ping,fps"),"metrics:energy,ping,fps");
assert.equal(m.standbyLook({standbyInfo:"metrics:fps,avgfps,jitter"}).standbyPerformance,true);
assert.equal(m.telemetryTone("jitter",26),"bad");
console.log("PASS effective meter output truth table and simple standby configuration");

// New activity looks are cosmetic. Preserve explicit or migrated full assignments only.
const baseActivity={...m.appearanceDefaults,barBasis:"leader",percentBasis:"leader",opacity:77,overall:81,scale:115,showHeader:false,showColumnLabels:false,showPerformance:false,standbyEnergy:false,standbyIdentity:true,standbyOpacity:81,standbyFollowOpacity:false,record:false,scope:"self"};
const activityPreset={...m.appearanceDefaults,barShape:"rounded",barBasis:"share",percentBasis:"share",opacity:12,overall:50,scale:70,standbyTint:"#ffffff",standbyEnergy:true,standbyIdentity:false,standbyOpacity:20,record:true,scope:"nearby"};
for(const scope of ["dummy","dungeon","abyss","world","standby"]){const look=m.activityLook(baseActivity,activityPreset,scope);for(const key of ["barBasis","percentBasis","opacity","overall","scale","showHeader","showColumnLabels","showPerformance","standbyEnergy","standbyIdentity","standbyOpacity","standbyFollowOpacity","record","scope"])assert.equal(look[key],baseActivity[key],scope+" "+key);assert.equal(look[scope==="standby"?"standbyTint":"barShape"],scope==="standby"?"#ffffff":"rounded");}
const fullActivity=m.activityLook(baseActivity,activityPreset,"standby",true);assert.equal(fullActivity.standbyEnergy,true);assert.equal(fullActivity.opacity,12);assert.equal(fullActivity.record,false);assert.equal(fullActivity.scope,"self");
assert(m.legacyActivityFull({contentThemes:{dummy:"original"}},"dummy"));assert(!m.legacyActivityFull({contentThemes:{dummy:"original"},contentThemeFull:{dummy:false}},"dummy"));assert(m.legacyActivityFull({contentThemes:{dummy:"original"},contentThemeFull:{dummy:true}},"dummy"));assert(!m.legacyActivityFull({contentThemes:{}},"dummy"));console.log("PASS activity look migration and protected semantic boundaries");

const PvP=vm.runInNewContext(fs.readFileSync(new URL("../assistants/dps-meter/pvp-sessions.js",import.meta.url),"utf8")+"\nPvpSessions");
const pv=PvP.create(),t=Date.now();pv.character({name:"Tester",serverId:1301});pv.area(20);
const ev=(kind,seq,at=t)=>({kind,seq,at});
assert(pv.add(ev("kill",1),t,5));assert(!pv.add(ev("kill",1),t,5));assert(pv.add(ev("assist",2,t+1000),t+1000,5));assert.equal(pv.view().counts.kill,1);assert.equal(pv.view().counts.assist,1);assert(!pv.expire(t+300000,5));assert(pv.expire(t+301000,5));assert.equal(pv.view(),null);
assert(pv.add(ev("death",3,t+302000),t+302000,5));assert.equal(pv.view().total.kill,1);assert.equal(pv.view().counts.kill,0);assert(pv.area(700001));assert.equal(pv.view(),null);
assert(pv.add(ev("kill",4,t+303000),t+303000,5));assert(pv.end());assert(pv.add(ev("assist",5,t+304000),t+304000,5));assert.equal(pv.view().total.assist,2);
assert(pv.character({name:"Tester",serverId:2301}));assert(pv.add(ev("death",6,t+305000),t+305000,5));assert.equal(pv.view().total.kill,0);assert.equal(pv.data().sessions.length,5);
const restored=PvP.create(JSON.parse(JSON.stringify(pv.data())));restored.character({name:"Tester",serverId:1301});assert.equal(restored.view(),null);assert(!restored.add(ev("assist",5,t+304000),t+306000,5));assert(restored.add(ev("kill",7,t+306000),t+306000,5));assert.equal(restored.view().total.kill,3);
const anywhere=PvP.create();anywhere.character({name:"Anywhere",serverId:1301});assert(anywhere.add(ev("kill",11),t,5));assert.equal(anywhere.view().location,"Unknown location");assert(anywhere.area(888888));assert.equal(anywhere.view().counts.kill,1);assert.equal(anywhere.view().location,"Map 888888");assert(anywhere.add(ev("assist",12,t+1000),t+1000,5));assert(anywhere.area(20));assert(anywhere.add(ev("death",13,t+2000),t+2000,5));assert.equal(anywhere.view().total.kill,1);assert.equal(anywhere.view().total.assist,1);assert.equal(anywhere.view().total.death,1);assert.equal(anywhere.view().location,"Abyss");const outland=PvP.create();outland.character({name:"Solo",serverId:1301});outland.area(190);assert(!outland.add({...ev("assist",30),mapId:190},t,5));assert(outland.add({...ev("kill",31),mapId:190},t,5));assert.equal(outland.view().location,"Abyss Outland");assert.equal(outland.view().counts.kill,1);assert.equal(outland.view().counts.assist,0);
assert.equal(PvP.timeout("bad"),5);assert.equal(PvP.timeout(10),10);console.log("PASS PvP KDA sessions, timeout, deduplication, location, manual close and character persistence");

assert.equal(m.historyContent({dummy:true,mapId:620021}),"dummy");assert.equal(m.historyContent({mapId:620021}),"sanctuary");assert.equal(m.historyContent({mapId:600083}),"sanctuary");assert.equal(m.historyContent({targetName:"Eternal Ludra"}),"sanctuary");assert.equal(m.historyContent({targetName:"  Isolation Specialist Rahu  "}),"sanctuary");assert.equal(m.historyContent({targetName:"Eternal Ludra",dummy:true}),"dummy");assert.equal(m.historyContent({mapId:123}),"other");assert.equal(m.appearance({scale:150}).scale,140);

// Motion preferences are bounded and independent of combat tracking.
assert.equal(m.motionPreset("classic").animation,"instant");assert.equal(m.motionPreset("premium").motionBar,"smooth");assert.equal(m.motionPreset("overdrive").motionNumbers,"rolling");assert.equal(m.motionPreset("missing"),null);assert.equal(m.appearance({motionSpeed:999,motionIntensity:-5,motionBar:"invalid"}).motionSpeed,200);assert.equal(m.appearance({motionIntensity:-5}).motionIntensity,0);assert.equal(m.appearance({motionBar:"invalid"}).motionBar,undefined);assert.equal(m.motionAllowed({motionProtect:true},{fps:20}),false);assert.equal(m.motionAllowed({motionProtect:true},{captureScope:"nearby"}),false);assert.equal(m.motionAllowed({motionProtect:true},{fps:60},true),false);assert.equal(m.motionAllowed({motionProtect:false},{fps:20}),true);assert.equal(m.motionDuration(300,{motionSpeed:150}),200);console.log("PASS motion presets, bounded values and performance protection");

// Continuous preview is deterministic, finite per simulated fight and isolated from capture.
for(const count of [3,8,16]){const first=m.motionDemo(0,count),next=m.motionDemo(1,count),dead=m.motionDemo(6,count),revived=m.motionDemo(8,count),cleared=m.motionDemo(17,count),wipe=m.motionDemo(37,count);assert.equal(first.rows.length,count);assert.equal(first.rows.filter(r=>r.own).length,1);assert.equal(next.id,first.id);assert(next.total>first.total);assert(next.rows.some((r,i)=>r.dps!==first.rows[i].dps));assert(dead.rows.find(r=>r.own).dead);assert(!revived.rows.find(r=>r.own).dead);assert.equal(cleared.outcome,"kill");assert.equal(cleared.hpPercent,0);assert.equal(wipe.outcome,"wipe");assert.notEqual(m.motionDemo(20,count).id,first.id);assert(m.motionDemo(1,count,"dead").rows.find(r=>r.own).dead);assert(Math.abs(next.rows.reduce((n,r)=>n+r.share,0)-100)<.0001);}
console.log("PASS continuous appearance simulation: counts, damage changes, death, revival, clear, wipe and restart");

// The official comparison counts only native event-time Abyss map evidence.
const scoped=PvP.create();scoped.character({name:"Tester",serverId:1301});scoped.area(20);
assert(scoped.add({...ev("assist",100),mapId:20},t,5));
assert(!scoped.add({...ev("assist",100),mapId:20},t,5));
assert(scoped.add({...ev("assist",101,t+1),mapId:100001},t+1,5));
assert(scoped.add(ev("assist",102,t+2),t+2,5)); // Unknown event location, even while telemetry says Abyss.
assert(scoped.add({...ev("kill",103,t+3),mapId:22},t+3,5));
assert.equal(scoped.abyssObserved().assist,1);assert.equal(scoped.abyssObserved().kill,1);assert.equal(scoped.view().total.assist,3);
scoped.character({name:"Other",serverId:1301});assert.equal(scoped.abyssObserved().assist,0);
scoped.disconnect();assert.equal(scoped.abyssObserved().kill,0);
console.log("PASS official Abyss comparison excludes non-Abyss, unknown-map and duplicate events");
const Accuracy=vm.runInNewContext(fs.readFileSync(new URL("../assistants/dps-meter/pvp-accuracy.js",import.meta.url),"utf8")+"\nPvpAccuracy",{TextDecoder,Uint8Array});
const rankingBytes=s=>Array.from(Buffer.from(s),byte=>({byte}));
const ranking=(kill,death,assist)=>({status:0,type:1,place:123,character:456,nameBytes:rankingBytes("Tester"),recordBytes:rankingBytes(JSON.stringify({kill_count:kill,death_count:death,assist_count:assist}))});
const who={name:"Tester",serverId:1301},accuracy=Accuracy.create(),local=(kill,death,assist)=>({kill,death,assist});
assert.equal(Accuracy.decode(ranking(8069,456,7298)).official.assist,7298);
assert.equal(Accuracy.decode({...ranking(1,2,3),recordBytes:rankingBytes('{"kill_count":1,"death_count":2}')}),null);
assert.equal(Accuracy.decode({...ranking(1,2,3),type:5}),null);
assert.equal(Accuracy.decode({...ranking(1,2,3),recordBytes:rankingBytes('{"kill_count":-1,"death_count":2,"assist_count":3}')}),null);
assert(accuracy.observe(ranking(10,5,20),{character:who,at:t},who,local(1,1,2),t));
assert.equal(accuracy.view().official.assist,0);
assert.equal(accuracy.officialFor(who).assist,20);assert.equal(accuracy.officialFor({...who,serverId:1302}),null);
assert(accuracy.observe(ranking(10,5,21),{character:who,at:t+1000},who,local(1,1,2),t+1000));
assert.equal(accuracy.view().difference.assist,-1);
assert(accuracy.observe(ranking(10,5,21),{character:who,at:t+2000},who,local(1,1,3),t+2000));
assert.equal(accuracy.view().difference.assist,0);
assert(!accuracy.observe(ranking(10,5,21),{character:who,at:t+2000},who,local(1,1,3),t+2000));
assert(accuracy.observe(ranking(10,5,22),{character:{...who,serverId:1302},at:t+3000},who,local(1,1,3),t+3000));
assert.equal(accuracy.view().samples,3);assert.equal(accuracy.view().rejected,1);
assert(accuracy.observe(ranking(10,5,22),{character:who,at:t},who,local(1,1,3),t+30000));
assert.equal(accuracy.view().samples,3);
assert(accuracy.observe(ranking(0,0,0),{character:who,at:t+31000},who,local(1,1,3),t+31000));
assert.equal(accuracy.view().official.assist,0);assert.equal(accuracy.view().difference.assist,0);
accuracy.reset();assert.equal(accuracy.officialFor(who),null);assert.equal(accuracy.view().server,null);assert.equal(accuracy.view().samples,0);
console.log("PASS personal ranking KDA diagnostic validation, deltas, replay, identity, and reset");

assert.equal(m.appearance({barFill:"ink"}).barFill,"ink");assert.equal(m.cosmeticPatch({barFill:"ink",opacity:88}).barFill,"ink");assert.equal(m.cosmeticPatch({barFill:"ink",opacity:88}).opacity,undefined);

assert.equal(m.appearance({barFill:"light-glass",gaugeFade:12}).barFill,"light-glass");assert.equal(m.appearance({gaugeFade:12}).gaugeFade,30);assert.equal(m.appearance({gaugeFade:180}).gaugeFade,100);assert.equal(m.appearance({cpColor:"#invalid"}).cpColor,undefined);assert.equal(m.cosmeticPatch({customTextColors:true,cpColor:"#66E9FF",trackOpacity:72}).cpColor,"#66e9ff");assert.equal(m.appearanceDefaults.customTextColors,false);assert.equal(m.appearanceDefaults.gaugeFade,100);

for(const barFill of ["brush-stroke","cut-crystal"])assert.equal(m.appearance({barFill}).barFill,barFill);for(const barEdge of ["fire","water"])assert.equal(m.cosmeticPatch({barEdge}).barEdge,barEdge);assert.equal(m.appearance({edgeIntensity:150}).edgeIntensity,100);assert.equal(m.appearance({edgeOpacity:-1}).edgeOpacity,0);assert.equal(m.appearanceDefaults.barEdge,"off");

// Solo instance coverage must match the native policy and history categories.
assert.equal(m.historyContent({mapId:200003}),"nightmare");assert.equal(m.dungeonMap(200003),true);
for(const id of [910011,910012,910013,910014,910015,910016,910021,910022,910023,910024,910025,910026,910031,910032,910033,910034,910035,910036,910041,910042,910043,910044,910045,910046,910051,910052,910053,910054,910055,910056,910057,910061,910062,910063,910064,910065,910066,910067]){assert.equal(m.historyContent({mapId:id}),"ascension");assert.equal(m.dungeonMap(id),true);}
for(const id of [910010,910018,910070,200004,20,100001,null])assert.equal(m.dungeonMap(id),false);
assert.equal(m.historyContent({mapId:200003,dummy:true}),"dummy");assert.equal(m.historyFilter([{mapId:200003},{mapId:910011},{mapId:600081}],{content:"nightmare"}).length,1);assert.equal(m.historyFilter([{mapId:200003},{mapId:910011}],{content:"ascension"}).length,1);

assert.equal(m.job("Brawler"),"fighter");assert.equal(m.displayJob("Fighter"),"Brawler");assert.equal(m.displayJob("Brawler"),"Brawler");assert.equal(m.color("Brawler"),m.color("Fighter"));
const standbySource=fs.readFileSync(new URL("../assistants/dps-meter/standby.js",import.meta.url),"utf8");const standbyTest=vm.runInNewContext(standbySource.replace("return { profile, render, validWallpaper, setWallpaper, readWallpaper, wallpaperDelivery };","return { classLabel, wallpaperDelivery };")+"\nStandbyCard",{MeterLogic:m,MeterRender:{el:()=>{}}});assert.equal(standbyTest.classLabel(19,""),"Brawler");assert.equal(standbyTest.classLabel(null,"Fighter"),"Brawler");assert.equal(standbyTest.classLabel(null,"Brawler"),"Brawler");assert.equal(standbyTest.classLabel(null,"권성"),"Brawler");console.log("Brawler display aliases passed");
{
// Canonical Global labels everywhere, without changing saved history/filter keys.
const classNames=[["Gladiator","Gladiator",11],["Guardian","Templar",12],["Assassin","Assassin",13],["Ranger","Ranger",14],["Sorcerer","Sorcerer",15],["Elementalist","Spiritmaster",16],["Cleric","Cleric",17],["Chanter","Chanter",18],["Fighter","Brawler",19]];
const detailSource=fs.readFileSync(new URL("../assistants/dps-meter/meter-render.js",import.meta.url),"utf8");
const headerCode=detailSource.match(/const className=MeterLogic\.displayJob\(r\.job\);put\(st\.sub,.*?;$/m)?.[0];
assert(headerCode,"Skill detail header must use display label");
const detailHeader=new Function("MeterLogic","r","v","st","put",headerCode);
for(const [raw,official,id] of classNames){
 assert.equal(m.displayJob(raw),official);
 assert.equal(m.displayJob(official),official);
 assert.equal(m.job(raw),m.job(official));
 assert.equal(standbyTest.classLabel(id,""),official);
 assert.equal(standbyTest.classLabel(null,raw),official);
 const st={sub:{}};detailHeader(m,{job:raw},{targetName:"Boss"},st,(node,label)=>node.textContent=label);
 assert.equal(st.sub.textContent,official+" · Boss");
}
assert.equal(standbyTest.classLabel(null,"정령성"),"Spiritmaster");
assert.equal(m.displayJob("unknown"),"");
const meterHtml=fs.readFileSync(new URL("../assistants/dps-meter/index.html",import.meta.url),"utf8");
assert(meterHtml.includes('<b>Spiritmaster</b></span><input type="color" id="color_elementalist"'));
assert(meterHtml.includes('<b>Brawler</b></span><input type="color" id="color_fighter"'));
assert(meterHtml.includes('<option value="elementalist">Spiritmaster</option>'));
assert(meterHtml.includes('<option value="fighter">Brawler</option>'));
console.log("PASS Global class labels for live and history skill detail, Standby, appearance and filters");
}


// A new character can emit KDA before its first location snapshot.
const switchMap=PvP.create();switchMap.character({name:"First",serverId:1301});switchMap.area(20);assert(switchMap.add(ev("kill",1),t,5));switchMap.character({name:"Second",serverId:1301});assert(switchMap.add(ev("death",2,t+1),t+1,5));assert.equal(switchMap.view().location,"Unknown location");assert(switchMap.area(700001));assert.equal(switchMap.view().location,"Map 700001");assert.equal(switchMap.view().counts.death,1);assert.equal(switchMap.view().total.kill,0);
console.log("PASS PvP character switch before new map telemetry");


// Independent final slots remain writable while the archive is blocked.
const pendingFiles=new Map();
let pendingFault=null;
const pendingDisk={get:async k=>structuredClone(pendingFiles.get(k)??null),set:async(k,v)=>{
 if(k===pendingFault)throw Error("pending write fault");
 if(v===null)pendingFiles.delete(k);else pendingFiles.set(k,structuredClone(v));
}};
const pendingOpen=()=>History.finalBacklog(pendingDisk);
let journal=pendingOpen();
for(let i=0;i<32;i++)await journal.stage({id:"final-"+i,last:i+1,rows:[]});
assert.equal(journal.size(),32);
await assert.rejects(journal.stage({id:"overflow",last:100,rows:[]}),e=>e.code==="HISTORY_BACKLOG_FULL");
journal=pendingOpen();await journal.load();assert.equal(journal.size(),32);
await assert.rejects(journal.replayOne(async()=>{throw Error("archive full")}),/archive full/);
assert.equal(journal.size(),32);
await journal.stage({id:"final-0",last:99,rows:[]});
await journal.stage({id:"final-0",last:1,rows:[]});
assert.equal(pendingFiles.get("meter-final-0").last,99);
const replayed=[];
while(await journal.replayOne(async v=>replayed.push(v.id))){} 
assert.equal(replayed.length,32);assert.equal(new Set(replayed).size,32);
assert.equal(replayed.at(-1),"final-0");assert.equal(pendingFiles.size,0);
await journal.stage({id:"ack",last:100,rows:[]});
pendingFault="meter-final-0";
await assert.rejects(journal.replayOne(async()=>{}),/pending write fault/);
pendingFault=null;journal=pendingOpen();await journal.load();assert.equal(journal.size(),1);
await journal.forget(["ack"]);assert.equal(journal.size(),0);
await journal.stage({id:"expired",last:1,rows:[]});
await journal.replayOne(async()=>{throw Error("expired final must not replay");},2);
assert.equal(journal.size(),0);
console.log("PASS 32 durable final slots, restart, blocked archive, deduplication, cleanup failure, explicit deletion and retention");

// Final promotion must escape an archive-capacity block on its live checkpoint.
// The final uses a different (independent) persistence path.
for(const code of ["HISTORY_CAPACITY","HISTORY_KEY_COLLISION"]){
 const disk=new Map(),backlog=History.finalBacklog({get:async k=>disk.get(k)??null,set:async(k,v)=>{if(v===null)disk.delete(k);else disk.set(k,structuredClone(v));}});
 let attempts=[],status;
 const writer=History.writer(async(view,current,final)=>{attempts.push(final);if(!final)throw Object.assign(Error("Archive blocked"),{code});await backlog.stage(view);},v=>status=v,()=>1000,()=>1,()=>{});
 const settle=async()=>{for(let i=0;i<100;i++)await Promise.resolve();};
 writer.add({id:"promoted-final",last:1000,rows:[]},false);await settle();assert.equal(status.blocked,1);
 writer.add({id:"promoted-final",last:1001,rows:[]},true);await settle();
 assert.deepEqual(attempts,[false,true]);assert.equal(writer.size(),0);assert.equal(backlog.size(),1);assert.equal(disk.get("meter-final-0").last,1001);
 const restarted=History.finalBacklog({get:async k=>disk.get(k)??null,set:async(k,v)=>{if(v===null)disk.delete(k);else disk.set(k,v);}});await restarted.load();assert.equal(restarted.size(),1);
}
console.log("PASS blocked live checkpoint promotes to durable final without manual retry");

// A lost response on reload must not permanently hide a saved photo.
{
 let next=0;const timers=new Map(),requests=[],applied=[];
 const delivery=standbyTest.wallpaperDelivery(r=>requests.push(r),v=>applied.push(v),(f)=>{timers.set(++next,f);return next;},id=>timers.delete(id));
 const tick=()=>{const [id,fn]=timers.entries().next().value;timers.delete(id);fn();};
 const photo="data:image/webp;base64,AAAA";delivery.sync(1,true);assert.deepEqual(requests,[1]);tick();assert.deepEqual(requests,[1,1]);
 assert.equal(delivery.receive(0,photo),false);assert.equal(delivery.receive(1,photo),true);assert.equal(applied.at(-1),photo);assert.equal(timers.size,0);
 delivery.sync(1,false);delivery.sync(1,true);assert.equal(requests.length,2);assert.equal(applied.at(-1),photo);
 delivery.sync(2,false);assert.equal(applied.at(-1),null);delivery.sync(2,true);assert.equal(requests.at(-1),2);assert.equal(delivery.receive(1,photo),false);assert.equal(delivery.receive(2,"data:image/png;base64,AAAA"),true);
 delivery.sync(0,true);assert.equal(timers.size,0);assert.equal(applied.at(-1),null);delivery.dispose();
 console.log("PASS standby photo retry, revision isolation, cached image and default restore");
}


// Relay visual layout participates in custom looks and scoped appearance only.
assert.equal(m.appearance({rowStyle:"relay",headerStyle:"relay"}).rowStyle,"relay");
assert.deepEqual(JSON.parse(JSON.stringify(m.cosmeticPatch({rowStyle:"relay",headerStyle:"relay",barBasis:"leader",scope:"nearby",motionSpeed:120}))),{rowStyle:"relay",headerStyle:"relay",motionSpeed:120});
assert.equal(m.activityLook({rowStyle:"flat",headerStyle:"original"},{rowStyle:"relay",headerStyle:"relay"},"dungeon").headerStyle,"relay");
assert.equal(m.appearanceDefaults.rowStyle,"original");
console.log("PASS Relay layout validation, scoped appearance and backwards compatibility");

// Refined Relay look is cosmetic only and remains compatible with legacy profiles.
assert.deepEqual(JSON.parse(JSON.stringify(m.cosmeticPatch({panelSurfaceOpacity:-8,relayHeaderOpacity:120,columnSpacing:12,cpPresentation:"badge",rateSuffix:true,opacity:35,metric:"damage"}))),{panelSurfaceOpacity:-1,relayHeaderOpacity:100,columnSpacing:10,cpPresentation:"badge",rateSuffix:true});
assert.equal(m.appearance({cpPresentation:"unknown"}).cpPresentation,undefined);
assert.equal(m.appearanceDefaults.panelSurfaceOpacity,-1);
assert.equal(m.appearanceDefaults.rateSuffix,false);
assert.equal(m.numberLabel(591924,"full",true),"591,924/s");
assert.equal(m.numberLabel(591924,"full",false),"591,924");
assert.equal(m.numberLabel(NaN,"full",true),"—");
assert.equal(m.numberLabel(9580000,"original",true),"9.58M/s");
assert.equal(m.compactPower(634400),"634.4K");
assert.equal(m.compactPower(1320000),"1.3M");
assert.equal(m.compactPower(undefined),"");
console.log("PASS independent panel and column controls, CP formatting and DPS rate units");

// Built-in themes opt into leader-length in both apply modes. Custom themes
// retain the existing protected-setting contract, even with a saved bar basis.
const presetText=fs.readFileSync(new URL("../assistants/dps-meter/plugin.js",import.meta.url),"utf8");
const builtinsSource=presetText.slice(presetText.indexOf("const originalLook="),presetText.indexOf("const presetLabels="));
const looks=vm.runInNewContext(builtinsSource+"\nbuiltins",{MeterLogic:m});
assert.equal(Object.keys(looks).length,10);
for(const [key,look] of Object.entries(looks)){
 assert.equal(look.barBasis,"leader",key);
 assert.deepEqual(JSON.parse(JSON.stringify(m.appearance(look))),JSON.parse(JSON.stringify(look)),key+" validates");
 for(const scope of ["combat","dungeon","dummy","abyss","world"]){
  const patch=m.builtinPatch(look,scope);
  assert.equal(patch.barBasis,"leader",key+" "+scope);
  assert.equal(patch.percentBasis,undefined);
  assert.equal(patch.scale,undefined);
  assert.equal(patch.opacity,undefined);
  assert.equal(m.builtinPatch(look,scope,true).barBasis,"leader");
 }
}
assert.equal(m.builtinPatch(looks.original,"standby").barBasis,undefined);
assert.equal(m.activityPatch(looks.original,"dungeon").barBasis,undefined);
assert.equal(m.ratio({dps:100,share:20},"dps",100,"leader"),1);
assert.equal(m.ratio({dps:50,share:10},"dps",100,"leader"),.5);
assert.equal(m.percentage({dps:100,share:20},"dps",100,"share"),"20.0%");
assert.equal(looks["standby-silk"].headerStyle,"portrait");
assert.equal(looks["standby-silk"].barFill,"satin");
console.log("PASS all ten built-in looks validate, leader-relative bars preserve actual share and custom look policy");

assert.equal(m.appearance({cpPresentation:"marker"}).cpPresentation,"marker");
assert.equal(looks.competitive.ownHighlight,"name");
assert.equal(looks.competitive.panelSurfaceOpacity,0);
assert.equal(m.builtinPatch(looks.competitive,"combat").showColumnLabels,false);
assert.equal(m.cosmeticPatch(looks.competitive).showColumnLabels,undefined);
assert.equal(m.numberLabel(10380000,"full",true),"10,380,000/s");
console.log("PASS Relay continuous gauge preferences and full-rate labels");

assert.equal(m.appearance({relayHpHeight:10}).relayHpHeight,16);
assert.equal(m.appearance({relayHpHeight:100}).relayHpHeight,28);
assert.equal(m.appearance({relayHpOpacity:110}).relayHpOpacity,100);
assert.equal(m.appearance({relayHpColor:"#A94E56"}).relayHpColor,"#a94e56");
assert.deepEqual(JSON.parse(JSON.stringify(m.cosmeticPatch({relayHpHeight:19,relayHpOpacity:40,relayHpColor:"#aa5555",iconStyle:"clean"}))),{relayHpHeight:19,relayHpOpacity:40,relayHpColor:"#aa5555"});
assert.equal(looks.competitive.relayHpHeight,16);
assert.equal(looks.competitive.rowHeight,25);
assert.equal(m.builtinPatch(looks.competitive,"combat").iconStyle,"clean");
assert.equal(m.cosmeticPatch(looks.competitive).iconStyle,undefined);
console.log("PASS slim Relay HP controls and clean class icon preset");

// Header options remain cosmetic across preview, import and per-activity use.
const expectedHeaders={
 original:["ledger","medium"],rounded:["frost","medium"],combat:["fantasy","large"],
 minimal:["minimal","small"],competitive:["relay","small"],"high-contrast":["split","large"],
 "standby-silk":["portrait","medium"],aurora:["eclipse","large"],
 "ember-atelier":["forge","medium"],tideglass:["tide","small"]
};
const meterHtml=fs.readFileSync(new URL("../assistants/dps-meter/index.html",import.meta.url),"utf8");
const headerMenu=meterHtml.split('<select id="headerStyle">')[1].split('</select>')[0];
for(const [key,[style,size]] of Object.entries(expectedHeaders)){
 const look=looks[key],patch=m.builtinPatch(look,"dungeon");
 assert.equal(patch.headerStyle,style);
 assert(headerMenu.includes('value="'+style+'"'),key);
 assert.deepEqual({...m.headerPresentation(patch)},{strip:true,size},key);
 assert.equal(patch.panelSurfaceOpacity,look.panelSurfaceOpacity);
 assert.equal(patch.rowGap,look.rowGap);
 assert.equal(patch.relayHpHeight,look.relayHpHeight);
 assert.equal(patch.relayHeaderOpacity,look.relayHeaderOpacity);
 assert.equal(m.headerPresentation({...patch,hpLayout:"separate"}).strip,false);
 assert.equal(m.headerPresentation({...patch,groupDpsSize:"medium"}).size,"medium");
}
for(const headerStyle of ["framed","strong","transparent","boss"]){
 assert(!headerMenu.includes('value="'+headerStyle+'"'));
 assert.equal(m.completeLook({headerStyle}).headerStyle,headerStyle);
}
assert.equal(m.headerPresentation(m.appearanceDefaults).strip,false);
assert.deepEqual({...m.headerPresentation({headerStyle:"relay"})},{strip:true,size:"small"});
assert.equal(m.numberLabel(null,"original",true),"—");
assert.equal(m.numberLabel(12345678,"original",true),"12.35M/s");
assert.equal(m.headerPresentation({...m.appearanceDefaults,hpLayout:"strip"}).strip,true);
assert.deepEqual({...m.cosmeticPatch({groupDpsSize:"large",hpLayout:"separate",rowGap:90,opacity:100})},{groupDpsSize:"large",hpLayout:"separate",rowGap:12});
assert.deepEqual({...m.appearance({groupDpsSize:"unknown",hpLayout:"unknown"})},{});
assert(new Set(Object.values(looks).map(v=>v.rowGap)).size>=7);
assert(new Set(Object.values(looks).map(v=>v.panelSurfaceOpacity)).size>=8);
console.log("PASS preset header layouts, HP and group size overrides, spacing and saved header compatibility");

{
 const now=100000,source={map:20,sentAt:now,rows:[
  {name:"Guardian Lord Nahma",percent:65.4,age:1000,key:99,eta:12000,status:"Current"},
  {name:"Preview",percent:90,age:0,status:"Preview"},
  {name:"Old",percent:48,age:12000,status:"Stale",eta:5000},
  {name:"Dead",percent:0,status:"Defeated"}
 ]};
 const pvp={location:"Abyss",counts:{kill:3,death:1,assist:5},total:{kill:9,death:3,assist:12}};
 const a=m.abyssAccessories(20,{target:99},source,pvp,now);
 assert.equal(a.bosses.length,2);assert.equal(a.bosses[0].entity,99);
 assert.equal(a.bosses[0].stale,false);assert.equal(a.bosses[1].stale,true);assert.equal(a.bosses[1].eta,null);
 assert.equal(a.pvp,pvp);assert.equal(m.abyssAccessories(20,null,source,pvp,now).bosses.length,2);
 assert.equal(m.abyssAccessories(20,{history:true},source,pvp,now).bosses.length,0);
 assert.equal(m.abyssAccessories(20,{history:true},source,pvp,now).pvp,null);
 const sanctuary={...source,map:600081};
 assert.equal(m.abyssAccessories(600081,{target:99},sanctuary,pvp,now).bosses.length,0);
 assert.equal(m.abyssAccessories(600081,null,sanctuary,null,now).bosses.length,0);
 for(const map of [600081,600082,600083,620021,620022,600001,101,0,null]){
  const outside={...source,map};
  assert.equal(m.objectiveCards(outside,map,now).length,0);
  assert.equal(m.abyssAccessories(map,null,outside,pvp,now).bosses.length,0);
 }
 for(const map of [20,21,22,23])assert.equal(m.objectiveCards({...source,map},map,now).length,2);
 assert.equal(m.objectiveCards(source,21,now).length,0);
 assert.equal(m.objectiveCards(source,20,now+15001).length,0);
 assert.equal(m.objectiveCards(source,20,now-1).length,0);
 assert.equal(m.objectiveCards({...source,rows:[{name:"No age",percent:30,eta:1}]},20,now)[0].stale,true);
 assert.equal(m.objectiveCards({...source,rows:[{name:"Expired",percent:30,age:30001}]},20,now).length,0);
 console.log("PASS Boss HP and PvP composition, map isolation, stale reading expiry, and Abyss-only boss card scope");
}

{
 const now=100000,source={map:20,sentAt:now,preferred:3,rows:[{name:"Nahma",key:1,percent:11,age:100},{name:"Nahma",key:3,percent:97,age:200}]};
 const rows=m.objectiveCards(source,20,now);
 assert.equal(rows[0].entity,3);assert.equal(rows[0].confirmed,true);assert.equal(rows[1].confirmed,false);
 assert.equal(m.objectiveCards({...source,preferred:null},20,now)[0].confirmed,false);
 console.log("PASS engaged objective identity prioritization");
}

{
 const v={id:"now",dummy:true,outcome:"timed",dummySeconds:30,duration:30000,elapsed:30000,serverId:1,mapId:100001,npc:77,captureScope:"self",rows:[{own:true,name:"Test",job:"Cleric",damage:300000,dps:10000}]};
 const sample={dummy:true,outcome:"timed",dummySeconds:30,duration:30000,serverId:1,mapId:100001,npc:77,captureScope:"self",ownName:"Test",ownClass:"cleric"};
 const history=[{...sample,id:"a",ownDps:9000,last:1},{...sample,id:"b",ownDps:11000,last:2},{...sample,id:"wrong",ownDps:90000,duration:60000},{...sample,id:"partial",ownDps:90000,truncated:true}];
 const stats=m.trainingStats(history,v);assert.equal(stats.best,11000);assert.equal(stats.runs,3);assert(stats.spread>0&&stats.spread<10);
 assert.equal(m.trainingStats(history,{...v,outcome:"practice"}),null);
 assert.equal(m.trialRemaining({...v,idle:false,ended:false,elapsed:10000}),20);
 assert.equal(m.trialRemaining({...v,dummySeconds:120,idle:false,ended:false,elapsed:10000}),110);
}
console.log("PASS Training Lab matched duration personal best, consistency, and new trial lengths");

// Global's 16 December stage labels must not rewrite old or non-Global history.
{
 const before={mapId:610012,serverId:1506,start:Date.UTC(2026,11,15),targetName:"Boss"};
 const after={...before,start:Date.UTC(2026,11,16,6,30)};
 assert.equal(m.encounterLabel(before),"Boss · Stage 3");
 assert.equal(m.encounterLabel({...before,start:Date.UTC(2026,11,16,6,29,59)}),"Boss · Stage 3");
 assert.equal(m.encounterLabel(after),"Boss · Stage 2");
 assert.equal(m.encounterLabel({...after,serverId:2106}),"Boss · Stage 2");
 assert.equal(m.encounterLabel({...after,serverId:2006}),"Boss · Stage 3");
 assert.equal(m.encounterLabel({...after,serverId:0}),"Boss");
 assert.equal(m.encounterLabel({...after,targetName:"Boss Stage 3"}),"Boss Stage 2");
}
// Global Dramata stage 1–10, with explicit region and date gating.
for(const [stage,mapId] of [600043,600044,600045,600046,600047,600048,600049,610041,610042,610043].entries()){
 const v={mapId,serverId:1506,start:Date.UTC(2026,11,26),targetName:"Durvati"};
 assert.equal(m.season2Stage(v),stage+1);
 assert.equal(m.encounterLabel(v),"Durvati · Stage "+(stage+1));
 assert.equal(m.historyContent(v),"transcendence");
 assert.equal(m.season2Stage({...v,serverId:2006}),null);
 assert.equal(m.season2Stage({...v,start:Date.UTC(2026,11,15)}),null);
}
console.log("PASS Season 2 stage renumbering by date, region and saved record");

// Global-only enrage defaults, exact boss identity and user override.
const s2Pace={...paceFixture,mapId:610011,npc:2300000,serverId:1101,start:Date.UTC(2026,11,16,6,30)};
assert.equal(m.enrage(s2Pace,{}).remaining,200000);
assert.equal(m.enrage(s2Pace,{"610011:2300000":240}).remaining,140000);
assert.equal(m.enrage({...s2Pace,serverId:1001},{}),null);
assert.equal(m.enrage({...s2Pace,start:Date.UTC(2026,11,15)},{}),null);
assert.equal(m.enrage({...s2Pace,npc:2301502},{}),null);
assert.equal(m.enrage({...s2Pace,mapId:600123,npc:2321301},{}).remaining,140000);
for(const [mapId,npc] of [[600082,2301014],[600083,2300290]]){
 const ludra={...s2Pace,mapId,npc};
 assert.equal(m.enrage(ludra,{}).remaining,500000);
 assert.equal(m.enrage(ludra,{[mapId+":"+npc]:480}).remaining,380000);
 assert.equal(m.enrage({...ludra,npc:2301006},{}),null);
 assert.equal(m.enrage({...ludra,serverId:1001},{}),null);
}
assert.equal(m.enrage({...s2Pace,mapId:600081,npc:2301038},{"600081:2301038":600}),null);
assert.equal(m.enrage({...s2Pace,mapId:600083,npc:2301014},{}),null);
console.log("PASS Global Season 2 boss enrage defaults");

// Last Encounter recall uses only the existing saved index and reads a single
// record on demand, never creating another persistent copy.
{
 const entries=[{id:"import",key:"fight-import",last:5000,importOrigin:"other"},{id:"new",key:"fight-new",last:4000,observedCount:1},{id:"old",key:"fight-old",last:2000}];
 const record={id:"new",duration:1000,elapsed:1500,rows:[{id:1,damage:100,dps:100,currentDps:50}],idle:false,ended:false,killEta:1000,targets:[{id:1}]};
 assert.equal(m.savedLastEntry(entries,3000).id,"new");assert.equal(m.savedLastEntry(entries,4500),null);
 assert.equal(m.savedLastEntry([{id:"empty",key:"fight-empty",last:6000,observedCount:0}],0),null);
 assert.equal(m.restoreLastEncounter(entries[1],{...record,id:"wrong"}),null);
 assert.equal(m.restoreLastEncounter(entries[1],{...record,rows:[]}),null);
 const frozen=m.restoreLastEncounter(entries[1],record);
 assert.equal(frozen.idle,true);assert.equal(frozen.retained,true);assert.equal(frozen.rows[0].currentDps,0);assert.equal(frozen.rows[0].dps,100);assert.equal(frozen.elapsed,1000);assert.equal(frozen.killEta,null);assert.equal(frozen.ended,false);
 // Exercise the actual widget handler, including invalidation while disk IO
 // is pending. No live UI, game or native picker is required by this test.
 const source=fs.readFileSync(new URL("../assistants/dps-meter/plugin.js",import.meta.url),"utf8");
 const from=source.indexOf(' if(data?.action==="last-encounter"){'),to=source.indexOf(' if(data?.action==="standby"',from);
 assert(from>=0&&to>from);
 const make=new Function("MeterLogic","entries","read",`
 let ready=true,gameRunning=true,prefs={overlay:true,lock:false,retention:"never"},quickFight=null,live=null,lastEncounter=null,lastRecallBusy=false,restoredLastId=null,quickToken=0,history=entries,manualLast=false,standbyForIdle=true,paints=0,errors=[];
 const a2={storage:{get:read}},paint=()=>paints++,feedback=e=>errors.push(e);
 return {click:async()=>{const data={action:"last-encounter"};${source.slice(from,to)}},newFight:()=>{live={idle:false};quickToken++;},remove:()=>{history=[];},state:()=>({lastEncounter,restoredLastId,manualLast,standbyForIdle,paints,errors})};
 `);
 let reads=0;const h=make(m,entries,async key=>{assert.equal(key,"fight-new");reads++;return record;});
 assert.equal(reads,0);await h.click();assert.equal(reads,1);assert.equal(h.state().restoredLastId,"new");assert.equal(h.state().manualLast,true);assert.equal(h.state().standbyForIdle,false);
 await h.click();assert.equal(reads,1);
 let resolve;const delayed=make(m,entries,()=>new Promise(r=>resolve=r));const pending=delayed.click();delayed.newFight();resolve(record);await pending;assert.equal(delayed.state().manualLast,false);assert.equal(delayed.state().lastEncounter,null);
 const deleted=make(m,entries,()=>new Promise(r=>resolve=r));const waiting=deleted.click();deleted.remove();resolve(record);await waiting;assert.equal(deleted.state().lastEncounter,null);
 const invalid=make(m,entries,async()=>null);await invalid.click();assert.equal(invalid.state().manualLast,false);assert.equal(invalid.state().errors.length,1);
 assert.match(source,/canShowLast:!!lastEncounter\|\|!!MeterLogic.savedLastEntry/);
}
console.log("PASS Ludra timers, lazy last-encounter recovery, retention, deletion and new combat race");

// Dynamic Aura uses the shared renderer and appearance sanitizer.
{
 const source=fs.readFileSync(new URL("../assistants/dps-meter/meter-render.js",import.meta.url),"utf8");
 const css=fs.readFileSync(new URL("../assistants/dps-meter/meter.css",import.meta.url),"utf8");
 // Live Aura animation must not inherit the ordinary DPS-row motion guard.
 assert.ok(source.includes("const auraActive=!document.hidden&&!!root.getClientRects().length"));
 assert.ok(source.includes("syncAura(entry,r,prefs,ctx.auraActive)"));
 assert.ok(css.includes(".meter:not(.collapsed,.is-standby) .aura-motion:not(.is-exiting)"));
 assert.ok(!css.includes(".meter:not(.no-motion,.collapsed,.is-standby) .aura-motion"));
 assert.ok(css.includes(".meter.no-motion *:not(.aura-motion):not(.aura-motion *):not(.aura-plate .name)"),"global no-motion reset must not cancel Aura descendants");
 assert.ok(css.includes("@media (prefers-reduced-motion:no-preference)"),"OS reduced-motion preference must remain respected");
 const element=()=>({
  dataset:{},children:[],classes:new Set(),
  classList:{toggle(key,on){if(on)this.owner.add(key);else this.owner.delete(key)},remove(...keys){keys.forEach(k=>this.owner.delete(k))}},
  style:{setProperty(k,v){this[k]=v},getPropertyValue(k){return this[k]},removeProperty(k){delete this[k]}},
  setAttribute(){},append(...nodes){this.children.push(...nodes);for(const node of nodes)node.parentElement=this},
  remove(){this.parentElement.children=this.parentElement.children.filter(n=>n!==this)}
 });
 const sync=vm.runInNewContext(source.slice(source.indexOf("function stylePlate("),source.indexOf("function updateRow("))+"\nsyncAura",{el:element});
 const line=element(),bar=element(),e={line,bar};
 line.classList.owner=line.classes;
 const self={own:true},defaults=m.appearanceDefaults;
 assert.equal(defaults.auraTheme,"off");
 assert.equal(m.appearance({auraTheme:"url(bad)"}).auraTheme,undefined);
 assert.equal(m.appearance({auraSpeed:900}).auraSpeed,200);
 assert.equal(m.appearance({auraIntensity:-1}).auraIntensity,0);
 sync(e,self,defaults,true);
 assert.equal(bar.children.length,0);
 for(const theme of "dragon divine thunder void frost astral phoenix jade tide sakura slipstream".split(" ")){
  const look=m.completeLook({auraTheme:theme,auraSpeed:75,auraParticles:false});
  assert.equal(m.activityLook(defaults,look,"dungeon").auraTheme,theme);
  assert.ok(meterHtml.includes('value="'+theme+'"'));
  assert.ok(css.includes("[data-aura="+theme+"]"));
  sync(e,self,look,true);
  assert.equal(bar.children.length,1);
  assert.equal(line.dataset.aura,theme);
  assert.equal(e.aura.parentElement,bar);
  assert.ok(line.classes.has("aura-motion")&&!line.classes.has("aura-particles"));
  const layer=e.aura;
  sync(e,self,look,false);
  assert.equal(e.aura,layer);
  assert.equal(layer.style["--aura-cut"],undefined);
  assert.ok(!line.classes.has("aura-motion"));
  sync(e,{own:true,dead:true},look,true);
  assert.equal(bar.children.length,0);
  sync(e,self,look,true);
  assert.equal(line.dataset.aura,theme);
  sync(e,{own:false},look,true);
  assert.equal(bar.children.length,0);
  assert.equal(line.classes.size,0);
 }
 const pairs={
  "standby-silk":["sakura","silk"],competitive:["off","silk"],
  rounded:["frost","frost"],combat:["divine","precision"],aurora:["astral","signature"],
  "ember-atelier":["phoenix","edge"],tideglass:["tide","silk"]
 };
 for(const [key,look] of Object.entries(looks)){
  const [theme,style]=pairs[key]||["off","silk"];
  assert.equal(look.auraTheme,theme,key);
  assert.equal(look.auraPlateStyle,style,key);
  assert.equal(m.builtinPatch(look,"dungeon").auraTheme,theme);
  assert.equal(m.builtinPatch(look,"standby").auraTheme,undefined);
 }
 // Relay defaults to clean class-color bars; Slipstream remains selectable.
 sync(e,self,looks.competitive,true);
 assert.equal(line.dataset.aura,undefined);
 assert.equal(bar.children.length,0);
 sync(e,self,{...looks.competitive,auraTheme:"slipstream",auraPlateStyle:"signature"},true);
 assert.equal(line.dataset.aura,"slipstream");
 assert.equal(line.dataset.plate,"signature");
 sync(e,self,looks.competitive,true);
 assert.equal(bar.children.length,0);
 const legacy=m.completeLook({auraTheme:"dragon",auraPlate:false});
 assert.equal(legacy.auraPlate,false);
 assert.equal(legacy.auraPlateStyle,"silk");
 for(const style of ["silk","signature","precision","edge","frost"]){
  const custom={...looks.aurora,auraPlateStyle:style,auraPlateOpacity:63,
   auraPlateMotion:"enhanced",auraPlateTint:"custom",auraPlateColor:"#fea678"};
  const saved=m.completeLook(JSON.parse(JSON.stringify(m.appearance(custom))));
  const look=m.activityLook(looks.original,saved,"combat");
  sync(e,self,look,true);
  assert.equal(line.dataset.plate,style);
  assert.equal(line.dataset.plateMotion,"enhanced");
  assert.equal(line.style["--plate-alpha"],"0.63");
  assert.equal(line.style["--plate-accent"],"#fea678");
  const layer=e.aura;
  sync(e,self,{...look,auraPlateOpacity:0},true);
  assert.equal(line.dataset.plate,undefined);
  assert.equal(line.style["--plate-accent"],undefined);
  assert.equal(e.aura,layer);
  sync(e,self,looks.original,true);
  assert.equal(line.dataset.aura,undefined);
 }
 assert.equal(m.appearance({auraPlateColor:"url(fake)"}).auraPlateColor,undefined);
 assert.equal(m.appearance({auraPlateStyle:"unknown"}).auraPlateStyle,undefined);
 assert.equal(m.appearance({auraPlateOpacity:120}).auraPlateOpacity,100);
 // Aura bars must use the exact shared bar-opacity result; their visual treatment must not
 // disable bar-level animation (notably the pulse fill) or the independent Aura descendants.
 const auraBarRule=css.split(".meter .meter-row.own[data-aura] .meter-bar{")[1]?.split("}")[0]||"";
 assert.ok(auraBarRule.includes("opacity:var(--fill-opacity)"),"Aura bar must consume shared effective opacity");
 assert.ok(!auraBarRule.includes("opacity:var(--fill-opacity)!important"),"bar opacity must remain animatable by the pulse keyframes");
 assert.ok(css.includes("animation:meter-sweep")&&css.includes("@keyframes meter-sweep"),"pulse sweeps a separate highlight");
 assert.ok(!css.includes("animation:visual-pulse"),"pulse must leave the entire bar opacity stable");
 assert.ok(!auraBarRule.includes("animation:none!important"),"Aura styling must not cancel live bar animation");
 assert.ok(css.includes("--fill-opacity:clamp(0,var(--bar-opacity),1)")&&css.includes("filter:var(--bar-light,none)"),"bar intensity must affect brightness independently");
 const effectiveBarOpacity=(barOpacity,panelOpacity,intensity)=>Math.max(0,Math.min(1,(barOpacity<0?(panelOpacity/100)*.84:barOpacity/100)));
 for(const theme of "dragon divine thunder void frost astral phoenix jade tide sakura slipstream".split(" ")){
  assert.ok(css.includes("[data-aura="+theme+"]"),"theme CSS exists: "+theme);
  for(const opacity of [25,50,75,100])for(const intensity of [25,60,100]){
   const actual=effectiveBarOpacity(opacity,72,intensity);
   assert.ok(Math.abs(actual-(opacity/100))<1e-9,theme+" opacity "+opacity+" intensity "+intensity);
  }
  assert.ok(Math.abs(effectiveBarOpacity(-1,72,60)-.72*.84)<1e-9,theme+" automatic opacity");
 }
 console.log("PASS nameplate styles, custom look round trips, cleanup and selective preset pairings");
 console.log("PASS Dynamic Aura themes, activity appearance, motion gating, owner and death lifecycle");
}

// Aura preview should stay equipped during automatic cycles. Explicit Death still wins.
for(const size of [3,8,16]){
 for(let tick=0;tick<40;tick++){
  assert.equal(m.motionDemo(tick,size,"normal",true).rows.find(r=>r.own).dead,false);
 }
 assert.equal(m.motionDemo(6,size,"dead",true).rows.find(r=>r.own).dead,true);
}
console.log("PASS steady Dynamic Aura preview and explicit death scene");

const renderer=fs.readFileSync(new URL("../assistants/dps-meter/meter-render.js",import.meta.url),"utf8");
const styles=fs.readFileSync(new URL("../assistants/dps-meter/meter.css",import.meta.url),"utf8");
assert(renderer.includes("cell.animate("),"Live DPS values should animate between packet updates");
assert(renderer.includes("ctx.active&&motion(prefs)"),"Number transitions must respect live motion/accessibility settings");
assert(styles.includes("transition:transform .42s"),"DPS bars should use smooth transform interpolation");
assert(!styles.includes("will-change:transform"),"DPS bars must not pin a GPU layer for every row");
assert(renderer.includes("e.rankAnim=e.line.animate("),"Rank movement should use Web Animations API interpolation");
console.log("Live meter animation architecture checks passed");

{
 const source=fs.readFileSync(new URL("../assistants/dps-meter/meter-render.js",import.meta.url),"utf8");
 const helper=source.slice(source.indexOf("function animateNumber("),source.indexOf("function updateNumber("))+"\nanimateNumber";
 const animateNumber=vm.runInNewContext(helper,{Number});
 let calls=0,cancels=0;
 const cell={_valueMotion:null,animate(frames,options){calls++;this.frames=frames;this.options=options;return {playState:"running",cancel(){cancels++;}};}};
 animateNumber(cell,100,120);
 assert.equal(calls,1,"first finite value change should animate");
 assert.equal(cell.options.duration,170);
 animateNumber(cell,120,140);
 assert.equal(calls,1,"rapid combat updates must not restart an in-flight transition");
 assert.equal(cancels,0);
 cell._valueMotion.playState="finished";
 animateNumber(cell,140,130);
 assert.equal(calls,2,"a completed transition should allow the next value animation");
 assert.equal(cancels,1,"completed animation should be cleaned up before reuse");
 animateNumber(cell,130,130);
 animateNumber(cell,NaN,150);
 assert.equal(calls,2,"unchanged or non-finite values must not animate");
 assert.ok(source.includes("ctx.active&&motion(prefs)"),"number animation must remain gated by live motion/accessibility state");
}


// Performance protection must not make live fills snap while expensive effects are suppressed.
{
 const prefs={...m.motionPreset("premium"),motionProtect:true};
 for(const view of [{captureScope:"nearby",fps:60},{fps:20},{mapId:20}]){
  assert.equal(m.motionAllowed(prefs,view),false);
  assert.equal(m.fillMotionAllowed(prefs,view),true);
  assert.equal(m.rankMotionAllowed(prefs,view),true);
 }
 for(const view of [null,{retained:true},{memoryPressure:true}]){assert.equal(m.fillMotionAllowed(prefs,view),false);assert.equal(m.rankMotionAllowed(prefs,view),false);}
 assert.equal(m.fillMotionAllowed(prefs,{fps:60},true),false);
 assert.equal(m.rankMotionAllowed(prefs,{fps:60},true),false);
 for(const patch of [{motion:false},{animation:"instant"},{motionRank:"off"}])assert.equal(m.rankMotionAllowed({...prefs,...patch},{fps:60}),false);
 for(const patch of [{motion:false},{animation:"instant"},{motionBar:"off"}])assert.equal(m.fillMotionAllowed({...prefs,...patch},{fps:60}),false);
 const renderer=fs.readFileSync(new URL("../assistants/dps-meter/meter-render.js",import.meta.url),"utf8");
 const css=fs.readFileSync(new URL("../assistants/dps-meter/meter.css",import.meta.url),"utf8");
 assert.ok(renderer.includes('toggle("smooth-fill",motion(prefs)&&MeterLogic.fillMotionAllowed'));
 assert.ok(css.includes(":not(.smooth-fill .meter-bar){transition:none!important}"));
 assert.ok(css.includes(".meter.no-motion:not(.smooth-fill) .meter-bar"));
 console.log("PASS protected live fill interpolation and motion opt-outs");
}

{
 const source=fs.readFileSync(new URL("../assistants/dps-meter/meter-render.js",import.meta.url),"utf8");
 const reorder=vm.runInNewContext(source.slice(source.indexOf("function reorderRows("),source.indexOf("function entryFrames("))+"\nreorderRows");
 for(const modern of [true,false]){
  const nodes=["A","B","C","D"].map(id=>({id,dataset:id==="B"?{aura:"dragon"}:{}}));
  let order=[...nodes],moves=[];
  for(const n of nodes)Object.defineProperty(n,"nextElementSibling",{get:()=>order[order.indexOf(n)+1]||null});
  const move=(node,before)=>{moves.push(node.id);order.splice(order.indexOf(node),1);order.splice(before===null?order.length:order.indexOf(before),0,node);};
  const list=modern?{moveBefore:move,insertBefore(){throw Error("state-preserving move preferred");}}:{insertBefore:move};
  reorder(list,[nodes[2],nodes[1],nodes[0],nodes[3]]);
  assert.equal(order.map(n=>n.id).join(""),"CBAD");
  assert.ok(!moves.includes("B"),"animated owner must stay attached");
  moves=[];reorder(list,order.slice());assert.equal(moves.length,0,"unchanged order must not move nodes");
 }
 console.log("PASS state-preserving rank reorder");
}

{
 const view={targetName:"Ludra",captureScope:"party",partySize:1,rosterConfirmed:false,rows:[{own:true,damage:200}]};
 assert.equal(m.groupGap(view),"roster");
 assert.equal(m.coverage(view),"Partial");
 assert.equal(m.groupGap({...view,partySize:6,rosterConfirmed:true}),"hits");
 assert.equal(m.groupGap({...view,rows:[...view.rows,{own:false,damage:10}]}),"");
 assert.equal(m.groupGap({...view,partySize:6,rosterConfirmed:true,rows:[...view.rows,{own:false,damage:10}]}),"hits");
 assert.equal(m.groupGap({...view,partySize:2,rosterConfirmed:true,rows:[...view.rows,{own:false,damage:10}]}),"");
 assert.equal(m.groupGap({...view,captureScope:"self"}),"");
 assert.equal(m.groupGap({...view,targetName:"Dummy",dummy:true}),"");
 assert.equal(m.groupGap({...view,targetName:"Dummy",dummy:true,rosterConfirmed:true,partySize:2}),"hits");
 console.log("PASS late Force start and same-dummy group warnings");
}

{
 const fills=m.visualSpecs.barFill[1].split(" "),edges=m.visualSpecs.barEdge[1].split(" ");
 assert.equal(new Set(fills).size,23);
 assert.equal(new Set(edges).size,15);
 for(const barFill of fills)for(const barEdge of edges){
  const input={barFill,barEdge,materialDepth:75,edgeTint:"custom",edgeColor:"#123456",edgeWidth:18,edgeSpeed:0,edgeParticles:0,effectBalance:false,effectSync:false};
  const roundTrip=m.cosmeticPatch(m.completeLook(input));
  for(const [key,value] of Object.entries(input))assert.equal(roundTrip[key],value,key);
 }
 assert.equal(m.appearance({edgeWidth:999}).edgeWidth,48);
 assert.equal(m.appearance({edgeSpeed:-2}).edgeSpeed,0);
 assert.equal(m.appearance({edgeTint:"invalid"}).edgeTint,undefined);
 console.log("PASS material and edge combinations, tuning bounds and saved looks");
}

// Current PvE ratings are not fight averages, and never transfer across characters.
{
 const character={name:"MrEz",serverId:1506},sample={livePveName:"MrEz",livePveServer:1506,livePveStats:{accuracy:2480,critical:2150}};
 const read=(c,t)=>JSON.parse(JSON.stringify(m.livePveStats(c,t)));
 assert.deepEqual(read(character,sample),{accuracy:2480,critical:2150});
 assert.equal(read({...character,name:"Another"},sample),null);
 assert.equal(read({...character,serverId:1507},sample),null);
 assert.equal(read(character,{...sample,livePveStats:null}),null);
 assert.deepEqual(read(character,{...sample,livePveStats:{accuracy:-1,critical:0}}),{accuracy:null,critical:0});
 assert.deepEqual(read(character,{...sample,livePveStats:{accuracy:2280,critical:1850}}),{accuracy:2280,critical:1850});
 for(const placement of ["both","standby","meter","off"])for(const mode of ["standby","meter"]){
  const enabled=placement==="both"||placement===mode;
  assert.deepEqual(Array.from(m.livePveSelection({livePvePlacement:placement,livePveCritical:false},mode)),[enabled,false]);
 }
 assert.deepEqual(Array.from(m.livePveSelection({},"meter")),[false,false]);
 assert.equal(m.livePvePlacement("invalid"),"both");
 console.log("PASS live PvE stat identity, missing fields, live changes, placement and separate toggles");
}

// The presentation clock never modifies raw inputs, survives reparenting, and
// retargets from the last painted position instead of queuing old snapshots.
{
 const source=fs.readFileSync(new URL("../assistants/dps-meter/bar-motion.js",import.meta.url),"utf8");
 let now=0,seq=0,frames=new Map(),hidden=false,reduce=false;
 const events={},mediaEvents={};
 const media={get matches(){return reduce;},addEventListener:(k,f)=>mediaEvents[k]=f};
 const motion=vm.runInNewContext(source+"\nBarMotion",{
  performance:{now:()=>now},document:{get hidden(){return hidden;},addEventListener:(k,f)=>events[k]=f},
  matchMedia:()=>media,requestAnimationFrame:f=>{frames.set(++seq,f);return seq;},cancelAnimationFrame:id=>frames.delete(id)
 });
 const make=()=>({isConnected:true,closest:()=>null,style:{setProperty(k,v){this[k]=v;}}});
 const step=t=>{now=t;const queued=[...frames];frames.clear();for(const [,f] of queued)f(t);};
 const a=make(),b=make(),hp=make(),st=make();
 const dps=(node,value,key="fight")=>motion.set(node,value,{key,property:"--visual-fill",duration:300});
 dps(a,1);dps(b,.6);motion.set(hp,.8,{key:"boss",property:"transform"});motion.set(st,.2,{key:"boss",property:"transform"});
 assert.equal(frames.size,0,"first observation snaps");
 dps(a,.8);dps(b,1);motion.set(hp,.2,{key:"boss",property:"transform"});motion.set(st,.9,{key:"boss",property:"transform"});
 assert.equal(frames.size,1,"all live bars share a single frame callback");
 assert.equal(+b.style["--visual-fill"],.6);
 step(100);
 assert(+a.style["--visual-fill"]<1&&+a.style["--visual-fill"]>.8);
 assert(+b.style["--visual-fill"]>.6&&+b.style["--visual-fill"]<1);
 assert.notEqual(hp.style.transform,"scaleX(0.2)");assert.notEqual(st.style.transform,"scaleX(0.9)");
 const before=b.style["--visual-fill"];
 b.isConnected=false;b.isConnected=true; // reparenting in the same render
 dps(b,.7);assert.equal(b.style["--visual-fill"],before);
 step(200);assert(+b.style["--visual-fill"]<+before&&+b.style["--visual-fill"]>.7);
 step(500);assert.equal(+b.style["--visual-fill"],.7);assert.equal(+a.style["--visual-fill"],.8);
 assert.equal(hp.style.transform,"scaleX(0.2)");assert.equal(st.style.transform,"scaleX(0.9)");assert.equal(frames.size,0);
 dps(b,1);dps(b,.4,"new encounter");assert.equal(+b.style["--visual-fill"],.4);assert.equal(frames.size,0);
 dps(b,.9,"new encounter");motion.set(b,.1,{key:"new encounter",property:"--visual-fill",enabled:false});assert.equal(+b.style["--visual-fill"],.1);assert.equal(frames.size,0);
 dps(b,.8,"new encounter");hidden=true;events.visibilitychange();assert.equal(+b.style["--visual-fill"],.8);assert.equal(frames.size,0);
 hidden=false;dps(b,.9,"new encounter");reduce=true;mediaEvents.change();assert.equal(+b.style["--visual-fill"],.9);assert.equal(frames.size,0);
 reduce=false;dps(b,.6,"new encounter");motion.finishWithin(b);assert.equal(+b.style["--visual-fill"],.6);assert.equal(frames.size,0);
 for(const view of [{ended:true},{idle:true},{outcome:"kill"},{retained:true}])assert.equal(m.basicMotionAllowed({motion:true},view),false);
 const css=fs.readFileSync(new URL("../assistants/dps-meter/meter.css",import.meta.url),"utf8");
 assert(!/var\(--fill\)/.test(css),"new material width rules must use the shared visual ratio");
 assert(css.includes("width:calc(100% * var(--visual-fill,var(--fill,0)))"));
 console.log("PASS shared bar clock, DPS retarget, boss HP/stagger, reset and idle safeguards");
}

// Footer retains real current values and existing averages, without visible average cells.
{
 const source=fs.readFileSync(new URL("../assistants/dps-meter/meter-render.js",import.meta.url),"utf8");
 const fn=vm.runInNewContext(source.slice(source.indexOf("function updateTelemetry("),source.indexOf("function action("))+"\nupdateFooterTelemetry",{MeterLogic:m,put:(node,value)=>node.textContent=String(value)});
 const make=()=>({dataset:{},parentElement:{},title:"",textContent:""});
 const state={ping:make(),fps:make(),telemetry:{}};
 const view={ping:87,fps:71,rollingPerformance:{ping:90,fps:75,windows:{30:{ping:83,fps:72}}},performance:{ping:55,fps:120}};
 fn(state,view,{performanceWindow:30},false);
 assert.equal(state.ping.textContent,"87 ms");assert.equal(state.fps.textContent,"71");
 assert.match(state.ping.title,/30 s avg: 83 ms/);assert.match(state.fps.parentElement.title,/30 s avg: 72 FPS/);
 assert.equal(state.ping.dataset.quality,m.telemetryTone("ping",87));assert.equal(state.fps.dataset.quality,m.telemetryTone("fps",71));
 fn(state,view,{performanceWindow:600,showPerformance:false},false);assert.equal(state.telemetry.hidden,true);
 assert.match(state.ping.title,/10 min avg: 90 ms/);assert.match(state.fps.title,/10 min avg: 75 FPS/);
 fn(state,view,{},true);assert.equal(state.ping.textContent,"—");assert.equal(state.fps.textContent,"—");
 assert.match(state.ping.title,/Fight avg: 55 ms/);assert.match(state.fps.title,/Fight avg: 120 FPS/);
 fn(state,{rollingPerformance:{transition:true}},{},false);assert.equal(state.ping.textContent,"Loading…");assert.equal(state.fps.textContent,"—");assert.match(state.ping.title,/avg: Unavailable/);assert.equal(state.telemetry.hidden,false);
 assert(!source.includes('el("span","telemetry-heading"'));assert(!source.includes('el("strong","avg-ping"'));
 console.log("PASS compact footer current values, rolling average tooltips, visibility and history");
}

// Artwork choices travel as short allowlisted keys. Custom photos stay local.
{
 const savedPhoto="data:image/webp;base64,AAAA";
 const card=vm.runInNewContext(standbySource+"\nStandbyCard",{MeterLogic:m,MeterRender:{}});
 const css=new Map();
 const root={style:{getPropertyValue:k=>css.get(k)||"",setProperty:(k,v)=>css.set(k,v),removeProperty:k=>css.delete(k)}};
 const header=()=>css.get("--standby-header-image");
 const renderer=fs.readFileSync(new URL("../assistants/dps-meter/meter-render.js",import.meta.url),"utf8");
 const classImage=vm.runInNewContext(renderer.slice(renderer.indexOf("function classImage("),renderer.indexOf("function reorderRows("))+"\nclassImage");
 assert.equal(m.appearanceDefaults.classArtwork,"original");
 assert.equal(m.appearanceDefaults.standbyScene,"auto");
 assert.deepEqual({...m.appearance({standbyScene:"../file",classArtwork:"bad"})},{});
 for(const file of ["assassin","brawler","chanter","cleric","gladiator","ranger","sorcerer","spiritmaster","templar"]){
  for(const pack of ["original","jewel"]){
   const png=fs.readFileSync(new URL("../assistants/dps-meter/"+classImage(file,pack),import.meta.url));
   const dim=pack==="jewel"?128:64;
   assert.equal(png.toString("ascii",1,4),"PNG");
   assert.equal(png.readUInt32BE(16),dim);assert.equal(png.readUInt32BE(20),dim);
  }
 }
 for(const scene of ["celestial","crimson","astral","jade"]){
  const choice=m.appearance({standbyScene:scene,classArtwork:"jewel"});
  assert.equal(m.standbyLook(choice).standbyScene,scene);
  assert.equal(m.standbyLook(choice).classArtwork,"jewel");
  card.setWallpaper(root,savedPhoto,scene);
  assert.equal(header(),'url("assets/scenes/'+scene+'.webp")');
  const bytes=fs.readFileSync(new URL("../assistants/dps-meter/assets/scenes/"+scene+".webp",import.meta.url));
  assert.equal(bytes.toString("ascii",8,12),"WEBP");
 }
 card.setWallpaper(root,savedPhoto,"original");assert.equal(header(),undefined);
 card.setWallpaper(root,savedPhoto,"auto");assert.equal(header(),'url("'+savedPhoto+'")');
 card.setWallpaper(root,null,"auto");assert.equal(header(),undefined);
 console.log("PASS class artwork, scene choices and saved photo restoration");
}

// Music is isolated from combat DOM and only mounts on an enabled, valid snapshot.
{
 class MusicNode{
  constructor(tag){this.tagName=tag;this.children=[];this.parentNode=null;this.className="";this.textContent="";this.attrs={};this.hidden=false;this.disabled=false;}
  get classList(){return {contains:s=>this.className.split(" ").includes(s)};}
  get lastElementChild(){return this.children.at(-1)||null;}
  get nextElementSibling(){return this.parentNode?.children[this.parentNode.children.indexOf(this)+1]||null;}
  append(...nodes){for(const n of nodes){n.remove();n.parentNode=this;this.children.push(n);}}
  remove(){if(this.parentNode){const a=this.parentNode.children;a.splice(a.indexOf(this),1);this.parentNode=null;}}
  querySelector(sel){return this.children.find(n=>n.className===sel.slice(1))||null;}
  getAttribute(k){return this.attrs[k]??null;}
  setAttribute(k,v){this.attrs[k]=String(v);}
  removeAttribute(k){delete this.attrs[k];}
  set src(v){this.setAttribute("src",v);}
  addEventListener(){}
 }
 const root=new MusicNode("main"),card=new MusicNode("section"),pvp=new MusicNode("section"),grip=new MusicNode("span");
 root.className="is-standby";card.className="standby-card";pvp.className="combat-kda";grip.className="meter-resize";root.append(card,pvp,grip);
 const source=fs.readFileSync(new URL("../assistants/dps-meter/now-playing.js",import.meta.url),"utf8");
 let allocations=0;const Music=vm.runInNewContext(source+"\nNowPlaying",{document:{createElement:t=>{allocations++;return new MusicNode(t);}}});
 const sent=[],widget=Music.create(root,async payload=>sent.push(payload));
 const snapshot={token:1,title:"A very long track title",artist:"Artist",playing:true,previous:true,next:true,toggle:true,artwork:"https://not-allowed.example/cover"};
 widget.receive(snapshot);widget.layout();assert.equal(allocations,0);
 widget.setEnabled(true);widget.receive({token:-1,title:"bad"});assert.equal(allocations,0);
 widget.receive(snapshot);const footer=card.lastElementChild,controls=footer.children[2].children;
 assert.equal(footer.className,"now-playing");assert.equal(footer.children[0].children[1].getAttribute("src"),null);
 assert.equal(controls.length,3);assert.equal(controls[1].getAttribute("aria-label"),"Pause");
 for(const b of controls)b.onclick();assert.deepEqual(sent.map(s=>s.command),["previous","pause","next"]);assert(sent.every(s=>s.token===1));
 widget.lock(true);controls[1].onclick();assert.equal(sent.length,3);assert(controls.every(b=>b.disabled));
 widget.lock(false);widget.receive({...snapshot,playing:false,next:false,artwork:"data:image/bmp;base64,Qk0="});
 assert.equal(controls[1].getAttribute("aria-label"),"Play");assert(controls[2].disabled);controls[1].onclick();assert.equal(sent.at(-1).command,"play");
 assert.equal(footer.children[0].children[1].getAttribute("src"),"data:image/bmp;base64,Qk0=");
 root.className="";widget.layout();assert.equal(root.lastElementChild,footer);assert.equal(pvp.parentNode,root);
 const count=allocations;widget.layout();widget.lock(false);assert.equal(count,allocations);assert.equal(root.lastElementChild,footer);
 root.className="is-standby";widget.layout();assert.equal(card.lastElementChild,footer);assert.equal(count,allocations);
 widget.receive(null);assert.equal(footer.parentNode,null);
 widget.receive(snapshot);widget.setEnabled(false);const offCount=allocations;widget.receive(snapshot);widget.layout();assert.equal(offCount,allocations);assert.equal(card.children.length,0);
 widget.setEnabled(true);widget.receive(snapshot);widget.dispose();assert.equal(card.children.length,0);
 widget.receive(snapshot);assert.equal(card.children.length,0);
 console.log("PASS Now Playing opt-in, metadata safety, three controls, lock, mode transitions, collapse and teardown");
}

// Final combined audit: native wire schema, delayed map/character events, and
// unknown counters. Test the real module rather than a duplicate formula.
{
 const x=PvP.create();x.character({name:"Tester",serverId:1301});x.area(100001);
 assert(x.add({kind:"kill",seq:1,at:t,map_id:20,owner:[1301,"Tester"]},t,5));
 assert.equal(x.abyssObserved().kill,1);assert.equal(x.view().location,"Abyss");
 assert(x.add({kind:"assist",seq:2,at:t+1,mapId:null,owner:[1301,"Tester"]},t+1,5));
 assert.equal(x.view().location,"Unknown location");
 x.area(20);assert.equal(x.view(),null);
 x.character({name:"Other",serverId:1301});
 assert(!x.add({kind:"death",seq:3,at:t+2,mapId:20,owner:[1301,"Tester"]},t+2,5));
 assert(!x.add({kind:"death",seq:4,at:t+3,mapId:20,owner:null},t+3,5));
 assert(x.add({kind:"death",seq:5,at:t+4,mapId:20,owner:[1301,"Other"]},t+4,5));
 assert.equal(x.view().total.death,1);
 assert.equal(m.rates({damage:100,misses:1,resists:0}).hit,null);
 assert.equal(m.rates({damage:100,hits:2,skills:[{damage:30,crits:1}],misses:0,resists:0}).crit,null);
 assert.equal(m.rates({damage:100,skills:[{damage:100,hits:2,crits:1}],misses:1,resists:0}).hit,200/3);
 assert.equal(m.rates({damage:100,skills:[{damage:100,hits:2,crits:1}],partialSkills:true,misses:1,resists:0}).hit,null);
 const rows=Array.from({length:32},(_,id)=>({id,damage:100,own:id===31}));
 assert.equal(m.filtered(m.rows({captureScope:"nearby",rows}),"all").length,32);
 assert.equal(m.filtered(rows,"top5").at(-1).id,31);
 const watch=m.playerWatch(),row={id:7,name:"Same",job:"Cleric",damage:100,own:false};
 watch.select({id:"first",serverId:1},row);assert.equal(watch.update({id:"first",serverId:1,rows:[row]}).status,"Live");
 assert.equal(watch.update({id:"next",serverId:1,rows:[row]}).status,"Waiting");
 const verified={...row,playerKey:"1301:12345"};watch.select({id:"first",serverId:1},verified);
 assert.equal(watch.update({id:"next",serverId:1,rows:[{...verified,id:8}]}).status,"Live");
 assert.equal(watch.update({id:"third",serverId:1,rows:[{...verified,playerKey:"2301:12345"}]}).status,"Waiting");
}
{
 const map=new Map(),store={get:async k=>map.get(k)??null,set:async(k,v)=>{if(v===null)map.delete(k);else map.set(k,structuredClone(v));}};
 map.set("meter-final-0",{broken:true});map.set("meter-final-1",{id:"pending",last:1000,rows:[]});
 map.set("meter-final-3",{id:"pending",last:1000,rows:[]});
 const backlog=History.finalBacklog(store);await backlog.load();
 assert.equal(backlog.isolated(),2);assert.equal(backlog.size(),1);
 await backlog.stage({id:"new",last:2000,rows:[]});assert.equal(map.get("meter-final-0").broken,true);assert.equal(backlog.size(),2);
 const saved=[];await backlog.replayOne(async v=>saved.push(v.id));assert.deepEqual(saved,["pending"]);
 await backlog.forget(backlog.ids());assert.equal(backlog.size(),0);
 const restart=History.finalBacklog(store);await restart.load();assert.equal(restart.size(),0);assert.equal(restart.isolated(),1);
 assert.equal(map.get("meter-final-0").broken,true);
 map.set("meter-final-1",{id:"clear",last:1000,rows:[]});map.set("meter-final-2",{id:"clear",last:1000,rows:[]});
 await restart.load(true);await restart.forget(["clear"]);await restart.load(true);assert.equal(restart.size(),0);assert.equal(restart.isolated(),1);
 const good={id:"backup:1",start:1000,last:11000,duration:10000,total:200,rows:[{id:1,name:"Me",own:true,damage:100,hits:2,crits:1,skills:[]},{id:2,name:"Ally",damage:100,skills:[]}],timeline:[[0,100],[5000,100]],ownTimeline:[[0,100,2,1]]};
 const parse=v=>History.parseBackup(JSON.stringify({version:1,format:"mrez-encounters",records:[v]}));
 assert.equal(parse(good).length,1);
 const truncated={...good,truncated:true,omittedDamage:100,timeline:[[0,200],[5000,100]]};
 assert.equal(parse(truncated).length,1);assert.throws(()=>parse({...truncated,truncated:false}));assert.throws(()=>parse({...truncated,omittedDamage:99}));assert.throws(()=>parse({...truncated,omittedDamage:-1}));
 for(const v of [{...good,rows:[good.rows[0],{...good.rows[1],id:1}]},{...good,rows:[{...good.rows[0],deadMs:10001},good.rows[1]]},{...good,timeline:[[0,201]]},{...good,ownTimeline:[[0,101,2,1]]},{...good,timeline:[[5000,100],[0,100]]},{...good,ended:false,outcome:"kill"}])assert.throws(()=>parse(v));
}
console.log("PASS final audit: delayed native PvP events, complete counters, 32 rows, stable identity, isolated journal and backup relationships.");
