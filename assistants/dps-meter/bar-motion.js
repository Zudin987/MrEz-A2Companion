// Presentation-only fill interpolation. Exact combat values are owned by the callers.
// One short-lived frame loop per document; never queue intermediate combat snapshots.
const BarMotion=(()=>{
 const states=new WeakMap(),pending=new Map();
 let frame=null,lastPaint=-Infinity;
 const reduced=matchMedia("(prefers-reduced-motion: reduce)");
 const clamp=n=>Math.max(0,Math.min(1,Number.isFinite(n)?n:0));
 function sample(s,now){
  const t=Math.max(0,Math.min(1,(now-s.start)/s.duration));
  return t===1?s.target:s.from+(s.target-s.from)*(1-(1-t)**2);
 }
 function write(node,s,value){
  if(s.value===value)return;
  s.value=value;
  const v=String(Math.round(value*100000)/100000);
  if(s.property==="transform")node.style.transform="scaleX("+v+")";
  else if(s.property==="width")node.style.width=value*100+"%";
  else node.style.setProperty(s.property,s.property==="--pace-position"?value*100+"%":v);
 }
 function stopIfIdle(){if(!pending.size){if(frame!==null)cancelAnimationFrame(frame);frame=null;lastPaint=-Infinity;}}
 function snap(node,s){pending.delete(node);write(node,s,s.target);stopIfIdle();}
 function hidden(node){return document.hidden||reduced.matches||!node.isConnected||!!node.closest("[hidden]");}
 function tick(now){
  frame=null;
  // Cap live style writes on high-refresh displays; keep a single shared clock.
  if(now-lastPaint<15.5&&pending.size){frame=requestAnimationFrame(tick);return;}
  lastPaint=now;
  for(const [node,s] of pending){
   if(hidden(node)||now>=s.start+s.duration)snap(node,s);
   else write(node,s,sample(s,now));
  }
  if(pending.size&&frame===null)frame=requestAnimationFrame(tick);
 }
 function set(node,value,{key="",enabled=true,duration=300,property="width"}={}){
  const target=clamp(value),now=performance.now();
  let s=states.get(node);
  if(!s||s.key!==key||s.property!==property){
   if(s)pending.delete(node);
   s={key,property,target,value:NaN,from:target,start:now,duration:1};
   states.set(node,s);
   // Disable only CSS transitions on this fill, not its independent Aura/edge animations.
   node.style.setProperty("transition","none","important");
   snap(node,s);return;
  }
  if(!enabled||hidden(node)||!Number.isFinite(duration)||duration<=0){
   s.target=target;snap(node,s);return;
  }
  if(s.target===target)return;
  const from=s.value;
  Object.assign(s,{from,target,start:now,duration:Math.max(50,Math.min(600,duration))});
  write(node,s,from);
  pending.set(node,s);
  if(frame===null)frame=requestAnimationFrame(tick);
 }
 function finishWithin(root){if(!root)return;for(const [node,s] of pending)if(root===node||root.contains(node))snap(node,s);}
 document.addEventListener("visibilitychange",()=>{if(document.hidden)for(const [node,s] of pending)snap(node,s);});
 reduced.addEventListener?.("change",()=>{if(reduced.matches)for(const [node,s] of pending)snap(node,s);});
 return {set,finishWithin};
})();
