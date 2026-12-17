const $ = id => document.getElementById(id);
const label = (value, unit) => Number.isFinite(value) ? `${Math.round(value)} ${unit}` : "—";
const days = new Map();
let visible = false;
let prefs = {overlay: false, lock: false};
let live = {};
let captureFps = true;
let recordDaily = true;
let ready = false;
let rows = new Map();
let lastVisible = [];
const dirtyDays = new Set();
function daySignature(day){return JSON.stringify([day?.ping,day?.fps].map(m=>m?[m.average,m.min,m.max,m.count]:null));}
let configBusy = false;
const feedback = message => Companion.put($("feedback"), message);
const savePrefs = Companion.preference(value => a2.storage.set("appearance", value), $("save-state"));
const overlay = Companion.overlay("performance", {width: 215, height: 48}, feedback);

function setDay(day) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day?.day ?? "")) return;
  if (day.ping || day.fps) {
    if(daySignature(days.get(day.day))!==daySignature(day))dirtyDays.add(day.day);
    days.set(day.day, day);
    // Bound the retained history even if the dashboard is never opened.
    if(days.size>60){const oldest=[...days.keys()].sort().slice(0,days.size-60);for(const key of oldest){days.delete(key);dirtyDays.delete(key);}}
  }
}

let trendSignature="";
function renderTrend(){
 if(!visible||!$("weekly-trend").open)return;
 const base=new Date(),keys=[];
 for(let i=6;i>=0;i--){const d=new Date(base.getFullYear(),base.getMonth(),base.getDate()-i);keys.push([d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-"));}
 const signature=JSON.stringify(keys.map(k=>[k,days.get(k)?.ping?.average,days.get(k)?.fps?.average]));if(signature===trendSignature)return;trendSignature=signature;
 const nodes=keys.map(day=>{const el=document.createElement("div");el.className="trend-day";const data=days.get(day);for(const [tag,cls,value] of [["small","",day.slice(5)],["strong","ping-value",label(data?.ping?.average,"ms")],["strong","fps-value",label(data?.fps?.average,"FPS")]]){const n=document.createElement(tag);n.className=cls;n.textContent=value;el.append(n);}el.title=day;return el;});$("trend-grid").replaceChildren(...nodes);
}
$("weekly-trend").addEventListener("toggle",renderTrend);
function dailyCsv(values){
 const number=v=>Number.isFinite(v)?String(v):"";
 const header="date,ping_avg_ms,ping_min_ms,ping_max_ms,ping_samples,fps_avg,fps_min,fps_max,fps_samples";
 return [header,...[...values].filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d?.day??"")).sort((a,b)=>a.day.localeCompare(b.day)).slice(-60).map(d=>[d.day,...["ping","fps"].flatMap(k=>["average","min","max","count"].map(m=>number(d[k]?.[m])))].join(","))].join("\r\n");
}
$("export-csv").onclick=()=>{Companion.put($("copy-status"),"");const out=$("csv-output");out.value=dailyCsv(days.values());$("history-export").hidden=false;out.focus();out.select();};
function renderHistory() {
  const keys = [...days.keys()].sort().reverse();
  keys.slice(60).forEach(key => days.delete(key));
  if (keys.slice(0, 60).join() !== lastVisible.join()) {
    lastVisible = keys.slice(0, 60);
    const previousRows=rows;
    rows = new Map(lastVisible.map(day => {
      if(previousRows.has(day))return [day,previousRows.get(day)];
      dirtyDays.add(day);
      const row = document.createElement("tr");
      const date = document.createElement("th");
      date.scope = "row";
      date.textContent = day;
      const cell=()=>{const td=document.createElement("td"),average=document.createElement("strong"),detail=document.createElement("small");detail.className="perf-sample-range";td.append(average,detail);return {td,average,detail}};
      const ping=cell(),fps=cell();
      row.append(date,ping.td,fps.td);
      return [day,{row,ping,fps}];
    }));
    $("days").replaceChildren(...Array.from(rows.values(), entry => entry.row));
  }
  for (const day of dirtyDays) {
    const row=rows.get(day);if(!row)continue;
    const data = days.get(day);
    for (const [key, unit] of [["ping", "ms"], ["fps", "FPS"]]) {
      const metric = data[key];
      Companion.put(row[key].average,label(metric?.average,unit));
      const detail=metric&&Number.isFinite(metric.min)&&Number.isFinite(metric.max)&&Number.isFinite(metric.count)?`${metric.min}–${metric.max} · ${metric.count} samples`:"";
      Companion.put(row[key].detail,detail);row[key].detail.hidden=!detail;
      row[key].td.title=detail;
    }
  }
  dirtyDays.clear();
  $("empty").hidden = days.size > 0;
  $("history").hidden = days.size === 0;$("export-csv").disabled=days.size===0;
  renderTrend();
}

function render() {
  if (visible) {
    Companion.put($("ping"), live.transition&&!Number.isFinite(live.ping)?"Loading…":label(live.ping, "ms"));
    $("ping").title=Number.isFinite(live.ping)&&Number.isFinite(live.pingAt)?"Measured "+new Date(live.pingAt).toLocaleTimeString()+" · "+Math.max(0,Math.floor((Date.now()-live.pingAt)/1000))+"s ago":"Waiting for a fresh game ping response";
    Companion.put($("fps"), label(live.fps, "FPS"));
    Companion.put($("jitter"), label(live.jitter, "ms"));$("jitter").title="Variation in ping, measured in milliseconds. Lower variation generally means a more stable connection.";
    const note = {
      needsAdmin: "Windows administrator access is required to sample game FPS.",
      unsupported: "Game FPS tracking is unavailable on this system.",
      noGame: "Waiting for AION 2.",
      waiting: "Waiting for game frames.",
      off: "FPS sampling is off. Enable Sample game FPS for this panel and the DPS Meter."
    }[live.fpsState] || "";
    Companion.put($("fps-note"), note);Companion.put($("performance-summary"),!live.game?"Start AION 2 to see live readings.":live.transition&&!Number.isFinite(live.ping)?"Loading after map change.":[Number.isFinite(live.ping)?"Ping "+Math.round(live.ping)+" ms":"Waiting for ping",Number.isFinite(live.fps)?Math.round(live.fps)+" FPS":"FPS unavailable",Number.isFinite(live.jitter)?"Ping variation "+Math.round(live.jitter)+" ms":"Ping variation unavailable"].join(" · "));
    $("admin").hidden = live.fpsState !== "needsAdmin";
    if (!configBusy) { $("record-fps").checked = captureFps; $("record-daily").checked = recordDaily; }
    renderHistory();
  }
  if (ready) void overlay(prefs.overlay && live.game ? {ping: live.transition&&!Number.isFinite(live.ping)?"Loading…":label(live.ping, "ms"), fps: label(live.fps, "FPS"), captureFps} : null);
}

function sample(data) {
  if (!data || typeof data.game !== "boolean") return;
  live = data;
  if (!configBusy) {
    captureFps = data.captureFps !== false;
    if(typeof data.recordDaily==="boolean")recordDaily=data.recordDaily;
  }
  setDay(data.today);
  setDay(data.extra);
  render();
}
a2.on("companionPerformance", sample);
a2.on("game", data => {if(data?.running===false&&live.game){live={...live,game:false,ping:null,fps:null,jitter:null,transition:false,fpsState:"noGame"};render();}});
a2.on("performanceInitial", data => {
  for (const item of (Array.isArray(data?.history) ? data.history : []).slice(0, 60)) setDay(item);
  captureFps = data?.captureFps !== false;
  recordDaily = data?.recordDaily !== false;
  sample(data?.live);
  render();
});
a2.on("visible", value => { visible = value !== false; if (visible) render(); });
for(const id of ["record-fps","record-daily"]){
  $(id).addEventListener("change", async event => {
    if(configBusy)return;
    const desired=event.target.checked;
    configBusy=true;
    $("record-fps").disabled=$("record-daily").disabled=true;
    try {
      if(id==="record-fps"){
        await a2.performanceFps(desired);
        captureFps=desired;
        if(!desired)live={...live,fps:null,fpsState:"off"};
      }else{
        await a2.performanceDaily(desired);
        recordDaily=desired;
      }
    }catch(error){feedback(String(error.message||error));}
    finally{
      configBusy=false;
      $("record-fps").disabled=$("record-daily").disabled=false;
      render();
    }
  });
}
$("admin").addEventListener("click", () => a2.fpsAdmin().catch(error => feedback(String(error.message || error))));
$("overlay").addEventListener("change", event => {
  prefs.overlay = event.target.checked;
  void savePrefs(prefs);
  render();
});
$("lock").addEventListener("change", async event => {
  const value=await Companion.lock(event.target,prefs.lock,feedback);
  if(value!==null){prefs.lock=value;void savePrefs(prefs);}
});

$("reset-display").onclick=async()=>{
  if(!ready||$("lock").disabled)return;
  $("overlay").disabled=$("lock").disabled=$("reset-display").disabled=true;
  try{
    if(prefs.lock)await a2.widgets.lock(false);
    prefs={overlay:false,lock:false};
    $("lock").checked=$("overlay").checked=false;
    void savePrefs(prefs);render();
  }catch(error){feedback("Could not unlock the overlay. "+String(error.message||error));}
  finally{$("overlay").disabled=$("lock").disabled=$("reset-display").disabled=false;}
};
async function readAppearance(storage,lock) {
  const saved=await storage.get("appearance");
  if(saved!=null&&(typeof saved!=="object"||Array.isArray(saved)))throw Error("Invalid saved appearance");
  const next={overlay:saved?.overlay===true,lock:saved?.lock===true};
  // Do not expose an unlocked overlay when the stored lock could not be applied.
  if(next.overlay)await lock(next.lock);
  return next;
}
let appearanceTimer=null,appearanceClosed=false,appearanceAttempts=0;
async function loadAppearance(){
  if(appearanceClosed)return;
  try{
    const next=await readAppearance(a2.storage,value=>a2.widgets.lock(value));
    if(appearanceClosed)return;
    prefs=next;$("overlay").checked=prefs.overlay;$("lock").checked=prefs.lock;
    ready=true;$("overlay").disabled=$("lock").disabled=$("reset-display").disabled=false;
    if(appearanceAttempts)feedback("");
    render();
  }catch(error){
    if(appearanceClosed)return;
    const delays=[1000,3000,8000],delay=delays[appearanceAttempts++];
    feedback("Appearance unavailable. Saved preferences are protected. "+(delay?"Retrying automatically. ":"Restart Companion to retry. ")+String(error.message||error));
    if(delay)appearanceTimer=setTimeout(()=>{appearanceTimer=null;void loadAppearance();},delay);
  }
}
async function start() {
  // Live readings and daily history remain independent from appearance loading.
  $("overlay").disabled=$("lock").disabled=$("reset-display").disabled=true;
  await a2.ready();
  await loadAppearance();
}
window.addEventListener("pagehide",()=>{appearanceClosed=true;clearTimeout(appearanceTimer);},{once:true});
start().catch(error => feedback(String(error.message || error)));
$("copy-csv").onclick=async()=>{
 const out=$("csv-output");
 out.focus();out.select();
 let copied=false;
 try{await navigator.clipboard.writeText(out.value);copied=true;}
 catch{try{copied=document.execCommand("copy");}catch{}}
 Companion.put($("copy-status"),copied?"CSV copied.":"Press Ctrl+C to copy the selected CSV.");
};
a2.on("companionTask",task=>{
 if(task!=="csv")return;
 $("history-actions").open=true;
 const button=$("export-csv");
 const target=button.disabled?$("empty"):button;
 if(button.disabled)target.tabIndex=-1;
 target.focus({preventScroll:true});target.scrollIntoView({block:"center"});
});
