const $=id=>document.getElementById(id);
let prefs={overlay:false,lock:false,opacity:90},rows=[],ready=false,timer=0,previewTimer=0,previewRequested=false;
const feedback=s=>{$("feedback").textContent=s;};
const overlay=Companion.overlay("party",{width:300,height:190},feedback);
const save=Companion.preference(v=>a2.storage.set("appearance",v),$("save-status"));
const sampleRows=[{name:"Preview · Ally",position:true,dead:false},{name:"Player A",position:true,dead:false},{name:"Shiro",position:true,dead:true},{name:"Player B",position:false,dead:true},{name:"Player C",position:null,dead:null}];
function render(){if(!ready)return;overlay(previewTimer?{rows:sampleRows,opacity:prefs.opacity,preview:true}:prefs.overlay&&rows.length?{rows,opacity:prefs.opacity}:null);}
function clearRows(){clearTimeout(timer);timer=0;rows=[];render();}
function stopPreview(){if(!previewTimer)return;clearTimeout(previewTimer);previewTimer=0;$("preview").textContent="Preview / position";$("preview-status").textContent="Preview ended. Panel position is saved automatically.";render();}
function startPreview(){if(!ready){previewRequested=true;return;}if(previewTimer){stopPreview();return;}if(prefs.lock){$("preview-status").textContent="Unlock the panel before dragging.";return;}if(rows.length&&prefs.overlay){$("preview-status").textContent="Live party panel is already visible. Drag it to move.";return;}previewTimer=setTimeout(stopPreview,30000);$("preview").textContent="Close preview";$("preview-status").textContent="Drag the sample party panel to move it. Preview closes after 30 seconds.";render();}
$("preview").onclick=startPreview;a2.on("companionTask",task=>{if(task==="preview")startPreview();});a2.on("companionPreview",v=>{if(v===true&&!previewTimer)startPreview();});
a2.on("clericRoster",data=>{rows=(Array.isArray(data)?data:Array.isArray(data?.rows)?data.rows:[]).slice(0,5);if(rows.length&&prefs.overlay&&previewTimer)stopPreview();clearTimeout(timer);timer=rows.length?setTimeout(clearRows,2500):0;render();});
a2.on("game",data=>{if(data?.running===false)clearRows();});
$("overlay").onchange=()=>{prefs.overlay=$("overlay").checked;void save({...prefs});render();};
$("opacity").oninput=()=>{prefs.opacity=Number($("opacity").value);$("percent").textContent=prefs.opacity+"%";render();};$("opacity").onchange=()=>void save({...prefs});
$("lock").onchange=async()=>{const v=await Companion.lock($("lock"),prefs.lock,feedback);if(v!==null){prefs.lock=v;void save({...prefs});if(v&&previewTimer)stopPreview();}};
(async()=>{for(const id of ["overlay","lock","opacity","preview"])$(id).disabled=true;await a2.ready();const v=await a2.storage.get("appearance");const stored=Number(v?.opacity);prefs={overlay:v?.overlay===true,lock:v?.lock===true,opacity:Number.isFinite(stored)?Math.max(20,Math.min(100,stored)):90};await a2.widgets.lock(prefs.lock);$("overlay").checked=prefs.overlay;$("lock").checked=prefs.lock;$("opacity").value=prefs.opacity;$("percent").textContent=prefs.opacity+"%";for(const id of ["overlay","lock","opacity","preview"])$(id).disabled=false;ready=true;render();if(previewRequested){previewRequested=false;startPreview();}})().catch(e=>feedback(String(e)));
window.addEventListener("pagehide",()=>{ready=false;clearTimeout(timer);clearTimeout(previewTimer);timer=0;previewTimer=0;},{once:true});