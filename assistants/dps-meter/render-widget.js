let previous="",collapsed=false,current=null,grip=null,drag=null,meterLocked=false,wallpaperRequest=null;
const root=document.getElementById("meter");
document.documentElement.classList.add("meter-overlay-document");
const detailWindow=a2.widget.name==="player-details";
if(detailWindow){root.className="hud detail-window analysis";root.setAttribute("aria-label","Player combat details");let resize=null,width=500,locked=false;const grip=document.createElement("span");grip.className="detail-resize";grip.setAttribute("role","button");grip.tabIndex=0;grip.setAttribute("aria-label","Resize details width");grip.title="Drag or use arrow keys to resize";const setWidth=x=>{width=Math.max(380,Math.min(720,Math.round(x)));root.style.setProperty("--detail-width",width+"px");};grip.addEventListener("pointerdown",e=>{if(locked||e.button!==0)return;e.stopPropagation();e.preventDefault();resize={id:e.pointerId,x:e.screenX,width};grip.setPointerCapture(e.pointerId);});grip.addEventListener("pointermove",e=>{if(resize?.id===e.pointerId)setWidth(resize.width+e.screenX-resize.x);});for(const type of ["pointerup","pointercancel"])grip.addEventListener(type,()=>resize=null);grip.onkeydown=e=>{if(!locked&&["ArrowLeft","ArrowRight"].includes(e.key)){e.preventDefault();setWidth(width+(e.key==="ArrowRight"?20:-20));}};a2.on("locked",v=>{locked=v===true;if(locked)resize=null;});a2.on("widget",data=>{if(!data?.detail)return;root.hidden=false;MeterDetails.render(root,data.detail,data.view,()=>a2.widget.post({action:"close-details"}).catch(()=>{}));if(!grip.isConnected)root.append(grip);});root.addEventListener("pointerdown",e=>{if(e.target.closest("button,input,select,option,textarea,summary,[role=button]"))e.stopPropagation();});root.addEventListener("dblclick",e=>{if(e.target.closest("button,input,select,option,textarea,summary,[role=button]"))e.stopPropagation();});}
else {
let lastCoverage="",lastPayloadAt=0;function reportCoverage(force=false){const v=current?.view,p=current?.prefs||{},standby=current?.standby,fresh=Date.now()-lastPayloadAt<=6000,combat=fresh&&!!v&&!collapsed&&!p.historyView&&!v.idle&&!v.ended&&!v.retained&&!v.outcome,liveFooter=combat&&p.showPerformance!==false;const target=combat&&p.showHeader!==false&&v.mapId>=600000&&v.mapId<700000&&Number.isSafeInteger(v.target)&&v.target>0&&Number.isFinite(v.hpPercent)&&v.hpPercent>=0&&v.hpPercent<=100&&Number.isFinite(v.hpAgeMs)&&v.hpAgeMs<=5000&&v.hpStale!==true?v.target:null;const ping=standby? fresh&&p.standbyPerformance!==false&&Number.isFinite(standby.ping):liveFooter&&Number.isFinite(v.ping);const fps=liveFooter&&Number.isFinite(v.fps);const data={action:"companion-coverage",target,ping:!!ping,fps:!!fps},signature=JSON.stringify(data);if(force||signature!==lastCoverage){lastCoverage=signature;void a2.widget.post(data).catch(()=>{if(lastCoverage===signature)lastCoverage="";});}};setInterval(()=>{if(current)reportCoverage(true);},2000);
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
  if(action==="collapse"){collapsed=!collapsed;MeterRender.collapse(root,collapsed);reportCoverage();return;}
  a2.widget.post({action,value}).catch(()=>{});
 });
 if(!grip){grip=document.createElement("span");grip.className="meter-resize";grip.title="Drag to resize overlay";root.append(grip);
  grip.addEventListener("pointerdown",e=>{if(e.button!==0||meterLocked||current.prefs?.lock)return;e.stopPropagation();e.preventDefault();const width=Math.max(320,Math.min(640,Number(current.prefs?.width)||398));drag={x:e.screenX,start:width,width,id:e.pointerId};grip.setPointerCapture(e.pointerId);});
  grip.addEventListener("pointermove",e=>{if(!drag||e.pointerId!==drag.id)return;e.stopPropagation();const scale=parseFloat(root.style.getPropertyValue("--scale"))||1;drag.width=Math.max(320,Math.min(640,Math.round(drag.start+(e.screenX-drag.x)/scale)));MeterRender.resize(root,drag.width);});
  const finish=e=>{if(!drag||e.pointerId!==drag.id)return;e.stopPropagation();const width=drag.width;drag=null;current={...current,prefs:{...current.prefs,width}};paint();a2.widget.post({action:"resize",width}).catch(()=>{});};grip.addEventListener("pointerup",finish);grip.addEventListener("pointercancel",finish);
 }
}
document.addEventListener("keydown",e=>{
 if(e.repeat||e.defaultPrevented||!current?.view||meterLocked||current.prefs?.lock||e.ctrlKey||e.metaKey||e.target.closest?.("input,select,textarea,[contenteditable]"))return;
 const keys=current.prefs?.meterKeys,v=current.view;
 if(!(keys==="alt"&&e.altKey&&!e.shiftKey||keys==="shift"&&e.shiftKey&&!e.altKey))return;
 const post=data=>a2.widget.post(data).catch(()=>{});
 if(e.code==="KeyV")post({action:"history",value:""});
 else if(e.code==="KeyP"){const own=v.rows?.find(r=>r.own);if(own)post({action:"details",id:own.id});}
 else if(current.prefs.historyView)return;
 else if(e.code==="KeyR")post({action:"reset"});
 else if(e.code==="KeyS"&&v.idle)post({action:"standby"});
 else if(e.code==="KeyT"&&v.targets?.length>1){
  const next=v.targets[(v.targets.findIndex(t=>t.id===v.target)+1)%v.targets.length];
  post({action:"select-target",value:String(next.id)});
 }else return;
 e.preventDefault();
});
a2.on("locked",v=>{meterLocked=v===true;if(meterLocked)drag=null;});
a2.on("widget",data=>{
 if(!data)return;
 if(Object.hasOwn(data,"standbyWallpaper")){
  if(data.revision===wallpaperRequest)StandbyCard.setWallpaper(root,data.standbyWallpaper);
  return;
 }
 const sig=JSON.stringify(data);lastPayloadAt=Date.now();
 if(sig===previous&&!(data.standby&&wallpaperRequest===null))return;
 previous=sig;current=data;paint();reportCoverage();
});

}
