const hud=document.querySelector(".hud");
const MAX_ROWS=5,MAX_NAME=48;
const tiles=new Map();
const HEALTH_TEXT={dead:"☠",alive:"",unknown:""};
function opacity(v){const n=Number(v);return Number.isFinite(n)?Math.max(20,Math.min(100,n)):90;}
function healthOf(r){return r?.dead===true?"dead":r?.dead===false?"alive":"unknown";}
function rangeOf(r){return r?.position===true?"near":r?.position===false?"far":"unknown";}
function describe(name,health,range,res,distance){
 const h=health==="dead"?"recently observed dead":health==="alive"?"recently observed alive":"health unknown";
 const r=range==="near"?"inside estimated range":range==="far"?"outside estimated range":"range unknown";
 return name+": "+h+"; "+r+(distance===null?"":" · "+distance+" m")+". "+(res==="yes"?"Within estimated resurrection range; cooldown unknown.":res==="no"?"Outside resurrection range.":"Revival availability unknown.");
}
function put(node,value){if(node.textContent!==value)node.textContent=value;}
function createTile(){
 const tile=document.createElement("div"),name=document.createElement("span"),mark=document.createElement("span");
 tile.className="tile";tile.setAttribute("role","listitem");
 name.className="name";mark.className="mark";mark.setAttribute("aria-hidden","true");
 tile.append(name,mark);
 return {tile,name,mark};
}
function updateTile(t,row,native){
 const raw=typeof row?.name==="string"?row.name.trim():"";
 const name=raw?raw.slice(0,MAX_NAME):"Unknown";
 const health=healthOf(row),range=rangeOf(row);
 const res=row?.eligible===true?"yes":row?.eligible===false?"no":"unknown";
 const distance=Number.isFinite(row?.distance)&&row.distance>=0?Math.round(row.distance):null;
 const signature=distance+"|"+name+"|"+health+"|"+range+"|"+native+"|"+res+"|"+JSON.stringify(row.anchor);
 if(t.signature===signature)return;
 t.signature=signature;
 put(t.name,native?"":name);t.name.hidden=native;
 put(t.mark,native?(health==="dead"?(res==="yes"?"✚":res==="no"?"☠":"☠?"):range==="far"?"!":""):HEALTH_TEXT[health]);
 t.tile.classList.toggle("res-near",native&&health==="dead"&&res==="yes");
 t.tile.classList.toggle("dead-near",native&&health==="dead"&&res==="yes");
 if(native&&Array.isArray(row.anchor)){
  const [x,y,w,h]=row.anchor;t.tile.style.left=(x*100)+"%";t.tile.style.top=(y*100)+"%";t.tile.style.width=(w*100)+"%";t.tile.style.height=(h*100)+"%";t.tile.style.fontSize=(h*100)+"vh";
 }else{t.tile.style.left="";t.tile.style.top="";t.tile.style.width="";t.tile.style.height="";t.tile.style.fontSize="";}
 t.tile.classList.toggle("dead",health==="dead");
 t.tile.classList.toggle("alive",health==="alive");
 t.tile.classList.toggle("far",range==="far");
 t.tile.classList.toggle("near",range==="near");
 t.tile.classList.toggle("range-unknown",range==="unknown");
 const label=describe(name,health,range,res,distance);
 t.tile.dataset&&(t.tile.dataset.distance=native&&distance!==null?distance+"m":"");
 if(t.tile.title!==label)t.tile.title=label;
 if(t.tile.getAttribute("aria-label")!==label)t.tile.setAttribute("aria-label",label);
}
a2.on("widget",v=>{
 const rows=Array.isArray(v?.rows)?v.rows.slice(0,MAX_ROWS):[];
 const native=v?.mode==="native";hud.classList.toggle("native",native);hud.classList.toggle("testing",native&&v.test===true);hud.classList.toggle("simulated",native&&v.test===true&&v.simulated===true);
 const seen=new Set(),ordered=[];
 for(const row of rows){
  const key=typeof row?.name==="string"?row.name.trim().slice(0,MAX_NAME):"";
  if(!key||seen.has(key))continue;
  if(native&&(!Array.isArray(row.anchor)||row.anchor.length!==4||!row.anchor.every(n=>Number.isFinite(n)&&n>=0&&n<=1)||row.anchor[2]<=0||row.anchor[3]<=0||row.anchor[0]+row.anchor[2]>1||row.anchor[1]+row.anchor[3]>1||(v.test!==true&&row.dead!==true&&row.position!==false)))continue;
  seen.add(key);
  let t=tiles.get(key);
  if(!t){t=createTile();tiles.set(key,t);}
  updateTile(t,row,native);
  ordered.push(t.tile);
 }
 for(const [key,t] of tiles){if(!seen.has(key)){t.tile.remove();tiles.delete(key);}}
 const current=Array.from(hud.children);
 if(ordered.length!==current.length||ordered.some((node,i)=>node!==current[i]))hud.append(...ordered);
 const alpha=String(opacity(v?.opacity)/100);
 if(hud.style.opacity!==alpha)hud.style.opacity=alpha;
 if(hud.hidden!==(ordered.length===0))hud.hidden=ordered.length===0;
});
