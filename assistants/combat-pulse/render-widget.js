"use strict";
const stage=document.getElementById("stage"),engine=CombatPulse.renderer(stage,(id,name)=>CombatIcons.resolve(id,"skill",name));
let prefs=CombatPulse.normalize(),last=0,epoch="",signature="",flushTimer=0,frame=0;const buffer=new CombatPulse.HitBuffer(),queue=[];
function clear(){clearTimeout(flushTimer);flushTimer=0;cancelAnimationFrame(frame);frame=0;queue.length=0;buffer.clear();engine.clear();}
function enqueue(hit){if(CombatPulse.groupMode(prefs)==="Accumulating"&&hit.accKey){const index=queue.findIndex(h=>h.accKey===hit.accKey);if(index>=0){queue[index]=hit;return;}}if(queue.length>=128){const weak=queue.findIndex(h=>h.amount<hit.amount);if(weak<0)return;queue.splice(weak,1);}queue.push(hit);if(!frame)frame=requestAnimationFrame(render);}
function render(){frame=0;const pressure=queue.length;for(let n=0;n<8&&queue.length;n++){const h=queue.shift();if(Date.now()-(h.received||Date.now())<2000)engine.hit(h,prefs,pressure);}if(queue.length)frame=requestAnimationFrame(render);}
function schedule(){if(flushTimer)return;flushTimer=setTimeout(()=>{flushTimer=0;for(const hit of buffer.flush(prefs))enqueue(hit);if(buffer.pending.size)schedule();},25);}
a2.on("widget",view=>{
 if(!view||typeof view!=="object")return;
 if(view.epoch!==epoch){epoch=view.epoch;last=0;clear();engine.reset();}
 const next=JSON.stringify(view.prefs);if(next!==signature){signature=next;prefs=CombatPulse.normalize(view.prefs);clear();}
 if(view.clear){clear();return;}
 for(const h of (Array.isArray(view.hits)?view.hits:[]).slice(-128)){
  if(!Number.isSafeInteger(h.seq)||h.seq<=last)continue;last=h.seq;
  if(Date.now()-h.received>2000)continue;
  for(const hit of buffer.push(h,prefs))enqueue(hit);
 }if(buffer.pending.size)schedule();
});
a2.on("locked",v=>{stage.dataset.unlocked=String(v===false);});
window.addEventListener("pagehide",()=>{clear();engine.destroy();},{once:true});
