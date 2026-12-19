"use strict";
const stage=document.getElementById("stage");let engine=null,channel="personal";
const party=CombatPulse.partyRenderer(document.getElementById("party-stage"),(id,name,job)=>CombatIcons.resolve(id,"skill",name,job));
let memoryPressure=false;
let prefs=CombatPulse.simplifyLook(),last=0,epoch="",signature="",flushTimer=0,frame=0;
const buffer=new CombatPulse.HitBuffer(),queue=new CombatPulse.StreamQueue();
let ackTimer=0,diagAt=0,latencySum=0,latencyCount=0,stale=0;
function acknowledge(){if(ackTimer)return;ackTimer=setTimeout(()=>{ackTimer=0;const now=Date.now(),payload={pulseEpoch:epoch,ack:last};if(now-diagAt>=1000){diagAt=now;const s=engine?.stats()||{shown:0,suppressed:0,evicted:0};payload.diagnostics={shown:s.shown,suppressed:s.suppressed,evicted:s.evicted,dropped:queue.dropped+stale,peak:queue.peak,meanMs:latencyCount?latencySum/latencyCount:null};latencySum=latencyCount=0;}a2.widget.post(payload).catch(()=>{});},100);}
function clear(){clearTimeout(flushTimer);flushTimer=0;cancelAnimationFrame(frame);frame=0;queue.clear();buffer.clear();engine?.clear();party.clear();}
function enqueue(hit){
 if(!CombatPulse.freshHit(hit))return;
 queue.push(hit,performance.now(),CombatPulse.groupMode(prefs)==="Accumulating");
 if(queue.length&&!frame)frame=requestAnimationFrame(render);
}
function render(now){
 frame=0;const {hits,pressure}=queue.take(now);
 for(const h of hits){if(engine.hit(h,prefs,pressure)&&Number.isFinite(h.capturedAt)){latencySum+=Math.max(0,Date.now()-h.capturedAt);latencyCount++;}}if(hits.length)acknowledge();
 if(queue.length)frame=requestAnimationFrame(render);
}
function schedule(){
 clearTimeout(flushTimer);flushTimer=0;
 if(!buffer.pending.size)return;
 let deadline=Infinity;for(const v of buffer.pending.values())deadline=Math.min(deadline,v.opened+prefs.groupMs);
 flushTimer=setTimeout(()=>{flushTimer=0;for(const hit of buffer.flush(prefs))enqueue(hit);schedule();},Math.max(1,deadline-Date.now()));
}
a2.on("widget",view=>{
 if(!view||typeof view!=="object")return;
 channel=view.channel==="party"?"party":"personal";stage.dataset.channel=channel;
 if(channel==="personal"&&!engine)engine=CombatPulse.renderer(document.getElementById("personal-stage"),(id,name,job)=>CombatIcons.resolve(id,"skill",name,job));
 if(view.epoch!==epoch){clearTimeout(ackTimer);ackTimer=0;epoch=view.epoch;last=0;clear();engine?.reset();latencySum=latencyCount=stale=diagAt=0;}
 memoryPressure=view.memoryPressure===true;engine?.setMemoryPressure(memoryPressure);
 const relevant=Object.fromEntries(Object.entries(view.prefs||{}).filter(([k])=>channel==="party"?k.startsWith("party")||k==="reducedMotion":!k.startsWith("party")));const next=JSON.stringify(relevant);if(next!==signature){signature=next;prefs=CombatPulse.simplifyLook(view.prefs);clear();party.configure(prefs);}
 if(view.clear){clear();return;}
 const hits=(Array.isArray(view.hits)?view.hits:[]).slice(-128).filter(h=>h&&Number.isSafeInteger(h.seq)&&h.seq>last);engine?.prewarm(hits.filter(h=>!h.party&&CombatPulse.freshHit(h)));
 for(const h of hits){
  if(!Number.isSafeInteger(h.seq)||h.seq<=last)continue;last=h.seq;
  if(!CombatPulse.freshHit(h)){stale++;continue;}
  if(h.party){if(channel==="party")party.hit(h,prefs,memoryPressure);continue;}
  if(channel!=="personal")continue;
  for(const hit of buffer.push(h,prefs))enqueue(hit);
 }
 if(buffer.pending.size)schedule();if(hits.length)acknowledge();
});
a2.on("locked",v=>{stage.dataset.unlocked=String(v===false);});
window.addEventListener("pagehide",()=>{clearTimeout(ackTimer);clear();engine?.destroy();},{once:true});


// Each unlocked window has its own keyboard/pointer resize handle. Native code
// validates and persists the final size; screen coordinates survive WebView DPI.
const grip=document.getElementById("pulse-resize");let resizing=null;
function requestSize(w,h){a2.widget.post({action:"pulse-size",width:Math.max(180,Math.min(800,Math.round(w))),height:Math.max(90,Math.min(800,Math.round(h)))}).catch(()=>{});}
grip.addEventListener("pointerdown",e=>{if(e.button!==0)return;e.stopPropagation();resizing={x:e.screenX,y:e.screenY,w:stage.clientWidth,h:stage.clientHeight};grip.setPointerCapture(e.pointerId);});
grip.addEventListener("pointerup",e=>{if(!resizing)return;e.stopPropagation();const r=resizing;resizing=null;requestSize(r.w+e.screenX-r.x,r.h+e.screenY-r.y);});
for(const name of ["pointercancel","lostpointercapture"])grip.addEventListener(name,()=>resizing=null);
grip.addEventListener("keydown",e=>{const d={ArrowLeft:[-15,0],ArrowRight:[15,0],ArrowUp:[0,-15],ArrowDown:[0,15]}[e.key];if(!d)return;e.preventDefault();requestSize(stage.clientWidth+d[0],stage.clientHeight+d[1]);});
