(() => {
"use strict";
const invoke=window.__TAURI__?.core?.invoke;
const listen=window.__TAURI__?.event?.listen;
const $=id=>document.getElementById(id);
const specs=[
 {id:"cleric-helper",tab:"cleric",name:"Cleric Helper",icon:"✚",desc:"Compact party roster with observed health, death and estimated range."},
 {id:"dps-meter",tab:"meter",name:"DPS Meter",icon:"▥",desc:"Opt-in party damage, skill details and compact overlay."},
 {id:"boss-telegraph",tab:"raid",name:"Raid Assistant",icon:"⚔︎",desc:"Hear boss warnings and see Ludra Bingo guidance."},
 {id:"heal-alert",tab:"combat",name:"Combat Tracker",icon:"◉",desc:"Track skill cooldowns, charges, timed buffs and combo windows."},
 {id:"objective-tracker",tab:"objective",name:"Boss HP Tracker",icon:"◎",desc:"Track nearby Abyss bosses and Corridor Cores."},
 {id:"black-cloud-cards",tab:"utility",name:"Black Cloud Shop",icon:"◇",desc:"See item recommendations and skin ownership."},
 {id:"hidden-cube-radar",tab:"cube",name:"Hidden Cube Radar",icon:"▣",desc:"Find nearby cubes when you have enough keys."},
 {id:"event-timers",tab:"timers",name:"Event Timers",icon:"◷",desc:"See upcoming events and pin field boss respawns."},
 {id:"performance-monitor",tab:"performance",name:"Ping & FPS",icon:"⌁",desc:"Performance monitor: live ping, game FPS and daily averages."},
 {id:"combat-pulse",tab:"pulse",name:"Combat Pulse (Floater)",icon:"⌁",desc:"Personal floating skill damage with adaptive impact and live customization."},
];
let view=null, busy=false,refreshing=false,closed=false,bootReady=false,loaded=false,epoch=0,lastList=0,activeTab="overview",workspaceHidden=false,bossSettingsActive=false;
const frames=new Map(),scrollPositions=new Map(),assistantReports=new Map(),assistantReportTimes=new Map();let meterSettingsPending=false;
let gameState="checking",identityMissing=false,currentMap=null,sessionContext="",sessionRevision=0,probeBusy=false,probeState="idle",probeReading=false,probeEpoch=0;
const guidance={
 pulse:"Enable Combat Pulse and choose a preset. Unlock the overlay to position it, then lock it for click-through.",
 timers:"Pin an event and enable reminders in Timer settings. Automatic server selection follows your character.",
 performance:"Start AION 2 to see ping. Enable FPS sampling if you also want FPS in the meter.",
 meter:"Turn on the meter to collect confirmed party PvE damage. Disable it to discard live meter state. History is local.",
 raid:"Enter a supported raid to receive mechanic callouts automatically. Use Test callout to check your voice and overlay before the fight.",
 combat:"Track cooldowns, buffs or custom combo windows.",
 objective:"Nearby bosses and Corridor Cores appear when Companion receives their HP in Abyss, Ludra or a supported Sanctuary raid. You can also pin a known Abyss objective.",
 utility:"Open Black Cloud Merchant and select Special, Pets or Skins. Follow Badge setup to align the cards, capture both shop views and verify placement.",
 cube:"Carry enough keys and explore supported field maps. Radar distance and direction are estimates from position updates."
};
// Keep zone readiness distinct from the user's enable preference.
// These are eligibility hints only, not claims of actual live event detection.
// Presentation hint mirrors the native decoder eligibility, not a claim that every mechanic is verified.
const raidMaps=new Set([200003,600001,600002,600004,600011,600012,600013,600021,600022,600023,600031,600032,600033,600041,600042,600053,600055,600058,600063,600065,600068,600071,600072,600073,600081,600082,600083,600091,600092,600093,600121,600122,600123,600131,600132,600133,600141,600142,600143,600144,600145,600146,610010,610011,610012,610013,610014,610015,610016,610017,610018,610019,610020,610021,610022,610023,610044,610052,610062,610070,610071,610072,610073,620011,620021,620022]);
function connectionContext(state,map,server,name){
 return JSON.stringify([state,map??null,state==="connected"&&Number.isSafeInteger(server)&&server>0?server:null,state==="connected"&&typeof name==="string"&&name.trim()?name.trim():null]);
}
const objectiveMaps=new Set([20,21,22,23]);
function readiness(id,map){
 if(id==="combat-pulse")return ["Waiting for PvE combat hits","neutral"];
 if(id==="dps-meter")return ["Waiting for eligible PvE hits","neutral"];
 if(id==="event-timers")return ["Server schedules and boss-map timers","good"];
 if(id==="performance-monitor")return ["Waiting for readings","neutral"];
 if(!Number.isInteger(map)||map<=0)return ["Waiting for map","neutral"];
 const abyss=map>=20&&map<=23;
 if(id==="boss-telegraph")return raidMaps.has(map)?["Supported raid · waiting for mechanics","good"]:["Paused · outside supported raids","neutral"];
 if(id==="objective-tracker")return objectiveMaps.has(map)?["Supported area · waiting for HP data","good"]:["Paused · outside supported areas","neutral"];
 if(id==="black-cloud-cards")return abyss?["Badges paused in Abyss · collection active","neutral"]:["Waiting for shop","neutral"];
 if(id==="hidden-cube-radar")return abyss?["Radar paused in Abyss","neutral"]:["Waiting for eligible cubes","neutral"];
 return ["Waiting for local skill records","good"];
}
// A status is a presentation result, never a collection or visibility policy.
function assistantState({on,failed,connection,eligibility,local,windowState,disabledLabel}){
 if(failed)return {text:"Controls failed to load",tone:"bad"};
 if(!on)return {text:disabledLabel,tone:"neutral"};
 if(connection!=="connected")return {text:connection==="offline"?"Enabled · game closed":connection==="error"?"Enabled · connection unavailable":"Enabled · waiting for connection",tone:"neutral"};
 if(windowState?.visibilityMismatch)return {text:"Window visibility mismatch · check overlay",tone:"bad"};
 if(windowState?.outside)return {text:"Off-screen · recover overlay",tone:"bad"};
 if(windowState?.visible&&local&&/paused|output off|overlay off|hidden|badges off/i.test(local))return {text:"Status changed · check overlay again",tone:"neutral"};
 if(!windowState?.visible&&windowState?.closed)return {text:"Hidden · game closed",tone:"neutral"};
 if(!windowState?.visible&&windowState?.combatMeter)return {text:"Hidden · DPS meter active",tone:"neutral"};
 if(!windowState?.visible&&windowState?.menu)return {text:"Hidden · game menu",tone:"neutral"};
 if(!windowState?.visible&&windowState?.focus)return {text:"Hidden · game unfocused",tone:"neutral"};
 if(!windowState?.visible&&windowState?.minimized)return {text:"Hidden · minimized",tone:"neutral"};
 if(local)return {text:local,tone:"neutral"};
 if(windowState?.visible&&!windowState.outside)return {text:"Visible at last check",tone:"good"};
 return {text:eligibility[0]+" · window not verified",tone:"neutral"};
}
let statusFrame=0;
function scheduleConnectionGuide(){if(statusFrame||closed||workspaceHidden||document.hidden)return;statusFrame=requestAnimationFrame(()=>{statusFrame=0;if(!closed&&!workspaceHidden&&!document.hidden)updateConnectionGuide();});}
function updateConnectionGuide(){
 const copy={
 checking:["Connecting to Companion","Checking the game and installed assistants."],
 offline:["Start AION 2","Log in to your character to activate enabled assistants."],
 waiting:["Enter the game","Enter a map so Companion can identify your character."],
 connected:["Ready to play",""],
 error:["Connection unavailable","Open Troubleshooting to reconnect or copy support information."]
 }[gameState];
 $("connection").dataset.state=gameState;
 $("guide-title").closest("section").hidden=gameState==="connected"&&!identityMissing;
 sessionRows();
 setText("guide-title",identityMissing?"Character not recognized":copy[0]);setText("guide-copy",identityMissing?"Combat traffic is arriving, but your own character is unknown. Return to character selection and enter the game again.":copy[1]);setText("setup-connection",identityMissing?"Combat detected; reconnect your character.":gameState==="connected"?"Connected. Your character is detected.":copy[1]);
 for(const node of document.querySelectorAll(".assistant-state")){
  const id=node.dataset.assistant,on=enabled(id),failed=frames.get(id)?.failed;
  const eligibility=readiness(id,currentMap);
  const next=assistantState({on,failed,connection:gameState,eligibility,local:localReason(id),windowState:overlayReading(id),disabledLabel:status(id)});
  if(node.textContent!==next.text)node.textContent=next.text;
  node.classList.toggle("statusgood",next.tone==="good");
  node.classList.toggle("statusbad",next.tone==="bad"||!!failed||!!plugin(id)?.error||loaded&&!plugin(id));
 }
 for(const node of document.querySelectorAll(".assistant-report")){const id=node.dataset.assistant,report=assistantReports.get(id),age=Date.now()-(assistantReportTimes.get(id)||0);const next=report?"Last assistant report"+(age>=12000?" (not current)":"")+": "+report:"";if(node.textContent!==next)node.textContent=next;}
 setText("diag-suggestion",identityMissing?"Combat is detected without your character identity. Re-enter your character from selection; if it persists, use Reconnect to game.":gameState==="offline"?"Start AION 2, sign in, then reopen Companion.":gameState==="waiting"?"Enter a map and perform an in-game action. If no data appears, reconnect.":gameState==="error"?"Use Reconnect to game. If it still fails, copy diagnostics for support.":gameState==="connected"?"Game data is connected. If an overlay is missing, check its assistant settings and visibility rules.":"Checking connection…");
 const probe=$("probe-start");probe.disabled=probeBusy||probeState==="recording"||gameState!=="connected";probe.title=gameState!=="connected"?"Connect to AION 2 before recording.":"";
}

const make=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e};
let noticeTimer,lastNotice="",lastNoticeAt=0;
function dismissNotice(){clearTimeout(noticeTimer);$("notice").hidden=true;$("notice-text").textContent="";}
function say(message,error=false){
 const text=String(message??"").trim().slice(0,600);if(!text)return;
 const key=String(error)+text,now=Date.now();
 if(!error&&!$("notice").hidden&&$("notice").classList.contains("error")){
  const region=document.querySelector("main .pane:not([hidden])");
  if(region){let note=region.querySelector(".save-feedback");if(!note){note=make("p","save-feedback");note.setAttribute("role","status");region.prepend(note)}note.textContent=text;clearTimeout(note.expiry);note.expiry=setTimeout(()=>note.remove(),4500);return;}
 }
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
// Shared 24-unit icons for the rail, assistant cards, pins, and quick search.
const navArt=Object.freeze({
 overview:"M3 10 12 3l9 7v10H3z M9 20v-7h6v7",
 directory:"M3 4h7v6H3z M14 4h7v6h-7z M3 14h7v6H3z M17.5 13v8 M14 17h7",
 "overlay-visibility":"m2 8 10-5 10 5-10 5z M2 12l10 5 10-5 M2 16l10 5 10-5",
 preferences:"M3 6h3m5 0h10 M3 12h10m5 0h3 M3 18h3m5 0h10 M6 6a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0 M13 12a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0 M6 18a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0",
 "pve-stat":"M8 3h8 M10 3v7l-6 9q-1 2 2 2h12q3 0 2-2l-6-9V3 M8 14h8 M11 17h.1",
 cleric:"M12 2 4 5v6q0 7 8 11 8-4 8-11V5z M12 7v8 M8 11h8",
 meter:"M3 20h18 M5 16v-5 M12 16V4 M19 16V8",
 raid:"M3 3l5 1 10 11-3 3L4 8z M14 19l5-5 M17 17l4 4 M14 8l3-4 4-1-1 5-4 4 M8 14l-5 7 M5 14l5 5",
 combat:"M12 3a9 9 0 1 0 9 9 M12 3v9h9 M16 3l1.5 3L21 7.5 17.5 9 16 12",
 objective:"M12 4a8 8 0 1 0 0 16 8 8 0 1 0 0-16 M12 2v4m0 12v4 M2 12h4m12 0h4 M10 12l2-2 2 2-2 2z",
 utility:"M4 8h16l1 13H3z M8 8V6a4 4 0 0 1 8 0v2 M9 13l3-2 3 2-3 3z",
 cube:"M12 2l9 5v10l-9 5-9-5V7z M3 7l9 5 9-5 M12 12v10 M8 5l9 5v4",
 timers:"M9 2h6 M12 2v3 M18 7l2-2 M12 5a8 8 0 1 0 0 16 8 8 0 1 0 0-16 M12 9v4l3 2",
 performance:"M4 19a10 10 0 1 1 16 0z M12 15l5-6 M6 13h1 M9 8l1 1",
 pulse:"M14 2 5 14h6l-1 8 9-12h-6z M3 7h3 M18 17h3",
 diagnostics:"M4 3h16v18H4z M8 8h8 M8 12h8 M8 16h4"
});
function iconFor(tab){const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg"),path=document.createElementNS(ns,"path");svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("aria-hidden","true");path.setAttribute("d",navArt[tab]||navArt.overview);svg.append(path);return svg;}
for(const b of document.querySelectorAll(".rail [data-tab]"))b.querySelector(".nav-icon").replaceChildren(iconFor(b.dataset.tab));
// The maximized workspace exposes direct assistant routes without duplicating
// any settings, loading additional assistant frames, or changing compact navigation.
const shortcuts=make("div","rail-shortcuts");
shortcuts.setAttribute("role","group");shortcuts.setAttribute("aria-label","Assistant shortcuts");
shortcuts.append(make("div","navlabel","ASSISTANTS"));
for(const spec of specs.filter(s=>!["meter","objective"].includes(s.tab))){
 const button=make("button","");button.type="button";button.dataset.shortcut=spec.tab;button.title=spec.name;
 const icon=make("span","nav-icon");icon.setAttribute("aria-hidden","true");icon.append(iconFor(spec.tab));
 button.append(icon,make("span","nav-text",spec.name));button.onclick=()=>nav(spec.tab);shortcuts.append(button);
}
document.querySelector(".rail nav").append(shortcuts);
// The shell owns routes, never collection preferences. Preserve previous task IDs.
const pageOwner=tab=>tab==="objective"?"meter":tab==="diagnostics"?"preferences":
 specs.some(s=>s.tab===tab&&tab!=="meter")?"directory":tab;
const routeName=tab=>tab==="objective"?"DPS Meter / Boss HP":tab==="pve-stat"?"Experimental / PvE Stat Check":specs.find(x=>x.tab===tab)?.name||
 (tab==="diagnostics"?"Help":document.querySelector('.rail [data-tab="'+tab+'"]')?.title);
const session=$("session-list");
let quiet=false,sessionFight="",sessionLive=false,sessionAt=0,sessionTarget=null;
const comfort={hidden:false,reduceMotion:false,volume:100};
try{
 const saved=JSON.parse(localStorage.getItem("mrez.masterVolume"));
 if(Number.isInteger(saved)&&saved>=0&&saved<=100)comfort.volume=saved;
}catch{}
try{comfort.reduceMotion=localStorage.getItem("mrez.reduceMotion")==="true";}catch{}
function shareComfort(){
 for(const entry of frames.values())entry.frame.deliver("companionComfort",{...comfort});
}
const loginRow=make("label","setting"),login=make("input","switch");
login.type="checkbox";login.disabled=true;
loginRow.append(make("span","","Start Companion when I sign in to Windows"),login);
const minimizeRow=make("label","setting"),startInTray=make("input","switch");
startInTray.type="checkbox";
try{startInTray.checked=localStorage.getItem("mrez.startInTray")==="true";}catch{}
startInTray.onchange=()=>{
 try{localStorage.setItem("mrez.startInTray",String(startInTray.checked));}
 catch{startInTray.checked=!startInTray.checked;say("Could not save startup preference.",true);}
};
minimizeRow.append(make("span","","Start minimized to the system tray"),startInTray);
$("settings-general").append(loginRow,minimizeRow);
const analyticsRow=make("label","setting"),analyticsToggle=make("input","switch");
analyticsToggle.type="checkbox";analyticsToggle.disabled=true;
analyticsRow.append(make("span","","Share usage statistics (optional)"),analyticsToggle);
const analyticsInfo=make("p","muted","Sends a random installation ID, app version and enabled assistant choices to Cloudflare. No account, character, hardware or combat data is sent. Reports wait for quiet periods; disabling stops future reports. Statistics expire after 180 days of inactivity.");
const analyticsStatus=make("p","muted");analyticsStatus.setAttribute("role","status");
$("settings-general").append(analyticsRow,analyticsInfo,analyticsStatus);
const analyticsDialog=make("dialog","exit-dialog");
analyticsDialog.setAttribute("aria-labelledby","analytics-notice-title");
analyticsDialog.setAttribute("aria-describedby","analytics-notice-copy");
const analyticsTitle=make("h2","","Help improve MrEz Companion");analyticsTitle.id="analytics-notice-title";
const analyticsCopy=make("p","","Companion can send limited usage statistics (a random installation ID, app version and enabled assistant choices) to help improve features and reliability. No account, character, hardware or combat data is sent.");analyticsCopy.id="analytics-notice-copy";
const analyticsHint=make("p","exit-hint","You can change sharing anytime under Settings → General → Usage Statistics. Statistics expire after 180 days of inactivity.");
const analyticsError=make("p","exit-error");analyticsError.setAttribute("role","alert");analyticsError.hidden=true;
const analyticsActions=make("div","exit-actions"),analyticsDismiss=make("button","","Dismiss");
analyticsActions.append(analyticsDismiss);
analyticsDialog.append(analyticsTitle,analyticsCopy,analyticsHint,analyticsError,analyticsActions);
document.body.append(analyticsDialog);
let analyticsState=null,analyticsNoticeReady=false,analyticsDismissed=false,analyticsDeferredToRestore=false;
function maybeShowAnalyticsNotice(){
 if(!analyticsNoticeReady||analyticsDeferredToRestore||analyticsDismissed||closed||workspaceHidden||document.hidden||!analyticsState?.noticePending||document.querySelector("dialog[open]"))return;
 const saved=analyticsState.hasPreference;
 analyticsHint.textContent=(analyticsState.defaultEnabled&&analyticsState.enabled?"Usage Statistics is enabled by default. Reporting starts after this notice is dismissed. ":saved?(analyticsState.enabled?"Your existing sharing preference is enabled. ":"Your existing sharing preference is disabled. "):"Sharing is off until you enable it. ")+"You can change it anytime under Settings → General → Usage Statistics. Statistics expire after 180 days of inactivity.";
 analyticsDialog.showModal();
}
async function analyticsConsent(enabled=null,noticeAck=false){
 if(!invoke)return false;
 analyticsToggle.disabled=true;
 try{
  const actual=await invoke("companion_analytics_consent",{enabled,noticeAck});
  if(typeof actual?.enabled!=="boolean"||typeof actual.noticePending!=="boolean")throw Error("Analytics preference unavailable.");
  analyticsState=actual;analyticsToggle.checked=actual.enabled;analyticsStatus.textContent=({waiting:"Waiting to send a usage report.",deferred:"Reporting deferred until gameplay is quiet.",accepted:"Last report accepted.",failed:"Last report failed; will try again at the next hourly interval.",notice:"Reporting starts after the notice is dismissed.",idle:"Waiting to start reporting."})[actual.reportStatus]||"";analyticsToggle.disabled=false;
  if(!noticeAck)maybeShowAnalyticsNotice();
  return true;
 }catch{
  if(enabled!==null||noticeAck){analyticsToggle.checked=analyticsState?.enabled??false;analyticsToggle.disabled=false;analyticsStatus.textContent="Could not change the preference. Try again.";}
  else{analyticsStatus.textContent="Usage statistics are unavailable in this build.";}
  return false;
 }
}
async function finishAnalyticsNotice(){
 if(analyticsDismiss.disabled)return;
 analyticsDismiss.disabled=true;
 analyticsError.hidden=true;
 if(await analyticsConsent(null,true)){analyticsDismissed=true;analyticsDialog.close();}
 else{analyticsError.textContent="Could not save acknowledgement. Try again; your sharing preference is unchanged.";analyticsError.hidden=false;}
 analyticsDismiss.disabled=false;
}
analyticsDismiss.onclick=()=>void finishAnalyticsNotice();
analyticsDialog.addEventListener("cancel",event=>{
 event.preventDefault();void finishAnalyticsNotice();
});
document.addEventListener("close",()=>queueMicrotask(maybeShowAnalyticsNotice),true);
analyticsToggle.onchange=()=>void analyticsConsent(analyticsToggle.checked);
void analyticsConsent();

async function setLogin(enabled){
 if(!invoke)return;
 login.disabled=true;
 try{
  const actual=await invoke("companion_launch_at_login",{enabled});
  if(typeof actual!=="boolean")throw Error("Windows startup unavailable.");
  login.checked=actual;login.disabled=false;
 }catch(e){
  if(enabled!==null){login.checked=!enabled;login.disabled=false;say(String(e),true);}
  else loginRow.hidden=true;
 }
}
login.onchange=()=>void setLogin(login.checked);
void setLogin(null);
const masterRow=make("label","setting"),masterVolume=make("input"),masterLabel=make("span");
masterVolume.type="range";masterVolume.min=0;masterVolume.max=100;
masterVolume.value=String(comfort.volume);
masterVolume.oninput=()=>{masterLabel.textContent="Master volume · "+masterVolume.value+"%";};
masterVolume.oninput();
masterRow.append(masterLabel,masterVolume);
$("settings-general").append(masterRow);
const restoreHome=make("button","primary","Restore hidden overlays");
restoreHome.hidden=true;$("arrange").after(restoreHome);
const hideTools=make("button","","Hide overlays");
hideTools.title="Hide in-game overlays for this session. Tracking and audio continue.";
async function present(hidden,volume){
 if(!invoke||hideTools.disabled)return;
 hideTools.disabled=restoreHome.disabled=masterVolume.disabled=true;
 try{
  await invoke("companion_presentation",{hidden,volume});
  comfort.hidden=hidden;comfort.volume=volume;
  try{localStorage.setItem("mrez.masterVolume",String(volume));}catch{}
  restoreHome.hidden=!hidden;
  hideTools.textContent=hidden?"Restore overlays":"Hide overlays";
  hideTools.setAttribute("aria-pressed",String(hidden));shareComfort();
 }catch(e){say("Could not apply display or audio settings. "+String(e),true);}
 finally{
  masterVolume.value=String(comfort.volume);masterVolume.oninput();
  hideTools.disabled=restoreHome.disabled=masterVolume.disabled=false;
 }
}
masterVolume.onchange=()=>void present(comfort.hidden,Number(masterVolume.value));
hideTools.onclick=restoreHome.onclick=()=>void present(!comfort.hidden,comfort.volume);
if(invoke)void present(false,comfort.volume);
$("overlay-arrange").after(hideTools);
const accessible=make("label","setting"),reduce=make("input","switch");
reduce.type="checkbox";reduce.checked=comfort.reduceMotion;
reduce.onchange=()=>{
 comfort.reduceMotion=reduce.checked;
 try{localStorage.setItem("mrez.reduceMotion",String(reduce.checked));}catch{say("Motion preference applies for this session.",true);}
 shareComfort();
};
accessible.append(make("span","","Reduce motion in DPS Meter, Combat Pulse and Event Timers"),reduce);
const zoomRow=make("label","setting"),zoom=make("select");
zoom.id="dashboard-scale";
for(const n of [90,100,110,120])zoom.add(new Option(n+"%",String(n)));
zoom.value="100";
try{const saved=localStorage.getItem("mrez.dashboardScale");if(["90","100","110","120"].includes(saved))zoom.value=saved;}catch{}
function applyZoom(){document.documentElement.style.zoom=zoom.value==="100"?"":zoom.value+"%";}
zoom.onchange=()=>{
 applyZoom();
 try{localStorage.setItem("mrez.dashboardScale",zoom.value);}catch{say("Scale applies for this session.");}
};
applyZoom();
zoomRow.append(make("span","","Dashboard size"),zoom);
const keys=make("details","advanced"),reset=make("button","","Reset accessibility"),undo=make("button","","Undo reset");
keys.append(make("summary","","Dashboard shortcuts"),make("p","","Ctrl+K · Search settings   /   Ctrl+Shift+H · Hide or restore overlays   /   Ctrl+0 · Reset dashboard size"));
undo.hidden=true;
reset.onclick=()=>{
 const prior=[zoom.value,reduce.checked];
 zoom.value="100";zoom.onchange();reduce.checked=false;reduce.onchange();
 undo.hidden=false;
 undo.onclick=()=>{[zoom.value,reduce.checked]=prior;zoom.onchange();reduce.onchange();undo.hidden=true;reset.focus();};
};
keys.append(reset,undo);
$("settings-general").append(accessible,zoomRow,keys);
for(const [name,target] of [["Meter shortcuts","meterKeys"],["Text contrast","inkContrast"],["Accessible pace colors","accessiblePace"]]){
 const link=make("button","",name);
 link.onclick=()=>openResult({tab:"meter",name,task:"control-id:"+target});
 $("settings-general").append(link);
}
const resetAll=make("button","","Reset all Companion settings…");
resetAll.id="reset-companion";resetAll.type="button";
$("settings-general").append(resetAll);
const resetDialog=make("dialog","exit-dialog");
resetDialog.id="reset-companion-dialog";
const resetTitle=make("h2","","Restore Companion defaults?");
resetTitle.id="reset-companion-title";resetDialog.setAttribute("aria-labelledby",resetTitle.id);
const keepSettings=make("button","","Cancel"),confirmDefaults=make("button","","Reset and restart");
const resetError=make("p","statusbad");
resetError.setAttribute("role","alert");
const resetActions=make("div","actions");resetActions.append(keepSettings,confirmDefaults);
resetDialog.append(resetTitle,
 make("p","","This restarts Companion, stops current tracking and resets all assistants, overlays, positions, alerts, shortcuts and startup preferences."),
 make("p","","Fight history, saved presets and saved layouts stay available. A local copy of previous app and assistant settings is kept in the app data folder."),
 resetError,resetActions);
document.body.append(resetDialog);
resetAll.onclick=()=>{resetError.textContent="";resetDialog.showModal();keepSettings.focus();};
keepSettings.onclick=()=>resetDialog.close();
resetDialog.oncancel=e=>{if(confirmDefaults.disabled)e.preventDefault();};
confirmDefaults.onclick=async()=>{
 if(confirmDefaults.disabled)return;
 if(busy||!loaded||sessionLive&&Date.now()-sessionAt<12000){
  resetError.textContent="Wait for combat and any settings changes to finish.";return;
 }
 confirmDefaults.disabled=keepSettings.disabled=true;
 const wasEnabled=login.checked;
 try{
  if(wasEnabled)await invoke("companion_launch_at_login",{enabled:false});
  await invoke("companion_reset_defaults");
 }catch(error){
  if(wasEnabled)await setLogin(true);
  resetError.textContent="Reset could not start. "+String(error);
  confirmDefaults.disabled=keepSettings.disabled=false;
 }
};
const sessionPins=new Set();
try{
 const saved=JSON.parse(localStorage.getItem("mrez.home.pins")||"[]");
 if(Array.isArray(saved))for(const id of saved)if(specs.some(s=>s.id===id))sessionPins.add(id);
}catch{}
const examples={
 pulse:"Skill icon · 186,420! · Adaptive impact",
 meter:"Training dummy  ·  My DPS  46.2K  ·  Party  108K",
 raid:"Ludra Bingo  ·  Blue tile  ·  Row 3, column 5",
 combat:"Voice of Doom  ·  Ready     /     Timed buff  ·  12s",
 objective:"Corridor Core  ·  64% HP  ·  Seen 2s ago",
 utility:"Special  ·  PvE S+  ·  Owned item dimmed",
 cube:"Hidden Cube  ·  NE  ·  ~28 m  ·  1 key",
 timers:"Shugo Festival  ·  Starts in 18 min",
 performance:"Ping 42 ms  ·  Game FPS 120  ·  Jitter 2 ms"
};
function rankSession(active,pins){const byId=new Map(active.map(s=>[s.id,s]));return [...[...pins].filter(id=>byId.has(id)).map(id=>byId.get(id)),...active.filter(s=>!pins.has(s.id))];}
function sessionRows(){
 const active=specs.filter(s=>enabled(s.id));
 $("browse").textContent=loaded?"All assistants · "+active.length+" active":"All assistants";
 const ranked=rankSession(active,sessionPins);
 const showStart=loaded&&!enabled("dps-meter")&&!!plugin("dps-meter")&&!plugin("dps-meter").error;
 const showQuiet=quiet||active.some(s=>["timers","cube","combat"].includes(s.tab));
 // Two permanent body actions (Arrange and Browse), plus only relevant actions.
 const shown=ranked.slice(0,Math.max(1,Math.min(3,4-Number(gameState!=="connected")-Number(showStart)-Number(showQuiet))));
 if(session.dataset.ids!==shown.map(s=>s.id).join()){
  session.dataset.ids=shown.map(s=>s.id).join();
  session.replaceChildren(...shown.map(s=>{
   const row=make("button","session-row"),state=make("small","assistant-state");
   state.dataset.assistant=s.id;row.append(iconFor(s.tab),make("b","",s.name),state,make("span","","›"));
   row.onclick=()=>nav(s.tab);return row;
  }));
 }
 $("home-start").hidden=!showStart;
 $("quiet").hidden=!showQuiet;
 setText("browse","All assistants · "+active.length+" on");
 setText("session-note",!loaded?"Checking assistants…":!active.length?"No assistants running. The meter records party boss fights and dummy practice on this PC.":!enabled("dps-meter")?"DPS Meter is off. Start it here or open Combat.":sessionFight||(gameState==="connected"?"DPS Meter ready · waiting for an eligible encounter.":"DPS Meter enabled · start AION 2 to record combat."));
}
function pinControl(s){
 const b=make("button","quiet");
 const sync=()=>{b.textContent=sessionPins.has(s.id)?"Unpin from Home":"Pin to Home";b.setAttribute("aria-pressed",String(sessionPins.has(s.id)));};
 b.onclick=()=>{
  if(sessionPins.has(s.id))sessionPins.delete(s.id);
  else if([...sessionPins].filter(enabled).length>=3)return say("Three enabled assistants are pinned. Unpin one first.");
  else sessionPins.add(s.id);
  try{localStorage.setItem("mrez.home.pins",JSON.stringify([...sessionPins]))}catch{say("Home pins could not be saved.",true)}
  sync();sessionRows();updateConnectionGuide();if(!sessionPins.has(s.id))say("Home priority removed. An enabled assistant may still appear in a free slot.");
 };
 sync();return b;
}
function localReason(id){
 const report=Date.now()-(assistantReportTimes.get(id)||0)<12000?assistantReports.get(id):null;
 if(["boss-telegraph","objective-tracker","black-cloud-cards","hidden-cube-radar"].includes(id)&&(/paused|waiting for map/i.test(readiness(id,currentMap)[0])))return "";
 if(report?.startsWith("State · "))return report.slice(8);
 if(id==="dps-meter"&&sessionLive&&Date.now()-sessionAt<12000)return sessionFight;
 return "";
}
$("quiet").onclick=()=>{
 quiet=!quiet;
 for(const entry of frames.values())entry.frame.deliver("companionQuiet",quiet);
 $("quiet").setAttribute("aria-pressed",String(quiet));
 setText("quiet",quiet?"Non-raid reminders muted · Resume":"Mute non-raid reminders");
};
$("quiet").title="Mute timer notifications and sounds, radar chimes, and cooldown/buff popups and voice. Timer icons, tracker lists and raid warnings remain.";
$("browse").onclick=()=>nav("directory");
$("help-page").onclick=()=>nav("diagnostics");
$("support-tools").ontoggle=()=>$("diagnostics").classList.toggle("ux-show-technical",$("support-tools").open);
$("backup-history").onclick=()=>openResult({tab:"meter",name:"History",task:"meter-history"});
$("backup-looks").onclick=()=>openResult({tab:"meter",name:"My looks",task:"saved-looks"});
$("overlay-arrange").onclick=()=>void arrange();
for(const s of specs){
 const target={pulse:"lock",meter:"lock",raid:"lock",combat:"lock",objective:"locked",cube:"lock",timers:"lock",performance:"lock"}[s.tab];
 if(!target)continue;
 const button=make("button","",s.name);
 button.onclick=()=>openResult({tab:s.tab,name:s.name,task:"control-"+(s.tab==="raid"?"class":"id")+":"+target});
 $("overlay-locks").append(button);
}
const welcome=$("first-start");
function finishWelcome(){
 try{localStorage.setItem("mrez.workspace.uxWelcome.v1","1")}catch{}
 if(welcome.open)welcome.close();
}
welcome.addEventListener("cancel",finishWelcome);
$("first-skip").onclick=finishWelcome;
$("first-choose").onclick=()=>{finishWelcome();nav("directory")};
$("first-meter").onclick=$("home-start").onclick=async()=>{
 if(!loaded||busy||!plugin("dps-meter")||plugin("dps-meter").error){
  const msg="Meter unavailable. Try again after the assistants load.";
  if(welcome.open)setText("first-error",msg);else say(msg,true);
  return;
 }
 if(!enabled("dps-meter"))await action(async()=>{
  view=await invoke("plugin_set_enabled",{id:"dps-meter",enabled:true});
 },"Meter started.");
 if(enabled("dps-meter")){finishWelcome();nav("meter")}
 else setText("first-error","Could not start the meter. Your other assistants are unchanged.");
};

// Keep all stat controls mounted: switching pages must not reset a scenario or import.
{
 const tabs=[...$("pve-tabs").querySelectorAll('[role="tab"]')];
 const select=(button,focus=false)=>{for(const item of tabs){const active=item===button;item.setAttribute("aria-selected",String(active));item.tabIndex=active?0:-1;$(item.getAttribute("aria-controls")).hidden=!active;}if(focus)button.focus();};
 tabs.forEach((button,index)=>{button.onclick=()=>select(button);button.onkeydown=e=>{let next;if(e.key==="ArrowRight")next=(index+1)%tabs.length;else if(e.key==="ArrowLeft")next=(index+tabs.length-1)%tabs.length;else if(e.key==="Home")next=0;else if(e.key==="End")next=tabs.length-1;else return;e.preventDefault();select(tabs[next],true);};});
}
function nav(tab){
 if(tab==="objective"&&enabled("dps-meter")&&frames.get("dps-meter")&&!frames.get("dps-meter").failed){nav("meter");frames.get("dps-meter").frame.deliver("companionOpenBossSettings",true);return;}
 if(!$(tab)?.classList.contains("pane"))return;
 const target=document.querySelector(".rail [data-tab='" + pageOwner(tab) + "']");
 if(!target)return;
 // Clear the inline tracker synchronously on both re-entry and repeat navigation.
 if(tab==="meter"&&bossSettingsActive){
  bossSettingsActive=false;
  frames.get("dps-meter")?.frame.deliver("companionOpenSettings",true);
  if(activeTab==="meter")syncVisibility();
 }
 if(tab===activeTab){for(const sheet of document.querySelectorAll(".ux-side-sheet[open]"))sheet.open=false;$("workspace-content").scrollTop=0;$(tab).querySelector("h1")?.focus({preventScroll:true});return;}
 if(tab!=="meter")pendingBossTask=null;
 cancelLayoutDelete();cancelRecovery();
 for(const sheet of document.querySelectorAll(".ux-side-sheet[open],.assistant-tools[open]"))sheet.open=false;
 const main=$("workspace-content");
 scrollPositions.set(activeTab,main.scrollTop);
 activeTab=tab;pveTabEpoch++;if(tab==="pve-stat")void pveRefresh();else if(pveCurrent||pveBaseline)pveClear();syncFrames();
 try{localStorage.setItem("mrez.workspace.lastPage",tab)}catch{}
 for(const b of document.querySelectorAll(".rail nav button[data-tab]"))b.toggleAttribute("aria-current",b===target);
 for(const b of shortcuts.querySelectorAll("button")){if(b.dataset.shortcut===tab)b.setAttribute("aria-current","location");else b.removeAttribute("aria-current");}
 target.setAttribute("aria-current","page");
 for(const pane of document.querySelectorAll(".pane"))pane.hidden=pane.id!==tab;
 setText("breadcrumb",routeName(tab)||target.title);
 syncVisibility();
 main.scrollTop=scrollPositions.get(tab)||0;
 $(tab).querySelector("h1")?.focus({preventScroll:true});
 if(tab==="preferences"||tab==="diagnostics")refresh();
}
// Export only workspace controls; never include history or plugin storage.
const snapshotKey="mrez.workspace.recovery.v1";
let snapshotSignature="",snapshots=[];
function rotateWorkspace(state){
 const ids=specs.map(s=>s.id),workspace=workspaceBackup(state,ids);
 if(!workspace.assistants.length)return;
 const raw=JSON.stringify(workspace);
 if(snapshotSignature===raw)return;
 try{
  if(!snapshotSignature){
   const stored=JSON.parse(localStorage.getItem(snapshotKey)||"[]");
   snapshots=validWorkspaceSnapshots(stored,ids);
  }
  snapshots=nextWorkspaceSnapshots(snapshots,raw,ids,Date.now());
  localStorage.setItem(snapshotKey,JSON.stringify(snapshots));
  snapshotSignature=raw;
  $("backup-snapshot").replaceChildren(...snapshots.map((x,i)=>{
   const option=document.createElement("option");option.value=String(i);
   const count=JSON.parse(x.raw).assistants.length;
   option.textContent=(i?"Previous "+i:"Current")+" · "+new Date(x.at).toLocaleString()+(count<ids.length?" · "+count+"/"+ids.length+" available":"");return option;
  }));
  $("backup-snapshot").selectedIndex=Math.min(1,snapshots.length-1);
  $("backup-previous").disabled=false;
 }catch{$("backup-previous").disabled=true;backupStatus("Local snapshots unavailable. Export the configuration manually.");}
}
$("backup-previous").onclick=()=>{
 const item=snapshots[Number($("backup-snapshot").value)];if(!item)return;
 $("backup-json").value=item.raw;$("backup-inspect").click();
};
function workspaceBackup(state,ids){
 return {format:"mrez-workspace",version:1,assistants:ids.filter(id=>state.plugins?.some(p=>p.id===id&&!p.error)).map(id=>({id,enabled:!state.disabled?.includes(id),hideClosed:!!state.hideClosed?.includes(id),hideUnfocused:!!state.hideUnfocused?.includes(id),...(id==="black-cloud-cards"?{}:{hideMenus:!state.showInMenus?.includes(id)})}))};
}
// Validate historical snapshots independently from temporary live registry failures.
function validWorkspaceSnapshots(stored,ids){
 if(!Array.isArray(stored))return [];
 const known={plugins:ids.map(id=>({id}))};
 return stored.slice(0,4).filter(x=>{
  try{backupPlan(x.raw,known,ids);return Number.isSafeInteger(x.at)&&JSON.parse(x.raw).assistants.length>0;}catch{return false;}
 });
}
function nextWorkspaceSnapshots(previous,raw,ids,at){
 if(previous[0]?.raw===raw)return previous;
 const next=[{at,raw},...previous.filter(x=>x.raw!==raw)].slice(0,4);
 const complete=x=>JSON.parse(x.raw).assistants.length===ids.length;
 const lastComplete=previous.find(complete);
 // Partial observations must never rotate away the last complete recovery point.
 if(lastComplete&&!next.some(complete))next.splice(3,1,lastComplete);
 return next;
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
 overlayCheck=null;setText("overlay-check-result","");if(wantsMeterProof)void verifyMeter(null);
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
function backupRetry(needed=false){$("backup-retry").hidden=!needed;}
$("backup-retry").onclick=()=>{backupRetry();$("backup-inspect").click();};
$("backup-json").addEventListener("input",()=>{clearBackupReview();backupRetry();backupStatus("");});
$("backup-cancel").onclick=()=>{clearBackupReview();backupRetry();backupStatus("Restore cancelled.");};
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
$("backup-file").onchange=async()=>{const file=$("backup-file").files?.[0];if(!file)return;clearBackupReview();backupRetry();try{if(file.size>16384)throw Error("Backup file is too large.");$("backup-json").value=await file.text();clearBackupReview();$("backup-inspect").click();}catch(e){backupStatus(String(e.message||e));}finally{$("backup-file").value="";}};
$("backup-export").onclick=()=>{if(!loaded||busy){backupStatus("Wait for the assistant list.");return;}clearBackupReview();backupRetry();$("backup-json").value=JSON.stringify(workspaceBackup(view,specs.map(s=>s.id)),null,2);$("backup-json").focus();$("backup-json").select();backupStatus("Configuration ready. Copy the selected text to a safe place.");};
$("backup-copy").onclick=async()=>{
 const out=$("backup-json");
 if(!out.value.trim()){$("backup-export").click();if(!out.value.trim())return;}
 out.focus();out.select();
 try{await navigator.clipboard.writeText(out.value);backupStatus("Configuration copied.");}
 catch{backupStatus("Press Ctrl+C to copy the selected configuration.");}
};
$("backup-inspect").onclick=()=>{clearBackupReview();backupRetry();try{if(!loaded||busy)throw Error("Assistant list not ready.");const raw=$("backup-json").value,plan=backupPlan(raw,view,specs.map(s=>s.id));if(!plan.length){backupStatus("No changes needed.");return;}reviewedBackup={raw,signature:JSON.stringify(plan)};$("backup-changes").replaceChildren(...plan.map(op=>make("li","",specs.find(s=>s.id===op.id).name+" · "+({enabled:"Enabled",hideClosed:"Hide when game closed",hideUnfocused:"Hide when unfocused",hideMenus:"Hide in menus"}[op.key])+": "+(op.value?"On":"Off"))));setText("backup-summary",plan.length+" changes. Saved history is not modified.");$("backup-review").hidden=false;backupStatus("");}catch(e){backupStatus(String(e?.message||e));}};
$("backup-apply").onclick=async()=>{
 if(!reviewedBackup||busy||!loaded)return;
 let plan;
 try{plan=backupPlan($("backup-json").value,view,specs.map(s=>s.id));if(reviewedBackup.raw!==$("backup-json").value||reviewedBackup.signature!==JSON.stringify(plan))throw Error("Settings changed. Review the restore again.");}catch(e){clearBackupReview();backupRetry(true);backupStatus(String(e?.message||e));return;}
 clearBackupReview();backupRetry();for(const id of ["backup-apply","backup-export","backup-copy","backup-inspect","backup-json","backup-file","backup-previous","backup-retry"])$(id).disabled=true;
 try{await action(async()=>{
  try{view=await invoke("companion_workspace_restore",{changes:plan});}
  catch(error){backupRetry(true);backupStatus("Restore failed. "+String(error?.message||error));throw error;}
  backupStatus(plan.length+" changes restored.");
 },"Workspace configuration restored.");}
 finally{for(const id of ["backup-apply","backup-export","backup-copy","backup-inspect","backup-json","backup-file","backup-previous","backup-retry"])$(id).disabled=false;}
};
function switchFor(s){const b=make("input","switch");b.type="checkbox";b.checked=enabled(s.id);b.disabled=busy||!plugin(s.id)||!!plugin(s.id)?.error;b.setAttribute("role","switch");b.setAttribute("aria-label","Enable "+s.name);if(b.disabled&&!busy)b.title=status(s.id);b.addEventListener("change",()=>{const next=b.checked;action(async()=>{view=await invoke("plugin_set_enabled",{id:s.id,enabled:next})})});return b}
let pendingBossTask=null;
const inlineBoss=document.createElement("section");
inlineBoss.id="inline-boss-settings";inlineBoss.className="panel";inlineBoss.hidden=true;
$("assistant-stage").append(inlineBoss);
const bossSpec=specs.find(s=>s.id==="objective-tracker");
function updateInlineBoss(){
 const signature=JSON.stringify([enabled(bossSpec.id),busy,loaded,plugin(bossSpec.id)?.error,!!plugin(bossSpec.id)]);
 if(inlineBoss.dataset.signature===signature)return;
 inlineBoss.dataset.signature=signature;
 const row=make("label","modulehead"),description=make("span");
 description.append(make("b","","Boss HP Tracker"),make("small","assistant-state",enabled(bossSpec.id)?"Tracking enabled":"Tracking off"));
 row.append(description,switchFor(bossSpec));
 const note=make("p","muted",enabled(bossSpec.id)?"":"Enable the tracker to see its settings. This does not disable the DPS Meter.");
 note.hidden=enabled(bossSpec.id);
 inlineBoss.replaceChildren(row,note);
}
function syncVisibility(){
 const stage=$("assistant-stage");let shown=false;
 const integrated=activeTab==="meter"&&bossSettingsActive&&enabled("dps-meter")&&!frames.get("dps-meter")?.failed;
 inlineBoss.hidden=!integrated;if(integrated){updateInlineBoss();shown=true;}
 for(const [id,entry] of frames){
  const open=entry.spec.tab===activeTab||(integrated&&id==="objective-tracker");
  const active=!workspaceHidden&&!document.hidden&&open;
  entry.container.hidden=!open;shown||=open;
  if(open){
   clearTimeout(entry.unloadTimer);entry.unloadTimer=0;
  }else if(!entry.unloadTimer){
   // Settings iframes are not gameplay overlays. Retire an inactive editor
   // after a grace period; its preferences are persisted by the assistant.
   entry.unloadTimer=setTimeout(()=>{
    entry.unloadTimer=0;
    if(frames.get(id)!==entry||entry.spec.tab===activeTab||(id==="objective-tracker"&&activeTab==="meter"&&bossSettingsActive))return;
    entry.frame.destroy();entry.container.remove();frames.delete(id);
    assistantReports.delete(id);assistantReportTimes.delete(id);
   },60000);
  }
  if(entry.visible!==active){entry.visible=active;entry.frame.deliver("visible",active);}
 }
 stage.hidden=!shown;
}
window.addEventListener("message",event=>{
 const entry=frames.get("dps-meter"),iframe=entry?.container.querySelector("iframe");
 if(!iframe||event.source!==iframe.contentWindow||event.data?.type!=="mrez-boss-settings-visible")return;
 const next=event.data.visible===true;
 if(next&&activeTab!=="meter")return;
 if(next===bossSettingsActive)return;
 bossSettingsActive=next;if(next)syncFrames();syncVisibility();
 if(next&&activeTab==="meter"&&pendingBossTask){const task=pendingBossTask;pendingBossTask=null;const target=frames.get("objective-tracker");target?.container.querySelector("iframe")?.focus({preventScroll:true});target?.frame.deliver("companionTask",task);}
});
const startupRetries=new Map();
window.addEventListener("pagehide",()=>{for(const entry of frames.values()){clearTimeout(entry.retryTimer);clearTimeout(entry.unloadTimer)}},{once:true});
function syncFrames(){
 if(!invoke||!loaded||typeof window.createPluginFrame!=="function")return;
 for(const s of specs){
  const old=frames.get(s.id);
  if(!enabled(s.id)){startupRetries.delete(s.id);if(old){clearTimeout(old.retryTimer);clearTimeout(old.unloadTimer);old.frame.destroy();old.container.remove();frames.delete(s.id)}assistantReports.delete(s.id);assistantReportTimes.delete(s.id);continue}
  if(old)continue;
  const integrated=s.id==="objective-tracker"&&activeTab==="meter"&&bossSettingsActive&&enabled("dps-meter");
  if(s.tab!==activeTab&&!integrated)continue;
  const container=make("div","embedded-panel"),loading=make("p","loading","Loading assistant controls…");
  loading.setAttribute("role","status");
  container.dataset.assistant=s.id;container.hidden=s.tab!==activeTab;container.append(loading);$("assistant-stage").append(container);
  let entry;
  const fail=message=>{
   if(frames.get(s.id)!==entry||entry.failed)return;
   entry.failed=true;entry.frame.destroy();
   const recovery=make("div","panel missing-panel"),retry=make("button","","Retry loading");
   recovery.append(make("h2","","Assistant controls could not start"),make("p","",String(message)),retry);
   const restart=()=>{if(frames.get(s.id)!==entry||!enabled(s.id))return;clearTimeout(entry.retryTimer);entry.container.remove();frames.delete(s.id);syncFrames();updateConnectionGuide()};
   retry.addEventListener("click",()=>{startupRetries.delete(s.id);restart()});
   const attempts=startupRetries.get(s.id)||0;
   if(!entry.healthy&&attempts<2){startupRetries.set(s.id,attempts+1);recovery.append(make("p","","Retrying automatically…"));entry.retryTimer=setTimeout(restart,1000*(attempts+1));}
   container.replaceChildren(recovery);updateConnectionGuide();say(s.name+": "+String(message),true);
  };
  const frame=window.createPluginFrame({id:s.id,stage:container,docked:true,onReady:()=>{entry.healthy=true;startupRetries.delete(s.id);loading.remove();if(!$("notice").hidden&&$("notice").classList.contains("error")&&$("notice-text").textContent.startsWith(s.name+": ")){dismissNotice();lastNotice="";}},toast:msg=>say(msg),onFailure:fail,onStatus:message=>{if(frames.get(s.id)!==entry||entry.failed)return;const previous=assistantReports.get(s.id);const stale=Date.now()-(assistantReportTimes.get(s.id)||0)>=12000;assistantReports.set(s.id,message);assistantReportTimes.set(s.id,Date.now());if(previous!==message||stale)scheduleConnectionGuide();},onSize:(h,sectionTop)=>{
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
  frame.start().then(()=>{if(frames.get(s.id)!==entry||entry.failed)return;entry.visible=null;entry.frame.deliver("companionQuiet",quiet);entry.frame.deliver("companionComfort",comfort);if(s.id==="dps-meter"&&wantsMeterProof)entry.frame.deliver("companionReportBoss",true);syncVisibility()}).catch(e=>fail(String(e)));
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
 const state=assistantState({on:true,failed:false,connection:gameState,eligibility:readiness(id,currentMap),local:localReason(id),windowState:row,disabledLabel:status(id)});
 const hints=[];
 if(row?.visibilityMismatch)hints.push("Windows and Companion disagree about visibility. Try Recover missing overlays.");
 if(row?.outside)hints.push("A window has no display. Try Recover missing overlays.");
 if(row?.visible)hints.push("Visible at last check"+(row.locked?" · locked, so clicks go to the game.":"."));
 if(row?.closed)hints.push("Hidden while the game is closed.");
 if(row?.menu)hints.push("A game menu is hiding an overlay.");
 if(row?.focus)hints.push("Focus AION 2 to bring the overlay back.");
 if(row?.minimized)hints.push("An overlay is minimized.");
 if(!row?.visible){
  if(gameState!=="connected")hints.push("Start AION 2 and enter your character.");
  else if(readiness(id,currentMap)[1]==="neutral")hints.push(readiness(id,currentMap)[0]+".");
  if(localReason(id))hints.push(localReason(id));
  if(!row?.open)hints.push(guidance[spec.tab]);
  if(!row)hints.push("Window status unknown. Check visible overlays for actual window evidence.");
 }
 return hints[0]||state.text||"Check overlay settings and try the preview.";
}
document.addEventListener("pointerdown",event=>{
 for(const menu of document.querySelectorAll(".assistant-tools[open]"))if(!menu.contains(event.target))menu.open=false;
});
// Keep one focused configuration sheet. Existing details.open and search routes remain compatible.
for(const [id,action] of [["support-tools","View"]]){
 const sheet=$(id),summary=sheet?.querySelector(":scope > summary");
 if(!summary)continue;
 const title=summary.textContent.trim();
 sheet.classList.add("ux-side-sheet");
 const caption=make("span","ux-sheet-title",title),cta=make("span","ux-sheet-action",action);
 summary.replaceChildren(caption,cta);
 const sync=()=>{
  cta.textContent=sheet.open?"Done":action;
  summary.setAttribute("aria-label",title+" — "+cta.textContent);
  if(sheet.open)for(const other of document.querySelectorAll(".ux-side-sheet[open]"))if(other!==sheet)other.open=false;
 };
 sheet.addEventListener("toggle",sync);
 sheet.addEventListener("keydown",event=>{
  if(event.key==="Escape"&&!event.defaultPrevented&&sheet.open){event.stopPropagation();sheet.open=false;summary.focus({preventScroll:true});}
 });
 sync();
}
// Settings and overlay management use direct pages, retaining their original controls.
const workspacePageRoutes=new Map();
function makeWorkspacePages(owner,id,anchor,definitions){
 const bar=make("nav","workspace-local-tabs"),body=make("div","workspace-local-body");bar.id=id;bar.setAttribute("role","tablist");bar.setAttribute("aria-label",owner==="preferences"?"Settings sections":"Overlay sections");
 anchor.before(bar,body);
 const entries=new Map();let current;
 function select(key){
  if(!entries.has(key)||current===key)return;
  if(owner==="overlay-visibility"&&current==="positions"){cancelLayoutDelete();cancelRecovery();}
  current=key;
  for(const [name,{button,pane}] of entries){pane.hidden=name!==key;button.setAttribute("aria-selected",String(name===key));button.tabIndex=name===key?0:-1;}
 }
 for(const [key,label,nodes] of definitions){
  const button=make("button","",label),pane=make("section","workspace-local-page");button.type="button";button.id=id+"-"+key+"-tab";pane.id=id+"-"+key;
  button.setAttribute("role","tab");button.setAttribute("aria-controls",pane.id);pane.setAttribute("role","tabpanel");pane.setAttribute("aria-labelledby",button.id);
  bar.append(button);body.append(pane);pane.append(...nodes);entries.set(key,{button,pane});button.onclick=()=>select(key);
 }
 bar.addEventListener("keydown",event=>{const keys=[...entries.keys()],i=keys.indexOf(current),n=event.key==="ArrowRight"||event.key==="ArrowDown"?(i+1)%keys.length:event.key==="ArrowLeft"||event.key==="ArrowUp"?(i+keys.length-1)%keys.length:event.key==="Home"?0:event.key==="End"?keys.length-1:null;if(n===null)return;event.preventDefault();select(keys[n]);entries.get(keys[n]).button.focus();});
 select(definitions[0][0]);workspacePageRoutes.set(owner,{select,reveal(target){for(const [key,{pane}] of entries)if(pane.contains(target)){select(key);return;}}});
}
// Global notification preferences are independent of the assistant list.
function partyNotificationSettings(){
 const panel=make("section","panel");panel.id="party-notification-settings";
 panel.innerHTML=`<h2>Party &amp; Matchmaking</h2>
 <div class="setting"><div><b>Notifications</b><small>Incoming invitations and matchmaking reminders.</small></div><input id="party-notify-master" class="switch" role="switch" type="checkbox" aria-label="Enable party notifications"></div>
 <div class="setting"><b>Sound</b><input id="party-notify-sound" class="switch" role="switch" type="checkbox" aria-label="Enable notification sounds"></div>
 <div class="setting"><label for="party-notify-volume">Volume</label><div class="party-volume"><input id="party-notify-volume" type="range" min="0" max="100" step="1" aria-describedby="party-notify-volume-value"><output id="party-notify-volume-value" for="party-notify-volume">65%</output></div></div>
 <div class="setting"><label for="party-notify-interval">Repeat interval</label><select id="party-notify-interval"><option value="1">1 second</option><option value="3">3 seconds</option><option value="5">5 seconds</option></select></div>
 <div class="setting"><label for="party-notify-tone">Sound effect</label><div class="party-sound"><select id="party-notify-tone"><option value="doublePing">Double Ping</option><option value="softPop">Soft Pop</option><option value="crystalTap">Crystal Tap</option><option value="digitalChirp">Digital Chirp</option><option value="bellTick">Bell Tick</option><option value="arcadeBlip">Arcade Blip</option></select><button type="button" id="party-notify-preview">Preview sound</button></div></div>
 <div class="setting"><div><b>Overlay position</b><small>Drag the sample notification, then click its checkmark to save.</small></div><button type="button" id="party-notify-overlay-preview">Preview overlay</button></div>
 <table class="party-notify-table"><thead><tr><th>Notification</th><th>Enable</th><th>Repeat</th></tr></thead><tbody></tbody></table><p class="muted">Only the party ready check repeats by default. Other notifications repeat only when their Repeat switch is enabled.</p><p class="muted" id="party-notify-status" role="status">Loading preferences…</p>`;
 const kinds=["Party invitation","Party join request","Force invitation","Force join request","Dungeon invitation","Party ready check","Force ready check","Arena matchmaking ready","Battlefield matchmaking ready","Matchmaking cancelled"];
 let prefs=null,writing=false;
 const q=id=>panel.querySelector("#party-notify-"+id);
 const rows=kinds.map((name,i)=>{
  const tr=make("tr"),label=make("td","",name);tr.append(label);
  if(i===1){label.append(make("small","party-unverified","Party finder · leader only"))}
  if(i!==0&&i!==1&&i!==4){const msg=make("small","party-unverified","Not verified");label.append(msg)}
  const checks=["Enable","Repeat"].map(action=>{const td=make("td"),input=make("input");input.type="checkbox";input.className="switch";input.setAttribute("role","switch");input.setAttribute("aria-label",action+" "+name);td.append(input);tr.append(td);return input});
  panel.querySelector("tbody").append(tr);return checks;
 });
 const table=panel.querySelector("table");
 const groups=[["Invitations",[0,2,4]],["Join requests",[1,3]],["Ready checks",[5,6]],["Matchmaking",[7,8,9]]];
 const groupInputs=groups.map(([name,ids],index)=>{
  const wrap=make("section","notify-category"),bar=make("div","setting");
  const toggle=make("input","switch"),expand=make("button","",name);
  toggle.type="checkbox";toggle.setAttribute("aria-label","Enable "+name);
  const events=table.cloneNode(false);
  events.id="event-group-"+ids[0];events.hidden=true;
  events.append(table.tHead.cloneNode(true));
  const body=events.createTBody();
  for(const i of ids)body.append(rows[i][0].closest("tr"));
  expand.type="button";expand.setAttribute("aria-controls",events.id);
  expand.setAttribute("aria-expanded","false");
  expand.onclick=()=>{events.hidden=!events.hidden;expand.setAttribute("aria-expanded",String(!events.hidden));};
  toggle.onchange=()=>{const value=toggle.checked;void save(p=>{for(const i of ids)p.events[i].enabled=value;});};
  bar.append(expand,toggle);wrap.append(bar,events);table.before(wrap);
  const level=make("select"),footer=events.createTFoot().insertRow();
  footer.insertCell().textContent="Volume";
  const cell=footer.insertCell();cell.colSpan=2;cell.append(level);
  level.setAttribute("aria-label",name+" volume");
  level.add(new Option("Default",""));
  for(const n of [0,25,50,75,100])level.add(new Option(n?n+"%":"Mute",String(n)));
  level.onchange=()=>{
   const value=level.value===""?null:Number(level.value);
   void save(p=>{p.categoryVolumes??=[null,null,null,null];p.categoryVolumes[index]=value;});
  };
  return {name,ids,toggle,expand,index,level,footer};
 });
 const repeatRow=make("label","setting","Repeat"),repeat=make("select");
 repeat.id="party-notify-repeat";
 for(const [label,value] of [["Off","off"],["Ready checks only","ready"],["Custom","custom"]])repeat.add(new Option(label,value));
 repeat.onchange=()=>{
  if(repeat.value==="custom"){for(const {expand} of groupInputs)if(expand.getAttribute("aria-expanded")==="false")expand.click();return;}
  const ready=repeat.value==="ready";
  void save(p=>p.events.forEach((e,i)=>{e.repeat=ready&&(i===5||i===6);}));
 };
 repeatRow.append(repeat);q("interval").closest(".setting").before(repeatRow);
 table.nextElementSibling.textContent="Expand a category to change individual events. Some alerts still need in-game verification.";
 table.remove();
 function draw(){
  const busy=!prefs||writing;
  for(const e of panel.querySelectorAll("input,select,button"))e.disabled=busy;
  if(!prefs)return;
  q("master").checked=prefs.enabled;q("sound").checked=prefs.sound;q("interval").value=String(prefs.interval);q("tone").value=prefs.tone;q("volume").value=String(prefs.volume??65);q("volume-value").textContent=q("volume").value+"%";
  for(const {name,ids,toggle,expand,index,level,footer} of groupInputs){
   level.value=String(prefs.categoryVolumes?.[index]??"");
   footer.hidden=!prefs.enabled||!prefs.sound||!ids.some(i=>prefs.events[i].enabled);
   level.disabled=busy||footer.hidden;
   const count=ids.filter(i=>prefs.events[i].enabled).length;
   toggle.checked=count===ids.length;toggle.indeterminate=count>0&&count<ids.length;
   toggle.disabled=busy||!prefs.enabled;
   expand.textContent=name+" · "+count+"/"+ids.length;
  }
  repeat.disabled=busy||!prefs.enabled||!prefs.sound;
   repeatRow.hidden=!prefs.enabled||!prefs.sound;
  repeat.value=!prefs.events.some(e=>e.repeat)?"off":prefs.events.every((e,i)=>e.repeat===(i===5||i===6))?"ready":"custom";
  q("interval").closest(".setting").hidden=!prefs.enabled||!prefs.sound||!prefs.events.some(e=>e.enabled&&e.repeat);
  for(const id of ["tone","volume"])q(id).closest(".setting").hidden=!prefs.enabled||!prefs.sound;
  rows.forEach(([enable,repeat],i)=>{enable.checked=prefs.events[i].enabled;repeat.checked=prefs.events[i].repeat;enable.disabled=busy||!prefs.enabled;repeat.disabled=busy||!prefs.enabled||!enable.checked});
  for(const id of ["sound","interval","tone"])q(id).disabled=busy||!prefs.enabled;
  q("volume").disabled=busy||!prefs.enabled||!prefs.sound;q("preview").disabled=busy||!prefs.enabled||!prefs.sound||Number(prefs.volume??65)===0;
 }
 async function save(change){
  if(!prefs||writing)return;
  const next=JSON.parse(JSON.stringify(prefs));change(next);writing=true;draw();
  try{prefs=await invoke("companion_party_preferences",{prefs:next});q("status").textContent="Ready checks and matchmaking detection remain unverified. Test sounds and placement separately."}
  catch(e){q("status").textContent="Could not save preferences: "+String(e)}
  finally{writing=false;draw()}
 }
 for(const [id,key] of [["master","enabled"],["sound","sound"],["interval","interval"],["tone","tone"],["volume","volume"]])q(id).onchange=e=>{const value=e.target.type==="checkbox"?e.target.checked:(id==="interval"||id==="volume")?Number(e.target.value):e.target.value;void save(p=>p[key]=value)};
 q("volume").oninput=e=>q("volume-value").textContent=e.target.value+"%";
 rows.forEach(([e,r],i)=>{e.onchange=()=>{const v=e.checked;void save(p=>p.events[i].enabled=v)};r.onchange=()=>{const v=r.checked;void save(p=>p.events[i].repeat=v)}});
 q("overlay-preview").onclick=()=>invoke("companion_party_overlay_preview",{action:"start"}).catch(e=>q("status").textContent=String(e));
 q("preview").onclick=()=>invoke("companion_party_preview").catch(e=>q("status").textContent=String(e));
 draw();if(invoke)invoke("companion_party_preferences",{prefs:null}).then(v=>{prefs=v;q("status").textContent="Ready checks and matchmaking detection remain unverified. Test sounds and placement separately.";draw()}).catch(e=>q("status").textContent=String(e));
 return panel;
}
function flatWorkspaceSection(node){
 if(node.tagName!=="DETAILS")return;
 node.open=true;node.classList.add("workspace-flat-section");
 const summary=node.querySelector(":scope > summary");if(summary){const heading=make("h2","",summary.textContent);summary.hidden=true;summary.after(heading);}
}
function revealWorkspacePage(owner,target){workspacePageRoutes.get(owner)?.reveal(target);}
{
 const root=$("overlay-visibility"),tools=root.querySelector(".session-tools"),positions=$("layout-profiles"),visibility=$("visibility-custom").closest(".panel"),locks=$("overlay-locks").closest("details");
 $("visibility-shortcut").hidden=true;$("profiles-shortcut").hidden=true;
 for(const node of [positions,locks])flatWorkspaceSection(node);
 const layoutTools=make("div","session-tools");
 for(const [node,label] of [[positions,"Saved layouts"],[locks,"Overlay locks"]]){
  const button=make("button","",label);
  node.hidden=true;button.setAttribute("aria-expanded","false");
  button.onclick=()=>{
   node.hidden=!node.hidden;button.setAttribute("aria-expanded",String(!node.hidden));
   if(!node.hidden){node.open=true;node.scrollIntoView({block:"nearest"});}
  };
  layoutTools.append(button);
 }
 tools.after(layoutTools); const recovery=make("div","panel");recovery.id="position-recovery";recovery.hidden=true;recovery.append(make("h2","","Recover off-screen windows"),$("profile-recover"),$("recover-review"),$("profile-undo"),$("profile-status"));tools.after(recovery);visibility.querySelector("h2").textContent="Visibility rules";
 const settings=$("preferences"),legacy=settings.querySelector(".ux-settings-links"),updates=$("settings-updates"),backup=$("workspace-backup"),general=$("settings-general");
 legacy.hidden=true;flatWorkspaceSection(backup);
 const help=make("section","panel");help.append(make("h2","","Help and diagnostics"),make("p","","Check the game connection, recover off-screen overlays and access support readings."),$("help-page"));
 general.hidden=false;backup.hidden=false;makeWorkspacePages("preferences","preference-pages",legacy,[["updates","Updates",[updates]],["notifications","Notifications",[partyNotificationSettings()]],["general","General",[general]],["backup","Backup & restore",[backup]],["help","Support",[help]]]);
}
const expandedHelp=new Set();
function overlayHelp(panel,s){
 const why=make("button","","Why is my overlay missing?"),reason=make("div","overlay-help");
 why.type="button";reason.id="overlay-help-"+s.tab;reason.hidden=!expandedHelp.has(s.id);why.setAttribute("aria-controls",reason.id);why.setAttribute("aria-expanded",String(!reason.hidden));
 const copy=make("p","muted");copy.dataset.reason=s.id;copy.setAttribute("role","status");reason.append(copy);
 const add=(label,action)=>{const button=make("button","",label);button.type="button";button.onclick=action;reason.append(button);};
 add("Check again",()=>$("check-overlays").click());
 if(enabled(s.id)&&s.tab!=="utility"){
  add("Arrange overlays",()=>void arrange());
  const lockKey=({meter:"lock",timers:"lock",objective:"locked",performance:"lock",combat:"lock",cube:"lock"})[s.tab];
  if(lockKey)add("Position lock",()=>openResult({tab:s.tab,name:s.name,task:"control-id:"+lockKey}));
 }
 add("Visibility rules",()=>{nav("overlay-visibility");revealWorkspacePage("overlay-visibility",$("visibility-custom"));$("visibility").querySelector('tr[data-assistant="'+s.id+'"] input')?.focus();});
 if(s.tab!=="utility")add("Recover missing overlays",()=>$("home-recover").click());
 if(enabled(s.id))add("Overlay settings",()=>openResult({tab:s.tab,name:s.name,task:({pulse:"control-id:overlay",meter:"meter-general",combat:"control-id:overlay",raid:"focus:raid-look",objective:"control-id:overlay",timers:"focus:timer-options",cube:"control-id:radar",utility:"focus:shop-align",performance:"control-id:overlay"})[s.tab]}));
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
$("check-overlays").onclick=async()=>{const b=$("check-overlays");b.disabled=true;const map=currentMap,game=gameState,revision=epoch,contextRevision=sessionRevision;try{const rows=await readNative("companion_overlay_status");if(map!==currentMap||game!==gameState||epoch!==revision||contextRevision!==sessionRevision)throw Error("Settings or connection changed. Check again.");if(!Array.isArray(rows)||rows.length!==specs.length||new Set(rows.map(r=>r.id)).size!==specs.length||!rows.every(row=>specs.some(s=>s.id===row.id)&&Number.isInteger(row.visible)&&Number.isInteger(row.hidden)&&row.visible>=0&&row.hidden>=0))throw Error("No complete visibility result.");overlayCheck={rows,at:Date.now(),map:currentMap,game:gameState};renderOverlayCheck();const names=rows.filter(row=>row.visible>0).map(row=>specs.find(s=>s.id===row.id).name);setText("overlay-check-result",names.length?"Visible at last check: "+names.join(", ")+". Recheck after changing game focus or settings.":"No overlay windows visible at last check. Enabled assistants may be waiting for data or hidden by rules.");}catch(e){overlayCheck=null;renderOverlayCheck();setText("overlay-check-result","Could not check visibility: "+String(e.message||e));}finally{b.disabled=false;}};
// Opt-in only. Visibility must belong to the meter itself, not its details window.
let wantsMeterProof=false,proofEpoch=0;
function currentBossTarget(fight){if(!fight||fight.idle||fight.ended||fight.retained||fight.dummy||typeof fight.id!=="string"||![fight.target,fight.npc,fight.mapId].every(v=>Number.isSafeInteger(v)&&v>0))return null;return {encounter:fight.id,entity:fight.target,npc:fight.npc,map:fight.mapId};}
function meterProofMatches(proof,target,map,now,at){return !!proof&&!!target&&Number.isFinite(now)&&Number.isFinite(at)&&now>=at&&now-at<3500&&proof.encounter===target.encounter&&proof.entity===target.entity&&proof.npc===target.npc&&proof.map===target.map&&proof.map===map;}
function requestMeterProof(wanted){
 wantsMeterProof=wanted;proofEpoch++;
 frames.get("objective-tracker")?.frame.deliver("companionMeterProof",null);
 frames.get("dps-meter")?.frame.deliver("companionReportBoss",wanted);
}
window.addEventListener("message",event=>{
 if(event.data&&Object.hasOwn(event.data,"companionNextEvent")){
  const source=frames.get("event-timers")?.container.querySelector("iframe")?.contentWindow;
  if(!source||source!==event.source||!enabled("event-timers"))return;
  const v=event.data.companionNextEvent;
  const next=v&&typeof v.name==="string"&&v.name.length<=100&&Number.isFinite(v.at)&&v.at>Date.now()?{name:v.name,at:v.at}:null;
  frames.get("dps-meter")?.frame.deliver("companionNextEvent",next);
  return;
 }
 if(typeof event.data?.companionNeedsMeter!=="boolean")return;
 const source=frames.get("objective-tracker")?.container.querySelector("iframe")?.contentWindow;
 if(source&&source===event.source)requestMeterProof(event.data.companionNeedsMeter);
});
async function verifyMeter(proof){
 if(!wantsMeterProof)return;
 const revision=++proofEpoch,entry=frames.get("objective-tracker");
 if(!entry)return;
 let valid=false;
 const until=Date.now()+1800;
 if(sessionLive&&!busy&&meterProofMatches(proof,sessionTarget,currentMap,Date.now(),sessionAt)&&gameState==="connected"){
  try{
   const state=await readNative("companion_overlay_status");
   valid=state.some(x=>x.id==="dps-meter"&&x.meterVisible===true&&!x.closed);
  }catch{}
 }
 if(revision!==proofEpoch||frames.get("objective-tracker")!==entry)return;
 valid=valid&&sessionLive&&!busy&&gameState==="connected"&&meterProofMatches(proof,sessionTarget,currentMap,Date.now(),sessionAt)&&Date.now()<until;
 entry.frame.deliver("companionMeterProof",valid?{entity:proof.entity,npc:proof.npc,map:proof.map,until}:null);
}
function updateSessionContext(next){
 if(next===sessionContext)return;
 const previous=sessionContext;sessionContext=next;sessionRevision++;
 assistantReports.clear();assistantReportTimes.clear();
 overlayCheck=null;setText("overlay-check-result","");
 sessionLive=false;sessionAt=0;sessionFight="";sessionTarget=null;
 if(wantsMeterProof)void verifyMeter(null);
 // Presentation reset only; never change the meter's recording policy or archive.
 if(previous&&enabled("dps-meter"))setText("session-note","");
}
function receive(payload){
 if(payload?.plugin==="dps-meter"&&payload.event==="widget-message"&&payload.data?.name==="meter"&&payload.data?.data?.action==="boss-proof"){
  void verifyMeter(payload.data.data);return;
 }
 if(payload?.event==="companionMeter"&&enabled("dps-meter")){
  const fight=payload.data;
  sessionAt=Date.now();
  const oldTarget=sessionTarget;
  sessionLive=!!(fight&&!fight.idle&&!fight.ended&&fight.rows?.length);
  sessionTarget=sessionLive?currentBossTarget(fight):null;
  if(wantsMeterProof&&(oldTarget?.encounter!==sessionTarget?.encounter||oldTarget?.entity!==sessionTarget?.entity||oldTarget?.npc!==sessionTarget?.npc||oldTarget?.map!==sessionTarget?.map))void verifyMeter(null);
  if(fight?.rows?.length){
   const own=fight.rows.find(r=>r.own===true),dps=Number(own?.dps),seconds=Number(fight.duration)/1000;
   const result=Number.isFinite(dps)&&dps>=0?" · My DPS "+new Intl.NumberFormat("en-US",{notation:"compact",maximumFractionDigits:1}).format(dps):"";
   const duration=Number.isFinite(seconds)&&seconds>0?" · "+Math.floor(seconds/60)+":"+String(Math.floor(seconds%60)).padStart(2,"0"):"";
   const next=(sessionLive?"Live":"Last fight")+" · "+String(fight.targetName||"Encounter").slice(0,72)+result+duration;
   if(next!==sessionFight){sessionFight=next;setText("session-note",next)}
  }else if(sessionFight.startsWith("Live")){sessionFight=sessionFight.replace("Live","Last fight");setText("session-note",sessionFight)}
 }
 if(payload?.event==="companionMeterReset"||payload?.event==="game"&&payload.data?.running===false){
  sessionLive=false;sessionAt=0;sessionFight="";sessionTarget=null;if(wantsMeterProof)void verifyMeter(null);if(enabled("dps-meter"))setText("session-note","");
 }
 if(payload?.plugin){frames.get(payload.plugin)?.frame.receive(payload)}else for(const entry of frames.values())entry.frame.receive(payload)}

function render({label:focused,scope:focusScope}=controlFocus()){
 if(view&&loaded&&!busy)rotateWorkspace(view);
 const cards=$("cards"),vis=$("visibility");
 $("visibility-reset").disabled=!loaded||busy||!invoke;
 $("visibility-undo").disabled=!loaded||busy||!invoke;
 const oldCards=new Map([...cards.children].map(e=>[e.dataset.assistant,e]));
 let body=vis.querySelector("tbody");if(!body){const table=make("table","visibility-table"),head=make("thead"),headrow=make("tr");for(const label of ["Assistant","Game closed","Game unfocused","Menus open"]){const th=make("th","",label);th.scope="col";headrow.append(th)}head.append(headrow);table.append(head);body=make("tbody");table.append(body);vis.append(table)}const oldRows=new Map([...body.children].map(e=>[e.dataset.assistant,e]));
 const directorySpecs=specs.filter(s=>s.id!=="objective-tracker");
 setText("activeCount",loaded?directorySpecs.filter(s=>enabled(s.id)).length+" of "+directorySpecs.length+" enabled":"Checking…");
  if(loaded){const counts=[["Game closed",specs.filter(s=>view?.hideClosed?.includes(s.id)).length,specs.length],["Unfocused",specs.filter(s=>view?.hideUnfocused?.includes(s.id)).length,specs.length],["Menus open",specs.filter(s=>s.id!=="black-cloud-cards"&&!view?.showInMenus?.includes(s.id)).length,specs.length-1]];setText("visibility-summary",counts.map(([label,n,total])=>label+": "+(n===total?"none allowed":n===0?"all allowed":(total-n)+"/"+total+" allowed")).join(" · ")+" · Shop menus: automatic");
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
  if((previous?.dataset.signature===signature||s.id==="objective-tracker"&&page.dataset.signature===signature)&&previousRow){
   for(const control of [...(previous?.querySelectorAll("input")||[]),...page.querySelectorAll(".modulehead input")]){control.checked=enabled(s.id);control.disabled=busy||!p||!!p.error;}
   for(const [label,key,invert] of [["Game closed","hideClosed",false],["Game unfocused","hideUnfocused",false],["Menus open","showInMenus",true]]){const control=previousRow.querySelector('td[data-label="'+label+'"] input');if(control){const included=view?.[key]?.includes(s.id)??false;control.checked=invert?included:!included;control.disabled=busy||!p||!!p.error;}}
   continue;
  }
  const c=make("article","card"),top=make("div","cardtop"),name=make("div","cardname");c.dataset.assistant=s.id;c.dataset.signature=signature;
  const summary=make("small","assistant-state",status(s.id));summary.dataset.assistant=s.id;
  const windowState=make("small","overlay-window-state","");windowState.dataset.assistant=s.id;const report=make("small","assistant-report",enabled(s.id)&&assistantReports.get(s.id)?"Last assistant report: "+assistantReports.get(s.id):"");report.dataset.assistant=s.id;name.append(make("h2","",s.name),make("p","",s.desc),summary,windowState,report);
  const icon=make("div","glyph");icon.append(iconFor(s.tab));icon.setAttribute("aria-hidden","true");
  top.append(icon,name);
  const bottom=make("div","actions"),open=make("button","","Open");
  open.dataset.route=s.tab;open.setAttribute("aria-label","Open "+s.name);open.addEventListener("click",()=>nav(s.tab));const test=make("button","",s.tab==="performance"?"Preview readings":"Test / preview");test.type="button";test.disabled=!enabled(s.id);test.setAttribute("aria-label","Test "+s.name);test.onclick=()=>openResult({tab:s.tab,name:s.name,task:"preview"});bottom.append(switchFor(s),open);
  c.append(top,bottom);if(s.id!=="objective-tracker"){if(previous)previous.replaceWith(c);else cards.append(c);}else previous?.remove();
  page.dataset.signature=signature;
  const helpOpen=page.querySelector(".assistant-guide")?.open;
  page.replaceChildren();
  const heading=make("h1","",s.name);heading.tabIndex=-1;
  const back=make("button","assistant-back",s.tab==="objective"?"← Back to DPS Meter":"← Back to Assistants");back.type="button";back.setAttribute("aria-label",s.tab==="objective"?"Back to Combat":"Back to Assistants");
  back.onclick=()=>{if(s.tab==="objective"){nav("meter");frames.get("dps-meter")?.frame.deliver("companionOpenSettings",true);return;}nav("directory");const card=$("cards").querySelector('[data-assistant="'+s.id+'"]');const action=card?.querySelector('button');if(action){action.focus({preventScroll:true});card.scrollIntoView({block:"nearest"});}};
  page.append(back,heading);

  if(s.tab==="objective")page.append(make("p","page-description","Abyss-only Boss HP follows the meter size and theme. Objectives can appear above live DPS while PvP activity appears below. The independent overlay is a fallback when the meter is closed."));else if(!enabled(s.id))page.append(make("p","page-description",s.desc));
  const panel=make("div","panel compact-panel"+(s.id==="boss-telegraph"?" raid-compact-header":"")),toggle=make("label","modulehead"),info=make("span");
  const state=make("small","assistant-state",status(s.id));state.dataset.assistant=s.id;
  info.append(make("b","",enabled(s.id)?"Assistant on":"Assistant off"),state);
  toggle.append(info,switchFor(s));panel.append(toggle);
  if(p?.error)panel.append(make("p","statusbad",p.error));
  overlayHelp(panel,s);
  page.append(panel);
  if(enabled(s.id)){
   const guide=make("details","assistant-guide");guide.open=Boolean(helpOpen);
   guide.append(make("summary","","Help"),make("p","",guidance[s.tab]));
   panel.querySelector(".overlay-help").append(guide);
   const tools=make("div","context-tools assistant-direct-actions");
   tools.setAttribute("aria-label","Assistant actions");
   tools.append(pinControl(s),test);
   panel.append(tools);
  }
  if(loaded&&!p){const missing=make("div","panel missing-panel"),retry=make("button","","Refresh assistant status");missing.append(make("h2","","Assistant could not load"),make("p","","This built-in assistant is missing from the registered runtime. Check for an application update or reinstall the complete installer. Your saved preferences are not deleted."));retry.addEventListener("click",()=>{lastList=0;refresh()});missing.append(retry);page.append(missing)}else if(p&&!p.error&&!enabled(s.id)){page.append(make("div","panel off-sample","Example · "+examples[s.tab]),make("p","disabled-message","Off · Enable to use live data and saved controls."))}
  const row=make("tr"),th=make("th","",s.name);row.dataset.assistant=s.id;th.scope="row";row.append(th);
  for(const [when,label,key,invert] of [["closed","Game closed","hideClosed",false],["unfocused","Game unfocused","hideUnfocused",false],["menus","Menus open","showInMenus",true]]){
   const td=make("td");td.dataset.label=label;
   if(s.id==="black-cloud-cards"&&when==="menus"){const own=make("span","managed-note","Automatic");own.title="Shop badges manage their own visibility";td.append(own)}else if(s.id==="objective-tracker"&&when==="menus"){const own=make("span","","Follows DPS Meter");own.title="Boss HP uses the DPS Meter menu setting and combat exceptions";td.append(own)}
   else{const cb=make("input","switch");cb.type="checkbox";cb.setAttribute("role","switch");cb.setAttribute("aria-label","Allow "+s.name+" when "+label.toLowerCase());const included=view?.[key]?.includes(s.id)??false;cb.checked=invert?included:!included;cb.disabled=!p||!!p.error||busy;cb.addEventListener("change",()=>{const hide=!cb.checked;action(async()=>{view=await invoke("plugin_set_hide",{id:s.id,when,hide})})});td.append(cb)}
   row.append(td);
  }
  if(previousRow)previousRow.replaceWith(row);else body.append(row);
 }
 if(wantsMeterProof&&!enabled("objective-tracker"))requestMeterProof(false);
 if(!enabled("dps-meter")){if(wantsMeterProof)void verifyMeter(null);sessionLive=false;sessionFight="";sessionTarget=null}
 sessionRows();syncFrames();updateConnectionGuide();renderOverlayCheck();syncProfile();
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
    if(!closed&&!workspaceHidden&&!document.hidden&&!busy&&stamp===epoch){lastList=Date.now();if(!loaded||JSON.stringify(view)!==JSON.stringify(next)){view=next;loaded=true;render()}}
   }catch(e){if(!closed&&!workspaceHidden&&!document.hidden)say("Assistant list unavailable: "+String(e?.message||e),true)}
  }
  if(closed||workspaceHidden||document.hidden)return;
  try{
   const [capture,debug]=await Promise.all([readNative("get_capture_status"),readNative("debug_status")]);
   if(closed||workspaceHidden||document.hidden)return;
   const conn=$("connection"),locked=!!capture.locked&&!!debug.aion2Window;
   const connectionText=locked?"Connected":debug.aion2Window?"Waiting for game data":"Game not detected";if(conn.querySelector("span").textContent!==connectionText)conn.querySelector("span").textContent=connectionText;
   setText("character",locked?(capture.characterName||"Identifying…"):"—");
   if(gameState==="error"&&lastNotice==="trueConnection unavailable. Open Troubleshooting to reconnect.")dismissNotice();
   identityMissing=locked&&capture.identityMissingDuringCombat===true;
   gameState=locked?"connected":debug.aion2Window?"waiting":"offline";if(debug.aion2Window)$("update-reminder").hidden=true;
   const m=locked&&capture.companionMap>0?capture.companionMap:null;
   currentMap=m;updateSessionContext(connectionContext(gameState,m,capture.serverId,capture.characterName));setText("map",m==null?"—":"Map "+m);
   setText("zone",[20,21,22,23].includes(m)?"Abyss":m==null?"Unknown":[600081,600082,600083].includes(m)?"Ludra":[620021,620022].includes(m)?"Sanctuary":m>=600000?"Instance":"Field / town");
   setText("ping",locked&&Number.isFinite(debug.ping)&&debug.ping>=0?debug.ping+" ms":"—");
   $("ping").title=locked&&Number.isFinite(debug.ping)&&Number.isFinite(debug.pingAt)?"Measured "+new Date(debug.pingAt).toLocaleTimeString()+" · "+Math.max(0,Math.floor((Date.now()-debug.pingAt)/1000))+"s ago":"Waiting for a fresh game ping response";
   setText("diag-game",debug.aion2Window?"Detected":"Not detected");setText("diag-capture",locked?"Connected":debug.aion2Window?"Waiting for traffic":"Game closed");setText("diag-location",(m??"—")+" / "+(locked&&capture.serverId>0?capture.serverId:"—"));setText("diag-admin",debug.isAdmin?"Yes":"No");setText("diag-device",debug.device??"Unavailable");
   setText("details",JSON.stringify({captureLocked:locked,identityMissingDuringCombat:identityMissing,gameDetected:!!debug.aion2Window,map:m,server:locked&&capture.serverId>0?capture.serverId:null,administrator:!!debug.isAdmin,device:debug.device??null},null,2));
  }catch(e){
   if(closed||workspaceHidden||document.hidden)return;
   const enteringError=gameState!=="error";gameState="error";identityMissing=false;currentMap=null;updateSessionContext(connectionContext(gameState,null));const conn=$("connection");if(conn.querySelector("span").textContent!=="Connection unavailable")conn.querySelector("span").textContent="Connection unavailable";
   for(const [id,value] of [["character","—"],["zone","Unknown"],["map","—"],["ping","—"],["diag-game","Unavailable"],["diag-capture","Unavailable"],["diag-location","— / —"],["diag-admin","Unknown"],["diag-device","Unavailable"]])setText(id,value);
   $("ping").title="Connection unavailable";
   setText("details",JSON.stringify({error:String(e?.message||e)},null,2));if(enteringError)say("Connection unavailable. Open Troubleshooting to reconnect.",true);
  }
  updateConnectionGuide();renderOverlayCheck();
  if(activeTab==="pve-stat")await pveRefresh();
  if(closed||workspaceHidden||document.hidden)return;
  if(activeTab==="diagnostics")await readProbe();
  if(closed||workspaceHidden||document.hidden)return;
  if(activeTab==="preferences"||Date.now()-lastUpdateRead>=15000)await readUpdate();
 }finally{finishRefresh()}
}
for(const b of document.querySelectorAll(".rail nav button[data-tab]"))b.addEventListener("click",()=>nav(b.dataset.tab));

$("tray").addEventListener("click",minimize);
function minimize(){invoke?.("close_settings_window")?.catch(e=>say(String(e),true))}
$("guide-action").addEventListener("click",()=>nav("diagnostics"));
const quickDialog=$("quick-dialog"),setupDialog=$("setup-dialog"),query=$("quick-query");
const quickPages=[{tab:"pve-stat",name:"PvE Stat Check",desc:"Accuracy critical hit boss food mantra Genus stat distribution simulator (validation preview)"},{tab:"directory",name:"Assistants",desc:"Manage tools, setup and switches"},{tab:"overview",name:"Home",desc:"Overview, session and assistant status"},...specs,{tab:"overlay-visibility",name:"Overlay Visibility",desc:"Hide overlay Alt+Tab menus unfocused game closed",task:"visibility"},{tab:"preferences",name:"Settings",desc:"Preferences, updates and background operation"},{tab:"diagnostics",name:"Troubleshooting",desc:"Diagnostics, connection and support"},
 {tab:"meter",name:"DPS tracking and training dummy",desc:"party self nearby target boss all pve practice",task:"meter-tracking"},
 {tab:"meter",name:"DPS display after combat",desc:"visibility lock click through after combat",task:"meter-general"},
 {tab:"meter",name:"Quick text size",desc:"DPS Meter font all sizes",task:"control-id:quick-text-size"},
 {tab:"meter",name:"Change DPS font color bar opacity",desc:"visual appearance brightness text size theme",task:"meter-appearance"},
 {tab:"raid",name:"Change raid voice and warnings",desc:"sound audio bingo mechanics callout",task:"focus:raid-voice"},
 {tab:"combat",name:"Create combo",desc:"combo burst readiness conditions skill buff",task:"control-id:combo-new"},
 {tab:"combat",name:"Add skill or buff",desc:"select skill cooldown timer popup voice alert early",task:"focus:cooldown"},
 
 {tab:"meter",name:"DPS History",desc:"saved encounters clears wipes dummy reports comparison",task:"meter-history"},
 {tab:"meter",name:"Training dummy",desc:"practice countdown timed trial damage and skills",task:"meter-live"},
 {tab:"raid",name:"Test raid warning",desc:"preview callout voice text",task:"preview"},
 {tab:"objective",name:"Test boss HP overlay",desc:"preview objective boss health",task:"preview"},
 {tab:"cube",name:"Test cube radar",desc:"preview cube keys chime",task:"preview"},
 {tab:"timers",name:"Test event reminder",desc:"preview timer sound",task:"preview"},
 {"tab":"meter","name":"DPS display columns and averaging","desc":"CP party damage current DPS percent ping FPS","task":"meter-combat"},
 {"tab":"meter","name":"DPS saved appearance presets","desc":"custom profiles import export JSON themes","task":"saved-looks"},
 {"tab":"raid","name":"Raid voice, volume and speed","desc":"audio offline yandere demon lord","task":"focus:raid-voice"},
 {"tab":"raid","name":"Raid overlay appearance","desc":"callout size color text lock contrast","task":"focus:raid-look"},
 {"tab":"combat","name":"Cooldown alert configuration","desc":"skill cooldown timer list tiles popup sound","task":"focus:cooldown"},
 {"tab":"combat","name":"Buff alert configuration","desc":"buff expiry selection tracked effect voice early","task":"focus:buffs"},
 {"tab":"objective","name":"Automatic boss tracking","desc":"objective types scope auto nearby HP","task":"focus:boss-auto"},
 {"tab":"objective","name":"Boss HP overlay layout","desc":"opacity size compact detailed lock","task":"focus:boss-layout"},
 {"tab":"utility","name":"Black Cloud troubleshooting","desc":"card layout calibration purchase align automatic detection","task":"focus:shop-align"},
 {"tab":"utility","name":"Shop visibility and filter","desc":"owned skin dim recommendations automatic badges","task":"focus:shop-filter"},
 {"tab":"cube","name":"Radar detection and keys","desc":"cube keys inventory sound volume","task":"focus:cube-detect"},
 {"tab":"cube","name":"Radar appearance","desc":"compact radar size lock opacity","task":"focus:cube-look"},
 {"tab":"timers","name":"Event reminders and server settings","desc":"pin sound chime lead minutes community manual server","task":"focus:timer-options"},
 {"tab":"performance","name":"Performance recording and overlay","desc":"FPS sample daily stats ping lock administrator","task":"focus:perf-record"},
 {tab:"meter",name:"Crop standby photo",desc:"image background card",task:"meter-standby"},
 {tab:"meter",name:"Now Playing",desc:"Spotify Spicetify Pear Desktop YouTube Music YTM music player",task:"control-id:nowPlaying"},
 {tab:"meter",name:"Appearance presets",desc:"Visual Studio meter bars",task:"meter-appearance"},
 {tab:"performance",name:"Export daily CSV",desc:"ping FPS history",task:"csv"},
 {tab:"preferences",name:"Overlay recovery",desc:"missing off-screen windows",task:"recovery"},
 ...specs.map(s=>({tab:s.tab,name:s.name+" · Modified settings",desc:"Compare changed settings with defaults",task:"changes"}))
];
function openResult(s){
 nav(["layout","recovery"].includes(s.task)?"overlay-visibility":s.tab);
 if(!s.task)return;
 if(s.task==="visibility"){revealWorkspacePage("overlay-visibility",$("visibility-profile"));$("visibility-profile").focus({preventScroll:true});return;}
 if(s.task==="recovery"){nav("overlay-visibility");$("position-recovery").hidden=false;$("profile-recover").focus({preventScroll:true});$("position-recovery").scrollIntoView({block:"start"});return;}
 if(s.task==="backup"||s.tab==="preferences"){
  const panel=$(s.task==="backup"?"workspace-backup":"layout-profiles");if(panel.id==="layout-profiles")nav("overlay-visibility");revealWorkspacePage(panel.id==="layout-profiles"?"overlay-visibility":"preferences",panel);
  panel.hidden=false;panel.open=true;
  const heading=s.task==="recovery"?$("profile-recover"):panel.querySelector("h2,summary:not([hidden])");if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});}
  panel.scrollIntoView({block:"start"});
  return;
 }
 const entry=frames.get(specs.find(x=>x.tab===s.tab)?.id);
 if(!entry||entry.failed){
  const toggle=s.tab==="objective"&&activeTab==="meter"?inlineBoss.querySelector("input"):$(s.tab).querySelector(".modulehead input");
  if(toggle&&!toggle.disabled)toggle.focus();
  say("Enable or retry this assistant to use "+s.name+".",true);return;
 }
 // Hand focus to the sandbox while the user's search action is still active.
 const panel=entry.container.querySelector("iframe");
 if(s.tab==="objective"&&activeTab==="meter"&&!bossSettingsActive){
  // Wait for the meter tab acknowledgement before scrolling to the isolated controls.
  pendingBossTask=s.task;return;
 }
 panel?.scrollIntoView({block:"start",behavior:"instant"});
 panel?.focus({preventScroll:true});
 entry.frame.deliver("companionTask",s.task);
}
const staticSettingsIndex=[];
let quickIndex=0;
function drawQuick(){
 const q=query.value.trim().toLowerCase(),matches=s=>q.split(/\s+/).every(word=>(s.name+" "+s.desc).toLowerCase().includes(word)),groups=quickPages.filter(matches),individual=q.length>=2?staticSettingsIndex.filter(matches):[],exact=s=>s.name.toLowerCase().endsWith(" · "+q),candidates=[...individual.filter(exact),...groups,...individual.filter(s=>!exact(s))],seen=new Set(),items=candidates.filter(s=>{const key=s.tab+":"+(s.task||"page");if(seen.has(key))return false;seen.add(key);return true;}).slice(0,60);
 const results=$("quick-results");results.replaceChildren();results.scrollTop=0;quickIndex=Math.max(0,Math.min(quickIndex,items.length-1));
 for(const [i,s] of items.entries()){const b=make("button","quick-result");b.type="button";b.id="quick-option-"+i;b.tabIndex=-1;b.setAttribute("role","option");b.setAttribute("aria-selected",String(i===quickIndex));b.classList.toggle("selected",i===quickIndex);b.append(iconFor(s.tab),make("span","",s.name));if(s.desc)b.title=s.desc;b.onclick=()=>{quickDialog.close();openResult(s)};results.append(b);}
 setText("quick-count",items.length+" results"+(groups.length+individual.length>items.length?" · refine your search for more":""));
 if(items.length)query.setAttribute("aria-activedescendant","quick-option-"+quickIndex);
 else query.removeAttribute("aria-activedescendant");
 if(!items.length)results.append(make("p","muted","No matching setting or page. Try a shorter keyword."));
}
function openQuick(){if(welcome.open||quickDialog.open||setupDialog.open||$("exit-dialog").open)return;quickIndex=0;query.value="";drawQuick();quickDialog.showModal();query.focus();}
window.addEventListener("message",event=>{
 if(event.data==="companion:rolling-window"&&activeTab==="performance"&&event.source===frames.get("performance-monitor")?.container.querySelector("iframe")?.contentWindow){
  openResult({tab:"meter",task:"control-id:performanceWindow",name:"Rolling average"});return;
 }
 if(event.data!=="companion:quick-navigation")return;
 const current=document.querySelector(".embedded-panel:not([hidden]) iframe");
 if(current&&document.activeElement===current&&event.source===current.contentWindow)openQuick();
});
$("quick-open").onclick=openQuick;$("quick-close").onclick=()=>quickDialog.close();
query.addEventListener("input",()=>{quickIndex=0;drawQuick()});
query.addEventListener("keydown",e=>{if(e.key==="Escape"){e.preventDefault();quickDialog.close();return;}const buttons=[...$("quick-results").querySelectorAll("button")];if(!buttons.length)return;if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();quickIndex=(quickIndex+(e.key==="ArrowDown"?1:-1)+buttons.length)%buttons.length;drawQuick();$("quick-results").querySelector(".selected")?.scrollIntoView({block:"nearest"});}else if(e.key==="Enter"){e.preventDefault();buttons[quickIndex]?.click();}});
document.addEventListener("keydown",e=>{
 const items=[...document.querySelectorAll(".rail nav button")].filter(node=>!node.disabled&&!node.hidden&&node.getClientRects().length);
 const i=items.indexOf(e.target);
 if(i<0||!["ArrowDown","ArrowUp","Home","End"].includes(e.key))return;
 e.preventDefault();items[e.key==="Home"?0:e.key==="End"?items.length-1:(i+(e.key==="ArrowDown"?1:-1)+items.length)%items.length].focus();
});
document.addEventListener("keydown",e=>{
 if(e.defaultPrevented||!e.ctrlKey||e.altKey||e.repeat||document.querySelector("dialog[open]")||
    e.target?.closest?.("input,textarea,select,[contenteditable]"))return;
 if(e.shiftKey&&e.key.toLowerCase()==="h"){e.preventDefault();hideTools.click();}
 if(!e.shiftKey&&e.key==="0"){e.preventDefault();zoom.value="100";zoom.onchange();}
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
$("setup-diagnostics").onclick=()=>{setupDialog.close();nav("diagnostics")};$("setup-assistants").onclick=()=>{setupDialog.close();nav("directory");$("cards").scrollIntoView({block:"start"})};
$("visibility-shortcut").onclick=$("visibility-preferences-shortcut").onclick=()=>{nav("overlay-visibility");revealWorkspacePage("overlay-visibility",$("visibility-profile"));$("visibility-profile").focus();$("visibility-profile").scrollIntoView({block:"center"})};
const visibilityDefaults={"hideClosed":["cleric-helper","combat-pulse","dps-meter","boss-telegraph","heal-alert","objective-tracker","black-cloud-cards","hidden-cube-radar","event-timers","performance-monitor"],"hideUnfocused":["cleric-helper","combat-pulse","dps-meter","boss-telegraph","heal-alert","objective-tracker","black-cloud-cards","hidden-cube-radar","performance-monitor"],"showInMenus":["objective-tracker","hidden-cube-radar","event-timers","black-cloud-cards"]};
let visibilityUndo=null;
let setupProfileReview=null;
$("setup-profile").onchange=()=>{setupProfileReview=null;setText("setup-profile-note","Only assistant on/off choices change. Your history and settings stay saved.");};
const uxProfiles={recommended:["dps-meter","boss-telegraph","objective-tracker","event-timers","performance-monitor"],meter:["dps-meter","objective-tracker"],raid:["dps-meter","boss-telegraph","heal-alert","objective-tracker","performance-monitor"],world:["black-cloud-cards","hidden-cube-radar","event-timers","performance-monitor"]};
$("setup-apply").onclick=()=>{if(!loaded||busy)return say("Wait for assistants to finish loading.");const ids=uxProfiles[$("setup-profile").value];if(!ids)return setText("setup-profile-note","Current choices kept.");const plan=workspaceBackup(view,specs.map(s=>s.id)).assistants.flatMap(s=>s.enabled===ids.includes(s.id)?[]:[{id:s.id,key:"enabled",previous:s.enabled,value:ids.includes(s.id)}]);if(!plan.length)return setText("setup-profile-note","Your assistants already match this setup.");const signature=JSON.stringify(plan);if(setupProfileReview!==signature){setupProfileReview=signature;setText("setup-profile-note","Review: "+plan.map(c=>specs.find(x=>x.id===c.id).name+" → "+(c.value?"On":"Off")).join(" · ")+". Click Apply setup again to confirm. Turning off stops live tracking; history and preferences are kept.");return;}setupProfileReview=null;void action(async()=>{try{view=await invoke("companion_workspace_restore",{changes:plan});}
 catch(e){setText("setup-profile-note","Setup failed. "+String(e?.message||e));throw e;}
 setText("setup-profile-note","Setup applied. "+(ids.includes("heal-alert")?"Choose tracked skills or combos under Combat Tracker. ":ids.includes("black-cloud-cards")?"Align your cards in Black Cloud Shop. ":"Go to DPS Meter to choose combat tracking. "));},"Assistant setup applied.");};
$("visibility-apply").onclick=()=>{if(!loaded||busy)return say("Wait for assistants to finish loading.");const key=$("visibility-profile").value,ids=specs.map(s=>s.id);if(key==="custom"){revealWorkspacePage("overlay-visibility",$("visibility-custom"));return;}const target=profileTarget(key);const plan=visibilityPlan(target);if(!plan.length)return say("Visibility already matches.");void action(async()=>{view=await invoke("companion_workspace_restore",{changes:plan});visibilityUndo=plan.map(c=>({...c,previous:c.value,value:c.previous}));$("visibility-undo").hidden=false;},"Visibility preset applied.");};
for(const id of ["home-recover","diag-recover"])$(id).onclick=()=>{nav("overlay-visibility");revealWorkspacePage("overlay-visibility",$("layout-profiles"));$("position-recovery").hidden=false;$("profile-recover").focus();profileMessage("Recover repositions off-screen windows. Saved positions stay intact.");};
$("diag-technical").onclick=()=>{const on=$("diag-technical").getAttribute("aria-expanded")!=="true";$("diag-technical").setAttribute("aria-expanded",String(on));$("diag-technical").textContent=on?"Hide technical readings":"Show technical readings";$("diagnostics").classList.toggle("ux-show-technical",on);};
function profileTarget(key){
 const ids=specs.map(s=>s.id);
 return key==="smart"?visibilityDefaults:key==="game"?{hideClosed:ids,hideUnfocused:ids,showInMenus:["black-cloud-cards"]}:{hideClosed:ids,hideUnfocused:[],showInMenus:ids};
}
function syncProfile(){
 if(!loaded)return;
 const picker=$("visibility-profile");
 picker.value=Array.from(picker.options).find(o=>o.value!=="custom"&&!visibilityPlan(profileTarget(o.value)).length)?.value||"custom";
 setText("visibility-review","");
}
$("visibility-profile").onchange=()=>{
 const key=$("visibility-profile").value;
 if(!loaded||key==="custom"){setText("visibility-review","");return}
 const changes=visibilityPlan(profileTarget(key));
 const names=[...new Set(changes.map(c=>specs.find(s=>s.id===c.id)?.name))];
 setText("visibility-review",changes.length+" rule changes · "+names.join(", "));
};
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
let profileTicket=0;
const displayRequests=new Map();
window.addEventListener("message",event=>{
 const ticket=event.data?.companionDisplayReply;
 if(!Number.isSafeInteger(ticket))return;
 const pending=displayRequests.get(ticket);
 if(!pending||pending.source!==event.source)return;
 pending.finish(event.data.values);
});
function displayRequest(entry,layout,patch){
 return new Promise(resolve=>{
  const source=entry.container.querySelector("iframe")?.contentWindow;
  if(!source||entry.failed)return resolve(null);
  const ticket=++profileTicket;
  const finish=data=>{
   clearTimeout(timer);displayRequests.delete(ticket);
   resolve(data&&typeof data==="object"&&!Array.isArray(data)?data:null);
  };
  const timer=setTimeout(()=>finish(null),1500);
  displayRequests.set(ticket,{source,finish});
  entry.frame.deliver("companionDisplayProfile",{ticket,layout,patch});
 });
}
async function displaySnapshot(positions,patch){
 const results=[];
 await Promise.all([...frames].map(async ([id,entry])=>{
  if(positions&&!positions.some(p=>p.label.startsWith("pw_"+id+"_")))return;
  if(patch&&(!Object.hasOwn(patch,id)||!patch[id]||typeof patch[id]!=="object"))return;
  const values=await displayRequest(entry,!!positions,patch?.[id]);
  if(patch&&values)for(const key of Object.keys(values))if(!Object.hasOwn(patch[id],key))delete values[key];
  if(values&&Object.keys(values).length)results.push([id,values]);
 }));
 return Object.fromEntries(results);
}
const extraLayout=make("label","setting"),withSize=make("input","switch");
withSize.type="checkbox";
extraLayout.append(make("span","","Include available size and lock controls"),withSize);
$("profile-save").parentElement.before(extraLayout);
let undoGeometry=null;
const transferBox=make("details","advanced");
transferBox.classList.add("display-transfer");
const transferMessage=make("p","muted","Copy display settings from enabled assistants. Excludes tracking, private data and calibration.");
transferMessage.setAttribute("role","status");
const exportDisplay=make("button","","Copy display settings"),reviewDisplay=make("button","","Review import");
const applyDisplay=make("button","primary","Apply reviewed display settings"),revertDisplay=make("button","","Undo import");
const transferText=make("textarea");transferText.setAttribute("aria-label","Display settings JSON");transferText.rows=4;transferText.maxLength=32768;
let reviewed=null,previousDisplay=null;
applyDisplay.hidden=revertDisplay.hidden=true;
transferBox.append(make("summary","","Transfer display settings"),transferMessage,exportDisplay,transferText,reviewDisplay,applyDisplay,revertDisplay);
$("workspace-backup").append(transferBox);
function clearDisplayReview(){reviewed=null;applyDisplay.hidden=true;}
transferText.oninput=clearDisplayReview;
exportDisplay.onclick=async()=>{
 clearDisplayReview();
 const data=await displaySnapshot();
 if(!Object.keys(data).length){transferMessage.textContent="No supported assistants are active.";return;}
 transferText.value=JSON.stringify({format:"mrez-display-v1",data});
 try{await navigator.clipboard.writeText(transferText.value);transferMessage.textContent="Copied display settings. Paste them into this section on the other PC.";}
 catch{transferText.select();transferMessage.textContent="Press Ctrl+C to copy the selected settings.";}
};
reviewDisplay.onclick=async()=>{
 clearDisplayReview();
 const raw=transferText.value;
 try{
  const {format,data}=JSON.parse(raw);
  if(format!=="mrez-display-v1"||!data||typeof data!=="object"||Array.isArray(data))throw Error();
  const current=await displaySnapshot();
  if(transferText.value!==raw)return;
  const patch={},changes=[];
  for(const [id,values] of Object.entries(current)){
   if(!Object.hasOwn(data,id))continue;
   for(const [key,previous] of Object.entries(values)){
    const next=data[id]?.[key];
    if(typeof previous!==typeof next||previous===next||String(next).length>80)continue;
    (patch[id]??={})[key]=next;
    changes.push((specs.find(s=>s.id===id)?.name||id)+" · "+key+" "+previous+" → "+next);
   }
  }
  if(!changes.length){transferMessage.textContent="No matching changes. Enable the relevant assistant first.";return;}
  reviewed={raw,patch};applyDisplay.hidden=false;
  transferMessage.textContent=changes.join("\n");
 }catch{transferMessage.textContent="Paste a valid Companion display export.";}
};
applyDisplay.onclick=async()=>{
 if(!reviewed||reviewed.raw!==transferText.value)return;
 const {patch}=reviewed;clearDisplayReview();
 previousDisplay=await displaySnapshot(null,patch);
 revertDisplay.hidden=!Object.keys(previousDisplay).length;
 transferMessage.textContent="Sent supported values to active assistants. Check each assistant for save errors. Unsupported options stay unchanged.";
};
revertDisplay.onclick=async()=>{
 if(!previousDisplay)return;
 revertDisplay.hidden=true;
 const restore=previousDisplay;previousDisplay=null;
 await displaySnapshot(null,restore);
 transferMessage.textContent="Sent previous display values to active assistants.";
};
const layoutProfileKey="mrez.workspace.layouts.v1";
const layoutLabels=new Set(["pw_dps-meter_meter","pw_boss-telegraph_callout","pw_boss-telegraph_bingo","pw_heal-alert_cooldowns","pw_heal-alert_buffs","pw_heal-alert_combos","pw_heal-alert_combo-1","pw_heal-alert_combo-2","pw_heal-alert_combo-3","pw_heal-alert_combo-4","pw_heal-alert_combo-5","pw_heal-alert_combo-6","pw_heal-alert_combo-7","pw_heal-alert_combo-8","pw_heal-alert_combo-9","pw_heal-alert_combo-10","pw_heal-alert_combo-11","pw_heal-alert_combo-12","pw_heal-alert_combo-13","pw_heal-alert_combo-14","pw_heal-alert_combo-15","pw_heal-alert_combo-16","pw_objective-tracker_tracked-objectives","pw_hidden-cube-radar_radar","pw_hidden-cube-radar_navigation","pw_event-timers_event-timers","pw_performance-monitor_performance","pw_combat-pulse_floater","pw_combat-pulse_party-pulse","pw_cleric-helper_party"]);
function validPositions(rows){
 return Array.isArray(rows)&&rows.length>=1&&rows.length<=layoutLabels.size&&new Set(rows.map(r=>r?.label)).size===rows.length&&rows.every(r=>layoutLabels.has(r?.label)&&Number.isInteger(r.x)&&Number.isInteger(r.y)&&Math.abs(r.x)<1000000&&Math.abs(r.y)<1000000&&(
  r.anchor===undefined||r.anchor!==null&&typeof r.anchor.monitor==="string"&&new TextEncoder().encode(r.anchor.monitor).length<=256&&
  [r.anchor.x,r.anchor.y].every(value=>Number.isInteger(value)&&value>=0&&value<=10000)
 ));
}
function remainingPositionUndo(before,result){
 const missing=[...(result?.skippedLabels||[]),...(result?.failedLabels||[])];
 const labels=new Set(missing),known=new Set(before.map(p=>p.label));
 // An incomplete or inconsistent response must not discard the recovery point.
 if(!Number.isInteger(result?.moved)||!Number.isInteger(result?.skipped)||!Number.isInteger(result?.failed)||result.moved<0||result.skipped<0||result.failed<0||
    missing.length!==labels.size||missing.length!==result.skipped+result.failed||result.moved+missing.length!==before.length||missing.some(id=>!known.has(id)))return before;
 return before.filter(p=>labels.has(p.label));
}
function safeProfiles(raw){
 try{const data=JSON.parse(raw||"[]");if(!Array.isArray(data))return [];const names=new Set();return data.filter(p=>{if(typeof p?.name!=="string"||!p.name.trim()||p.name.length>32||names.has(p.name)||!validPositions(p.positions))return false;names.add(p.name);return true;}).slice(0,8);}catch{return [];}
}
let profiles=[];try{profiles=safeProfiles(localStorage.getItem(layoutProfileKey))}catch{}
let profileBusy=false;
function selectedLayout(){const index=$("profile-select").value;return index===""?null:profiles[Number(index)]||null;}
const overlayNames=["DPS Meter","Raid callout","Ludra Bingo","Cooldowns","Buffs","Combos","Combo 1","Combo 2","Combo 3","Combo 4","Combo 5","Combo 6","Combo 7","Combo 8","Combo 9","Combo 10","Combo 11","Combo 12","Combo 13","Combo 14","Combo 15","Combo 16","Objectives","Cube radar","Cube compass","Event timers","Performance","Combat Pulse","Party highlights","Cleric Helper"];
const labelNames=new Map([...layoutLabels].map((key,i)=>[key,overlayNames[i]]));
let pendingLayoutDelete=null,pendingRecovery=null,positionUndo=null;
function cancelRecovery(){pendingRecovery=null;$("recover-review").hidden=true;}
function cancelLayoutDelete(){pendingLayoutDelete=null;$("profile-review").hidden=true;}
function profileControls(selected=""){
 cancelLayoutDelete();
 const select=$("profile-select");select.replaceChildren(new Option("Choose saved layout",""),...profiles.map((p,i)=>new Option(p.name+" · "+p.positions.length+" overlays",String(i))));select.value=selected;
 const saved=selectedLayout()?.positions.map(p=>labelNames.get(p.label))||[];
 const hidden=overlayNames.filter(name=>!saved.includes(name));
 setText("profile-items",saved.length?"Saved · "+saved.join(", ")+(hidden.length?". Outside profile · "+hidden.join(", "):"")+". Only visible windows move.":"Shop badges follow shop calibration. Hidden windows are skipped when saving.");
 for(const id of ["profile-save","profile-recover","profile-select","profile-undo"])$(id).disabled=profileBusy;
 $("profile-undo").hidden=!positionUndo;
 for(const id of ["profile-apply","profile-update","profile-delete"])$(id).disabled=profileBusy||!selectedLayout();
}
function persistProfiles(next){localStorage.setItem(layoutProfileKey,JSON.stringify(next));profiles=next;}
function profileMessage(s){setText("profile-status",s);}
async function layoutAction(fn){
 if(profileBusy)return;profileBusy=true;const old=$("profile-select").value;profileControls(old);
 try{await fn();}catch(e){profileMessage(String(e?.message||e));}
 finally{profileBusy=false;profileControls($("profile-select").value);}
}
$("profile-select").onchange=()=>{const p=selectedLayout();if(p)$("profile-name").value=p.name;withSize.checked=!!p?.geometry;profileControls($("profile-select").value);};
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
 const geometry=withSize.checked?await displaySnapshot(positions):undefined;
 persistProfiles([...profiles,{name,positions,geometry}]);profileControls(String(profiles.length-1));profileMessage(name+" saved · "+positions.length+" overlay positions.");
});
$("profile-update").onclick=()=>void layoutAction(async()=>{
 const selected=selectedLayout();
 if(!selected)return;
 const current=await visiblePositions();
 const positions=new Map(selected.positions.map(pos=>[pos.label,pos]));
 for(const pos of current)positions.set(pos.label,pos);
 const geometry=withSize.checked?{...selected.geometry,...await displaySnapshot(current)}:undefined;
 persistProfiles(profiles.map(profile=>profile===selected?{...profile,geometry,positions:[...positions.values()]}:profile));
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
$("layout-profiles").addEventListener("toggle",()=>{if(!$("layout-profiles").open){cancelLayoutDelete();cancelRecovery();}});
$("profile-apply").onclick=()=>void layoutAction(async()=>{const p=selectedLayout();if(!p)return;const before=(await visiblePositions()).filter(row=>p.positions.some(saved=>saved.label===row.label));const r=await invoke("companion_layout_apply",{positions:p.positions});if(r.moved>0&&before.length){
 positionUndo=before;
 const moved=before.filter(row=>![...(r.failedLabels||[]),...(r.skippedLabels||[])].includes(row.label));
 undoGeometry=p.geometry&&withSize.checked?await displaySnapshot(moved,p.geometry):null;
 }const names=labels=>labels?.length?" ("+labels.map(id=>labelNames.get(id)||id).join(", ")+")":"";
 profileMessage("Applied "+r.moved+" · not visible "+r.skipped+names(r.skippedLabels)+" · failed "+r.failed+names(r.failedLabels)+"."+(r.skipped?" Show those overlays and apply again.":""));});
$("profile-recover").onclick=()=>void layoutAction(async()=>{cancelRecovery();const rows=await visiblePositions();pendingRecovery=rows;setText("recover-preview","Check "+rows.map(r=>labelNames.get(r.label)||r.label).join(", ")+". Only these eligible visible windows can be moved. Shop calibration and saved profiles stay unchanged.");$("recover-review").hidden=false;$("recover-confirm").focus();});
$("recover-cancel").onclick=()=>{cancelRecovery();profileMessage("Recovery cancelled. No windows moved.");$("profile-recover").focus();};
$("recover-confirm").onclick=()=>void layoutAction(async()=>{const before=pendingRecovery;if(!before)return;cancelRecovery();const current=await visiblePositions();if(JSON.stringify(before)!==JSON.stringify(current))throw Error("Visible windows or positions changed. Review recovery again.");const r=await invoke("companion_layout_recover",{reviewed:before});if(r.moved>0){undoGeometry=null;positionUndo=before;}profileMessage("Checked "+r.moved+" visible overlays · failed "+r.failed+". Hidden overlays recover when reopened. Undo restores previous positions within available displays.");});
$("profile-undo").onclick=()=>void layoutAction(async()=>{if(!positionUndo)return;const before=positionUndo;const r=await invoke("companion_layout_apply",{positions:before});const remaining=remainingPositionUndo(before,r);
 if(undoGeometry&&r.moved>0)await displaySnapshot(before.filter(row=>!remaining.includes(row)),undoGeometry);
 if(!remaining.length)undoGeometry=null;
 positionUndo=remaining.length?remaining:null;profileMessage("Restored "+r.moved+" positions within available displays · not visible "+r.skipped+" · failed "+r.failed+"."+(remaining.length?" Undo remains available for "+remaining.length+" unresolved windows.":""));});
for(const b of document.querySelectorAll("[data-settings-jump]"))b.onclick=()=>{const panel=$(b.dataset.settingsJump);revealWorkspacePage("preferences",panel);if(panel.tagName==="DETAILS")panel.open=true;const heading=panel.querySelector("h2,summary");heading.tabIndex=-1;heading.focus({preventScroll:true});panel.scrollIntoView({block:"start"});};
$("profiles-shortcut").onclick=()=>{nav("overlay-visibility");$("overlay-arrange").focus();};
profileControls();
let arranging=false,layoutEpoch=0;
async function arrange(){if(comfort.hidden){say("Restore hidden overlays before arranging them.");return;}if(arranging)return;arranging=true;$("arrange").disabled=true;$("setup-arrange").disabled=true;const stamp=++layoutEpoch;
 try{if(!invoke)throw Error("Companion engine is unavailable.");await invoke("layout_edit_start");if(stamp===layoutEpoch){setText("layout-state","Move your recently used overlays, then choose Done or Cancel on the floating toolbar.");$("layout-state").hidden=false;}}
 catch(e){say("Unable to arrange overlays: "+String(e?.message||e),true)}
 finally{arranging=false;$("arrange").disabled=false;$("setup-arrange").disabled=false}}
$("arrange").onclick=()=>void arrange();$("setup-arrange").onclick=()=>{setupDialog.close();void arrange()};
const exitDialog=$("exit-dialog");
let exitBusy=false;
function setExitBusy(value){exitBusy=value;for(const id of ["exit-cancel","exit-tray","exit-confirm"])$(id).disabled=value;}
function openExit(){if(exitBusy||exitDialog.open)return;$("exit-error").hidden=true;$("exit-error").textContent="";setText("exit-copy",sessionLive?"A fight may be active. Quitting stops live tracking immediately.":enabled("dps-meter")&&gameState!=="offline"&&Date.now()-sessionAt>=12000?"Live fight status is unknown. Quitting stops tracking immediately.":"All assistants, gameplay tracking and overlays will stop.");exitDialog.showModal();$("exit-cancel").focus();}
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
 const memory=p?.memory,node=document.getElementById("resource-memory")||document.createElement("p");
 if(!node.id){node.id="resource-memory";$("details").before(node);}
 const label=memory&&Number.isFinite(memory.privateMiB)?(memory.missing?"Partial process tree: ≥ ":"Process tree: ")+memory.privateMiB+" / 500 MiB private memory · sampled peak "+memory.peakPrivateMiB+" MiB"+(memory.pressure?" · visual protection active":""):"Process-tree memory unavailable";
 setText("resource-memory",label);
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
async function readProbe(){if(!invoke||probeReading)return;probeReading=true;const revision=probeEpoch;try{const p=await readNative("companion_probe_result");if(revision!==probeEpoch)return;observeResources(p);probeState=p.state;setText("diag-queue",Number.isFinite(p.queueEvents)?`${p.queueEvents} events · ${Math.round((p.queueBytes||0)/1024)} KiB · ${p.queueDrops||0} dropped this session${Number.isFinite(p.criticalQueueDrops)?` · ${p.criticalQueueDrops} protected drops`:""}`:"Unavailable");lastDiagnosticCounts={queueEvents:p.queueEvents??null,queueBytes:p.queueBytes??null,queueDrops:p.queueDrops??null,criticalQueueDrops:p.criticalQueueDrops??null,cacheCounts:p.cacheCounts??null,memory:p.memory??null};const counts=p.cacheCounts;setText("diag-caches",counts?Object.entries(counts).filter(([,v])=>Number.isSafeInteger(v)&&v>=0).map(([k,v])=>({names:"Names",pendingNames:"Pending",authoritativeNames:"Verified names",jobs:"Jobs",summons:"Summons",mobs:"Mobs",maxHp:"Max HP",currentHp:"Current HP",powerActors:"Legacy power",combatTargets:"Targets",healActors:"Heal actors"}[k]||k)+": "+v).join(" · "):"Unavailable");setText("probe-state",p.state==="recording"?"Recording · "+Math.ceil(p.remainingMs/1000)+"s remaining":p.state==="finished"?"Sample complete · "+p.rows.length+" event groups":gameState==="connected"?"Ready to record":"Start the game and connect before recording");$("probe-output").hidden=p.state!=="finished";if(p.state==="finished"){const sample=JSON.stringify(p,null,2);if($("probe-result").value!==sample)$("probe-result").value=sample}}catch(e){if(revision===probeEpoch){setText("probe-state","Diagnostic unavailable");probeState="unknown";$("probe-output").hidden=true}}finally{probeReading=false;updateConnectionGuide()}}
async function copyDiagnostic(text){try{await navigator.clipboard.writeText(text);say("Copied to clipboard.")}catch{say("Clipboard unavailable. Select and copy the text manually.",true)}}
$("copy-details").addEventListener("click",()=>{let summary;try{summary=JSON.parse($("details").textContent)}catch{summary={status:$("details").textContent}}if(lastDiagnosticCounts)summary.captureDiagnostics=lastDiagnosticCounts;copyDiagnostic(JSON.stringify({captureLocked:!!summary.captureLocked,gameDetected:!!summary.gameDetected,administrator:!!summary.administrator,error:summary.error?"Connection error":undefined,captureDiagnostics:lastDiagnosticCounts},null,2))});$("copy-probe").addEventListener("click",()=>copyDiagnostic($("probe-result").value));
setText("installed-version",document.querySelector(".version").textContent.trim());
const installedUpdateHistory={};
const installedUpdateDates={};
function updateVersionNumber(v){return String(v).replace(/^v/,"").split(".").map(Number)}
function updateVersionCompare(a,b){const x=updateVersionNumber(a),y=updateVersionNumber(b);return x[0]-y[0]||x[1]-y[1]||x[2]-y[2]}
function releaseDateLabel(raw){
 if(typeof raw!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(raw))return "";
 const date=new Date(raw+"T00:00:00Z");
 return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===raw?date.toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"}):"";
}
function releaseVersionLabel(version,date,showUnknown=false){
 const label=releaseDateLabel(date);return "v"+version+(label?" · "+label:showUnknown?" · Date not recorded":"");
}
function fillUpdateNotes(node,notes,limit=5){
 const items=(Array.isArray(notes)?notes:[]).filter(n=>typeof n?.where==="string"&&typeof n?.change==="string").slice(0,limit);
 const signature=JSON.stringify(items);if(node.dataset.notes===signature)return;node.dataset.notes=signature;node.replaceChildren();
 for(const n of items){const li=document.createElement("li"),where=document.createElement("b"),change=document.createElement("span");where.textContent=n.where;change.textContent=n.change;li.append(where,change);node.append(li)}
 if(!items.length){const li=document.createElement("li");li.textContent="No short highlights are available for this version.";node.append(li)}
}
function renderUpdateHistory(){
 const node=$("update-history"),installed=$("installed-version").textContent;
 const versions=Object.keys(installedUpdateHistory).filter(v=>updateVersionCompare(v,installed)<=0).sort((a,b)=>updateVersionCompare(b,a));
 node.replaceChildren();
 if(!versions.length){node.textContent="No release highlights available.";return}
 let offset=0;
 const more=document.createElement("button");more.type="button";more.textContent="Show older releases";
 function appendPage(){
  more.remove();
  for(const v of versions.slice(offset,offset+5)){const article=document.createElement("article"),title=document.createElement("b"),notes=document.createElement("ul");notes.className="update-notes";title.textContent=releaseVersionLabel(v,installedUpdateDates[v],true)+(updateVersionCompare(v,installed)===0?" · Installed":"");fillUpdateNotes(notes,installedUpdateHistory[v]);article.append(title,notes);node.append(article)}
  offset+=5;
  if(offset<versions.length)node.append(more);
 }
 more.addEventListener("click",appendPage);
 appendPage();
}
let updateReminderVersion=null,updateReminderViewed=null;
function renderUpdateContent(u){
 const available=!!u.available,installed=$("installed-version").textContent.replace(/^v/,"");
 $("update-highlights").hidden=!available&&!installedUpdateHistory[installed];
 const noteVersion=available?u.available:installed,noteDate=available?(u.releaseDate||installedUpdateDates[noteVersion]):installedUpdateDates[noteVersion];
 setText("update-highlights-title","What’s new in "+releaseVersionLabel(noteVersion,noteDate,true));
 if(available||installedUpdateHistory[installed])fillUpdateNotes($("update-notes"),available?u.notes:installedUpdateHistory[installed]);
 const show=available&&u.prompt===true&&u.available!==updateReminderViewed&&!u.gameOpen&&!workspaceHidden&&!document.hidden&&!document.querySelector("dialog[open]")&&!updateBusy&&!$("update-install").disabled&&!$("update-install").hidden;
 $("update-reminder").hidden=!show;
 updateReminderVersion=show?u.available:null;
 if(show){setText("update-reminder-current","v"+installed);setText("update-reminder-version",releaseVersionLabel(u.available,noteDate));fillUpdateNotes($("update-reminder-notes"),u.notes,3)}
}
renderUpdateHistory();
let updateBusy=false,updateReading=false,updateEpoch=0,lastUpdateRead=0,confirmedInstalledUpdate=null;
async function readUpdate(){
 if(!invoke||updateReading)return;
 updateReading=true;lastUpdateRead=Date.now();const revision=updateEpoch;
 try{
  const u=await readNative("companion_update_status");
  if(revision!==updateEpoch)return;
  if(typeof u.installedUpdate==="string"&&/^\d+\.\d+\.\d+$/.test(u.installedUpdate))confirmedInstalledUpdate=u.installedUpdate;
  const receipt=confirmedInstalledUpdate?"Successfully updated to v"+confirmedInstalledUpdate+". ": "";
  let status=u.phase==="error"?(receipt?(u.available?"Couldn’t check or install the newer update. Try again later.":"Latest-release check unavailable. Try again later."):"Couldn’t check or install the update. Try again later."):u.message;
  if(receipt&&u.phase==="updated")status=receipt.trim();
  else if(receipt)status=receipt+status;
  setText("update-status",status);
  $("update-status").title=u.phase==="error"?String(u.message||""):"";
  $("update-status").dataset.phase=receipt&&u.phase==="error"&&!u.available?"updated":u.phase;
  $("update-check").textContent=u.phase==="checking"?"Checking…":"Check for updates";
  $("update-install").textContent=u.gameOpen?"Restart Companion and install":u.phase==="retry"||u.phase==="error"?"Retry installation":"Install update";
  $("update-install").title=u.unsignedUpdate&&!u.unsignedOptIn?"Requires explicit unsigned update permission.":u.gameOpen?"Only Companion restarts; AION 2 can stay open.":"";
  setText("update-version",u.available?"v"+u.available:"");
  $("update-auto").checked=!!u.auto;
  $("update-unsigned-row").hidden=u.unsignedInstallation!==true;
  $("update-unsigned").checked=u.unsignedOptIn===true;
  $("update-unsigned").disabled=u.phase==="installing"||u.unsignedInstallation!==true;
  const running=updateBusy||["checking","downloading","installing"].includes(u.phase);
  $("update-check").disabled=running;$("update-auto").disabled=u.phase==="installing";$("update-install").disabled=running||(u.unsignedUpdate===true&&u.unsignedOptIn!==true);
  $("update-install").hidden=!["available","retry","error"].includes(u.phase)||!u.available||u.installable===false;
  renderUpdateContent(u);
 }catch(e){if(revision===updateEpoch&&!updateBusy){renderUpdateContent({});setText("update-status",confirmedInstalledUpdate?"Successfully updated to v"+confirmedInstalledUpdate+". Release status unavailable.":"Update status unavailable: "+String(e));$("update-install").hidden=true;$("update-auto").disabled=true;$("update-unsigned").disabled=true;$("update-check").disabled=false}}
 finally{updateReading=false;if(revision!==updateEpoch&&!updateBusy)readUpdate()}
}
async function updateAction(command,args={}){
 if(!invoke||updateBusy)return;
 updateBusy=true;updateEpoch++;$("update-check").disabled=true;$("update-install").disabled=true;$("update-auto").disabled=true;$("update-unsigned").disabled=true;
 if(command==="companion_update_check")setText("update-status","Checking for updates…");
 if(command==="companion_update_install")setText("update-status","Preparing verified installer…");
 try{await invoke(command,args)}
 catch(e){say(String(e),true)}
 finally{updateBusy=false;updateEpoch++;await readUpdate()}
}
$("update-check").addEventListener("click",()=>updateAction("companion_update_check"));
$("update-reminder-now").addEventListener("click",()=>{$("update-reminder").hidden=true;nav("preferences");$("settings-updates").scrollIntoView({block:"start"});confirmSoftwareUpdate()});
$("update-reminder-details").addEventListener("click",()=>{updateReminderViewed=updateReminderVersion;nav("preferences");$("settings-updates").scrollIntoView({block:"start"});$("update-reminder").hidden=true});
async function dismissUpdateReminder(skip){
 if(!updateReminderVersion||updateBusy)return;
 const v=updateReminderVersion;$("update-reminder").hidden=true;
 await updateAction("companion_update_remind",{version:v,skip});
}
$("update-reminder-later").addEventListener("click",()=>void dismissUpdateReminder(false));
$("update-reminder-skip").addEventListener("click",()=>void dismissUpdateReminder(true));
function confirmSoftwareUpdate(){
 const dialog=document.createElement("dialog");dialog.className="panel";dialog.id="software-update-dialog";dialog.setAttribute("aria-labelledby","software-update-title");
 const title=document.createElement("h2");title.id="software-update-title";title.textContent="Companion update";
 const detail=document.createElement("p");detail.textContent=$("update-version").textContent||$("update-status").textContent;
 const note=document.createElement("p");note.textContent="AION 2 can stay open. Companion will restart and briefly interrupt tracking.";
 const actions=document.createElement("div");actions.className="update-actions";
 const later=document.createElement("button");later.type="button";later.textContent="Later";later.onclick=()=>dialog.close();
 const install=document.createElement("button");install.type="button";install.className="primary";install.id="software-update-confirm";install.textContent="Download & update";install.disabled=$("update-install").hidden||$("update-install").disabled;install.onclick=()=>{dialog.close();void updateAction("companion_update_install");};
 actions.append(later,install);dialog.append(title,detail,note,actions);document.body.append(dialog);dialog.addEventListener("close",()=>{dialog.remove();void readUpdate()},{once:true});dialog.showModal();
}
async function openSoftwareUpdate(){
 nav("preferences");await readUpdate();$("settings-updates").scrollIntoView({block:"start"});if(!$("update-install").hidden&&!$("update-install").disabled&&!document.querySelector("dialog[open]"))confirmSoftwareUpdate();
}
$("update-install").addEventListener("click",confirmSoftwareUpdate);
$("update-auto").addEventListener("change",()=>updateAction("companion_update_auto",{enabled:$("update-auto").checked}));
$("update-unsigned").addEventListener("change",()=>updateAction("companion_update_unsigned",{enabled:$("update-unsigned").checked}));
$("reconnect").addEventListener("click",()=>action(()=>invoke("reset_auto_detection"),"Connection detection reset."));
async function saveLogging(control,command,args){
 const selected=control.checked;control.disabled=true;
 try{await invoke(command,args);say("Logging preference saved.")}
 catch(e){control.checked=!selected;say("Could not save logging preference: "+String(e?.message||e),true)}
 finally{control.disabled=false}
}
$("watchdog").addEventListener("change",()=>{$("watchdog").checked=true;});
$("watchdog").checked=true;$("watchdog").disabled=true;
$("debug").addEventListener("change",()=>saveLogging($("debug"),"set_debug_logging",{enabled:$("debug").checked}));

// Retire saved automation-only settings on upgrade; leave all assistant data intact.
try{
 for(const key of Object.keys(localStorage))if(key.startsWith("mrez.experimental."))localStorage.removeItem(key);
 if(localStorage.getItem("mrez.workspace.lastPage")==="experimental")localStorage.setItem("mrez.workspace.lastPage","overview");
}catch{}

render();
if(!invoke){say("Desktop engine unavailable — browser preview.",true);return}
invoke("get_settings").then(s=>{$("watchdog").checked=true;$("debug").checked=s["dpsMeter.debugLoggingEnabled"]==="true";$("watchdog").disabled=true;$("debug").disabled=false}).catch(e=>say("Logging preferences unavailable: "+String(e),true));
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
  subscribe(listenOwn,"companion-assistant",e=>{if(e.payload==="software-update"){void openSoftwareUpdate();return}if(e.payload==="dps-meter-settings"){nav("meter");const entry=frames.get("dps-meter");if(entry&&!entry.failed)entry.frame.deliver("companionOpenSettings",true);else meterSettingsPending=true;return}const s=specs.find(x=>x.id===e.payload);if(s)nav(s.tab)}),
  subscribe(listenOwn,"companion-request-quit",async()=>{
   if(!sessionLive&&(!enabled("dps-meter")||Date.now()-sessionAt<12000||gameState==="offline")){try{await invoke("quit_app")}catch(e){say(String(e),true)}return}
   try{await window.__TAURI__?.webviewWindow?.getCurrentWebviewWindow()?.show()}catch{}
   try{await invoke("open_settings_window")}catch{}
   openExit();
  }),
  subscribe(listenOwn,"companion-update-status",()=>{if(!workspaceHidden&&!document.hidden)void readUpdate()}),
  subscribe(listenOwn,"companion-hidden",()=>{workspaceHidden=true;$("update-reminder").hidden=true;pveTabEpoch++;if(pveCurrent||pveBaseline)pveClear();syncVisibility();syncRefreshTimer()}),
  subscribe(listenOwn,"settings-shown",()=>{workspaceHidden=false;analyticsDeferredToRestore=false;void analyticsConsent();maybeShowAnalyticsNotice();lastUpdateRead=0;syncVisibility();syncRefreshTimer();requestVisibleRefresh()}),
  subscribe(listen,"layout-editing",e=>{if(e.payload===false){layoutEpoch++;$("layout-state").hidden=true}}),
  subscribe(listen,"settings-section",e=>nav(e.payload==="plugins"?"overview":e.payload==="overlays"?"overlay-visibility":"preferences"))
 ]);
 if(closed)return;
 try{const section=await invoke("take_settings_section");if(section&&!closed)nav(section==="plugins"?"overview":section==="overlays"?"overlay-visibility":"preferences");else if(!closed&&activeTab==="overview"){let last;try{last=localStorage.getItem("mrez.workspace.lastPage")}catch{}if(quickPages.some(p=>p.tab===last))nav(last);}}catch{}
 if(closed)return;
 try{await invoke("tool_window_ready",{label:"settings"})}catch(e){if(!closed)say(String(e),true)}
 if(!closed){
  bootReady=true;syncRefreshTimer();
  const settings=readNative("get_settings").catch(()=>null);
  await refresh();
  try{
   const currentSettings=await settings;
   const recovery=currentSettings?.["companion.settingsRecovery.v1"];
   const stamp=currentSettings?.["companion.resetCompleted"];
   if(!recovery&&stamp&&localStorage.getItem("mrez.resetCompleted")!==stamp){
    for(const key of ["masterVolume","reduceMotion","startInTray","dashboardScale","home.pins","workspace.uxWelcome.v1","workspace.lastPage"])
     localStorage.removeItem("mrez."+key);
    localStorage.setItem("mrez.resetCompleted",stamp);
    location.reload();return;
   }
   if(currentSettings?.["companion.resetFailed"]==="true")say("Reset could not finish. Check write access and free disk space before retrying.",true);
   if(recovery==="review")say("Settings recovery: saved values were recovered when available. Assistants, daily recording, automatic updates and unsigned-update permission are off until you review them. Damaged and previous settings are archived locally.",true);
   else if(recovery==="blocked")say("Settings could not be safely archived. Persistent settings writes are blocked. Close Companion and preserve or restore settings.json before restarting.",true);
   if(startInTray.checked&&loaded&&!closed&&currentSettings&&!recovery&&!document.querySelector("dialog[open]")&&(localStorage.getItem("mrez.workspace.uxWelcome.v1")||localStorage.getItem("mrez.workspace.lastPage")||currentSettings["companion.firstRun.v2"]!=="true")){analyticsDeferredToRestore=true;minimize();}
   if(currentSettings?.["companion.firstRun.v2"]==="true"&&loaded&&!closed&&
      !localStorage.getItem("mrez.workspace.uxWelcome.v1")&&!localStorage.getItem("mrez.workspace.lastPage")&&
      !specs.some(s=>enabled(s.id))&&!document.querySelector("dialog[open]"))welcome.showModal();
   analyticsNoticeReady=true;maybeShowAnalyticsNotice();
  }catch{}
 }
}
// The native host may hide the workspace without changing document.hidden.
// Keep the usual 3-second cadence while visible; no recurring wakeups in tray.
let refreshTimer=null,refreshAgain=false;
// A restore can arrive while an async status/registry read is still in flight.
// Queue exactly one visible catch-up; do not wait for the next 3-second tick
// and do not start concurrent native reads.
function requestVisibleRefresh(){
 if(!bootReady||closed||workspaceHidden||document.hidden)return;
 lastList=0;
 if(refreshing){refreshAgain=true;return;}
 void refresh();
}
function finishRefresh(){
 refreshing=false;
 if(refreshAgain){refreshAgain=false;requestVisibleRefresh();}
}
function syncRefreshTimer(){
 const visible=bootReady&&!closed&&!workspaceHidden&&!document.hidden;
 if(visible&&refreshTimer===null)refreshTimer=setInterval(refresh,3000);
 else if(!visible&&refreshTimer!==null){clearInterval(refreshTimer);refreshTimer=null;}
}
void start();
document.addEventListener("visibilitychange",()=>{syncVisibility();syncRefreshTimer();if(!document.hidden&&!workspaceHidden)requestVisibleRefresh()});
window.addEventListener("pagehide",()=>{closed=true;syncRefreshTimer();cancelAnimationFrame(statusFrame);clearTimeout(noticeTimer);for(const unsubscribe of unsubscribers.splice(0)){try{unsubscribe()}catch{}}for(const e of frames.values())e.frame.destroy();frames.clear()},{once:true});
})();
