// Original bounded readiness model; no input automation or packet capture.
(function(root){
 const MAX_COMBOS=8,MAX_RULES=8,MAX_CHARACTERS=32,MAX_CD=3600000;
 const validId=v=>Number.isSafeInteger(Number(v))&&Number(v)>0&&Number(v)<=0xffffffff;
 const clamp=(v,min,max)=>Math.min(max,Math.max(min,Number(v)||0));
 function normalize(raw){
  if(!Array.isArray(raw))return [];
  const ids=new Set();
  return raw.filter(c=>c&&typeof c.id==="string"&&/^[a-z0-9-]{1,64}$/.test(c.id)&&!ids.has(c.id)&&ids.add(c.id)).slice(0,MAX_COMBOS).map(c=>({
   id:c.id,name:String(c.name||"Combo").slice(0,48),enabled:c.enabled!==false,lead:clamp(c.lead,0,60),
   sound:["off","voice","chime"].includes(c.sound)?c.sound:"voice",message:String(c.message||"").slice(0,120),voice:String(c.voice||"").slice(0,120),
   animation:["pulse","glow","none"].includes(c.animation)?c.animation:"glow",icon:["burst","heal","shield","star"].includes(c.icon)?c.icon:"burst",
   slot:clamp(Math.trunc(c.slot),0,4),rules:(Array.isArray(c.rules)?c.rules:[]).filter(r=>r&&["skill","buff"].includes(r.kind)&&validId(r.id)).slice(0,MAX_RULES).map(r=>({
    kind:r.kind,id:Number(r.id),name:String(r.name||r.id).slice(0,80),manual:clamp(r.manual,0,MAX_CD),trigger:r.trigger==="buff"&&validId(r.effect)? "buff":"cast",effect:validId(r.effect)?Number(r.effect):0,minCharges:clamp(Math.trunc(r.minCharges)||1,1,8)
   }))
  }));
 }
 function skillState(rule,row,deadline,now){
  if(row?.chargeTracked||Number.isSafeInteger(row?.charges)){
   if(!Number.isSafeInteger(row.charges))return {ms:null,estimated:false};
   if(row.charges>=rule.minCharges)return {ms:0,estimated:!!row.estimated};
   // A single next-charge timer cannot prove when several charges will exist.
   return {ms:row.charges+1===rule.minCharges&&row.next>0?row.next:null,estimated:!!row.estimated};
  }
  if(row&&Number.isFinite(row.remaining)&&row.remaining>0)return {ms:row.remaining,estimated:!!row.estimated};
  if(deadline&&(!row||deadline.source==="manual")&&Number.isFinite(deadline.at)&&deadline.at<=now+1000&&deadline.end>=deadline.at&&deadline.end<=deadline.at+MAX_CD)return {ms:Math.max(0,deadline.end-now),estimated:true};
  if(row&&Number.isFinite(row.remaining))return {ms:Math.max(0,row.remaining),estimated:!!row.estimated};
  return {ms:null,estimated:false};
 }
 function evaluate(combo,skills,buffs,deadlines,now){
  let remaining=0,shortest=Infinity,met=0,estimated=false,unknown=false,missing=false;
  if(!combo.rules.length)return {state:"setup",remaining:null,met:0,estimated:false};
  for(const r of combo.rules){
   if(r.kind==="buff"){const b=buffs.get(r.id);if(!b||!(b.remaining>0)){missing=true;continue;}shortest=Math.min(shortest,b.remaining);met++;}
   else{const result=skillState(r,skills.get(r.id),deadlines[r.id],now);estimated||=result.estimated;if(result.ms===null){unknown=true;continue;}remaining=Math.max(remaining,result.ms);if(result.ms===0)met++;}
  }
  let state=missing?"buff missing":unknown?"unknown":shortest<=remaining+200?"buff expiring":remaining===0?"ready":remaining<=combo.lead*1000?"soon":"cooling";
  return {state,remaining:missing||unknown||state==="buff expiring"?null:remaining,met,estimated};
 }
 root.CombatCombos={normalize,evaluate,skillState,validId,MAX_COMBOS,MAX_RULES,MAX_CHARACTERS,MAX_CD};
})(globalThis);
