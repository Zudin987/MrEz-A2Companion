let previous="",collapsed=false,current=null,lastMode=null,modeEffect=null,grip=null,drag=null,meterLocked=false;
const root=document.getElementById("meter");
document.documentElement.classList.add("meter-overlay-document");
const detailWindow=a2.widget.name==="player-details";
if(detailWindow){
 root.className="hud detail-window analysis";root.setAttribute("aria-label","Player combat details");
 let drag=null,locked=false,manual=false,session=null,width=460,height=660,frame=0,sending=false,pending=null,fitFrame=0,lastRevision=null,disposed=false,lastSize=null,fitFingerprint=null,fitShrink=false,viewportWidth=innerWidth;
 const grip=document.createElement("span");grip.className="detail-resize";grip.setAttribute("role","button");grip.tabIndex=0;grip.setAttribute("aria-label","Resize player details");grip.title="Drag in either direction · double-click for automatic size";
 const clamp=(v,min)=>Math.max(min,Math.min(4000,Math.round(Number(v)||min)));
 function drain(){if(disposed||sending||!pending)return;sending=true;const size=pending;pending=null;void a2.widget.post({action:"details-size",width:size.width,height:size.height,automatic:size.automatic}).catch(()=>{if(lastSize===size.key){lastSize=null;fitFingerprint=null;}}).finally(()=>{sending=false;drain();});}
 function size(w,h,automatic=false){if(disposed)return;width=clamp(w,380);height=clamp(h,260);
  const cssWidth=width+"px",cssHeight=height+"px";if(root.style.getPropertyValue("--detail-width")!==cssWidth)root.style.setProperty("--detail-width",cssWidth);if(root.style.getPropertyValue("--detail-height")!==cssHeight)root.style.setProperty("--detail-height",cssHeight);
  const key=[session,width,height,automatic].join(":");if(key===lastSize)return;lastSize=key;pending={width,height,automatic,key};if(!frame)frame=requestAnimationFrame(()=>{frame=0;drain();});
 }
 function fit(force=false){if(disposed||manual||root.hidden||drag)return;
  if(force){fitFingerprint=null;fitShrink=true;}
  if(fitFrame)return;
  fitFrame=requestAnimationFrame(()=>{fitFrame=0;if(disposed||manual||root.hidden||drag)return;
   const shrink=fitShrink;fitShrink=false;
   // Measure intrinsic content at the existing width, independently of the native
   // viewport height. A native resize acknowledgement must not trigger another resize.
   const fingerprint=[width,innerWidth,...Array.from(root.children).filter(e=>e!==grip&&!e.hidden).flatMap(e=>[e.offsetHeight,e.scrollHeight])].join(":");
   if(!shrink&&fingerprint===fitFingerprint)return;
   fitFingerprint=fingerprint;
   const scroll=root.scrollTop,oldHeight=root.style.getPropertyValue("--detail-height"),oldMax=root.style.maxHeight;
   root.style.setProperty("--detail-height","auto");root.style.maxHeight="none";
   const wanted=clamp(Math.ceil(root.getBoundingClientRect().height),260);
   root.style.maxHeight=oldMax;root.style.setProperty("--detail-height",oldHeight||height+"px");root.scrollTop=scroll;
   // During a pull, only grow. Explicit tab/filter/expand actions may shrink.
   // Round growth upward slightly to avoid resizing for every single new row.
   const next=shrink?wanted:Math.max(height,Math.ceil(wanted/24)*24);
   if(next!==height||lastSize===null)size(width,next,true);
  });
 }
 function save(){void a2.widget.post({action:"details-save-size",size:manual?{width,height}:null}).catch(()=>{});}
 grip.addEventListener("pointerdown",e=>{if(locked||e.button!==0)return;e.stopPropagation();e.preventDefault();const rect=root.getBoundingClientRect();drag={id:e.pointerId,x:e.screenX,y:e.screenY,width:rect.width,height:rect.height};grip.setPointerCapture(e.pointerId);});
 grip.addEventListener("pointermove",e=>{if(drag?.id!==e.pointerId)return;e.stopPropagation();manual=true;size(drag.width+e.screenX-drag.x,drag.height+e.screenY-drag.y);});
 const finish=e=>{if(drag?.id!==e.pointerId)return;drag=null;if(manual)save();};for(const event of ["pointerup","pointercancel","lostpointercapture"])grip.addEventListener(event,finish);
 grip.addEventListener("dblclick",e=>{e.stopPropagation();if(locked)return;manual=false;size(width,height,true);save();fit(true);});
 grip.onkeydown=e=>{if(locked)return;const delta={ArrowLeft:[-20,0],ArrowRight:[20,0],ArrowUp:[0,-20],ArrowDown:[0,20]}[e.key];if(!delta)return;e.preventDefault();manual=true;size(root.offsetWidth+delta[0],root.offsetHeight+delta[1]);save();};
 a2.on("locked",v=>{locked=v===true;root.classList.toggle("detail-locked",locked);if(locked&&drag){const id=drag.id;drag=null;if(grip.hasPointerCapture(id))grip.releasePointerCapture(id);if(manual)save();}});
 a2.on("widget",data=>{if(!data?.detail)return;if(data.companionRevision&&data.companionRevision===lastRevision)return;lastRevision=data.companionRevision||null;const next=data.detailSession??0,fresh=session!==next;if(fresh){session=next;fitFingerprint=null;fitShrink=true;manual=!!data.detailSize&&!data.autoFit;if(data.detailSize)size(data.detailSize.width,manual?data.detailSize.height:height,true);}
 root.hidden=false;MeterDetails.render(root,data.detail,data.view,()=>a2.widget.post({action:"close-details"}).catch(()=>{}));if(!grip.isConnected)root.append(grip);if(!manual&&(fresh||data.autoFit))fit(fresh);});
 root.addEventListener("click",e=>{if(!locked&&e.target.closest(".ux-analysis-nav button,.skill-row,summary,.detail-distribution-heading button,.skill-pages button"))fit(true);});
 for(const event of ["input","change","toggle"])root.addEventListener(event,()=>fit(true),true);
 window.addEventListener("resize",()=>{if(innerWidth!==viewportWidth){viewportWidth=innerWidth;fitFingerprint=null;fit();}});
 root.addEventListener("pointerdown",e=>{if(e.target.closest("button,input,select,option,textarea,summary,[role=button]"))e.stopPropagation();});
 root.addEventListener("dblclick",e=>{if(e.target.closest("button,input,select,option,textarea,summary,[role=button]"))e.stopPropagation();});
 window.addEventListener("pagehide",()=>{disposed=true;drag=null;cancelAnimationFrame(frame);cancelAnimationFrame(fitFrame);pending=null;},{once:true});
}
else {
let trackingOpen=false,trackingButton=null,trackingPanel=null,trackingFields=null;
let nowPlaying=null;
let updateState=null,updateButton=null,updateRequested=false;
function syncUpdate(){
 if(!current)return;
 const host=current.standby?root.querySelector(".standby-portrait"):root.querySelector(".meter-header");
 const visible=!!updateState?.available&&!current.prefs?.historyView&&!!host;
 if(!updateButton&&visible){
  updateButton=document.createElement("button");updateButton.type="button";updateButton.className="meter-update-indicator";
  updateButton.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v9m-4-4 4 4 4-4"/></svg>';
  for(const ev of ["pointerdown","dblclick"])updateButton.addEventListener(ev,e=>e.stopPropagation());
  updateButton.onclick=()=>{if(!meterLocked&&!current?.prefs?.lock)void a2.widget.post({action:"update-open"}).catch(()=>{});};
 }
 if(!updateButton)return;
 if(host&&updateButton.parentNode!==host)host.append(updateButton);
 updateButton.hidden=!visible;
 updateButton.disabled=meterLocked||!!current.prefs?.lock;
 updateButton.dataset.phase=updateState?.phase||"";
 updateButton.title=updateState?.phase==="downloading"?"Downloading Companion update":updateState?.phase==="error"?"Companion update needs attention":"Companion update available · v"+(updateState?.available||"");
 updateButton.setAttribute("aria-label",updateButton.title);
}

function closeTracking(){trackingOpen=false;if(trackingFields)resetConfirmation();root.classList.remove("tracking-open");if(trackingPanel)trackingPanel.hidden=true;trackingButton?.setAttribute("aria-expanded","false");const active=document.activeElement;if(active===trackingButton||trackingPanel?.contains(active))active.blur();}
function resetConfirmation(){
 trackingFields.confirming=false;
 trackingFields.apply.textContent="Apply now";
}
function buildTracking(){
 trackingButton=MeterRender.action("tracking","Quick tracking",()=>{});trackingButton.className="quick-tracking-button";trackingButton.setAttribute("aria-expanded","false");
 trackingPanel=document.createElement("section");trackingPanel.className="quick-tracking-panel";trackingPanel.hidden=true;
 const make=(tag,cls,text)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(text)node.textContent=text;return node;};
 const header=make("header","tracking-head"),heading=make("div","tracking-heading");
 heading.append(make("strong","","Combat tracking"),make("small","","Self and party · PvE encounters"));
 const close=MeterRender.action("hide","Close combat tracking",closeTracking);close.className="tracking-close";header.append(heading,close);trackingPanel.append(header);
 trackingFields={caption:heading.lastElementChild,choices:new Map()};
 const send=(key,value)=>{void a2.widget.post({action:"quick-tracking",value:{key,value}}).catch(()=>{trackingFields.status.textContent="Could not change tracking.";trackingFields.status.dataset.state="error";});};
 for(const [mode,label,detail] of [
  ["party","Dungeon / Raid","Instance and solo trial bosses, plus dummies"],
  ["all","All PvE","Adds normal enemies and open-world PvE"],
  ["abyss","All PvE + Abyss","Also includes supported Abyss PvE"]
 ]){
  const button=make("button","tracking-choice");
  button.type="button";button.append(make("strong","",label),make("small","",detail));
  button.onclick=()=>send("preset",mode);
  trackingPanel.append(button);trackingFields.choices.set(mode,button);
 }
 const advanced=make("details","tracking-advanced");
 advanced.append(make("summary","","Customize tracking"));trackingPanel.append(advanced);
 const restore=make("button","tracking-restore","Restore saved custom");
 restore.type="button";restore.onclick=()=>send("preset","custom");advanced.append(restore);
 trackingFields.restore=restore;
 function addSelect(key,label,options){
  const row=make("label","tracking-select"),select=make("select");
  select.setAttribute("aria-label",label);
  for(const [v,t] of options)select.add(new Option(t,v));
  row.append(make("span","",label),select);advanced.append(row);
  trackingFields[key]=select;select.onchange=()=>send(key,select.value);
 }
 addSelect("scope","Track players",[["self","Self only"],["party","Self and party"],["nearby","Observed nearby players"]]);
 addSelect("targets","Track targets",[["boss","Bosses only"],["current","Current target"],["all","All PvE targets"]]);
 advanced.append(make("div","tracking-section","Areas"));
 for(const [key,label] of [["dungeon","Dungeons, raids & solo trials"],["dummy","Training dummies"],["world","Open world"],["abyss","Abyss"]]){
  const row=make("label","tracking-toggle"),name=make("span","",label),input=make("input"),switchUI=make("span","tracking-switch");input.type="checkbox";input.setAttribute("aria-label",label);switchUI.setAttribute("aria-hidden","true");row.append(name,input,switchUI);advanced.append(row);trackingFields[key]=input;input.onchange=()=>send(key,input.checked);
 }
 const footer=make("footer","tracking-footer"),status=make("p","tracking-status");status.setAttribute("role","status");trackingFields.status=status;
 const warning=make("p","tracking-warning");warning.hidden=true;trackingFields.warning=warning;
 const pending=make("div","tracking-pending"),cancel=make("button","","Cancel"),apply=make("button","","Apply now");
 cancel.type=apply.type="button";pending.append(cancel,apply);
 Object.assign(trackingFields,{pending,apply});
 cancel.onclick=()=>send("cancel",trackingFields.version);
 apply.onclick=()=>{
  if(!trackingFields.confirming){trackingFields.confirming=true;apply.textContent="Confirm restart";return;}
  send("restart",trackingFields.version);resetConfirmation();
 };
 footer.append(status,warning,pending);trackingPanel.append(footer);
 for(const n of [trackingButton,trackingPanel])for(const ev of ["pointerdown","dblclick"])n.addEventListener(ev,e=>e.stopPropagation());
 trackingButton.onclick=()=>{if(trackingOpen){closeTracking();return;}trackingOpen=true;root.classList.add("tracking-open");trackingPanel.hidden=false;trackingButton.setAttribute("aria-expanded","true");};
 trackingPanel.addEventListener("keydown",e=>{if(e.key==="Escape"){e.preventDefault();closeTracking();}});
 document.addEventListener("pointerdown",e=>{if(trackingOpen&&!trackingPanel.contains(e.target)&&!trackingButton.contains(e.target))closeTracking();});
 window.addEventListener("blur",()=>{if(!trackingOpen){const active=document.activeElement;if(active===trackingButton||trackingPanel.contains(active))active.blur();}});
 root.append(trackingPanel);
}
function syncTracking(prefs,standby){
 const t=prefs.trackingUi,enabled=!!t?.enabled&&!prefs.lock&&!meterLocked&&!prefs.historyView;
 if(!trackingButton&&enabled)buildTracking();if(!trackingButton)return;
 const host=standby?root.querySelector(".standby-portrait"):root.querySelector(".meter-actions");
 if(host&&trackingButton.parentNode!==host){
  if(standby)host.append(trackingButton);else host.prepend(trackingButton);
  closeTracking();
 }
 const anchor=standby?root.querySelector(".standby-card"):root.querySelector(".meter-header");
 if(anchor&&anchor.nextElementSibling!==trackingPanel)anchor.after(trackingPanel);
 trackingButton.hidden=!enabled||!host;if(!enabled||!host){closeTracking();return;}
 const busy=!!(t.practice||t.busy);
 const active=t.summary||"Self and party";
 trackingButton.title="Quick tracking · "+active+(t.pending?" · Change queued":"");
 trackingFields.caption.textContent=t.pending?"Active · "+active:active;
 for(const [mode,button] of trackingFields.choices){
  button.disabled=busy;button.setAttribute("aria-pressed",String(t.mode===mode));
 }
 trackingFields.scope.value=t.scope||"party";trackingFields.targets.value=t.targets||"boss";
 trackingFields.restore.hidden=!t.custom||t.mode==="custom"&&!t.pending;
 trackingFields.restore.disabled=busy;
 for(const key of ["dungeon","dummy","world","abyss"])trackingFields[key].checked=t[key]===true;
 for(const key of ["scope","targets","dungeon","dummy","world","abyss"])trackingFields[key].disabled=busy;
 if(trackingFields.version!==t.pending){trackingFields.version=t.pending;resetConfirmation();}
 trackingFields.pending.hidden=!t.pending||busy;
 trackingFields.status.textContent=t.practice?"Practice active · saved tracking paused":t.busy?"Saving tracking…":
  t.pending?"Queued for next encounter. Applying now restarts measurement.":t.message||"Changes save automatically.";
 trackingFields.status.dataset.state=t.practice||t.busy||t.pending?"pending":/not saved|could not/i.test(t.message||"")?"error":"ready";
 trackingFields.warning.hidden=!(t.abyss||t.scope==="nearby");
 trackingFields.warning.textContent=[t.abyss&&"Abyss may increase CPU and memory usage.",t.scope==="nearby"&&"Nearby damage depends on data received by your client."].filter(Boolean).join(" ");
 trackingPanel.hidden=!trackingOpen;
}
const wallpaperDelivery=StandbyCard.wallpaperDelivery(revision=>a2.widget.post({action:"standby-wallpaper",revision}),value=>StandbyCard.setWallpaper(root,value,current?.prefs?.standbyScene));
window.addEventListener("pagehide",()=>wallpaperDelivery.dispose(),{once:true});
function paint(){if(!current)return;root.hidden=false;
 const standby=current.standby;
 root.classList.toggle("is-standby",!!standby);
 root.classList.toggle("collapsed",!standby&&collapsed);
 const prefs={...current.prefs,...(drag?{width:drag.width}:{})};
 const mode=standby?"standby":"combat",entry=prefs.motionEntry||"fade";if(lastMode!==mode){modeEffect?.cancel();if(lastMode!==null&&entry!=="off"&&MeterLogic.motionAllowed(prefs,current.view,document.hidden)&&!matchMedia("(prefers-reduced-motion: reduce)").matches){const from=entry==="slide"?{opacity:0,transform:"translateY(4px)"}:entry==="scale"?{opacity:0,transform:"scale(.97)"}:{opacity:0};modeEffect=root.animate([from,{opacity:1,transform:"none"}],{duration:MeterLogic.motionDuration(260,prefs),easing:"ease-out"});}lastMode=mode;}
 if(standby){
  BarMotion.finishWithin(root.querySelector(".meter-content"));
  StandbyCard.render(root,standby,prefs,()=>{if(!meterLocked&&!prefs.lock)void a2.widget.post({action:"settings"}).catch(()=>{});},prefs.canShowLast?()=>{if(!meterLocked&&!prefs.lock)void a2.widget.post({action:"last-encounter"}).catch(()=>{});}:null,()=>{if(!meterLocked&&!prefs.lock)void a2.widget.post({action:"pvp-collapse"}).catch(()=>{});});
 }else MeterRender.render(root,current.view,prefs,r=>{if(!meterLocked&&!prefs.lock)a2.widget.post({action:"details",id:r.id}).catch(()=>{});},(action,value)=>{
  if(meterLocked||prefs.lock)return;
  if(action==="collapse"){collapsed=!collapsed;MeterRender.collapse(root,collapsed);return;}
  a2.widget.post({action,value}).catch(()=>{});
 });
 CombatAccessories.render(root,current,prefs,()=>{if(!meterLocked&&!prefs.lock)void a2.widget.post({action:"pvp-collapse"}).catch(()=>{});});
 // One cached photo, one request per revision. Combat can be the first
 // visible mode after startup; artwork-free styles never need a new fetch.
 wallpaperDelivery.sync(current.wallpaperRevision,(!prefs.standbyScene||prefs.standbyScene==="auto")&&(!!standby||prefs.headerStyle==="portrait"));
 syncTracking(prefs,standby);syncUpdate();
 if(!updateRequested){updateRequested=true;void a2.widget.post({action:"update-status"}).catch(()=>{updateRequested=false;});}
 if(!grip){grip=document.createElement("span");grip.className="meter-resize";grip.title="Drag to resize overlay";root.append(grip);
  grip.addEventListener("pointerdown",e=>{if(e.button!==0||meterLocked||current.prefs?.lock)return;e.stopPropagation();e.preventDefault();const width=Math.max(320,Math.min(640,Number(current.prefs?.width)||398));drag={x:e.screenX,start:width,width,id:e.pointerId};grip.setPointerCapture(e.pointerId);});
  grip.addEventListener("pointermove",e=>{if(!drag||e.pointerId!==drag.id)return;e.stopPropagation();const scale=parseFloat(root.style.getPropertyValue("--scale"))||1;drag.width=Math.max(320,Math.min(640,Math.round(drag.start+(e.screenX-drag.x)/scale)));MeterRender.resize(root,drag.width);});
  const finish=e=>{if(!drag||e.pointerId!==drag.id)return;e.stopPropagation();const width=drag.width;drag=null;current={...current,prefs:{...current.prefs,width}};paint();a2.widget.post({action:"resize",width}).catch(()=>{});};for(const event of ["pointerup","pointercancel","lostpointercapture"])grip.addEventListener(event,finish);
 }
 nowPlaying?.layout();
}
document.addEventListener("keydown",e=>{
 if(e.repeat||e.defaultPrevented||!current||meterLocked||current.prefs?.lock||e.ctrlKey||e.metaKey||e.target.closest?.("input,select,textarea,[contenteditable]"))return;
 const keys=current.prefs?.meterKeys,v=current.view;
 if(!(keys==="alt"&&e.altKey&&!e.shiftKey||keys==="shift"&&e.shiftKey&&!e.altKey))return;
 const post=data=>a2.widget.post(data).catch(()=>{});
 if(current.standby){if(e.code==="KeyS"&&current.prefs.canShowLast){e.preventDefault();post({action:"last-encounter"});}return;}
 if(!v)return;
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
a2.on("locked",v=>{meterLocked=v===true;root.classList.toggle("host-locked",meterLocked);if(meterLocked){if(drag){const id=drag.id;drag=null;if(grip?.hasPointerCapture(id))grip.releasePointerCapture(id);}closeTracking();}if(current){syncTracking(current.prefs||{},current.standby);syncUpdate();nowPlaying?.lock(meterLocked||!!current.prefs?.lock);}});
let lastProof="",proofAt=0;
function reportBoss(){
 const v=current?.view,p=current?.prefs;
 const ok=!collapsed&&p?.reportBoss&&!document.hidden&&!p.historyView&&p.showHeader!==false&&v&&!v.idle&&!v.ended&&!v.retained&&!v.dummy&&
   Number.isSafeInteger(v.target)&&Number.isSafeInteger(v.npc)&&Number.isSafeInteger(v.mapId)&&
   Number.isFinite(v.hpPercent)&&v.hpPercent>0&&v.hpPercent<=100&&!v.hpStale&&v.hpAgeMs!=null&&v.hpAgeMs<=5000;
 const key=ok?[v.id,v.target,v.npc,v.mapId].join("/"):"";
 if(key===lastProof&&(!key||Date.now()-proofAt<1100))return;
 lastProof=key;proofAt=Date.now();
 void a2.widget.post({action:"boss-proof",encounter:ok?v.id:null,entity:ok?v.target:null,map:ok?v.mapId:null,npc:ok?v.npc:null}).catch(()=>{});
}
document.addEventListener("visibilitychange",reportBoss);
a2.on("companionMusic",data=>nowPlaying?.receive(data));
window.addEventListener("pagehide",()=>{nowPlaying?.dispose();nowPlaying=null;},{once:true});
a2.on("widget",data=>{
 if(!data)return;
 if(Object.hasOwn(data,"companionUpdate")){updateState=data.companionUpdate;syncUpdate();return;}
 if(Object.hasOwn(data,"standbyWallpaper")){
  wallpaperDelivery.receive(data.revision,data.standbyWallpaper);
  return;
 }
 const sig=data.companionRevision||JSON.stringify(data);
 if(sig===previous){reportBoss();return;}
 previous=sig;current=data;
 if(data.musicEnabled===true&&!nowPlaying){
  nowPlaying=NowPlaying.create(root,payload=>a2.widget.post(payload));
  nowPlaying.setEnabled(true);
  void a2.widget.post({action:"music-sync"}).catch(()=>{});
 }else if(data.musicEnabled!==true&&nowPlaying){nowPlaying.dispose();nowPlaying=null;}
 nowPlaying?.lock(meterLocked||!!data.prefs?.lock);
 paint();reportBoss();
});

}
