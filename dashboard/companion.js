(() => {
"use strict";
const invoke=window.__TAURI__?.core?.invoke;
const listen=window.__TAURI__?.event?.listen;
const $=id=>document.getElementById(id);
const specs=[
 {id:"boss-telegraph",tab:"raid",name:"Raid Assistant",icon:"⚔",desc:"Mechanic callouts for supported raids, with offline voices and Ludra Bingo.",features:["Mechanic text","Offline voice packs","Ludra Bingo","Raid-only decoding"],note:"Choose Yandere, Tsundere, Demon Lord or Anime Butler in the assistant panel. Each pack contains 137 recordings."},
 {id:"heal-alert",tab:"combat",name:"Combat Alerts",icon:"♡",desc:"Party health, cleanse and invitation notifications.",features:["Heal alerts","Cleanse alerts","Party invitations"],note:"Arena and Battlefield matchmaking detection remains experimental."},
 {id:"objective-tracker",tab:"objective",name:"Objectives",icon:"◎",desc:"Follow active boss and corridor HP using local and community observations.",features:["Boss HP","Abyss Corridor","Local / community fallback"],note:"Local HP is preferred when fresh; unavailable HP is not invented."},
 {id:"black-cloud-cards",tab:"utility",name:"Utilities",icon:"◇",desc:"Collection helpers, Theostone highlights and Hidden Cube Radar.",features:["Black Cloud Cards","Pet and skin collections","Epic Theostones","Hidden Cube Radar"],note:"Radar decoding is suspended in Abyss to reduce memory pressure."}
];
let view=null, busy=false,refreshing=false,closed=false,loaded=false,epoch=0,lastList=0,activeTab="overview",workspaceHidden=false;
const frames=new Map();
const make=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e};
function say(message,error=false){$("notice").textContent=message;$("notice").classList.toggle("error",error)}
function setText(id,text){const e=$(id);if(e.textContent!==text)e.textContent=text}
function plugin(id){return view?.plugins?.find(p=>p.id===id)}
function enabled(id){const p=plugin(id);return !!p&&!p.error&&!view?.disabled?.includes(id)}
function status(id){const p=plugin(id);return p?.error?"Load error":p?enabled(id)?"Enabled":"Disabled":loaded?"Not installed":"Checking…"}
function nav(tab){activeTab=tab;if(!$(tab)||!document.querySelector('[data-tab="'+tab+'"]'))return;for(const b of document.querySelectorAll("nav button")){if(b.dataset.tab===tab)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current")}for(const p of document.querySelectorAll(".pane"))p.hidden=p.id!==tab;setText("breadcrumb",document.querySelector('[data-tab="'+tab+'"]').textContent.trim().replace(/^\S+\s+/,""));document.querySelector("main").scrollTop=0;syncVisibility()}
async function action(fn,success="Settings saved."){
 if(busy||!invoke)return;
 busy=true;epoch++;render();
 try{await fn();say(success)}
 catch(e){say(String(e?.message||e),true)}
 finally{busy=false;epoch++;render();lastList=0;refresh()}
}
function switchFor(s){const b=make("input","switch");b.type="checkbox";b.checked=enabled(s.id);b.disabled=busy||!plugin(s.id)||!!plugin(s.id)?.error;b.setAttribute("aria-label","Enable "+s.name);b.addEventListener("change",()=>{const next=b.checked;action(async()=>{view=await invoke("plugin_set_enabled",{id:s.id,enabled:next})})});return b}
function syncVisibility(){
  const stage=$("assistant-stage");let shown=false;
  for(const [id,entry] of frames){const active=!workspaceHidden&&!document.hidden&&entry.spec.tab===activeTab;entry.container.hidden=entry.spec.tab!==activeTab;shown||=entry.spec.tab===activeTab;if(entry.visible!==active){entry.visible=active;entry.frame.deliver("visible",active)}}
  stage.hidden=!shown;
}
function syncFrames(){
 if(!invoke||!loaded||typeof window.createPluginFrame!=="function")return;
 for(const s of specs){
  const old=frames.get(s.id);
  if(!enabled(s.id)){if(old){old.frame.destroy();old.container.remove();frames.delete(s.id)}continue}
  if(old)continue;
  const container=make("div","embedded-panel"),loading=make("p","loading","Loading assistant controls…");
  container.hidden=s.tab!==activeTab;container.append(loading);$("assistant-stage").append(container);
  const frame=window.createPluginFrame({id:s.id,stage:container,docked:true,toast:msg=>say(msg),onSize:h=>{const el=container.querySelector("iframe");if(el&&Math.abs((parseInt(el.style.height)||0)-h)>2)el.style.height=h+"px"}});
  const entry={spec:s,container,frame,visible:false};frames.set(s.id,entry);
  frame.start().then(()=>{if(frames.get(s.id)!==entry)return;loading.remove();entry.visible=null;syncVisibility()}).catch(e=>{if(frames.get(s.id)!==entry)return;loading.textContent="Assistant could not load: "+String(e);say(loading.textContent,true)});
 }
 syncVisibility();
}
function receive(payload){if(payload?.plugin){frames.get(payload.plugin)?.frame.receive(payload)}else for(const entry of frames.values())entry.frame.receive(payload)}

function render(){
 const cards=$("cards"),vis=$("visibility");cards.replaceChildren();vis.replaceChildren();
 setText("activeCount",loaded?specs.filter(s=>enabled(s.id)).length+" of 4 enabled":"Checking…");
 for(const s of specs){
  const p=plugin(s.id),c=make("article","card"),top=make("div","cardtop"),name=make("div","cardname");
  name.append(make("h2","",s.name),make("small",enabled(s.id)?"statusgood":"",status(s.id)));
  top.append(make("div","glyph",s.icon),name,switchFor(s));
  const bottom=make("div","actions"),open=make("button","","Manage");
  open.addEventListener("click",()=>nav(s.tab));bottom.append(make("small","",p?.version?"v"+p.version:""),open);
  c.append(top,make("p","",s.desc),bottom);cards.append(c);
  const page=$(s.tab);page.replaceChildren();page.append(make("div","eyebrow","ASSISTANTS"),make("h1","",s.name),make("p","",s.desc));
  const panel=make("div","panel compact-panel"),heading=make("div","modulehead"),info=make("div");
  info.append(make("h2","","Enable assistant"),make("small",enabled(s.id)?"statusgood":"",status(s.id)));
  heading.append(info,switchFor(s));panel.append(heading);
  if(p?.error)panel.append(make("p","",p.error));page.append(panel);
  const field=make("fieldset");field.append(make("legend","",s.name));
  for(const [when,label,key,invert] of [["closed","Hide when game closes","hideClosed",false],["unfocused","Hide when game loses focus","hideUnfocused",false],["menus","Hide while game menus are open","showInMenus",true]]){
   const wrap=make("label"),cb=make("input");cb.type="checkbox";const included=view?.[key]?.includes(s.id)??false;cb.checked=invert?!included:included;cb.disabled=!p||busy;cb.addEventListener("change",()=>{const hide=cb.checked;action(async()=>{view=await invoke("plugin_set_hide",{id:s.id,when,hide})})});wrap.append(cb,document.createTextNode(label));field.append(wrap)
  }
  vis.append(field);
 }
 syncFrames();
}
async function refresh(){
 if(refreshing||closed||!invoke||document.hidden)return;
 refreshing=true;const stamp=epoch;
 try{
  const [capture,debug]=await Promise.all([invoke("get_capture_status"),invoke("debug_status")]);
  const conn=$("connection"),locked=!!capture.locked&&!!debug.aion2Window;
  conn.classList.toggle("connected",locked);conn.querySelector("span").textContent=locked?"Connected":debug.aion2Window?"Waiting for traffic":"Game not detected";
  setText("character",locked?(capture.characterName||"Identifying…"):"—");
  const m=locked?capture.companionMap:null;setText("map",m==null?"—":"Map "+m);
  setText("zone",[20,21,22,23].includes(m)?"Abyss":m==null?"Unknown":m>=600000?"Instance":"Field / town");
  setText("ping",locked&&Number.isFinite(debug.ping)?debug.ping+" ms":"—");
  setText("details",JSON.stringify({captureLocked:!!capture.locked,gameDetected:!!debug.aion2Window,map:m??null,server:capture.serverId??null,administrator:!!debug.isAdmin,device:debug.device??null},null,2));
  if(activeTab==="diagnostics")await readProbe();
  if(activeTab==="preferences")await readUpdate();
  if(!busy&&stamp===epoch&&(!loaded||Date.now()-lastList>15000)){const next=await invoke("plugin_list");if(!busy&&stamp===epoch){lastList=Date.now();if(!loaded||JSON.stringify(view)!==JSON.stringify(next)){view=next;loaded=true;render()}}}
 }catch(e){say("Engine status unavailable: "+String(e?.message||e),true)}
 finally{refreshing=false}
}
for(const b of document.querySelectorAll("nav button"))b.addEventListener("click",()=>nav(b.dataset.tab));
$("close").addEventListener("click",()=>invoke?.("close_settings_window"));
$("quit").addEventListener("click",()=>{if(confirm("Exit Companion and stop all assistants?"))invoke?.("quit_app")});
$("probe-start").addEventListener("click",async()=>{try{await invoke("companion_probe_start");$("probe-result").value="";$("probe-state").textContent="Recording…";$("probe-start").disabled=true;await readProbe()}catch(e){say(String(e),true)}});
async function readProbe(){if(!invoke)return;try{const p=await invoke("companion_probe_result");$("probe-start").disabled=p.state==="recording";$("probe-state").textContent=p.state==="recording"?"Recording · "+Math.ceil(p.remainingMs/1000)+"s remaining":p.state==="finished"?"Sample complete · "+p.rows.length+" event groups":"Not recording";if(p.state==="finished")$("probe-result").value=JSON.stringify(p,null,2)}catch(e){$("probe-state").textContent="Diagnostic unavailable";$("probe-start").disabled=false}}
let updateBusy=false;
async function readUpdate(){
 if(!invoke||updateBusy)return;
 try{
  const u=await invoke("companion_update_status");
  setText("update-status",u.message);
  setText("update-version",u.available?"v"+u.available:"");
  $("update-auto").checked=!!u.auto;
  const running=["checking","downloading","installing"].includes(u.phase);
  $("update-check").disabled=running||!u.connected;
  $("update-install").hidden=u.phase!=="available"||!u.available;
  $("update-disconnect").disabled=running||!u.connected;
  if(!u.connected)$("update-access").open=true;
 }catch(e){setText("update-status","Update status unavailable: "+String(e))}
}
async function updateAction(command,args={}){
 if(!invoke||updateBusy)return;
 updateBusy=true;
 try{await invoke(command,args)}
 catch(e){say(String(e),true)}
 finally{updateBusy=false;await readUpdate()}
}
$("update-connect-form").addEventListener("submit",async e=>{
 e.preventDefault();const token=$("update-token").value.trim();$("update-token").value="";
 await updateAction("companion_update_connect",{token});await updateAction("companion_update_check");
});
$("update-disconnect").addEventListener("click",()=>updateAction("companion_update_disconnect"));
$("update-check").addEventListener("click",()=>updateAction("companion_update_check"));
$("update-install").addEventListener("click",()=>{if(confirm("Install the verified release? Companion will close and restart when installation completes."))updateAction("companion_update_install")});
$("update-auto").addEventListener("change",()=>updateAction("companion_update_auto",{enabled:$("update-auto").checked}));
$("update-token-help").addEventListener("click",()=>invoke?.("open_url",{url:"https://github.com/settings/personal-access-tokens/new"}));
$("reconnect").addEventListener("click",()=>action(()=>invoke("reset_auto_detection"),"Connection detection reset."));
$("watchdog").addEventListener("change",()=>action(()=>invoke("update_settings",{key:"dpsMeter.watchdogEnabled",value:String($("watchdog").checked)})));
$("debug").addEventListener("change",()=>action(()=>invoke("set_debug_logging",{enabled:$("debug").checked})));
render();
if(!invoke){say("Desktop engine unavailable — browser preview.",true);return}
invoke("get_settings").then(s=>{$("watchdog").checked=s["dpsMeter.watchdogEnabled"]==="true";$("debug").checked=s["dpsMeter.debugLoggingEnabled"]==="true"}).catch(e=>say(String(e),true));
const own=window.__TAURI__?.webviewWindow?.getCurrentWebviewWindow?.();
const listenOwn=own?own.listen.bind(own):listen;
listenOwn?.("plugin-event",e=>receive(e.payload));
listenOwn?.("plugin-events",e=>{if(Array.isArray(e.payload))for(const p of e.payload)receive(p)});
listenOwn?.("plugins-changed",()=>{lastList=0;refresh()});
listenOwn?.("companion-assistant",e=>{const s=specs.find(x=>x.id===e.payload);if(s)nav(s.tab)});
listenOwn?.("companion-hidden",()=>{workspaceHidden=true;syncVisibility()});
listenOwn?.("settings-shown",()=>{workspaceHidden=false;syncVisibility();lastList=0;refresh()});
listen?.("settings-section",e=>nav(e.payload==="plugins"?"overview":"preferences"));
invoke("take_settings_section").then(s=>{if(s)nav(s==="plugins"?"overview":"preferences")}).catch(()=>{});
invoke("tool_window_ready",{label:"settings"}).catch(e=>say(String(e),true));
refresh();const timer=setInterval(refresh,3000);
document.addEventListener("visibilitychange",()=>{syncVisibility();if(!document.hidden){lastList=0;refresh()}});
window.addEventListener("pagehide",()=>{closed=true;clearInterval(timer);for(const e of frames.values())e.frame.destroy();frames.clear()},{once:true});
})();
