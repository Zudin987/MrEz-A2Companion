"use strict";
const stage=document.getElementById("stage"),engine=CombatPulse.renderer(stage,(id,name)=>CombatIcons.resolve(id,"skill",name));
let prefs=CombatPulse.normalize(),last=0,epoch="",signature="",flushTimer=0;const buffer=new CombatPulse.HitBuffer();
function clear(){clearTimeout(flushTimer);flushTimer=0;buffer.clear();engine.clear();}
function schedule(){if(flushTimer)return;flushTimer=setTimeout(()=>{flushTimer=0;for(const hit of buffer.flush(prefs))engine.hit(hit,prefs);if(buffer.pending.size)schedule();},25);}
a2.on("widget",view=>{
 if(!view||typeof view!=="object")return;
 if(view.epoch!==epoch){epoch=view.epoch;last=0;clear();engine.reset();}
 const next=JSON.stringify(view.prefs);if(next!==signature){signature=next;prefs=CombatPulse.normalize(view.prefs);clear();}
 if(view.clear){clear();return;}
 for(const h of (Array.isArray(view.hits)?view.hits:[]).slice(-128)){
  if(!Number.isSafeInteger(h.seq)||h.seq<=last)continue;last=h.seq;
  if(Date.now()-h.received>2000)continue;
  for(const hit of buffer.push(h,prefs))engine.hit(hit,prefs);
 }if(buffer.pending.size)schedule();
});
a2.on("locked",v=>{stage.dataset.unlocked=String(v===false);});
window.addEventListener("pagehide",clear,{once:true});
