let previous="",collapsed=false,current=null,grip=null,drag=null,meterLocked=false,wallpaperRequest=null;
const root=document.getElementById("meter");
document.documentElement.classList.add("meter-overlay-document");
const detailWindow=a2.widget.name==="player-details";
if(detailWindow){root.className="hud detail-window analysis";root.setAttribute("aria-label","Player combat details");a2.on("widget",data=>{if(!data?.detail)return;root.hidden=false;const same=root.dataset.actor===String(data.detail.id)&&root.dataset.fight===String(data.view?.id);if(!same){delete root.dataset.actor;root.dataset.fight=String(data.view?.id);}if(!same||!root.contains(document.activeElement))MeterDetails.render(root,data.detail,data.view,()=>a2.widget.post({action:"close-details"}).catch(()=>{}));});root.addEventListener("pointerdown",e=>{if(e.target.closest("button,input,select,option"))e.stopPropagation();});root.addEventListener("dblclick",e=>{if(e.target.closest("button,input,select,option"))e.stopPropagation();});}
else {
function paint(){if(!current)return;root.hidden=false;
 const standby=current.standby;
 root.classList.toggle("is-standby",!!standby);
 root.classList.toggle("collapsed",!standby&&collapsed);
 const prefs={...current.prefs,...(drag?{width:drag.width}:{})};
 if(standby){
  StandbyCard.render(root,standby,prefs,()=>{if(!meterLocked&&!prefs.lock)void a2.widget.post({action:"settings"}).catch(()=>{});});
  const revision=current.wallpaperRevision||0;
  if(revision!==wallpaperRequest){
   wallpaperRequest=revision;
   StandbyCard.setWallpaper(root,null);
   if(revision)void a2.widget.post({action:"standby-wallpaper",revision}).catch(()=>{if(wallpaperRequest===revision)wallpaperRequest=null;});
  }
 }else MeterRender.render(root,current.view,prefs,r=>{if(!meterLocked&&!prefs.lock)a2.widget.post({action:"details",id:r.id}).catch(()=>{});},(action,value)=>{
  if(action==="collapse"){collapsed=!collapsed;MeterRender.collapse(root,collapsed);return;}
  a2.widget.post({action,value}).catch(()=>{});
 });
 if(!grip){grip=document.createElement("span");grip.className="meter-resize";grip.title="Drag to resize overlay";root.append(grip);
  grip.addEventListener("pointerdown",e=>{if(e.button!==0||meterLocked||current.prefs?.lock)return;e.stopPropagation();e.preventDefault();const width=Math.max(320,Math.min(640,Number(current.prefs?.width)||398));drag={x:e.screenX,start:width,width,id:e.pointerId};grip.setPointerCapture(e.pointerId);});
  grip.addEventListener("pointermove",e=>{if(!drag||e.pointerId!==drag.id)return;e.stopPropagation();const scale=(Number(current.prefs?.scale)||100)/100;drag.width=Math.max(320,Math.min(640,Math.round(drag.start+(e.screenX-drag.x)/scale)));root.style.setProperty("--width",drag.width+"px");root.classList.toggle("narrow",drag.width<=352);root.classList.toggle("hide-now",current.prefs?.historyView===true||current.prefs?.showNow===false||drag.width<365);root.classList.toggle("hide-damage",current.prefs?.showDamage!==true||drag.width<470||current.prefs?.metric==="damage");});
  const finish=e=>{if(!drag||e.pointerId!==drag.id)return;e.stopPropagation();const width=drag.width;drag=null;current={...current,prefs:{...current.prefs,width}};paint();a2.widget.post({action:"resize",width}).catch(()=>{});};grip.addEventListener("pointerup",finish);grip.addEventListener("pointercancel",finish);
 }
}
a2.on("locked",v=>{meterLocked=v===true;if(meterLocked)drag=null;});
a2.on("widget",data=>{
 if(!data)return;
 if(Object.hasOwn(data,"standbyWallpaper")){
  if(data.revision===wallpaperRequest)StandbyCard.setWallpaper(root,data.standbyWallpaper);
  return;
 }
 const sig=JSON.stringify(data);
 if(sig===previous&&!(data.standby&&wallpaperRequest===null))return;
 previous=sig;current=data;paint();
});

}
