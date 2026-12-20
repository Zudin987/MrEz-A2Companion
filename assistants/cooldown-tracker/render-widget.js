const hud=document.querySelector(".hud"),rows=document.getElementById("rows"),notice=document.querySelector(".notice"),title=document.getElementById("tracker-title"),count=document.getElementById("tracker-count");
const comboEls=new Map();
const entries=[],put=(el,value)=>{value=String(value);if(el.textContent!==value)el.textContent=value};
function sec(value){return Math.ceil(value/1000)+"s";}
a2.on("widget",view=>{
 if(view&&Array.isArray(view.combos)){
  hud.hidden=false;hud.dataset.combo="true";hud.dataset.layout="list";hud.style.opacity=String(Math.max(.3,Math.min(1,Number(view.opacity)/100||.9)));notice.hidden=true;
  if(entries.length){rows.replaceChildren();entries.length=0;}
  rows.classList.add("combo-hud");hud.dataset.grouped=String(view.combos.length>1);const kept=new Set();
  for(const c of view.combos.slice(0,16)){kept.add(c.id);let e=comboEls.get(c.id);if(!e){
   const tile=document.createElement("div"),icon=document.createElement("span"),desc=document.createElement("div"),name=document.createElement("strong"),meta=document.createElement("small"),out=document.createElement("output");tile.className="combo-tile";icon.className="combo-medallion";desc.append(name,meta);tile.append(icon,desc,out);e={tile,icon,name,meta,out};comboEls.set(c.id,e);rows.append(tile);
  }e.tile.dataset.state=c.state;e.tile.dataset.animation=c.animation;e.tile.dataset.estimated=String(c.estimated);put(e.icon,({burst:"ϟ",heal:"+",shield:"◆",star:"✦"})[c.icon]||"✦");put(e.name,c.name);put(e.meta,c.met+"/"+c.total+" conditions"+(c.estimated?" · Estimated":""));put(e.out,c.state==="ready"?(c.estimated?"EST. READY":"READY"):Math.ceil(c.remaining/1000)+"s");}
  for(const [id,e] of comboEls)if(!kept.has(id)){e.tile.remove();comboEls.delete(id);}return;
 }
 if(comboEls.size){for(const e of comboEls.values())e.tile.remove();comboEls.clear();}hud.dataset.combo="false";rows.classList.remove("combo-hud");
 if(!view||!Array.isArray(view.rows)){hud.hidden=true;return}
 hud.hidden=false;hud.dataset.layout=view.layout==="tiles"?"tiles":"list";put(title,view.title||"Skill cooldowns");hud.style.opacity=String(Math.max(.3,Math.min(1,Number(view.opacity)/100||.9)));
 const data=view.rows.slice(0,8);put(count,data.length?data.length+" tracked":"");
 while(entries.length>data.length)entries.pop().row.remove();
 while(entries.length<data.length){const row=document.createElement("div"),dot=document.createElement("i"),name=document.createElement("span"),out=document.createElement("output"),pips=document.createElement("span"),time=document.createElement("span"),estimate=document.createElement("small");row.className="skill";dot.className="skill-dot";name.className="skill-name";pips.className="charge-pips";estimate.className="skill-est";estimate.textContent="Est.";estimate.title="Estimated from observed game events, not confirmed by the server";out.append(pips,time,estimate);row.append(dot,name,out);rows.append(row);entries.push({row,dot,name,time,pips,estimate});}
 for(let i=0;i<data.length;i++){const r=data[i],e=entries[i];let t=String(r.time??"Unknown"),state="running";const est=r.estimated===true||t.startsWith("~")||t.endsWith(" · Est.");t=t.replace(/^~/,"").replace(/ · Est\.$/,"");let charges=Number.isSafeInteger(r.charges)?r.charges:null,max=Number.isSafeInteger(r.max)?r.max:null;
  if(r.pending){state="inactive";t="Waiting";}
  else if(r.kind==="charge"){state=charges>0?"ready":charges===0?"running":"inactive";t=charges===null?"Unknown":(max?charges+"/"+max:String(charges))+(r.next>0?" · "+sec(r.next):charges>0?" · Ready":" · Waiting");}
  else if(r.kind==="buff"){state=r.known?"active":"inactive";t=r.known&&Number.isFinite(r.remaining)?sec(r.remaining)+(r.stacks>1?" · "+r.stacks+" stacks":""):"Inactive";}
  else if(t==="Ready"||t.endsWith(" · Ready"))state="ready";else if(t==="Unknown"||t==="Inactive")state="inactive";
  const show=max!==null&&max>0&&max<=8&&charges!==null;e.pips.hidden=!show;const sig=show?max+":"+charges+":"+est:"";if(e.pips.dataset.sig!==sig){e.pips.dataset.sig=sig;e.pips.replaceChildren();if(show)for(let j=0;j<max;j++){const p=document.createElement("i");p.className=j<charges?(est?"filled estimated":"filled"):"";e.pips.append(p);}}e.pips.setAttribute("aria-hidden","true");e.estimate.hidden=!est;CombatIcons.paint(e.dot,r.id,r.kind==="buff"?"effect":"skill");put(e.name,r.name??"");e.name.title=e.name.textContent;put(e.time,t);e.row.dataset.state=state;}
 put(notice,view.notice||"");notice.hidden=!view.notice;
});

