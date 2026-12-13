(() => {
"use strict";
const invoke=window.__TAURI__?.core?.invoke;
const listen=window.__TAURI__?.event?.listen;
const $=id=>document.getElementById(id);
const specs=[
 {id:"dps-meter",tab:"meter",name:"DPS Meter",icon:"▥",desc:"Opt-in party damage, skill details and compact overlay."},
 {id:"boss-telegraph",tab:"raid",name:"Raid Assistant",icon:"⚔︎",desc:"Hear boss warnings and see Ludra Bingo guidance."},
 {id:"heal-alert",tab:"combat",name:"Cooldowns & Buffs",icon:"◉",desc:"Track your own skill cooldowns, charges and timed buffs."},
 {id:"objective-tracker",tab:"objective",name:"Boss HP Tracker",icon:"◎",desc:"Track nearby bosses and Corridor Cores."},
 {id:"black-cloud-cards",tab:"utility",name:"Black Cloud Shop",icon:"◇",desc:"See item recommendations and skin ownership."},
 {id:"hidden-cube-radar",tab:"cube",name:"Hidden Cube Radar",icon:"▣",desc:"Find nearby cubes when you have enough keys."},
 {id:"event-timers",tab:"timers",name:"Event Timers",icon:"◷",desc:"See upcoming events and pin field boss respawns."},
 {id:"performance-monitor",tab:"performance",name:"Ping & FPS",icon:"⌁",desc:"Performance monitor: live ping, game FPS and daily averages."}
];
let view=null, busy=false,refreshing=false,closed=false,bootReady=false,loaded=false,epoch=0,lastList=0,activeTab="overview",workspaceHidden=false;
const frames=new Map(),scrollPositions=new Map(),assistantReports=new Map();let meterSettingsPending=false;
let gameState="checking",currentMap=null,probeBusy=false,probeState="idle",probeReading=false,probeEpoch=0;
const guidance={
 timers:"Pin an event and enable reminders in Timer settings. Automatic server selection follows your character.",
 performance:"Start AION 2 to see ping. Enable FPS sampling if you also want FPS in the meter.",
 meter:"Turn on the meter to collect confirmed party PvE damage. Disable it to discard live meter state. History is local.",
 raid:"Enter a supported raid to receive mechanic callouts automatically. Use Test callout to check your voice and overlay before the fight.",
 combat:"Enable cooldowns or buffs independently, then select discovered skills or effects.",
 objective:"Nearby bosses and Corridor Cores appear when Companion receives their HP in Abyss, Ludra or a supported Sanctuary raid. You can also pin a known Abyss objective.",
 utility:"Open Black Cloud Merchant and select Special, Pets or Skins. Follow Badge setup to align the cards, capture both shop views and verify placement.",
 cube:"Carry enough keys and explore supported field maps. Radar distance and direction are estimates from position updates."
};
// Keep zone readiness distinct from the user's enable preference.
// These are eligibility hints only, not claims of actual live event detection.
const raidMaps=new Set([600081,600082,600083,620011,620021,620022,600053,600055,600058,610052,600063,600065,600068,610062,610010,610011,610012,610013,610020,610021,610022,610023,610070,610071,610072,610073]);
const objectiveMaps=new Set([20,21,22,23,600081,600082,600083,620021,620022]);
function readiness(id,map){
 if(id==="dps-meter")return ["Ready for eligible PvE hits","good"];
 if(id==="event-timers")return ["Server schedules and boss-map timers","good"];
 if(id==="performance-monitor")return ["Recording available measurements","good"];
 if(!Number.isInteger(map)||map<=0)return ["Waiting for map","neutral"];
 const abyss=map>=20&&map<=23;
 if(id==="boss-telegraph")return raidMaps.has(map)?["Supported raid · waiting for mechanics","good"]:["Paused · outside supported raids","neutral"];
 if(id==="objective-tracker")return objectiveMaps.has(map)?["Supported area · waiting for HP data","good"]:["Paused · outside supported areas","neutral"];
 if(id==="black-cloud-cards")return abyss?["Badges paused in Abyss · collection active","neutral"]:["Waiting for shop","neutral"];
 if(id==="hidden-cube-radar")return abyss?["Radar paused in Abyss","neutral"]:["Waiting for eligible cubes","neutral"];
 return ["Waiting for local skill records","good"];
}
function updateConnectionGuide(){
 const copy={
 checking:["Connecting to Companion","Checking the game and installed assistants."],
 offline:["Start AION 2","Log in to your character to activate enabled assistants."],
 waiting:["Enter the game","Enter a map so Companion can identify your character."],
 connected:["Ready to play",""],
 error:["Connection unavailable","Open Troubleshooting to reconnect or copy support information."]
 }[gameState];
 $("connection").dataset.state=gameState;
 $("guide-title").closest("section").hidden=gameState==="connected";
 setText("guide-title",copy[0]);setText("guide-copy",copy[1]);setText("setup-connection",gameState==="connected"?"Connected. Your character is detected.":copy[1]);
 for(const node of document.querySelectorAll(".assistant-state")){
  const id=node.dataset.assistant,on=enabled(id),failed=frames.get(id)?.failed;
  const eligibility=readiness(id,currentMap);
  const next=failed?"Controls failed to load":!on?status(id):gameState==="connected"?eligibility[0]:gameState==="offline"?"Enabled · game closed":gameState==="error"?"Enabled · connection unavailable":"Enabled · waiting for connection";
  if(node.textContent!==next)node.textContent=next;
  node.classList.toggle("statusgood",on&&!failed&&gameState==="connected"&&eligibility[1]==="good");
  node.classList.toggle("statusbad",!!failed||!!plugin(id)?.error||loaded&&!plugin(id));
 }
 setText("diag-suggestion",gameState==="offline"?"Start AION 2, sign in, then reopen Companion.":gameState==="waiting"?"Enter a map and perform an in-game action. If no data appears, reconnect.":gameState==="error"?"Use Reconnect to game. If it still fails, copy diagnostics for support.":gameState==="connected"?"Game data is connected. If an overlay is missing, check its assistant settings and visibility rules.":"Checking connection…");
 const probe=$("probe-start");probe.disabled=probeBusy||probeState==="recording"||gameState!=="connected";probe.title=gameState!=="connected"?"Connect to AION 2 before recording.":"";
}

const make=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e};
let noticeTimer,lastNotice="",lastNoticeAt=0;
function dismissNotice(){clearTimeout(noticeTimer);$("notice").hidden=true;$("notice-text").textContent="";}
function say(message,error=false){
 const text=String(message??"").trim().slice(0,600);if(!text)return;
 const key=String(error)+text,now=Date.now();
 if(key===lastNotice&&now-lastNoticeAt<15000)return;
 lastNotice=key;lastNoticeAt=now;clearTimeout(noticeTimer);
 $("notice").hidden=false;$("notice-text").textContent=text;$("notice-icon").textContent=error?"!":"✓";
 $("notice").classList.toggle("error",error);
 if(!error)noticeTimer=setTimeout(dismissNotice,3000);
}
$("notice-dismiss").addEventListener("click",dismissNotice);
function setText(id,text){const e=$(id);text=String(text??"");if(e.textContent!==text)e.textContent=text}
function plugin(id){return view?.plugins?.find(p=>p.id===id)}
function enabled(id){const p=plugin(id);return !!p&&!p.error&&!view?.disabled?.includes(id)}
function status(id){const p=plugin(id);return p?.error?"Load error":p?enabled(id)?"Enabled":"Disabled":loaded?"Not installed":"Checking…"}
const navArt={experimental:"M9 3h6M10 3v7l-5 8a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-8V3M8 15h8","overlay-visibility":"M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7zM12 9a3 3 0 1 0 .01 0",overview:"M3 11l9-8 9 8M5 10v10h14V10M9 20v-6h6v6",meter:"M4 20V10h4v10M10 20V4h4v16M16 20v-7h4v7",raid:"M4 4l5 1 10 10-4 4L5 9 4 4M14 10l6-6-1 5-4 4M4 20l5-5M3 15l6 6M15 21l6-6",combat:"M12 6v6l4 2M12 2a10 10 0 1 0 .01 0",objective:"M12 3a9 9 0 1 0 .01 0M12 7a5 5 0 1 0 .01 0M12 12h.01",utility:"M4 7h16l-1 14H5L4 7M8 7V5a4 4 0 0 1 8 0v2",cube:"M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10",timers:"M12 3a9 9 0 1 0 .01 0M12 7v5l3 2",performance:"M2 12h5l3-7 4 14 3-7h5",preferences:"M12 8a4 4 0 1 0 .01 0M12 2v2M12 20v2M2 12h2M20 12h2M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2",diagnostics:"M4 4h16v16H4zM7 8h10M7 12h10M7 16h6"};
function iconFor(tab){const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg"),path=document.createElementNS(ns,"path");svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("aria-hidden","true");path.setAttribute("d",navArt[tab]||navArt.overview);svg.append(path);return svg;}
for(const b of document.querySelectorAll(".rail [data-tab]"))b.querySelector(".nav-icon").replaceChildren(iconFor(b.dataset.tab));
function nav(tab){
 const target=document.querySelector(".rail [data-tab='"+tab+"']");
 if(!target)return;
 if(tab===activeTab){$("workspace-content").scrollTop=0;$(tab).querySelector("h1")?.focus({preventScroll:true});return;}
 cancelLayoutDelete();
 const main=$("workspace-content");
 scrollPositions.set(activeTab,main.scrollTop);
 activeTab=tab;
 try{localStorage.setItem("mrez.workspace.lastPage",tab)}catch{}
 for(const b of document.querySelectorAll(".rail nav button"))b.toggleAttribute("aria-current",b===target);
 target.setAttribute("aria-current","page");
 for(const pane of document.querySelectorAll(".pane"))pane.hidden=pane.id!==tab;
 setText("breadcrumb",target.title);
 syncVisibility();
 main.scrollTop=scrollPositions.get(tab)||0;
 $(tab).querySelector("h1")?.focus({preventScroll:true});
 if(tab==="preferences"||tab==="diagnostics")refresh();
 if(tab==="experimental")void inputStatus();
}
// Export only workspace controls; never include history or plugin storage.
const snapshotKey="mrez.workspace.recovery.v1";
let snapshotSignature="",snapshots=[];
function rotateWorkspace(state){
 const ids=specs.map(s=>s.id),workspace=workspaceBackup(state,ids);
 if(workspace.assistants.length!==ids.length)return;
 const raw=JSON.stringify(workspace);
 if(snapshotSignature===raw)return;
 try{
  if(!snapshotSignature){
   const stored=JSON.parse(localStorage.getItem(snapshotKey)||"[]");
   if(Array.isArray(stored))snapshots=stored.slice(0,4).filter(x=>{
    try{backupPlan(x.raw,state,ids);return Number.isSafeInteger(x.at);}catch{return false;}
   });
  }
  if(snapshots[0]?.raw!==raw)snapshots=[{at:Date.now(),raw},...snapshots.slice(0,3)];
  localStorage.setItem(snapshotKey,JSON.stringify(snapshots));
  snapshotSignature=raw;
  $("backup-snapshot").replaceChildren(...snapshots.map((x,i)=>{
   const option=document.createElement("option");option.value=String(i);
   option.textContent=(i?"Previous "+i:"Current")+" · "+new Date(x.at).toLocaleString();return option;
  }));
  $("backup-snapshot").selectedIndex=Math.min(1,snapshots.length-1);
 }catch{$("backup-previous").disabled=true;backupStatus("Local snapshots unavailable. Export the configuration manually.");}
}
$("backup-previous").onclick=()=>{
 const item=snapshots[Number($("backup-snapshot").value)];if(!item)return;
 $("backup-json").value=item.raw;$("backup-inspect").click();
};
function workspaceBackup(state,ids){
 return {format:"mrez-workspace",version:1,assistants:ids.filter(id=>state.plugins?.some(p=>p.id===id&&!p.error)).map(id=>({id,enabled:!state.disabled?.includes(id),hideClosed:!!state.hideClosed?.includes(id),hideUnfocused:!!state.hideUnfocused?.includes(id),...(id==="black-cloud-cards"?{}:{hideMenus:!state.showInMenus?.includes(id)})}))};
}
function backupPlan(raw,state,ids){
 if(typeof raw!=="string"||raw.length>16384)throw Error("Invalid or oversized configuration.");
 const b=JSON.parse(raw);
 if(b?.format!=="mrez-workspace"||b.version!==1||!Array.isArray(b.assistants)||b.assistants.length>ids.length)throw Error("Unsupported workspace configuration.");
 const current=workspaceBackup(state,ids).assistants,seen=new Set(),plan=[];
 for(const item of b.assistants){
  if(!item||typeof item!=="object"||Array.isArray(item)||!ids.includes(item.id)||seen.has(item.id))throw Error("Unknown or duplicate assistant.");
  seen.add(item.id);
  const existing=current.find(x=>x.id===item.id);
  if(!existing)throw Error("Assistant unavailable: "+item.id);
  const keys=item.id==="black-cloud-cards"?["enabled","hideClosed","hideUnfocused"]:["enabled","hideClosed","hideUnfocused","hideMenus"];
  if(keys.some(k=>typeof item[k]!=="boolean")||Object.keys(item).some(k=>k!=="id"&&!keys.includes(k)))throw Error("Invalid configuration for "+item.id);
  for(const k of keys){
   if(existing[k]===item[k])continue;
   plan.push({id:item.id,key:k,previous:existing[k],value:item[k]});
  }
 }
 return plan;
}
function controlFocus(){
 const element=document.activeElement;
 return {scope:element?.closest(".pane")?.id,label:element?.getAttribute("aria-label")};
}
async function action(fn,success="Settings saved."){
 if(busy||!invoke)return;
 const focus=controlFocus();
 busy=true;epoch++;
 overlayCheck=null;setText("overlay-check-result","");
 for(const control of document.querySelectorAll(" #cards input,.modulehead input,#visibility input,#visibility-reset,#visibility-undo"))control.disabled=true;
 try{await fn();say(success)}
 catch(e){say(String(e?.message||e),true)}
 finally{
  busy=false;epoch++;
  if(!closed){render(document.activeElement===document.body?focus:controlFocus());lastList=0;refresh()}
 }
}
let reviewedBackup=null;
function clearBackupReview(){reviewedBackup=null;$("backup-review").hidden=true;}
function backupStatus(s){setText("backup-status",s);}
$("backup-json").addEventListener("input",()=>{clearBackupReview();backupStatus("");});
$("backup-cancel").onclick=()=>{clearBackupReview();backupStatus("Restore cancelled.");};
$("backup-download").onclick=async()=>{
 if(!loaded||busy){backupStatus("Wait for the assistant list.");return;}
 const button=$("backup-download");button.disabled=true;
 backupStatus("Saving to Downloads…");
 try{
  const name=await invoke("companion_workspace_export");
  if(typeof name!=="string"||!/^MrEz-workspace-\d+\.json$/.test(name))throw Error("No file confirmation.");
  backupStatus("Saved to Downloads · "+name);
 }catch(error){
  $("backup-manual").open=true;
  backupStatus("Could not save the file. "+String(error?.message||error)+" Use Export configuration and Copy JSON below.");
 }finally{button.disabled=false;}
};
$("backup-file").onchange=async()=>{const file=$("backup-file").files?.[0];if(!file)return;clearBackupReview();try{if(file.size>16384)throw Error("Backup file is too large.");$("backup-json").value=await file.text();clearBackupReview();$("backup-inspect").click();}catch(e){backupStatus(String(e.message||e));}finally{$("backup-file").value="";}};
$("backup-export").onclick=()=>{if(!loaded||busy){backupStatus("Wait for the assistant list.");return;}clearBackupReview();$("backup-json").value=JSON.stringify(workspaceBackup(view,specs.map(s=>s.id)),null,2);$("backup-json").focus();$("backup-json").select();backupStatus("Configuration ready. Copy the selected text to a safe place.");};
$("backup-copy").onclick=async()=>{
 const out=$("backup-json");
 if(!out.value.trim()){$("backup-export").click();if(!out.value.trim())return;}
 out.focus();out.select();
 try{await navigator.clipboard.writeText(out.value);backupStatus("Configuration copied.");}
 catch{backupStatus("Press Ctrl+C to copy the selected configuration.");}
};
$("backup-inspect").onclick=()=>{clearBackupReview();try{if(!loaded||busy)throw Error("Assistant list not ready.");const raw=$("backup-json").value,plan=backupPlan(raw,view,specs.map(s=>s.id));if(!plan.length){backupStatus("No changes needed.");return;}reviewedBackup={raw,signature:JSON.stringify(plan)};$("backup-changes").replaceChildren(...plan.map(op=>make("li","",specs.find(s=>s.id===op.id).name+" · "+({enabled:"Enabled",hideClosed:"Hide when game closed",hideUnfocused:"Hide when unfocused",hideMenus:"Hide in menus"}[op.key])+": "+(op.value?"On":"Off"))));setText("backup-summary",plan.length+" changes. Saved history is not modified.");$("backup-review").hidden=false;backupStatus("");}catch(e){backupStatus(String(e?.message||e));}};
$("backup-apply").onclick=async()=>{
 if(!reviewedBackup||busy||!loaded)return;
 let plan;
 try{plan=backupPlan($("backup-json").value,view,specs.map(s=>s.id));if(reviewedBackup.raw!==$("backup-json").value||reviewedBackup.signature!==JSON.stringify(plan))throw Error("Settings changed. Review the restore again.");}catch(e){clearBackupReview();backupStatus(String(e?.message||e));return;}
 clearBackupReview();for(const id of ["backup-apply","backup-export","backup-copy","backup-inspect","backup-json"])$(id).disabled=true;
 try{await action(async()=>{
  try{view=await invoke("companion_workspace_restore",{changes:plan});}
  catch(error){backupStatus("Restore failed. "+String(error?.message||error));throw error;}
  backupStatus(plan.length+" changes restored.");
 },"Workspace configuration restored.");}
 finally{for(const id of ["backup-apply","backup-export","backup-copy","backup-inspect","backup-json"])$(id).disabled=false;}
};
function switchFor(s){const b=make("input","switch");b.type="checkbox";b.checked=enabled(s.id);b.disabled=busy||!plugin(s.id)||!!plugin(s.id)?.error;b.setAttribute("role","switch");b.setAttribute("aria-label","Enable "+s.name);if(b.disabled&&!busy)b.title=status(s.id);b.addEventListener("change",()=>{const next=b.checked;action(async()=>{view=await invoke("plugin_set_enabled",{id:s.id,enabled:next})})});return b}
function syncVisibility(){
  const stage=$("assistant-stage");let shown=false;
  for(const [id,entry] of frames){const active=!workspaceHidden&&!document.hidden&&entry.spec.tab===activeTab;entry.container.hidden=entry.spec.tab!==activeTab;shown||=entry.spec.tab===activeTab;if(entry.visible!==active){entry.visible=active;entry.frame.deliver("visible",active)}}
  stage.hidden=!shown;
}
function syncFrames(){
 if(!invoke||!loaded||typeof window.createPluginFrame!=="function")return;
 for(const s of specs){
  const old=frames.get(s.id);
  if(!enabled(s.id)){if(old){old.frame.destroy();old.container.remove();frames.delete(s.id)}assistantReports.delete(s.id);continue}
  if(old)continue;
  const container=make("div","embedded-panel"),loading=make("p","loading","Loading assistant controls…");
  loading.setAttribute("role","status");
  container.hidden=s.tab!==activeTab;container.append(loading);$("assistant-stage").append(container);
  let entry;
  const fail=message=>{
   if(frames.get(s.id)!==entry||entry.failed)return;
   entry.failed=true;entry.frame.destroy();
   const recovery=make("div","panel missing-panel"),retry=make("button","","Retry loading");
   recovery.append(make("h2","","Assistant controls could not start"),make("p","",String(message)),retry);
   retry.addEventListener("click",()=>{if(frames.get(s.id)!==entry)return;entry.container.remove();frames.delete(s.id);syncFrames();updateConnectionGuide()});
   container.replaceChildren(recovery);updateConnectionGuide();say(s.name+": "+String(message),true);
  };
  const frame=window.createPluginFrame({id:s.id,stage:container,docked:true,onReady:()=>loading.remove(),toast:msg=>say(msg),onFailure:fail,onStatus:message=>{if(frames.get(s.id)!==entry||entry.failed)return;assistantReports.set(s.id,message);for(const node of document.querySelectorAll(".assistant-report"))if(node.dataset.assistant===s.id)node.textContent=message?"Last assistant report: "+message:"";},onSize:(h,sectionTop)=>{
   const el=container.querySelector("iframe");
   if(!el)return;
   el.title=s.name+" settings";
   if(Math.abs((parseInt(el.style.height)||0)-h)>2)el.style.height=h+"px";
   if(document.activeElement===el&&Number.isFinite(sectionTop)&&sectionTop>=0&&sectionTop<h&&s.tab===activeTab&&!container.hidden){
    const main=$("workspace-content");
    main.scrollTop+=el.getBoundingClientRect().top-main.getBoundingClientRect().top+sectionTop-18;
   }
  }});
  entry={spec:s,container,frame,visible:false,failed:false};frames.set(s.id,entry);
   if(s.id==="dps-meter"&&meterSettingsPending){meterSettingsPending=false;frame.deliver("companionOpenSettings",true)}
  frame.start().then(()=>{if(frames.get(s.id)!==entry||entry.failed)return;entry.visible=null;syncVisibility()}).catch(e=>fail(String(e)));
 }
 syncVisibility();
}
let overlayCheck=null;
function overlayReading(id){
 if(!overlayCheck||Date.now()-overlayCheck.at>=30000||overlayCheck.game!==gameState||overlayCheck.map!==currentMap)return null;
 return overlayCheck.rows.find(row=>row.id===id);
}
function explainOverlay(spec){
 const id=spec.id,row=overlayReading(id);
 if(plugin(id)?.error||frames.get(id)?.failed)return "Controls failed to load. Retry loading this assistant.";
 if(!enabled(id))return "Turn on this assistant above to use its overlay.";
 const hints=[];
 if(row?.outside)hints.push("A window has no display. Try Recover missing overlays.");
 if(row?.visible)hints.push("Visible at last check"+(row.locked?" · locked, so clicks go to the game.":"."));
 if(row?.closed)hints.push("Hidden while the game is closed.");
 if(row?.menu)hints.push("A game menu is hiding an overlay.");
 if(row?.focus)hints.push("Focus AION 2 to bring the overlay back.");
 if(row?.minimized)hints.push("An overlay is minimized.");
 if(!row?.visible){
  if(gameState!=="connected")hints.push("Start AION 2 and enter your character.");
  else if(readiness(id,currentMap)[1]==="neutral")hints.push(readiness(id,currentMap)[0]+".");
  if(!row?.open)hints.push(guidance[spec.tab]);
  if(!row?.focus&&view?.hideUnfocused?.includes(id))hints.push("Your rules hide this overlay when the game loses focus.");
  if(!row?.menu&&id!=="black-cloud-cards"&&!view?.showInMenus?.includes(id))hints.push("Your rules hide it in game menus.");
 }
 return hints.join(" ")||"Check overlay settings and try the preview.";
}
const expandedHelp=new Set();
function overlayHelp(panel,s){
 const why=make("button","","Why is my overlay missing?"),reason=make("div","overlay-help");
 why.type="button";reason.id="overlay-help-"+s.tab;reason.hidden=!expandedHelp.has(s.id);why.setAttribute("aria-controls",reason.id);why.setAttribute("aria-expanded",String(!reason.hidden));
 const copy=make("p","muted");copy.dataset.reason=s.id;copy.setAttribute("role","status");reason.append(copy);
 const add=(label,action)=>{const button=make("button","",label);button.type="button";button.onclick=action;reason.append(button);};
 add("Check again",()=>$("check-overlays").click());
 add("Visibility rules",()=>{nav("overlay-visibility");$("visibility-custom").open=true;$("visibility").querySelector('tr[data-assistant="'+s.id+'"] input')?.focus();});
 if(s.tab!=="utility")add("Recover missing overlays",()=>$("home-recover").click());
 if(enabled(s.id))add("Overlay settings",()=>openResult({tab:s.tab,name:s.name,task:({meter:"meter-general",combat:"control-id:overlay",raid:"focus:raid-look",objective:"control-id:overlay",timers:"focus:timer-options",cube:"control-id:radar",utility:"focus:shop-align",performance:"control-id:overlay"})[s.tab]}));
 why.onclick=()=>{
  reason.hidden=!reason.hidden;why.setAttribute("aria-expanded",String(!reason.hidden));
  if(!reason.hidden){expandedHelp.add(s.id);copy.textContent=explainOverlay(s);$("check-overlays").click();}
  else expandedHelp.delete(s.id);
 };
 panel.append(why,reason);
}

function renderOverlayCheck(){const fresh=overlayCheck&&Date.now()-overlayCheck.at<30000&&overlayCheck.map===currentMap&&overlayCheck.game===gameState;for(const node of document.querySelectorAll("[data-reason]"))if(!node.parentElement.hidden){
 const spec=specs.find(s=>s.id===node.dataset.reason);
 const message=explainOverlay(spec);if(node.textContent!==message)node.textContent=message;
}
if(!fresh&&overlayCheck)setText("overlay-check-result","Visibility may have changed. Check again for current windows.");
for(const node of document.querySelectorAll(".overlay-window-state")){const id=node.dataset.assistant,row=fresh?overlayCheck.rows.find(x=>x.id===id):null;const next=row?row.visible?("Visible at last check · "+row.visible+" window"+(row.visible===1?"":"s")):row.hidden?"Hidden at last check":"No open overlay at last check":"";if(node.textContent!==next)node.textContent=next;}}
$("check-overlays").onclick=async()=>{const b=$("check-overlays");b.disabled=true;const map=currentMap,game=gameState,revision=epoch;try{const rows=await readNative("companion_overlay_status");if(map!==currentMap||game!==gameState||epoch!==revision)throw Error("Settings or connection changed. Check again.");if(!Array.isArray(rows)||rows.length!==specs.length||new Set(rows.map(r=>r.id)).size!==specs.length||!rows.every(row=>specs.some(s=>s.id===row.id)&&Number.isInteger(row.visible)&&Number.isInteger(row.hidden)&&row.visible>=0&&row.hidden>=0))throw Error("No complete visibility result.");overlayCheck={rows,at:Date.now(),map:currentMap,game:gameState};renderOverlayCheck();const names=rows.filter(row=>row.visible>0).map(row=>specs.find(s=>s.id===row.id).name);setText("overlay-check-result",names.length?"Visible at last check: "+names.join(", ")+". Recheck after changing game focus or settings.":"No overlay windows visible at last check. Enabled assistants may be waiting for data or hidden by rules.");}catch(e){overlayCheck=null;renderOverlayCheck();setText("overlay-check-result","Could not check visibility: "+String(e.message||e));}finally{b.disabled=false;}};
function receive(payload){if(payload?.plugin){frames.get(payload.plugin)?.frame.receive(payload)}else for(const entry of frames.values())entry.frame.receive(payload)}

function render({label:focused,scope:focusScope}=controlFocus()){
 if(view&&loaded&&!busy)rotateWorkspace(view);
 const cards=$("cards"),vis=$("visibility");
 $("visibility-reset").disabled=!loaded||busy||!invoke;
 $("visibility-undo").disabled=!loaded||busy||!invoke;
 const oldCards=new Map([...cards.children].map(e=>[e.dataset.assistant,e]));
 let body=vis.querySelector("tbody");if(!body){const table=make("table","visibility-table"),head=make("thead"),headrow=make("tr");for(const label of ["Assistant","Game closed","Game unfocused","Menus open"]){const th=make("th","",label);th.scope="col";headrow.append(th)}head.append(headrow);table.append(head);body=make("tbody");table.append(body);vis.append(table)}const oldRows=new Map([...body.children].map(e=>[e.dataset.assistant,e]));
 setText("activeCount",loaded?specs.filter(s=>enabled(s.id)).length+" of "+specs.length+" enabled":"Checking…");
  if(loaded){const counts=[["Game closed",specs.filter(s=>view?.hideClosed?.includes(s.id)).length,specs.length],["Unfocused",specs.filter(s=>view?.hideUnfocused?.includes(s.id)).length,specs.length],["Menus open",specs.filter(s=>s.id!=="black-cloud-cards"&&!view?.showInMenus?.includes(s.id)).length,specs.length-1]];setText("visibility-summary",counts.map(([label,n,total])=>label+": "+(n===total?"hide all":n===0?"show all":"hide "+n+"/"+total)).join(" · ")+" · Shop menus: automatic");
   const exceptions=[];
   for(const [title,key] of [["Game closed","hideClosed"],["Unfocused","hideUnfocused"],["Menus open","showInMenus"]]){
    const eligible=specs.filter(s=>key!=="showInMenus"||s.id!=="black-cloud-cards");
    const hidden=s=>key==="showInMenus"?!view?.[key]?.includes(s.id):view?.[key]?.includes(s.id);
    const minority=eligible.filter(hidden).length<=eligible.length/2;
    const names=eligible.filter(s=>hidden(s)===minority).map(s=>s.name);
    if(names.length)exceptions.push(title+(minority?" hides ":" allows ")+names.join(", "));
   }
   setText("visibility-exceptions",exceptions.join(" · "));
  }
 for(const s of specs){
  const p=plugin(s.id),previous=oldCards.get(s.id),previousRow=oldRows.get(s.id),page=$(s.tab),signature=JSON.stringify([loaded,p,enabled(s.id),view?.hideClosed?.includes(s.id),view?.hideUnfocused?.includes(s.id),view?.showInMenus?.includes(s.id)]);
  if(previous?.dataset.signature===signature&&previousRow){
   for(const control of [...previous.querySelectorAll("input"),...page.querySelectorAll(".modulehead input")]){control.checked=enabled(s.id);control.disabled=busy||!p||!!p.error;}
   for(const [label,key,invert] of [["Game closed","hideClosed",false],["Game unfocused","hideUnfocused",false],["Menus open","showInMenus",true]]){const control=previousRow.querySelector('td[data-label="'+label+'"] input');if(control){const included=view?.[key]?.includes(s.id)??false;control.checked=invert?!included:included;control.disabled=busy||!p||!!p.error;}}
   continue;
  }
  const c=make("article","card"),top=make("div","cardtop"),name=make("div","cardname");c.dataset.assistant=s.id;c.dataset.signature=signature;
  const summary=make("small","assistant-state",status(s.id));summary.dataset.assistant=s.id;
  const windowState=make("small","overlay-window-state","");windowState.dataset.assistant=s.id;const report=make("small","assistant-report",enabled(s.id)&&assistantReports.get(s.id)?"Last assistant report: "+assistantReports.get(s.id):"");report.dataset.assistant=s.id;name.append(make("h2","",s.name),make("p","",s.desc),summary,windowState,report);
  const icon=make("div","glyph");icon.append(iconFor(s.tab));icon.setAttribute("aria-hidden","true");
  top.append(icon,name);
  const bottom=make("div","actions"),open=make("button","","Configure");
  open.setAttribute("aria-label","Configure "+s.name);open.addEventListener("click",()=>nav(s.tab));const test=make("button","",s.tab==="performance"?"Preview readings":"Test / preview");test.type="button";test.disabled=!enabled(s.id);test.setAttribute("aria-label","Test "+s.name);test.onclick=()=>openResult({tab:s.tab,name:s.name,task:"preview"});bottom.append(switchFor(s),open,test);
  c.append(top,bottom);if(previous)previous.replaceWith(c);else cards.append(c);
  const helpOpen=page.querySelector("details")?.open;
  page.replaceChildren();
  const heading=make("h1","",s.name);heading.tabIndex=-1;
  page.append(heading,make("p","page-description",s.desc));
  const panel=make("div","panel compact-panel"),toggle=make("label","modulehead"),info=make("span");
  const state=make("small","assistant-state",status(s.id));state.dataset.assistant=s.id;
  info.append(make("b","",enabled(s.id)?"Assistant on":"Assistant off"),state);
  toggle.append(info,switchFor(s));panel.append(toggle);
  if(p?.error)panel.append(make("p","statusbad",p.error));
  overlayHelp(panel,s);
  page.append(panel);
  if(enabled(s.id)){
   const guide=make("details","assistant-guide");guide.open=Boolean(helpOpen);
   guide.append(make("summary","","How to use"),make("p","",guidance[s.tab]));page.append(guide);
  }
  if(loaded&&!p){const missing=make("div","panel missing-panel"),retry=make("button","","Refresh assistant status");missing.append(make("h2","","Assistant could not load"),make("p","","This built-in assistant is missing from the registered runtime. Check for an application update or reinstall the complete installer. Your saved preferences are not deleted."));retry.addEventListener("click",()=>{lastList=0;refresh()});missing.append(retry);page.append(missing)}else if(p&&!p.error&&!enabled(s.id)){page.append(make("p","disabled-message","Turn on this assistant to configure and test it."))}
  const row=make("tr"),th=make("th","",s.name);row.dataset.assistant=s.id;th.scope="row";row.append(th);
  for(const [when,label,key,invert] of [["closed","Game closed","hideClosed",false],["unfocused","Game unfocused","hideUnfocused",false],["menus","Menus open","showInMenus",true]]){
   const td=make("td");td.dataset.label=label;
   if(s.id==="black-cloud-cards"&&when==="menus"){const own=make("span","managed-note","Automatic");own.title="Shop badges manage their own visibility";td.append(own)}
   else{const cb=make("input","switch");cb.type="checkbox";cb.setAttribute("role","switch");cb.setAttribute("aria-label","Hide "+s.name+" when "+label.toLowerCase());const included=view?.[key]?.includes(s.id)??false;cb.checked=invert?!included:included;cb.disabled=!p||!!p.error||busy;cb.addEventListener("change",()=>{const hide=cb.checked;action(async()=>{view=await invoke("plugin_set_hide",{id:s.id,when,hide})})});td.append(cb)}
   row.append(td);
  }
  if(previousRow)previousRow.replaceWith(row);else body.append(row);
 }
 syncFrames();updateConnectionGuide();renderOverlayCheck();
 if(focused&&focusScope===activeTab){const scope=$(focusScope);const next=Array.from(scope.querySelectorAll("[aria-label]")).find(e=>e.getAttribute("aria-label")===focused);if(next&&!next.disabled)next.focus({preventScroll:true})}
}
const nativeReads=new Map();
async function readNative(command,timeout=2000){
 const pending=nativeReads.get(command)||0;
 // An IPC read cannot be cancelled. Allow one retry past a stalled request
 // without accumulating unresolved requests every time the dashboard polls.
 if(pending>=2)throw Error("Companion engine is taking too long to respond.");
 nativeReads.set(command,pending+1);
 let deadline;
 const clearRead=()=>{
  const remaining=nativeReads.get(command)-1;
  if(remaining)nativeReads.set(command,remaining);
  else nativeReads.delete(command);
 };
 try {
  return await Promise.race([
   Promise.resolve().then(()=>invoke(command)).finally(clearRead),
   new Promise((_,reject)=>{deadline=setTimeout(()=>reject(Error("Companion engine is taking too long to respond.")),timeout);})
  ]);
 }finally{clearTimeout(deadline);}
}
async function refresh(){
 if(refreshing||closed||!bootReady||!invoke||document.hidden||workspaceHidden)return;
 refreshing=true;const stamp=epoch;
 try{
  // Registry and game detection are independent. A failed capture check must
  // not stop users from configuring or testing their installed assistants.
  if(!busy&&stamp===epoch&&(!loaded||Date.now()-lastList>15000)){
   try{
    const next=await readNative("plugin_list");
    if(!closed&&!busy&&stamp===epoch){lastList=Date.now();if(!loaded||JSON.stringify(view)!==JSON.stringify(next)){view=next;loaded=true;render()}}
   }catch(e){say("Assistant list unavailable: "+String(e?.message||e),true)}
  }
  try{
   const [capture,debug]=await Promise.all([readNative("get_capture_status"),readNative("debug_status")]);
   if(closed||workspaceHidden||document.hidden)return;
   const conn=$("connection"),locked=!!capture.locked&&!!debug.aion2Window;
   const connectionText=locked?"Connected":debug.aion2Window?"Waiting for game data":"Game not detected";if(conn.querySelector("span").textContent!==connectionText)conn.querySelector("span").textContent=connectionText;
   setText("character",locked?(capture.characterName||"Identifying…"):"—");
   if(gameState==="error"&&lastNotice==="trueConnection unavailable. Open Troubleshooting to reconnect.")dismissNotice();
   gameState=locked?"connected":debug.aion2Window?"waiting":"offline";
   const m=locked&&capture.companionMap>0?capture.companionMap:null;currentMap=m;setText("map",m==null?"—":"Map "+m);
   setText("zone",[20,21,22,23].includes(m)?"Abyss":m==null?"Unknown":[600081,600082,600083].includes(m)?"Ludra":[620021,620022].includes(m)?"Sanctuary":m>=600000?"Instance":"Field / town");
   setText("ping",locked&&Number.isFinite(debug.ping)&&debug.ping>=0?debug.ping+" ms":"—");
   setText("diag-game",debug.aion2Window?"Detected":"Not detected");setText("diag-capture",locked?"Connected":debug.aion2Window?"Waiting for traffic":"Game closed");setText("diag-location",(m??"—")+" / "+(locked&&capture.serverId>0?capture.serverId:"—"));setText("diag-admin",debug.isAdmin?"Yes":"No");setText("diag-device",debug.device??"Unavailable");
   setText("details",JSON.stringify({captureLocked:locked,gameDetected:!!debug.aion2Window,map:m,server:locked&&capture.serverId>0?capture.serverId:null,administrator:!!debug.isAdmin,device:debug.device??null},null,2));
  }catch(e){
   if(closed||workspaceHidden||document.hidden)return;
   const enteringError=gameState!=="error";gameState="error";currentMap=null;const conn=$("connection");if(conn.querySelector("span").textContent!=="Connection unavailable")conn.querySelector("span").textContent="Connection unavailable";
   for(const [id,value] of [["character","—"],["zone","Unknown"],["map","—"],["ping","—"],["diag-game","Unavailable"],["diag-capture","Unavailable"],["diag-location","— / —"],["diag-admin","Unknown"],["diag-device","Unavailable"]])setText(id,value);
   setText("details",JSON.stringify({error:String(e?.message||e)},null,2));if(enteringError)say("Connection unavailable. Open Troubleshooting to reconnect.",true);
  }
  updateConnectionGuide();renderOverlayCheck();
  if(activeTab==="diagnostics")await readProbe();
  if(activeTab==="preferences")await readUpdate();
 }finally{refreshing=false}
}
for(const b of document.querySelectorAll(".rail nav button"))b.addEventListener("click",()=>nav(b.dataset.tab));

$("tray").addEventListener("click",minimize);
function minimize(){invoke?.("close_settings_window")?.catch(e=>say(String(e),true))}
$("guide-action").addEventListener("click",()=>nav("diagnostics"));
const quickDialog=$("quick-dialog"),setupDialog=$("setup-dialog"),query=$("quick-query");
const quickPages=[{tab:"overview",name:"Home",desc:"Overview, session and assistant status"},...specs,{tab:"overlay-visibility",name:"Overlay Visibility",desc:"Hide overlay Alt+Tab menus unfocused game closed"},{tab:"preferences",name:"Settings",desc:"Preferences, updates and background operation"},{tab:"diagnostics",name:"Troubleshooting",desc:"Diagnostics, connection and support"},{tab:"experimental",name:"Experimental",desc:"Skill buff cooldown charge keyboard mouse input rules delay"},
 {tab:"meter",name:"DPS tracking and training dummy",desc:"party self nearby target boss all pve practice",task:"meter-tracking"},
 {tab:"meter",name:"Hide DPS overlay or keep results",desc:"visibility lock click through after combat",task:"meter-general"},
 {tab:"meter",name:"Quick text size",desc:"DPS Meter font all sizes",task:"control-id:quick-text-size"},
 {tab:"meter",name:"Change DPS font color bar opacity",desc:"visual appearance brightness text size theme",task:"meter-appearance"},
 {tab:"raid",name:"Change raid voice and warnings",desc:"sound audio bingo mechanics callout",task:"focus:raid-voice"},
 {tab:"combat",name:"Add skill or buff",desc:"select skill cooldown timer popup voice alert early",task:"focus:cooldown"},
 {tab:"utility",name:"Black Cloud badge setup",desc:"calibrate shop purchase panel align",task:"focus:shop-align"},
 {tab:"meter",name:"DPS history, compare and export",desc:"saved encounters clears wipes dummy reports",task:"meter-history"},
 {tab:"meter",name:"Player damage and skills",desc:"crit accuracy damage combat timeline",task:"meter-live"},
 {tab:"raid",name:"Test raid warning",desc:"preview callout voice text",task:"preview"},
 {tab:"objective",name:"Test boss HP overlay",desc:"preview objective boss health",task:"preview"},
 {tab:"cube",name:"Test cube radar",desc:"preview cube keys chime",task:"preview"},
 {tab:"timers",name:"Test event reminder",desc:"preview timer sound",task:"preview"},
 {"tab":"meter","name":"DPS display columns and averaging","desc":"CP party damage current DPS percent ping FPS","task":"meter-combat"},
 {"tab":"meter","name":"DPS saved appearance presets","desc":"custom profiles import export JSON themes","task":"saved-looks"},
 {"tab":"raid","name":"Raid voice, volume and speed","desc":"audio offline yandere tsundere demon butler","task":"focus:raid-voice"},
 {"tab":"raid","name":"Raid overlay appearance","desc":"callout size color text lock contrast","task":"focus:raid-look"},
 {"tab":"combat","name":"Cooldown alert configuration","desc":"skill cooldown timer list tiles popup sound","task":"focus:cooldown"},
 {"tab":"combat","name":"Buff alert configuration","desc":"buff expiry selection tracked effect voice early","task":"focus:buffs"},
 {"tab":"objective","name":"Automatic boss tracking","desc":"objective types scope auto nearby HP","task":"focus:boss-auto"},
 {"tab":"objective","name":"Boss HP overlay layout","desc":"opacity size compact detailed lock","task":"focus:boss-layout"},
 {"tab":"utility","name":"Align shop badges","desc":"card layout calibration purchase","task":"focus:shop-align"},
 {"tab":"utility","name":"Shop visibility and filter","desc":"owned skin dim recommendations automatic badges","task":"focus:shop-filter"},
 {"tab":"cube","name":"Radar detection and keys","desc":"cube keys inventory sound volume","task":"focus:cube-detect"},
 {"tab":"cube","name":"Radar appearance","desc":"compact radar size lock opacity","task":"focus:cube-look"},
 {"tab":"timers","name":"Event reminders and server settings","desc":"pin sound chime lead minutes community manual server","task":"focus:timer-options"},
 {"tab":"performance","name":"Performance recording and overlay","desc":"FPS sample daily stats ping lock administrator","task":"focus:perf-record"},
 {tab:"meter",name:"Crop standby photo",desc:"image background card",task:"meter-standby"},
 {tab:"meter",name:"Boss enrage timers",desc:"DPS pace",task:"meter-history-config"},
 {tab:"meter",name:"Appearance presets",desc:"meter bars",task:"meter-appearance"},
 {tab:"performance",name:"Export daily CSV",desc:"ping FPS history",task:"csv"},
 {tab:"preferences",name:"Layout profiles",desc:"save overlay positions",task:"profiles"},
 {tab:"preferences",name:"Overlay recovery",desc:"missing off-screen windows",task:"recovery"},
 {tab:"preferences",name:"Backup and restore",desc:"configuration JSON import",task:"backup"}
];
function openResult(s){
 nav(s.tab);
 if(!s.task)return;
 if(s.task==="backup"||s.tab==="preferences"){
  const panel=$(s.task==="backup"?"workspace-backup":"layout-profiles");
  panel.open=true;
  (s.task==="recovery"?$("profile-recover"):panel.querySelector("summary")).focus({preventScroll:true});
  panel.scrollIntoView({block:"start"});
  return;
 }
 const entry=frames.get(specs.find(x=>x.tab===s.tab)?.id);
 if(!entry||entry.failed){
  const toggle=$(s.tab).querySelector(".modulehead input");
  if(toggle&&!toggle.disabled)toggle.focus();
  say("Enable or retry this assistant to use "+s.name+".",true);return;
 }
 // Hand focus to the sandbox while the user's search action is still active.
 const panel=entry.container.querySelector("iframe");
 panel?.scrollIntoView({block:"start",behavior:"instant"});
 panel?.focus({preventScroll:true});
 entry.frame.deliver("companionTask",s.task);
}
const staticSettingsIndex=[];
let quickIndex=0;
function drawQuick(){
 const q=query.value.trim().toLowerCase(),matches=s=>q.split(/\s+/).every(word=>(s.name+" "+s.desc).toLowerCase().includes(word)),groups=quickPages.filter(matches),individual=q.length>=2?staticSettingsIndex.filter(matches):[],exact=s=>s.name.toLowerCase().endsWith(" · "+q),items=[...individual.filter(exact),...groups,...individual.filter(s=>!exact(s))].slice(0,60);
 const results=$("quick-results");results.replaceChildren();results.scrollTop=0;quickIndex=Math.max(0,Math.min(quickIndex,items.length-1));
 for(const [i,s] of items.entries()){const b=make("button","quick-result");b.type="button";b.id="quick-option-"+i;b.tabIndex=-1;b.setAttribute("role","option");b.setAttribute("aria-selected",String(i===quickIndex));b.classList.toggle("selected",i===quickIndex);b.append(iconFor(s.tab),make("span","",s.name));if(s.desc)b.title=s.desc;b.onclick=()=>{quickDialog.close();openResult(s)};results.append(b);}
 setText("quick-count",items.length+" results"+(groups.length+individual.length>items.length?" · refine your search for more":""));
 if(items.length)query.setAttribute("aria-activedescendant","quick-option-"+quickIndex);
 else query.removeAttribute("aria-activedescendant");
 if(!items.length)results.append(make("p","muted","No matching setting or page. Try a shorter keyword."));
}
function openQuick(){if(quickDialog.open||setupDialog.open||$("exit-dialog").open)return;quickIndex=0;query.value="";drawQuick();quickDialog.showModal();query.focus();}
window.addEventListener("message",event=>{
 if(event.data!=="companion:quick-navigation")return;
 const current=document.querySelector(".embedded-panel:not([hidden]) iframe");
 if(current&&document.activeElement===current&&event.source===current.contentWindow)openQuick();
});
$("quick-open").onclick=openQuick;$("quick-close").onclick=()=>quickDialog.close();
query.addEventListener("input",()=>{quickIndex=0;drawQuick()});
query.addEventListener("keydown",e=>{if(e.key==="Escape"){e.preventDefault();quickDialog.close();return;}const buttons=[...$("quick-results").querySelectorAll("button")];if(!buttons.length)return;if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();quickIndex=(quickIndex+(e.key==="ArrowDown"?1:-1)+buttons.length)%buttons.length;drawQuick();$("quick-results").querySelector(".selected")?.scrollIntoView({block:"nearest"});}else if(e.key==="Enter"){e.preventDefault();buttons[quickIndex]?.click();}});
document.addEventListener("keydown",e=>{
 const items=[...document.querySelectorAll(".rail [data-tab]")].filter(node=>!node.disabled&&!node.hidden);
 const i=items.indexOf(e.target);
 if(i<0||!["ArrowDown","ArrowUp","Home","End"].includes(e.key))return;
 e.preventDefault();items[e.key==="Home"?0:e.key==="End"?items.length-1:(i+(e.key==="ArrowDown"?1:-1)+items.length)%items.length].focus();
});
document.addEventListener("keydown",e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"){e.preventDefault();openQuick();}});
$("setup-open").onclick=()=>{
 setupProfileReview=null;setText("setup-profile-note","Only assistant on/off choices change. Your history and settings stay saved.");
 $("setup-confirm").hidden=true;
 setText("setup-result","Preview an enabled assistant. You can skip this check.");
 setupDialog.showModal();
};
$("setup-test").onclick=()=>{
 const entry=frames.get("objective-tracker");
 $("setup-confirm").hidden=true;
 if(!entry||entry.failed){
  const ready=specs.find(s=>enabled(s.id)&&frames.has(s.id)&&!frames.get(s.id).failed);
  if(!ready){setText("setup-result","Choose an assistant under Manage assistants, then try again.");return;}
  setupDialog.close();openResult({...ready,task:"preview"});return;
 }
 entry.frame.deliver("companionPreview",true);
 setText("setup-result","Look for the Objective preview or your existing live objectives. If missing, check visibility.");
 $("setup-confirm").hidden=false;
};
$("setup-confirm").onclick=()=>{setText("setup-result","Display confirmed. Minimize to tray to keep tracking.");$("setup-confirm").hidden=true;};
$("setup-help").onclick=()=>{setupDialog.close();$("visibility-shortcut").click();say("Check the game connection and visibility rules. Recover off-screen overlays in Layout profiles.");};
for(const id of ["setup-close","setup-done"])$(id).onclick=()=>setupDialog.close();
$("setup-diagnostics").onclick=()=>{setupDialog.close();nav("diagnostics")};$("setup-assistants").onclick=()=>{setupDialog.close();nav("overview");$("cards").scrollIntoView({block:"start"})};
$("visibility-shortcut").onclick=$("visibility-preferences-shortcut").onclick=()=>nav("overlay-visibility");
const visibilityDefaults={"hideClosed":["dps-meter","boss-telegraph","heal-alert","objective-tracker","black-cloud-cards","event-timers","performance-monitor"],"hideUnfocused":["dps-meter","boss-telegraph","heal-alert","objective-tracker","black-cloud-cards","performance-monitor"],"showInMenus":["objective-tracker","hidden-cube-radar","event-timers","black-cloud-cards"]};
let visibilityUndo=null;
let setupProfileReview=null;
$("setup-profile").onchange=()=>{setupProfileReview=null;setText("setup-profile-note","Only assistant on/off choices change. Your history and settings stay saved.");};
const uxProfiles={recommended:["dps-meter","boss-telegraph","objective-tracker","event-timers","performance-monitor"],meter:["dps-meter"],raid:["dps-meter","boss-telegraph","heal-alert","objective-tracker","performance-monitor"],world:["black-cloud-cards","hidden-cube-radar","event-timers","performance-monitor"]};
$("setup-apply").onclick=()=>{if(!loaded||busy)return say("Wait for assistants to finish loading.");const ids=uxProfiles[$("setup-profile").value];if(!ids)return setText("setup-profile-note","Current choices kept.");const plan=workspaceBackup(view,specs.map(s=>s.id)).assistants.flatMap(s=>s.enabled===ids.includes(s.id)?[]:[{id:s.id,key:"enabled",previous:s.enabled,value:ids.includes(s.id)}]);if(!plan.length)return setText("setup-profile-note","Your assistants already match this setup.");const signature=JSON.stringify(plan);if(setupProfileReview!==signature){setupProfileReview=signature;setText("setup-profile-note","Review: "+plan.map(c=>specs.find(x=>x.id===c.id).name+" → "+(c.value?"On":"Off")).join(" · ")+". Click Apply setup again to confirm. Turning off stops live tracking; history and preferences are kept.");return;}setupProfileReview=null;void action(async()=>{try{view=await invoke("companion_workspace_restore",{changes:plan});}
 catch(e){setText("setup-profile-note","Setup failed. "+String(e?.message||e));throw e;}
 setText("setup-profile-note","Setup applied. "+(ids.includes("heal-alert")?"Choose tracked skills under Cooldowns & Buffs. ":ids.includes("black-cloud-cards")?"Align your cards in Black Cloud Shop. ":"Go to DPS Meter to choose combat tracking. "));},"Assistant setup applied.");};
$("visibility-apply").onclick=()=>{if(!loaded||busy)return say("Wait for assistants to finish loading.");const key=$("visibility-profile").value,ids=specs.map(s=>s.id);if(key==="custom"){$("visibility-custom").open=true;return;}const target=key==="smart"?visibilityDefaults:key==="game"?{hideClosed:ids,hideUnfocused:ids,showInMenus:["black-cloud-cards"]}:{hideClosed:ids,hideUnfocused:[],showInMenus:ids};const plan=visibilityPlan(target);if(!plan.length)return say("Visibility already matches.");void action(async()=>{view=await invoke("companion_workspace_restore",{changes:plan});visibilityUndo=plan.map(c=>({...c,previous:c.value,value:c.previous}));$("visibility-undo").hidden=false;},"Visibility preset applied.");};
for(const id of ["home-recover","diag-recover"])$(id).onclick=()=>{nav("preferences");$("layout-profiles").open=true;$("profile-recover").focus();$("profile-recover").click();};
$("diag-technical").onclick=()=>{const on=$("diag-technical").getAttribute("aria-expanded")!=="true";$("diag-technical").setAttribute("aria-expanded",String(on));$("diag-technical").textContent=on?"Hide technical readings":"Show technical readings";$("diagnostics").classList.toggle("ux-show-technical",on);};
function visibilityPlan(target){
 const current=workspaceBackup(view,specs.map(s=>s.id)).assistants;
 return current.flatMap(s=>["hideClosed","hideUnfocused",...(s.id==="black-cloud-cards"?[]:["hideMenus"])].flatMap(key=>{
 const value=key==="hideMenus"?!target.showInMenus.includes(s.id):target[key].includes(s.id);
 return value===s[key]?[]:[{id:s.id,key,previous:s[key],value}];
 }));
}
function resetVisibility(){
 if(!loaded||busy)return;
 const plan=visibilityPlan(visibilityDefaults);
 if(!plan.length){say("Visibility already matches defaults.");return;}
 $("visibility-reset-dialog").showModal();
}
$("visibility-reset-cancel").onclick=()=>$("visibility-reset-dialog").close();
$("visibility-reset-confirm").onclick=()=>{
 $("visibility-reset-dialog").close();
 if(!loaded||busy)return;
 const plan=visibilityPlan(visibilityDefaults);
 if(!plan.length){say("Visibility already matches defaults.");return;}
 void action(async()=>{
 view=await invoke("companion_workspace_restore",{changes:plan});
 visibilityUndo=plan.map(c=>({...c,previous:c.value,value:c.previous}));
 $("visibility-undo").hidden=false;
 },"Overlay visibility restored to defaults.");
};
$("visibility-reset").onclick=resetVisibility;
$("visibility-undo").onclick=()=>{
 if(!visibilityUndo||busy||!loaded)return;
 void action(async()=>{view=await invoke("companion_workspace_restore",{changes:visibilityUndo});visibilityUndo=null;$("visibility-undo").hidden=true;},"Overlay visibility reset undone.");
};
const layoutProfileKey="mrez.workspace.layouts.v1";
const layoutLabels=new Set(["pw_dps-meter_meter","pw_boss-telegraph_callout","pw_boss-telegraph_bingo","pw_heal-alert_cooldowns","pw_heal-alert_buffs","pw_objective-tracker_tracked-objectives","pw_hidden-cube-radar_radar","pw_event-timers_event-timers","pw_performance-monitor_performance"]);
function validPositions(rows){
 return Array.isArray(rows)&&rows.length>=1&&rows.length<=9&&new Set(rows.map(r=>r?.label)).size===rows.length&&rows.every(r=>layoutLabels.has(r?.label)&&Number.isInteger(r.x)&&Number.isInteger(r.y)&&Math.abs(r.x)<1000000&&Math.abs(r.y)<1000000&&(
  r.anchor===undefined||r.anchor!==null&&typeof r.anchor.monitor==="string"&&new TextEncoder().encode(r.anchor.monitor).length<=256&&
  [r.anchor.x,r.anchor.y].every(value=>Number.isInteger(value)&&value>=0&&value<=10000)
 ));
}
function safeProfiles(raw){
 try{const data=JSON.parse(raw||"[]");if(!Array.isArray(data))return [];const names=new Set();return data.filter(p=>{if(typeof p?.name!=="string"||!p.name.trim()||p.name.length>32||names.has(p.name)||!validPositions(p.positions))return false;names.add(p.name);return true;}).slice(0,8);}catch{return [];}
}
let profiles=[];try{profiles=safeProfiles(localStorage.getItem(layoutProfileKey))}catch{}
let profileBusy=false;
function selectedLayout(){const index=$("profile-select").value;return index===""?null:profiles[Number(index)]||null;}
const overlayNames=["DPS Meter","Raid callout","Ludra Bingo","Cooldowns","Buffs","Objectives","Cube radar","Event timers","Performance"];
const labelNames=new Map([...layoutLabels].map((key,i)=>[key,overlayNames[i]]));
let pendingLayoutDelete=null;
function cancelLayoutDelete(){pendingLayoutDelete=null;$("profile-review").hidden=true;}
function profileControls(selected=""){
 cancelLayoutDelete();
 const select=$("profile-select");select.replaceChildren(new Option("Choose saved layout",""),...profiles.map((p,i)=>new Option(p.name+" · "+p.positions.length+" overlays",String(i))));select.value=selected;
 const saved=selectedLayout()?.positions.map(p=>labelNames.get(p.label))||[];
 const hidden=overlayNames.filter(name=>!saved.includes(name));
 setText("profile-items",saved.length?"Saved · "+saved.join(", ")+(hidden.length?". Outside profile · "+hidden.join(", "):"")+". Only visible windows move.":"Shop badges follow shop calibration. Hidden windows are skipped when saving.");
 for(const id of ["profile-save","profile-recover","profile-select"])$(id).disabled=profileBusy;
 for(const id of ["profile-apply","profile-update","profile-delete"])$(id).disabled=profileBusy||!selectedLayout();
}
function persistProfiles(next){localStorage.setItem(layoutProfileKey,JSON.stringify(next));profiles=next;}
function profileMessage(s){setText("profile-status",s);}
async function layoutAction(fn){
 if(profileBusy)return;profileBusy=true;const old=$("profile-select").value;profileControls(old);
 try{await fn();}catch(e){profileMessage(String(e?.message||e));}
 finally{profileBusy=false;profileControls($("profile-select").value);}
}
$("profile-select").onchange=()=>{const p=selectedLayout();if(p)$("profile-name").value=p.name;profileControls($("profile-select").value);};
async function visiblePositions(){
 const rows=await invoke("companion_layout_snapshot");
 if(!validPositions(rows))throw Error("No eligible overlays are visible. Show the overlays you want and try again.");
 return rows;
}
$("profile-save").onclick=()=>void layoutAction(async()=>{
 const name=$("profile-name").value.trim();if(!name)throw Error("Enter a profile name.");
 const i=profiles.findIndex(p=>p.name===name);if(i<0&&profiles.length>=8)throw Error("Maximum eight profiles. Delete one first.");
 if(i>=0)throw Error("This name is already saved. Choose a new name or delete the old profile first.");
 const positions=await visiblePositions();
 persistProfiles([...profiles,{name,positions}]);profileControls(String(profiles.length-1));profileMessage(name+" saved · "+positions.length+" overlay positions.");
});
$("profile-update").onclick=()=>void layoutAction(async()=>{
 const selected=selectedLayout();
 if(!selected)return;
 const current=await visiblePositions();
 const positions=new Map(selected.positions.map(pos=>[pos.label,pos]));
 for(const pos of current)positions.set(pos.label,pos);
 persistProfiles(profiles.map(profile=>profile===selected?{...profile,positions:[...positions.values()]}:profile));
 profileMessage(selected.name+" updated · "+current.length+" visible overlay positions.");
});
$("profile-delete").onclick=()=>{
 const p=selectedLayout();if(!p||profileBusy)return;
 pendingLayoutDelete=p;setText("profile-warning","Delete the saved layout “"+p.name+"”? Current overlay positions will stay in place.");
 $("profile-review").hidden=false;$("profile-keep").focus();
};
$("profile-keep").onclick=()=>{cancelLayoutDelete();$("profile-delete").focus();};
$("profile-confirm").onclick=()=>{
 const p=pendingLayoutDelete;if(!p||p!==selectedLayout()||profileBusy)return;
 void layoutAction(async()=>{persistProfiles(profiles.filter(x=>x!==p));profileControls();profileMessage(p.name+" deleted. Current layout unchanged.");}).then(()=>$("profile-select").focus());
};
$("layout-profiles").addEventListener("toggle",()=>{if(!$("layout-profiles").open)cancelLayoutDelete();});
$("profile-apply").onclick=()=>void layoutAction(async()=>{const p=selectedLayout();if(!p)return;const r=await invoke("companion_layout_apply",{positions:p.positions});const names=labels=>labels?.length?" ("+labels.map(id=>labelNames.get(id)||id).join(", ")+")":"";
 profileMessage("Applied "+r.moved+" · not visible "+r.skipped+names(r.skippedLabels)+" · failed "+r.failed+names(r.failedLabels)+"."+(r.skipped?" Show those overlays and apply again.":""));});
$("profile-recover").onclick=()=>void layoutAction(async()=>{const r=await invoke("companion_layout_recover");profileMessage("Checked "+r.moved+" visible overlays · failed "+r.failed+". Hidden overlays recover when reopened.");});
for(const b of document.querySelectorAll("[data-settings-jump]"))b.onclick=()=>{const panel=$(b.dataset.settingsJump);if(panel.tagName==="DETAILS")panel.open=true;const heading=panel.querySelector("h2,summary");heading.tabIndex=-1;heading.focus({preventScroll:true});panel.scrollIntoView({block:"start"});};
$("profiles-shortcut").onclick=()=>{nav("preferences");$("layout-profiles").open=true;$("layout-profiles").scrollIntoView({block:"start"});};
profileControls();
let arranging=false,layoutEpoch=0;
async function arrange(){if(arranging)return;arranging=true;$("arrange").disabled=true;$("setup-arrange").disabled=true;const stamp=++layoutEpoch;
 try{if(!invoke)throw Error("Companion engine is unavailable.");await invoke("layout_edit_start");if(stamp===layoutEpoch){setText("layout-state","Move your recently used overlays, then choose Done or Cancel on the floating toolbar.");$("layout-state").hidden=false;}}
 catch(e){say("Unable to arrange overlays: "+String(e?.message||e),true)}
 finally{arranging=false;$("arrange").disabled=false;$("setup-arrange").disabled=false}}
$("arrange").onclick=()=>void arrange();$("setup-arrange").onclick=()=>{setupDialog.close();void arrange()};
const exitDialog=$("exit-dialog");
let exitBusy=false;
function setExitBusy(value){exitBusy=value;for(const id of ["exit-cancel","exit-tray","exit-confirm"])$(id).disabled=value;}
function openExit(){if(exitBusy||exitDialog.open)return;$("exit-error").hidden=true;$("exit-error").textContent="";exitDialog.showModal();$("exit-cancel").focus();}
function closeExit(){if(!exitBusy&&exitDialog.open)exitDialog.close();}
async function exitAction(command){
 if(exitBusy||!exitDialog.open)return;
 setExitBusy(true);$("exit-error").hidden=true;
 try{
  if(!invoke)throw Error("Companion engine is unavailable.");
  await invoke(command);
  exitDialog.close();
 }catch(error){$("exit-error").textContent="Unable to complete the request. "+String(error?.message||error);$("exit-error").hidden=false;}
 finally{setExitBusy(false);if(exitDialog.open)$("exit-cancel").focus();}
}
$("quit").addEventListener("click",openExit);
$("exit-cancel").addEventListener("click",closeExit);
$("exit-tray").addEventListener("click",()=>void exitAction("close_settings_window"));
$("exit-confirm").addEventListener("click",()=>void exitAction("quit_app"));
exitDialog.addEventListener("cancel",e=>{e.preventDefault();closeExit();});
exitDialog.addEventListener("close",()=>{if(!workspaceHidden)$("quit").focus({preventScroll:true});});
$("probe-start").addEventListener("click",async()=>{if(probeBusy||gameState!=="connected")return;probeBusy=true;probeEpoch++;updateConnectionGuide();try{await invoke("companion_probe_start");probeState="recording";$("probe-result").value="";$("probe-output").hidden=true;$("probe-state").textContent="Recording…";await readProbe()}catch(e){say(String(e),true)}finally{probeBusy=false;updateConnectionGuide()}});
let lastDiagnosticCounts=null;
const resourceHistory=[];
function observeResources(p){
 if(!p?.cacheCounts)return;
 const now=Date.now();
 if(resourceHistory.length&&now-resourceHistory.at(-1).at<10000)return;
 const entry={at:now,bytes:p.queueBytes||0,...p.cacheCounts};
 resourceHistory.push(entry);if(resourceHistory.length>180)resourceHistory.shift();
 const first=resourceHistory[0],minutes=Math.floor((now-first.at)/60000);
 const summary=document.getElementById("resource-trend")||document.createElement("p");
 if(!summary.id){summary.id="resource-trend";$("details").before(summary);}
 const growth=["names","mobs","meterActors","meterSkills","pendingDamage","objectives","cooldowns","buffs","abyssEvictions"].filter(k=>Number.isFinite(entry[k])).map(k=>k+" "+entry[k]+(minutes?" ("+(entry[k]-first[k]>=0?"+":"")+(entry[k]-first[k])+")":""));
 summary.textContent="Local cache counts · "+minutes+" min sampled · "+growth.join(" · ");
}
async function readProbe(){if(!invoke||probeReading)return;probeReading=true;const revision=probeEpoch;try{const p=await readNative("companion_probe_result");if(revision!==probeEpoch)return;observeResources(p);probeState=p.state;setText("diag-queue",Number.isFinite(p.queueEvents)?`${p.queueEvents} events · ${Math.round((p.queueBytes||0)/1024)} KiB · ${p.queueDrops||0} dropped this session`:"Unavailable");lastDiagnosticCounts={queueEvents:p.queueEvents??null,queueBytes:p.queueBytes??null,queueDrops:p.queueDrops??null,cacheCounts:p.cacheCounts??null};const counts=p.cacheCounts;setText("diag-caches",counts?Object.entries(counts).filter(([,v])=>Number.isSafeInteger(v)&&v>=0).map(([k,v])=>({names:"Names",pendingNames:"Pending",authoritativeNames:"Verified names",jobs:"Jobs",summons:"Summons",mobs:"Mobs",maxHp:"Max HP",currentHp:"Current HP",powerActors:"Legacy power",combatTargets:"Targets",healActors:"Heal actors"}[k]||k)+": "+v).join(" · "):"Unavailable");setText("probe-state",p.state==="recording"?"Recording · "+Math.ceil(p.remainingMs/1000)+"s remaining":p.state==="finished"?"Sample complete · "+p.rows.length+" event groups":gameState==="connected"?"Ready to record":"Start the game and connect before recording");$("probe-output").hidden=p.state!=="finished";if(p.state==="finished"){const sample=JSON.stringify(p,null,2);if($("probe-result").value!==sample)$("probe-result").value=sample}}catch(e){if(revision===probeEpoch){setText("probe-state","Diagnostic unavailable");probeState="unknown";$("probe-output").hidden=true}}finally{probeReading=false;updateConnectionGuide()}}
async function copyDiagnostic(text){try{await navigator.clipboard.writeText(text);say("Copied to clipboard.")}catch{say("Clipboard unavailable. Select and copy the text manually.",true)}}
$("copy-details").addEventListener("click",()=>{let summary;try{summary=JSON.parse($("details").textContent)}catch{summary={status:$("details").textContent}}if(lastDiagnosticCounts)summary.captureDiagnostics=lastDiagnosticCounts;copyDiagnostic(JSON.stringify({captureLocked:!!summary.captureLocked,gameDetected:!!summary.gameDetected,administrator:!!summary.administrator,error:summary.error?"Connection error":undefined,captureDiagnostics:lastDiagnosticCounts},null,2))});$("copy-probe").addEventListener("click",()=>copyDiagnostic($("probe-result").value));
setText("installed-version",document.querySelector(".version").textContent.trim());
let updateBusy=false,updateReading=false,updateEpoch=0;
async function readUpdate(){
 if(!invoke||updateBusy||updateReading)return;
 updateReading=true;const revision=updateEpoch;
 try{
  const u=await readNative("companion_update_status");
  if(updateBusy||revision!==updateEpoch)return;
  setText("update-status",u.message);
  $("update-status").dataset.phase=u.phase;
  $("update-check").textContent=u.phase==="checking"?"Checking…":"Check for updates";
  $("update-install").textContent=u.phase==="retry"||u.phase==="error"?"Retry installation":"Install update";
  $("update-install").title=u.unsignedUpdate&&!u.unsignedOptIn?"Requires explicit unsigned update permission.":u.gameOpen?"Only Companion restarts; AION 2 can stay open.":"";
  setText("update-version",u.available?"v"+u.available:"");
  $("update-auto").checked=!!u.auto;
  $("update-unsigned-row").hidden=u.unsignedInstallation!==true;
  $("update-unsigned").checked=u.unsignedOptIn===true;
  $("update-unsigned").disabled=u.phase==="installing"||u.unsignedInstallation!==true;
  const running=["checking","downloading","installing"].includes(u.phase);
  $("update-check").disabled=running;$("update-auto").disabled=u.phase==="installing";$("update-install").disabled=running||(u.unsignedUpdate===true&&u.unsignedOptIn!==true);
  $("update-install").hidden=!["available","retry","error"].includes(u.phase)||!u.available;
 }catch(e){if(revision===updateEpoch&&!updateBusy){setText("update-status","Update status unavailable: "+String(e));$("update-install").hidden=true;$("update-auto").disabled=true;$("update-unsigned").disabled=true;$("update-check").disabled=false}}
 finally{updateReading=false;if(revision!==updateEpoch&&!updateBusy&&activeTab==="preferences")readUpdate()}
}
async function updateAction(command,args={}){
 if(!invoke||updateBusy)return;
 updateBusy=true;updateEpoch++;$("update-check").disabled=true;$("update-install").disabled=true;$("update-auto").disabled=true;$("update-unsigned").disabled=true;
 if(command==="companion_update_check")setText("update-status","Checking GitHub releases…");
 if(command==="companion_update_install")setText("update-status","Preparing verified installer…");
 try{await invoke(command,args)}
 catch(e){say(String(e),true)}
 finally{updateBusy=false;updateEpoch++;await readUpdate()}
}
$("update-check").addEventListener("click",()=>updateAction("companion_update_check"));
$("update-install").addEventListener("click",()=>updateAction("companion_update_install"));
$("update-auto").addEventListener("change",()=>updateAction("companion_update_auto",{enabled:$("update-auto").checked}));
$("update-unsigned").addEventListener("change",()=>updateAction("companion_update_unsigned",{enabled:$("update-unsigned").checked}));
$("reconnect").addEventListener("click",()=>action(()=>invoke("reset_auto_detection"),"Connection detection reset."));
async function saveLogging(control,command,args){
 const selected=control.checked;control.disabled=true;
 try{await invoke(command,args);say("Logging preference saved.")}
 catch(e){control.checked=!selected;say("Could not save logging preference: "+String(e?.message||e),true)}
 finally{control.disabled=false}
}
$("watchdog").addEventListener("change",()=>saveLogging($("watchdog"),"update_settings",{key:"dpsMeter.watchdogEnabled",value:String($("watchdog").checked)}));
$("debug").addEventListener("change",()=>saveLogging($("debug"),"set_debug_logging",{enabled:$("debug").checked}));

// Session-only native input engine; configuration is local, never automatically armed.
const inputStorage="mrez.experimental.profiles.v3";
const inputModes={fast:"10 ms",one_second:"1 second",random:"Random (10 ms - 2 s)"};
const inputKeys=[
 ["Backspace",8],["Tab",9],["Enter",13],["Escape",27],["Space",32],
 ["Page Up",33],["Page Down",34],["End",35],["Home",36],["Left",37],["Up",38],["Right",39],["Down",40],["Insert",45],["Delete",46],
 ...Array.from({length:26},(_,i)=>[String.fromCharCode(65+i),65+i]),
 ...Array.from({length:10},(_,i)=>[String(i),48+i]),
 ...Array.from({length:10},(_,i)=>["Numpad "+i,96+i]),
 ...Array.from({length:24},(_,i)=>["F"+(i+1),112+i])
];
const inputMouse=[["Left click",1],["Right click",2],["Middle click",3],["Mouse X1",4],["Mouse X2",5]];
const inputChoices=device=>device==="mouse"?inputMouse:inputKeys;

const inputCatalog={skill:new Map(),buff:new Map()};
let inputIdentity="",inputDiscoverUntil=0,inputCatalogReading=false,inputEditing=-1,inputLive=[];
function validCondition(kind,c){return c&&((kind==="buff"&&c.type==="ended")||(kind==="skill"&&(["ready","full"].includes(c.type)||c.type==="charge"&&Number.isInteger(c.count)&&Number.isInteger(c.max)&&c.count>0&&c.count<c.max&&c.max<=255)))}
function validInputRule(r){return r&&Number.isSafeInteger(r.id)&&r.id>0&&r.id<=0xffffffff&&["skill","buff"].includes(r.kind)&&typeof r.name==="string"&&typeof r.identity==="string"&&validCondition(r.kind,r.condition)&&["keyboard","mouse"].includes(r.device)&&inputChoices(r.device).some(x=>x[1]===r.code)&&Object.hasOwn(inputModes,r.delay)&&typeof r.enabled==="boolean"}
let inputRules=[],inputArmed=false,inputKnown=false,inputBusy=false,inputReading=false;
const MAX_INPUT_PROFILES=20;
let inputProfiles=[{name:"Default",rules:[]}],inputProfile=0;
function cleanInputProfiles(raw){
 if(!raw||!Array.isArray(raw.profiles))return null;
 const seen=new Set(),profiles=[];
 for(const p of raw.profiles.slice(0,MAX_INPUT_PROFILES)){
  if(!p||typeof p.name!=="string"||!Array.isArray(p.rules))continue;
  const name=p.name.trim().slice(0,40),key=name.toLowerCase();if(!name||seen.has(key))continue;
  seen.add(key);profiles.push({name,rules:p.rules.filter(validInputRule).slice(0,5)});
 }
 if(!profiles.length)return null;
 const selected=typeof raw.selected==="string"?profiles.findIndex(p=>p.name===raw.selected):-1;
 return {profiles,index:Math.max(0,selected)};
}
try{
 const saved=cleanInputProfiles(JSON.parse(localStorage.getItem(inputStorage)||"null"));
 if(saved){inputProfiles=saved.profiles;inputProfile=saved.index}
 else {const previous=JSON.parse(localStorage.getItem("mrez.experimental.input.v2")||"[]");if(Array.isArray(previous))inputProfiles[0].rules=previous.filter(validInputRule).slice(0,5)}
}catch{}
inputRules=inputProfiles[inputProfile].rules;
function inputSave(){try{localStorage.setItem(inputStorage,JSON.stringify({profiles:inputProfiles,selected:inputProfiles[inputProfile].name}));setText("exp-error","")}catch{setText("exp-error","Profiles could not be saved locally. Changes may be lost on restart.")}}
function inputProfileDraw(){
 const select=$("exp-profile");
 select.replaceChildren(...inputProfiles.map((p,i)=>{const o=document.createElement("option");o.value=String(i);o.textContent=p.name+" - "+p.rules.length+"/5";return o}));
 select.value=String(inputProfile);
}
function inputSelectProfile(index){
 if(!Number.isInteger(index)||index<0||index>=inputProfiles.length||inputArmed||inputBusy)return;
 inputProfile=index;inputRules=inputProfiles[index].rules;inputEditing=-1;inputLive=[];$("exp-profile-name").value="";inputSave();inputDraw();setText("exp-profile-status","Selected "+inputProfiles[index].name+". Automation remains off.");
}
function inputProfileName(){
 const name=$("exp-profile-name").value.trim();
 if(!name||name.length>40){setText("exp-profile-status","Enter a profile name (1-40 characters).");return null}
 return name;
}
async function inputProfileChange(mode){
 if(!inputKnown||inputArmed||inputBusy)return;
 const current=inputProfiles[inputProfile];
 if(mode==="delete"){
  if(inputProfiles.length===1)return;
  if(!await inputAsk("Delete profile?","Delete profile "+current.name+" and its rules? This cannot be undone.","Delete profile"))return;
  inputProfiles.splice(inputProfile,1);inputSelectProfile(Math.min(inputProfile,inputProfiles.length-1));return;
 }
 const name=inputProfileName();if(!name)return;
 if(inputProfiles.some((p,i)=>p.name.toLowerCase()===name.toLowerCase()&&(mode!=="rename"||i!==inputProfile))){setText("exp-profile-status","Choose a unique profile name.");return}
 if(mode==="rename"){current.name=name;inputSelectProfile(inputProfile);return}
 if(inputProfiles.length>=MAX_INPUT_PROFILES){setText("exp-profile-status","Profile limit reached (20).");return}
 inputProfiles.push({name,rules:mode==="copy"?structuredClone(current.rules):[]});inputSelectProfile(inputProfiles.length-1);
}
function inputAsk(title,message,button){
 const dialog=$("exp-confirm"),ack=$("exp-confirm-ack"),accept=$("exp-confirm-accept");
 if(dialog.open)return Promise.resolve(false);
 setText("exp-confirm-title",title);setText("exp-confirm-message",message);
 $("exp-confirm-risk").hidden=true;$("exp-confirm-ack-row").hidden=true;
 ack.checked=false;ack.onchange=null;accept.disabled=false;accept.textContent=button;
 dialog.returnValue="";
 return new Promise(resolve=>{
  dialog.addEventListener("close",()=>resolve(dialog.returnValue==="yes"),{once:true});
  accept.onclick=()=>dialog.close("yes");$("exp-confirm-cancel").onclick=()=>dialog.close("no");dialog.showModal();$("exp-confirm-cancel").focus();
 });
}
function inputConfirm(start){
 const dialog=$("exp-confirm"),ack=$("exp-confirm-ack"),accept=$("exp-confirm-accept");
 if(dialog.open||inputBusy||start&&(!inputKnown||inputArmed))return;
 setText("exp-confirm-title",start?"Enable experimental automation?":"Disable experimental automation?");
 setText("exp-confirm-message",start?"Profile "+inputProfiles[inputProfile].name+" will send synthetic keyboard or mouse input when its selected events complete.":"All pending inputs will be cancelled immediately when confirmed. Saved rules and profiles will be kept.");
 $("exp-confirm-risk").hidden=!start;$("exp-confirm-ack-row").hidden=!start;
 ack.checked=false;accept.disabled=start;accept.textContent=start?"Enable automation":"Disable automation";
 ack.onchange=()=>{accept.disabled=start&&!ack.checked};
 accept.onclick=()=>{if(start&&!ack.checked)return;dialog.close();void inputAction(start)};
 $("exp-confirm-cancel").onclick=()=>dialog.close();dialog.showModal();
}
async function inputSwitchProfile(index){
 if(inputBusy||!inputKnown||index===inputProfile||!Number.isInteger(index)||!inputProfiles[index])return;
 if(inputArmed){
  if(!await inputAsk("Switch profile?","This disables automation and cancels pending inputs. You must enable the new profile manually.","Switch profile")){$("exp-profile").value=String(inputProfile);return}
  await inputAction(false);
  if(inputArmed||!inputKnown){$("exp-profile").value=String(inputProfile);return}
 }
 inputSelectProfile(index);
}
function inputOptions(){const list=$("exp-code");list.replaceChildren(...inputChoices($("exp-device").value).map(([label,code])=>{const opt=document.createElement("option");opt.value=String(code);opt.textContent=label;return opt}));if($("exp-device").value==="keyboard")list.value="65"}
function conditionLabel(c){return c.type==="ended"?"Buff ended":c.type==="ready"?"Cooldown finished":c.type==="full"?"Maximum charges":c.count+"/"+c.max+" charges recovered"}
function inputConditionOptions(){const row=inputCatalog[$("exp-kind").value].get(Number($("exp-event").value)),select=$("exp-condition"),prior=select.value;const choices=!row?[]:$("exp-kind").value==="buff"?[{type:"ended"}]:!row.charge?[{type:"ready"}]:Number.isInteger(row.max)&&row.max>0&&row.max<=255?[...Array.from({length:row.max-1},(_,i)=>({type:"charge",count:i+1,max:row.max})),{type:"full"}]:[];if(inputEditing>=0&&row?.id===inputRules[inputEditing]?.id&&$("exp-kind").value===inputRules[inputEditing]?.kind&&!choices.length)choices.push(inputRules[inputEditing].condition);const sig=JSON.stringify(choices);if(select.dataset.sig!==sig){select.dataset.sig=sig;select.replaceChildren(...choices.map(c=>{const opt=document.createElement("option");opt.value=JSON.stringify(c);opt.textContent=conditionLabel(c);return opt}));if(choices.some(c=>JSON.stringify(c)===prior))select.value=prior}setText("exp-condition-note",!row?"Select a discovered skill or buff.":!choices.length?"Charge capacity unknown. Use the skill and wait for recharge data.":row.charge?"Triggers only on an upward recovery to the selected charge count. Estimated recovery may differ from the server.":"Triggers once on the selected completion, not continuously.");inputControls()}
function inputEventOptions(){const list=$("exp-event"),prior=list.value;const rows=[...inputCatalog[$("exp-kind").value].values()].sort((a,b)=>a.name.localeCompare(b.name)||a.id-b.id);const sig=JSON.stringify(rows.map(r=>[r.id,r.name,r.max,r.charge]));if(list.dataset.sig!==sig){list.dataset.sig=sig;const first=document.createElement("option");first.value="";first.textContent=rows.length?"Choose a skill or buff":"No events discovered";list.replaceChildren(first,...rows.map(r=>{const opt=document.createElement("option");opt.value=String(r.id);opt.textContent=r.name+(r.charge&&r.max?" - "+r.max+" charges":"");return opt}));if(rows.some(r=>String(r.id)===prior))list.value=prior}inputConditionOptions()}
function inputControls(){
 const edit=!inputKnown||inputArmed||inputBusy||!invoke,chosen=inputRules.filter(r=>r.enabled);
 $("exp-arm").disabled=edit||!chosen.length||!inputIdentity||chosen.some(r=>r.identity!==inputIdentity);
 $("exp-stop").disabled=!invoke||inputBusy||(!inputArmed&&inputKnown);
 $("exp-method").disabled=edit;
 $("exp-arm").hidden=inputArmed;$("exp-stop").hidden=!inputArmed&&inputKnown;
 $("exp-builder").hidden=inputArmed;
 $("exp-probe").disabled=edit||!inputIdentity;
 for(const id of ["exp-kind","exp-event","exp-condition","exp-device","exp-code","exp-delay","exp-add","exp-edit-cancel"])$(id).disabled=edit||id==="exp-add"&&((inputEditing<0&&inputRules.length>=5)||!$("exp-event").value||!$("exp-condition").value);
 for(const el of $("exp-rules").querySelectorAll("input,button"))el.disabled=edit;
 $("exp-profile").disabled=!inputKnown||inputBusy;
 $("exp-profile-manage").disabled=edit;
 $("exp-profile-name").disabled=edit;
 for(const id of ["exp-profile-new","exp-profile-copy","exp-profile-rename","exp-profile-delete"])$(id).disabled=edit||((id==="exp-profile-new"||id==="exp-profile-copy")&&inputProfiles.length>=MAX_INPUT_PROFILES)||(id==="exp-profile-delete"&&inputProfiles.length<=1);
 setText("exp-rules-hint",inputArmed?"Live rule status. Disable automation to edit.":chosen.length?chosen.length+" enabled. Start when ready.":"Enable at least one rule to start.");
 setText("exp-builder-title",inputEditing<0?"Add a rule":"Edit rule");setText("exp-add",inputEditing<0?"Add rule":"Save changes");$("exp-edit-cancel").hidden=inputEditing<0;
}
function inputSame(a,b){return a&&b&&a.id===b.id&&a.kind===b.kind&&a.code===b.code&&a.device===b.device&&a.delay===b.delay&&a.condition?.type===b.condition?.type&&a.condition?.count===b.condition?.count&&a.condition?.max===b.condition?.max}
function inputRuleState(){
 for(const el of $("exp-rules").querySelectorAll("[data-exp-index]")){
  const rule=inputRules[Number(el.dataset.expIndex)],live=inputLive.find(x=>inputSame(x.rule,rule));
  const state=el.querySelector(".exp-rule-state"),result=el.querySelector(".exp-rule-result");
  const label=!rule.enabled?"Not enabled":inputIdentity&&rule.identity!==inputIdentity?"Other character":!inputArmed?"Inactive":live?.pending?"Input queued":live?.state||"Waiting for data";
  if(state.textContent!==label)state.textContent=label;
  state.dataset.state=live?.pending?"pending":inputArmed&&rule.enabled?"active":"off";
  const outcome=inputArmed&&live?live.result+" - "+live.accepted+" accepted"+(live.unconfirmed?" / "+live.unconfirmed+" unconfirmed":""):"";
  if(result.textContent!==outcome)result.textContent=outcome;result.hidden=!outcome;
 }
}
function inputEdit(index){
 if(inputArmed||inputBusy)return;
 const r=inputRules[index];if(!r)return;
 inputEditing=index;inputCatalog[r.kind].set(r.id,inputCatalog[r.kind].get(r.id)||{id:r.id,name:r.name,charge:r.condition.type==="charge"||r.condition.type==="full",max:r.condition.max});
 $("exp-kind").value=r.kind;inputEventOptions();$("exp-event").value=String(r.id);inputConditionOptions();
 // Preserve a saved full-charge condition even if capacity has not been rediscovered.
 const select=$("exp-condition"),value=JSON.stringify(r.condition);
 if(![...select.options].some(o=>o.value===value)){const opt=make("option","",conditionLabel(r.condition));opt.value=value;select.append(opt)}select.value=value;
 $("exp-device").value=r.device;inputOptions();$("exp-code").value=String(r.code);$("exp-delay").value=r.delay;inputControls();$("exp-builder").scrollIntoView({block:"nearest"});$("exp-kind").focus();
}
function inputDraw(){
 inputProfileDraw();const list=$("exp-rules");list.replaceChildren();setText("exp-count",inputRules.length+"/5");
 if(!inputRules.length){list.append(make("p","exp-empty","No rules yet. Discover events below and add your first rule."))}
 for(const [i,r] of inputRules.entries()){
  const row=make("div","exp-rule");row.dataset.expIndex=String(i);
  const label=make("label","exp-rule-check"),check=document.createElement("input");check.type="checkbox";check.checked=r.enabled;check.setAttribute("aria-label","Enable rule "+(i+1));check.onchange=()=>{r.enabled=check.checked;inputSave();inputControls();inputRuleState()};label.append(check);
  const info=make("div","exp-rule-info");const name=make("strong","",r.name),meta=make("small","",conditionLabel(r.condition)+" - "+inputModes[r.delay]);info.append(name,meta,make("small","exp-rule-result",""));
  const key=make("span","exp-key",inputChoices(r.device).find(x=>x[1]===r.code)[0]);
  const state=make("span","exp-rule-state","Inactive");
  const actions=make("div","exp-rule-actions"),edit=make("button","quiet","Edit"),remove=make("button","quiet","Remove");edit.type=remove.type="button";edit.setAttribute("aria-label","Edit rule "+(i+1));remove.setAttribute("aria-label","Remove rule "+(i+1));edit.onclick=()=>inputEdit(i);remove.onclick=()=>{inputRules.splice(i,1);inputEditing=-1;inputSave();inputDraw()};actions.append(edit,remove);row.append(label,info,key,state,actions);list.append(row);
 }
 inputControls();inputRuleState();
}
async function inputCatalogRead(){if(!invoke||inputCatalogReading)return;inputCatalogReading=true;try{const s=await invoke("companion_input_catalog");if(s.identity!==inputIdentity){inputIdentity=s.identity||"";inputCatalog.skill.clear();inputCatalog.buff.clear();inputDraw()}for(const [kind,rows] of [["skill",s.skills],["buff",s.buffs]])for(const r of Array.isArray(rows)?rows:[]){if(!Number.isSafeInteger(r.id)||r.id<=0||typeof r.name!=="string")continue;const map=inputCatalog[kind];if(!map.has(r.id)&&map.size>=128)map.delete(map.keys().next().value);map.set(r.id,r)}inputEventOptions();const seconds=Math.max(0,Math.ceil((inputDiscoverUntil-Date.now())/1000));setText("exp-discovery",seconds?"Discovering - "+seconds+"s remaining. Use skills or gain buffs in game.":!inputIdentity?"Connect to your character to discover events.":inputCatalog.skill.size+inputCatalog.buff.size?"Choose a discovered event, or discover again.":"Click Discover skills & buffs, then use skills or gain buffs in game.")}catch(e){setText("exp-discovery","Discovery unavailable: "+String(e))}finally{inputCatalogReading=false}}
async function inputStatus(){if(!invoke||inputReading||inputBusy)return;inputReading=true;try{const s=await invoke("companion_input_status");inputArmed=s.armed===true;inputKnown=true;inputLive=Array.isArray(s.rules)?s.rules:[];setText("exp-status",inputArmed?"Active - watching selected events":"Stopped - ready to configure");setText("exp-state",inputArmed?"Active":"Disabled");$("exp-state").dataset.state=inputArmed?"active":"off";setText("exp-sent",s.sent??0);setText("exp-pending",s.pending??0);setText("exp-skipped",s.skipped??0);setText("exp-unconfirmed",s.unconfirmed??0);setText("exp-outcome",s.outcome||"No activity yet.");inputRuleState()}catch(e){inputKnown=false;setText("exp-status","Engine status unavailable: "+String(e))}finally{inputReading=false;inputControls()}await inputCatalogRead()}
async function inputAction(start){if(!invoke||inputBusy)return;inputBusy=true;inputControls();try{if(start){const rules=inputRules.filter(r=>r.enabled).map(({enabled,name,identity,...r})=>({...r,method:$("exp-method").value}));await invoke("companion_input_arm",{rules});inputArmed=true}else{await invoke("companion_input_stop");inputArmed=false}inputKnown=true;setText("exp-error","")}catch(e){setText("exp-error",String(e))}finally{inputBusy=false;await inputStatus();inputControls()}}
$("exp-device").onchange=inputOptions;
$("exp-kind").onchange=inputEventOptions;
$("exp-event").onchange=inputConditionOptions;
$("exp-form").onsubmit=e=>{e.preventDefault();if(inputArmed||inputBusy||!inputKnown||(inputEditing<0&&inputRules.length>=5))return;const kind=$("exp-kind").value,row=inputCatalog[kind].get(Number($("exp-event").value));if(!row||!inputIdentity)return;let condition;try{condition=JSON.parse($("exp-condition").value)}catch{return}const rule={id:row.id,kind,name:row.name,identity:inputIdentity,condition,device:$("exp-device").value,code:Number($("exp-code").value),delay:$("exp-delay").value,enabled:inputEditing<0?true:inputRules[inputEditing].enabled};if(!validInputRule(rule))return;if(inputRules.some((r,i)=>i!==inputEditing&&r.id===rule.id&&r.kind===rule.kind&&r.identity===rule.identity&&JSON.stringify(r.condition)===JSON.stringify(rule.condition)&&r.device===rule.device&&r.code===rule.code&&r.delay===rule.delay)){setText("exp-error","This rule already exists.");return}if(inputEditing<0)inputRules.push(rule);else inputRules[inputEditing]=rule;inputEditing=-1;inputSave();inputDraw()};
$("exp-edit-cancel").onclick=()=>{inputEditing=-1;inputControls()};
$("exp-profile-manage").onclick=()=>{const open=$("exp-profile-tools").hidden;$("exp-profile-tools").hidden=!open;$("exp-profile-manage").setAttribute("aria-expanded",String(open))};
$("exp-arm").onclick=()=>inputConfirm(true);
$("exp-stop").onclick=()=>inputConfirm(false);
$("exp-profile").onchange=()=>void inputSwitchProfile(Number($("exp-profile").value));
for(const mode of ["new","copy","rename","delete"])$("exp-profile-"+mode).onclick=()=>inputProfileChange(mode);
$("exp-probe").onclick=async()=>{if(!invoke||inputBusy)return;try{await invoke("companion_input_discover");inputDiscoverUntil=Date.now()+60000;await inputCatalogRead()}catch(e){setText("exp-error",String(e))}};
inputOptions();inputEventOptions();inputDraw();
const inputPoll=setInterval(()=>{if(activeTab==="experimental"&&!document.hidden&&!workspaceHidden)inputStatus()},500);
window.addEventListener("pagehide",()=>clearInterval(inputPoll),{once:true});

render();
if(!invoke){say("Desktop engine unavailable — browser preview.",true);return}
invoke("get_settings").then(s=>{$("watchdog").checked=s["dpsMeter.watchdogEnabled"]==="true";$("debug").checked=s["dpsMeter.debugLoggingEnabled"]==="true";$("watchdog").disabled=false;$("debug").disabled=false}).catch(e=>say("Logging preferences unavailable: "+String(e),true));
const own=window.__TAURI__?.webviewWindow?.getCurrentWebviewWindow?.();
const listenOwn=own?own.listen.bind(own):listen;
const unsubscribers=[];
async function subscribe(register,name,handler){
 if(!register)return;
 try{const unlisten=await register(name,event=>{if(!closed)handler(event)});if(typeof unlisten==="function"){if(closed)unlisten();else unsubscribers.push(unlisten)}}
 catch(e){if(!closed)say("Could not subscribe to "+name+": "+String(e?.message||e),true)}
}
async function start(){
 await Promise.all([
  subscribe(listenOwn,"plugin-event",e=>receive(e.payload)),
  subscribe(listenOwn,"plugin-events",e=>{if(Array.isArray(e.payload))for(const p of e.payload)receive(p)}),
  subscribe(listenOwn,"plugins-changed",()=>{lastList=0;refresh()}),
  subscribe(listenOwn,"companion-assistant",e=>{if(e.payload==="dps-meter-settings"){nav("meter");const entry=frames.get("dps-meter");if(entry&&!entry.failed)entry.frame.deliver("companionOpenSettings",true);else meterSettingsPending=true;return}const s=specs.find(x=>x.id===e.payload);if(s)nav(s.tab)}),
  subscribe(listenOwn,"companion-hidden",()=>{workspaceHidden=true;syncVisibility()}),
  subscribe(listenOwn,"settings-shown",()=>{workspaceHidden=false;syncVisibility();lastList=0;refresh()}),
  subscribe(listen,"layout-editing",e=>{if(e.payload===false){layoutEpoch++;$("layout-state").hidden=true}}),
  subscribe(listen,"settings-section",e=>nav(e.payload==="plugins"?"overview":"preferences"))
 ]);
 if(closed)return;
 try{const section=await invoke("take_settings_section");if(section&&!closed)nav(section==="plugins"?"overview":"preferences");else if(!closed&&activeTab==="overview"){let last;try{last=localStorage.getItem("mrez.workspace.lastPage")}catch{}if(quickPages.some(p=>p.tab===last))nav(last);}}catch{}
 if(closed)return;
 try{await invoke("tool_window_ready",{label:"settings"})}catch(e){if(!closed)say(String(e),true)}
 if(!closed){bootReady=true;refresh();try{if(!localStorage.getItem("mrez.workspace.uxWelcome.v1")&&!localStorage.getItem("mrez.workspace.lastPage")){localStorage.setItem("mrez.workspace.uxWelcome.v1","1");$("setup-profile").value="recommended";$("setup-open").click();}}catch{}}
}
void start();const timer=setInterval(refresh,3000);
document.addEventListener("visibilitychange",()=>{syncVisibility();if(!document.hidden){lastList=0;refresh()}});
window.addEventListener("pagehide",()=>{closed=true;clearInterval(timer);clearTimeout(noticeTimer);for(const unsubscribe of unsubscribers.splice(0)){try{unsubscribe()}catch{}}for(const e of frames.values())e.frame.destroy();frames.clear()},{once:true});
})();
