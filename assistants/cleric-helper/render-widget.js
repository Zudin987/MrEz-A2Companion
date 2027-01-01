let resizing=null;
const hud=document.querySelector(".hud"),MAX_ROWS=4,MAX_NAME=48,tiles=new Map();
const HEALTH_TEXT={dead:"☠",alive:"",unknown:"?"};
function opacity(v){const n=Number(v);return Number.isFinite(n)?Math.max(20,Math.min(100,n)):90;}
function healthOf(r){return r?.dead===true?"dead":r?.dead===false?"alive":"unknown";}
function rangeOf(r){return r?.position===true?"near":r?.position===false?"far":"unknown";}
function put(n,v){if(n.textContent!==v)n.textContent=v;}
function createTile(){const tile=document.createElement("div"),rail=document.createElement("span"),name=document.createElement("span"),status=document.createElement("span"),mark=document.createElement("span");tile.className="tile";tile.setAttribute("role","listitem");rail.className="rail";name.className="name";status.className="status";mark.className="mark";mark.setAttribute("aria-hidden","true");tile.append(rail,name,status,mark);return{tile,name,status,mark};}
const jewels=new Set("templar sorcerer gladiator cleric assassin ranger spiritmaster chanter brawler".split(" "));
const aliases={fighter:"brawler",elementalist:"spiritmaster",guardian:"templar",warrior:"gladiator",swordman:"gladiator",swordsman:"gladiator"};
function updateTile(t,r){const raw=typeof r?.name==="string"?r.name.trim():"",name=raw?raw.slice(0,MAX_NAME):"Unknown",health=healthOf(r),range=rangeOf(r),distance=Number.isFinite(r?.distance)&&r.distance>=0?Math.round(r.distance):null,heal=health==='alive'&&r?.heal===true,blink=heal&&r?.healBlink===true,job=String(r?.job||"").toLowerCase(),icon=aliases[job]||job,signature=[job,name,health,range,distance,heal,blink].join("|");if(t.signature===signature)return;t.signature=signature;
 const crest=t.tile.children[0];
 crest.style.backgroundImage=jewels.has(icon)?'url("assets/'+icon+'.png")':"";
 put(crest,jewels.has(icon)?"":"✧");
 crest.setAttribute("aria-hidden","true");
 put(t.name,name);put(t.status,health==="dead"?(range==="near"?"DEAD · NEARBY":range==="far"?"DEAD · FAR":"DEAD · RANGE ?"):health==="unknown"?(range==="near"?"HP UNKNOWN · NEARBY":range==="far"?"HP UNKNOWN · OUT OF RANGE":"HP UNKNOWN · RANGE ?"):heal?(range==="far"?"HEAL · FAR":range==="unknown"?"HEAL · RANGE ?":"HEAL"):range==="far"?"OUT OF RANGE":range==="unknown"?"RANGE UNKNOWN":"ALIVE · NEARBY");put(t.mark,heal?'✚':HEALTH_TEXT[health]);t.tile.classList.toggle('heal',heal);t.tile.classList.toggle('heal-blink',blink);t.tile.dataset.state=health==="dead"?"dead":heal?"heal":health==="unknown"||range==="unknown"?"unknown":range==="far"?"far":"alive";t.tile.classList.toggle("dead",health==="dead");t.tile.classList.toggle("alive",health==="alive");t.tile.classList.toggle("far",range==="far");t.tile.classList.toggle("near",range==="near");t.tile.classList.toggle("unknown",health==="unknown"||range==="unknown");const hpLabel=health==="unknown"?"HP unknown":health==="dead"?"dead":"alive",rangeLabel=range==="unknown"?"range unknown":range==="near"?"estimated nearby":"estimated out of range";const label=name+": "+hpLabel+"; "+rangeLabel+(distance===null?"":" · "+distance+" m")+". Revival availability is not confirmed.";if(t.tile.title!==label)t.tile.title=label;if(t.tile.getAttribute("aria-label")!==label)t.tile.setAttribute("aria-label",label);}
a2.on("widget",v=>{const rows=Array.isArray(v?.rows)?v.rows.slice(0,MAX_ROWS):[],seen=new Set(),ordered=[];for(const r of rows){const key=typeof r?.name==="string"?r.name.trim().slice(0,MAX_NAME):"";if(!key||seen.has(key))continue;seen.add(key);let t=tiles.get(key);if(!t){t=createTile();tiles.set(key,t);}updateTile(t,r);ordered.push(t.tile);}for(const[k,t]of tiles)if(!seen.has(k)){t.tile.remove();tiles.delete(k);}const current=Array.from(hud.children);if(ordered.length!==current.length||ordered.some((n,i)=>n!==current[i]))hud.append(...ordered);if(!resizing)hud.style.fontSize=(14*(v?.scale||100)/100)+"px";
 hud.style.gap=(v?.gap||8)+"px";
 hud.style.setProperty?.("--glass",String((v?.glass??65)/100));
 hud.style.opacity=String(opacity(v?.opacity)/100);hud.hidden=ordered.length===0;});
a2.on("locked",locked=>{
 hud.classList.toggle("locked",locked===true);
 if(locked)resizing=null;
});
hud.addEventListener?.("pointerdown",event=>{
 const card=hud.lastElementChild;
 if(!card||event.button!==0||hud.classList.contains("locked")||Math.abs(card.getBoundingClientRect().right-event.clientX)>11)return;
 event.stopImmediatePropagation();
 hud.setPointerCapture(event.pointerId);
 resizing={x:event.screenX,width:card.getBoundingClientRect().width,count:tiles.size,id:event.pointerId};
});
hud.addEventListener?.("pointermove",event=>{
 if(!resizing||event.pointerId!==resizing.id)return;
 event.stopImmediatePropagation();
 const width=resizing.width+(event.screenX-resizing.x)/resizing.count;
 const scale=Math.max(50,Math.min(150,Math.round(width/7)*5));
 if(scale!==resizing.scale){
  resizing.scale=scale;
  hud.style.fontSize=14*scale/100+"px";
 }
});
hud.addEventListener?.("pointerup",event=>{
 if(event.pointerId!==resizing?.id)return;
 const scale=resizing?.scale;
 resizing=null;
 if(scale)a2.widget.post({cardScale:scale}).catch(()=>{});
});
hud.addEventListener?.("lostpointercapture",()=>{resizing=null;});
