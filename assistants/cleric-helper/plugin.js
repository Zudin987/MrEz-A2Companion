const $=id=>document.getElementById(id);
let prefs={overlay:false,lock:false,opacity:90},rows=[],ready=false,timer=0;
const feedback=s=>{$("feedback").textContent=s;};
const overlay=Companion.overlay("party",{width:600,height:28},feedback);
const save=Companion.preference(v=>a2.storage.set("appearance",v),$("save-status"));
function render(){if(ready)void overlay(prefs.overlay&&rows.length?{rows,opacity:prefs.opacity}:null);}
function clearRows(){clearTimeout(timer);timer=0;rows=[];render();}
a2.on("clericRoster",data=>{rows=Array.isArray(data)?data.slice(0,5):[];clearTimeout(timer);timer=rows.length?setTimeout(clearRows,2500):0;render();});
a2.on("game",data=>{if(data?.running===false)clearRows();});
$("overlay").onchange=()=>{prefs.overlay=$("overlay").checked;void save({...prefs});render();};
$("opacity").oninput=()=>{prefs.opacity=Number($("opacity").value);$("percent").textContent=prefs.opacity+"%";render();};
$("opacity").onchange=()=>void save({...prefs});
$("lock").onchange=async()=>{const v=await Companion.lock($("lock"),prefs.lock,feedback);if(v!==null){prefs.lock=v;void save({...prefs});}};
(async()=>{for(const id of ["overlay","lock","opacity"])$(id).disabled=true;await a2.ready();const v=await a2.storage.get("appearance");const stored=Number(v?.opacity);prefs={overlay:v?.overlay===true,lock:v?.lock===true,opacity:Number.isFinite(stored)?Math.max(20,Math.min(100,stored)):90};await a2.widgets.lock(prefs.lock);$("overlay").checked=prefs.overlay;$("lock").checked=prefs.lock;$("opacity").value=prefs.opacity;$("percent").textContent=prefs.opacity+"%";for(const id of ["overlay","lock","opacity"])$(id).disabled=false;ready=true;render();})().catch(e=>feedback(String(e)));
window.addEventListener("pagehide",()=>{clearTimeout(timer);timer=0;},{once:true});
