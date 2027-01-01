const $=id=>document.getElementById(id);
let prefs={overlay:false,lock:false,opacity:90,mode:"strip",alignment:"auto",manual:null},rows=[],ready=false,timer=0,previewTimer=0,previewRequested=false;
const feedback=s=>{$("feedback").textContent=s;};
const overlay=Companion.overlay("party",{width:600,height:28},feedback);
const nativeOverlay=Companion.overlay("native-party",{width:300,height:300},message=>{
 feedback(message);
 if(message){
  $("align-status").textContent="Native overlay: "+String(message).slice(0,150);
  // A focus change can invalidate physical placement after OCR succeeds.
  // Close the stale window and retry from a fresh foreground observation.
  if(message.startsWith("Overlay paused")){nextCheck=0;lastAttempt=0;void present(null,null);scheduleNativeRetry();}
 }
});
let alignBusy=false,alignEpoch=0,testUntil=0,testStarted=0,testKind=null,testTimer=0,nativeRetryTimer=0,nextCheck=0,lastAttempt=0,rosterStatus="Waiting for packet party roster";
function cancelNativeTest(){clearTimeout(testTimer);testTimer=0;testUntil=0;testKind=null;}
function scheduleTest(){if(testTimer||!testKind)return;testTimer=setTimeout(()=>{testTimer=0;render();},900);}
function scheduleNativeRetry(){if(nativeRetryTimer||!prefs.overlay||prefs.mode!=="native"||previewTimer||testKind||!rows.some(r=>r.dead===true||r.position===false))return;nativeRetryTimer=setTimeout(()=>{nativeRetryTimer=0;lastAttempt=0;render();},1800);}
function clearNativeRetry(){clearTimeout(nativeRetryTimer);nativeRetryTimer=0;}

const present=ClericAlignment.exclusiveOverlay({strip:overlay,native:nativeOverlay});
const save=Companion.preference(v=>a2.storage.set("appearance",v),$("save-status"));
const sampleRows=[
 {name:"Preview · Ally",position:true,dead:false},
 {name:"Out of range",position:false,dead:false},
 {name:"Unknown range",position:null,dead:null},
 {name:"Dead ally",position:true,dead:true}
];
function render(){
 if(!ready)return;
 if(testKind&&Date.now()>=testUntil){cancelNativeTest();alignEpoch++;lastAttempt=0;nextCheck=0;}
 const testing=Boolean(testKind);
 const active=prefs.overlay&&rows.length&&!previewTimer;
 if(!prefs.overlay||prefs.mode!=="native"||previewTimer){
  cancelNativeTest();clearNativeRetry();nextCheck=0;alignEpoch++;
  void present("strip",previewTimer?{rows:sampleRows,opacity:prefs.opacity,preview:true}:active?{rows,opacity:prefs.opacity}:null);return;
 }
 if(!testing&&!rows.length){clearNativeRetry();void present(null,null);$("align-status").textContent=rosterStatus+" · Visual tests available.";return;}
 const needed=rows.some(r=>r.dead===true||r.position===false);
 if(!needed&&testUntil<=Date.now()){
  void present(null,null);
  if(Date.now()<nextCheck)return;
  nextCheck=Date.now()+6000;
 }
 // Native mode never silently opens the separate strip. Keep retrying alignment.
 if(alignBusy||Date.now()-lastAttempt<850){if(testing)scheduleTest();return;}
 void align();
}
async function align(){
 alignBusy=true;lastAttempt=Date.now();const epoch=alignEpoch,signature=ClericAlignment.key(rows),testing=testKind,names=testing?[]:rows.map(r=>r.name);
 const valid=()=>ready&&epoch===alignEpoch&&prefs.overlay&&prefs.mode==="native"&&!previewTimer&&(testing?testKind===testing&&Date.now()<testUntil:!testKind&&ClericAlignment.key(rows)===signature);
 try{
  const manual=!testing&&prefs.alignment==="manual"?ClericAlignment.manualRects(prefs.manual,rows):null;
  const sample=!testing&&prefs.alignment==="manual"&&!manual?null:await a2.clericAlign(names,manual);
  if(!valid())return;
  if(sample?.diagnostic){const detail=String(sample.diagnostic).slice(0,180);$("align-status").textContent=detail+" · retrying automatically.";if(!testing)scheduleNativeRetry();return;}
  if(testing){
   const phase=Math.floor((Date.now()-testStarted)/2500);
   const view=ClericAlignment.testPayload(sample,prefs.opacity,testing==="icons",phase);
   void present(view?"native":null,view);
   $("align-status").textContent=view?"Visual test · "+view.rows.length+" icon positions · "+(testing==="icons"?"Simulated alerts":"Alignment outline")+" · "+rosterStatus:"No party icon geometry detected. Check that the party panel is visible, then retry.";
   return;
  }
  if(sample?.preview===true)return; // anonymous test rows must never be consumed as live roster data
  const targets=rows.filter(row=>row.dead===true||row.position===false);
  const points=Array.isArray(sample?.positions)?sample.positions:[];
  const matched=rows.filter(row=>points.filter(p=>p.name===row.name).length===1);
  const stateDetail=" · Death "+rows.filter(r=>r.dead===true).length+" · Far "+rows.filter(r=>r.position===false).length+" · Unknown health "+rows.filter(r=>r.dead==null).length+" · Unknown range "+rows.filter(r=>r.position==null).length;
  const details=sample?.alignmentSource?" · "+sample.alignmentSource+(Array.isArray(sample.region)?" · ROI "+sample.region.join(", "):""):"";
  const view=matched.length?ClericAlignment.payload(sample,matched,prefs.opacity):null;
  const visibleTargets=targets.filter(row=>matched.includes(row));
  if(!testing&&!targets.length){
   clearNativeRetry();void present(null,null);
   $("align-status").textContent=view?"Located "+matched.length+"/"+rows.length+" teammates. No verified alerts."+details+stateDetail:"Waiting for party icons in the foreground game."+stateDetail;
   return;
  }
  if(view&&visibleTargets.length){clearNativeRetry();void present("native",view);$("align-status").textContent="Native overlay active · located "+matched.length+"/"+rows.length+" teammate icons."+details+stateDetail+(visibleTargets.length<targets.length?" · Retrying unmatched alerts.":"");}
  else{void present(null,null);$("align-status").textContent=prefs.alignment==="manual"&&!manual?"Reconfirm manual order and geometry for this party.":"Party rows received, but icon alignment is not verified · "+stateDetail;scheduleNativeRetry();}
 }catch(e){if(valid()){void present(null,null);$("align-status").textContent="Native alignment error: "+String(e?.message||e).slice(0,140)+" · retrying automatically.";if(!testing)scheduleNativeRetry();}}
 finally{alignBusy=false;if(testKind)scheduleTest();if(epoch!==alignEpoch&&ready&&prefs.overlay&&prefs.mode==="native"&&(rows.length||testKind)&&!previewTimer)render();}
}
const retryAlignment=$("retry-alignment");
function startNativeTest(kind){
 if(!ready||!prefs.overlay||prefs.mode!=="native"){$("align-status").textContent="Enable the native overlay first.";return;}
 cancelNativeTest();testKind=kind;testStarted=Date.now();testUntil=testStarted+12000;nextCheck=0;lastAttempt=0;
 $("align-status").textContent="Return to AION 2 within 12 seconds · "+(kind==="icons"?"simulated alerts":"visual alignment")+" · live roster not required.";
 alignEpoch++;render();scheduleTest();
}
retryAlignment.onclick=()=>startNativeTest("alignment");
function syncMode(){
 retryAlignment.hidden=prefs.mode!=="native";
 $("preview").textContent=prefs.mode==="native"?"Test native icons":previewTimer?"Close preview":"Preview / position";
 $("strip-lock").hidden=prefs.mode==="native";
 $("mode").value=prefs.mode;$("alignment").value=prefs.alignment;$("native-settings").hidden=prefs.mode!=="native";$("manual-settings").hidden=prefs.mode!=="native"||prefs.alignment!=="manual";
}
$("mode").onchange=()=>{alignEpoch++;prefs.mode=$("mode").value==="native"?"native":"strip";if(previewTimer)stopPreview();syncMode();void save({...prefs});render();};
$("alignment").onchange=()=>{alignEpoch++;prefs.alignment=$("alignment").value==="manual"?"manual":"auto";syncMode();void save({...prefs});render();};
$("calibrate").onclick=()=>{
 const order=$("order").value.split(",").map(s=>s.trim()).filter(Boolean);
 const n=id=>Number($(id).value)/100;
 const manual={roster:ClericAlignment.key(rows),order,x:n("manual-x"),y:n("manual-y"),pitch:n("manual-pitch"),height:n("manual-height"),width:n("manual-height")*5};
 if(!rows.length||!ClericAlignment.manualRects(manual,rows)){$("align-status").textContent="Enter each current teammate once and valid percentages.";return;}
 prefs.manual=manual;alignEpoch++;void save({...prefs});render();
};
function stopPreview(){if(!previewTimer)return;clearTimeout(previewTimer);previewTimer=0;$("preview").textContent=prefs.mode==="native"?"Test native icons":"Preview / position";$("preview-status").textContent="Preview ended. Overlay position is saved automatically.";render();}
function startPreview(){
 if(!ready){previewRequested=true;return;}
 if(prefs.mode==="native"){startNativeTest("icons");return;}
 if(previewTimer){stopPreview();return;}
 if(prefs.lock){$("preview-status").textContent="Unlock the overlay before dragging.";return;}
 if(rows.length&&prefs.overlay&&prefs.mode==="strip"){$("preview-status").textContent="Live roster is already visible. Drag it to move.";return;}
 previewTimer=setTimeout(stopPreview,30000);
 $("preview").textContent="Close preview";$("preview-status").textContent="Drag the sample roster to move it. Preview closes after 30 seconds.";render();
}
$("preview").onclick=startPreview;
a2.on("companionTask",task=>{if(task==="preview")startPreview();});
a2.on("companionPreview",value=>{if(value===true&&!previewTimer)startPreview();});
function clearRows(){clearTimeout(timer);timer=0;clearNativeRetry();rows=[];render();}
a2.on("clericRoster",data=>{const next=(Array.isArray(data)?data:Array.isArray(data?.rows)?data.rows:[]).slice(0,5);rosterStatus=typeof data?.status==="string"?data.status:next.length?"Packet roster received":"Waiting for packet party roster";if(ClericAlignment.key(next)!==ClericAlignment.key(rows)&&!testKind){nextCheck=0;lastAttempt=0;alignEpoch++;}if(next.some((r,i)=>r.dead!==rows[i]?.dead||r.position!==rows[i]?.position)){lastAttempt=0;}rows=next;if(rows.length&&prefs.overlay&&previewTimer)stopPreview();clearTimeout(timer);timer=rows.length?setTimeout(clearRows,2500):0;render();});
a2.on("game",data=>{if(data?.running===false){cancelNativeTest();rosterStatus="Waiting for game";clearRows();}});
$("overlay").onchange=()=>{prefs.overlay=$("overlay").checked;void save({...prefs});render();};
$("opacity").oninput=()=>{prefs.opacity=Number($("opacity").value);$("percent").textContent=prefs.opacity+"%";render();};
$("opacity").onchange=()=>void save({...prefs});
$("lock").onchange=async()=>{const v=await Companion.lock($("lock"),prefs.lock,feedback);if(v!==null){prefs.lock=v;void save({...prefs});if(v&&previewTimer)stopPreview();}};
(async()=>{for(const id of ["overlay","lock","opacity","preview","mode","alignment","calibrate"])$(id).disabled=true;await a2.ready();const v=await a2.storage.get("appearance");const stored=Number(v?.opacity);prefs={overlay:v?.overlay===true,lock:v?.lock===true,opacity:Number.isFinite(stored)?Math.max(20,Math.min(100,stored)):90,mode:v?.mode==="native"?"native":"strip",alignment:v?.alignment==="manual"?"manual":"auto",manual:v?.manual??null};syncMode();if(prefs.manual){$("order").value=Array.isArray(prefs.manual.order)?prefs.manual.order.join(", "):"";for(const id of ["x","y","pitch","height"])if(Number.isFinite(prefs.manual[id]))$("manual-"+id).value=prefs.manual[id]*100;}if(prefs.mode==="native"&&a2.widgets.close)await a2.widgets.close("party").catch(()=>{});await a2.widgets.lock(prefs.lock);$("overlay").checked=prefs.overlay;$("lock").checked=prefs.lock;$("opacity").value=prefs.opacity;$("percent").textContent=prefs.opacity+"%";for(const id of ["overlay","lock","opacity","preview","mode","alignment","calibrate"])$(id).disabled=false;ready=true;render();if(previewRequested){previewRequested=false;startPreview();}})().catch(e=>feedback(String(e)));
window.addEventListener("pagehide",()=>{ready=false;alignEpoch++;cancelNativeTest();clearNativeRetry();clearTimeout(timer);clearTimeout(previewTimer);timer=0;previewTimer=0;},{once:true});
