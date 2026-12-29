// One composition within the meter window. No extra native windows, clocks or capture.
const CombatAccessories=(()=>{
 const states=new WeakMap();
 function el(tag,cls,value){const n=document.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=value;return n;}
 function put(n,v){v=String(v);if(n.textContent!==v)n.textContent=v;}
 function create(root){
  const bosses=el("section","combat-boss-stack");bosses.setAttribute("aria-label","Nearby boss health");bosses.hidden=true;
  const pvp=el("section","combat-kda");pvp.setAttribute("aria-label","PvP session");pvp.hidden=true;
  const head=el("div","combat-kda-head"),label=el("strong","","PvP session");
  const close=MeterRender.action("hide","Collapse PvP counter",()=>{});close.className="combat-kda-close";close.title="Collapse PvP counter (recording continues)";
  for(const event of ["pointerdown","dblclick"])close.addEventListener(event,e=>e.stopPropagation());
  head.append(label,close);
  const grid=el("div","combat-kda-grid"),counts={};
  for(const [key,title] of [["kill","Kills"],["death","Deaths"],["assist","Est. assists"]]){
   const item=el("div","combat-kda-stat "+key),count=el("strong","","0"),total=el("small","","0 total");
   item.append(el("span","",title),count,total);grid.append(item);counts[key]={count,total};
  }
  pvp.append(head,grid);root.append(bosses,pvp);
  const s={bosses,pvp,label,close,counts,rows:[],onClose:null};close.onclick=()=>s.onClose?.();
  states.set(root,s);return s;
 }
 function createBoss(){
  const card=el("article","combat-boss-card"),head=el("div","combat-boss-head"),identity=el("div","combat-boss-identity");
  const name=el("strong","combat-boss-name"),status=el("small","combat-boss-status"),value=el("strong","combat-boss-value");
  identity.append(name);head.append(identity,value);
  const track=el("div","combat-boss-track"),fill=el("span","combat-boss-fill");track.setAttribute("role","progressbar");track.setAttribute("aria-valuemin","0");track.setAttribute("aria-valuemax","100");track.append(fill);
  const meta=el("div","combat-boss-meta"),age=el("span",""),eta=el("span","");meta.append(status,age,eta);card.append(head,track,meta);
  return {card,name,status,value,track,fill,age,eta};
 }
 function render(root,data,prefs={},close){
  const s=states.get(root)||create(root),standby=!!data.standby;
  const rows=Array.isArray(data.accessories?.bosses)?data.accessories.bosses.slice(0,4):[];
  const pvp=standby?data.standby?.pvp:data.accessories?.pvp;
  const parent=standby?root.querySelector(".standby-card")||root:root;
  if(s.bosses.parentNode!==parent||parent.firstElementChild!==s.bosses)parent.prepend(s.bosses);
  s.bosses.hidden=rows.length===0;
  while(s.rows.length<rows.length){const r=createBoss();s.rows.push(r);s.bosses.append(r.card);}
  while(s.rows.length>rows.length){const n=s.rows.pop();BarMotion.finishWithin(n.card);n.card.remove();}
  for(let i=0;i<rows.length;i++){
   const r=rows[i],n=s.rows[i],percent=Math.max(0,Math.min(100,Number(r.percent)||0));
   n.card.dataset.stale=r.stale?"true":"false";n.card.dataset.health=percent<=25?"low":percent<=50?"mid":"high";
   put(n.name,r.name);n.name.title=r.name;put(n.value,percent.toFixed(1)+"%");
   put(n.status,r.stale?"Last known HP":r.confirmed?"Engaged boss":"Nearby boss HP");n.track.setAttribute("aria-label",r.name+" health");n.track.setAttribute("aria-valuenow",String(percent));BarMotion.set(n.fill,percent/100,{key:String(r.entity??r.name),enabled:prefs.motion!==false&&prefs.animation!=="instant"&&!r.stale&&percent>0&&data.view?.memoryPressure!==true,duration:Math.min(320,MeterLogic.motionDuration(240,prefs))});
   put(n.age,r.age==null?"Update age unknown":Math.floor(r.age/1000)+"s ago");
   n.eta.hidden=r.stale||!Number.isFinite(r.eta);put(n.eta,n.eta.hidden?"":"Est. defeat "+MeterLogic.elapsed(r.eta));
  }
  // Standby already contains a KDA card; reuse it rather than rendering twice.
  s.pvp.hidden=standby||!pvp;s.onClose=close;
  if(!s.pvp.hidden){
   const footer=root.lastElementChild?.classList.contains("now-playing")?root.lastElementChild:null;
   if(footer?s.pvp.nextElementSibling!==footer:root.lastElementChild!==s.pvp)root.insertBefore(s.pvp,footer);
   put(s.label,"PvP session · "+(pvp.location||"Abyss"));s.close.hidden=prefs.lock===true||!close;
   for(const [k,n] of Object.entries(s.counts)){put(n.count,Number(pvp.counts?.[k]||0).toLocaleString());put(n.total,Number(pvp.total?.[k]||0).toLocaleString()+" total");}
  }
  root.classList.toggle("has-combat-accessories",rows.length>0||!!pvp);
  // Only suppress the original HP strip when the observed entity is a verified match.
  root.classList.toggle("has-matched-objective",!standby&&Number.isSafeInteger(data.view?.target)&&rows.some(r=>!r.stale&&r.entity===data.view.target));
 }
 return {render};
})();
