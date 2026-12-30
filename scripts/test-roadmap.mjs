import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const context=vm.createContext({setTimeout,clearTimeout});
const read=(name)=>fs.readFileSync(new URL("../assistants/dps-meter/"+name+".js",import.meta.url),"utf8");
const m=vm.runInContext(read("meter-logic")+"\nMeterLogic",context);
const history=vm.runInContext(read("history-storage")+"\nCompanionHistory",context);
const review=vm.runInContext(read("combat-review")+"\nCombatReview",context);
const me={id:1,job:"Cleric",name:"PrivateName",own:true,damage:9000,hits:12,dps:150,skills:[{code:1,damage:9000}],skillDetailsIncluded:true};
const fight={id:"3:100",start:100,last:60100,total:9000,duration:60000,mapId:600081,npc:7,serverId:2,captureScope:"party",rosterConfirmed:true,groupCoverage:true,partySize:1,dummy:true,dummySeconds:60,outcome:"timed",rows:[me],targetName:"Training",notes:"My private notes"};
assert.equal(m.filtered(Array.from({length:32},(_,id)=>({id})),"all").length,32);
assert.equal(m.compareFights(fight,{...fight}).comparable,true);
for(const change of [{serverId:3},{duration:180000},{dummySeconds:300},{dummy:false},{truncated:true}]){
 assert.equal(m.compareFights(fight,{...fight,...change}).comparable,false);
}
const entry={...fight,ownName:me.name,ownClass:"cleric",ownDps:150};
assert.equal(m.personalBest([{...entry,serverId:3,outcome:"kill"}],fight),null);
assert.equal(review.cohort(fight,[entry,{...entry,duration:180000},{...entry,serverId:3},{...entry,session:"other"}]).length,1);
assert.equal(review.stats([20,10,40,30]).median,25);
assert.equal(review.stats([10,10,10]).cv,0);
assert.doesNotMatch(review.anonymous(fight),/Private|notes/);
let acc=m.sample(null,{...fight,sampleAt:100,ping:50,fps:100});
acc=m.sample(acc,{...fight,sampleAt:1100,ping:150,fps:10});
acc=m.sample(acc,{...fight,sampleAt:1100,ping:0,fps:10});
assert.equal(m.averages(acc).ping,100);assert.equal(m.averages(acc).fps,55);
const pace={...fight,mapId:600082,dummy:false,initialHpPercent:100,hpAgeMs:0,elapsed:20000,boss:true,hpCurrent:800,hpMax:1000,hpStale:false,groupCurrentDps:150,groupAverageDps:150,groupSize:2,groupCoverage:true};
assert.equal(m.groupPace({...pace,hpAgeMs:5001},{"600082:7":60}).tone,"unknown");
assert.equal(m.groupPace({...pace,hpAgeMs:5000},{"600082:7":60}).tone,"good");
const easyPace={...pace,mapId:600081,hpAgeMs:0};
assert.equal(m.enrage(easyPace,{"600081:7":60}),null);
assert.equal(m.groupPace(easyPace,{"600081:7":60}).required,null);
const delta=()=>({...fight,rows:[{...me,skillDetailsIncluded:false,skills:[],reuseSkills:true}]});
assert.equal(review.ingest(delta(),null).skillDetailsComplete,false);
assert.equal(review.ingest(delta(),fight).rows[0].skills[0].damage,9000);
assert.equal(review.ingest(delta(),{...fight,serverId:4}).skillDetailsComplete,false);
const backup=JSON.stringify({format:"mrez-encounters",version:1,records:[fight]});
assert.equal(history.parseBackup(backup).length,1);
for(const bad of [{total:1},{duration:61000},{rows:[{...me,dps:9999}]},{rows:[{...me,crits:13}]},{rows:[{...me,skills:[{code:1,damage:-1}]}]},{rows:[]},{duration:-1},{id:"../file"},{rows:[{...me,skills:Array(97).fill(me.skills[0])}]}]){
 assert.throws(()=>history.parseBackup(JSON.stringify({format:"mrez-encounters",version:1,records:[{...fight,...bad}]})));
}
const sampleBuff=(damage,at,ids,prev)=>review.ingest({...fight,rows:[{...me,damage}],sampleAt:at},prev,{identity:"2:PrivateName",at,buffs:ids.map(id=>({id,name:"Buff "+id}))});
let sample=sampleBuff(100,1000,[1],null);sample=sampleBuff(200,2000,[1,2],sample);sample=sampleBuff(300,3000,[2],sample);
assert.equal(sample.review.buffs.find(b=>b.id===1).alignedDamage,100);
assert.equal(sample.review.buffs.find(b=>b.id===1).observedEnds,1);
assert.equal(sample.review.buffs.find(b=>b.id===2).observedStarts,1);
sample=sampleBuff(1000,9000,[2],sample);assert.equal(sample.review.buffs.find(b=>b.id===2).alignedDamage,100);
const friend={...fight,id:"friend",rows:[{...me,name:"Friend"}]};assert.equal(m.compareFights(fight,friend).comparable,false);assert.equal(m.rotationComparable(fight,friend),false);assert.equal(m.rotationComparable(fight,{...friend,serverId:3}),false);
const oldSample=sampleBuff(100,1000,[1],null);
const repeat=review.ingest({...fight,sampleAt:1500},oldSample,{identity:"2:PrivateName",at:1000,buffs:[{id:1,name:"Buff 1"}]});
assert.equal(repeat.review.buffTicks,1);
const existing=[{id:fight.id,ownName:me.name,ownClass:"cleric",serverId:2}];
assert.equal(history.importCandidate(fight,existing,m.job),null);
const friendRecord={...fight,rows:[{...me,name:"Friend"}]};
const distinct=history.importCandidate(friendRecord,existing,m.job);assert.notEqual(distinct.id,fight.id);assert.equal(distinct.importOrigin,fight.id);
assert.equal(history.importCandidate(friendRecord,[...existing,{id:distinct.id,importOrigin:distinct.importOrigin,ownName:"Friend",ownClass:"cleric",serverId:2}],m.job),null);
let current=null;
for(let i=0;i<28800;i++){
 const sampleAt=1000*i+100;
 current=review.ingest({...fight,sampleAt,ping:i%2?180:30,fps:i%2?20:65},current,
  {identity:"2:PrivateName",at:sampleAt,buffs:[{id:i%300,name:"Buff"}]});
}
assert.equal(current.review.events.length,40);assert.equal(current.review.buffs.length,48);
assert.equal(current.review.buffTicks,28800);assert(JSON.stringify(current.review).length<10000);
assert.equal(review.ingest({...fight,id:"new"},current).review.ticks,1);
const turn=()=>new Promise(resolve=>setImmediate(resolve));
const written=[];let attempts=0,lastStatus,release;
const queue=history.writer(async (view,current)=>{
 if(!attempts++)throw Error("disk unavailable");
 if(view.pause)await new Promise(resolve=>{release=resolve;});
 if(current())written.push(view.id+":"+view.v);
},s=>lastStatus=s);
queue.add({id:"a",v:1},true);await turn();
assert(lastStatus.failed);
queue.add({id:"b",v:1},true);await turn();
assert.deepEqual(written,["b:1"]);
queue.retry();await turn();assert.deepEqual(written,["b:1","a:1"]);
queue.add({id:"c",v:1,pause:true},false);
for(let i=2;i<=50;i++)queue.add({id:"c",v:i},i===50);
queue.add({id:"c",v:51},false); // delayed live checkpoint cannot replace final
queue.add({id:"delete",v:9},true);queue.forget(["delete"]);
release();await turn();assert.equal(queue.size(),0);assert.deepEqual(written,["b:1","a:1","c:50"]);
console.log("PASS roadmap: server and duration isolation, anonymous transfer, sample timing, 28,800 synthetic ticks, bounded telemetry, failed writes, final flush and cancellation");
const storage=new Map();
const archive=history.open({get:async k=>storage.get(k)??null,set:async(k,v)=>v===null?storage.delete(k):storage.set(k,v)},
 v=>({id:v.id,key:history.fightKey(v.id),last:v.last}));
await archive.save(fight);
await archive.save({...delta(),skillDetailsComplete:false});
const recovered=storage.get(history.fightKey(fight.id));
assert.equal(recovered.rows[0].partialSkills,true);
assert.equal(recovered.rows[0].skills[0].damage,9000);
assert.equal(m.compareFights(fight,recovered).comparable,false);
await archive.save(fight);
for(let i=1;i<history.capacity;i++)await archive.save({...fight,id:"limit:"+i});
assert.equal(history.capacity,1000);
assert.equal(archive.current().length,1000);
await assert.rejects(archive.save({...fight,id:"over-limit"}),/1000/);
assert.equal(storage.get(history.fightKey(fight.id)).rows[0].skills.length,1);
let capacityAttempts=0,capacityStatus,scheduled=0;
const capacityQueue=history.writer(async view=>{capacityAttempts++;await archive.save(view);},s=>capacityStatus=s,Date.now,()=>{scheduled++;return 1;},()=>{});
capacityQueue.add({...fight,id:"blocked-final"},true);await turn();
assert.equal(capacityStatus.blocked,1);assert.equal(capacityQueue.size(),1);assert.equal(scheduled,0);
capacityQueue.add({...fight,id:"blocked-final",total:9001},false);await turn();
assert.equal(capacityAttempts,1);
await archive.remove([archive.current()[0]]);capacityQueue.retry();await turn();
assert.equal(capacityQueue.size(),0);assert.equal(capacityAttempts,2);
assert.equal(storage.get(history.fightKey("blocked-final")).total,fight.total);
console.log("PASS capacity errors do not schedule retries; saved final survives until user frees space.");
const rr=m.reviewRange({timeline:[[0,10],[5000,20],[10000,30]]},5000,15000);assert.equal(rr.damage,50);assert.equal(rr.seconds,10);assert.equal(rr.dps,5);
assert.equal(m.reviewRange({timeline:[[0,10]]},1,4999),null);
assert.equal(m.reviewRange({timeline:[[0,10],[10000,20]]},0,15000).partial,true);
const castView={...fight,castOrder:[[1300,1],[1100,2]],ownCasts:[{code:2,name:"Observed"}]};
assert.equal(m.rotation(castView,15)[0].name,"Observed");assert.equal(m.rotation(castView,15)[1].gap,200);
assert.doesNotMatch(JSON.stringify(m.publicReport(fight)),/PrivateName|private notes|serverId/);
assert.throws(()=>history.parseBackup(JSON.stringify({format:"mrez-encounters",version:1,records:[{...fight,castOrder:Array(257).fill([100,1])}]})));
const runBase={id:"a",runLabel:"R",serverId:2,ownName:"Me",ownClass:"cleric",mapId:600001,npc:7,initialHpPercent:100,captureScope:"self",start:1000,last:6000,duration:5000,ownDamage:1000,runHealing:10,runDeaths:0,outcome:"kill"};
const runB={...runBase,id:"b",start:7000,last:12000,outcome:"wipe"};
const run=m.runSummary([runBase,runB,{...runB,id:"overlap",start:8000,last:11000},{...runB,id:"other",serverId:3}],runBase);
assert.equal(run.included.length,2);assert.equal(run.overlap,1);assert.equal(run.dps,200);assert.equal(run.downtime,1000);
assert.equal(m.runSummary([runBase,{...runB,runHealing:undefined}],runBase).healing,null);
assert.equal(m.reviewRange({timeline:[[0,10],[0,10]]},0,5000),null);
console.log("PASS manual run totals: identity isolation, overlaps, missing values and active denominator");
const pr=m.personalRange({...fight,timeline:[[0,100],[5000,100]],ownTimeline:[[0,50,2,1],[5000,75,3,2]]},0,10000);
assert.equal(pr.damage,125);assert.equal(pr.dps,12.5);assert.equal(pr.crit,60);assert.equal(m.personalRange({...fight,timeline:[[0,100]],ownTimelinePartial:true,ownTimeline:[]},0,5000),null);
console.log("PASS personal range: aligned damage, observed hits and all-hit crit");
console.log("PASS roadmap foundations: selected buckets, ordered casts, anonymous report fields, cast retention validation");
assert.equal(archive.current().length,history.capacity);
const bulk=archive.current().slice();
await archive.remove(bulk);
assert.equal(archive.current().length,0);
assert.equal([...storage.keys()].filter(k=>k.startsWith("fight-")).length,0);
console.log("PASS archive recovery: preserved prior skill checkpoint, 1000-record limit and bulk deletion");

assert.equal(m.appearance({barBrightness:900}).barBrightness,180);assert.equal(m.appearance({barFill:"metal",fontFamily:"bahnschrift"}).barFill,"metal");assert.equal(m.appearance({accentColor:"url(bad)"}).accentColor,undefined);assert.equal(m.appearance({accentColor:"#AABBCC"}).accentColor,"#aabbcc");assert.equal(m.appearance({barFill:"bad"}).barFill,undefined);assert.match(m.visualColor("cleric",{...m.appearanceDefaults,barBrightness:145}),/^#[0-9a-f]{6}$/);assert.equal(m.appearance({animation:"gentle"}).animation,"gentle");console.log("PASS visual token validation and palette");

const chart=m.timelineSeries({...fight,timeline:[[0,100],[5000,200],[15000,300]],ownTimeline:[[0,50,1,1],[15000,75,2,1]]},0,20000,"both","dps");assert.equal(chart.points.length,3);assert.equal(chart.points[0].self,10);assert.equal(chart.points[1].self,0);assert.equal(chart.peak,60);assert.equal(chart.partial,true);assert.equal(m.timelineSeries({...fight,timeline:[[0,100]],ownTimelinePartial:true},0,5000,"self"),null);assert.equal(m.timelineSeries({...fight,timeline:[[0,100],[0,200]]},0,5000),null);console.log("PASS timeline series, gaps, partial capture and bounded buckets");

const migrated=m.completeLook({barFill:'glass',record:false,lock:true,overlay:false,standbyScale:900,standbyAccent:'bad',standbyEnergy:'false'});
assert.equal(migrated.standbyScale,140);
assert.equal(migrated.standbyAccent,'#e8cc9c');
assert.equal(migrated.standbyEnergy,true);
assert.equal(migrated.numberFont,'default');
for(const key of ['record','overlay','lock','dummySeconds','width'])assert(!Object.hasOwn(migrated,key));
assert.equal(m.completeLook({lock:true}),null);
assert.equal(m.completeLook({motion:false}).animation,'instant');
assert.deepEqual(m.completeLook(JSON.parse(JSON.stringify(migrated))),migrated);
assert.equal(m.timelineSeries({timeline:[[0,2],[4999,3]]},0,10000),null);
assert.equal(m.timelineSeries({timeline:[[0,2],[5000,null]]},0,10000),null);
assert.equal(m.timelineSeries({...fight,timeline:[[0,25]],ownTimeline:[]},0,5000,'self'),null);
const single=m.timelineSeries({...fight,timeline:[[0,25]],ownTimeline:[[0,17,1,0]]},0,5000,'both','damage');
assert.equal(single.selfAverage,17);assert.equal(single.selfPeak,17);assert.equal(single.peak,25);
const longChart=m.timelineSeries({timeline:Array.from({length:180},(_,i)=>[i*5000,i])},0,900000);
assert.equal(longChart.points.length,120);assert.equal(longChart.from,300000);
console.log('PASS appearance migration, input bounds and sparse timeline cases');

const clear={...fight,dummy:false,outcome:"kill",initialHpPercent:100};
const clearEntry={...clear,ownName:me.name,ownClass:"cleric",ownDps:150};
assert.equal(m.compareFights(clear,{...clear,outcome:"wipe"}).comparable,false);
for(const change of [{captureIncomplete:true},{rosterConfirmed:false},{rosterConfirmed:undefined},{initialHpPercent:undefined},{initialHpPercent:60},{groupCoverage:false},{serverId:undefined},{skillDetailsComplete:false},{truncated:true}]){
 const bad={...clear,...change};
 assert.equal(m.compareFights(clear,bad).comparable,false);
 assert.equal(m.personalBest([{...clearEntry,...change}],clear),null);
 assert.equal(review.cohort(clear,[{...clearEntry,...change}]).length,0);
}
assert.equal(m.compareFights({...clear,serverId:undefined},{...clear,serverId:undefined}).comparable,false);
assert.equal(m.personalBest([clearEntry],clear).ownDps,150);
assert.equal(m.enrage({...pace,initialHpPercent:60,killEta:9000},{"600082:7":60}),null);
assert.equal(m.enrage({...pace,groupCoverage:false},{"600082:7":60}),null);
assert.equal(m.publicReport({...clear,truncated:true}).coverage,"Limited");
const sparse=m.reviewRange({timeline:[[0,50000],[15000,50000]]},0,20000);
assert.equal(sparse.seconds,10);assert.equal(sparse.span,20);assert.equal(sparse.coverage,50);
console.log("PASS coverage, comparisons, incomplete timelines and enrage suppression");

assert.equal(m.trialRemaining({...fight,elapsed:50501}),10);
assert.equal(m.trialRemaining({...fight,elapsed:60000,ended:true}),null);
assert.equal(m.trialRemaining({...fight,elapsed:3000,dummySeconds:0}),null);
assert.equal(m.groupPace({...pace,smoothedDps:1000,groupCurrentDps:0},{"600082:7":60}).current,0);
assert.equal(m.coverage({...clear,unresolvedActors:1}),"Partial");
assert.equal(m.enrage({...pace,unresolvedActors:1},{"600082:7":60}),null);
assert.equal(m.coverage({...clear,detailsLimited:true}),"Limited");

const visitA={...runBase,runLabel:""},visitB={...runB,runLabel:""};
assert.equal(m.suggestedVisit([visitB,visitA],visitA).dps,200);
assert.equal(visitA.runLabel,"");
assert.equal(m.suggestedVisit([visitA,visitB],visitA,visitB.id),null);
for(const mismatch of [{serverId:3},{ownName:"Other"},{ownClass:"other"},{importOrigin:"external"},{runLabel:"manual"},{mapId:600003},{start:606001,last:609000}]){
 assert.equal(m.suggestedVisit([visitA,{...visitB,...mismatch}],visitA),null);
}
for(const incomplete of [{unresolvedActors:1},{observedOnly:true},{captureScope:"nearby"}]){
 assert.deepEqual(Array.from(m.runSummary([runBase,{...runB,...incomplete}],runBase).included),[runBase]);
}
console.log("PASS suggested dungeon visits are isolated, read-only and exclude partial capture");

// The canonical desktop palette must maintain readable foreground/background pairs.
const css=fs.readFileSync(new URL("../dashboard/companion.css",import.meta.url),"utf8");
const assistantCss=fs.readFileSync(new URL("../dashboard/assistant.css",import.meta.url),"utf8");
const token=(source,name)=>[...source.matchAll(new RegExp("--"+name+"\\s*:\\s*(#[0-9a-f]{6})(?![0-9a-f])","gi"))].at(-1)?.[1];
function relativeLuminance(hex){
 const rgb=hex.slice(1).match(/../g).map(v=>parseInt(v,16)/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);
 return rgb[0]*0.2126+rgb[1]*0.7152+rgb[2]*0.0722;
}
function contrast(a,b){const values=[relativeLuminance(a),relativeLuminance(b)].sort((a,b)=>b-a);return (values[0]+0.05)/(values[1]+0.05);}
for(const [source,foregrounds,backgrounds] of [[css,["text","muted","accent","ok","warn","bad","info"],["panel","inset","bg"]],[assistantCss,["ink","muted","accent","good","warn","bad","info"],["surface","field"]]]){
 for(const fg of foregrounds)for(const bg of backgrounds){
  const a=token(source,fg),b=token(source,bg);
  assert(a&&b,"Missing desktop color token: "+fg+" / "+bg);
  assert(contrast(a,b)>=4.5,fg+" / "+bg+" fails normal text contrast");
 }
}
console.log("PASS desktop semantic palette contrast");

// Minmax presets are faction-specific supersets of Recommended; countdowns remain live-report based.
const timerSource=name=>fs.readFileSync(new URL("../assistants/event-timers/"+name+".js",import.meta.url),"utf8");
const timerPresetData=vm.runInNewContext(["catalog","timer-logic","event-art"].map(timerSource).join("\n")+"\n({items:[...EVENTS,...BOSSES],pins:TimerLogic.presetPins,migrate:TimerLogic.migratePins,category:EventArt.category})");
const pinsFor=mode=>Array.from(timerPresetData.pins(mode,timerPresetData.items,timerPresetData.category));
for(const [side,prefix,three,six,extra] of [
 ["elyos","101",[8,9,10,15],[12,14,20,22,23],[8,9,10,12,14,15,20]],
 ["asmodian","111",[10,11,14,17],[16,19,20,23,24],[10,11,14,16,17,19,20]]
]){
 const ids=nums=>nums.map(n=>"field:"+prefix+String(n).padStart(3,"0"));
 for(const [hours,expected] of [[3,three],[6,six]]){
  assert.deepEqual(Array.from(timerPresetData.items.filter(i=>i.side===side&&i.respawnHours===hours),i=>i.id).sort(),ids(expected).sort());
 }
 const recommended=pinsFor(side),minmax=pinsFor("minmax-"+side);
 assert.equal(recommended.length,11);
 assert.equal(minmax.length,19);
 assert.equal(new Set(minmax).size,minmax.length);
 assert.deepEqual(minmax.filter(id=>!recommended.includes(id)).sort(),[...ids(extra),"abyss-outland"].sort());
 assert(recommended.every(id=>minmax.includes(id)));
 for(const id of ["artifact","boss-nahma","boss-post-siege","field:2001","boss-kaira"]){assert(recommended.includes(id));assert(minmax.includes(id));assert(pinsFor("all").includes(id));}
 assert(minmax.filter(id=>/^field:(101|111)/.test(id)).every(id=>id.startsWith("field:"+prefix)));
}
assert.deepEqual(pinsFor("minimal"),["festival-elyos","invasion-elyos"]);
assert.deepEqual(Array.from(timerPresetData.migrate(["artifact-middle","artifact","boss-middle-nahma","boss-executor-argo","boss-middle-ducal","boss-tamasa-argo-kaira","field:2001","rift","unknown"],timerPresetData.items)),["artifact","boss-nahma","boss-post-siege","field:2001","rift"]);
assert.deepEqual(Array.from(timerPresetData.items.filter(i=>timerPresetData.category(i)==="abyss"),i=>i.id).sort(),["artifact","boss-kaira","boss-nahma","boss-post-siege","field:2001"].sort());
assert.deepEqual(pinsFor("all"),Array.from(timerPresetData.items,i=>i.id));
console.log("PASS faction Minmax timer presets include Recommended plus all 3h/6h bosses and Outland");


// Automatic groups must never fall back to a time-gap estimate for modern records.
const autoA={...visitA,visitId:"1700000000000-321-1",npc:7,captureScope:"party",partySize:2,rosterConfirmed:true,groupCoverage:true};
const autoB={...visitB,visitId:autoA.visitId,npc:8,captureScope:"party",partySize:2,rosterConfirmed:true,groupCoverage:true};
const otherVisit={...autoB,id:"new-visit",visitId:"1700000000001-321-2"};
const autoGroup=m.automaticVisit([autoB,otherVisit,autoA],autoA);
assert.equal(autoGroup.records.length,2);
assert.equal(autoGroup.included.length,2);
assert.equal(autoGroup.clears,1);
assert.equal(autoGroup.wipes,1);
assert.equal(autoGroup.dps,200);
assert.equal(m.suggestedVisit([autoA,autoB],autoA),null);
assert.equal(m.automaticVisit([autoA,autoB],autoA,autoA.id),null);
assert.equal(m.automaticVisit([autoA,autoB],autoA,autoB.id).records.length,1);
for(const mismatch of [{serverId:3},{ownName:"Other"},{ownClass:"other"},{importOrigin:"external"},{runLabel:"manual"},{autoRunExcluded:true},{mapId:600003},{visitId:undefined},{visitId:"bad"}]){
 assert.equal(m.automaticVisit([autoA,{...autoB,...mismatch}],autoA).records.length,1);
}
for(const incomplete of [{groupCoverage:false},{groupCoverage:undefined},{initialHpPercent:20},{outcome:undefined},{unresolvedActors:1}]){
 const g=m.automaticVisit([autoA,{...autoB,...incomplete}],autoA);
 assert.equal(g.records.length,2);
 assert.equal(g.included.length,1);
}
assert.equal(m.automaticVisit([autoA],{...autoA,autoRunExcluded:true}),null);
assert.equal(m.suggestedVisit([visitA,{...visitB,visitId:autoA.visitId}],visitA),null);
console.log("PASS automatic dungeon groups: observed visit boundaries, overrides, source and identity isolation, incomplete capture exclusion");
assert.equal(m.predictionReady(pace),true);
for(const change of [{hpAgeMs:null},{hpAgeMs:-1},{hpAgeMs:5001},{initialHpPercent:null},{captureIncomplete:true},{rosterConfirmed:false},{captureScope:"nearby"}])assert.equal(m.predictionReady({...pace,...change}),false);
assert.equal(m.coverage({...clear,captureIncomplete:true}),"Partial");
const effective=m.averages(m.sample(null,{...fight,sampleAt:100,pveAccuracyStat:2500,effectiveCriticalStat:2100}));
assert.equal(effective.pveAccuracyStat,2500);assert.equal(effective.effectiveCriticalStat,2100);
assert.equal(m.rotationComparable(fight,{...fight}),true);
console.log("PASS strict prediction evidence, persistent capture gaps, effective combat ratings and identity matching");

assert.equal(m.rates({hits:3,crits:4,misses:0,resists:0}).crit,null);
assert.equal(m.rates({hits:3,crits:1,misses:-1,resists:0}).hit,null);
