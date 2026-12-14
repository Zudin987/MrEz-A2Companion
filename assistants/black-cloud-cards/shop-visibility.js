window.createShopVisibility = ({get, sample, storage, eligible, blockedRegions, change, expired, closeBadges}) => {
 const model=window.CompanionShopVision;
 const key="shop-appearance-samples";
 let profiles=[];
 const dimensions=rect=>rect.width+"x"+rect.height;
 let profile=null,loaded=false,training=null,trainingBusy=false,pending=null,trainingEpoch=0,committing=false;
 let verifiedGrid=false,verifiedPurchase=false;function verifyReset(){verifiedGrid=verifiedPurchase=false;for(const [id,label] of [["shop-verify-grid","Grid"],["shop-verify-purchase","Purchase"]]){const n=get(id);if(n)n.textContent=label+": not yet verified";}}
 let live=false,visible=false,state="unknown",streak=0,rect=null,timer=null,epoch=0,unknownSince=null,confirmedSession=false;
 const enabled=()=>profile!==null;
 const allowed=()=>!live||(loaded&&!trainingBusy&&(!enabled()||visible));
 const labels={grid:"shop grid",purchase:"purchase window"};
 const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const status=text=>{get("shop-vision-status").textContent=text;};
 const liveStatus=text=>{const node=get("shop-live-status");if(node&&node.textContent!==text)node.textContent=text;};
 function cancelReset(){get("shop-reset-review").hidden=true;}
 function controls(){
  cancelReset();
  const progress=get("shop-progress");
  if(progress){const phase=!loaded?"loading":training?"purchase":enabled()?"ready":"grid";progress.dataset.phase=phase;progress.textContent=({loading:"Loading...",purchase:"Step 2 of 2 - Capture purchase window",ready:"Setup complete",grid:"Step 1 of 2 - Capture shop grid"})[phase];}
  get("shop-vision-grid").disabled=!loaded||trainingBusy;
  get("shop-vision-purchase").disabled=!loaded||trainingBusy||!training;
  get("shop-vision-reset").disabled=!loaded||trainingBusy||!profile;
  const cancel=get("shop-vision-cancel");if(cancel)cancel.hidden=(!trainingBusy&&!training)||committing;
   const fallback=get("shop-fallback");if(fallback)fallback.hidden=enabled();
 }
 async function read(){
  pending??=Promise.resolve().then(sample).catch(()=>null).finally(()=>{pending=null;});
  return pending;
 }
 function useState(next,frameRect=null){
  const moved=frameRect&&!model.sameRect(frameRect,rect);
  if(moved){
   if(rect&&dimensions(rect)!==dimensions(frameRect))verifyReset();
   rect=frameRect;
   state="unknown";
   streak=0;
  }
  streak=next===state?streak+1:1;
  state=next;
  const nextVisible=next==="grid"&&streak>=2;
  const altered=nextVisible!==visible||moved;
  visible=nextVisible;
  if(nextVisible||next==="purchase"&&streak>=2)confirmedSession=true;
  if(nextVisible&&!verifiedGrid){verifiedGrid=true;const n=get("shop-verify-grid");if(n)n.textContent="Grid: confirmed · badges eligible";}if(next==="purchase"&&streak>=2&&!verifiedPurchase){verifiedPurchase=true;const n=get("shop-verify-purchase");if(n)n.textContent="Purchase: confirmed · badges hidden";}
  liveStatus(next==="purchase"?"Purchase window - badges hidden":nextVisible?"Shop grid confirmed - badges visible":next==="grid"?"Checking shop grid...":confirmedSession?"Shop not visible - badges hidden":"Checking for shop...");
  if(altered)change(frameRect);
 }
 function restart(){
  const run=++epoch;
  clearTimeout(timer);
  timer=null;
  rect=null;state="unknown";streak=0;visible=false;unknownSince=null;
  change(null);
  if(!enabled()||!live||trainingBusy||!eligible()){liveStatus(trainingBusy?"Capturing reference views…":!enabled()?"Fallback visibility active":!live?"Detection idle - open the shop normally":"Paused - game unavailable");return;}
  const poll=async()=>{
   const frame=await read();
   if(run!==epoch||!live||!eligible())return;
   const available=model.validFrame(frame);
   const match=available&&frame?.rect?profiles.find(p=>p.size===dimensions(frame.rect)):null;
   const next=available?model.classify(frame,match?.profile||profile):"unknown";
   useState(next,available?frame.rect:null);
   if(next==="unknown"){
    unknownSince??=Date.now();
    // An ordinary menu, closed shop, or lost focus is not a calibration error.
    // Unconfirmed probes end quickly; a confirmed session gets a short grace period.
    if(Date.now()-unknownSince>=(confirmedSession?6000:2500)){liveStatus("Detection idle - shop not visible");expired();return;}
   }else unknownSince=null;
   timer=setTimeout(poll,!available?400:streak>=5?250:streak>=2?200:100);
  };
  timer=setTimeout(poll,100);
 }
 function watch(next){
  if(live===next)return;
  if(next)verifyReset();
  confirmedSession=false;
  live=next;
  restart();
 }
 function invalidate(){
  if(!live||!enabled())return false;
  restart();
  return true;
 }
 async function train(kind){
  if(trainingBusy||!eligible()){status("Align cards first, then open Black Cloud outside the Abyss.");return;}
  trainingBusy=true;const run=++trainingEpoch;committing=false;
  controls();
  closeBadges();
  restart();
  try{
   const delay=[4,8,12].includes(Number(get("shop-capture-delay")?.value))?Number(get("shop-capture-delay").value):4;
   for(let remaining=delay;remaining>0;remaining--){
    if(run!==trainingEpoch)return;
    status("Switch to AION 2. Show the "+labels[kind]+". Capturing in "+remaining+"s...");
    await sleep(1000);
   }
   if(run!==trainingEpoch)return;
   if(!eligible())throw new Error("Open the shop in the foreground and try again.");
   const first=await read();
   if(run!==trainingEpoch)return;
   await sleep(180);
   if(run!==trainingEpoch)return;
   const second=await read();
   if(run!==trainingEpoch)return;
   if(![first,second].every(model.validFrame)||!model.sameRect(first.rect,second.rect))
    throw new Error("The game window was unavailable or moved. Keep it in front and try again.");
   if(kind==="grid"){
    training=[first,second];
    status("Grid saved. Open an item, then capture the purchase window.");
    return;
   }
   const blocked=model.blockedPoints(first.rect,blockedRegions(first.rect));
   const next=model.learn(training,[first,second],blocked);
   if(!next)throw new Error("The two views could not be distinguished. Keep the same game window size and capture both views again.");
   const size=dimensions(first.rect);
   const saved=[{size,profile:next},...profiles.filter(p=>p.size!==size)].slice(0,4);
   committing=true;controls();await storage.set(key,{...next,profiles:saved});
   profiles=saved;
   profile=next;verifyReset();
   training=null;
   status("Visual detection active. Setup complete.");
  }catch(error){if(run===trainingEpoch)status(error.message||String(error));}
  finally{if(run===trainingEpoch){trainingBusy=false;committing=false;controls();restart();}}
 }
 const cancel=get("shop-vision-cancel");if(cancel)cancel.onclick=()=>{if((!trainingBusy&&!training)||committing)return;trainingEpoch++;trainingBusy=false;training=null;status("Cancelled. Saved setup unchanged.");controls();restart();};
 get("shop-vision-grid").onclick=()=>void train("grid");
 get("shop-vision-purchase").onclick=()=>{if(training)void train("purchase");};
 get("shop-vision-reset").onclick=()=>{
  if(trainingBusy||!profile)return;
  get("shop-reset-review").hidden=false;get("shop-reset-keep").focus();
 };
 get("shop-reset-keep").onclick=()=>{cancelReset();get("shop-vision-reset").focus();};
 const resetSection=get("shop-vision-reset").closest("details");
 resetSection?.addEventListener("toggle",()=>{if(!resetSection.open)cancelReset();});
 get("shop-reset-confirm").onclick=async()=>{
  if(trainingBusy||!profile||get("shop-reset-review").hidden)return;
  trainingBusy=true;committing=true;
  controls();
  try{
   await storage.set(key,null);
   training=null;
   profile=null;profiles=[];verifyReset();
   status("Setup cleared. Compatibility mode is active.");
  }catch(error){status(error.message||String(error));}
  finally{trainingBusy=false;committing=false;controls();restart();}
 };
 async function load(){
  const saved=await storage.get(key).catch(()=>null);
  if(model.validProfile(saved)){profile=saved;
   profiles=Array.isArray(saved.profiles)?saved.profiles.slice(0,4).filter(p=>typeof p?.size==="string"&&model.validProfile(p.profile)):[];status("Visual detection active. Setup complete.");}else status("Not set up yet. Align cards, then capture both views.");
  loaded=true;controls();restart();
 }
 controls();
 return {allowed,enabled,invalidate,load,watch};
};
