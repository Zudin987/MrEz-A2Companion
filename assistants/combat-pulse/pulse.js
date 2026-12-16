/* Shared deterministic appearance and bounded hit model; no capture or storage. */
(function(root){
"use strict";
const motions=["Rise","Arc","Drift","Wave","Sticky","Scatter","Stream","Cascade","Impact"];
const effects=["Clean","Brush Stroke","Fire","Water","Lightning","Crystal","Holy Light","Shadow","Shockwave","Wind"];
const layouts=["Central","Left Wing","Right Wing","Dual Wing","Wide Scatter","Vertical Lane","Horizontal","Arc Halo","Custom Region"];
const fonts={"Modern":"Segoe UI, sans-serif","Classic RPG":"Georgia, serif","Action":"Impact, sans-serif","Elegant":"Georgia, serif","Technical":"Consolas, monospace","Heavy":"Arial Black, sans-serif"};
const tiers=["Minor","Normal","Strong","Heavy","Exceptional"];
const base={preset:"Signature",scale:100,iconScale:100,iconSide:"Left",iconShape:"Rounded",iconBorder:true,iconOpacity:100,iconGap:6,font:"Modern",weight:700,italic:false,spacing:0,outline:2,shadow:2,opacity:100,normalColor:"#e9edf5",criticalColor:"#ffcf87",strongColor:"#bcd9f6",heavyColor:"#ffe0a6",format:"Full",precision:1,separator:true,criticalMark:true,skillName:false,motion:"Rise",heavyMotion:"Impact",effect:"Brush Stroke",effectIntensity:60,speed:100,distance:100,fadeIn:12,fadeOut:30,hold:35,layout:"Central",regionWidth:100,regionHeight:100,gap:8,maxVisible:12,group:"Combined",groupMs:100,minDamage:1,critOnly:false,heavyOnly:false,dot:true,summon:true,healing:false,incoming:false,exclude:"",adaptive:true,thresholds:[5000,25000,60000,120000],tierScale:[75,100,115,140,170],tierIcon:[80,100,110,125,140],tierLife:[700,1000,1200,1500,1800],tierEffect:[false,false,false,true,true],reducedMotion:false,overlay:true,lock:true,customPresets:{}};
const presets={
Signature:{},Precision:{motion:"Stream",heavyMotion:"Sticky",effect:"Clean",scale:85,layout:"Vertical Lane",format:"Compact"},
"Classic RPG":{font:"Classic RPG",motion:"Rise",heavyMotion:"Rise",effect:"Clean",criticalColor:"#ffdd73"},
Overdrive:{motion:"Scatter",heavyMotion:"Impact",group:"Accumulating",effect:"Shockwave",effectIntensity:85},
Inkblade:{font:"Action",italic:true,motion:"Drift",heavyMotion:"Impact",effect:"Brush Stroke",effectIntensity:85},
Phantom:{scale:75,opacity:75,effect:"Clean",motion:"Drift",heavyMotion:"Sticky",maxVisible:7},
Resonance:{motion:"Arc",heavyMotion:"Sticky",effect:"Shockwave",group:"Accumulating",heavyColor:"#a8d8fa"},
Divinity:{layout:"Dual Wing",healing:true,effect:"Holy Light",heavyColor:"#f6e4a6",motion:"Rise"},
Ember:{effect:"Fire",heavyColor:"#ffa76e",heavyMotion:"Impact",italic:true},
Tempest:{effect:"Water",motion:"Wave",heavyMotion:"Arc",heavyColor:"#a7d8e8"}};
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
function normalize(value={}){
 const out=structuredClone(base);
 for(const k of Object.keys(base)){
  const v=value?.[k],d=base[k];
  if(typeof d==="boolean"&&typeof v==="boolean")out[k]=v;
  else if(typeof d==="number"&&Number.isFinite(v))out[k]=v;
  else if(typeof d==="string"&&typeof v==="string")out[k]=v.slice(0,300);
  else if(Array.isArray(d)&&Array.isArray(v)&&v.length===d.length&&v.every((n,i)=>typeof n===typeof d[i]&&(typeof n!=="number"||Number.isFinite(n))))out[k]=v.slice();
 }
 const limits={scale:[50,200],iconScale:[60,140],iconOpacity:[20,100],iconGap:[0,20],weight:[400,900],spacing:[-1,4],outline:[0,4],shadow:[0,5],opacity:[20,100],precision:[0,3],effectIntensity:[0,100],speed:[50,180],distance:[25,180],fadeIn:[0,30],fadeOut:[10,70],hold:[0,60],regionWidth:[30,100],regionHeight:[30,100],gap:[0,30],maxVisible:[3,24],groupMs:[30,300],minDamage:[1,1e9]};
 for(const [k,[a,b]] of Object.entries(limits))out[k]=clamp(out[k],a,b);
 for(const [k,opts] of Object.entries({motion:motions,heavyMotion:motions,effect:effects,layout:layouts,font:Object.keys(fonts),iconSide:["Left","Right"],iconShape:["Rounded","Square","Circle"],format:["Full","Compact","Precise"],group:["Individual","Combined","Accumulating","Largest hit"]}))if(!opts.includes(out[k]))out[k]=base[k];
 for(const k of ["normalColor","criticalColor","strongColor","heavyColor"])if(!/^#[0-9a-f]{6}$/i.test(out[k]))out[k]=base[k];
 out.thresholds=out.thresholds.map(n=>clamp(n,1,1e12)).sort((a,b)=>a-b);
 out.tierScale=out.tierScale.map(n=>clamp(n,50,250));out.tierIcon=out.tierIcon.map(n=>clamp(n,50,180));out.tierLife=out.tierLife.map(n=>clamp(n,300,3000));
 return out;
}
function preset(name){return normalize({...base,...presets[name],preset:name});}
function amountText(n,p){if(p.format!=="Full"&&Math.abs(n)>=1000){const u=Math.abs(n)>=1e9?[1e9,"B"]:Math.abs(n)>=1e6?[1e6,"M"]:[1e3,"K"];return (n/u[0]).toFixed(p.format==="Precise"?Math.max(2,p.precision):p.precision)+u[1];}return p.separator?Math.round(n).toLocaleString("en-US"):String(Math.round(n));}
class Impact{
 constructor(){this.samples=[];this.thresholds=null;this.last=0;}
 classify(n,p,learn=true,now=Date.now()){
  const limits=p.adaptive&&this.thresholds?this.thresholds:p.thresholds;
  const tier=limits.reduce((t,v)=>t+(n>=v?1:0),0);
  if(learn&&p.adaptive&&Number.isFinite(n)&&n>0){this.samples.push(n);if(this.samples.length>256)this.samples.shift();if(this.samples.length>=32&&now-this.last>10000){const s=this.samples.slice().sort((a,b)=>a-b);this.thresholds=[.15,.45,.75,.95].map(q=>s[Math.floor((s.length-1)*q)]).map((v,i)=>v*(1+i*.00001));this.last=now;}}
  return tier;
 }
}
function valid(h){return h&&Number.isFinite(h.amount)&&h.amount>0&&Number.isSafeInteger(h.skill)&&h.skill>=0&&Number.isFinite(h.at);}
function accepted(h,p){return valid(h)&&h.amount>=p.minDamage&&(!p.critOnly||h.crit)&&(!h.dot||p.dot)&&(!h.summon||p.summon)&&(h.kind!=="heal"||p.healing)&&(h.kind!=="incoming"||p.incoming)&&!p.exclude.split(/[,\s]+/).includes(String(h.skill));}
class HitBuffer{
 constructor(){this.pending=new Map();}
 push(h,p,now=Date.now()){
  if(!accepted(h,p))return [];
  if(p.group==="Individual")return [{...h,count:1}];
  const key=[h.skill,h.target,h.kind||"damage",!!h.dot].join(":");
  const current=this.pending.get(key);let ready=[];
  if(current&&(now-current.opened>=p.groupMs||Math.abs(h.at-current.hit.at)>=p.groupMs)){if(p.group!=="Accumulating")ready.push(current.hit);this.pending.delete(key);}
  const prev=this.pending.get(key);
  if(prev){prev.hit.amount=p.group==="Largest hit"?Math.max(prev.hit.amount,h.amount):prev.hit.amount+h.amount;prev.hit.count++;prev.hit.crit=prev.hit.crit||h.crit;}
  else{if(this.pending.size>=64){const oldest=this.pending.keys().next().value;if(p.group!=="Accumulating")ready.push(this.pending.get(oldest).hit);this.pending.delete(oldest);}this.pending.set(key,{opened:now,hit:{...h,count:1,accKey:key+":"+now+":"+h.at}});}
  if(p.group==="Accumulating")ready.push({...this.pending.get(key).hit});
  return ready;
 }
 flush(p,now=Date.now()){const out=[];for(const [k,v] of this.pending)if(now-v.opened>=p.groupMs){if(p.group!=="Accumulating")out.push(v.hit);this.pending.delete(k);}return out;}
 clear(){this.pending.clear();}
}
function renderer(stage,resolveIcon){
 const active=[];let seq=0;const impact=new Impact();
 function clear(){for(const h of active)h.el.remove();active.length=0;}
 function remove(entry){const i=active.indexOf(entry);if(i>=0)active.splice(i,1);entry.el.remove();}
 function hit(h,p){
  if(!accepted(h,p))return;
  const tier=impact.classify(h.amount,p,!h.dot&&h.kind!=="heal"&&h.kind!=="incoming");
  if(p.heavyOnly&&tier<3)return;
  if(p.group==="Accumulating"&&h.accKey){const existing=active.find(a=>a.accKey===h.accKey);if(existing){if(existing.tier===tier&&existing.crit===!!h.crit){existing.num.textContent=(h.kind==="heal"?"+":h.kind==="incoming"?"−":"")+amountText(h.amount,p)+(h.crit&&p.criticalMark?"!":"")+(h.count>1?" ×"+h.count:"");return;}remove(existing);}}
  while(active.length>=p.maxVisible){let victim=active.reduce((a,b)=>b.tier<a.tier?b:a);if(victim.tier>tier)return;remove(victim);}
  const el=document.createElement("div"),icon=document.createElement("span"),num=document.createElement("span");
  el.className="pulse-hit";icon.className="pulse-icon";num.className="pulse-number";
  const size=24*p.scale/100*p.tierScale[tier]/100,ic=26*p.iconScale/100*p.tierIcon[tier]/100;
  const color=h.kind==="heal"?"#8ce0b6":h.kind==="incoming"?"#ff9292":h.crit?p.criticalColor:tier>=3?p.heavyColor:tier===2?p.strongColor:p.normalColor;
  const motion=p.reducedMotion?"Sticky":tier>=3?p.heavyMotion:p.motion;
  const w=stage.clientWidth||480,hh=stage.clientHeight||280;
  const col=seq++%5,dir=col-2,side=p.layout==="Left Wing"?-1:p.layout==="Right Wing"?1:p.layout==="Dual Wing"?(h.kind==="heal"?1:-1):0;
  let x=w*(.5+side*.25)+dir*w*.06*p.regionWidth/100,y=hh*(.62+(col%3)*.09)*p.regionHeight/100+hh*(1-p.regionHeight/100)*.5;
  if(p.layout==="Vertical Lane"){x=w*.74;y=hh*.75;}if(p.layout==="Horizontal")y=hh*.45;if(p.layout==="Arc Halo"){x=w*(.5+dir*.13);y=hh*(.65-Math.abs(dir)*.1);}if(p.layout==="Wide Scatter")x=w*(.5+dir*.16);
  const estWidth=ic+size*String(Math.round(h.amount)).length*.67+p.iconGap+12;
  const half=Math.min(w/2,estWidth/2);
  x=clamp(x,half,Math.max(half,w-half));
  const life=p.tierLife[tier]/(p.speed/100),travel=Math.min(hh*.5,100*p.distance/100),slotHeight=Math.max(size,ic)+p.gap;
  const taken=active.map(a=>({x:a.x,y:a.y,width:a.width,height:a.height}));
  const fits=(xx,yy)=>taken.every(a=>Math.abs(a.x-xx)>(a.width+estWidth)/2+p.gap||Math.abs(a.y-yy)>(a.height+slotHeight)/2);
  let found=false;for(let row=0;row<6;row++){const yy=clamp(y-row*slotHeight,slotHeight/2,hh-slotHeight/2);if(fits(x,yy)){y=yy;found=true;break;}}
  if(!found&&tier<3)return;
  if(!found){const victim=active.find(a=>a.tier<tier);if(victim)remove(victim);else return;}
  el.style.cssText="left:"+x+"px;top:"+y+"px;font-size:"+size+"px;color:"+color+";font-family:"+fonts[p.font]+";font-weight:"+Math.min(900,p.weight+(tier>=3?100:0))+";font-style:"+(p.italic?"italic":"normal")+";letter-spacing:"+p.spacing+"px;gap:"+p.iconGap+"px;--ic:"+ic+"px;--outline:"+p.outline+"px;--shadow:"+p.shadow+"px;--effect:"+p.effectIntensity/100+";z-index:"+(tier+1);
  icon.style.cssText="opacity:"+p.iconOpacity/100+";border-radius:"+(p.iconShape==="Circle"?"50%":p.iconShape==="Rounded"?"5px":"0")+";border:"+(p.iconBorder?"1px solid currentColor":"none");
  const url=resolveIcon?.(h.skill,h.name);if(url){const img=document.createElement("img");img.src=url;img.alt="";img.onerror=()=>{img.remove();icon.textContent="•";};icon.append(img);}else icon.textContent="•";
  num.textContent=(h.kind==="heal"?"+":h.kind==="incoming"?"−":"")+amountText(h.amount,p)+(h.crit&&p.criticalMark?"!":"")+(h.count>1?" ×"+h.count:"");
  if(p.tierEffect[tier]&&p.effect!=="Clean"&&!p.reducedMotion){const fx=document.createElement("i");fx.className="pulse-fx";fx.dataset.effect=p.effect;el.append(fx);}
  el.append(...(p.iconSide==="Left"?[icon,num]:[num,icon]));if(p.skillName&&h.name){const label=document.createElement("small");label.textContent=h.name;el.append(label);}
  stage.append(el);
  const item={el,num,tier,crit:!!h.crit,accKey:h.accKey,x,y,width:estWidth,height:slotHeight};active.push(item);
  const dx=dir*35*p.distance/100,dy=-travel,peak=tier>=3?1.14:1.03;
  let endX=0,endY=dy,midX=0,midY=dy*.5;
  if(motion==="Drift"||motion==="Scatter"||motion==="Arc"){endX=dx;midX=dx*.5;}if(motion==="Arc")midY=dy*1.2;if(motion==="Wave"){midX=28;endX=-15;}if(motion==="Cascade"){endY=travel;midY=travel*.5;}if(motion==="Sticky"||motion==="Impact"){midY=0;endY=p.reducedMotion?0:dy*.35;}
  const opacity=p.opacity/100,hold=clamp(1-p.fadeOut/100,.3,.9);
  const frames=[{offset:0,opacity:0,transform:"translate(-50%,-50%) scale(.75)"},{offset:Math.max(.01,p.fadeIn/100),opacity,transform:"translate(-50%,-50%) scale("+peak+")"},{offset:Math.max(.31,Math.min(.65,p.hold/100+.25)),opacity,transform:"translate(calc(-50% + "+midX+"px),calc(-50% + "+midY+"px))"},{offset:1,opacity:0,transform:"translate(calc(-50% + "+endX+"px),calc(-50% + "+endY+"px)) scale(.95)"}];
  const anim=el.animate(frames,{duration:life,easing:"ease-out",fill:"both"});anim.onfinish=()=>remove(item);anim.oncancel=()=>remove(item);
 }
 return {hit,clear,active:()=>active.length};
}
const api={base,presets,motions,effects,layouts,fonts,tiers,normalize,preset,amountText,Impact,HitBuffer,accepted,renderer};
if(typeof module!=="undefined")module.exports=api;else root.CombatPulse=api;
})(globalThis);
