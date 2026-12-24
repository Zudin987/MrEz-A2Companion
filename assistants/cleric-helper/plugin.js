const $=id=>document.getElementById(id);
let prefs={overlay:false,lock:false,opacity:90},rows=[],ready=false,timer;
const feedback=s=>{$("feedback").textContent=s;};
const overlay=Companion.overlay("party",{width:720,height:30},feedback);
const save=Companion.preference(v=>a2.storage.set("appearance",v),$("save-status"));
function render(){if(ready)void overlay(prefs.overlay&&rows.length?{rows,opacity:prefs.opacity}:null);}
a2.on("clericRoster",data=>{rows=Array.isArray(data)?data.slice(0,5):[];clearTimeout(timer);timer=setTimeout(()=>{rows=[];render();},2500);render();});
a2.on("game",data=>{if(data?.running===false){rows=[];render();}});
$("overlay").onchange=()=>{prefs.overlay=$("overlay").checked;void save({...prefs});render();};
$("opacity").oninput=()=>{prefs.opacity=Number($("opacity").value);$("percent").textContent=prefs.opacity+"%";render();};
$("opacity").onchange=()=>void save({...prefs});
$("lock").onchange=async()=>{const v=await Companion.lock($("lock"),prefs.lock,feedback);if(v!==null){prefs.lock=v;void save({...prefs});}};
(async()=>{for(const id of ["overlay","lock","opacity"])$(id).disabled=true;await a2.ready();const v=await a2.storage.get("appearance");prefs={overlay:v?.overlay===true,lock:v?.lock===true,opacity:Number.isFinite(v?.opacity)?Math.max(20,Math.min(100,v.opacity)):90};await a2.widgets.lock(prefs.lock);$("overlay").checked=prefs.overlay;$("lock").checked=prefs.lock;$("opacity").value=prefs.opacity;$("percent").textContent=prefs.opacity+"%";for(const id of ["overlay","lock","opacity"])$(id).disabled=false;ready=true;render();})().catch(e=>feedback(String(e)));
window.addEventListener("pagehide",()=>clearTimeout(timer),{once:true});
