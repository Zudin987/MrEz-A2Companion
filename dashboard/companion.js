(() => {
"use strict";
const invoke=window.__TAURI__?.core?.invoke;
const $=id=>document.getElementById(id);
const specs=[
 {id:"boss-telegraph",name:"Raid Assistant",icon:"⚔",description:"Mechanic calls, four offline voice packs and Ludra Bingo."},
 {id:"heal-alert",name:"Combat Notifications",icon:"♥",description:"Party health and invitation alerts. Matchmaking previews only."},
 {id:"objective-tracker",name:"Objective Tracker",icon:"◎",description:"Hybrid world-boss HP and corridor objective tracking."},
 {id:"black-cloud-cards",name:"Utility Assistant",icon:"◇",description:"Black Cloud tiers, pet and skin collections, Hidden Cube Radar."}
];
let view=null,pending=false,refreshing=false,closed=false,hasLoaded=false;
const make=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e};
function say(message,error=false){$("notice").textContent=message;$("notice").classList.toggle("error",error)}
function setText(id,text){const e=$(id);if(e.textContent!==text)e.textContent=text}
function plugin(id){return view?.plugins?.find(p=>p.id===id)}
function off(id){return view?.disabled?.includes(id)??false}
async function action(fn){
 if(pending||!invoke)return;
 pending=true;document.body.setAttribute("aria-busy","true");
 try {await fn();say("Settings saved.");}
 catch(e){say(String(e?.message||e),true);}
 finally{pending=false;document.body.removeAttribute("aria-busy");render();}
}
function render(){
 const cards=$("cards");cards.replaceChildren();
 const visibility=$("visibility");visibility.replaceChildren();
 for(const s of specs){
  const p=plugin(s.id),enabled=!!p&&!p.error&&!off(s.id);
  const c=make("article","card"),top=make("div","cardtop"),glyph=make("div","glyph",s.icon);
  glyph.setAttribute("aria-hidden","true");const identity=make("div");identity.append(make("h2","",s.name),make("small","",p?.error?"Load error":p?enabled?"Enabled":"Disabled":hasLoaded?"Not installed":"Loading"));
  const toggle=make("input","switch");toggle.type="checkbox";toggle.checked=enabled;toggle.disabled=pending||!p||!!p.error;toggle.setAttribute("aria-label","Enable "+s.name);
  toggle.addEventListener("change",()=>action(async()=>{view=await invoke("plugin_set_enabled",{id:s.id,enabled:toggle.checked})}));
  top.append(glyph,identity,toggle);const bottom=make("div","actions");const open=make("button","","Settings");open.disabled=pending||!enabled;open.addEventListener("click",()=>action(()=>invoke("plugin_open",{id:s.id})));
  bottom.append(make("small","",p?.version?"v"+p.version:"Missing bundle"),open);c.append(top,make("p","",p?.error||s.description),bottom);cards.append(c);
  const field=make("fieldset");field.append(make("legend","",s.name));
  for(const [when,label,key,invert] of [["closed","Hide when the game closes","hideClosed",false],["unfocused","Hide when game is not focused","hideUnfocused",false],["menus","Hide while game menus are open","showInMenus",true]]){
   const wrap=make("label"),cb=make("input");cb.type="checkbox";const included=view?.[key]?.includes(s.id)??false;cb.checked=invert?!included:included;cb.disabled=!p||pending;cb.addEventListener("change",()=>action(async()=>{view=await invoke("plugin_set_hide",{id:s.id,when,hide:cb.checked})}));wrap.append(cb,document.createTextNode(label));field.append(wrap);
  }
  visibility.append(field);
 }
 $("voiceSettings").disabled=pending||!plugin("boss-telegraph")||off("boss-telegraph");
}
async function refresh(){
 if(refreshing||closed||!invoke||document.hidden)return;
 refreshing=true;
 try{
  const [capture,ping,debug]=await Promise.all([invoke("get_capture_status"),invoke("get_ping"),invoke("debug_status")]);
  const conn=$("connection"),label=capture.locked?"Connected":debug.aion2Window?"Waiting for traffic":"Game not detected";
  if(conn.dataset.label!==label){conn.replaceChildren(make("span","dot"),document.createTextNode(label));conn.dataset.label=label}
  conn.classList.toggle("connected",!!capture.locked);
  setText("character",capture.characterName||"Waiting for character");
  const m=capture.companionMap;setText("map",m==null?"Map —":"Map "+m);
  setText("zone",[20,21,22,23].includes(m)?"Abyss":m==null?"Unknown":m>=600000?"Instance":"Field / town");
  setText("ping",Number.isFinite(ping)?ping+" ms":"—");
  setText("details",JSON.stringify({captureLocked:!!capture.locked,gameDetected:!!debug.aion2Window,map:m??null,server:capture.serverId??null,administrator:!!debug.isAdmin,device:debug.device??null},null,2));
  if(!pending){const next=await invoke("plugin_list");if(!pending&&(JSON.stringify(view)!==JSON.stringify(next)||!hasLoaded)){view=next;hasLoaded=true;render()}}
 }catch(e){say("Native status unavailable: "+String(e?.message||e),true)}
 finally{refreshing=false}
}
for(const tab of document.querySelectorAll("nav button"))tab.addEventListener("click",()=>{
 for(const t of document.querySelectorAll("nav button"))t.setAttribute("aria-selected",String(t===tab));
 for(const p of document.querySelectorAll(".pane"))p.hidden=p.id!==tab.dataset.tab;
});
$("close").addEventListener("click",()=>invoke?.("close_settings_window"));
$("quit").addEventListener("click",()=>{if(confirm("Quit Companion and stop all assistants?"))invoke?.("quit_app")});
$("voiceSettings").addEventListener("click",()=>action(()=>invoke("plugin_open",{id:"boss-telegraph"})));
$("watchdog").addEventListener("change",()=>action(()=>invoke("update_settings",{key:"dpsMeter.watchdogEnabled",value:String($("watchdog").checked)})));
$("debug").addEventListener("change",()=>action(()=>invoke("set_debug_logging",{enabled:$("debug").checked})));
render();
if(!invoke){say("Companion desktop host unavailable. Browser preview only.",true);return}
invoke("get_settings").then(s=>{$("watchdog").checked=s["dpsMeter.watchdogEnabled"]==="true";$("debug").checked=s["dpsMeter.debugLoggingEnabled"]==="true"}).catch(e=>say(String(e),true));
invoke("tool_window_ready",{label:"settings"}).catch(e=>say(String(e),true));
refresh();const timer=setInterval(refresh,3000);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)refresh()});
window.addEventListener("pagehide",()=>{closed=true;clearInterval(timer)},{once:true});
})();
