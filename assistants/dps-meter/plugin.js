const $=id=>document.getElementById(id);
let musicEnabled=false;
const defaults={...MeterLogic.appearanceDefaults,inkContrast:false,accessiblePace:false,meterKeys:"off",barBasis:"leader",percentBasis:"share",overlay:true,lock:false,visibilityMode:"30",preserveEncounter:true,cp:true,share:true,compact:true,motion:true,opacity:64,overall:100,standbyInfo:"metrics:energy,ping,fps",pvpTimeout:5,scale:110,width:398,metric:"dps",record:true,retention:"never",showNow:false,showDamage:false,showParty:true,showPrediction:true,showPerformance:true,livePvePlacement:"both",livePveAccuracy:true,livePveCritical:true,playerFilter:"all",quickTracking:true,customTrackingPolicy:null,performanceWindow:600};
// These are product rules, not appearance options. Keep legacy saved-look
// values readable but never allow a preset or imported profile to disable safety.
const managedMeter=Object.freeze({pvpTimeout:5,motionProtect:true,lowOpacityProtection:true,standbyIdleOpacity:45,standbyHoverOpacity:100});
const managed=(look)=>({...look,...managedMeter});
let prefs=managed(defaults),history=[],live=null,selected=null,ready=false,visible=false,lastSaved="",lastFinalSaved="",lastPaint="",lastArchive=0,peak=0,previewMode=false,acc=null,historyPage=0,historyDirty=true,historyLoad=0,historyEpoch=0,historyQueue=Promise.resolve(),pruneCutoff=null,clearEntries=null,activeMeterTab="settings",historyDetailId=null,historyReportSig="",deleteEntry=null,deleteBusy=false,quickFight=null,quickToken=0,enrageDurations={};
const detached=MeterLogic.playerWatch(),embedded=MeterLogic.playerWatch();
let retained=null,lastEncounter=null,restoredLastId=null,lastRecallBusy=false,idleSince=null,standbyForIdle=false,manualLast=false,idleTimer=null,idleDeadline=null;
const currentDisplay=()=>live&&!live.idle?live:manualLast&&lastEncounter?lastEncounter:MeterLogic.visibleEncounter(live,retained,prefs,idleSince,Date.now(),gameRunning?standbyTelemetry:null);
function scheduleIdlePaint(){
 const mode=MeterLogic.visibilityMode(prefs.visibilityMode);
 const deadline=(live&&!live.idle)||!Number.isFinite(idleSince)||mode==="always"||mode==="immediate"?null:idleSince+Number(mode)*1000;
 if(idleDeadline===deadline&&idleTimer!==null)return;
 clearTimeout(idleTimer);idleTimer=null;idleDeadline=deadline;
 const remaining=deadline===null?0:deadline-Date.now();
 if(remaining>0)idleTimer=setTimeout(()=>{idleTimer=null;paint(true);},remaining+5);
}
function forgetEncounter(keepWatch=false){standbyForIdle=false;manualLast=false;lastEncounter=null;restoredLastId=null;clearTimeout(idleTimer);idleTimer=null;idleDeadline=null;if(live)remember(live,true);if(!keepWatch){autoDummyDetailId=null;detached.clear();embedded.clear();$("skills").replaceChildren();}retained=null;idleSince=null;live=null;quickFight=null;quickToken++;acc=null;peak=0;}
const feedback=m=>Companion.put($("feedback"),m);
const appearanceFeedback=m=>Companion.put($("appearance-feedback"),m);
let previewFrame=0,appearanceBase="",previewTimer=null,previewPaused=false,previewOverrides={};
const PREVIEW_INTERVAL=700;
function previewCanAnimate(){return ready&&visible&&activeMeterTab==="appearance"&&!document.hidden&&!previewPaused&&$("visual-preview-state").value!=="standby"&&!$("meter-appearance").querySelector(".editor-standby-mode");}
function syncPreviewLoop(){
 const running=previewCanAnimate(),button=$("appearance-auto");
 $("appearance-live-preview").classList.toggle("pause-aura",!running);
 button.disabled=$("visual-preview-state").value==="standby";
 Companion.put(button,previewPaused?"Resume preview":"Pause preview");
 button.setAttribute("aria-pressed",String(previewPaused));
 Companion.put($("appearance-preview-status"),running?"● Simulated combat · live":previewPaused?"Preview paused":"Static preview");
 if(!running){clearTimeout(previewTimer);previewTimer=null;return;}
 if(previewTimer===null)previewTimer=setTimeout(()=>{previewTimer=null;if(!previewCanAnimate())return;previewFrame++;paintAppearance();syncPreviewLoop();},PREVIEW_INTERVAL);
}
function advancePreview(resume=false){
 if(resume)previewPaused=false;
 previewFrame++;paintAppearance();syncPreviewLoop();
}
document.addEventListener("visibilitychange",syncPreviewLoop);
for(const [height,label] of [[20,"Dense"],[22,"Compact"],[25,"Standard"],[27,"Comfortable"],[28,"Roomy"],[30,"Spacious"],[32,"Large"],[36,"Tall"]])$("rowHeight").add(new Option(label+" ("+height+" px)",String(height)));
const WALLPAPER_KEY="meter-standby-wallpaper";
let reportBoss=false;
a2.on("companionReportBoss",value=>{reportBoss=value===true;if(ready)paint(true)});
let nextStandbyEvent=null;
let character=null, standbyTelemetry=null, gameRunning=false, wallpaper=null, wallpaperRevision=0, savingWallpaper=false,appearanceSig="",customPresets=[],contentThemes={},contentThemeFull={};
let savedRetention=defaults.retention,previousPrefs={},pruneInFlight=false,pruneRetryAt=0;
const PVP_KEY="meter-pvp-v1";
let pvp=null,pvpTimer=null,pvpDirty=false,pvpWriting=false,pvpSaveError="",pvpSelected=null,pvpHistorySig="",pvpLoading=true,pvpPending=[],pvpCollapsed=false;
function pvpStatus(){const node=$("pvp-save-status");node.textContent=pvpSaveError||(pvpDirty||pvpWriting?"Saving PvP history…":"PvP history saved locally.");$("pvp-retry").hidden=!pvpSaveError||!pvp;}
async function savePvp(){if(!pvp||pvpWriting)return;pvpWriting=true;try{while(pvpDirty){pvpDirty=false;try{await a2.storage.set(PVP_KEY,JSON.parse(JSON.stringify(pvp.data())));pvpSaveError="";}catch(e){pvpDirty=true;pvpSaveError="PvP history not saved: "+String(e?.message||e);break;}}}finally{pvpWriting=false;pvpStatus();}}
function pvpChanged(){pvpDirty=true;pvpHistorySig="";pvpStatus();void savePvp();}
function schedulePvp(){clearTimeout(pvpTimer);pvpTimer=null;const view=pvp?.view();if(!view)return;const remaining=view.last+PvpSessions.timeout(prefs.pvpTimeout)*60000-Date.now();if(remaining<=0){pvp.end();pvpChanged();return;}pvpTimer=setTimeout(()=>{if(pvp?.expire(Date.now(),prefs.pvpTimeout)){pvpChanged();paint(true);}else schedulePvp();},remaining+5);}
function endPvp(){pvpCollapsed=false;if(pvp?.end()){schedulePvp();pvpChanged();paint(true);}}
const pvpAccuracy=PvpAccuracy.create();
function renderPvpAccuracy(){
 const v=pvpAccuracy.view(),fmt=n=>n==null?"—":n.toLocaleString();
 $("pvp-accuracy-status").textContent=v.status;
 $("pvp-accuracy-timing").textContent="Samples: "+v.samples+" · Ignored: "+v.rejected+(v.baselineAt?" · Baseline: "+new Date(v.baselineAt).toLocaleTimeString()+" · Last row: "+new Date(v.lastAt).toLocaleTimeString():"");
 const rows=[["Official total",v.server],["Official change",v.official],["Companion Abyss change",v.local],["Difference (Companion − official)",v.difference]];
 $("pvp-accuracy-rows").replaceChildren(...rows.map(([label,values])=>{const tr=document.createElement("tr"),th=document.createElement("th");th.scope="row";th.textContent=label;tr.append(th);for(const k of PvpSessions.kinds){const td=document.createElement("td");td.textContent=fmt(values?.[k]);tr.append(td);}return tr;}));
}
$("pvp-accuracy-reset").onclick=()=>{pvpAccuracy.reset();renderPvp();};
a2.on("decoded:own-ranking-kda",(row,meta)=>{
 if(!gameRunning||pvpLoading||!pvp||!pvp.key()||pvp.key()!==PvpSessions.identity(character))return;
 const total=pvp.abyssObserved();
 if(pvpAccuracy.observe(row,meta,character,total,Date.now()))renderPvp();
});
function renderPvp(){
 renderPvpAccuracy();
 const data=pvp?.data(),select=$("pvp-character"),list=$("pvp-history-list"),totals=$("pvp-totals");
 const profiles=data?.profiles||[],selected=pvpSelected&&profiles.some(p=>p.key===pvpSelected)?pvpSelected:pvp?.key()||profiles[0]?.key||"";
 const options=[...new Set([selected,...profiles.map(p=>p.key)].filter(Boolean))];
 const sig=JSON.stringify(options);if(select.dataset.signature!==sig){select.dataset.signature=sig;select.replaceChildren(...options.map(key=>{const [server,name]=JSON.parse(key);return new Option(name+" · "+server,key);}));}
 select.value=selected;
 const current=pvp?.view(),official=selected===pvp?.key()?pvpAccuracy.officialFor(character):null,paintSig=JSON.stringify([selected,current,profiles.find(p=>p.key===selected)?.total,official]);
 if(pvpHistorySig===paintSig)return;pvpHistorySig=paintSig;
 const total=profiles.find(p=>p.key===selected)?.total||{};
 totals.replaceChildren(...PvpSessions.kinds.map(k=>{const box=MeterRender.el("div","pvp-history-stat "+k);box.append(MeterRender.el("small","",k==="kill"?"Observed kills":k==="death"?"Observed deaths":"Estimated assists"),MeterRender.el("strong","",Number(total[k]||0).toLocaleString()),MeterRender.el("small","","Official Abyss: "+(official?.[k]?.toLocaleString()??"—")));return box;}));
 $("pvp-current").textContent=current?"Active · "+current.location+" · "+PvpSessions.kinds.map(k=>current.counts[k]).join(" / ")+" est. A":"No active session.";$("pvp-end").disabled=!current;
 const rows=(data?.sessions||[]).filter(s=>s.key===selected);
 list.replaceChildren(...rows.map(s=>{const row=MeterRender.el("div","pvp-history-row");const info=MeterRender.el("div","");info.append(MeterRender.el("strong","",PvpSessions.location(s.map)),MeterRender.el("small","muted",new Date(s.start).toLocaleString()+" · "+MeterLogic.elapsed(Math.max(0,s.last-s.start))));row.append(info,MeterRender.el("strong","pvp-history-score",PvpSessions.kinds.map(k=>s.counts[k]).join(" / ")));return row;}));
 if(!rows.length)list.append(MeterRender.el("p","muted","No recorded PvP sessions for this character."));
 pvpStatus();
}
$("pvp-character").onchange=()=>{pvpSelected=$("pvp-character").value;renderPvp();};
$("pvp-end").onclick=endPvp;
$("pvp-retry").onclick=()=>void savePvp();
function recordPvpEvent(e){if(!pvp||!gameRunning)return;try{if(pvp.add(e,Date.now(),prefs.pvpTimeout)){pvpCollapsed=false;standbyForIdle=true;manualLast=false;pvpChanged();schedulePvp();paint(true);}}catch(err){pvpSaveError=String(err?.message||err);pvpStatus();}}
a2.on("kda",e=>{if(!gameRunning)return;if(pvpLoading){const key=PvpSessions.identity(character);if(key&&PvpSessions.kinds.includes(e?.kind)){pvpPending.push({key,map:standbyTelemetry?.mapId,event:e});if(pvpPending.length>32)pvpPending.shift();}return;}recordPvpEvent(e);});
const savePrefs=Companion.preference(async v=>{
 await a2.storage.set("meter-prefs",v);
 if(v.retention!==savedRetention){
  savedRetention=v.retention;
  if(prefs.retention===savedRetention){pruneCutoff=null;prune();}
 }
},$("save-state"));
const captureDefaults={dungeon:true,dummy:true,world:false,abyss:false,scope:"party",targets:"boss",protect:true,frames:false,dummySeconds:0};
const captureKeys=Object.keys(captureDefaults);
const trackingPresets={party:{...captureDefaults},all:{...captureDefaults,world:true,targets:"all"},abyss:{...captureDefaults,world:true,abyss:true,targets:"all"}};
const trackingNames={party:"Dungeon / Raid",all:"All PvE",abyss:"All PvE + Abyss",custom:"Custom"};
function trackingPreset(v){return Object.keys(trackingPresets).find(k=>captureKeys.every(key=>key==="dummySeconds"||v[key]===trackingPresets[k][key]))||"custom";}
function syncTrackingPreset(){const current=captureRead();$("capture-preset").value=trackingPreset(current);if(appliedPolicy)Companion.put($("active-tracking-preset"),"Tracking: "+trackingNames[trackingPreset(appliedPolicy)]);}
function captureRead(){return {...Object.fromEntries(captureKeys.map(k=>[k,typeof captureDefaults[k]==="boolean"?$("capture-"+k).checked:k==="dummySeconds"?Number($("capture-"+k).value):$("capture-"+k).value])),protect:true,frames:false};}
let appliedPolicy=null,trackingWriting=false,trackingMessage="",practiceState={active:false},practiceBusy=false;
function captureWarning(){const v=captureRead();$("capture-warning").hidden=!(v.abyss||v.scope==="nearby");}
function captureFields(v){for(const k of captureKeys){const e=$("capture-"+k),value=k==="frames"?false:k==="protect"?true:v?.[k]??captureDefaults[k];if(typeof captureDefaults[k]==="boolean")e.checked=typeof value==="boolean"?value:captureDefaults[k];else{e.value=String(value);if(!e.value)e.value=String(captureDefaults[k]);}}captureWarning();syncTrackingPreset();}
function captureSync(v){captureFields(v);appliedPolicy=captureRead();syncTrackingPreset();trackingSummary();}
function trackingNotice(message){trackingMessage=message;Companion.put($("capture-status"),message);trackingSummary();if(ready)paint(true);}
function trackingUi(){
 const active=appliedPolicy||captureDefaults,choice=pendingTracking?.policy||active;
 const describe=p=>![p.dungeon,p.dummy,p.world,p.abyss].some(Boolean)?"Tracking inactive":
  trackingNames[trackingPreset(p)]+" · "+({self:"Self only",party:"Self and party",nearby:"Observed nearby"})[p.scope];
 return {...choice,enabled:prefs.quickTracking!==false,mode:trackingPreset(choice),summary:describe(active),
  pending:pendingTracking?.version,custom:!!prefs.customTrackingPolicy,practice:practiceState.active||practiceBusy,
  busy:trackingWriting,message:trackingMessage};
}
function selectTrackingPreset(key){if(!Object.hasOwn(trackingPresets,key)&&key!=="custom")return;const current=captureRead();if(!pendingTracking&&trackingPreset(current)==="custom"){prefs={...prefs,customTrackingPolicy:current};storePrefs();}const next=key==="custom"?prefs.customTrackingPolicy:trackingPresets[key];if(!next){$("capture-custom").open=true;syncTrackingPreset();return;}captureFields({...next,dummySeconds:current.dummySeconds});void applyTracking();}
let trackingVersion=0;
let pendingTracking=null;
const pendingBox=MeterRender.el("section","meter-settings-group");
pendingBox.hidden=true;
const pendingText=MeterRender.el("p","");
pendingText.setAttribute("role","status");
const applyNow=MeterRender.el("button","","Apply now and restart measurement");
const cancelPending=MeterRender.el("button","","Cancel change");
pendingBox.append(pendingText,applyNow,cancelPending);
$("capture-preset").closest("label").after(pendingBox);
function clearPending(){
 pendingTracking=null;
 pendingBox.hidden=true;
}
cancelPending.onclick=()=>{clearPending();captureFields(appliedPolicy);trackingNotice("Tracking unchanged.");};
applyNow.onclick=()=>void applyTracking(true);
async function applyTracking(immediate=false){
 if(!appliedPolicy)return;
 if(practiceState.active||practiceBusy){clearPending();captureFields(appliedPolicy);trackingNotice("End practice before changing saved tracking.");return;}
 if(trackingWriting)return;
 clearPending();
 if(JSON.stringify(captureRead())===JSON.stringify(appliedPolicy)){trackingNotice("Tracking unchanged.");return;}
 if(!immediate&&live&&!live.idle&&!live.ended){
  pendingTracking={id:live.id,version:++trackingVersion,policy:captureRead()};
  pendingBox.hidden=false;
  pendingText.textContent="Changes will apply when this encounter ends. Current tracking continues.";
  trackingNotice("Tracking change queued for the next encounter.");
  return;
 }
 trackingWriting=true;renderPractice();trackingNotice("Saving tracking…");
 try{
  while(JSON.stringify(captureRead())!==JSON.stringify(appliedPolicy)){
   if(practiceState.active||practiceBusy){clearPending();captureFields(appliedPolicy);trackingNotice("End practice before changing saved tracking.");break;}
   const next=captureRead(),interrupted=!!(live&&!live.idle&&!live.ended);
   await a2.storage.set("meter-capture-policy",next);appliedPolicy=next;
   if(trackingPreset(next)==="custom"){prefs={...prefs,customTrackingPolicy:next};storePrefs();}
   syncTrackingPreset();trackingNotice(interrupted?"Tracking changed · previous measurement ended; new encounter starts.":"Tracking saved.");
  }
 }catch(e){captureFields(appliedPolicy);trackingNotice("Tracking not saved: "+String(e));}
 finally{trackingWriting=false;renderPractice();if(ready)paint(true);}
}
$("capture-preset").onchange=()=>selectTrackingPreset($("capture-preset").value);
for(const k of captureKeys)$("capture-"+k).addEventListener("change",()=>{captureWarning();syncTrackingPreset();void applyTracking();});
const historyKey=CompanionHistory.fightKey,historyLimit=CompanionHistory.capacity;
function summarize(v){const own=MeterLogic.rows(v).find(r=>r.own);return {id:v.id,key:historyKey(v.id),serverId:v.serverId,observedCount:MeterLogic.rows(v).length,unresolvedActors:v.unresolvedActors,captureIncomplete:v.captureIncomplete,rosterConfirmed:v.rosterConfirmed,initialHpPercent:v.initialHpPercent,groupCoverage:v.groupCoverage,observedOnly:v.observedOnly,skillDetailsComplete:v.skillDetailsComplete,detailsLimited:MeterLogic.coverage(v)==="Limited",dummy:v.dummy,dummySeconds:v.dummySeconds,session:v.session,targetName:v.targetName,attempt:v.attempt,outcome:v.outcome,start:v.start,last:v.last,duration:v.duration,total:v.total,performance:v.performance,ownDps:own?.dps,ownDamage:own?.damage,runLabel:v.runLabel,visitId:v.visitId,autoRunExcluded:v.autoRunExcluded,importOrigin:v.importOrigin,runHealing:own?.healing,runDeaths:own?.deaths,ownName:own?.name,mapId:v.mapId,npc:v.npc,captureScope:v.captureScope,truncated:v.truncated===true,...MeterLogic.historyMetadata(v)};}
const archive=CompanionHistory.open(a2.storage,summarize);
const finalBacklog=CompanionHistory.finalBacklog(a2.storage);
let backlogTimer=null,backlogBusy=false,backlogError="",backlogDelay=2000,refreshBacklog=false,writerStatus={message:"",count:0,failed:false};
function historyStatus(){
 const durable=finalBacklog.size(),isolated=finalBacklog.isolated(),failed=writerStatus.failed||!!backlogError||isolated>0;
 $("history-retry").hidden=!failed;
 $("history-save-status").textContent=[writerStatus.message||(writerStatus.count?writerStatus.count+" awaiting save":""),durable?durable+" pending on disk":"",isolated?isolated+" isolated journal slot(s); preserved for recovery":"",backlogError].filter(Boolean).join(" · ");
}
function scheduleBacklog(delay=0){
 if(backlogTimer!==null||backlogBusy)return;
 backlogTimer=setTimeout(()=>{
  backlogTimer=null;backlogBusy=true;
  void queueHistory(async()=>{
   await finalBacklog.load(refreshBacklog);refreshBacklog=false;
   if(finalBacklog.size())await finalBacklog.replayOne(record=>persistFight(record),MeterLogic.retentionStart(savedRetention));
   backlogError="";backlogDelay=2000;
  }).catch(e=>{backlogError=String(e.message||e);backlogDelay=Math.min(120000,backlogDelay*2);})
    .finally(()=>{backlogBusy=false;historyStatus();if(backlogError||finalBacklog.size())scheduleBacklog(backlogError?backlogDelay:0);});
 },delay);
}
function retryBacklog(){
 if(backlogTimer!==null){clearTimeout(backlogTimer);backlogTimer=null;}
 backlogDelay=2000;scheduleBacklog();
}
function showCommittedHistory(next){
 if(next===history)return;
 const oldLength=history.length;history=next;historyDirty=true;
 if(oldLength<Math.floor(historyLimit*.9)&&history.length>=Math.floor(historyLimit*.9))feedback("History: "+history.length+"/"+historyLimit+" encounters. Free space before recording stops; no saved fights are deleted automatically.");if(visible&&activeMeterTab==="history")void showCapacity();
 if(visible&&activeMeterTab==="history")showHistory();else if(visible&&activeMeterTab==="live"&&ready)renderLab(practiceViewForLab());
}
function queueHistory(task){
 const run=historyQueue.then(task);
 historyQueue=run.catch(e=>{showCommittedHistory(archive.current());feedback("History: "+String(e.message||e));});
 return run;
}
function archiveSnapshot(view){
 const {rollingPerformance,partyFrames,...saved}=view;
 if(saved.review){const {buffPrevious,buffLastIdentity,buffLastAt,...review}=saved.review;saved.review=review;}
 return saved;
}
async function persistFight(view,durable=false){
 showCommittedHistory(await archive.save(archiveSnapshot(view),{durable}));
}
async function removeHistory(entries){
 if(!entries.length)return;
 saves.forget(entries.map(e=>e.id));for(const e of entries)historyMetadataCache.delete(e.id);if(comparisonBase&&entries.some(e=>e.id===comparisonBase.id))comparisonBase=null;
 await finalBacklog.forget(entries.map(e=>e.id));
 showCommittedHistory(await archive.remove(entries));
 if(restoredLastId&&entries.some(e=>e.id===restoredLastId)){lastEncounter=null;restoredLastId=null;manualLast=false;detached.clear();paint(true);}
 saves.retry();retryBacklog();
 if(quickFight&&entries.some(x=>x.id===quickFight.id)){quickFight=null;quickToken++;detached.clear();paint(true);}
}
async function loadHistory(){
 showCommittedHistory(await archive.recover());
 const legacy=await a2.storage.get("meter-history");
 if(!Array.isArray(legacy))return;
 for(const fight of legacy){
  if(fight?.id&&Array.isArray(fight.rows)&&!history.some(entry=>entry.id===fight.id))await persistFight(fight);
 }
 await a2.storage.set("meter-history",null);
}

let detailSize=null,detailSession=0,autoDummyDetailId=null,detailAutoFit=false;
const detailSizeValue=v=>v&&Number.isFinite(v.width)&&Number.isFinite(v.height)?{width:Math.max(380,Math.min(4000,Math.round(v.width))),height:Math.max(260,Math.min(4000,Math.round(v.height)))}:null;
const saveDetailSize=Companion.latest(v=>a2.storage.set("meter-detail-size",v),feedback);
$("detail-lock").onchange=async()=>{const node=$("detail-lock"),value=node.checked;node.disabled=true;try{await a2.widgets.send("player-details",{detailControl:"lock",locked:value});}catch(e){node.checked=!value;feedback(String(e));}finally{node.disabled=false;}};
const overlay=Companion.overlay("meter",{width:398,height:115},feedback),detailOverlay=Companion.overlay("player-details",()=>detailSize||{width:500,height:760},feedback);
async function showCapacity(){
 const node=$("history-capacity");
 const count=history.length;
 node.textContent=count+" / "+historyLimit+" encounters";
 let warning=count>=historyLimit?" · Full: new fights cannot be saved":count>=Math.floor(historyLimit*.9)?" · Nearly full":"";
 try{
  const c=await a2.storage.get("meter-capacity");
  if(c?.max>0){
   node.textContent=history.length+" / "+historyLimit+" encounters · "+(c.bytes/1048576).toFixed(1)+" / "+(c.max/1048576).toFixed(0)+" MB normal storage budget";
   if(c.bytes>=c.max||c.keys>=c.limit)warning=" · Storage budget reached; free space to record new fights";
   else if(c.bytes>=c.max*.9||c.keys>=c.limit*.9)warning=" · Nearly full";
  }
 }catch{node.textContent+=" · Storage size unavailable";}
 node.textContent+=warning;
}
const saves=CompanionHistory.writer((view,current,final)=>queueHistory(async()=>{
 if(!current()||(view.last||view.start||0)<MeterLogic.retentionStart(prefs.retention))return;
 if(final){
  // Stage independently of archive capacity, then release the RAM job.
  await finalBacklog.stage(archiveSnapshot(view));historyStatus();scheduleBacklog();
 }else{
  await finalBacklog.load();
  if(current()&&!finalBacklog.has(view.id))await persistFight(view);
 }
}),state=>{
 writerStatus=state;historyStatus();
 if(state.message)feedback(state.message);
});
$("history-retry").onclick=()=>{refreshBacklog=true;saves.retry();retryBacklog();};
function saveSignature(view){
 return JSON.stringify([view.id,view.last,view.idle,view.ended,view.outcome,view.serverId,view.visitId,view.attempt,view.skillDetailsComplete,view.mapId,view.npc,view.initialHpPercent,view.partySize,view.captureScope,view.rosterConfirmed,view.groupCoverage,view.captureIncomplete,view.unresolvedActors,view.observedOnly,view.truncated,view.detailsLimited,view.dummy,view.dummySeconds,
  MeterLogic.rows(view).map(r=>[r.id,r.damage,r.dead,r.deaths,r.misses,r.resists,r.healing,r.damageTaken,r.omitted,r.partialSkills,r.own]),view.performance,view.castOrder?.length,view.castOrder?.at(-1),view.deathRecaps?.length,view.deathRecaps?.at(-1)?.[0],view.review?.buffTicks,view.review?.events?.at(-1)?.ms,view.review?.buffMarkers?.at(-1)?.ms,view.bossCasts?.at(-1),view.staggerWindows?.map(w=>[w.end,w.rows?.map(r=>r.damage)]),MeterLogic.rows(view).map(r=>r.observedCasts?.map(c=>c.count))]);
}
function remember(view,force=false){
 if(!prefs.record||!view?.id||!MeterLogic.rows(view).length)return;
 if(view.skillDetailsComplete===false&&!force)return;
 if(view.skillDetailsComplete===false)feedback("Saving partial details. A skill checkpoint was missed.");
 if(!force&&Date.now()-lastArchive<15000)return;
 const sig=saveSignature(view);if(force?sig===lastFinalSaved:sig===lastSaved)return;
 // A final must upgrade an identical live checkpoint to a durable write.
 if(saves.add(view,force)){lastSaved=sig;if(force)lastFinalSaved=sig;lastArchive=Date.now();}
}
function details(r){const v=previewMode?MeterLogic.demo():practiceViewForLab()||live||retained;embedded.select(v,r);syncDetailWatch();$("detail").textContent="";MeterDetails.render($("skills"),r,{...v,classArtwork:prefs.classArtwork});}
function prune(){
 if(prefs.retention!==savedRetention||pruneInFlight||Date.now()<pruneRetryAt)return;
 const cutoff=MeterLogic.retentionStart(savedRetention);if(cutoff===pruneCutoff||!cutoff)return;
 pruneInFlight=true;
 void queueHistory(async()=>{
  if(savedRetention!==prefs.retention||cutoff!==MeterLogic.retentionStart(savedRetention))return;
  const old=history.filter(f=>(f.last||f.start||0)<cutoff);
  await removeHistory(old);
  if(selected&&old.some(f=>f.id===selected.id)){selected=null;historyDetailId=null;renderHistoryReport(true);}
  pruneCutoff=cutoff;pruneRetryAt=0;
 }).catch(()=>{pruneRetryAt=Date.now()+5000;}).finally(()=>{pruneInFlight=false;});
}
const historyMetadataCache=new Map();let historyIndexBusy=false,comparisonBase=null;
const historyFilterIds=["history-content","history-search","history-sort","history-outcome","history-period","history-from","history-to","history-player","history-class"];
let historyQuick="recent";
function filteredHistory(){return MeterLogic.historyFilter(history.map(f=>Array.isArray(f.players)?f:{...f,...historyMetadataCache.get(f.id)}),{content:$("history-content").value,search:"",sort:"recent",outcome:$("history-outcome").value,period:$("history-period").value,from:$("history-from").value,to:$("history-to").value,player:"",job:"",type:""});}
for(const button of document.querySelectorAll("[data-history-quick]"))button.onclick=()=>{historyQuick=button.dataset.historyQuick;for(const b of document.querySelectorAll("[data-history-quick]"))b.setAttribute("aria-pressed",String(b===button));$("history-outcome").value=["kill","wipe"].includes(historyQuick)?historyQuick:"all";$("history-sort").value="recent";historyPage=0;showHistory();};
$("history-outcome").addEventListener("change",()=>{historyQuick=["kill","wipe"].includes($("history-outcome").value)?$("history-outcome").value:"recent";for(const b of document.querySelectorAll("[data-history-quick]"))b.setAttribute("aria-pressed",String(b.dataset.historyQuick===historyQuick));});
let compareRequest=0;
function syncCompareChoices(){const select=$("history-compare-select"),choices=history.filter(f=>f.id!==selected?.id&&f.id!==live?.id),signature=JSON.stringify(choices.map(f=>[f.id,f.last,f.targetName]));if(select.dataset.signature!==signature){select.dataset.signature=signature;select.replaceChildren(new Option("Select a comparison",""),...choices.map(f=>new Option((f.targetName||"Encounter")+" · "+(Number.isFinite(f.last)?new Date(f.last).toLocaleString():"Saved fight"),String(f.id))));}select.value=comparisonBase&&comparisonBase.id!==selected?.id?String(comparisonBase.id):"";select.disabled=!selected||!choices.length;select.hidden=select.disabled;document.querySelector('label[for="history-compare-select"]').hidden=select.disabled;}
function drawComparison(){syncCompareChoices();const node=$("history-comparison");$("history-unpin").hidden=!comparisonBase;$("history-pin").disabled=!selected;node.textContent="";if(!comparisonBase||!selected)return;if(comparisonBase.id===selected.id){node.textContent="Baseline: "+(comparisonBase.targetName||"Encounter")+". Select another saved encounter to compare.";return;}const c=MeterLogic.compareFights(comparisonBase,selected);if(!c){node.textContent="Personal combat data is unavailable for one encounter.";return;}const delta=n=>Number.isFinite(n)?(n>=0?"+":"−")+MeterLogic.fmt(Math.abs(n)):"—";node.textContent="Compared with "+(comparisonBase.targetName||"Encounter")+" · DPS "+delta(c.dps)+" · Damage "+delta(c.damage)+" · Duration "+(Number.isFinite(c.duration)?(c.duration>=0?"+":"−")+MeterLogic.elapsed(Math.abs(c.duration)):"—")+(c.comparable?"":" · Different encounter conditions or partial capture; not a like-for-like comparison.");const pairs=Object.entries(c.changes);if(pairs.length){const grid=document.createElement("div");grid.className="effect-compare";const labels={crit:"Direct crit",double:"Double",perfect:"Perfect",multi:"Multi-hit",front:"Front",back:"Back",shield:"Shield block",parry:"Parry",perfectBlock:"Perfect block"};for(const [k,v] of pairs){const row=document.createElement("span");row.textContent=labels[k]+": "+(v>=0?"+":"−")+Math.abs(v).toFixed(1)+" pp";grid.append(row);}node.append(grid);}if(c.training){const note=document.createElement("small");note.textContent=c.comparable&&c.sameDuration?"Matching dummy duration. Keep gear, buffs, rotation and target conditions controlled when testing a stat.":"For meaningful dummy testing, compare the same character, target, capture scope and duration.";const a=comparisonBase.performance||{},b=selected.performance||{};for(const [key,label] of [["pveAccuracyStat","PvE Accuracy"],["effectiveCriticalStat","Critical Hit (effective)"],["accuracyStat","Raw accuracy bonus (legacy)"],["criticalStat","Raw critical rating (legacy)"]])if(Number.isFinite(a[key])&&Number.isFinite(b[key]))note.textContent+=" · "+label+" "+Math.round(a[key])+" → "+Math.round(b[key]);node.append(note);}}
function showHistory(){const sort=$("history-sort").value,personal=f=>Number.isFinite(f.ownDps)?f.ownDps:null,list=filteredHistory();$("history-custom").hidden=$("history-period").value!=="custom";const unknown=history.filter(f=>!Array.isArray(f.players)&&!historyMetadataCache.has(f.id)).length;Companion.put($("history-filter-count"),list.length+" of "+history.length+" fights");$("history-index").hidden=!unknown;Companion.put($("history-index-note"),unknown?unknown+" older fights can be indexed for player filters.":"");const pages=Math.max(1,Math.ceil(list.length/12));$("history-page").parentElement.hidden=pages<2;historyPage=Math.min(historyPage,pages-1);const nodes=[],visitCounts=new Map();if(sort==="recent"||sort==="oldest"){for(const f of history){const key=f.id!==live?.id?MeterLogic.visitKey(f):null;if(key)visitCounts.set(key,(visitCounts.get(key)||0)+1);}}let day="",previousVisit=null;for(const f of list.slice(historyPage*12,historyPage*12+12)){const date=f.last?new Date(f.last).toLocaleDateString(): "Unknown date";if((sort==="recent"||sort==="oldest")&&date!==day){nodes.push(MeterRender.el("h3","history-date",date));day=date;previousVisit=null;}const visit=f.id!==live?.id?MeterLogic.visitKey(f):null;if((sort==="recent"||sort==="oldest")&&visit&&visit!==previousVisit){const count=visitCounts.get(visit);if(count)nodes.push(MeterRender.el("h3","history-date","Dungeon visit · "+count+(count===1?" encounter":" encounters")));}previousVisit=visit;const b=MeterRender.el("button","history-card");b.type="button";b.dataset.coverage=MeterLogic.coverage(f);b.title=b.dataset.coverage+" coverage";b.setAttribute("aria-current",String(selected?.id===f.id));b.append(MeterRender.el("strong","",f.targetName||"Encounter"),MeterRender.el("strong","history-score",MeterLogic.fmt(personal(f))+" DPS"),MeterRender.el("small","",(f.attempt?"Try "+f.attempt+" · ":"")+(f.outcome==="wipe"?"Wipe · ":f.outcome==="kill"?"Clear · ":f.outcome==="timed"?"Timed · ":"")+MeterLogic.elapsed(f.duration)+" · "+MeterLogic.fmt(f.total)+" total · "+(f.last?new Date(f.last).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"}):"")),MeterRender.el("small","history-score",(Number.isFinite(f.performance?.ping)?Math.round(f.performance.ping)+" ms":"—")+" · "+(Number.isFinite(f.performance?.fps)?Math.round(f.performance.fps)+" FPS":"—")));b.onclick=async()=>{const token=++historyLoad;try{const fight=await a2.storage.get(f.key);if(token!==historyLoad)return;if(!fight||!Array.isArray(fight.rows)){feedback("Saved encounter details are unavailable.");return;}cancelSingleDelete();selected=fight;historyDetailId=MeterLogic.rows(fight).find(r=>r.own)?.id??MeterLogic.rows(fight)[0]?.id??null;historyDirty=true;renderHistoryReport(true);showHistory();if(matchMedia("(max-width: 800px)").matches)$("history-back").focus({preventScroll:true});}catch(e){feedback(String(e));}};nodes.push(b);}if(!nodes.length)nodes.push(MeterRender.el("p","empty","No recorded fights match."));$("history").replaceChildren(...nodes);$("history-page").textContent=(historyPage+1)+" / "+pages+" · "+list.length+" fights";$("history-prev").disabled=historyPage===0;$("history-next").disabled=historyPage>=pages-1;historyDirty=false;drawComparison();}
function renderHistoryReport(force=false){
 drawComparison();if(selected)CombatReview.render(selected,comparisonBase,history);if($("report-preview").dataset.id!==String(selected?.id??"")){$("report-preview").dataset.id=String(selected?.id??"");$("report-preview").textContent="";}renderRun();const report=$("history-report"),workspace=$("history-workspace");report.hidden=!selected;$("history-empty").hidden=!!selected;workspace.classList.toggle("has-report",!!selected);$("history-back").hidden=!selected;
 const deletable=!!selected&&selected.id!==live?.id&&history.some(f=>f.id===selected.id);$("history-delete").hidden=!deletable||!!deleteEntry;$("history-delete").disabled=deleteBusy;if(!deletable&&deleteEntry)cancelSingleDelete();
 if(!selected){historyReportSig="";$("history-skills").replaceChildren();return;}
 const sig=JSON.stringify([selected.id,historyDetailId,prefs.metric,prefs.cp,prefs.share,selected.last,selected.total,history.length,history[0]?.id]);if(!force&&sig===historyReportSig)return;historyReportSig=sig;
 Companion.put($("history-title"),MeterLogic.encounterLabel(selected));const pb=MeterLogic.personalBest(history,selected);Companion.put($("history-date-label"),(Number.isFinite(selected.last)?new Date(selected.last).toLocaleString():"Saved encounter")+" · "+MeterLogic.coverage(selected)+" coverage"+(pb? " · Personal best (matching recorded clears): "+MeterLogic.fmt(pb.ownDps)+" DPS":""));
 StandbyCard.setWallpaper($("history-preview"),wallpaper,prefs.standbyScene);
 MeterRender.render($("history-preview"),selected,{...prefs,width:398,scale:100,opacity:100,overall:100,motion:false,playerFilter:"all",showNow:false,historyView:true},r=>{historyDetailId=r.id;renderHistoryReport(true);});
 const actor=MeterLogic.rows(selected).find(r=>r.id===historyDetailId);$("history-detail-hint").hidden=!!actor;if(actor)MeterDetails.render($("history-skills"),actor,{...selected,classArtwork:prefs.classArtwork,detailStatus:"History"});else $("history-skills").replaceChildren();
}
function syncBossSettings(){window.parent.postMessage({type:"mrez-boss-settings-visible",visible:activeMeterTab==="settings"&&$("settings-pages-boss-tab")?.getAttribute("aria-selected")==="true"},"*");}
function selectMeterTab(tab){if(!["live","history","pvp","settings","appearance"].includes(tab))return;if(tab!=="settings")cancelRetention();if(tab!=="appearance"){cancelPresetReview();discardDraft(false)}if(tab!=="history"){cancelClear();cancelSingleDelete();}activeMeterTab=tab;queueMicrotask(syncBossSettings);const save=$("save-state");if(tab==="appearance")$("meter-appearance").prepend(save);else if(tab==="settings")$("meter-panel-settings").querySelector(".section-head").after(save);for(const b of document.querySelectorAll("[data-meter-tab]")){const active=b.dataset.meterTab===tab;b.setAttribute("aria-selected",String(active));$("meter-panel-"+b.dataset.meterTab).hidden=!active;}if(tab==="history"){void showCapacity();showHistory();renderHistoryReport(true);}paint(true);}
for(const b of document.querySelectorAll("[data-meter-tab]"))b.onclick=()=>selectMeterTab(b.dataset.meterTab);
$("open-visuals").onclick=()=>selectMeterTab("appearance");
$("history-back").onclick=()=>{cancelSingleDelete();historyLoad++;selected=null;historyDetailId=null;renderHistoryReport(true);showHistory();$("history-content").focus({preventScroll:true});};
let detailWatchSignature="";function syncDetailWatch(){if(typeof a2.meterDetails!=="function")return;const ids=prefs.record?[null,null]:[visible&&activeMeterTab==="live"&&!previewMode?embedded.id():null,prefs.overlay&&!quickFight?detached.id():null];const sig=JSON.stringify([live?.id,ids,prefs.record]);if(sig===detailWatchSignature)return;detailWatchSignature=sig;void a2.meterDetails(ids).catch(()=>{if(detailWatchSignature===sig)detailWatchSignature="";});}
function paint(force=false){if(!ready)return;syncPreviewLoop();scheduleIdlePaint();if(visible&&activeMeterTab==="pvp"&&force)renderPvp();
 if(visible&&activeMeterTab==="live")trackingEvidence();
 const shown=currentDisplay();
 if(!prefs.overlay)detached.clear();
 if(prefs.overlay&&!quickFight&&live?.dummy===true&&!live.idle&&!live.ended&&live.id!=null&&autoDummyDetailId!==live.id){const own=MeterLogic.rows(live).find(r=>r.own&&Number(r.damage)>0);if(own){autoDummyDetailId=live.id;detailAutoFit=true;detailSession++;detached.select(live,own);}}
 const windowData=detached.update(quickFight||(manualLast?lastEncounter:null)||live||retained,!!quickFight);
 const practiceView=practiceViewForLab();const panelData=visible&&activeMeterTab==="live"?embedded.update(practiceView):null;
 syncDetailWatch();
 paintDetails(windowData);
 if(visible&&activeMeterTab==="live"){renderLab(practiceView);const sig=practiceView;if(force||sig!==lastPaint){lastPaint=sig;StandbyCard.setWallpaper($("preview"),wallpaper,prefs.standbyScene);if(MeterLogic.rows(practiceView).length>1)MeterRender.render($("preview"),practiceView,{...resolveTheme("dummy"),width:Math.min(680,Math.max(260,$("meter-panel-live").clientWidth-44)),scale:100,opacity:100,overall:100,enrageDurations,historyView:false},details);
 if(panelData)MeterDetails.render($("skills"),panelData.row,{...panelData.view,classArtwork:prefs.classArtwork,detailStatus:panelData.status});}}if(visible&&activeMeterTab==="history"&&(historyDirty||force)){showHistory();renderHistoryReport(false);}
 if(visible&&activeMeterTab==="appearance"){
  const sig=JSON.stringify([StandbyCard.profile(character,standbyTelemetry,prefs.performanceWindow),wallpaperRevision]);
  if(force||sig!==appearanceSig){
   appearanceSig=sig;
   if(force||$("visual-preview-state").value==="standby")paintAppearance();
   paintStandby(prefs);
  }
 }else if(visible&&activeMeterTab==="settings"&&force)updateColumnNotes();
 // Keep the same widget and screen position when switching between views.
 const hasIdentity=!!(typeof character?.name==="string"&&character.name.trim());
 const output=MeterLogic.meterOutput({prefs,gameRunning,quickFight,shown,live,telemetry:standbyTelemetry,hasIdentity,standbyForIdle});
 if(visible&&activeMeterTab==="appearance")Companion.put($("standby-eligibility"),output.reason);
 if(visible&&activeMeterTab==="settings")Companion.put($("idle-effective"),"Currently: "+(output.kind==="fight"?"Combat results. ":output.kind==="standby"?"Standby. ":"No meter window. ")+output.reason);
 if(output.kind==="standby"){
   const standby={...StandbyCard.profile(character,standbyTelemetry,prefs.performanceWindow),pvp:pvpCollapsed?null:pvp?.view()||null};
   const accessories=MeterLogic.abyssAccessories(standbyTelemetry?.mapId,null,standbyTelemetry?.objectiveView,standby.pvp);
   const look=MeterLogic.standbyLook(prefs);
   const {width,scale,lock,opacity,overall,animation,motion}=look;
   const card=Object.fromEntries(Object.keys(MeterLogic.standbySpecs).map(k=>[k,look[k]]));
   void overlay({standby,accessories,wallpaperRevision,...(musicEnabled?{musicEnabled:true}:{}),prefs:{width,scale,lock,opacity,overall,animation,motion,motionEntry:reduceMotion?"off":look.motionEntry,motionSpeed:look.motionSpeed,motionProtect:look.motionProtect,...card,classArtwork:look.classArtwork,standbyScene:look.standbyScene,livePvePlacement:prefs.livePvePlacement,livePveAccuracy:prefs.livePveAccuracy,livePveCritical:prefs.livePveCritical,standbyInfo:look.standbyInfo,canShowLast:!!lastEncounter||!!MeterLogic.savedLastEntry(history,MeterLogic.retentionStart(prefs.retention)),meterKeys:prefs.meterKeys,trackingUi:trackingUi()}});
   return;
 }
 // Only compact fight summaries cross the overlay bridge; skills stay in the dashboard.
 if(output.kind==="hidden"){void overlay(null);return;}
 const displayed=quickFight||shown,best=displayed.ended&&displayed.outcome==="kill"&&MeterLogic.coverage(displayed)==="Good"?MeterLogic.personalBest(history,displayed):null,{targetSummary,review,notes,session,timeline,ownCasts,castOrder,castOrderPartial,deathRecaps,deathSkillNames,ownTimeline,ownTimelinePartial,sampleAt,hpAgeMs,...summary}=displayed,view={...summary,livePveStats:!quickFight&&gameRunning?MeterLogic.livePveStats(character,standbyTelemetry):null,personalBest:!!best&&best.id===displayed.id,detailsLimited:MeterLogic.coverage(displayed)==="Limited",hpAgeMs:hpAgeMs>5000?5001:hpAgeMs==null?null:0,rows:MeterLogic.rows(displayed).map(({skills,healSkills,healTargets,omitted,effectsV1,...r})=>r)};const accessories=MeterLogic.abyssAccessories(standbyTelemetry?.mapId,quickFight?{history:true}:view,standbyTelemetry?.objectiveView,pvpCollapsed?null:pvp?.view()||null);void overlay({view,accessories,wallpaperRevision,...(musicEnabled?{musicEnabled:true}:{}),prefs:{...combatPrefs(displayed),trackingUi:trackingUi(),reportBoss,canShowStandby:hasIdentity&&MeterLogic.meterOutput({prefs,gameRunning,quickFight,shown,live,telemetry:standbyTelemetry,hasIdentity:true,standbyForIdle:true}).kind==="standby",enrageDurations,historyView:!!quickFight,historyId:quickFight?.id||"",quickHistory:history.slice(0,10).map(({id,targetName,ownDps})=>({id,targetName,ownDps}))}});
}
// Keep the detached window alive independently of meter visibility, target
// selection and standby. Only the selected actor crosses the details bridge.
function paintDetails(current){
 if(!current){void detailOverlay(null);return;}
 const {row:detail,view:v,status:detailStatus}=current;
 const {id,start,targetName,duration,performance,truncated,captureScope,observedOnly,timeline,serverId,mapId,npc,initialHpPercent,rosterConfirmed,groupCoverage,captureIncomplete,unresolvedActors,partySize,skillDetailsComplete,detailsLimited,dummy,dummySeconds,outcome,idle,ended,retained}=v;
 const rows=MeterLogic.rows(v).map(({id,damage,own,omitted,partialSkills})=>({id,damage,own,omitted,partialSkills}));
 void detailOverlay({detail,detailSize,detailSession,autoFit:detailAutoFit,view:{classArtwork:prefs.classArtwork,id,start,targetName,duration,performance:detail.own?performance:null,
  truncated,captureScope,observedOnly,timeline,serverId,mapId,npc,initialHpPercent,rosterConfirmed,groupCoverage,captureIncomplete,unresolvedActors,partySize,skillDetailsComplete,detailsLimited,dummy,dummySeconds,outcome,idle,ended,retained,ownCasts:detail.own?v.ownCasts:[],castOrder:detail.own?v.castOrder:[],castOrderPartial:detail.own?v.castOrderPartial:false,deathRecaps:detail.own?v.deathRecaps:[],deathSkillNames:detail.own?v.deathSkillNames:null,ownTimeline:detail.own?v.ownTimeline:null,ownTimelinePartial:detail.own?v.ownTimelinePartial:true,review:{markers:v.review?.markers,buffMarkers:detail.own?v.review?.buffMarkers:[]},rows,detailStatus}});
}
let buffSample=null;
a2.on("companionBuffSample",data=>{buffSample={...data,at:Date.now()};});
a2.on("companionMeter",v=>{if(!ready||v&&v.id===finalPracticeId)return;if(v&&(!v.idle||live?.id!==v.id)){standbyForIdle=false;manualLast=false;}if(live?.id&&live.id!==v?.id){lastEncounter=MeterLogic.freezeEncounter(live);restoredLastId=null;if(live.dummy&&live.id!==practicePriorId)practiceResult=lastEncounter;remember(live,true);if(!v&&prefs.preserveEncounter){retained=MeterLogic.freezeEncounter(live);idleSince??=Date.now();}else{retained=null;idleSince=null;}}if(live?.id!==v?.id){peak=0;}if(live?.id!==v?.id){quickFight=null;quickToken++;acc=null;const key=v?.mapId+":"+v?.npc;$("enrage-seconds").value=String(enrageDurations[key]||0);}live=v&&typeof v==="object"?CombatReview.ingest(v,live,buffSample):null;
 if(pendingTracking&&(!live||live.idle||live.ended||pendingTracking.id!==live.id))void applyTracking();
 if(live){retained=null;if(live.idle)idleSince??=Date.now();else idleSince=null;}prune();if(live){acc=MeterLogic.sample(acc,live);live={...live,performance:MeterLogic.averages(acc)};const me=MeterLogic.rows(live).find(r=>r.own);if(Number.isFinite(me?.dps)){peak=Math.max(peak,me.dps);live={...live,peak};}remember(live,live.idle===true);if(live.idle){lastEncounter=MeterLogic.freezeEncounter(live);restoredLastId=null;}if(practiceState.active&&live.dummy&&live.id!==practicePriorId){stopPracticeCountdown();if(live.outcome==="timed"&&!practiceBusy){practiceResult=MeterLogic.freezeEncounter(live);void changePractice(false);}}}paint();});
a2.on("companionMeterReset",()=>{forgetEncounter(true);paint(true);});
a2.on("companionOpenSettings",()=>{selectMeterTab("settings");$("settings-pages-general-tab")?.click();});
a2.on("companionOpenBossSettings",()=>{selectMeterTab("settings");$("settings-pages-boss-tab")?.click();});
a2.on("visible",v=>{visible=v!==false;syncPreviewLoop();if(visible)paint(true);else{cancelClear();cancelSingleDelete();cancelPresetReview();}});
a2.on("character",value=>{
 if(character?.name&&value?.name&&(character.name!==value.name||character.serverId&&value.serverId&&character.serverId!==value.serverId)){
  forgetEncounter();practiceResult=null;finalPracticeId=null;buffSample=null;
 }
 const oldIdentity=PvpSessions.identity(character),identityChanged=oldIdentity!==PvpSessions.identity(value);if(identityChanged&&oldIdentity){standbyTelemetry=null;pvpPending=[];}character=value;if(pvp){if(pvp.character(value))pvpChanged();if(identityChanged){pvpAccuracy.reset();pvpCollapsed=false;pvpSelected=null;schedulePvp();}}paint(identityChanged);
});
a2.on("companionNextEvent",value=>{
 nextStandbyEvent=value&&typeof value.name==="string"&&Number.isFinite(value.at)?{name:value.name.slice(0,100),at:value.at,seen:Date.now()}:null;
 if(standbyTelemetry)standbyTelemetry={...standbyTelemetry,nextEvent:nextStandbyEvent};
});
a2.on("companionStandby",value=>{
 const wasOutside=standbyTelemetry?.outside===true;
 standbyTelemetry={...value,nextEvent:nextStandbyEvent};if(pvp?.area(value?.mapId)){pvpCollapsed=false;pvpChanged();schedulePvp();paint(true);}
 if(Object.hasOwn(value||{},"practice"))syncPractice(value.practice);
 if(!live||live.idle||wasOutside||value?.outside||activeMeterTab==="appearance")paint();
});
a2.on("game",value=>{
 gameRunning=value?.running===true;
 if(!gameRunning){pvpAccuracy.reset();pvpCollapsed=false;if(pvp?.disconnect())pvpChanged();pvpPending=[];character=null;schedulePvp();syncPractice({active:false},true);buffSample=null;standbyTelemetry=null;forgetEncounter();renderPvp();}
 paint();
});
// The select remains the single preference binding (including reset/import).
const auraChoices=new Map();
function setupAuraChoices(){
 const select=$("auraTheme"),grid=document.createElement("div");
 grid.className="aura-choices";
 grid.setAttribute("role","group");
 grid.setAttribute("aria-label","Dynamic Aura collection");
 for(const option of select.options){
  if(option.value==="off")continue;
  const button=document.createElement("button");
  button.type="button";
  button.dataset.aura=option.value;
  button.className="aura-choice";
  const sample=document.createElement("span");
  sample.className="aura-sample";
  sample.setAttribute("aria-hidden","true");
  const tag=document.createElement("span");
  tag.className="aura-tag";
  tag.textContent="MrEz";
  const motif=document.createElement("span");
  motif.className="aura-motif";
  sample.append(motif,tag);
  button.append(sample,option.text);
  button.addEventListener("click",()=>{
   select.value=option.value;
   select.dispatchEvent(new Event("change",{bubbles:true}));
  });
  grid.append(button);
  auraChoices.set(option.value,button);
 }
 select.closest(".setting").after(grid);
}
setupAuraChoices();
// Use the live CSS for every swatch. Only deliberate activation writes preferences.
const materialPairs=[
 ["Obsidian Precision","ink","precision"],["Imperial Silk","satin","light"],
 ["Royal Gem","deep-gem","crystal"],["Titanium","metal","precision"],
 ["Celestial","light-glass","divine"],["Inferno","brush-stroke","fire"],
 ["Tideglass","cut-crystal","water"],["Phantom","velvet","shadow"],
 ["Arc Reactor","energy","lightning"],["Glacier","frosted","frost"],
 ["Minimal Pro","minimal","off"],["Astral","glass","aether"]
];
const materialGroups={
 barFill:{Essential:"original solid gradient minimal outline ink",Materials:"satin velvet metal gloss glass light-glass frosted deep-gem cut-crystal brush-stroke",Patterns:"stripe segment carbon",Animated:"energy pulse liquid holographic"},
 barEdge:{Essential:"off line precision fade",Lighting:"light glow spark",Elemental:"fire water frost lightning crystal",Fantasy:"divine shadow aether"}
};
const swatches=[];
let materialHover=null;
function setupMaterials(){
 const make=MeterRender.el,box=make("section","material-picker");
 $("barIntensity").closest(".setting").title="Adjust bar brightness without changing transparency.";
 $("edgeWidth").closest(".setting").title="Auto selects a width for each edge.";
 $("edgeParticles").closest(".setting").title="Controls the spacing of particles within the edge.";
 $("barFill").closest(".setting").before(box);
 function choose(label,patch,grid){
  const button=make("button","material-choice"),sample=make("span","meter material-sample");
  button.type="button";sample.setAttribute("aria-hidden","true");
  const row=make("span","meter-row"),bar=make("span","meter-bar");
  bar.append(make("span","meter-elemental-edge"));row.append(bar);sample.append(row);
  button.append(sample,make("span","material-label",label));grid.append(button);
  swatches.push({button,sample,patch});
  const enter=()=>{materialHover=patch;paintAppearance();};
  const leave=()=>{if(materialHover===patch){materialHover=null;paintAppearance();}};
  button.onpointerenter=enter;button.onpointerleave=leave;button.onblur=leave;
  button.onfocus=()=>{if(button.matches(":focus-visible"))enter();};
  button.onclick=()=>{materialHover=null;applyLook({...MeterLogic.appearance(prefs),...patch},appearanceBase);};
 }
 for(const [key,groups] of Object.entries(materialGroups)){
  const select=$(key),title=make("div","material-title"),reset=make("button","","Reset");
  select.closest(".setting").hidden=true;
  reset.title="Restore tuning for the current selection";reset.type="button";reset.setAttribute("aria-label",key==="barFill"?"Reset material":"Reset edge");
  reset.onclick=()=>{
   const keys=key==="barFill"?["barTexture","barSheen","materialDepth"]:["edgeIntensity","edgeOpacity","edgeSpeed","edgeWidth","edgeColor","edgeTint","edgeParticles","effectSync"];
   applyLook({...MeterLogic.appearance(prefs),...Object.fromEntries(keys.map(k=>[k,defaults[k]]))},appearanceBase);
  };
  const panel=make("section","material-section");panel.dataset.material=key;box.append(panel);
  title.append(make("strong","",key==="barFill"?"Bar fill":"Bar edge"),reset);panel.append(title);
  for(const [name,ids] of Object.entries(groups)){
   const grid=make("div","material-grid");panel.append(make("div","material-category",name),grid);
   for(const id of ids.split(" "))choose([...select.options].find(o=>o.value===id).textContent,{[key]:id},grid);
  }
 }
 const pairs=make("section","material-pairs"),grid=make("div","material-grid");
 pairs.dataset.material="pairs";pairs.append(grid);box.append(pairs);
 for(const [name,barFill,barEdge] of materialPairs)choose(name,{barFill,barEdge},grid);
}
function syncMaterials(){
 const job=MeterLogic.visualColor("cleric",prefs);
 const rtl=prefs.barDirection==="right";
 const angles={horizontal:rtl?"270deg":"90deg",reverse:rtl?"90deg":"270deg",vertical:"180deg",diagonal:rtl?"225deg":"135deg"};
 for(const {button,sample,patch} of swatches){
  const s={...prefs,...patch};
  button.setAttribute("aria-pressed",String(Object.keys(patch).every(k=>prefs[k]===patch[k])));
  sample.dataset.barFill=s.barFill;sample.dataset.barEdge=s.barEdge;sample.dataset.barDirection=s.barDirection;
  sample.style.setProperty("--v-angle",angles[s.gradientDirection]);
  sample.style.setProperty("--job",job);sample.style.setProperty("--class-hue",MeterLogic.color("cleric"));
  sample.style.setProperty("--v-sheen",s.barSheen/100);sample.style.setProperty("--v-texture",s.barTexture/100);
  sample.style.setProperty("--v-gradient-start",s.gradientStart);sample.style.setProperty("--v-gradient-end",s.gradientEnd);
  sample.classList.toggle("v-custom-gradient",s.customGradient);
  sample.classList.toggle("no-motion",s.animation==="instant"||!s.motion);
  MeterRender.materialStyle(sample,s);
 }
}
function paintAppearance(overrides={}){
 const before=$("appearance-before");before.disabled=!undoLook&&!lookDraft;
 const comparing=before.getAttribute("aria-pressed")==="true";
 const look=managed(comparing?{...prefs,...(lookDraft?{}:undoLook?.values)}:{...prefs,...lookDraft?.patch,...previewOverrides,...overrides,...materialHover});
 for(const [theme,button] of auraChoices){
  button.setAttribute("aria-pressed",String(theme===look.auraTheme));
  MeterRender.stylePlate(button,look);
 }
 const scope=$("visual-preview-state").value==="standby"?"standby":themeScope(live),key=contentThemes[scope];
 $("effective-theme").textContent=(comparing?"Previewing previous look · ":lookDraft?"Previewing changes to base · ":"Editing base · ")+scope+" uses "+(key?(presetLabels[key]||key.replace(/^custom:/,""))+" ("+themeScopeText(scope).toLowerCase()+" override; overridden base edits may not appear in game)":"base appearance");
 const stand=$("visual-preview-state").value==="standby";$("appearance-replay").disabled=stand;$("visual-preview-size").disabled=stand||$("visual-preview-state").value==="lengths";$("appearance-live-preview").hidden=stand;$("visual-standby-preview").hidden=!stand;$("appearance-live-preview").parentElement.dataset.scene=$("visual-preview-scene").value;if(stand){const preview=$("visual-standby-preview"),profile=StandbyCard.profile(character,standbyTelemetry,look.performanceWindow);StandbyCard.render(preview,profile?.name?profile:{name:"Sample Cleric",job:"cleric",livePveStats:{accuracy:2480,critical:2150},ping:38,averagePing:40,fps:144,averageFps:132,jitter:4,performanceWindow:look.performanceWindow},MeterLogic.standbyLook({...look,standbyInfo:prefs.standbyInfo}));StandbyCard.setWallpaper(preview,wallpaper,look.standbyScene);return;}
 const scene=$("visual-preview-state").value,count=scene==="lengths"?8:Number($("visual-preview-size").value),demo=MeterLogic.motionDemo(previewFrame,count,scene,look.auraTheme!=="off"),root=$("appearance-live-preview");
 if(scene==="lengths"){
  look.barBasis="leader";
  demo.rows=[demo.rows.find(r=>r.own),...demo.rows.filter(r=>!r.own)].slice(0,5).map((r,i)=>{
   const dps=[100000,75000,40000,10000,5000][i];
   return {...r,dps,currentDps:dps,damage:dps*10,share:dps/2300,dead:i===4};
  });
  demo.duration=demo.elapsed=10000;demo.partySize=demo.rows.length;
  demo.total=demo.rows.reduce((n,r)=>n+r.damage,0);
  demo.partyAverageDps=demo.partyCurrentDps=demo.total/10;
 }
 root.dataset.previewTick=String(previewFrame);
 // Synthetic raid fixture only; shared layout and real warning logic, no effect on capture.
 // Only the warning sample uses a timed map. The standard preview keeps
 // the no-timer behavior of the easy encounter.
 const warning=scene==="warning";
 const raidDemo={...demo,livePveStats:{accuracy:2480,critical:2150},mapId:warning?600082:600081,boss:true,groupSize:demo.partySize,groupCoverage:true,rosterConfirmed:true,captureScope:"party",hpStale:false,hpAgeMs:0,groupCurrentDps:demo.partyCurrentDps,groupAverageDps:demo.partyAverageDps,initialHpPercent:100,staggerPercent:(previewFrame%10)*10};
 StandbyCard.setWallpaper(root,wallpaper,look.standbyScene);
 MeterRender.render(root,raidDemo,{...look,previewControls:true,quickTracking:prefs.quickTracking,playerFilter:"all",enrageDurations:warning?{"600082:42":Math.floor(demo.duration/1000)+15}:{}});

}
function paintStandby(look){
 const preview=$("standby-preview");
 StandbyCard.render(preview,StandbyCard.profile(character,standbyTelemetry,look.performanceWindow),MeterLogic.standbyLook({...look,standbyInfo:prefs.standbyInfo}));
 StandbyCard.setWallpaper(preview,wallpaper,look.standbyScene);if($("visual-preview-state").value==="standby")StandbyCard.setWallpaper($("visual-standby-preview"),wallpaper,look.standbyScene);
}
const columnKeys=["cp","share","showNow","showDamage","showParty","showPrediction","showPerformance"];
const informationPresets={
 minimal:[false,false,false,false,true,false,false],
 balanced:[true,true,false,false,true,true,true],
 detailed:[true,true,true,true,true,true,true]
};
function columnPatch(values){return Object.fromEntries(columnKeys.map((key,i)=>[key,values[i]]));}
function fitWidth(look){
 return Math.max(look.width,
  look.showDamage&&look.metric!=="damage"?470:0);
}
let undoDisplay=null;
function updateColumnNotes(){
 for(const id of ["livePveAccuracy","livePveCritical"])$(id).closest("label").hidden=prefs.livePvePlacement==="off";
 const picker=$("information-preset");
 if(picker){
  picker.value=Object.keys(informationPresets).find(name=>columnKeys.every((k,i)=>prefs[k]===informationPresets[name][i]))||"custom";
  $("display-undo").hidden=!undoDisplay;
  const width=fitWidth(prefs);
  $("display-fit").hidden=width===prefs.width;
  $("display-fit").textContent="Fit meter to columns · "+prefs.width+" → "+width+" px";
 }
 $("damage-width").textContent=prefs.showDamage&&prefs.metric==="damage"?"Damage is already shown as the main ranking column."
  :prefs.showDamage&&prefs.width<470?"On · currently hidden at "+prefs.width+" px. Widen to 470 px.":prefs.showDamage?"On · visible at current width.":"Off · requires 470 px with DPS ranking.";
}
function syncBarOpacity(value){
 const automatic=value<0;
 $("bar-opacity-auto").checked=automatic;
 $("barOpacity").disabled=automatic;
 $("barOpacity").value=String(automatic?Math.round(prefs.opacity*.84):value);
 $("bar-opacity-value").textContent=automatic?"Auto":value+"%";
}
function storePrefs(){appearanceEditor?.refresh();const next={...previousPrefs,...prefs,appearanceBase,visualStudioVersion:1,contentThemes,contentThemeFull};for(const k of ["standby","standbyHideDungeon","standbyHideAbyss","standbyHideWorld"])delete next[k];void savePrefs(next);}
function activityPreset(scope){const key=contentThemes[scope];if(!key)return null;return key.startsWith("custom:")?customPresets.find(x=>x.name===key.slice(7))?.values:builtins[key];}
function activityThemePatch(scope,full=false){
 const preset=activityPreset(scope);
 return Object.hasOwn(builtins,contentThemes[scope])?MeterLogic.builtinPatch(preset,scope,full):MeterLogic.activityPatch(preset,scope,full);
}
function resolveTheme(scope,look=prefs){return managed({...look,...activityThemePatch(scope,contentThemeFull[scope]===true)});}
function themeScopeText(scope){return contentThemeFull[scope]===true?"Full saved appearance":"Cosmetics only";}
const combatCache=new Map();
let reduceMotion=false;
a2.on("companionComfort",value=>{
 reduceMotion=value?.reduceMotion===true;combatCache.clear();
 if(ready)paint(true);
});
function combatPrefs(view){
 const scope=themeScope(view),cached=combatCache.get(scope);
 if(cached&&cached.base===prefs&&cached.presets===customPresets&&cached.theme===contentThemes[scope]&&cached.full===contentThemeFull[scope])return cached.look;
 const look={...resolveTheme(scope)};
 if(reduceMotion)Object.assign(look,{motion:false,animation:"instant",auraSpeed:0,motionEntry:"off"});
 for(const key of Object.keys(MeterLogic.standbySpecs))delete look[key];
 combatCache.set(scope,{base:prefs,presets:customPresets,theme:contentThemes[scope],full:contentThemeFull[scope],look});
 return look;
}
function themeScope(view){if(view?.dummy)return "dummy";const map=view?.mapId??standbyTelemetry?.mapId;if(MeterLogic.dungeonMap(map))return "dungeon";if(Number.isInteger(map)&&map>=20&&map<=23)return "abyss";return "world";}
function syncContentThemes(){for(const scope of ["dungeon","dummy","abyss","world"]){
 const node=$("theme-"+scope),mode=$("theme-full-"+scope),note=$("theme-note-"+scope);
 node.replaceChildren(new Option("Use current appearance",""),...Object.entries(presetLabels).map(([key,label])=>new Option(label,key)),...customPresets.map(x=>new Option(x.name,"custom:"+x.name)));
 node.value=contentThemes[scope]||"";
 if(!node.value){delete contentThemes[scope];delete contentThemeFull[scope];}
 const sync=()=>{const selected=!!node.value;mode.closest("label").hidden=!selected;mode.checked=contentThemeFull[scope]===true;note.hidden=!selected;const preset=activityPreset(scope);const diff=preset?Object.keys(MeterLogic.appearance(preset)).filter(k=>!Object.hasOwn(activityThemePatch(scope,false),k)&&preset[k]!==prefs[k]):[];Companion.put(note,selected?themeScopeText(scope)+(Object.hasOwn(builtins,node.value)?" · leader-relative bars":"")+(diff.length?" · "+diff.length+" protected differences"+(mode.checked?" applied.":" kept at base values."):" · no protected differences."):"");};
 sync();
 node.onchange=()=>{contentThemes={...contentThemes,[scope]:node.value};contentThemeFull={...contentThemeFull,[scope]:false};sync();storePrefs();paint(true);};
 mode.onchange=()=>{contentThemeFull={...contentThemeFull,[scope]:mode.checked};sync();storePrefs();paint(true);};
}}
// Fixed standby style; legacy appearance keys remain readable.
function visualValue(key,value){
 if(key==="barBrightness")return String(value);
 if(value===-1&&key!=="letterSpacing")return "Auto";
 if(key==="letterSpacing")return (value/100).toFixed(2)+" em";
 return value+(/(Border|Radius|Icon|Gap|Spacing|Height|Width)$/.test(key)?" px":"%");
}
function syncRelevant(){
 const show=(key,yes)=>{$(key).closest(".setting").hidden=!yes;};
 for(const key of ["auraIntensity","auraSpeed","auraTexture","auraFrame","auraParticles"])show(key,prefs.auraTheme!=="off");
 const fill=prefs.barFill,custom=prefs.customGradient&&fill==="gradient";
 const edge=prefs.barEdge,animated=["fire","water","lightning","divine","shadow","aether","spark"].includes(edge);
 syncMaterials();
 show("effectBalance",edge!=="off"||prefs.auraTheme!=="off");
 show("barTexture",["segment","stripe","brush-stroke","cut-crystal","metal","carbon","frosted","velvet","satin","deep-gem"].includes(fill));
 show("barSheen",["metal","gloss","glass","light-glass","cut-crystal","deep-gem","holographic"].includes(fill));
 show("materialDepth",!["original","solid","outline","minimal","ink","gradient","stripe","segment"].includes(fill));
 for(const key of ["edgeWidth","edgeOpacity"])show(key,edge!=="off");
 for(const key of ["edgeIntensity","edgeTint"])show(key,!["off","fade"].includes(edge));
 show("edgeColor",prefs.edgeTint==="custom"&&!["off","fade"].includes(edge));
 for(const key of ["edgeSpeed","effectSync"])show(key,animated);
 show("edgeParticles",animated&&edge!=="lightning");
 for(const key of ["trackColor","trackOpacity"])show(key,prefs.customTrack);
 for(const key of ["nameColor","ownNameColor","dpsColor","cpColor","shareColor","clockColor","totalColor"])show(key,prefs.customTextColors);
 show("customGradient",fill==="gradient");
 show("gradientDirection",["gradient","pulse"].includes(fill));
 for(const key of ["gradientStart","gradientEnd"])show(key,custom);
 show("singleColor",prefs.barColorMode==="single");
 show("iconSize",prefs.iconStyle!=="hidden");
 show("barRadius",!["angle","bevel"].includes(prefs.barShape));
 show("highlightAnimation",prefs.animation!=="instant"&&prefs.ownHighlight!=="off");
 for(const key of ["highlightColor","highlightStrength"])show(key,prefs.ownHighlight!=="off");
 for(const key of ["headerStyle","relayHeaderOpacity"])show(key,prefs.showHeader);
 const {strip}=MeterLogic.headerPresentation(prefs);
 for(const key of ["relayHpHeight","relayHpOpacity","relayHpColor"])show(key,strip);
 show("footerStyle",prefs.showPerformance);
 show("panelBorderColor",prefs.panelBorder!==0);
 show("auraPlate",prefs.auraTheme!=="off");
 for(const key of ["auraPlateStyle","auraPlateOpacity","auraPlateMotion","auraPlateTint"])show(key,prefs.auraTheme!=="off"&&prefs.auraPlate);
 show("auraPlateColor",prefs.auraTheme!=="off"&&prefs.auraPlate&&prefs.auraPlateTint==="custom");

}
const visualOptions=document.querySelector(".appearance-options");
function visualMode(){
 $("quick-text-size-field").hidden=false;
 $("style-samples").hidden=true;
 visualOptions.classList.remove("ux-quick-visual");
 $("visual-quick").hidden=true;
 $("visual-advanced").hidden=true;
}
$("visual-quick").onclick=()=>visualMode(false);
$("visual-advanced").onclick=()=>visualMode(true);
visualMode(false);
const textSizeKeys=["nameSize","numberSize","smallSize","headerSize"];function syncLookQuickControls(){
 for(const input of document.querySelectorAll("[data-look-quick]")){
  const source=$(input.dataset.lookQuick);
  if(source){input.value=source.value;input.disabled=source.disabled;const output=input.parentElement.querySelector("output");if(output)output.textContent=input.dataset.lookQuick==="barOpacity"&&prefs.barOpacity<0?"Auto":visualValue(input.dataset.lookQuick,Number(input.value));}
 }
}
function syncQuickTextSize(){const sizes=textSizeKeys.map(k=>String(prefs[k]));const value=sizes.every(x=>x===sizes[0])&&["85","100","115","125"].includes(sizes[0])?sizes[0]:"custom";$("quick-text-size").value=value;syncLookQuickControls();}
$("quick-text-size").onchange=()=>{const n=Number($("quick-text-size").value);if(![85,100,115,125].includes(n))return;applyLook({...MeterLogic.appearance(prefs),...Object.fromEntries(textSizeKeys.map(k=>[k,n]))},appearanceBase);appearanceFeedback("Text size updated. Undo restores your previous sizes.");};
$("crop-center").onclick=()=>{for(const id of ["crop-x","crop-y"]){$(id).value="0";$(id).dispatchEvent(new Event("input",{bubbles:true}));}};
let pendingPreview=0;
function schedulePreview(key,value){
 previewOverrides={[key]:value};cancelAnimationFrame(pendingPreview);
 pendingPreview=requestAnimationFrame(()=>{
  if(!visible||activeMeterTab!=="appearance")return;
  if(!Object.hasOwn(MeterLogic.standbySpecs,key)||$("visual-preview-state").value==="standby")paintAppearance({[key]:value});
  if(Object.hasOwn(MeterLogic.standbySpecs,key)||["opacity","scale","overall"].includes(key))paintStandby({...prefs,[key]:value});
 });
}
let proposedRetention=null;
function cancelRetention(){proposedRetention=null;$("retention-review").hidden=true;}
$("retention-keep").onclick=()=>{cancelRetention();$("retention").focus();};
$("retention-confirm").onclick=()=>{
 if(!proposedRetention)return;
 const mode=proposedRetention;cancelRetention();$("retention").value=mode;
 changePreference("retention",mode);$("retention").focus();
};
$("meter-history-config").addEventListener("toggle",()=>{if(!$("meter-history-config").open)cancelRetention();});
function changePreference(key,value){
 if(Object.hasOwn(managedMeter,key)){syncControls();return;}
 if(columnKeys.includes(key))rememberDisplay([key]);
 previewOverrides={};discardDraft(false);
 $("appearance-before").setAttribute("aria-pressed","false");$("appearance-before").textContent="Hold to compare";
 cancelAnimationFrame(pendingPreview);
 if(MeterLogic.appearanceKeys.includes(key)){const valid=MeterLogic.appearance({[key]:value});if(!Object.hasOwn(valid,key))return;value=valid[key];}
 const previous=appearanceEditor?.snapshot();
 prefs={...prefs,[key]:value};
 if(key==="headerStyle")syncSavedHeader();
 if(key==="panelColor"&&!prefs.panelTint){prefs.panelTint=60;syncControls();}
 if(key==="standbyTint"&&!prefs.standbyTintAmount){prefs.standbyTintAmount=30;syncControls();}
 if(key.startsWith("color_")){prefs.barColorMode="custom";syncControls();}
 if(key==="pvpTimeout")schedulePvp();if(key==="standbyInfo")syncStandbyChecks();
 if(key==="performanceWindow")syncPerformanceWindow();
 if(key==="visibilityMode"){standbyForIdle=false;manualLast=false;}
 if(["overlay","visibilityMode","preserveEncounter"].includes(key))describeIdle();
 if(key==="animation"&&value!=="legacy")prefs.motion=value!=="instant";
 if(key==="preserveEncounter"&&!value)retained=null;
 if(key==="barOpacity"||key==="opacity")syncBarOpacity(prefs.barOpacity);
 if(key==="opacity"||key==="overall"||key==="scale")$(key+"-value").textContent=value+"%";
 appearanceEditor?.record(previous);
 syncAppearancePreset();syncRelevant();syncQuickTextSize();syncMotionPreset();syncLookQuickControls();
 if($(key+"-visual-value"))$(key+"-visual-value").textContent=visualValue(key,value);
 storePrefs();
 paint(true);
}
for(const [key,initial] of Object.entries(defaults)){
 const node=$(key);if(!node)continue;
 node.addEventListener("change",async()=>{
  const value=typeof initial==="number"?Number(node.value):typeof initial==="boolean"?node.checked:node.value;
  if(key==="retention"){
   cancelRetention();
   if(value===prefs.retention)return;
   if(["week","day"].includes(value)){
    proposedRetention=value;
    const cutoff=MeterLogic.retentionStart(value);
    const count=history.filter(f=>(f.last||f.start||0)<cutoff).length;
    node.value=prefs.retention;
    $("retention-note").textContent=(value==="day"?"Keep only today’s fights and reset at midnight.":"Keep only this week’s fights and reset every Monday.")+" "+count+" older saved fight"+(count===1?"":"s")+" will be removed now. Previously recorded fights outside this period will be removed.";
    $("retention-review").hidden=false;$("retention-keep").focus();return;
   }
  }
  if(key==="lock"){if(await Companion.lock(node,prefs.lock,feedback)===null)return;}
  changePreference(key,value);
 });
}
for(const key of ["opacity","overall","scale","barOpacity"]){
 $(key).addEventListener("input",()=>{
  const value=Number($(key).value);
  $(key==="barOpacity"?"bar-opacity-value":key+"-value").textContent=value+"%";
  schedulePreview(key,value);
 });
}
$("bar-opacity-auto").addEventListener("change",event=>changePreference("barOpacity",event.target.checked?-1:Number($("barOpacity").value)));
for(const key of Object.keys(MeterLogic.visualSpecs)){const node=$(key);if(node?.type==="range"||node?.type==="color")node.addEventListener("input",()=>{const value=node.type==="range"?Number(node.value):node.value;if($(key+"-visual-value"))$(key+"-visual-value").textContent=visualValue(key,value);schedulePreview(key,value);});}
for(const id of ["visual-preview-scene","visual-preview-size","visual-preview-state"])$(id).onchange=()=>{paintAppearance();syncPreviewLoop();};
$("appearance-replay").onclick=()=>advancePreview();
$("appearance-auto").onclick=()=>{previewPaused=!previewPaused;if(!previewPaused)advancePreview();else syncPreviewLoop();};
function syncMotionPreset(){
 const node=$("motion-preset");if(!node)return;
 node.value=Object.keys(MeterLogic.motionPresets).find(key=>Object.entries(MeterLogic.motionPreset(key)).every(([k,v])=>prefs[k]===v))||"custom";
}
function applyMotionPreset(key){
 const patch=MeterLogic.motionPreset(key);if(!patch)return;
 applyLook({...MeterLogic.appearance(prefs),...patch},appearanceBase);
 appearanceFeedback("Motion preset applied. Undo restores your previous appearance.");
}
$("motion-preset").onchange=()=>applyMotionPreset($("motion-preset").value);
$("motion-reset").onclick=()=>applyMotionPreset("premium");
$("motion-replay").onclick=()=>{$("visual-preview-state").value="normal";advancePreview(true);};

async function saveWallpaper(){
 if(!ready||savingWallpaper)return;
 const input=$("standby-image"),scene=$("standbyScene"),status=$("standby-feedback"),panel=$("standby-crop");
 savingWallpaper=true;
 status.textContent="";
 status.removeAttribute("data-error");
 input.disabled=scene.disabled=true;
 try{
  let next=null;
  {
   status.textContent="Choose a photo in the Windows file picker.";
   const response=await a2.chooseStandbyPhoto();
   if(!(response instanceof ArrayBuffer))throw new Error("The Windows photo picker returned an unreadable photo.");
   if(!response.byteLength){status.textContent="";return;}
   const [format]=new Uint8Array(response,0,1);
   const type=["","image/png","image/jpeg","image/webp"][format];
   if(!type)throw new Error("Choose a PNG, JPG, or WebP image.");
   status.textContent="";
   next=await StandbyCard.readWallpaper(new Blob([new Uint8Array(response,1)],{type}),prefs.width);
   if(next===null)return;
  }
  await a2.storage.set(WALLPAPER_KEY,next);
  wallpaper=next;
  wallpaperRevision=next?Math.max(Date.now(),wallpaperRevision+1):0;
  scene.querySelector('option[value="auto"]').textContent="My saved photo";
  if(prefs.standbyScene!=="auto"){
   $("standbyScene").value="auto";
   changePreference("standbyScene","auto");
  }
  status.textContent="Standby photo saved.";
  paint(true);
 }catch(error){
  status.dataset.error="true";
  status.textContent=error.message||String(error);
 }finally{
  const active=document.activeElement;
  input.disabled=scene.disabled=false;
  savingWallpaper=false;
  if(active===document.body||active===scene||panel.contains(active))input.focus({preventScroll:true});
 }
}
$("standby-image").onclick=()=>void saveWallpaper();
a2.on("widget-message",({name,data})=>{
 if(name==="meter"&&data?.action==="standby-wallpaper"&&wallpaper&&data.revision===wallpaperRevision){
  void a2.widgets.send("meter",{standbyWallpaper:wallpaper,revision:wallpaperRevision}).catch(error=>feedback(String(error)));
 }
});
function cancelSingleDelete(){deleteEntry=null;$("history-delete-confirm").hidden=true;$("history-delete").hidden=!selected||selected.id===live?.id;}
$("history-delete").onclick=()=>{if(deleteBusy||!selected||selected.id===live?.id)return;deleteEntry=history.find(f=>f.id===selected.id)||null;if(!deleteEntry)return;$("history-delete").hidden=true;$("history-delete-confirm").hidden=false;$("history-delete-cancel").focus();};
$("history-delete-cancel").onclick=()=>{cancelSingleDelete();$("history-delete").focus();};
$("history-delete-accept").onclick=()=>{const entry=deleteEntry;if(!entry||deleteBusy||entry.id===live?.id)return;deleteBusy=true;cancelSingleDelete();void queueHistory(async()=>{try{if(entry.id===live?.id)throw Error("Cannot delete the encounter currently being recorded.");await removeHistory([entry]);if(selected?.id===entry.id){historyLoad++;selected=null;historyDetailId=null;renderHistoryReport(true);showHistory();$("history-content").focus({preventScroll:true});}feedback("Encounter deleted.");}finally{deleteBusy=false;paint(true);}}).catch(()=>{});};
function cancelClear(){clearEntries=null;$("clear-confirm").hidden=true;$("clear").hidden=false;}
 $("clear").onclick=()=>{void queueHistory(async()=>{
  await finalBacklog.load();
  const ids=[...new Set([...history.map(e=>e.id),...finalBacklog.ids(),...saves.ids()])];
  if(!ids.length){feedback("No saved or pending encounters to clear.");return;}
  clearEntries=ids;$("clear-question").textContent="Delete "+ids.length+" saved or pending encounter"+(ids.length===1?"":"s")+"? This cannot be undone. New combat can still be recorded."+(finalBacklog.isolated()?" Isolated recovery slots are preserved.":"");
  $("clear-confirm").hidden=false;$("clear").hidden=true;$("clear-cancel").focus();
 }).catch(()=>{});};
 $("clear-cancel").onclick=()=>{cancelClear();$("clear").focus();};
 $("clear-accept").onclick=()=>{if(!clearEntries)return;const ids=clearEntries;cancelClear();cancelSingleDelete();$("clear").focus();historyEpoch++;saves.forget(ids);historyLoad++;quickToken++;if(quickFight)detached.clear();quickFight=null;selected=null;historyDetailId=null;renderHistoryReport(true);lastSaved=live?saveSignature(live):"";lastFinalSaved=lastSaved;
  void queueHistory(async()=>{saves.forget(ids);await finalBacklog.forget(ids);await removeHistory(history.filter(e=>ids.includes(e.id)));historyStatus();paint(true);}).catch(()=>{});
 };
$("live").onclick=()=>{historyLoad++;previewMode=false;selectMeterTab("live");$("meter-tab-live").focus({preventScroll:true});};
for(const id of historyFilterIds){const el=$(id);el.addEventListener(el.tagName==="SELECT"?"change":"input",()=>{historyPage=0;showHistory();});}
$("history-reset").addEventListener("click",()=>{historyQuick="recent";for(const b of document.querySelectorAll("[data-history-quick]"))b.setAttribute("aria-pressed",String(b.dataset.historyQuick==="recent"));});
$("history-reset").onclick=()=>{for(const id of historyFilterIds){const e=$(id);if(e.tagName==="SELECT")e.selectedIndex=0;else e.value="";}historyPage=0;showHistory();};
$("history-compare-select").onchange=async()=>{const token=++compareRequest,selectedId=selected?.id,id=$("history-compare-select").value;if(!id){comparisonBase=null;renderHistoryReport(true);return;}const meta=history.find(f=>String(f.id)===id&&f.id!==selectedId&&f.id!==live?.id);if(!meta)return;try{const fight=await a2.storage.get(meta.key);if(token!==compareRequest||selected?.id!==selectedId)return;if(!fight||fight.id!==meta.id||!history.some(f=>f.id===meta.id)||!Array.isArray(fight.rows))throw Error("Saved comparison details are unavailable.");comparisonBase=fight;renderHistoryReport(true);}catch(e){if(token===compareRequest&&selected?.id===selectedId){comparisonBase=null;drawComparison();Companion.put($("history-comparison"),String(e.message||e));}}};
$("history-pin").onclick=()=>{compareRequest++;if(selected){comparisonBase=selected;renderHistoryReport(true);}};
$("history-unpin").onclick=()=>{compareRequest++;comparisonBase=null;renderHistoryReport(true);};
$("history-index").onclick=async()=>{if(historyIndexBusy)return;historyIndexBusy=true;$("history-index").disabled=true;try{for(const f of history.slice(0,historyLimit)){if(Array.isArray(f.players)||historyMetadataCache.has(f.id))continue;const value=await a2.storage.get(f.key);if(history.some(x=>x.id===f.id)&&value?.id===f.id&&Array.isArray(value.rows))historyMetadataCache.set(f.id,MeterLogic.historyMetadata(value));}feedback("Older encounter metadata indexed for this session.");}catch(e){feedback("Could not index all older encounters: "+String(e));}finally{historyIndexBusy=false;$("history-index").disabled=false;historyPage=0;showHistory();}};$("history-prev").onclick=()=>{historyPage=Math.max(0,historyPage-1);showHistory();};$("history-next").onclick=()=>{historyPage++;showHistory();};
$("appearance-preview").onclick=()=>{previewMode=!previewMode;embedded.clear();$("skills").replaceChildren();$("appearance-preview").textContent=previewMode?"Return to live data":"Preview appearance";paint(true);};
a2.on("widget-message",async({name,data})=>{if(name==="player-details"){if(data?.action==="close-details"){detached.clear();paint(true);}else if(data?.action==="details-save-size"){detailSize=detailSizeValue(data.size);void saveDetailSize(detailSize);}else if(data?.action==="detail-lock-state")$("detail-lock").checked=data.locked===true;return;}if(name!=="meter")return;
 if(data?.action==="quick-tracking"&&!prefs.lock&&prefs.quickTracking!==false){if(practiceState.active||practiceBusy||!appliedPolicy||quickFight)return;const key=data.value?.key,value=data.value?.value;
  if(key==="cancel"||key==="restart"){
   if(pendingTracking&&value===pendingTracking.version&&live?.id===pendingTracking.id&&!trackingWriting){
    if(key==="cancel")cancelPending.click();else await applyTracking(true);
   }
   return;
  }
  if(key==="preset"&&["party","all","abyss","custom"].includes(value)){selectTrackingPreset(value);return;}const valid=key==="scope"?["self","party","nearby"].includes(value):key==="targets"?["boss","current","all"].includes(value):["dungeon","dummy","world","abyss"].includes(key)&&typeof value==="boolean";if(valid){const field=$("capture-"+key);if(typeof value==="boolean")field.checked=value;else field.value=value;captureWarning();syncTrackingPreset();void applyTracking();}return;}
 if(data?.action==="pvp-collapse"&&!prefs.lock){pvpCollapsed=true;paint(true);return;}
 if(data?.action==="last-encounter"){
  const allowed=()=>ready&&gameRunning&&prefs.overlay&&!prefs.lock&&!quickFight&&(!live||live.idle);
  if(!allowed()||lastRecallBusy)return;
  if(!lastEncounter){
   const entry=MeterLogic.savedLastEntry(history,MeterLogic.retentionStart(prefs.retention));if(!entry)return;
   const token=++quickToken;lastRecallBusy=true;
   try{
    const record=await a2.storage.get(entry.key);
    // A new fight, character/session change, deletion or retention change wins.
    if(token!==quickToken||!allowed()||!history.some(e=>e.id===entry.id&&e.key===entry.key)||(entry.last||entry.start)<MeterLogic.retentionStart(prefs.retention))return;
    if(!lastEncounter){const restored=MeterLogic.restoreLastEncounter(entry,record);if(!restored)throw Error("Saved last encounter is unavailable.");lastEncounter=restored;restoredLastId=entry.id;}
   }catch(e){if(token===quickToken&&allowed())feedback(String(e.message||e));return;}
   finally{lastRecallBusy=false;}
  }
  if(allowed()&&lastEncounter){manualLast=true;standbyForIdle=false;paint(true);}return;
 }
 if(data?.action==="standby"&&!prefs.lock&&!quickFight&&(!live||live.idle)&&gameRunning){quickToken++;manualLast=false;standbyForIdle=true;paint(true);return;}
 if(data?.action==="history"){const token=++quickToken;if(!data.value){quickFight=null;paint(true);return;}const entry=history.find(f=>f.id===data.value);if(entry){const saved=await a2.storage.get(entry.key).catch(()=>null);if(token===quickToken&&currentDisplay()&&saved&&Array.isArray(saved.rows)){quickFight=saved;paint(true);}}return;}if(data?.action==="details"){const source=quickFight||currentDisplay(),row=MeterLogic.rows(source).find(r=>r.id===data.id);if(row){detailAutoFit=false;detailSession++;detached.select(source,row);}paint(true);}else if(data?.action==="close-details"){detached.clear();paint(true);}else if(data?.action==="resize"&&!prefs.lock){if(undoDisplay?.width)undoDisplay=null;const width=Math.max(320,Math.min(640,Math.round(Number(data.width)||398)));prefs={...prefs,width};storePrefs();paint(true);}else if(data?.action==="metric"){prefs={...prefs,metric:prefs.metric==="dps"?"damage":"dps"};$("metric").value=prefs.metric;storePrefs();paint(true);}else if(data?.action==="hide"){paint(true);}else if(data?.action==="lock"){try{await a2.widgets.lock(!prefs.lock);prefs={...prefs,lock:!prefs.lock};$("lock").checked=prefs.lock;storePrefs();paint(true);}catch(e){feedback(String(e));}}});
$("save-enrage").onclick=async()=>{if(!live||live.dummy||live.npc==null||live.mapId==null){feedback("Engage a dungeon boss first to configure its verified enrage duration.");return;}const seconds=Number($("enrage-seconds").value);if(!Number.isInteger(seconds)||seconds<0||seconds>3600){feedback("Enter a duration from 0 to 3600 seconds.");return;}const key=live.mapId+":"+live.npc;const next={...enrageDurations};if(seconds===0)delete next[key];else next[key]=seconds;if(Object.keys(next).length>128){feedback("Enrage configuration limit reached.");return;}try{await a2.storage.set("meter-enrage",next);enrageDurations=next;feedback("Enrage duration saved for "+live.targetName);paint(true);}catch(e){feedback(String(e));}};
const originalLook={...MeterLogic.appearanceDefaults,barBasis:"leader",opacity:64,overall:100,scale:110};
// Only opt in when the owner finish complements the preset's palette and material.
const presetAuras={
 "standby-silk":{auraTheme:"sakura",auraPlateStyle:"silk",auraIntensity:82,auraSpeed:58,auraPlateOpacity:54},
 rounded:{auraTheme:"frost",auraPlateStyle:"frost",auraIntensity:53,auraSpeed:55,auraPlateOpacity:44,auraParticles:false},
 combat:{auraTheme:"divine",auraPlateStyle:"precision",auraIntensity:62,auraSpeed:66,auraPlateOpacity:56,auraParticles:false},
 aurora:{auraTheme:"astral",auraPlateStyle:"signature",auraIntensity:72,auraSpeed:68,auraPlateOpacity:76},
 "ember-atelier":{auraTheme:"phoenix",auraPlateStyle:"edge",auraIntensity:74,auraSpeed:88,auraPlateOpacity:68,auraPlateMotion:"enhanced"},
 tideglass:{auraTheme:"tide",auraPlateStyle:"silk",auraIntensity:69,auraSpeed:63,auraPlateOpacity:52}
};
const builtins=Object.fromEntries(Object.entries({
 "original":{"meterStyle":"standard","barShape":"original","barFill":"original","barRadius":2,"barOpacity":90,"rowHeight":26,"rowGap":3,"rowRadius":2,"rowStyle":"layered","rowOpacity":78,"barColorMode":"class","barSaturation":95,"barBrightness":100,"barSheen":12,"ownHighlight":"edge","highlightColor":"#e8ce98","highlightStrength":73,"fontFamily":"inter","numberFont":"inter","fontWeight":"semibold","numberWeight":"bold","nameSize":104,"numberSize":104,"smallSize":99,"columnSpacing":5,"cpPresentation":"plain","rateSuffix":true,"panelColor":"#101a28","panelTint":78,"panelSurfaceOpacity":68,"panelRadius":7,"panelBorder":1,"panelBorderColor":"#484c50","panelShadow":"subtle","customTrack":true,"trackColor":"#141c27","trackOpacity":57,"accentColor":"#e8cc9c","customTextColors":true,"nameColor":"#f2f1ee","ownNameColor":"#ffe0a5","dpsColor":"#f7f8fa","cpColor":"#c3cdda","shareColor":"#ded9cc","clockColor":"#f5d5a1","totalColor":"#ead4a3","textShadow":"soft","animation":"smooth","motionRankFlash":false,"motionIntensity":22,"headerStyle":"ledger","relayHeaderOpacity":78,"relayHpHeight":20,"relayHpOpacity":79,"relayHpColor":"#ac5260","barEdge":"line","edgeOpacity":65,"headerSize":100},
 "rounded":{"meterStyle":"standard","barShape":"soft","barBasis":"leader","barOpacity":74,"rowHeight":27,"barFill":"glass","barColorMode":"class","barSaturation":83,"barSheen":21,"ownHighlight":"edge","highlightColor":"#bcefff","highlightStrength":56,"fontFamily":"manrope","numberFont":"inter","numberWeight":"bold","panelColor":"#102334","panelTint":90,"panelRadius":12,"panelBorder":0,"panelBorderColor":"#466d80","panelShadow":"off","opacity":60,"headerStyle":"frost","groupDpsSize":"medium","footerStyle":"minimal","rowStyle":"card","rowGap":5,"rowRadius":7,"accentColor":"#a3e5f8","animation":"gentle","motion":true,"motionIntensity":18,"motionRankFlash":false,"barRadius":7,"rowOpacity":34,"barBrightness":104,"barBorder":0,"fontWeight":"semibold","nameSize":104,"numberSize":104,"smallSize":99,"columnSpacing":5,"cpPresentation":"plain","rateSuffix":true,"panelSurfaceOpacity":29,"customTrack":true,"trackColor":"#11212c","trackOpacity":66,"customTextColors":true,"nameColor":"#dbeefb","ownNameColor":"#adf4e8","dpsColor":"#f3fbff","cpColor":"#bfd4e1","shareColor":"#a9dceb","clockColor":"#c9f2ff","totalColor":"#d5edf8","textShadow":"soft","motionBar":"smooth","motionSpeed":85,"motionRank":"fade","relayHeaderOpacity":74,"relayHpHeight":18,"relayHpOpacity":65,"relayHpColor":"#357893","materialDepth":34,"barEdge":"light","edgeWidth":15,"edgeIntensity":44,"edgeOpacity":72},
 "combat":{"meterStyle":"standard","barShape":"soft","barBasis":"leader","barOpacity":87,"rowHeight":26,"barFill":"gradient","gradientDirection":"diagonal","barColorMode":"muted","barBrightness":98,"barSaturation":78,"barSheen":0,"ownHighlight":"class","highlightColor":"#f3d396","highlightStrength":63,"fontFamily":"manrope","numberFont":"inter","numberWeight":"bold","panelColor":"#1b191b","panelTint":92,"panelRadius":5,"panelBorder":1,"panelBorderColor":"#6d5435","panelShadow":"subtle","accentColor":"#efc782","headerStyle":"fantasy","footerStyle":"minimal","rowStyle":"edge","rowGap":2,"rowRadius":2,"animation":"gentle","motion":true,"motionIntensity":20,"motionRankFlash":false,"barRadius":2,"rowOpacity":66,"barEdge":"precision","barBorder":0,"fontWeight":"semibold","nameSize":104,"numberSize":104,"smallSize":99,"columnSpacing":5,"cpPresentation":"plain","rateSuffix":true,"panelSurfaceOpacity":73,"customTrack":true,"trackColor":"#201c1c","trackOpacity":54,"customTextColors":true,"nameColor":"#f4ead9","ownNameColor":"#ffe6a6","dpsColor":"#fff4df","cpColor":"#cbbfb4","shareColor":"#e3cda7","clockColor":"#f7ddad","totalColor":"#f2ca88","textShadow":"soft","motionBar":"trail","motionSpeed":100,"relayHeaderOpacity":86,"relayHpHeight":18,"relayHpOpacity":84,"relayHpColor":"#b05f38","edgeWidth":3,"edgeOpacity":67},
 "minimal":{"meterStyle":"obsidian","barShape":"original","barBasis":"leader","barOpacity":82,"rowHeight":23,"barFill":"minimal","ownHighlight":"edge","barColorMode":"muted","barBrightness":108,"fontFamily":"inter","numberFont":"inter","numberWeight":"bold","panelTint":65,"panelColor":"#11171e","panelBorder":0,"panelShadow":"off","headerStyle":"minimal","footerStyle":"minimal","rowStyle":"flat","animation":"instant","motion":false,"showPerformance":false,"rowGap":1,"iconStyle":"mono","highlightColor":"#b6c6d5","panelRadius":0,"accentColor":"#bbc6cf","showColumnLabels":false,"barRadius":0,"rowRadius":0,"rowOpacity":41,"barSaturation":64,"panelSurfaceOpacity":40,"customTrack":true,"trackColor":"#0d131a","trackOpacity":38,"fontWeight":"semibold","nameSize":100,"numberSize":99,"smallSize":96,"columnSpacing":5,"cpPresentation":"plain","rateSuffix":false,"customTextColors":true,"nameColor":"#d7e0e9","ownNameColor":"#ffffff","dpsColor":"#e4ecf3","cpColor":"#adbdcc","shareColor":"#c6d3df","clockColor":"#dae2eb","totalColor":"#c3cbd6","textShadow":"soft","motionBar":"off","motionEntry":"off","motionRank":"off","relayHeaderOpacity":58,"relayHpHeight":16,"relayHpOpacity":61,"relayHpColor":"#81505e"},
 "competitive":{"meterStyle":"standard","barShape":"rounded","barRadius":12,"barBasis":"leader","barOpacity":86,"rowHeight":25,"barFill":"light-glass","barColorMode":"class","barBrightness":96,"barSaturation":88,"barSheen":0,"ownHighlight":"name","highlightStrength":100,"highlightColor":"#ffd69b","fontFamily":"inter","numberFont":"inter","numberWeight":"bold","panelColor":"#131922","panelTint":100,"panelRadius":12,"panelBorder":0,"panelShadow":"off","opacity":74,"accentColor":"#9bd7ed","headerStyle":"relay","footerStyle":"minimal","rowStyle":"relay","rowGap":4,"rowRadius":12,"rowOpacity":100,"animation":"smooth","motion":true,"motionIntensity":15,"motionRankFlash":false,"motionBar":"smooth","motionRank":"slide","barIntensity":100,"customTrack":true,"trackColor":"#29323a","trackOpacity":26,"gaugeFade":100,"customTextColors":true,"nameColor":"#ecf6ff","ownNameColor":"#ffd69b","dpsColor":"#ffffff","cpColor":"#a8d4e3","shareColor":"#c7def2","clockColor":"#acf0ff","totalColor":"#d2e4ec","fontWeight":"semibold","nameSize":103,"numberSize":102,"smallSize":98,"textShadow":"soft","iconStyle":"clean","iconSize":112,"showColumnLabels":false,"panelBorderColor":"#344758","motionSpeed":120,"motionEntry":"fade","motionNumbers":"instant","motionBurst":false,"motionFirst":false,"motionBest":false,"motionLife":false,"motionBoss":false,"hoverBrightness":115,"numberFormat":"full","panelSurfaceOpacity":0,"relayHeaderOpacity":63,"columnSpacing":5,"cpPresentation":"marker","rateSuffix":true,"headerSize":99,"relayHpHeight":16,"relayHpOpacity":70,"relayHpColor":"#a94e56","barEdge":"off","barBorder":0,"barTexture":0,"auraTheme":"off"},
 "high-contrast":{"meterStyle":"standard","barShape":"soft","barBasis":"leader","barOpacity":64,"rowHeight":26,"barFill":"solid","barColorMode":"single","singleColor":"#a5aab1","ownHighlight":"border","highlightColor":"#ffffff","highlightStrength":96,"fontFamily":"inter","numberFont":"inter","numberWeight":"bold","panelColor":"#101113","panelTint":100,"panelRadius":4,"panelBorder":1,"panelBorderColor":"#474c54","panelShadow":"off","opacity":88,"accentColor":"#c5cdd5","headerStyle":"split","footerStyle":"minimal","rowStyle":"flat","rowGap":0,"rowRadius":0,"animation":"smooth","motion":true,"motionIntensity":12,"motionRankFlash":false,"barRadius":0,"rowOpacity":100,"barSaturation":0,"barBrightness":105,"barBorder":0,"fontWeight":"semibold","nameSize":104,"numberSize":105,"smallSize":99,"columnSpacing":5,"cpPresentation":"plain","rateSuffix":true,"panelSurfaceOpacity":96,"customTrack":true,"trackColor":"#15171a","trackOpacity":93,"customTextColors":true,"nameColor":"#ffffff","ownNameColor":"#ffffff","dpsColor":"#ffffff","cpColor":"#c9cdd3","shareColor":"#ffffff","clockColor":"#ffffff","totalColor":"#ffffff","textShadow":"soft","motionSpeed":110,"showColumnLabels":true,"relayHeaderOpacity":100,"relayHpHeight":18,"relayHpOpacity":95,"relayHpColor":"#62676e","barEdge":"line","edgeOpacity":80,"iconStyle":"mono"},
 "standby-silk":{"meterStyle":"standard","headerStyle":"portrait","barShape":"soft","barFill":"satin","barColorMode":"muted","barSaturation":98,"barBrightness":100,"barOpacity":87,"barSheen":15,"rowHeight":27,"rowGap":4,"rowRadius":4,"rowStyle":"flat","rowOpacity":73,"ownHighlight":"edge","highlightStrength":43,"highlightColor":"#d9bb84","fontFamily":"manrope","numberFont":"inter","numberWeight":"bold","numberSize":104,"panelColor":"#171921","panelTint":48,"panelRadius":8,"panelBorder":1,"panelBorderColor":"#6d625a","panelShadow":"subtle","accentColor":"#ebc995","footerStyle":"minimal","animation":"gentle","motion":true,"columnSpacing":5,"panelSurfaceOpacity":55,"relayHeaderOpacity":72,"relayHpHeight":18,"relayHpOpacity":78,"relayHpColor":"#be747e","trackOpacity":56,"customTrack":true,"trackColor":"#201e28","textShadow":"soft","fontWeight":"semibold","nameSize":104,"smallSize":99,"barTexture":24,"barEdge":"light","edgeOpacity":67,"edgeIntensity":48,"edgeWidth":16,"barRadius":4,"customTextColors":true,"nameColor":"#f8efe3","dpsColor":"#fffbf4","ownNameColor":"#ffe2b4","shareColor":"#dcc8b7","cpColor":"#c4bdbe","totalColor":"#ddcebd","clockColor":"#f3d7ae"},
 "aurora":{"meterStyle":"standard","barShape":"soft","barBasis":"leader","barOpacity":95,"rowHeight":26,"barFill":"ink","barColorMode":"custom","barBrightness":112,"barSaturation":90,"ownHighlight":"underline","highlightColor":"#c7b7ff","highlightStrength":70,"fontFamily":"manrope","numberFont":"inter","numberWeight":"bold","panelColor":"#100e20","panelTint":100,"panelRadius":7,"panelBorder":1,"panelBorderColor":"#52466e","panelShadow":"off","opacity":85,"accentColor":"#beb0f4","headerStyle":"eclipse","footerStyle":"minimal","rowStyle":"flat","rowGap":4,"rowRadius":4,"animation":"gentle","motion":true,"motionIntensity":18,"motionRankFlash":false,"barRadius":4,"rowOpacity":58,"barEdge":"light","color_templar":"#89aaff","color_gladiator":"#d7a77d","color_assassin":"#9bd6ac","color_ranger":"#7ed4d6","color_sorcerer":"#c7a4fc","color_elementalist":"#d5a9e1","color_cleric":"#dbcea5","color_chanter":"#8cd3f1","color_fighter":"#eb9fab","gaugeFade":100,"fontWeight":"semibold","nameSize":104,"numberSize":104,"smallSize":99,"columnSpacing":5,"cpPresentation":"plain","rateSuffix":true,"panelSurfaceOpacity":72,"customTrack":true,"trackColor":"#110d20","trackOpacity":71,"customTextColors":true,"nameColor":"#e1daf9","ownNameColor":"#f1ccff","dpsColor":"#f2edff","cpColor":"#b4b6d0","shareColor":"#cfc0f2","clockColor":"#d5ccff","totalColor":"#d8cdf7","textShadow":"soft","motionBar":"trail","motionRank":"slide","motionSpeed":100,"relayHeaderOpacity":80,"relayHpHeight":18,"relayHpOpacity":76,"relayHpColor":"#8154a8","edgeIntensity":67,"edgeWidth":27,"edgeOpacity":86}
,
 "ember-atelier":{"meterStyle":"standard","barShape":"soft","barRadius":3,"rowRadius":3,"barBasis":"leader","barFill":"brush-stroke","barTexture":56,"barEdge":"fire","edgeIntensity":80,"edgeOpacity":92,"barColorMode":"muted","barBrightness":106,"barSaturation":81,"barOpacity":79,"rowHeight":27,"rowGap":3,"rowStyle":"layered","panelColor":"#221817","panelTint":93,"panelRadius":8,"panelBorder":1,"panelBorderColor":"#684437","panelShadow":"subtle","customTrack":true,"trackColor":"#211c1a","trackOpacity":59,"accentColor":"#fab078","headerStyle":"forge","footerStyle":"minimal","fontFamily":"inter","numberFont":"inter","fontWeight":"semibold","numberWeight":"bold","ownHighlight":"underline","highlightColor":"#e8be91","highlightStrength":50,"animation":"gentle","motionIntensity":12,"motionRankFlash":false,"motionBurst":false,"opacity":64,"rowOpacity":75,"panelSurfaceOpacity":77,"customTextColors":true,"nameColor":"#f4e5d5","ownNameColor":"#ffc383","dpsColor":"#fff4e2","cpColor":"#d1bfb1","shareColor":"#ffc681","clockColor":"#ffce9a","totalColor":"#ffd7ac","columnSpacing":5,"cpPresentation":"plain","rateSuffix":true,"numberSize":104,"nameSize":104,"textShadow":"soft","motionBar":"smooth","motionSpeed":90,"relayHeaderOpacity":91,"relayHpHeight":18,"relayHpOpacity":85,"relayHpColor":"#b05432","smallSize":99,"edgeWidth":28,"edgeSpeed":82,"edgeParticles":48},
 "tideglass":{"meterStyle":"standard","barShape":"soft","barRadius":6,"rowRadius":6,"barBasis":"leader","barFill":"cut-crystal","barTexture":57,"barSheen":36,"barEdge":"water","edgeIntensity":75,"edgeOpacity":88,"barColorMode":"class","barBrightness":102,"barSaturation":80,"barOpacity":74,"rowHeight":27,"rowGap":6,"rowStyle":"card","panelColor":"#0a2029","panelTint":88,"panelRadius":12,"panelBorder":0,"panelBorderColor":"#4a8591","panelShadow":"off","customTrack":true,"trackColor":"#15212a","trackOpacity":61,"accentColor":"#98e6de","headerStyle":"tide","footerStyle":"minimal","fontFamily":"manrope","numberFont":"inter","fontWeight":"semibold","numberWeight":"bold","ownHighlight":"edge","highlightColor":"#a6dce1","highlightStrength":45,"animation":"gentle","motionIntensity":12,"motionRankFlash":false,"motionBurst":false,"opacity":60,"rowOpacity":39,"panelSurfaceOpacity":43,"customTextColors":true,"nameColor":"#dceff8","ownNameColor":"#9ff5ee","dpsColor":"#f0ffff","cpColor":"#b3cdd9","shareColor":"#b8dcd8","clockColor":"#b7f9fa","totalColor":"#d0ecf5","columnSpacing":5,"cpPresentation":"badge","rateSuffix":true,"nameSize":104,"numberSize":104,"textShadow":"soft","motionBar":"smooth","motionSpeed":90,"relayHeaderOpacity":77,"relayHpHeight":18,"relayHpOpacity":74,"relayHpColor":"#247875","smallSize":99,"edgeWidth":26,"edgeSpeed":75}
}).map(([key,value])=>[key,{...originalLook,...value,...presetAuras[key],barBasis:"leader"}]));
const presetLabels={"original":"Companion Original","rounded":"Phantom Glass","combat":"Aether","minimal":"Obsidian Minimal","competitive":"NotMeter Inspired","high-contrast":"Monochrome","aurora":"Eclipse","standby-silk":"Standby Silk","ember-atelier":"Ember Atelier","tideglass":"Tideglass"};
// Miniatures reuse the live surface and endpoint paint. They have no meter
// state, subscriptions or active animations.
function presetSample(look){
 const make=MeterRender.el,sample=make("span","meter preset-sample no-motion");
 sample.setAttribute("aria-hidden","true");
 sample.dataset.barFill=look.barFill;
 sample.dataset.barEdge=look.barEdge;
 // The Relay thumbnail needs the same material selector as the actual rows.
 if(look.rowStyle==="relay")sample.dataset.rowStyle=look.rowStyle;
 sample.style.backgroundColor=look.panelColor;
 sample.style.setProperty("--v-sheen",look.barSheen/100);
 sample.style.setProperty("--v-texture",look.barTexture/100);
 sample.style.setProperty("--v-angle",look.gradientDirection==="diagonal"?"135deg":"90deg");
 sample.style.setProperty("--thumb-radius",Math.max(0,look.barRadius*.6)+"px");
 sample.style.setProperty("--bar-opacity",look.barOpacity/100);
 MeterRender.materialStyle(sample,look);
 for(const [job,length] of [["templar",1],["sorcerer",.79],["cleric",.55]]){
  const row=make("span","meter-row"),bar=make("span","meter-bar");
  row.style.setProperty("--job",MeterLogic.visualColor(job,look));
  row.style.backgroundColor=look.rowStyle==="relay"?`color-mix(in srgb, ${look.trackColor} ${look.trackOpacity}%, transparent)`:look.trackColor;
  bar.style.width=length*100+"%";
  bar.append(make("span","meter-elemental-edge"));row.append(bar);sample.append(row);
 }
 return sample;
}
// Read the gallery caption from the same values the preview will apply.
for(const tile of document.querySelectorAll("[data-theme-key]")){
 const look=builtins[tile.dataset.themeKey],size=MeterLogic.headerPresentation(look).size;
 const caption=tile.querySelector("small");
 tile.querySelector(".theme-thumb").replaceWith(presetSample(look));
 tile.style.setProperty("--tile-accent",look.accentColor);
 tile.style.setProperty("--tile-type",MeterRender.fonts[look.fontFamily]);
 tile.style.setProperty("--tile-surface",look.panelColor);
 tile.title=caption.textContent+" · "+look.rowGap+" px gap · "+look.panelSurfaceOpacity+"% panel · "+size+" DPS";
 const aura=auraChoices.get(look.auraTheme);
 const finish=aura?$("auraTheme").querySelector('option[value="'+look.auraTheme+'"]').textContent:null;
 const material=$("barFill").querySelector('option[value="'+look.barFill+'"]').textContent;
 const edge=$("barEdge").querySelector('option[value="'+look.barEdge+'"]').textContent;
 caption.textContent=material+(look.barEdge==="off"?"":" · "+edge);
 if(finish)tile.title+=" · Dynamic Aura: "+finish;
}
function matchesLook(look){return Object.entries(visualPatch(look,true)).every(([key,value])=>Object.hasOwn(managedMeter,key)||prefs[key]===value);}
function syncAppearancePreset(){
 // Bar fill has one canonical selector; no duplicate gallery to synchronize.
 const select=$("appearance-preset");
 const modified=!!appearanceBase&&!matchesLook(builtins[appearanceBase]);
 for(const option of select.options){
  if(option.value)option.textContent=presetLabels[option.value]+(modified&&option.value===appearanceBase?" (Modified)":"");
 }
 select.value=appearanceBase;
 for(const b of document.querySelectorAll("[data-theme-key]"))b.setAttribute("aria-pressed",String(b.dataset.themeKey===appearanceBase));
 $("preset-modified").hidden=!modified;
}
function describeIdle(){
 const mode=prefs.visibilityMode;
 const until=mode==="always"?"Keep results until the next encounter":mode==="immediate"?"Hide results immediately":"Keep results for "+mode+" seconds";
 const standby="Standby appears automatically when results expire.";
 $("idle-summary").textContent=!prefs.overlay?"Overlay is off.":until+(mode!=="immediate"&&!prefs.preserveEncounter?" or until you change maps":"")+". "+standby;
}
const standbyChoices=[["energy","Odyle Energy"],["ping","Ping"],["average","Average ping"],["fps","FPS"],["avgfps","Average FPS"],["jitter","Network jitter"],["event","Next pinned event"]];
const standbySelect=$("standbyInfo"),standbyFields=MeterRender.el("fieldset","standby-choices");
standbyFields.append(MeterRender.el("legend","","Information displayed (up to 3)"));
const standbyCount=MeterRender.el("p","muted");standbyCount.setAttribute("role","status");standbyFields.append(standbyCount);
const standbyChecks=standbyChoices.map(([key,label])=>{
 const input=document.createElement("input");input.type="checkbox";input.id="standby-info-"+key;
 const row=MeterRender.el("label","setting");row.append(MeterRender.el("span","",label),input);standbyFields.append(row);
 input.onchange=()=>{const selected=standbyChecks.flatMap((node,i)=>node.checked?[standbyChoices[i][0]]:[]);if(selected.length>3){syncStandbyChecks();return;}changePreference("standbyInfo",MeterLogic.standbyMode("metrics:"+selected.join(",")));};return input;
});
standbySelect.applyReadings=value=>{
 if(typeof value==="string"&&MeterLogic.standbyMode(value)===value)changePreference("standbyInfo",value);
};
const resetStandby=MeterRender.el("button","","Reset readings");
resetStandby.type="button";
let priorReadings=null;
resetStandby.onclick=()=>{
 if(priorReadings!==null){
  const value=priorReadings;priorReadings=null;standbySelect.applyReadings(value);
 }else{
  priorReadings=MeterLogic.standbyMode(prefs.standbyInfo,prefs);
  changePreference("standbyInfo",defaults.standbyInfo);
 }
 resetStandby.textContent=priorReadings===null?"Reset readings":"Undo reset";
};
standbyFields.append(resetStandby);
standbySelect.closest("label").after(standbyFields);standbySelect.closest("label").hidden=true;
function syncStandbyChecks(){const chosen=MeterLogic.standbySelection(prefs.standbyInfo,prefs);standbyChecks.forEach((node,i)=>{node.checked=chosen.includes(standbyChoices[i][0]);node.disabled=!node.checked&&chosen.length>=3;});
 standbyCount.textContent=chosen.length+" / 3 selected · Character name, class and combat power are always shown.";
 for(const option of [...standbySelect.options])if(option.dataset.custom)option.remove();
 if(![...standbySelect.options].some(o=>o.value===prefs.standbyInfo)){const option=new Option("Custom readings",prefs.standbyInfo);option.dataset.custom="true";standbySelect.add(option);}
 standbySelect.value=prefs.standbyInfo;
}
function syncPerformanceWindow(){const value=String(MeterLogic.performanceWindow(prefs.performanceWindow));$("performanceWindow").value=value;$("standbyPerformanceWindow").value=value;}
$("standbyPerformanceWindow").addEventListener("change",()=>changePreference("performanceWindow",MeterLogic.performanceWindow($("standbyPerformanceWindow").value)));
// Retired border-only styles still round-trip with saved looks.
function syncSavedHeader(){
 const select=$("headerStyle");
 for(const option of [...select.options])if(option.dataset.legacy)option.remove();
 if(![...select.options].some(o=>o.value===prefs.headerStyle)){
  const option=new Option("Saved · "+prefs.headerStyle,prefs.headerStyle);
  option.dataset.legacy="true";select.add(option);
 }
}
function syncControls(){previewOverrides={};
 syncSavedHeader();syncStandbyChecks();syncPerformanceWindow();syncMotionPreset();
 cancelAnimationFrame(pendingPreview);syncRelevant();
 describeIdle();
  const row=$("rowHeight");for(const option of [...row.options])if(option.dataset.legacy)option.remove();if(![...row.options].some(o=>o.value===String(prefs.rowHeight))){const option=new Option("Saved custom ("+prefs.rowHeight+" px)",String(prefs.rowHeight));option.dataset.legacy="true";row.add(option);}
  for(const [key,values] of [["numberFormat",["millions"]],["barDirection",["right"]]]){const node=$(key);for(const option of [...node.options])if(option.dataset.legacy)option.remove();if(values.includes(prefs[key])&&![...node.options].some(o=>o.value===prefs[key])){const option=new Option(key==="numberFormat"?"Saved: Millions":"Saved: Right to left",prefs[key]);option.dataset.legacy="true";node.add(option);}if(key==="barDirection")node.closest(".setting").hidden=false;}
 for(const [key,initial] of Object.entries(defaults)){
  const node=$(key);if(!node||key==="barOpacity")continue;
  if(typeof initial==="boolean")node.checked=prefs[key]===true;else node.value=String(prefs[key]);if($(key+"-visual-value"))$(key+"-visual-value").textContent=visualValue(key,prefs[key]);
 }
 for(const key of ["opacity","overall","scale"])$(key+"-value").textContent=prefs[key]+"%";
 syncBarOpacity(prefs.barOpacity);
 syncAppearancePreset();
 syncQuickTextSize();syncLookQuickControls();appearanceEditor?.refresh();
}
let undoLook=null,appearanceEditor=null;
function jumpToSettings(id){
 const tab=["meter-standby","meter-appearance","saved-looks"].includes(id)?"appearance":"settings";if(activeMeterTab!==tab)selectMeterTab(tab);
 const group=id==="saved-looks"?$(id).closest("details"):$(id);
 if(id==="meter-appearance")document.getElementById("appearance-pages-presets-tab")?.click();
 window.revealMeterEditor?.(group);for(let parent=group.parentElement;parent;parent=parent.parentElement)if(parent.tagName==="DETAILS")parent.open=true;
 if(group.tagName==="DETAILS")group.open=true;
 const heading=group.querySelector("h3:not([hidden]),h4.editor-group-title,summary:not([hidden])")||group;
 if(id==="saved-looks"){visualMode(true);heading.scrollIntoView({block:"nearest"});}
 if(id==="meter-appearance")document.querySelector(".appearance-options").scrollTop=0;
 heading.focus({preventScroll:true});
 // The workspace owns the scrollbar. Reveal only after it sizes the settings frame.
 heading.dispatchEvent(new Event("companion-reveal",{bubbles:true}));
}
const visualGroups=[...document.querySelectorAll(".appearance-options details.visual-group")];
for(const b of document.querySelectorAll("[data-jump]"))b.onclick=()=>jumpToSettings(b.dataset.jump);
function applyLook(values,base="",remember=true){
 discardDraft(false);
 $("appearance-before").setAttribute("aria-pressed","false");$("appearance-before").textContent="Hold to compare";
 const clean=MeterLogic.completeLook(values);
 if(!clean){appearanceFeedback("No valid appearance settings found.");return;}
 const previous=remember?appearanceEditor?.snapshot():null;

 prefs=managed({...prefs,...clean});
 if(clean.animation&&clean.animation!=="legacy")prefs.motion=clean.animation!=="instant";
 appearanceBase=base;
 if(previous)appearanceEditor.record(previous);
 syncControls();
 storePrefs();
 paint(true);
}
// A preview is disposable UI state. Saved full looks and activity overrides
// keep their legacy schema. Never send a draft to the overlay or to storage.
let lookDraft=null;
let lastApplyFull=false;
function visualPatch(values,builtin=false){
 return builtin?MeterLogic.builtinPatch(values,"combat"):MeterLogic.cosmeticPatch(values);
}
function previewLook(values,base,title){
 const checked=MeterLogic.completeLook(values);
 if(!checked)return appearanceFeedback("No valid appearance settings found.");
 lookDraft={values:checked,base,title};
 $("appearance-before").setAttribute("aria-pressed","false");
 $("appearance-before").textContent="Hold to compare";
 $("draft-full").checked=lastApplyFull;
 $("draft-style").checked=!lastApplyFull;
 $("look-review").hidden=false;
 updateDraft();
 $("apply-look").focus({preventScroll:true});
}
function updateDraft(){
 if(!lookDraft)return;
 const full=$("draft-full").checked;
 const builtin=Object.hasOwn(builtins,lookDraft.base);
 lookDraft.patch=builtin?MeterLogic.builtinPatch(lookDraft.values,"combat",full):full?lookDraft.values:visualPatch(lookDraft.values);
 $("look-status").textContent=lookDraft.title;
 $("look-mode-note").textContent=full?"Includes saved display and Standby settings; photo and tracking are kept.":(builtin?(lookDraft.base==="competitive"?"Uses leader-relative bars, clean class icons, and hidden column headings; other columns, percentages, scale and Standby are kept.":"Uses leader-relative bars; keeps percentages, columns, scale, overall opacity and Standby."):"Keeps display settings, scale, opacity and Standby.");
 $("apply-look").textContent=full?"Apply complete look":"Apply appearance";
 paintAppearance();
}
function discardDraft(redraw=true){
 if(!lookDraft)return;
 lookDraft=null;$("look-review").hidden=true;syncAppearancePreset();
 if(redraw)paintAppearance();
}
$("cancel-look").onclick=()=>{discardDraft();document.querySelector('#appearance-pages [aria-selected="true"]')?.focus({preventScroll:true})};
$("draft-full").onchange=updateDraft;
$("draft-style").onchange=updateDraft;
$("apply-look").onclick=()=>{
 if(!lookDraft)return;
 const {patch,base,title}=lookDraft;
 lastApplyFull=$("draft-full").checked;
 discardDraft(false);
 applyLook({...MeterLogic.appearance(prefs),...patch},base);
 appearanceFeedback(title+" applied.");
 $("appearance-undo").focus({preventScroll:true});
};
function applyBuiltin(key){
 if(Object.hasOwn(builtins,key))previewLook(builtins[key],key,presetLabels[key]);
}
for(const b of document.querySelectorAll("[data-theme-key]"))b.onclick=()=>applyBuiltin(b.dataset.themeKey);
$("appearance-preset").onchange=()=>applyBuiltin($("appearance-preset").value);
$("preset-reapply").onclick=()=>applyBuiltin(appearanceBase);
$("appearance-reset").onclick=()=>applyBuiltin("original");
let presetReview=null;
function cancelPresetReview(){
 presetReview=null;$("preset-review").hidden=true;
}
function reviewPreset(text,confirm,origin,commit){
 presetReview={origin,commit};
 $("preset-review-text").textContent=text;$("preset-confirm").textContent=confirm;
 $("preset-review").hidden=false;$("preset-keep").focus();
}
$("preset-keep").onclick=()=>{const origin=presetReview?.origin;cancelPresetReview();origin?.focus();};
$("preset-confirm").onclick=()=>{const review=presetReview;cancelPresetReview();if(review&&!presetBusy)review.commit();};
$("preset-name").addEventListener("input",cancelPresetReview);
function syncPresetActions(){
 cancelPresetReview();
 const disabled=presetBusy||chosenPreset()<0;
 for(const key of ["preset-load","preset-rename","preset-delete","preset-copy"])$(key).disabled=disabled;
 $("preset-save").disabled=presetBusy;
}
function syncPresetList(selected=""){
 const select=$("custom-preset");
 select.replaceChildren(new Option("Choose saved preset",""),...customPresets.map((p,i)=>new Option(p.name,String(i))));
 select.value=selected;
 syncPresetActions();syncContentThemes();
}
function chosenPreset(){const value=$("custom-preset").value;return value===""?-1:Number(value);}
function presetName(){return $("preset-name").value.trim().slice(0,40);}
let presetBusy=false;
async function storePresets(next,index="",renameFrom=null){
 if(presetBusy)return;
 presetBusy=true;
 syncPresetActions();
 try{await a2.storage.set("meter-appearance-presets",next);if(renameFrom!==null){
   for(const [scope,key] of Object.entries(contentThemes)){
    if(key==="custom:"+renameFrom)contentThemes[scope]="custom:"+next[index].name;
   }
  }
  customPresets=next;syncPresetList(index);storePrefs();paint(true);appearanceFeedback("Custom presets saved.");}
 catch(e){appearanceFeedback(String(e));}
 finally{presetBusy=false;syncPresetActions();}
}
$("preset-save").onclick=()=>{const name=presetName();if(!name)return appearanceFeedback("Enter a preset name.");const next=customPresets.slice(),i=next.findIndex(p=>p.name===name),item={name,values:MeterLogic.appearance(prefs)};if(i>=0){
 next[i]=item;
 return reviewPreset("Replace the saved appearance “"+name+"” with the current look?","Replace preset",$("preset-save"),()=>storePresets(next,String(i)));
 }else{if(next.length>=12)return appearanceFeedback("Maximum 12 custom presets.");next.push(item);}void storePresets(next,String(i>=0?i:next.length-1));};
$("preset-load").onclick=()=>{const item=customPresets[chosenPreset()];if(item){previewLook(item.values,"",item.name);}};
$("preset-rename").onclick=()=>{const i=chosenPreset(),name=presetName();if(i<0||!name)return appearanceFeedback("Choose a preset and enter a new name.");if(customPresets.some((p,j)=>j!==i&&p.name===name))return appearanceFeedback("That preset name already exists.");const next=customPresets.map((p,j)=>j===i?{...p,name}:p);void storePresets(next,String(i),customPresets[i].name);};
$("preset-copy").onclick=()=>{
 const item=customPresets[chosenPreset()];
 if(!item)return;
 if(customPresets.length>=12)return appearanceFeedback("Maximum 12 custom presets.");
 let n=1,name;
 do{name=item.name.slice(0,30)+" copy "+n++;}while(customPresets.some(p=>p.name===name));
 $("preset-name").value=name;
 void storePresets([...customPresets,{...item,name}],String(customPresets.length));
};
$("preset-delete").onclick=()=>{const i=chosenPreset();if(i<0)return;
 const name=customPresets[i].name;
 const used=Object.keys(contentThemes).filter(k=>contentThemes[k]==="custom:"+name);
 reviewPreset("Delete “"+name+"”?"+(used.length?" These activities will use the base appearance: "+used.join(", ")+".":""),"Delete preset",$("preset-delete"),()=>storePresets(customPresets.filter((_,j)=>i!==j)));};
$("custom-preset").onchange=()=>{const item=customPresets[chosenPreset()];if(item)$("preset-name").value=item.name;syncPresetActions();};
$("preset-export").onclick=()=>{$("preset-json").value=JSON.stringify({version:1,appearance:MeterLogic.appearance(prefs)},null,2);$("preset-json").focus();$("preset-json").select();};
$("preset-import").onclick=()=>{try{const raw=$("preset-json").value;if(raw.length>8192)throw Error("Preset is too large.");const data=JSON.parse(raw);if(data?.version!==1||!data.appearance||typeof data.appearance!=="object"||Array.isArray(data.appearance))throw Error("Invalid appearance preset.");previewLook(data.appearance,"","Imported look");}catch(e){appearanceFeedback(e.message||String(e));}};
$("meter-hint-dismiss").onclick=()=>{$("meter-first-hint").hidden=true;void a2.storage.set("meter-ui-hint-v1",true).catch(()=>{});};
function disclosure(id,label,nodes){
 const section=document.createElement("details"),summary=document.createElement("summary");
 section.id=id;section.className="ux-advanced";summary.textContent=label;
 nodes[0].before(section);section.append(summary,...nodes);
 return section;
}
const trackingEditor=disclosure("tracking-editor","Edit tracking",[$("meter-tracking")]);
const trackingLine=MeterRender.el("p","muted");
trackingEditor.before(trackingLine);
function trackingSummary(){
 const p=appliedPolicy||captureDefaults;
 const base=[{self:"Solo",party:"Self and party",nearby:"Observed nearby"}[p.scope],
  {boss:"Bosses",current:"Current target",all:"All PvE targets"}[p.targets],[p.dungeon&&"Dungeons",p.dummy&&"Training dummies",p.world&&"Open world",p.abyss&&"Abyss"].filter(Boolean).join(", ")||"No eligible maps"].filter(Boolean).join(" · ");
 trackingLine.textContent=base;
 trackingEditor.querySelector("summary").textContent=trackingWriting?"Edit tracking · saving":"Edit tracking";for(const k of captureKeys)$("capture-"+k).disabled=k==="protect"||k==="frames"||practiceState.active||practiceBusy;$("capture-preset").disabled=practiceState.active||practiceBusy;
 const status=$("tracking-mode-summary");if(status)status.textContent=practiceState.active?"Practice · "+(practiceState.scope==="party"?"Self and party":"My damage")+" · "+(practiceState.seconds?practiceState.seconds+" seconds":"Untimed")+" · saved tracking paused":base;
}
const practiceScope=$("practice-scope"),practiceDuration=$("practice-duration"),practiceDelay=$("practice-delay"),sessionAction=$("practice-session-action"),sessionStatus=$("practice-session-status"),practiceBadge=$("practice-badge");
let practiceTimer=null,practiceCountdownEnd=0,practicePriorId=null,practiceResult=null,practiceError="",practiceIgnoreUntil=0,finalPracticeId=null,labBenchView=null,labBenchHistory=null,labBench=null;
function stopPracticeCountdown(){
 clearInterval(practiceTimer);practiceTimer=null;practiceCountdownEnd=0;$("practice-clock").hidden=true;
}
function activePracticeView(){
 return practiceState.active&&live?.dummy&&live.id!==practicePriorId?live:null;
}
function practiceViewForLab(){
 if(previewMode)return null;
 const observed=activePracticeView();
 if(observed)return observed;
 const current=live?.dummy?live:retained?.dummy?retained:null;
 if(practiceState.active)return practiceResult;
 return current&&(!practiceResult||(current.start||0)>(practiceResult.start||0))?current:practiceResult||current;
}
function renderPractice(){
 const active=practiceState.active,run=activePracticeView(),waiting=active&&!run,countdown=waiting&&practiceCountdownEnd>Date.now();
 practiceScope.disabled=practiceDuration.disabled=practiceDelay.disabled=active||practiceBusy;
 sessionAction.disabled=!ready||trackingWriting||practiceBusy||typeof a2.meterPractice!=="function";
 let state="ready",badge="Ready",action=practiceResult?"Practice Again":"Start Practice",status="The first eligible hit starts the timer.";
 if(active){state=countdown?"countdown":"active";badge=countdown?"Countdown":run?"Training":"Waiting for hit";action=run?"Finish Practice":"Cancel Practice";status=countdown?"Prepare to attack.":run?"Active · saved tracking paused.":"Active · attack a training dummy when ready.";}
 else if(practiceResult){state="complete";badge="Complete";status="Normal tracking restored. Repeat whenever you’re ready.";}
 if(practiceBusy){action=active?"Finishing…":"Starting…";status="Updating practice session…";}
 if(practiceError)status=practiceError;
 practiceBadge.dataset.state=state;Companion.put(practiceBadge,badge);Companion.put(sessionAction,action);Companion.put(sessionStatus,status);
 trackingSummary();
}
function syncPractice(value,command=false){
 if(!value||typeof value.active!=="boolean"||value.active&&(!["self","party"].includes(value.scope)||![0,30,60,120,180,300].includes(value.seconds)))return;
 if(!command&&(practiceBusy||Date.now()<practiceIgnoreUntil&&value.active!==practiceState.active))return;
 const next=value.active?{active:true,scope:value.scope,seconds:value.seconds}:{active:false};
 if(JSON.stringify(next)===JSON.stringify(practiceState))return;
 if(next.active){practiceScope.value=next.scope;practiceDuration.value=String(next.seconds);if(!command){practicePriorId=null;}}
 else{stopPracticeCountdown();practicePriorId=null;}
 practiceState=next;renderPractice();
}
function beginPracticeCountdown(){
 stopPracticeCountdown();const seconds=Number(practiceDelay.value);if(!seconds)return;
 practiceCountdownEnd=Date.now()+seconds*1000;
 function tick(){
  if(!practiceState.active||activePracticeView()||Date.now()>=practiceCountdownEnd){stopPracticeCountdown();renderPractice();return;}
  const clock=$("practice-clock");clock.hidden=false;Companion.put(clock,String(Math.ceil((practiceCountdownEnd-Date.now())/1000)));renderPractice();
 }
 practiceTimer=setInterval(tick,200);tick();
}
async function changePractice(enable){
 if(!ready||trackingWriting||practiceBusy||typeof a2.meterPractice!=="function")return;
 practiceError="";practiceBusy=true;renderPractice();
 if(enable){practicePriorId=live?.id??retained?.id??null;embedded.clear();$("skills").replaceChildren();}
 try{
  const response=await a2.meterPractice(enable,practiceScope.value,Number(practiceDuration.value));
  practiceIgnoreUntil=Date.now()+1500;
  if(!enable&&response?.result?.dummy){
   const previous=live?.id===response.result.id?live:null;
   const result=CombatReview.ingest({...previous,...response.result},previous,buffSample);
   practiceResult={...result,performance:previous?.performance||result.performance};
   finalPracticeId=practiceResult.id;
   live=practiceResult;lastEncounter=MeterLogic.freezeEncounter(practiceResult);restoredLastId=null;remember(practiceResult,true);
  }
  syncPractice(response,true);
  if(enable&&practiceState.active)beginPracticeCountdown();
 }catch(e){practiceError=String(e?.message||e);}
 finally{practiceBusy=false;renderPractice();paint(true);}
}
sessionAction.onclick=()=>void changePractice(!practiceState.active);
function renderLab(v){
 renderPractice();
 const own=MeterLogic.rows(v).find(r=>r.own),rows=MeterLogic.rows(v);
 const active=!!v&&!v.idle&&!v.ended;
 Companion.put($("lab-result-title"),active?"Live training results":v?"Last training session":"Training results");
 Companion.put($("lab-result-target"),v?.targetName||"No training session yet");
 Companion.put($("lab-dps"),Number.isFinite(own?.dps)?MeterLogic.fmt(own.dps):"—");
 Companion.put($("lab-damage"),Number.isFinite(own?.damage)?MeterLogic.fmt(own.damage):"—");
 Companion.put($("lab-duration"),Number.isFinite(v?.duration)?MeterLogic.elapsed(v.duration):"—");
 $("lab-details").disabled=!own;$("preview").hidden=rows.length<2;
 $("detail").hidden=rows.length<2||!!embedded.id();
 if(labBenchView!==v||labBenchHistory!==history){labBenchView=v;labBenchHistory=history;labBench=MeterLogic.trainingStats(history,v);}
 $("lab-benchmarks").hidden=!labBench;
 if(labBench){Companion.put($("lab-best"),MeterLogic.fmt(labBench.best)+" DPS");Companion.put($("lab-consistency"),labBench.spread==null?"More trials needed":labBench.spread.toFixed(1)+"% variation");Companion.put($("lab-benchmark-note"),labBench.runs+" matching completed trials (up to 5 recent) · DPS variation, lower is better.");}
}
$("lab-details").onclick=()=>{const v=practiceViewForLab(),own=MeterLogic.rows(v).find(r=>r.own);if(own){details(own);$("skills").scrollIntoView({block:"nearest",behavior:"smooth"});}};
$("meter-general").querySelector("h3").textContent="In-game meter";
$("visibilityMode").closest("label").before($("playerFilter").closest("label"));
const idleEffective=MeterRender.el("p","muted");idleEffective.id="idle-effective";$("idle-summary").after(idleEffective);
const idle=MeterRender.el("section","after-combat-settings");idle.id="after-combat-more";
$("visibilityMode").closest("label").before(idle);
idle.append(MeterRender.el("h4","","After combat"),$("visibilityMode").closest("label"),$("preserveEncounter").closest("label"),$("idle-summary").parentElement);

$("lock").closest("label").querySelector("b").textContent="Lock overlay · click-through";


const afterLink=MeterRender.el("button","standby-behavior-link","Configure return to Standby ›");afterLink.type="button";
afterLink.onclick=()=>{selectMeterTab("settings");window.revealMeterEditor?.($("visibilityMode"));$("visibilityMode").focus();$("visibilityMode").dispatchEvent(new Event("companion-reveal",{bubbles:true}))};
$("standby-eligibility").after(afterLink);
const display=disclosure("display-custom","Customize display and columns",[$("meter-combat")]);
const record=$("record").closest("label");
record.querySelector("b").textContent="Record fights and full detail";
record.querySelector("span").append(MeterRender.el("small","","Turning off limits live analysis and clears some detail from this pull. Saved fights stay on this PC."));
$("meter-history-config").querySelector("summary").textContent="Recording and retention";
// The saved default remains in Combat tracking settings, separate from the session.
$("appearance-heading").textContent="Appearance";
$("meter-tab-appearance").textContent="Appearance";
const testScene=disclosure("preview-scenes","Test scenes",[document.querySelector(".visual-preview-tools"),$("appearance-replay"),$("appearance-before")]);
$("appearance-live-preview").after(testScene);
const standbySection=$("meter-standby");
const gallery=document.querySelector(".theme-gallery");
const allLooks=$("all-looks");
function expandLooks(yes){
 allLooks.setAttribute("aria-expanded",String(yes));allLooks.textContent=yes?"Show featured":"All 10 looks";
 for(const b of gallery.querySelectorAll("[data-theme-key]"))b.hidden=!yes&&!["original","minimal","standby-silk"].includes(b.dataset.themeKey);
}
allLooks.onclick=()=>expandLooks(allLooks.getAttribute("aria-expanded")!=="true");
expandLooks(false);
$("appearance-preset").closest("label").hidden=true;
$("appearance-preset").closest("label").after(gallery,allLooks);
gallery.after($("look-review"));
$("meter-panel-settings").querySelector(".settings-jump").hidden=true;
$("meter-panel-appearance").querySelector(".visual-jumps, .settings-jump").hidden=true;
// Direct editor pages. Keep the existing controls and save handlers mounted.
(()=>{
 function plain(detail){
  if(detail.tagName!=="DETAILS")return;
  detail.open=true;detail.classList.add("editor-plain");
  const summary=detail.querySelector(":scope > summary");
  if(summary){summary.hidden=true;const title=MeterRender.el("h4","editor-group-title",summary.textContent);title.tabIndex=-1;summary.after(title);}
 }
 function pages(nav,body,definitions){
  const entries=new Map();let active="";
  nav.className="editor-tabs";nav.setAttribute("role","tablist");
  function select(key){
   if(!entries.has(key))return;
   if(active===key)return;active=key;
   for(const [id,{pane,button}] of entries){pane.hidden=id!==key;button.setAttribute("aria-selected",String(id===key));button.tabIndex=id===key?0:-1;}
   body.scrollTop=0;
   if(nav.id==="settings-pages")syncBossSettings();
  }
  for(const [key,label,nodes] of definitions){
   const pane=MeterRender.el("section","editor-page");pane.id=nav.id+"-"+key;pane.setAttribute("role","tabpanel");
   const button=MeterRender.el("button","editor-tab",label);button.type="button";button.id=pane.id+"-tab";button.setAttribute("role","tab");button.setAttribute("aria-controls",pane.id);
   pane.setAttribute("aria-labelledby",button.id);
   const title=MeterRender.el("h3","editor-page-title",label);title.tabIndex=-1;pane.append(title);
   for(const node of nodes.filter(Boolean))pane.append(node);
   body.append(pane);nav.append(button);entries.set(key,{pane,button});
   button.onclick=()=>select(key);
  }
  nav.addEventListener("keydown",e=>{
   const keys=[...entries.keys()],i=keys.indexOf(active);
   const n=e.key==="ArrowRight"||e.key==="ArrowDown"?(i+1)%keys.length:e.key==="ArrowLeft"||e.key==="ArrowUp"?(i+keys.length-1)%keys.length:e.key==="Home"?0:e.key==="End"?keys.length-1:null;
   if(n===null)return;e.preventDefault();select(keys[n]);entries.get(keys[n]).button.focus();
  });
  select(definitions[0][0]);
  return {select,reveal(node){for(const [key,{pane}] of entries)if(pane.contains(node)){select(key);return true;}return false;}};
 }
 const root=$("meter-appearance"),layout=root.querySelector(".appearance-layout");
 const nav=MeterRender.el("nav","editor-tabs");nav.id="appearance-pages";nav.setAttribute("aria-label","Appearance categories");layout.before(nav);
 const body=MeterRender.el("div","editor-page-body");visualOptions.append(body);
 const labels=["Layout & motion","Bars & color","Fonts & icons","Own character","Rows & states","Panel, header & footer","Custom class palette","Change appearance by activity"];
 const groups=labels.map(label=>visualGroups.find(box=>box.querySelector("summary").textContent===label));
 if(groups.some(x=>!x))throw Error("Appearance category contract changed");
 // Organize related controls together, retaining the actual DOM nodes and reset ownership.
 for(const [index,keys] of [[1,["barFill","barDirection","barOpacity"]],[3,["ownHighlight"]],[5,["showHeader","showColumnLabels","showPerformance"]]]){
  for(const key of keys){const row=$(key).closest(".setting");groups[index].querySelector("summary").after(row);}
 }
 const motionSection=$("motion-effects");
 const fineMotion=$("motion-controls"),moreMotion=MeterRender.el("button","","Customize motion");
 moreMotion.type="button";moreMotion.setAttribute("aria-controls",fineMotion.id);
 function expandMotion(open){
  fineMotion.hidden=!open;
  moreMotion.setAttribute("aria-expanded",String(open));
  moreMotion.textContent=open?"Hide motion details":"Customize motion";
 }
 moreMotion.onclick=()=>expandMotion(fineMotion.hidden);
 fineMotion.before(moreMotion);expandMotion(false);
 $("motion-preset").addEventListener("change",()=>{if($("motion-preset").value==="custom")expandMotion(true);});
 for(const key of ["animation","highlightAnimation"])motionSection.querySelector("#motion-controls").prepend($(key).closest(".setting"));
 groups[0].querySelector("summary").textContent="Layout";
 const saved=$("saved-looks").closest("details");
 const footer=MeterRender.el("div","editor-footer");footer.append($("preset-modified"),$("appearance-reset").parentElement,$("appearance-feedback"));visualOptions.append(footer);
 const reviewSlot=MeterRender.el("div","editor-review-slot");
  body.before(reviewSlot);reviewSlot.append($("look-review"),body);
 expandLooks(true);allLooks.hidden=true;$("visual-index").closest("label").hidden=true;visualOptions.querySelector(".ux-mode").hidden=true;
 setupMaterials();
 const quickLook=MeterRender.el("section","meter-settings-group");
 quickLook.id="quick-look-controls";quickLook.append(MeterRender.el("h3","","Quick adjustments"));
 for(const [id,label] of [["scale","Overall size"],["opacity","Background opacity"],["quick-text-size","Text size"],["barOpacity","Bar opacity"],["ownHighlight","My highlight"],["motion-preset","Animation"]]){
  const original=$(id),input=original.cloneNode(true),row=MeterRender.el(id==="barOpacity"?"div":"label","setting");
  input.removeAttribute("id");input.dataset.lookQuick=id;input.setAttribute("aria-label","Quick "+label.toLowerCase());
  row.append(MeterRender.el("span","",label),input);
  if(input.type==="range"){const value=document.createElement("output");row.append(value);input.addEventListener("input",()=>{value.textContent=visualValue(id,Number(input.value));original.value=input.value;original.dispatchEvent(new Event("input",{bubbles:true}));});}
  input.addEventListener("change",()=>{original.value=input.value;original.dispatchEvent(new Event("change",{bubbles:true}));syncLookQuickControls();});
  if(id==="barOpacity"){
   const auto=MeterRender.el("input");auto.type="checkbox";auto.setAttribute("aria-label","Follow background opacity");
   auto.onchange=()=>{$("bar-opacity-auto").checked=auto.checked;$("bar-opacity-auto").dispatchEvent(new Event("change"));syncControls();};
   const wrap=MeterRender.el("label","quick-auto");wrap.append(auto," Auto");row.firstChild.after(wrap);auto.id="quick-auto-opacity";
  }
  quickLook.append(row);
 }
 const workspace=MeterRender.el("div","look-workspace");
 const appearance=pages(nav,body,[
  ["presets","Presets",[gallery,quickLook,saved,groups[7]]],
  ["customize","Customize",[workspace]],
  ["standby","Standby Card",[standbySection]]
 ]);
 for(const detail of root.querySelectorAll("details"))plain(detail);
 appearanceEditor=mountAppearanceEditor({nav,body,workspace,groups,quickLook,appearance,motionSection,expandMotion});
 const preview=layout.querySelector(".appearance-preview-panel"),card=$("standby-preview"),origin=card.parentElement;
 const slot=MeterRender.el("div","editor-standby-preview");preview.append(slot);
 function syncPreview(){
  const isStandby=nav.querySelector('[aria-controls="appearance-pages-standby"]').getAttribute("aria-selected")==="true";
  layout.classList.toggle("editor-standby-mode",isStandby);
  if(isStandby){if(card.parentElement!==slot)slot.append(card);}
  else if(card.parentElement!==origin)origin.prepend(card);
  syncPreviewLoop();
 }
 nav.addEventListener("click",syncPreview);nav.addEventListener("keydown",syncPreview);
 new MutationObserver(syncPreview).observe(nav,{subtree:true,attributes:true,attributeFilter:["aria-selected"]});
 syncPreview();
 const settings=$("meter-panel-settings"),settingsNav=MeterRender.el("nav","editor-tabs"),settingsBody=MeterRender.el("div","editor-page-body settings-page-body");
 settingsNav.id="settings-pages";settingsNav.setAttribute("aria-label","DPS Meter settings categories");
 settings.querySelector(".section-head").after(settingsNav,settingsBody);
 const readability=[...settings.querySelectorAll("details")].find(d=>d.querySelector(":scope > summary")?.textContent.includes("Readability"));
 readability.querySelector("summary").textContent="Player Details lock, readability & keyboard shortcuts";
  readability.querySelector("summary").after($("detail-lock").closest("label"));
  const bossSettings=MeterRender.el("section","meter-settings-group");bossSettings.id="boss-settings-inline";bossSettings.append(MeterRender.el("p","muted","Abyss bosses and Corridor Cores. The tracker follows the meter appearance when integrated."));
 const preferences=pages(settingsNav,settingsBody,[
  ["general","Overlay & visibility",[$("meter-general"),readability]],
  ["tracking","Combat tracking",[trackingLine,trackingEditor]],
  ["display","Display & columns",[display]],
  ["history","Recording & history",[$("meter-history-config")]],
  ["boss","Boss HP",[bossSettings]]
 ]);
  for(const detail of settingsBody.querySelectorAll("details"))if(detail!==readability&&detail!==idle)plain(detail);
 window.revealMeterEditor=node=>{if(fineMotion.contains(node))expandMotion(true);if(appearanceEditor.reveal(node)||appearance.reveal(node)){syncPreview();return;}preferences.reveal(node);};
})();
const changed=MeterRender.el("section","editor-changes");changed.id="look-changes";changed.hidden=true;
const changesHeading=MeterRender.el("h3","","Modified settings");changesHeading.tabIndex=-1;
const changesClose=MeterRender.el("button","","Close");changesClose.type="button";changesClose.onclick=()=>{changed.hidden=true};
changed.append(changesHeading,changesClose);$("meter-appearance").prepend(changed);
function showChanges(){
 const baseline={...defaults,...(builtins[appearanceBase]||{})};
 const list=MeterRender.el("dl","editor-change-list");
 for(const key of Object.keys(defaults)){
  const node=$(key);if(!node||Object.hasOwn(managedMeter,key)||!Object.hasOwn(baseline,key)||prefs[key]===baseline[key])continue;
  const label=node.closest("label")?.querySelector("b")?.textContent||key;
  const value=node.type==="checkbox"?(node.checked?"On":"Off"):node.selectedOptions?.[0]?.textContent||String(node.value);
  list.append(MeterRender.el("dt","",label),MeterRender.el("dd","",value));
 }
 for(const key of captureKeys)if(appliedPolicy?.[key]!==captureDefaults[key]){const node=$("capture-"+key);list.append(MeterRender.el("dt","",node?.closest("label")?.querySelector("b")?.textContent||key),MeterRender.el("dd","","Modified"));}
 for(const [scope,key] of Object.entries(contentThemes))if(key)list.append(MeterRender.el("dt","","Activity override · "+scope),MeterRender.el("dd","",key));
 changed.querySelector("dl")?.remove();changed.append(list);
 if(!list.childElementCount)list.textContent="No changed settings.";
}
$("preset-import").textContent="Preview import";
$("preset-load").textContent="Preview saved";
$("appearance-reset").textContent="Restore default appearance";
$("meter-panel-settings").querySelector(".section-head p").textContent="Display choices save automatically. During a fight, tracking changes wait until the encounter ends.";
for(const id of [...Object.keys(managedMeter),"capture-protect","standbyPerformanceWindow"]){
 const input=$(id);if(!input)continue;input.disabled=true;
 const row=input.closest("label");if(row){row.hidden=true;row.style.setProperty("display","none","important");}
}
const enrageOverride=MeterRender.el("details","");
enrageOverride.append(MeterRender.el("summary","","Advanced · current boss enrage"),$("enrage-seconds").closest("label"),$("save-enrage"));
$("settings-pages-boss").append(enrageOverride);
const automaticNote=MeterRender.el("p","muted","Choose a preset or adjust individual fields. These changes keep tracking and your theme intact.");
const pickerRow=MeterRender.el("label","setting","Information preset");
const picker=MeterRender.el("select","");picker.id="information-preset";
for(const [name,id] of [["Minimal","minimal"],["Balanced","balanced"],["Detailed","detailed"],["Custom","custom"]])picker.add(new Option(name,id));
pickerRow.append(picker);
const fit=MeterRender.el("button","","Fit meter to columns");fit.id="display-fit";
const undo=MeterRender.el("button","","Undo display change");undo.id="display-undo";
const columns=MeterRender.el("details","");columns.id="display-fields";
columns.append(MeterRender.el("summary","","Customize columns and summaries"));
for(const key of columnKeys)columns.append($(key).closest("label"));
$("meter-combat").prepend(pickerRow,automaticNote,fit,undo,columns);
function displayChange(patch){
 prefs={...prefs,...patch};
 syncControls();updateColumnNotes();storePrefs();paint(true);
}
function rememberDisplay(keys){undoDisplay=Object.fromEntries(keys.map(k=>[k,prefs[k]]));}
picker.onchange=()=>{
 if(picker.value==="custom"){columns.open=true;columns.querySelector("input").focus();return;}
 rememberDisplay(columnKeys);columns.open=false;
 displayChange(columnPatch(informationPresets[picker.value]));
};
fit.onclick=()=>{rememberDisplay(["width"]);displayChange({width:fitWidth(prefs)});};
undo.onclick=()=>{const patch=undoDisplay;undoDisplay=null;if(patch)displayChange(patch);};
updateColumnNotes();
$("capture-frames").closest("label").hidden=true; $("transfer-out").closest("details").hidden=true;const primaryFilters=$("history-primary-filters");primaryFilters.append($("history-outcome"),$("history-period"));primaryFilters.after($("history-custom"));

async function syncMusicPreference(){
 const node=$("nowPlaying"),status=$("music-status"),next=node.checked;
 if(!ready)return;
 node.disabled=true;
 try{
  // Start only after a user opt-in or saved true. Never initialize for false.
  if(next)await a2.musicEnabled(true);
  else await a2.musicEnabled(false);
  await a2.storage.set("meter-now-playing-v1",next);
  musicEnabled=next;
  status.textContent=next?"On · Shows supported music when available.":"Off · No active media monitoring.";
  paint(true);
 }catch(e){
  // Fail closed, including if opt-in could not be saved.
  if(next)await a2.musicEnabled(false).catch(()=>{});
  musicEnabled=false;node.checked=false;
  status.textContent="Music unavailable · "+String(e.message||e);
  paint(true);
 }finally{node.disabled=false;}
}
$("nowPlaying").onchange=()=>void syncMusicPreference();
async function start(){await a2.ready();detailSize=detailSizeValue(await a2.storage.get("meter-detail-size").catch(()=>null));void a2.widgets.send("player-details",{detailControl:"read-lock"}).catch(()=>{});$("meter-first-hint").hidden=true;const capture=await a2.storage.get("meter-capture-policy");if(capture!=null&&(typeof capture!=="object"||Array.isArray(capture)))throw Error("Saved tracking policy is invalid; restart or restore before editing.");captureSync(capture);const timers=await a2.storage.get("meter-enrage").catch(()=>null);if(timers&&typeof timers==="object"&&!Array.isArray(timers))enrageDurations=timers;const p=await a2.storage.get("meter-prefs");if(p!=null&&(typeof p!=="object"||Array.isArray(p)))throw Error("Saved meter preferences could not be read safely. Restart or restore the saved profile before editing.");if(p&&typeof p==="object"&&!Array.isArray(p)){previousPrefs=p;prefs=Object.fromEntries(Object.keys(defaults).map(k=>[k,p[k]??defaults[k]]));const safe=MeterLogic.appearance(p);for(const key of MeterLogic.appearanceKeys)prefs[key]=safe[key]??(key==="barBasis"?"share":defaults[key]);if(safe.showHeader===false&&safe.showColumnLabels===undefined)prefs.showColumnLabels=false;prefs.performanceWindow=MeterLogic.performanceWindow(p.performanceWindow);prefs.visibilityMode=MeterLogic.visibilityMode(p.visibilityMode,p.idle);prefs.preserveEncounter=p.preserveEncounter!==false;prefs.standbyInfo=MeterLogic.standbyMode(p.standbyInfo,p);delete prefs.idle;}
 prefs=managed({...prefs,livePvePlacement:MeterLogic.livePvePlacement(prefs.livePvePlacement),livePveAccuracy:prefs.livePveAccuracy!==false,livePveCritical:prefs.livePveCritical!==false,meterKeys:["off","alt","shift"].includes(prefs.meterKeys)?prefs.meterKeys:"off",record:prefs.record!==false});if(!["all","top5","top8","mine"].includes(prefs.playerFilter))prefs.playerFilter="all";prefs.pvpTimeout=PvpSessions.timeout(prefs.pvpTimeout);try{pvp=PvpSessions.create(await a2.storage.get(PVP_KEY)??null);if(gameRunning){pvp.character(character);for(const pending of pvpPending)if(pending.key===pvp.key()){pvp.area(pending.map);recordPvpEvent(pending.event);}if(pvp.area(standbyTelemetry?.mapId))pvpChanged();schedulePvp();}}catch(e){pvpSaveError="PvP recording unavailable: "+String(e?.message||e);}finally{pvpLoading=false;pvpPending=[];}pvpStatus();
 if(!["never","day","week"].includes(prefs.retention))prefs.retention="never";
 savedRetention=prefs.retention;
 if(p?.contentThemes&&typeof p.contentThemes==="object"){for(const scope of ["dungeon","dummy","abyss","world"]){const value=p.contentThemes[scope];if(typeof value==="string"&&value.length<=50&&value){contentThemes[scope]=value;contentThemeFull[scope]=MeterLogic.legacyActivityFull(p,scope);}}}
 appearanceBase=p&&Object.hasOwn(p,"appearanceBase")
  ?(p.appearanceBase==="original"||p.visualStudioVersion===1&&Object.hasOwn(builtins,p.appearanceBase)?p.appearanceBase:"")
  :(Object.keys(builtins).find(key=>matchesLook(builtins[key]))||"");
 try{await loadHistory();}catch(e){showCommittedHistory(archive.current());feedback("History recovery: "+String(e.message||e));}
 let storedWallpaper=null;try{storedWallpaper=await a2.storage.get(WALLPAPER_KEY);}catch{try{storedWallpaper=await a2.storage.get(WALLPAPER_KEY);}catch{$("standby-feedback").textContent="Saved background could not be read. Restart Companion to retry."; $("standby-feedback").dataset.error="true";}}
 if(StandbyCard.validWallpaper(storedWallpaper)){wallpaper=storedWallpaper;wallpaperRevision=Date.now();$("standbyScene").querySelector('option[value="auto"]').textContent="My saved photo";}else if(storedWallpaper!=null){$("standby-feedback").textContent="Saved background is invalid. Choose a photo again; the original saved data was not changed.";$("standby-feedback").dataset.error="true";}
 const saved=await a2.storage.get("meter-appearance-presets");if(saved!=null&&!Array.isArray(saved))throw Error("Saved looks could not be read safely; restart or restore before editing.");
 if(Array.isArray(saved))customPresets=saved.filter(x=>x&&typeof x.name==="string"&&x.name.length<=40&&x.values&&typeof x.values==="object").slice(0,12).map(x=>({name:x.name,values:MeterLogic.completeLook(x.values)})).filter(x=>x.values&&x.name.trim());
 syncPresetList();syncControls();appearanceEditor.restoreHints();
 prune();ready=true;
 // A missing setting is false for both new installations and upgrades.
 try{if(await a2.storage.get("meter-now-playing-v1")===true){
  await a2.musicEnabled(true);musicEnabled=true;$("nowPlaying").checked=true;
  $("music-status").textContent="On · Shows supported music when available.";
 }}catch(e){$("music-status").textContent="Music unavailable · "+String(e.message||e);}
 $("nowPlaying").disabled=false;
 scheduleBacklog();document.body.dataset.meterReady="true";if(prefs.overlay)await a2.widgets.lock(prefs.lock).catch(()=>{});paint(true);}
start().catch(e=>{document.body.dataset.meterReady="false";feedback(String(e));for(const node of document.querySelectorAll("input,select,textarea,button"))node.disabled=true;window.reportAssistant?.("Settings unavailable · restart or recover your profile");});
a2.on("companionTask",id=>{
 if(id==="changes"){
  selectMeterTab("appearance");changed.hidden=false;showChanges();
  const focus=changesHeading;focus.focus();focus.dispatchEvent(new Event("companion-reveal",{bubbles:true}));return;
 }
 if(id==="meter-history"){selectMeterTab("history");return;}if(id==="meter-live"){selectMeterTab("live");return;}if(id==="preview"){selectMeterTab("appearance");return;}
 if(!["meter-standby","meter-appearance","meter-history-config","meter-tracking","meter-general","meter-combat","saved-looks"].includes(id))return;
 selectMeterTab(["meter-appearance","meter-standby","saved-looks"].includes(id)?"appearance":"settings");
 jumpToSettings(id);
});
$("manage-storage").onclick=()=>{
 jumpToSettings("meter-history-config");
 $("retention").focus();
};
function renderRun(){
 const node=$("run-summary"),input=$("run-label");const key=String(selected?.id??"");if(input.dataset.id!==key){input.dataset.id=key;input.value=selected?.runLabel||"";}
 const own=selected&&MeterLogic.rows(selected).find(r=>r.own);const can=selected&&selected.id!==live?.id&&!selected.dummy&&selected.mapId>=600000&&selected.mapId<700000&&selected.serverId&&own?.name&&own?.job;
 $("run-save").disabled=!can;input.disabled=!can;$("run-auto").disabled=!can||(!selected?.runLabel&&!selected?.autoRunExcluded);node.replaceChildren();if(!can){node.textContent="Select a saved dungeon encounter with verified character and server.";return;}
 const manual=!!selected.runLabel;
 const group=manual?MeterLogic.runSummary(history,summarize(selected)):MeterLogic.automaticVisit(history,summarize(selected),live?.id)||MeterLogic.suggestedVisit(history,summarize(selected),live?.id);if(!group){node.textContent=selected.autoRunExcluded?"Automatic grouping excluded for this encounter. Use its automatic run to restore grouping.":"No verified automatic visit for this encounter. Assign the same unique run label to fights from one visit.";return;}
 const line=x=>{const el=document.createElement("p");el.textContent=x;node.append(el);};line(group.records.length+(manual?" manually grouped attempts":group.automatic?" automatically grouped encounters · observed dungeon visit":" possible attempts · same map and character, gaps up to 10 minutes. Estimate only, no assignments saved")+" · "+group.included.length+" counted · "+group.overlap+" overlapping, partial or invalid excluded");
 if(group.included.length){line(group.clears+" clears · "+group.wipes+" wipes · elapsed "+MeterLogic.elapsed(group.elapsed)+" · encounter time "+MeterLogic.elapsed(group.active)+" · estimated downtime "+MeterLogic.elapsed(group.downtime));line("Personal damage "+MeterLogic.fmt(group.damage)+" · observed healing "+MeterLogic.fmt(group.healing)+" · deaths "+(group.deaths??"—")+" · active encounter DPS "+MeterLogic.fmt(group.dps));}if(group.automatic){const counted=new Set(group.included.map(f=>f.id));for(const f of group.records)line((f.targetName||"Encounter")+" · "+(f.outcome||"Unknown outcome")+" · "+MeterLogic.elapsed(f.duration)+(counted.has(f.id)?"":" · excluded from totals"));}else{for(const f of group.included)line((f.targetName||"Encounter")+" · "+(f.outcome||"Unknown outcome")+" · "+MeterLogic.elapsed(f.duration));}
 line((group.automatic?"Only confirmed clears and wipes with good capture coverage count toward totals. ":"")+"DPS divides personal damage by included encounter durations. Overlaps and known incomplete captures are excluded. Use the same run label on saved fights to group them manually.");
}
$("run-save").onclick=()=>{const fight=selected,label=$("run-label").value.trim().slice(0,48);if(!fight||$("run-save").disabled)return;void queueHistory(async()=>{if(fight.id===live?.id||!history.some(h=>h.id===fight.id))throw Error("Select a finalized encounter.");const stored=await a2.storage.get(historyKey(fight.id));if(stored?.id!==fight.id)throw Error("Could not read encounter.");const revised={...stored,runLabel:label,autoRunExcluded:!label};await persistFight(revised);if(selected?.id===revised.id){selected=revised;renderHistoryReport(true);}}).catch(()=>{});};
$("run-auto").onclick=()=>{const fight=selected;if(!fight||$("run-auto").disabled)return;void queueHistory(async()=>{
 if(fight.id===live?.id||!history.some(h=>h.id===fight.id))throw Error("Select a finalized encounter.");
 const stored=await a2.storage.get(historyKey(fight.id));if(stored?.id!==fight.id)throw Error("Could not read encounter.");
 const revised={...stored,runLabel:"",autoRunExcluded:false};await persistFight(revised);
 if(selected?.id===revised.id){selected=revised;renderHistoryReport(true);showHistory();}
 }).catch(()=>{});};
$("review-save").onclick=()=>{
 const fight=selected;if(!fight)return;
 const session=$("review-session").value.trim().slice(0,48),notes=$("review-note").value.trim().slice(0,500);
 void queueHistory(async()=>{
  if(!history.some(h=>h.id===fight.id))throw Error("Encounter no longer available.");
  const stored=await a2.storage.get(historyKey(fight.id));
  if(stored?.id!==fight.id)throw Error("Could not read encounter.");
  const revised={...stored,session,notes};await persistFight(revised);
  if(live?.id===revised.id)live={...live,session,notes};
  if(selected?.id===revised.id){selected=revised;renderHistoryReport(true);$("review-status").textContent="Saved locally.";}
 }).catch(()=>{});
};
$("review-copy").onclick=async()=>{
 if(!selected)return;
 const summary=CombatReview.anonymous(selected);
 try{await navigator.clipboard.writeText(summary);$("review-status").textContent="Anonymous summary copied.";}
 catch{const out=document.createElement("textarea");out.readOnly=true;out.value=summary;out.setAttribute("aria-label","Anonymous summary");$("review-status").textContent="Press Ctrl+C to copy."; $("review-status").append(out);out.select();}
};
function publicReportText(){if(!selected)return "";const v=MeterLogic.publicReport(selected);return ["Encounter · "+MeterLogic.elapsed(v.duration)+" · "+v.coverage+" coverage",...v.players.map(r=>r.label+" · "+(r.dps===null?"—":Math.round(r.dps))+" DPS · "+(r.hps===null?"—":Math.round(r.hps))+" HPS · "+(r.deaths??"—")+" deaths")].join("\n");}
$("report-preview-button").onclick=()=>{$("report-preview").textContent=publicReportText();};
$("report-html").onclick=()=>{if(!selected)return;const report=MeterLogic.publicReport(selected),escape=x=>String(x??"—").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));const content='<!doctype html><html lang="en"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;; style-src &apos;unsafe-inline&apos;"><title>Anonymous encounter</title><style>body{background:#101a2a;color:#e5d4ac;font:16px system-ui;padding:24px;max-width:860px;margin:auto}details{padding:12px;border-bottom:1px solid #46536a}summary{cursor:pointer}p{color:#eee}</style><h1>Anonymous encounter</h1><p>Duration '+escape(MeterLogic.elapsed(report.duration))+' · '+escape(report.coverage)+' coverage</p>'+report.players.map(r=>'<details><summary>'+escape(r.label)+' · '+escape(r.dps===null?null:Math.round(r.dps))+' DPS</summary><p>Damage '+escape(r.damage)+' · HPS '+escape(r.hps===null?null:Math.round(r.hps))+' · Deaths '+escape(r.deaths)+'</p></details>').join("")+'</html>';const url=URL.createObjectURL(new Blob([content],{type:"text/html;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="anonymous-encounter.html";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);$("review-status").textContent="Anonymous HTML prepared; check your downloads.";}
$("report-png").onclick=()=>{if(!selected)return;const report=MeterLogic.publicReport(selected),canvas=document.createElement("canvas"),w=1000;canvas.width=w;canvas.height=164+report.players.length*48;const ctx=canvas.getContext("2d");if(!ctx){$("review-status").textContent="Image rendering unavailable.";return;}ctx.fillStyle="#101a2a";ctx.fillRect(0,0,w,canvas.height);ctx.fillStyle="#e5d4ac";ctx.font="bold 32px system-ui";ctx.fillText("Anonymous encounter",32,48);ctx.font="18px system-ui";ctx.fillText("Duration "+MeterLogic.elapsed(report.duration)+" · "+report.coverage+" coverage · Observed statistics",32,82);ctx.fillStyle="#a9b6c7";ctx.fillText("PLAYER",32,130);ctx.fillText("DPS",370,130);ctx.fillText("HPS",600,130);ctx.fillText("DEATHS",825,130);const fmt=x=>x===null?"—":Math.round(x).toLocaleString();report.players.forEach((r,i)=>{const y=145+i*48;ctx.fillStyle=i%2?"#162337":"#1b2a40";ctx.fillRect(20,y,w-40,44);ctx.fillStyle="#f2f3f5";ctx.fillText(r.label,32,y+29);ctx.fillText(fmt(r.dps),370,y+29);ctx.fillText(fmt(r.hps),600,y+29);ctx.fillText(fmt(r.deaths),825,y+29);});canvas.toBlob(blob=>{if(!blob){$("review-status").textContent="PNG encoding unavailable.";return;}const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="anonymous-encounter.png";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);$("review-status").textContent="Anonymous PNG prepared; check your downloads.";},"image/png");};
function transfer(action){
 const status=$("transfer-state"),box=$("transfer-text");
 $("transfer-in").disabled=$("transfer-out").disabled=true;
 void queueHistory(async()=>{
  if(action==="out"){
   if(!$("transfer-private").checked)throw Error("Confirm inclusion of private encounter fields before exporting a compatible backup.");
   $("transfer-private").checked=false;
   const start=(Math.max(1,Math.min(25,Number($("transfer-batch").value)||1))-1)*10;
   const list=filteredHistory().slice(start,start+10),records=[];
   for(const h of list){
    const record=await a2.storage.get(h.key);
    if(record?.id!==h.id)throw Error("Unreadable encounter in batch.");
    records.push(record);
   }
   if(!records.length)throw Error("No encounters in this batch.");
   box.value=JSON.stringify({format:"mrez-encounters",version:1,records});box.focus();box.select();
   status.textContent=records.length+" selected. Press Ctrl+C and save privately.";return;
  }
  const records=CompanionHistory.parseBackup(box.value);
  let added=0;
  for(const record of records){
   if(record.last<MeterLogic.retentionStart(prefs.retention))continue;
   const existing=live?[...history,summarize(live)]:history;
   const candidate=CompanionHistory.importCandidate(record,existing,MeterLogic.job);
   if(!candidate)continue;
   await persistFight(candidate);added++;
  }
  status.textContent=added+" added. "+(records.length-added)+" existing or outside retention.";
 }).catch(e=>{status.textContent=String(e.message||e);}).finally(()=>{$("transfer-in").disabled=$("transfer-out").disabled=false;});
}
$("transfer-in").disabled=true;
$("transfer-out").disabled=true;

const groupHelp=MeterRender.el("button","","Review tracking options");
groupHelp.type="button";groupHelp.hidden=true;
groupHelp.onclick=()=>jumpToSettings("meter-tracking");
$("tracking-reason").after(groupHelp);
const showGroup=document.createElement("button");
showGroup.type="button";showGroup.hidden=true;
$("tracking-reason").after(showGroup);
showGroup.onclick=()=>{
 if(prefs.playerFilter==="mine"){
  $("playerFilter").value="all";$("playerFilter").dispatchEvent(new Event("change",{bubbles:true}));
 }else if(appliedPolicy?.scope==="self")selectTrackingPreset("party");
 trackingEvidence();
};
function trackingEvidence(){
 const p=practiceState.active?{...captureDefaults,scope:practiceState.scope,targets:"all",dungeon:false,dummy:true,world:false,abyss:false}:appliedPolicy||captureDefaults,v=(!practiceState.active&&!previewMode&&live&&!live.idle?live:practiceViewForLab());
 const reason=$("tracking-reason");
 const mine=prefs.playerFilter==="mine",personal=p.scope==="self";
 showGroup.hidden=!!(previewMode||practiceState.active||(!mine&&!personal));
 Companion.put(showGroup,mine?"Show all tracked players":"Use party tracking preset");
 const onlyOwn=v?.rows?.length===1&&v.rows[0].own&&p.scope==="party";
 groupHelp.hidden=!!(!onlyOwn||mine||previewMode||practiceState.active||v.idle||v.ended);
 const issue=mine?"My DPS hides other players.":personal?"Personal tracking records only your hits.":
  onlyOwn&&v.rosterConfirmed===false?"Only your hits are confirmed. If you joined mid-run, wait for a roster refresh or rejoin the group when safe. Nearby tracking can include outsiders. Earlier hits cannot be recovered.":
  onlyOwn&&v.dummy?"Waiting for confirmed teammates hitting this exact dummy. Check that you are grouped and using the same target.":
  onlyOwn&&v.partySize>1?"Roster detected. No teammate hits matched this target yet.":"";
 const warning=previewMode?"Sample encounter · return to live to see your combat.":issue?issue:!v?"":v.unresolvedActors>0?"Some player identities are still pending.":v.captureIncomplete?"Some observed damage could not be attributed.":v.groupCoverage===false?"Incomplete party data. Only observed members are shown.":v.truncated?"Actor limit reached. The ranking is incomplete.":v.idle?"Showing the previous encounter.":"";
 if(v||previewMode){Companion.put(reason,warning);reason.hidden=!warning||practiceState.active;}else{reason.hidden=true;}
 if(!$("tracking-info").open)return;
 const lines=[({party:"Self and party",self:"Self only",nearby:"Observed nearby"})[p.scope],
  ({boss:"Bosses and dummies",current:"Current target follows your direct hit",all:"All PvE targets tracked separately"})[p.targets]];
 if(!p.dummy)lines.push("Training dummy tracking off");
 if(v){
  lines.push(MeterLogic.coverage(v)+" coverage",v.targetName||"Selected target");
  if(Number.isFinite(v.groupObserved))lines.push(v.groupObserved+"/"+v.groupSize+" roster members observed");
  if(v.truncated)lines.push("Actor limit reached");
  if(v.skillDetailsComplete===false)lines.push("Incomplete skills");
  if(v.initialHpPercent!=null&&v.initialHpPercent<95&&!v.dummy)lines.push("Late start possible");
  if(v.targetLocked)lines.push("Target locked");
  if(v.dummy&&v.dummySeconds)lines.push(v.outcome==="timed"?"Timed run complete":MeterLogic.trialRemaining(v)!=null?MeterLogic.trialRemaining(v)+"s left":"Trial inactive");
  if(v.targets?.length>1)lines.push(v.targets.length+" separate targets");
  if(v.unresolvedActors>0)lines.push(v.unresolvedActors+" identities pending");
 }else {const map=standbyTelemetry?.mapId;if(!gameRunning)lines.push("Start AION 2 and enter your character");else if(!Number.isInteger(map))lines.push("Waiting for map and character data");else if(map>=20&&map<=23&&!p.abyss)lines.push("Abyss tracking is off");else if(MeterLogic.dungeonMap(map)&&!p.dungeon)lines.push("Dungeon and solo trial tracking is off");else if(!MeterLogic.dungeonMap(map)&&!(map>=20&&map<=23)&&!p.world)lines.push(p.dummy?"Field tracking off; training dummies only":"Open-world tracking is off");else lines.push(p.targets==="boss"?"Waiting for a boss"+(p.dummy?" or training dummy":"")+" hit":"Waiting for an eligible damaging hit");
  if(!previewMode){reason.hidden=practiceState.active;Companion.put(reason,lines.at(-1));}
 }
 if(p.scope!=="self")lines.push("On a dummy, only identified players on the same target appear"+(p.scope==="party"?" after party confirmation.":"."));
 Companion.put($("tracking-evidence"),lines.join(" · "));
}
$("tracking-info").ontoggle=trackingEvidence;
document.addEventListener("keydown",e=>{
 if(!ready||!visible||e.repeat||e.defaultPrevented||e.ctrlKey||e.metaKey||e.target.closest?.("input,select,textarea,[contenteditable]"))return;
 if(!(prefs.meterKeys==="alt"&&e.altKey&&!e.shiftKey||prefs.meterKeys==="shift"&&e.shiftKey&&!e.altKey))return;
 switch(e.code){
  case "KeyL":$("lock").click();break;
  case "KeyO":$("overlay").click();break;
  case "KeyV":quickFight=null;quickToken++;$("live").click();paint(true);break;
  case "KeyP":{const row=MeterLogic.rows(live||retained).find(x=>x.own);if(row){$("live").click();details(row);}break;}
  case "KeyS":jumpToSettings("meter-standby");break;
  default:return;
 }
 e.preventDefault();
});

