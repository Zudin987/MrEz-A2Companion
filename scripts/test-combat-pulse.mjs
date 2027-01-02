import assert from "node:assert/strict";import {createRequire} from "node:module";const require=createRequire(import.meta.url);const P=require("../assistants/combat-pulse/pulse.js");assert.equal(Object.keys(P.presets).length,15);assert.equal(P.motions.length,6);assert.deepEqual(P.effects,["Clean","Divine","Fire","Water","Crystal","Lightning","Wing"]);assert.equal(P.layouts.length,6);const prefs=P.normalize({scale:1000,normalColor:"url(evil)",motion:"invalid",adaptive:false,group:"Combined"});assert.equal(prefs.scale,200);assert.equal(prefs.motion,"Rise");assert.equal(prefs.normalColor,P.base.normalColor);const I=new P.Impact();assert.equal(I.classify(4000,prefs),0);assert.equal(I.classify(186000,prefs),4);assert.equal(P.amountText(186420,{...prefs,format:"Compact"}),"186.4K");let b=new P.HitBuffer();const hit={amount:100,skill:1,target:2,at:1,crit:false};assert.deepEqual(b.push(hit,prefs,1000),[]);b.push({...hit,amount:200},prefs,1050);b.push({...hit,target:3},prefs,1051);let hits=b.flush(prefs,1200);assert.equal(hits.length,2);assert.equal(hits[0].amount,300);assert.equal(hits[0].count,2);assert.equal(hits[1].amount,100);for(let i=0;i<1000;i++)b.push({...hit,target:i},prefs,1300);assert.ok(b.pending.size<=64);assert.equal(P.accepted({...hit,amount:-1},prefs),false);const a=new P.HitBuffer(),ap={...prefs,group:"Accumulating"};let first=a.push(hit,ap,1000)[0],next=a.push({...hit,amount:200},ap,1050)[0];assert.equal(first.amount,100);assert.equal(next.amount,300);assert.equal(first.accKey,next.accKey);assert.deepEqual(a.flush(ap,1300),[]);for(const fadeIn of [0,12,30])for(const fadeOut of [10,30,70])for(const hold of [0,35,60]){const t=P.timing({...prefs,fadeIn,fadeOut,hold});assert.ok(t.enter>0&&t.enter<t.hold&&t.hold<t.exit&&t.exit<1);}assert.ok(P.timing({...prefs,fadeOut:70}).exit<P.timing({...prefs,fadeOut:10}).exit);assert.deepEqual(P.normalize({thresholds:[5,5,5,5]}).thresholds,[5,6,7,8]);console.log("Combat Pulse model tests passed");
// Whole-lifetime collision safety, including stationary fallback and pressure.
const request={w:520,h:270,width:145,height:36,x:260,y:178,motion:"Drift",dir:1,travel:72,distance:100,peak:1.08,gap:5,reduced:false};const occupied=[];for(let i=0;i<36;i++){const place=P.choosePlacement({...request,motion:P.motions[i%P.motions.length],dir:i%5-2},occupied);if(!place)continue;assert.ok(place.rect.left>=4.99&&place.rect.right<=515.01&&place.rect.top>=4.99&&place.rect.bottom<=265.01);assert.ok(occupied.every(other=>!P.overlaps(place.rect,other,request.gap)));occupied.push(place.rect);}assert.ok(occupied.length>=3);assert.equal(Object.keys(P.effectAssets).length,6);console.log("Combat Pulse swept-placement tests passed");

import fs from "node:fs";
assert.equal(P.effectUrl("Clean"),null);assert.equal(P.effectUrl("constructor"),null);
for(const name of P.effects.slice(1)){const file=P.effectAssets[name];assert.match(file,/^[a-z]+\.webp$/);const bytes=fs.readFileSync(new URL("../assistants/combat-pulse/assets/impact/"+file,import.meta.url));assert.equal(bytes.toString("ascii",0,4),"RIFF");assert.equal(bytes.toString("ascii",8,12),"WEBP");assert.equal(bytes.toString("ascii",12,16),"VP8X");assert.ok(bytes[20]&0x10,"Missing alpha flag: "+name);assert.equal(bytes.readUIntLE(24,3)+1,768);assert.equal(bytes.readUIntLE(27,3)+1,256);}
for(const [old,current] of Object.entries({"Brush Stroke":"Divine","Holy Light":"Divine","Shadow":"Lightning","Shockwave":"Lightning","Wind":"Wing"})){const migrated=P.normalize({effect:old,scale:123,group:"Individual",effectIntensity:47});assert.equal(migrated.effect,current);assert.equal(migrated.scale,123);assert.equal(migrated.group,"Individual");assert.equal(migrated.effectIntensity,47);}
for(const name of Object.keys(P.presets))assert.ok(P.effects.includes(P.preset(name).effect));assert.equal(P.normalize({preset:"Inkblade"}).preset,"Seraph");for(const tier of [3,4]){const g=P.effectGeometry(180,40,tier,500,250);assert.equal(g.width/g.height,3);assert.ok(g.width>=180&&g.width<=500);}
console.log("Combat Pulse WebP asset and migration tests passed");

assert.equal(P.normalize({motion:"Wave",heavyMotion:"Sticky",layout:"Arc Halo"}).motion,"Arc");assert.equal(P.normalize({motion:"Wave",heavyMotion:"Sticky",layout:"Arc Halo"}).heavyMotion,"Still");assert.equal(P.normalize({layout:"Arc Halo"}).layout,"Central");assert.equal(P.fixed(P.normalize({displayMode:"Fixed — Replace"})),true);assert.deepEqual(P.fixedAnchor(P.normalize({anchorX:30,anchorY:70}),500,300),{x:150,y:210});assert.equal(P.groupMode(P.normalize({displayMode:"Fixed — Accumulate",group:"Individual"})),"Accumulating");assert.equal(P.cleanCustom([{name:"a",prefs:{scale:120}},{name:"a",prefs:{scale:80}}]).length,1);assert.deepEqual(P.trajectory("Still",2,90,100),[[0,0],[0,0],[0,0]]);console.log("Fixed display, migration and saved look tests passed");

assert.equal(P.accepted({...hit,abyss:true},P.normalize()),false);assert.equal(P.accepted({...hit,pvp:true},P.normalize()),false);assert.equal(P.accepted({...hit,pvp:true,abyss:true},P.normalize({abyss:true,pvp:true})),true);const largest=new P.HitBuffer(),lp=P.normalize({group:"Largest hit"});largest.push({...hit,crit:true,amount:100},lp,1000);largest.push({...hit,crit:false,amount:300},lp,1040);const peakHit=largest.flush(lp,1200)[0];assert.equal(peakHit.amount,300);assert.equal(peakHit.crit,false);assert.equal(peakHit.count,2);

const matched=P.normalize({scale:100,iconScale:100,criticalScale:125});assert.equal(matched.iconMode,P.iconModes[0]);assert.equal(P.iconSize(matched,3,true),24*matched.tierScale[3]/100*1.25);assert.ok(P.iconSize(matched,4)>P.iconSize(matched,1));const fixedIcon=P.normalize({...matched,iconMode:P.iconModes[1]});assert.equal(P.iconSize(fixedIcon,4,true),P.iconSize(fixedIcon,0,false));const independent=P.normalize({...matched,iconMode:P.iconModes[2]});assert.equal(P.iconSize(independent,4,true),24*independent.tierIcon[4]/100);const simplified=P.normalize({format:"Precise",precision:3,spacing:4,iconGap:20,iconOpacity:20,iconBorder:false,separator:false});assert.equal(simplified.format,"Compact");assert.equal(simplified.precision,1);assert.equal(simplified.spacing,0);assert.equal(simplified.iconGap,20);assert.equal(simplified.iconOpacity,20);assert.equal(simplified.iconBorder,false);assert.equal(simplified.separator,true);console.log("Simplified controls and icon scaling tests passed");

const simple=P.normalize();assert.deepEqual(simple.tierScale,[78,100,118,138,158]);assert.deepEqual(P.normalize({emphasis:0}).tierScale,[100,100,100,100,100]);assert.ok(P.normalize({emphasis:100}).tierScale[4]>simple.tierScale[4]);assert.ok(P.normalize({duration:"Short"}).tierLife[3]<simple.tierLife[3]);assert.ok(P.normalize({duration:"Long"}).tierLife[3]>simple.tierLife[3]);assert.ok(P.normalize({duration:"2× longer"}).tierLife[3]>P.normalize({duration:"Long"}).tierLife[3]);assert.ok(P.normalize({duration:"3× longer"}).tierLife[3]>P.normalize({duration:"2× longer"}).tierLife[3]);assert.deepEqual(P.normalize({effectTier:"All hits"}).tierEffect,[true,true,true,true,true]);assert.deepEqual(P.normalize({effectTier:"Exceptional only"}).tierEffect,[false,false,false,false,true]);assert.equal(P.normalize({tierScale:[100,100,100,100,100]}).emphasis,0);assert.equal(P.normalize({tierEffect:[false,false,false,false,false]}).effect,"Clean");const g1=P.glowGeometry(18,18,0,60),g2=P.glowGeometry(42,42,4,60);assert.ok(g2.text>g1.text&&g2.icon>g1.icon);assert.deepEqual(P.glowGeometry(100,100,4,0),{text:0,icon:0,alpha:0});assert.ok(P.glowGeometry(10000,10000,4,100).text<=16);console.log("Simplified impact controls and bounded glow tests passed");

assert.equal(P.normalize().overlapMode,P.overlapModes[0]);const aRect={left:0,right:100,top:0,bottom:50},bRect={left:90,right:190,top:0,bottom:50};assert.equal(P.collision(aRect,bRect,0,P.overlapModes[0]),true);assert.equal(P.collision(aRect,bRect,0,P.overlapModes[1]),false);assert.equal(P.collision(aRect,aRect,0,P.overlapModes[1]),true);assert.equal(P.collision(aRect,aRect,0,P.overlapModes[2]),false);const dense={w:520,h:270,width:215,height:84,x:260,y:190,motion:"Arc",dir:1,travel:72,distance:100,peak:1.08,gap:5,reduced:false};const firstDense=P.choosePlacement(dense,[]);assert(firstDense);const secondDense=P.choosePlacement(dense,[firstDense.rect]);assert(secondDense);assert(!P.overlaps(firstDense.rect,secondDense.rect,dense.gap));assert(firstDense.rect.bottom-firstDense.rect.top<=dense.h*.5,"Large hits should reserve less travel when needed");assert(P.choosePlacement({...dense,overlapMode:P.overlapModes[2]},[firstDense.rect]));console.log("Overlap policies and dense placement tests passed");

const impossible=P.choosePlacement({...dense,w:260,h:110,motion:"Still"},[]);assert(impossible);assert.equal(P.choosePlacement({...dense,w:260,h:110,motion:"Still"},[impossible.rect]),null,"Do not invent space when a label physically cannot fit");

// Continuous delivery: first hit immediate, short original gaps retained, same-time
// hits staggered, no prolonged replay or unbounded frame/queue work.
assert.equal(P.normalize().group,"Individual");
assert.equal(P.normalize({group:"Combined"}).group,"Combined");
assert.equal(new P.HitBuffer().push(hit,P.normalize(),1000)[0].amount,100);
const stream=new P.StreamQueue();
const event=(at,amount=100)=>({...hit,at,amount,received:1000,capturedAt:1000});
stream.push(event(1000),0);stream.push(event(1020),0);stream.push(event(1020),0);
assert.deepEqual(stream.take(0,1000).hits.map(h=>h.at),[1000]);
assert.equal(stream.take(16,1000).hits.length,0);
assert.deepEqual(stream.take(20,1000).hits.map(h=>h.at),[1020]);
assert.deepEqual(stream.take(32,1000).hits.map(h=>h.at),[1020]);
stream.clear();for(let i=0;i<1000;i++)stream.push(event(i,100+i),0);
assert.ok(stream.length<=128);
assert.ok(stream.items.every(item=>item.due<=P.STREAM_MAX_DELAY));
assert.ok(stream.take(48,1000).hits.length<=6);
assert.equal(stream.take(100,2000).hits.length,0);
assert.equal(stream.length,0);
stream.push({...event(1000),accKey:"same"},100,true);
stream.push({...event(1001,500),accKey:"same"},101,true);
assert.equal(stream.length,1);assert.equal(stream.take(101,1000).hits[0].amount,500);
assert.equal(P.freshHit({capturedAt:1000,received:1800},1800),false);
assert.equal(P.freshHit({received:1000},1001),true);
stream.clear();assert.equal(stream.length,0);assert.equal(stream.take(100,1000).hits.length,0);
console.log("Continuous floater delivery and bounded pacing tests passed");

// A low-pressure burst must not show two new hits in one display frame,
// even if both are already due (e.g. first callback at 60 Hz).
const framePacing=new P.StreamQueue();framePacing.push(event(1000),0);framePacing.push(event(1000),0);
assert.equal(framePacing.take(16,1000).hits.length,1);
assert.equal(framePacing.take(32,1000).hits.length,1);

// Simplified settings migrate without losing grouping, placement or colors.
const clean=P.simplifyLook(P.preset("Precision"));assert.equal(clean.preset,"Precision");assert.equal(clean.displayMode,"Fixed — Replace");assert.equal(clean.motion,"Still");assert.equal(clean.effect,"Clean");assert.equal(clean.impactShake,"Adaptive");assert.equal(clean.shakeStrength,20);assert.equal(clean.iconMode,P.iconModes[0]);assert.deepEqual(P.normalize(clean).tierLife,clean.tierLife);
const oldLook=P.simplifyLook({preset:"Phantom",group:"Combined",groupMs:300,iconMode:"Independent scaling",fadeIn:30,normalColor:"#123456",anchorX:20,adaptive:false});
assert.deepEqual(P.featuredPresets,["Precision","Impact","Ascendant"]);assert.equal(oldLook.preset,"Custom");assert.equal(oldLook.group,"Combined");assert.equal(oldLook.groupMs,300);assert.equal(oldLook.normalColor,"#123456");assert.equal(oldLook.anchorX,20);assert.equal(oldLook.iconMode,P.iconModes[2]);assert.equal(oldLook.adaptive,false);
const look=P.simplifyLook();const idle=P.animationProfile(look,1,false,0,0),busy=P.animationProfile(look,1,false,25,8);assert.ok(busy.life<idle.life);assert.ok(idle.enter*idle.life<=35.001);assert.ok(idle.opacityStart>=.7);assert.equal(P.animationProfile(look,4,true,50,10).life,P.animationProfile(look,4,true,0,0).life);
// A low hit must not evict a stronger hit just because it arrived earlier.
const priorityStream=new P.StreamQueue();priorityStream.push(event(1000,100000),0);priorityStream.push(event(1001,500),0);for(let i=2;i<128;i++)priorityStream.push(event(1000+i,1000),0);
assert.equal(priorityStream.push(event(1200,400),0),false);
assert.equal(priorityStream.push(event(1201,2000),0),true);assert.equal(priorityStream.length,128);
assert.equal(priorityStream.items[0].hit.amount,100000);assert.equal(priorityStream.items.some(x=>x.hit.amount===500),false);assert.equal(priorityStream.items.at(-1).hit.amount,2000);
const delayed=new P.StreamQueue();for(let i=0;i<5;i++)delayed.push(event(1000),0);assert.ok(delayed.take(100,1000).hits.length>1);assert.equal(delayed.peak,5);delayed.take(1000,2000);assert.ok(delayed.dropped>0);
console.log("Simplified appearance, adaptive animation and latency pressure passed");

// Fast checks must parse the real live plugin and widget scripts as well as the model.
import {Script} from "node:vm";
for(const file of ["plugin.js","render-widget.js","pulse.js"]){new Script(fs.readFileSync(new URL("../assistants/combat-pulse/"+file,import.meta.url),"utf8"),{filename:file});}
console.log("Combat Pulse live scripts parse successfully");

// Impact shake: defaults, suppression, adaptive damping and swept bounds.
const shakePrefs=P.normalize();const crit={kind:"damage",crit:true};const normal={kind:"damage",crit:false};
assert.equal(shakePrefs.impactShake,"Adaptive");assert.equal(P.normalize({impactShake:"bad"}).impactShake,"Adaptive");assert.equal(P.shakeProfile(shakePrefs,1,normal).amplitude,0);assert.equal(P.shakeProfile(shakePrefs,1,crit).duration,104);assert.equal(P.shakeProfile(shakePrefs,3,normal).duration,158);assert.equal(P.shakeProfile(shakePrefs,4,normal).duration,192);assert.ok(P.shakeProfile(shakePrefs,4,normal).amplitude>P.shakeProfile(shakePrefs,3,normal).amplitude);assert.ok(P.shakeProfile(shakePrefs,4,normal,12,0).amplitude<P.shakeProfile(shakePrefs,4,normal).amplitude);assert.equal(P.shakeProfile(shakePrefs,3,normal,24,0).amplitude,0);for(const h of [{...crit,dot:true},{...crit,kind:"heal"},{...crit,kind:"incoming"},{...crit,count:2},{...crit,multi:1}])assert.equal(P.shakeProfile(shakePrefs,4,h).amplitude,0);assert.equal(P.shakeProfile({...shakePrefs,reducedMotion:true},4,crit).amplitude,0);assert.equal(P.shakeProfile(shakePrefs,4,crit,0,0,true).amplitude,0);assert.equal(P.shakeProfile({...shakePrefs,impactShake:"Off"},4,crit).amplitude,0);assert.ok(P.shakeProfile({...shakePrefs,impactShake:"Cinematic"},4,crit).amplitude<=16);assert.ok(P.shakeProfile({...shakePrefs,impactShake:"Subtle"},4,crit).amplitude<P.shakeProfile(shakePrefs,4,crit).amplitude);
const shakeRect={left:10,right:90,top:10,bottom:30};assert.equal(P.shakeRoom(shakeRect,[],100,5,P.overlapModes[0],6).amplitude,5);assert.equal(P.shakeRoom(shakeRect,[{left:95,right:110,top:10,bottom:30}],120,5,P.overlapModes[0],6).amplitude,0);console.log("Adaptive shake and safe footprint tests passed");

// Priority is visual only. Protect large hits against lower tiers and weaker
// same-tier hits, preserve the duration setting and bound the maximum hold.
const priority=P.normalize({adaptive:false});
const life=t=>P.animationProfile(priority,t,false,0,0).life;
assert.deepEqual([0,1,2,3,4].map(life),[228,333,473,770,1050]);
assert(P.animationProfile(P.normalize({duration:"Long"}),4,false,0,0).life>life(4));assert(P.animationProfile(P.normalize({duration:"2× longer"}),4,false,0,0).life>P.animationProfile(P.normalize({duration:"Long"}),4,false,0,0).life);assert(P.animationProfile(P.normalize({duration:"3× longer"}),4,false,0,0).life>P.animationProfile(P.normalize({duration:"2× longer"}),4,false,0,0).life);
assert(P.animationProfile(P.normalize({duration:"Long",speed:50,criticalLife:160}),4,true,0,0).life<=4500);
const oldMajor={tier:3,amount:100000,born:1000};
assert(!P.canDisplace(2,90000,oldMajor,2000));assert(!P.canDisplace(3,95000,oldMajor,2000));assert(P.canDisplace(3,110000,oldMajor,1001));assert(P.canDisplace(4,200000,oldMajor,1001));
assert(!P.canDisplace(3,100000,oldMajor,1100));assert(P.canDisplace(3,100000,oldMajor,1250));
assert(!P.skipMinor(0,0,0,10,1));assert(P.skipMinor(0,24,6,10,1));assert(!P.skipMinor(0,24,6,10,3));assert(!P.skipMinor(4,128,24,24,1));
console.log("PASS major hit retention, bounded priority replacement and adaptive minor suppression");

// Differential regression: preserve the original geometry and priority order in dense scenes.
{
 const {trajectory,sweptRect,collision,overlapModes}=P,clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
 function referencePlacement({w,h,width,height,x,y,motion,dir,travel,distance,peak,gap,reduced,overlapMode},occupied){
 const margin=5,stepX=Math.max(20,width*.55+gap),stepY=Math.max(16,height*.65+gap);
 // Large labels should leave a viable second lane rather than consume the full stage with decorative travel.
 const full=sweptRect(0,0,width,height,trajectory(motion,dir,travel,distance,reduced),peak);
 const crowdedEnvelope=(full.right-full.left)>w*.40&&(full.bottom-full.top)>h*.50;
 const factors=crowdedEnvelope&&overlapMode!==overlapModes[2]?[.5,0,1]:[1,.5,0];
 for(const factor of factors){
  const points=trajectory(motion,dir,travel*factor,distance*factor,reduced||factor===0);
  const rel=sweptRect(0,0,width,height,points,peak),minX=margin-rel.left,maxX=w-margin-rel.right,minY=margin-rel.top,maxY=h-margin-rel.bottom;
  if(minX>maxX||minY>maxY)continue;
  for(const [ox,oy] of [[0,0],[0,-1],[0,1],[-1,0],[1,0],[-1,-1],[1,-1],[-1,1],[1,1],[0,-2],[0,2],[-2,0],[2,0],[-2,-1],[2,-1],[-2,1],[2,1],[0,-3],[0,3]]){
   const cx=clamp(x+ox*stepX,minX,maxX),cy=clamp(y+oy*stepY,minY,maxY),rect=sweptRect(cx,cy,width,height,points,peak);
   if(!occupied.some(other=>collision(rect,other,gap,overlapMode)))return {x:cx,y:cy,rect,points};
  }
  // Search the free edges of existing envelopes, rather than only a coarse lattice.
  const xs=[minX,maxX,clamp(x,minX,maxX)],ys=[minY,maxY,clamp(y,minY,maxY)];
  for(const r of occupied){xs.push(r.left-gap-rel.right-.01,r.right+gap-rel.left+.01);ys.push(r.top-gap-rel.bottom-.01,r.bottom+gap-rel.top+.01);}
  const candidates=[];for(const cx of new Set(xs))for(const cy of new Set(ys)){if(cx>=minX&&cx<=maxX&&cy>=minY&&cy<=maxY)candidates.push([cx,cy]);}
  candidates.sort((a,b)=>(a[0]-x)**2+(a[1]-y)**2-((b[0]-x)**2+(b[1]-y)**2));
  for(const [cx,cy] of candidates){const rect=sweptRect(cx,cy,width,height,points,peak);if(!occupied.some(r=>collision(rect,r,gap,overlapMode)))return {x:cx,y:cy,rect,points};}
 }
 return null;
}

 let seed=987654321;const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 for(let i=0;i<100;i++){
  const req={w:300+rand()*500,h:170+rand()*350,width:30+rand()*180,height:20+rand()*85,x:rand()*600,y:rand()*360,motion:P.motions[i%P.motions.length],dir:i%5-2,travel:rand()*90,distance:50+rand()*100,peak:1.08,gap:5,reduced:i%7===0,overlapMode:overlapModes[i%3]};
  const occupied=[];for(let j=0;j<i%25;j++){const x=rand()*req.w,y=rand()*req.h;occupied.push({left:x,right:x+20+rand()*120,top:y,bottom:y+20+rand()*70});}
  const actual=P.choosePlacement(req,occupied),expected=referencePlacement(req,occupied);assert.deepEqual(actual,expected,'placement equivalence '+i);
 }
}
const exclusion=P.normalize({exclude:"1, 12"});assert.equal(P.accepted(hit,exclusion),false);assert.equal(P.accepted({...hit,skill:2},exclusion),true);exclusion.exclude="2";assert.equal(P.accepted(hit,exclusion),true);assert.equal(P.accepted({...hit,skill:2},exclusion),false);
console.log("PASS dense placement equivalence and changing exclusion preferences");

// Preview timing is independent of capture; idle individual mode has only one wake per sample.
const previewBuffer=new P.HitBuffer();
assert.equal(P.previewWakeDelay(1420,previewBuffer,{groupMs:100},1000),420);
previewBuffer.push({...hit,at:1000},{...prefs,group:"Combined",groupMs:100},1000);
assert.equal(P.previewWakeDelay(1420,previewBuffer,{groupMs:100},1000),100);
assert.equal(P.previewWakeDelay(1420,previewBuffer,{groupMs:100},1100),1);
previewBuffer.flush({...prefs,groupMs:100},1100);
assert.equal(P.previewWakeDelay(1420,previewBuffer,{groupMs:100},1100),320);
console.log("PASS preview wake scheduling without idle polling");

assert.deepEqual(P.visualCacheLimits(false),{images:96,measurements:512,pool:24});
assert.deepEqual(P.visualCacheLimits(true),{images:24,measurements:128,pool:6});
console.log("PASS bounded cosmetic cache pressure policy");


// Party Pulse uses real damage highlights rather than encounter records.
const pp=P.normalize({partyMode:"Balanced"});
assert.equal(P.normalize().partyMode,"Off");
assert.equal(P.normalize({partyMode:"Encounter records"}).partyMode,"Rare");
assert.equal(P.normalize({partyMode:"Smart highlights"}).partyMode,"Balanced");
assert.equal(P.normalize({partyMode:"Detailed"}).partyMode,"Frequent");
assert.equal(P.normalize({partyScale:500,partyShake:999}).partyScale,200);
assert.equal(P.normalize({partyShake:999}).partyShake,200);
assert.equal(P.normalize({shakeStrength:999}).shakeStrength,200);
assert.equal(P.normalize({impactShake:"Off"}).shakeStrength,0);
assert.equal(P.shakeProfile({...P.normalize(),shakeStrength:200},4,{kind:"damage",crit:true}).amplitude,16);
assert.equal(P.shakeProfile({...P.normalize(),shakeStrength:0},4,{kind:"damage",crit:true}).amplitude,0);
const ph=(actor,amount,at=1000,extra={})=>({party:true,actor,actorName:"Player"+actor,job:"Cleric",amount,at,skill:1,target:2,kind:"damage",...extra});
assert.equal(P.accepted(ph(1,100000),P.normalize()),false);
let pm=new P.PartyHighlights();
assert.equal(pm.offer(ph(1,200000),P.normalize(),1000),null);
for(let i=0;i<8;i++)assert.equal(pm.offer(ph(1,3000+i*1000,1000+i*100,{target:10+i}),pp,1000+i*100),null);
assert.equal(pm.offer(ph(1,1000),pp,1900),null);
assert(pm.offer(ph(1,50000),pp,2000));
assert.equal(pm.offer(ph(1,20000),pp,2100),null);
assert(pm.offer(ph(1,90000),pp,2200));
assert.equal(pm.active.length,1);
for(let i=0;i<8;i++)pm.offer(ph(2,1000+i*100),pp,2300+i*100);
assert(pm.offer(ph(2,38000),pp,3100),"Independent player thresholds with an absolute floor");
assert(pm.active.length<=2);
assert.equal(pm.offer(ph(3,999999,3200,{abyss:true}),pp,3200),null);
assert.equal(pm.offer(ph(3,15000,3200,{dot:true}),pp,3200),null);
assert.equal(pm.offer(ph(3,999999,3200,{capturedAt:1000}),pp,3200),null);
assert(pm.offer(ph(2,999999),{...pp,partySource:"Selected teammate",partyName:"Player1"},3200),"Legacy selected player must not suppress other teammates");
pm.clear();
for(let actor=0;actor<100;actor++)for(let i=0;i<60;i++)pm.offer(ph(actor,1000+i*500),pp,4000+actor*100+i,true);
assert(pm.players.size<=12);assert([...pm.players.values()].every(v=>v.samples.length<=48));assert(pm.recent.length<=64);assert(pm.active.length<=1);
pm.clear();
const rare=P.normalize({partyMode:"Rare"});
const massive=pm.offer(ph(1,1200000),rare,1000);
assert.equal(massive.tier,4);assert.equal(massive.until,3800);assert.equal(massive.record,undefined);
assert.equal(pm.offer(ph(2,550000),rare,1200),null,"A smaller hit cannot replace a million hit");
assert(pm.offer(ph(2,1500000),rare,1300));assert.equal(pm.active.length,1);
pm.clear();assert.equal(pm.players.size,0);assert.equal(pm.active.length,0);
console.log("PASS spotlight tiers, migrated modes, independent shake, absolute damage floor and bounded pressure");

// Balanced and Frequent keep Tier 2 available even with an active party.
{
 const live=new P.PartyHighlights();let now=10000;
 for(let i=0;i<20;i++){now+=20;live.offer(ph(1,8000,now,{target:10+i}),pp,now);}
 const learned=live.offer(ph(1,45000,now+20),pp,now+20);assert.equal(learned.tier,4,"A personal outlier no longer requires an absolute million damage");
 live.clear();const tier2=live.offer(ph(1,45000,now+20),pp,now+20);assert.equal(tier2.tier,2);
 const big=live.offer(ph(2,1200000,now+40),pp,now+40);assert.equal(big.tier,4);
 assert.equal(live.offer(ph(3,60000,now+60),pp,now+60),null,"Protect minimum reading time");assert.equal(live.offer(ph(3,60000,now+660),pp,now+660)?.tier,2);assert(live.active.some(x=>x.tier===4));assert(live.active.length<=2);
 assert.equal(live.offer(ph(4,90000,now+680),pp,now+680,true),null);
 const frequent=P.normalize({partyMode:"Frequent"}),cold=new P.PartyHighlights();assert.equal(cold.offer(ph(5,35000,now),frequent,now)?.tier,2);
 const fs=await import("node:fs"),vm=await import("node:vm");const resolver=fs.readFileSync(new URL("../assistants/shared/combat-icons.js",import.meta.url),"utf8");
 const icons=vm.runInNewContext(resolver+"\nCombatIcons",{CompanionSkillIndex:{byId:{"17010000":"bolt.webp"},byName:{},byClassName:{cleric:{"shared skill":"cleric.webp"},ranger:{"shared skill":"ranger.webp"}},ambiguousNames:["shared skill"]}});
 assert.equal(icons.resolve(17010000,"skill","Bolt","Cleric"),"assets/skills/bolt.webp");assert.equal(icons.resolve(999,"skill","Shared skill","Ranger"),"assets/skills/ranger.webp");assert.equal(icons.resolve(17020000,"skill","Shared skill",""),"assets/skills/cleric.webp");assert.equal(icons.resolve(999,"skill","Shared skill",""),null);
 console.log("PASS party Tier 2 busy combat, big-hit protection, and class-aware skill icons");
}

// The catalogue uses hyphenated ranks, abbreviated Lv. labels, and stance
// variants. Exact IDs, authored family mappings and safe class fallback are
// tested independently of the native Windows capture.
{
 const {mergeSkillIcons}=await import("./skill-icon-index.mjs");
 const fs=await import("node:fs"),vm=await import("node:vm");
 const catalog={"3000017":"Theostone: Zikel's Vestige","3001007":"Theostone: Kaisinel's Vestige","15060000":"Hellfire","15060001":"Hellfire - Level 1","15060002":"Hellfire - Lv. 2","15060003":"Hellfire - Max","15060026":"Flame Zone","14010000":"Deadshot","14010001":"Deadshot - Lv.1","19150000":"Ascending Blow [Rampage]","19150001":"Ascending Blow Level 1","16001101":"Fire Spirit: Flame Explosion"};
 const legacy={schemaVersion:1,byId:{"15060000":"hellfire.webp","14010000":"deadshot.webp"},byName:{}};
 const screenshots={schemaVersion:1,byClassName:{brawler:{"ascending blow":"brawler_ascending_blow.webp"}}};
 const index=mergeSkillIcons(legacy,screenshots,catalog,{"1506":"HELLFIRE","1600":"WRONG"},["hellfire.webp","wrong.webp","theostone.webp"]);
 for(const id of ["15060001","15060002","15060003","15060026"])assert.equal(index.byId[id],"hellfire.webp");
 assert.equal(index.byId["14010001"],"deadshot.webp");
 assert.equal(index.byId["19150000"],"brawler_ascending_blow.webp");
 assert.equal(index.byId["16001101"],undefined,"Mixed equipment/summon family must not use unrelated artwork");
 const source=fs.readFileSync(new URL("../assistants/shared/combat-icons.js",import.meta.url),"utf8");
 const icons=vm.runInNewContext(source+"\nCombatIcons",{CompanionSkillIndex:index});
 assert.equal(icons.resolve(3000017,"skill","","Cleric"),"assets/skills/theostone.webp");
 assert.equal(icons.resolvePulse(3001007,"","Ranger"),"assets/skills/theostone.webp");
 assert.equal(icons.resolvePulse(9999999,"Theostone: New effect","Cleric"),"assets/skills/theostone.webp");
 assert.equal(icons.resolvePulse(15060003,"Hellfire - Max","Sorcerer"),"assets/skills/hellfire.webp");
 assert.equal(icons.resolve(15069999),null,"Unlisted ID must not inherit family art");
 assert.equal(icons.resolvePulse(15069999,"Unknown skill"),"assets/classes/sorcerer.png");
 assert.equal(icons.resolvePulse(99999999,"Unknown skill","Fighter"),"assets/classes/brawler.png");
 assert.equal(icons.resolvePulse(99999999,"Unknown skill"),null,"Unknown class uses generic visual fallback");
 for(const [raw,official] of [["Guardian","Templar"],["Elementalist","Spiritmaster"],["Fighter","Brawler"],["Gladiator","Gladiator"],["Assassin","Assassin"],["Ranger","Ranger"],["Sorcerer","Sorcerer"],["Cleric","Cleric"],["Chanter","Chanter"]]){
  assert.equal(icons.displayClass(raw),official);assert.equal(icons.displayClass(official),official);
 }
 assert.equal(icons.displayClass("unknown"),"");
 const pulseSource=fs.readFileSync(new URL("../assistants/combat-pulse/pulse.js",import.meta.url),"utf8");
 assert(pulseSource.includes("CombatIcons.displayClass(row.job)"));
 assert(pulseSource.includes("partyColors[className]"));
 assert(pulseSource.includes('label.title=row.actorName+(className?" · "+className:"")'));

}
console.log("PASS skill icon ranks, procs, stance variants, exact IDs and class fallbacks");

// A three-look gallery only; legacy saved appearances are not rewritten.
{
 const previous=P.simplifyLook({...P.preset("Seraph"),partyMode:"Balanced",partyMotion:"Rise",partyScale:130,partyShake:160,partyWidth:410,partyHeight:260,anchorX:27,anchorY:68,personalWidth:610,group:"Combined",minDamage:1000,critOnly:true,healing:true,reducedMotion:true,lock:false});
 assert.equal(previous.preset,"Custom");assert.equal(previous.effect,"Wing");assert.equal(previous.font,"Rationale");
 const focus=P.selectLook(previous,"Precision"),flow=P.selectLook(previous,"Impact"),impact=P.selectLook(previous,"Ascendant");
 for(const look of [focus,flow,impact])for(const key of ["partyMode","partyMotion","partyScale","partyShake","partyWidth","partyHeight","anchorX","anchorY","personalWidth","group","minDamage","critOnly","healing","reducedMotion","lock"])assert.deepEqual(look[key],previous[key],key);
 assert.equal(focus.displayMode,"Fixed — Replace");assert.equal(focus.effect,"Clean");assert.equal(focus.shakeStrength,20);
 assert.equal(flow.displayMode,"Dynamic");assert.equal(flow.layout,"Central");assert.equal(flow.format,"Compact");assert.equal(flow.motion,"Rise");assert.equal(flow.heavyMotion,"Impact");assert.equal(flow.effect,"Lightning");
 assert.equal(impact.heavyMotion,"Impact");assert.equal(impact.effect,"Divine");assert.deepEqual(impact.tierEffect,[false,false,false,true,true]);assert(impact.tierScale[4]>flow.tierScale[4]);assert(impact.tierLife[4]>flow.tierLife[4]);assert.equal(impact.shakeStrength,125);assert.equal(P.shakeProfile(impact,4,{kind:"damage",crit:true}).amplitude,0,"Respect reduced motion");
 assert.equal(P.selectLook(previous,"Custom",previous).effect,"Wing");assert.equal(P.selectLook(previous,"Custom",previous).font,"Rationale");assert.equal(P.selectLook(previous,"Custom",previous).preset,"Custom");
 assert.equal(P.selectLook(previous,"invalid").effect,"Wing");assert.equal(P.cleanCustom([{name:"Old Seraph",prefs:previous}])[0].prefs.effect,"Wing");
 console.log("PASS three distinct looks, existing custom preservation, independent party settings and safety");
}

// Streamlined settings: mode compatibility, independent resets, palette and safe auto-clutter.
{
 const legacy=P.simplifyLook({partySide:"Left",partyY:80,impactShake:"Cinematic",overlapMode:"Allow full overlap",effectTier:"All hits",critOnly:true,heavyOnly:true,iconSide:"Right",hitBreakdown:true});
 assert.equal(legacy.partySide,undefined);assert.equal(legacy.partyY,undefined);assert.equal(legacy.impactShake,"Adaptive");assert.equal(legacy.shakeStrength,130);assert.equal(legacy.overlapMode,"Allow full overlap");assert.equal(legacy.effectTier,"All hits");assert.equal(legacy.iconSide,"Right");assert.equal(legacy.hitBreakdown,true);assert.equal(P.filterMode(legacy),"Critical & heavy");
 for(const mode of P.hitFilters)assert.equal(P.filterMode(P.setFilterMode(legacy,mode)),mode);
 const filter=P.setFilterMode(P.normalize({minDamage:100000,healing:true,incoming:true}),"Critical hits");assert.equal(P.accepted({...hit,amount:100,crit:false},filter),false);assert.equal(P.accepted({...hit,amount:100,crit:false,kind:"heal"},filter),true);assert.equal(P.accepted({...hit,amount:100,crit:false,kind:"incoming"},filter),true);
 const current=P.simplifyLook({...P.preset("Aether Impact"),partyMode:"Frequent",partyShake:170,partySource:"Selected teammate",partyName:"Friend",partyWidth:590,partyLock:false,scale:155,overlay:false,personalWidth:630,lock:false,anchorX:31});
 const self=P.resetChannel(current,"personal");for(const k of Object.keys(current).filter(k=>k.startsWith("party")))assert.deepEqual(self[k],current[k]);assert.equal(self.scale,P.preset("Impact").scale);for(const k of ["overlay","personalWidth","lock","anchorX"])assert.equal(self[k],current[k]);
 const other=P.resetChannel(current,"party");for(const k of Object.keys(current).filter(k=>!k.startsWith("party")))assert.deepEqual(other[k],current[k],k);assert.equal(other.partyShake,P.base.partyShake);assert.equal(other.partySource,"All party");assert.equal(other.partyMode,"Frequent");assert.equal(other.partyWidth,590);assert.equal(other.partyLock,false);
 const palette=P.simplifyLook(P.setColorTheme(current,"High contrast"));assert.equal(palette.normalColor,"#ffffff");assert.equal(palette.colorTheme,"High contrast");assert.equal(P.simplifyLook(P.setColorTheme(palette,"Custom")).colorTheme,"Custom");assert.equal(P.preset("Battle Flow").colorTheme,"Cool cyan");
 const large=P.normalize({maxVisible:24,scale:100});assert(P.visibleCapacity(large,180,90)<P.visibleCapacity(large,800,800));assert(P.visibleCapacity(large,800,800)<=12);assert(P.visibleCapacity({...large,scale:200},520,340)<P.visibleCapacity(large,520,340));assert(P.emphasisCriticalSize(95)>P.emphasisCriticalSize(20));
 console.log("PASS independent channel resets, unified filter, custom colors, migrated preferences and adaptive capacity");
}

{const {buildSettingsIndex}=await import("./ux-settings-index.mjs");const file=await import("node:url");const rows=buildSettingsIndex(file.fileURLToPath(new URL("../assistants",import.meta.url))).filter(r=>r.tab==="pulse");const ids=new Set(rows.map(r=>r.task));for(const key of ["pulse-colorTheme","pulse-partyMode","pulse-shakeStrength","pulse-duration","pulse-partyShake","pulse-effect","pulse-reducedMotion"])assert(ids.has("control-id:"+key),key);for(const key of ["pulse-overlapMode","pulse-iconMode","pulse-groupMs","pulse-criticalScale","pulse-glow","pulse-group","pulse-minDamage","pulse-exclude","pulse-dot","pulse-summon","pulse-healing","pulse-incoming","pulse-pvp","pulse-abyss","pulse-skillName","pulse-criticalMark","pulse-customFontSize","pulse-customIconSize","pulse-effectIntensity","pulse-regionWidth","pulse-regionHeight","pulse-showDouble","pulse-showPerfect","pulse-showFront","pulse-showBack","pulse-showShieldBlock","pulse-showParry","pulse-showPerfectBlock","pulse-include","pulse-exclude"])assert(ids.has("control-id:"+key),key);assert(P.fontWeightFor("Chakra Petch")>P.fontWeightFor("Rationale"));console.log("PASS simplified settings search and font weight automation");}


// Sustained skill totals: exact observations, bounded windows and class fairness.
{
 const b=new P.SkillTotals(),h=ph(1,20000,1000);
 assert.equal(b.observe(h,1000,60000),null);
 assert.equal(b.observe({...h,target:99},1100,60000),null);
 assert.equal(b.observe({...h,actor:3},1100,60000),null);
 assert.equal(b.observe({...h,skill:99},1100,60000),null);
 assert.equal(b.observe({...h,summon:true},1100,60000),null);
 assert.equal(b.observe({...h,dot:true},1100,60000),null);
 assert.equal(b.observe({...h,multi:2},1200,60000),null);
 const sum=b.observe({...h,crit:true},1400,60000);assert.equal(sum.amount,60000);assert.equal(sum.count,5);assert.equal(sum.total,true);assert.equal(sum.totalMs,400);assert.equal(sum.crit,true);
 b.discard(h);assert.equal(b.observe(h,1450,60000),null);
 assert.equal(b.observe(h,3000,60000),null,"Expired observations cannot leak into the next total");
 b.clear();for(let i=0;i<1000;i++)b.observe({...h,skill:i},1000+i,60000);assert(b.buckets.size<=64);
 const dot=new P.SkillTotals(),tick={...h,dot:true,amount:35000};assert.equal(dot.observe(tick,1000,60000),null);assert.equal(dot.observe(tick,3000,60000)?.amount,70000);
 const resetDot=new P.SkillTotals();resetDot.observe(tick,1000,60000);assert.equal(resetDot.observe(tick,4500,60000),null);
}
{
 const party=new P.PartyHighlights(),balanced=P.normalize({partyMode:"Balanced"});
 const ticks=[ph(7,22000,1000,{dot:true,summon:true}),ph(7,22000,2000,{dot:true,summon:true}),ph(7,22000,3000,{dot:true,summon:true})];
 assert.equal(party.offer(ticks[0],balanced,1000),null);assert.equal(party.offer(ticks[1],balanced,2000),null);
 const total=party.offer(ticks[2],balanced,3000);assert.equal(total.amount,66000);assert.equal(total.count,3);assert.equal(total.total,true);assert.equal(total.tier,2);
 assert.equal(party.offer(ticks[2],balanced,3100),null,"Consumed total cannot be immediately redisplayed");
 party.clear();
 assert.equal(party.offer(ph(7,800000,1000,{dot:true}),balanced,1000)?.amount,800000,"A huge periodic hit still shows immediately");party.clear();
 const direct=ph(1,100000,1000);assert.equal(party.offer(direct,balanced,1000).amount,100000);
 // A displayed direct hit must not be included in subsequent amounts.
 for(let i=0;i<2;i++)assert.equal(party.offer(ph(1,20000,1100+i*100),balanced,1100+i*100),null);
 const low=party.offer(ph(1,20000,2000),balanced,2000);assert.equal(low.amount,60000,"A lower accumulated skill can rotate after reading time");assert.equal(low.count,3);
 assert.equal(party.totals.buckets.has(party.totals.key(direct)),false);
 party.clear();
 const burst=party.offer(ph(9,1200000),balanced,1000);assert.equal(burst.tier,4);
 for(let i=0;i<3;i++)party.offer(ph(8,22000,1100+i*100,{skill:77,dot:true}),balanced,1100+i*100);
 assert(party.active.some(v=>v.actor===9&&v.tier===4));assert(party.active.some(v=>v.actor===8&&v.total));
 assert(party.active.length<=2);
 for(let i=0;i<100;i++)party.offer(ph(1,1000,3000+i,{skill:i}),balanced,3000+i);assert(party.players.get("1:Player1").skills.size<=24);
 party.clear();assert.equal(party.totals.buckets.size,0);
}
{
 const p=P.normalize(),buffer=new P.HitBuffer(),h={amount:10000,skill:33,target:2,at:1000,kind:"damage"};
 assert.equal(buffer.push(h,p,1000)[0].total,undefined);assert.equal(buffer.push(h,p,1100)[0].total,undefined);
 const total=buffer.push(h,p,1200)[0];assert.equal(total.amount,30000);assert.equal(total.count,3);assert.equal(total.total,true);
 buffer.clear();assert.equal(buffer.push(h,p,1300)[0].total,undefined);
 // Big single hits remain immediate, and an explicit critical-only filter is respected.
 assert.equal(buffer.push({...h,amount:1000000},p,1400)[0].amount,1000000);
 const critical={...p,critOnly:true};for(let i=0;i<5;i++)assert.equal(buffer.push({...h,crit:true},critical,1500+i*100)[0].total,undefined);
 const combined=new P.HitBuffer(),cp={...p,group:"Combined"};combined.push({...h,multi:2},cp,1000);combined.push({...h,multi:1},cp,1040);
 const out=combined.flush(cp,1200)[0];assert.equal(out.amount,20000);assert.equal(out.hitCount,5);assert.equal(out.total,true);
}
console.log("PASS exact accumulated skill totals, DoT/summon isolation, adaptive party fairness and personal grouping");


// Defaults and policy survive legacy preferences, saved looks, resets and reapplying a preset.
{
 const obsolete={healing:true,incoming:true,abyss:true,pvp:true,dot:false,summon:false,exclude:"1",minDamage:999999,critOnly:true,heavyOnly:true,partySource:"Selected teammate",partyName:"Old friend",skillName:false,backMark:true,glow:0,effectIntensity:0,group:"Largest hit",iconScale:60};
 const p=P.restorePreferences({...obsolete,preset:"Battle Flow",shakeStrength:35,partyShake:25,partyMode:"Balanced",anchorX:27,personalWidth:640,partyWidth:430});
 assert.equal(p.settingsVersion,3);assert.equal(p.shakeStrength,25);assert.equal(p.partyShake,15);
 for(const k of ["healing","incoming","abyss","pvp","critOnly","heavyOnly","backMark"])assert.equal(p[k],true,k);
 assert.equal(p.dot,false);assert.equal(p.summon,false);assert.equal(p.skillName,false);assert.equal(p.adaptive,true);
 assert.equal(p.glow,0);assert.equal(p.effectIntensity,0);assert.equal(p.iconScale,60);
 assert.equal(p.minDamage,999999);assert.equal(p.exclude,"1");assert.equal(p.group,"Largest hit");assert.equal(p.partySource,"All party");assert.equal(p.partyName,"");
 assert.equal(p.personalWidth,640);assert.equal(p.partyWidth,430);assert.equal(p.anchorX,27);
 for(const h of [{amount:10,skill:1,target:2,at:1,kind:"damage",dot:true},{amount:10,skill:1,target:2,at:1,kind:"damage",summon:true}])assert.equal(P.accepted(h,p),false);
 assert.equal(P.accepted({...hit,skill:2,kind:"heal"},p),true);assert.equal(P.accepted({...hit,skill:2,kind:"incoming"},p),true);assert.equal(P.accepted({...hit,kind:"heal"},p),false);assert.equal(P.accepted({...hit,kind:"incoming"},p),false);assert.equal(P.accepted({...hit,abyss:true},p),false);assert.equal(P.accepted({...hit,pvp:true},p),false);assert.equal(P.accepted({...hit,party:true},p),false);
 for(const name of Object.keys(P.presets)){const look=P.preset(name);assert.ok(look.glow>0&&look.glow<=100);assert.ok(look.effectIntensity>0&&look.effectIntensity<=100);assert.equal(look.shakeStrength,P.presets[name].shakeStrength??100);assert.equal(look.partyShake,55);assert.equal(look.skillName,true);}
 const muted=P.restorePreferences({...p,shakeStrength:0,partyShake:5,reducedMotion:true});assert.equal(muted.shakeStrength,0);assert.equal(muted.partyShake,5);assert.equal(P.shakeProfile(muted,4,{kind:"damage",crit:true}).amplitude,0);
 assert.equal(P.restorePreferences({preset:"Clean Combat",shakeStrength:0}).shakeStrength,0);
 assert.equal(P.selectLook(p,"Custom",obsolete).minDamage,999999);
 assert.equal(P.simplifyLook({...p,displayMode:"Fixed — Accumulate"}).group,"Largest hit");
 assert.equal(P.resetChannel(p,"party").partyShake,55);
 console.log("PASS simplified runtime policy, strong defaults, legacy migration, and independent controls");
}


// Busy rotations: each teammate gets a readable turn, lower skills are not
// permanently blocked by the last high hit, and Rare stays selective.
{
 for(const mode of ["Balanced","Frequent"]){
  const p=P.normalize({partyMode:mode}),m=new P.PartyHighlights();
  assert(m.offer(ph(1,90000,1000),p,1000));
  assert(m.offer(ph(2,80000,1010),p,1010));
  assert.equal(m.offer(ph(3,31000,1100),p,1100),null);
  assert(m.offer(ph(3,31000,1650),p,1650));
  assert(m.offer(ph(2,31000,1670,{skill:44}),p,1670));
  assert(m.active.some(r=>r.actor===2&&r.skill===44));
  assert(m.offer(ph(4,1200000,1700),p,1700));
  assert(m.offer(ph(5,31000,2350),p,2350));
  assert(m.active.some(r=>r.actor===4&&r.tier===4));
  assert(m.active.length<=2);
 }
 const m=new P.PartyHighlights(),p=P.normalize({partyMode:"Frequent"});
 assert(m.offer(ph(1,15000,1000),p,1000));
 assert.equal(m.offer(ph(2,15000,1100,{pvp:true}),p,1100),null);
 const rare=P.normalize({partyMode:"Rare"});
 assert.equal(new P.PartyHighlights().offer(ph(1,31000,1000),rare,1000),null);
 console.log("PASS frequent and balanced readable teammate rotation, low damage skills and major hit protection");
}
// A sustained low/moderate-damage party must not go almost silent merely
// because nobody reaches the old fixed headline-damage threshold.
{
 for(const mode of ["Balanced","Frequent"]){
  const p=P.normalize({partyMode:mode}),m=new P.PartyHighlights(),seen=new Map();
  for(let i=0;i<429;i++){
   const now=1000+i*70,actor=i%7+1,amount=2000+actor*1000+(i*7919)%17000;
   const row=m.offer(ph(actor,amount,now,{skill:1+Math.floor(i/7)%5}),p,now);
   if(row)seen.set(actor,(seen.get(actor)||0)+1);
   assert(m.active.length<=2);
  }
  assert.equal(seen.size,7);
  assert([...seen.values()].every(n=>n>=5));
  assert([...seen.values()].reduce((a,b)=>a+b,0)>=60);
 }
 console.log("PASS sustained seven-teammate low damage replay");
}

{
 const p=P.restorePreferences(null),flow=P.combatFlow(p);
 assert.equal(p.preset,"Impact");assert.equal(p.shakeStrength,100);
 assert.equal(flow.displayMode,"Fixed — Stack");assert.equal(flow.showRate,true);
 assert.equal(flow.transition,"Smooth");assert.equal(flow.stackSpacing,"Spacious");
 assert(P.visibleCapacity(flow,340,680)>P.visibleCapacity(flow,340,230));
 assert(P.stackGap(flow)>P.stackGap({...flow,stackSpacing:"Compact"}));
 assert.equal(P.visibleCapacity(flow,180,340),P.visibleCapacity(flow,800,340));
 for(const [name,limit] of [["Clean Combat",20],["Battle Flow",100],["Aether Impact",125]]){
  const v=P.restorePreferences({settingsVersion:2,preset:name,partyShake:200,shakeStrength:200,anchorY:43,criticalColor:"#abcd00",lock:false});
  assert.equal(v.shakeStrength,limit);assert.equal(v.partyShake,55);
  assert.equal(v.anchorY,43);assert.equal(v.criticalColor,"#abcd00");assert.equal(v.lock,false);
  assert.deepEqual(P.restorePreferences(v),v);
 }
 const a=[0,25,50,100,150,200].map(shakeStrength=>P.shakeProfile({...p,shakeStrength},3,crit).amplitude);
 assert.equal(a[0],0);assert(Math.abs(a[3]-8*Math.sqrt(p.scale/100))<1e-9);assert(a.every((x,i)=>!i||x>a[i-1]));
 assert(a[5]<2*a[3]);assert(P.shakeProfile(p,4,crit).amplitude>a[3]);
 console.log("PASS Combat Flow, one-time v3 migration, nonlinear recoil and opt-in party defaults");
}

const prepareSource=fs.readFileSync(new URL("./prepare.mjs",import.meta.url),"utf8");for(const flag of ["SpecialDamage::Double","SpecialDamage::Perfect","SpecialDamage::Frontal","SpecialDamage::ShieldBlock","SpecialDamage::Parry","SpecialDamage::PerfectBlock","pdp.specials().contains(&Back)"])assert(prepareSource.includes(flag),"Missing per-hit Combat Pulse flag: "+flag);
const pluginSource=fs.readFileSync(new URL("../assistants/combat-pulse/plugin.js",import.meta.url),"utf8");
for(const feature of ["Start skill discovery","Monitor selected only","Exclude selected","h.name","pulse-discovered-skills","Manual include IDs (advanced)"])assert(pluginSource.includes(feature),"Missing name-based skill discovery feature: "+feature);
assert(pluginSource.includes("skillDiscovery&&Array.isArray(data.hits)"),"Discovery must collect hits independently of overlay visibility");
const widgetSource=fs.readFileSync(new URL("../assistants/combat-pulse/render-widget.js",import.meta.url),"utf8");
const pulseSource=fs.readFileSync(new URL("../assistants/combat-pulse/pulse.js",import.meta.url),"utf8");
assert(widgetSource.includes("requestAnimationFrame(render)"),"Combat Pulse hit queue must be frame-batched");
assert(widgetSource.includes("queue.take(now)"),"Combat Pulse visual renderer must drain the event queue in frame batches");
assert(pulseSource.includes("entry.el.animate("),"Combat Pulse effects must animate independently after hit ingestion");
assert(!/setInterval\s*\(/.test(pulseSource),"Combat Pulse must not add a permanent polling loop");
console.log("PASS Combat Pulse frame batching and event-independent effect lifecycle");

// The personal damage rate cannot add healing/incoming or grouped totals.
{
 const previous=globalThis.document,children=[];
 globalThis.document={createElement:()=>({style:{},remove(){children.splice(children.indexOf(this),1);}})};
 const rate=P.rateDisplay({append(n){children.push(n);}});
 const p=P.normalize({displayMode:"Fixed — Stack",showRate:true,healing:true,incoming:true});
 try{
  rate.add({...hit,amount:300,kind:"heal"},p);
  rate.add({...hit,amount:300,kind:"incoming"},p);
  rate.add({...hit,amount:300,total:true},p);
  assert.equal(children.length,0);
  rate.add({...hit,amount:300,kind:"damage"},p);
  assert.equal(children.length,1);assert.equal(children[0].textContent,"100 DMG/s");
 }finally{rate.clear();globalThis.document=previous;}
}
console.log("PASS Combat Pulse damage rate excludes healing, incoming and grouped totals");

// Local font collection and migration are shared by the live and preview renderer.
assert.deepEqual(Object.keys(P.fonts),["Google Sans","Chakra Petch","Jersey 15","Qahiri","Rationale","Sniglet"]);
for(const [old,expected] of Object.entries({Arena:"Chakra Petch",Radiant:"Rationale",Modern:"Google Sans","Classic RPG":"Rationale",Action:"Chakra Petch",Elegant:"Rationale",Technical:"Google Sans",Heavy:"Chakra Petch"})){
 const migrated=P.restorePreferences({settingsVersion:3,font:old,weight:900,italic:true,anchorX:27,normalColor:"#123456"});
 assert.equal(migrated.font,expected);assert.equal(migrated.weight,P.fontWeightFor(expected));assert.equal(migrated.italic,false);assert.equal(migrated.anchorX,27);assert.equal(migrated.normalColor,"#123456");
}
const fontCss=fs.readFileSync(new URL("../assistants/combat-pulse/pulse.css",import.meta.url),"utf8");
for(const [name,[face,weight]] of Object.entries(P.fontFaces)){
 const slug=name.toLowerCase().replaceAll(" ","-");
 const dir=new URL("../assistants/combat-pulse/assets/fonts/",import.meta.url);
 const bytes=fs.readFileSync(new URL(slug+".woff2",dir));
 assert.equal(bytes.toString("ascii",0,4),"wOF2");
 const declaration=fontCss.match(new RegExp("@font-face\\{font-family:"+face+";[^}]+\\}"))?.[0];
 assert(declaration,"Missing font-face: "+name);
 assert(declaration.includes('url("data:font/woff2;base64,'+bytes.toString("base64")+'")'),"Embedded offline face must match bundled font: "+name);
 assert.match(fs.readFileSync(new URL(slug+"-OFL.txt",dir),"utf8"),/SIL OPEN FONT LICENSE Version 1.1/i);
 assert(fontCss.includes("font-family:"+face));assert.equal(P.normalize({font:name,weight:900}).weight,weight);
}
assert.match(P.fonts.Qahiri,/Segoe UI.*sans-serif/);
console.log("PASS six local fonts, legacy preferences, glyph fallback and genuine weights");

// Separate enable state, remembered frequency, and channel-local presentation.
let partyPrefs=P.normalize({partyMode:"Frequent",partyFont:"Qahiri",partyFormat:"Compact",partyColorTheme:"Custom",partyNormalColor:"#102030"});
partyPrefs=P.setPartyEnabled(partyPrefs,false);assert.equal(partyPrefs.partyMode,"Off");assert.equal(partyPrefs.partyFrequency,"Frequent");
partyPrefs=P.setPartyEnabled(P.restorePreferences(partyPrefs),true);assert.equal(partyPrefs.partyMode,"Frequent");
const personalLook=P.selectLook(partyPrefs,"Precision");assert.equal(personalLook.partyFont,"Qahiri");assert.equal(personalLook.partyFormat,"Compact");assert.equal(personalLook.partyNormalColor,"#102030");
const disabled=P.setPartyEnabled(partyPrefs,false),saved=P.selectPartyLook(disabled,{partyMode:"Rare",partyFont:"Sniglet",font:"Rationale"});
assert.equal(saved.partyMode,"Off");assert.equal(saved.partyFrequency,"Rare");assert.equal(saved.partyFont,"Sniglet");assert.equal(saved.font,disabled.font);
assert.equal(P.setPartyFrequency(disabled,"Balanced").partyMode,"Off");
assert.equal(P.normalize({partyNormalColor:"url(x)",partyFont:"bad"}).partyNormalColor,P.base.partyNormalColor);
assert(pulseSource.includes("cluster.prepend(fx)")&&pulseSource.includes("item.nodes.cluster.prepend(layer)"));
console.log("PASS independent party appearance, retained frequency, saved looks and effect anchoring");

// Search must retain channel context after the visible controls were standardized.
{
 const {buildSettingsIndex}=await import("./ux-settings-index.mjs");
 const {fileURLToPath}=await import("node:url");
 const rows=buildSettingsIndex(fileURLToPath(new URL("../assistants",import.meta.url))).filter(r=>r.tab==="pulse");
 const matches=q=>rows.filter(r=>q.split(" ").every(word=>(r.name+" "+r.desc).toLowerCase().includes(word))).map(r=>r.task);
 for(const [query,id] of [["personal impact shake","pulse-shakeStrength"],["party impact shake","pulse-partyShake"],["personal font","pulse-font"],["party font","pulse-partyFont"],["personal lock overlay","lock"],["party lock overlay","pulse-partyLock"],["party enable overlay","pulse-partyEnabled"]])assert.deepEqual(matches(query),["control-id:"+id],query);
}
console.log("PASS scoped Personal and Party settings search");
{
 const fs=await import("node:fs"),css=fs.readFileSync(new URL("../assistants/combat-pulse/pulse.css",import.meta.url),"utf8");
 assert.match(css,/\.pulse-text\{[^}]*isolation:isolate/,"hit content owns an isolated stacking context");
 assert.match(css,/\.pulse-fx\{[^}]*z-index:-1/,"impact art stays behind damage content");
 assert.match(css,/\.pulse-burst\{[^}]*z-index:-1/,"impact particles stay behind damage content");
}
console.log("PASS impact effects render behind damage text, icons and detail labels");

// Advanced custom filters and extended display durations are independently configurable.
{
 const all=P.normalize();assert.equal(all.showDouble,true);assert.equal(all.showBack,true);const tagKeys=["showFrontTag","showBackTag","showCriticalTag","showDoubleTag","showPerfectTag","showDotTag","showSummonTag","showShieldBlockTag","showParryTag","showPerfectBlockTag"];for(const k of tagKeys){assert.equal(all[k],false,k+" is opt-in");assert.equal(P.preset("Impact")[k],false);assert.equal(P.restorePreferences({settingsVersion:3,[k]:true})[k],true);assert.equal(P.selectLook({[k]:true},"Precision")[k],true);assert.equal(P.resetChannel({[k]:true},"personal")[k],false);}assert.equal(all.frontTagText,"FRONT ATTACK");assert.equal(all.detailStyle,"Badge");
 assert.equal(P.accepted({...hit,double:true},P.normalize({showDouble:false})),false);
 assert.equal(P.accepted({...hit,perfect:true},P.normalize({showPerfect:false})),false);
 assert.equal(P.accepted({...hit,front:true},P.normalize({showFront:false})),false);
 assert.equal(P.normalize({frontTagText:"  CUSTOM FRONT LABEL  "}).frontTagText,"CUSTOM FRONT LABEL");
 assert.equal(P.normalize({frontTagText:"x".repeat(80)}).frontTagText.length,24);
 assert.equal(P.normalize({detailFontSize:500}).detailFontSize,150);
 assert.equal(P.normalize({detailColor:"url(evil)"}).detailColor,"#d9e7ff");
 assert.equal(P.normalize({detailPosition:"invalid"}).detailPosition,"Below");
 assert.equal(P.normalize({detailStyle:"invalid"}).detailStyle,"Badge");
 const detailPrefs=P.normalize({showFrontTag:true,frontTagText:"FRONT",showBackTag:true,backTagText:"REAR",showCriticalTag:true,criticalTagText:"CRIT",detailSeparator:" | "});
 assert.equal(P.hitDetails({...hit,front:true,back:true,crit:true,name:"Judgment Thunder"},detailPrefs),"FRONT | REAR | CRIT | Judgment Thunder");
 assert.equal(P.hitDetails({...hit,front:true,back:true,crit:true,name:"Judgment Thunder"},P.normalize({showFrontTag:false,showBackTag:false,showCriticalTag:false})),"Judgment Thunder");
 const taggedHit={...hit,front:true,back:true,crit:true,double:true,perfect:true,dot:true,summon:true,shieldBlock:true,parry:true,perfectBlock:true};
 assert.equal(P.hitDetails(taggedHit,P.normalize()),"Skill 1");
 assert.equal(P.hitDetails(taggedHit,P.normalize({skillName:false})),"");
 assert.equal(P.hitDetails(taggedHit,P.normalize(Object.fromEntries(tagKeys.map(k=>[k,true])))),"FRONT ATTACK · BACK ATTACK · CRITICAL · DOUBLE · PERFECT · SHIELD BLOCK · PARRY · PERFECT BLOCK · DoT · SUMMON · Skill 1");
 const aggregate=new P.SkillTotals(),baseHit={...hit,skill:88,target:9,amount:20000};
 aggregate.observe({...baseHit,front:true},1000,60000);
 aggregate.observe({...baseHit,back:true,double:true},1100,60000);
 const aggregateResult=aggregate.observe({...baseHit,perfect:true},1200,60000);
 assert.equal(aggregateResult.front,true);assert.equal(aggregateResult.back,true);assert.equal(aggregateResult.double,true);assert.equal(aggregateResult.perfect,true);
 const combined=new P.HitBuffer(),combinedPrefs=P.normalize({group:"Combined"});
 combined.push({...baseHit,front:true},combinedPrefs,1000);combined.push({...baseHit,back:true},combinedPrefs,1020);
 const combinedResult=combined.flush(combinedPrefs,1200)[0];
 assert.equal(combinedResult.front,true);assert.equal(combinedResult.back,true);
 assert.equal(P.desiredDetailSize(P.normalize({scale:100,detailFontSize:60})),14);
 assert.equal(P.accepted({...hit,back:true},P.normalize({showBack:false})),false);
 assert.equal(P.accepted({...hit,shieldBlock:true},P.normalize({showShieldBlock:false})),false);
 assert.equal(P.accepted({...hit,parry:true},P.normalize({showParry:false})),false);
 assert.equal(P.accepted({...hit,perfectBlock:true},P.normalize({showPerfectBlock:false})),false);
 assert.equal(P.accepted({...hit,kind:"heal"},P.normalize({healing:true,showRecovery:false})),false);
 assert.equal(P.accepted({...hit,kind:"incoming"},P.normalize({incoming:true,showIncoming:false})),false);
 assert.equal(P.accepted(hit,P.normalize({include:""})),true);
 assert.equal(P.accepted({...hit,skill:101},P.normalize({include:"101, 202;303"})),true);
 assert.equal(P.accepted({...hit,skill:202},P.normalize({include:"101, 202;303"})),true);
 assert.equal(P.accepted({...hit,skill:404},P.normalize({include:"101, 202;303"})),false);
 assert.equal(P.accepted({...hit,skill:101},P.normalize({include:"101 202",exclude:"101"})),false);
 assert.equal(P.accepted({...hit,skill:202},P.normalize({include:"101 202",exclude:"101"})),true);
 const skillLook=P.selectLook(P.normalize({include:"101,202",exclude:"303"}),"Impact");assert.equal(skillLook.include,"101,202");assert.equal(skillLook.exclude,"303");
}
console.log("PASS Advanced Custom event filters and 2×/3× durations");

// Exercise the actual delivery handler, not just the shared acceptance model.
{
 const src=fs.readFileSync(new URL("../assistants/combat-pulse/plugin.js",import.meta.url),"utf8");
 const ctx={P,ready:true,generation:1,game:true,engine:{setMemoryPressure(){}},prefs:P.simplifyLook({overlay:true}),history:[],skillDiscovery:false,seq:0,lastSentSeq:0,lastDelivery:0,send(){},report(){},a2:{on:(n,f)=>ctx.accept=f},$:()=>({querySelectorAll:()=>[{value:"2"}]}),status:{},update(){},save(){}};
 new Script(src.slice(src.indexOf("function retainHistory"),src.indexOf("let memoryPressure="))+src.slice(src.indexOf('a2.on("companionPulse"'),src.indexOf("let sizeSave="))+src.slice(src.indexOf("function applyDiscoveredSkills"),src.indexOf("function update()"))).runInNewContext(ctx);
 const batch=[{}, {abyss:true},{pvp:true},{abyss:true,pvp:true}].map((extra,i)=>({at:1,skill:i+1,target:2,amount:9000,...extra}));
 for(const abyss of [false,true])for(const pvp of [false,true])for(const party of [false,true])for(const kind of ["damage","incoming","heal"]){
  ctx.prefs=P.simplifyLook({overlay:true,partyMode:"Frequent",abyss,pvp,healing:true,incoming:true});
  ctx.history=[];
  const hits=batch.map(h=>({...h,party,kind}));
  ctx.accept({game:true,generation:1,hits});
  assert.deepEqual(Array.from(ctx.history,h=>h.skill),hits.filter(h=>party?kind==="damage"&&!h.abyss&&!h.pvp:P.accepted(h,ctx.prefs)).map(h=>h.skill));
 }
 ctx.prefs.include="1";ctx.applyDiscoveredSkills("include");assert.equal(ctx.prefs.include,"2");
 ctx.prefs.exclude="3";ctx.applyDiscoveredSkills("exclude");assert.equal(ctx.prefs.exclude,"3,2");
}
console.log("PASS personal/party Abyss and PvP delivery (24 combinations), discovered skill replacement");

// Adaptive Impact V2: replay exactly the same decoded hits with incompatible
// display preferences, and verify the learned thresholds are identical.
{
 const fresh=P.normalize({overlay:true}),hidden=P.normalize({...fresh,minDamage:10000,showNormal:false,critOnly:true,include:"999",exclude:"1",showDot:false,showSummon:false});
 const a=new P.PersonalLearning(),b=new P.PersonalLearning();
 for(let i=0;i<360;i++){
  const h={...hit,amount:1000+(i%24)*1300,crit:i%3===0,at:10000+i*50,skill:1+i%3};
  a.observe(h,fresh,h.at);b.observe(h,hidden,h.at);
  assert(!P.accepted(h,hidden));
 }
 assert.deepEqual(a.snapshot(),b.snapshot());
 assert(a.snapshot()["pve:direct"].direct);
 assert(a.snapshot()["pve:direct"].total);
 assert(a.profiles.get("pve:direct").direct.samples.length<=256);
 const before=JSON.stringify(a.snapshot());
 for(const extra of [{kind:"heal"},{kind:"incoming"},{party:true},{pvp:true},{abyss:true},{total:true},{count:2}])a.observe({...hit,...extra,amount:1e9},fresh,99999);
 assert.equal(JSON.stringify(a.snapshot()),before);
 for(let i=0;i<40;i++){
  const now=30000+i*100;
  a.observe({...hit,at:now,amount:100,dot:true},fresh,now);
  a.observe({...hit,at:now,amount:900000,pvp:true},P.normalize({...fresh,pvp:true}),now);
 }
 assert.deepEqual(a.snapshot()["pve:direct"],b.snapshot()["pve:direct"]);
 assert(a.snapshot()["pve:periodic"].direct[3]<1000);
 assert(a.snapshot()["pvp:direct"].direct[3]>800000);
 assert(P.learnedTier({...hit,amount:50000},fresh,b.snapshot())>=3);
 assert.equal(P.learnedTier({...hit,amount:50000},P.normalize({...fresh,adaptive:false}),b.snapshot()),2);
 const off=new P.PersonalLearning();off.observe(hit,P.normalize({overlay:false}),10000);assert.equal(off.profiles.size,0);
 a.clear();assert.deepEqual(a.snapshot(),{});assert.equal(a.totals.buckets.size,0);
}
console.log("PASS display-only filters, separate scope and aggregate learning, manual mode and reset");

// Exercise the real ingress handler: hidden damage is learned, not serialized
// into the bounded visible history. This guards both the plugin and the renderer.
{
 const src=fs.readFileSync(new URL("../assistants/combat-pulse/plugin.js",import.meta.url),"utf8");
 const ctx={P,window:{},ready:true,generation:1,game:true,engine:{setMemoryPressure(){}},prefs:P.normalize({overlay:true,minDamage:10000,showNormal:false}),history:[],skillDiscovery:false,seq:0,lastDelivery:0,send(){},report(){},a2:{on:(n,f)=>ctx.accept=f}};
 new Script(src.slice(src.indexOf("function retainHistory"),src.indexOf("let sizeSave=")).replace(/function send\(\)\{[\s\S]*?\n\}\na2\.on/, "function send(){}\na2.on")).runInNewContext(ctx);
 ctx.accept({game:true,generation:1,hits:Array.from({length:64},(_,i)=>({...hit,amount:2000+i*50,crit:false}))});
 assert.equal(ctx.history.length,0);
 const learned=new Script('personalLearning.snapshot()["pve:direct"].direct').runInNewContext(ctx);
 assert(learned&&learned[3]<10000);
 ctx.prefs=P.normalize({overlay:true,minDamage:10000});
 ctx.accept({game:true,generation:1,hits:[{...hit,amount:18000}]});
 assert.equal(ctx.history.length,1);
 assert.equal(new Script('personalLearning.profiles.get("pve:direct").direct.samples.length').runInNewContext(ctx),65);
}
console.log("PASS native-delivered hidden hits learned before visible history filtering");

// Party: weak gear and high gear share the same relative significance; sustained
// skills learn total amounts independently of direct display and can update a row.
{
 const p=P.normalize({partyMode:"Balanced"}),party=new P.PartyHighlights();
 for(let i=0;i<40;i++){
  const now=1000+i*120;
  party.offer(ph(1,4000+(i%4)*100,now),p,now);
  party.offer(ph(2,400000+(i%4)*10000,now+1),p,now+1);
 }
 party.clearDisplay();
 const weak=party.offer(ph(1,16000,7000),p,7000);
 const strong=party.offer(ph(2,1600000,7001),p,7001);
 assert.equal(weak?.tier,4);assert.equal(strong?.tier,4);assert.equal(party.active.length,2);
 party.clear();
 let total=null;
 for(let i=0;i<3;i++){let now=1000+i*500;total=party.offer(ph(3,22000,now,{dot:true,summon:true,seq:i+1}),p,now)||total;}
 assert.equal(total.amount,66000);assert.equal(total.count,3);
 const updated=party.offer(ph(3,22000,2500,{dot:true,summon:true,seq:4}),p,2500);
 assert.equal(updated?.updated,true);assert.equal(updated.amount,88000);assert.equal(updated.count,4);
 assert.equal(updated.shownAt,total.shownAt);
 assert.equal(party.totals.buckets.has(party.totals.key(updated)),false);
 const other=party.offer(ph(3,22000,2600,{target:99,dot:true,summon:true,seq:5}),p,2600);
 assert.equal(other,null,"Distinct target cannot update an active total");
 assert.equal(party.active[0].amount,88000);
}
console.log("PASS equal relative impact for weak and strong players, exact continuous same-skill totals");

// Stress: all state remains bounded under a synthetic long raid and pressure,
// including distinct actors, skills, target IDs and context combinations.
{
 const p=P.normalize({overlay:true,partyMode:"Frequent",pvp:true,abyss:true}),model=new P.PartyHighlights(),personal=new P.PersonalLearning();
 for(let i=0;i<50000;i++){
  const at=100000+i*20,extra={skill:1+i%101,target:1+i%31,dot:i%3===0,summon:i%4===0};
  model.offer(ph(1+i%13,1000+i%10000,at,extra),p,at,i%5===0);
  personal.observe({...hit,...extra,at,amount:1000+i%10000,pvp:i%5===0,abyss:i%7===0},p,at);
 }
 assert(model.players.size<=12&&model.active.length<=2&&model.recent.length<=64);
 assert(model.totals.buckets.size<=64&&model.learningTotals.buckets.size<=64);
 for(const st of model.players.values()){
  assert(st.skills.size<=24&&st.lanes.size<=3&&st.totals.size<=3);
  for(const buf of [...st.skills.values(),...st.lanes.values(),...st.totals.values()])assert(buf.samples.length<=buf.limit&&buf.sorted.length<=buf.limit);
 }
 assert(personal.profiles.size<=12&&personal.totals.buckets.size<=64);
 for(const st of personal.profiles.values())assert(st.direct.samples.length<=256&&st.total.samples.length<=256);
 const inactive=new P.PartyHighlights();for(let i=0;i<100;i++)inactive.offer(ph(1,10000),P.normalize({partyMode:"Off"}),1000);
 assert.equal(inactive.players.size,0);assert.equal(inactive.learningTotals.buckets.size,0);
}
console.log("PASS 50,000-hit bounded stress replay and zero disabled learning");
