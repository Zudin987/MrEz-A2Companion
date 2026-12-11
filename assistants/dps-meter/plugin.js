const $=id=>document.getElementById(id);
const defaults={overlay:true,lock:false,idle:false,cp:true,share:true,compact:true,motion:true,opacity:64,overall:100,scale:100,width:420,metric:"dps",record:true};
let prefs={...defaults},history=[],live=null,selected=null,ready=false,visible=false,lastSaved="",lastPaint="",lastArchive=0,peak=0,previewMode=false;
const feedback=m=>Companion.put($("feedback"),m);
const savePrefs=Companion.latest(v=>a2.storage.set("meter-prefs",v),feedback);
const saveHistory=Companion.latest(v=>a2.storage.set("meter-history",v),feedback);
const overlay=Companion.overlay("meter",{width:420,height:115},feedback);
function remember(view,force=false){
 if(!prefs.record||!view?.id||!MeterLogic.rows(view).length)return;
 const sig=view.id+":"+view.last+":"+JSON.stringify(MeterLogic.rows(view).map(r=>[r.id,r.dead,r.deaths]));
 if(sig===lastSaved)return;if(!force&&Date.now()-lastArchive<15000)return;
 history=MeterLogic.archive(history,view);lastSaved=sig;lastArchive=Date.now();void saveHistory(history);
}
function details(r){$("detail").textContent=(r.name||"Unknown")+" · "+MeterLogic.fmt(r.damage)+" total damage";
 const table=MeterRender.el("table"),head=MeterRender.el("tr");for(const label of ["Skill","Damage","Hits","Crit","Max"])head.append(MeterRender.el("th","",label));table.append(head);
 for(const s of (Array.isArray(r.skills)?r.skills:[]).slice(0,96)){const tr=MeterRender.el("tr");for(const t of [(s.name||String(s.code))+(s.dot?" · DoT":""),MeterLogic.fmt(s.damage),String(s.hits),s.hits?(s.crits/s.hits*100).toFixed(1)+"%":"—",MeterLogic.fmt(s.max)])tr.append(MeterRender.el("td","",t));table.append(tr);}
 if(r.omitted){const tr=MeterRender.el("tr");tr.append(MeterRender.el("td","","Other skills"),MeterRender.el("td","",MeterLogic.fmt(r.omitted)));table.append(tr);}
 $("skills").replaceChildren(table);}
function paint(force=false){if(!ready)return;const v=previewMode?MeterLogic.demo():selected||live;
 if(visible){const sig=JSON.stringify([v,prefs]);if(force||sig!==lastPaint){lastPaint=sig;MeterRender.render($("preview"),v,prefs,details);
 const nodes=history.map(f=>{const b=MeterRender.el("button","", (f.targetName||"Encounter")+" · "+MeterLogic.elapsed(f.duration)+" · "+MeterLogic.fmt(f.total));b.type="button";b.onclick=()=>{selected=f;paint(true)};return b;});$("history").replaceChildren(...nodes);}}
 // Only compact summaries cross the overlay bridge; skill data stays in the dashboard.
 if(!prefs.overlay||!live||prefs.idle&&live.idle){void overlay(null);return;}
 const view=live&&{...live,rows:MeterLogic.rows(live).map(({skills,omitted,...r})=>r)};void overlay({view,prefs});
}
a2.on("companionMeter",v=>{if(!ready)return;if(live?.id&&live.id!==v?.id)remember(live,true);if(live?.id!==v?.id)peak=0;live=v&&typeof v==="object"?v:null;if(live){const me=MeterLogic.rows(live).find(r=>r.own);if(Number.isFinite(me?.dps)){peak=Math.max(peak,me.dps);live={...live,peak};}remember(live,live.idle===true);}paint();});
a2.on("visible",v=>{visible=v!==false;if(visible)paint(true)});
for(const key of ["overlay","lock","idle","cp","share","compact","motion","opacity","overall","scale","width","metric","record"]){$(key).addEventListener("change",async()=>{const node=$(key),before=prefs[key],value=["opacity","overall","scale","width"].includes(key)?Number(node.value):key==="metric"?node.value:node.checked;if(key==="lock"){try{await a2.widgets.lock(value)}catch(e){node.checked=before;feedback(String(e));return;}}prefs={...prefs,[key]:value};void savePrefs(prefs);paint(true);});}
$("clear").onclick=()=>{history=[];selected=null;lastSaved=live?live.id+":"+live.last+":"+JSON.stringify(MeterLogic.rows(live).map(r=>[r.id,r.dead,r.deaths])):"";void saveHistory(history);paint(true);};
$("live").onclick=()=>{selected=null;previewMode=false;paint(true);};
$("appearance-preview").onclick=()=>{previewMode=!previewMode;$("appearance-preview").textContent=previewMode?"Return to live data":"Preview appearance";paint(true);};
a2.on("widget-message",async({name,data})=>{if(name!=="meter")return;if(data?.action==="resize"&&!prefs.lock){const width=Math.max(320,Math.min(640,Math.round(Number(data.width)||420)));prefs={...prefs,width};$("width").value=String(width);void savePrefs(prefs);paint(true);}else if(data?.action==="metric"){prefs={...prefs,metric:prefs.metric==="dps"?"damage":"dps"};$("metric").value=prefs.metric;void savePrefs(prefs);paint(true);}else if(data?.action==="hide"){$("overlay").checked=false;prefs={...prefs,overlay:false};void savePrefs(prefs);paint(true);}else if(data?.action==="lock"){try{await a2.widgets.lock(!prefs.lock);prefs={...prefs,lock:!prefs.lock};$("lock").checked=prefs.lock;void savePrefs(prefs);paint(true);}catch(e){feedback(String(e));}}});
async function start(){await a2.ready();const p=await a2.storage.get("meter-prefs").catch(()=>null);if(p&&typeof p==="object")prefs={...defaults,...p};const h=await a2.storage.get("meter-history").catch(()=>null);if(Array.isArray(h))history=h.filter(x=>x&&x.id&&Array.isArray(x.rows)).slice(0,30);
 for(const k of Object.keys(defaults)){const node=$(k);if(typeof defaults[k]==="boolean")node.checked=prefs[k]===true;else node.value=String(prefs[k]);}
 ready=true;if(prefs.overlay)await a2.widgets.lock(prefs.lock).catch(()=>{});paint(true);}
start().catch(e=>feedback(String(e)));