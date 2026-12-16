"use strict";
const stage=document.getElementById("stage"),engine=CombatPulse.renderer(stage,(id,name)=>CombatIcons.resolve(id,"skill",name));
let prefs=CombatPulse.normalize(),last=0,epoch="",signature="",flushTimer=0,frame=0;
const buffer=new CombatPulse.HitBuffer(),queue=new CombatPulse.StreamQueue();
function clear(){clearTimeout(flushTimer);flushTimer=0;cancelAnimationFrame(frame);frame=0;queue.clear();buffer.clear();engine.clear();}
function enqueue(hit){
 if(!CombatPulse.freshHit(hit))return;
 queue.push(hit,performance.now(),CombatPulse.groupMode(prefs)==="Accumulating");
 if(queue.length&&!frame)frame=requestAnimationFrame(render);
}
function render(now){
 frame=0;const {hits,pressure}=queue.take(now);
 for(const h of hits)engine.hit(h,prefs,pressure);
 if(queue.length)frame=requestAnimationFrame(render);
}
function schedule(){
 clearTimeout(flushTimer);flushTimer=0;
 if(!buffer.pending.size)return;
 const deadline=Math.min(...Array.from(buffer.pending.values(),v=>v.opened+prefs.groupMs));
 flushTimer=setTimeout(()=>{flushTimer=0;for(const hit of buffer.flush(prefs))enqueue(hit);schedule();},Math.max(1,deadline-Date.now()));
}
a2.on("widget",view=>{
 if(!view||typeof view!=="object")return;
 if(view.epoch!==epoch){epoch=view.epoch;last=0;clear();engine.reset();}
 const next=JSON.stringify(view.prefs);if(next!==signature){signature=next;prefs=CombatPulse.normalize(view.prefs);clear();}
 if(view.clear){clear();return;}
 for(const h of (Array.isArray(view.hits)?view.hits:[]).slice(-128)){
  if(!Number.isSafeInteger(h.seq)||h.seq<=last)continue;last=h.seq;
  if(!CombatPulse.freshHit(h))continue;
  for(const hit of buffer.push(h,prefs))enqueue(hit);
 }
 if(buffer.pending.size)schedule();
});
a2.on("locked",v=>{stage.dataset.unlocked=String(v===false);});
window.addEventListener("pagehide",()=>{clear();engine.destroy();},{once:true});
