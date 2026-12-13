window.createShopVisibility = ({get, sample, storage, eligible, blockedRegions, change, expired, closeBadges}) => {
 const model=window.CompanionShopVision;
 const key="shop-appearance-samples";
 let profiles=[];
 const dimensions=rect=>rect.width+"x"+rect.height;
 let profile=null,loaded=false,training=null,trainingBusy=false,pending=null,trainingEpoch=0,committing=false;
 let verifiedGrid=false,verifiedPurchase=false;function verifyReset(){verifiedGrid=verifiedPurchase=false;for(const [id,label] of [["shop-verify-grid","Grid"],["shop-verify-purchase","Purchase"]]){const n=get(id);if(n)n.textContent=label+": not yet verified";}}
 let live=false,visible=false,state="unknown",streak=0,rect=null,timer=null,epoch=0,unknownSince=null;
 const enabled=()=>profile!==null;
 const allowed=()=>!live||(loaded&&!trainingBusy&&(!enabled()||visible));
 const labels={grid:"shop grid",purchase:"purchase panel"};
 const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const status=text=>{get("shop-vision-status").textContent=text;};
 const liveStatus=text=>{const node=get("shop-live-status");if(node&&node.textContent!==text)node.textContent=text;};
 function cancelReset(){get("shop-reset-review").hidden=true;}
 function controls(){
  cancelReset();
  const progress=get("shop-progress");
  if(progress)progress.textContent=!loaded?"Loading calibration…":training?"1/2 · Capture the purchase panel next":enabled()?"2/2 · Verify badges on the grid and purchase panel":"0/2 · Align cards, then capture the shop grid";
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
  if(nextVisible&&!verifiedGrid){verifiedGrid=true;const n=get("shop-verify-grid");if(n)n.textContent="Grid: confirmed · badges eligible";}if(next==="purchase"&&streak>=2&&!verifiedPurchase){verifiedPurchase=true;const n=get("shop-verify-purchase");if(n)n.textContent="Purchase: confirmed · badges hidden";}
  liveStatus(next==="purchase"?"Purchase panel · badges hidden":nextVisible?"Shop grid confirmed · badges eligible":next==="grid"?"Confirming shop grid…":"Unknown view · badges hidden");
  if(altered)change(frameRect);
 }
 function restart(){
  const run=++epoch;
  clearTimeout(timer);
  timer=null;
  rect=null;state="unknown";streak=0;visible=false;unknownSince=null;
  change(null);
  if(!enabled()||!live||trainingBusy||!eligible()){liveStatus(trainingBusy?"Capturing reference views…":!enabled()?"Fallback visibility active":!live?"Waiting for shop session":"Paused · game unavailable");return;}
  const poll=async()=>{
   const frame=await read();
   if(run!==epoch||!live||!eligible())return;
   const available=model.validFrame(frame);
   const match=available&&frame?.rect?profiles.find(p=>p.size===dimensions(frame.rect)):null;
   const next=available?model.classify(frame,match?.profile||profile):"unknown";
   useState(next,available?frame.rect:null);
   if(next==="unknown"){
    unknownSince??=Date.now();
    if(Date.now()-unknownSince>=2000)status("Grid unconfirmed · badges paused. Check window size or recapture both views.");
    if(Date.now()-unknownSince>=6000){expired();return;}
   }else unknownSince=null;
   timer=setTimeout(poll,!available?400:streak>=5?250:streak>=2?200:100);
  };
  timer=setTimeout(poll,100);
 }
 function watch(next){
  if(live===next)return;
  if(next)verifyReset();
  live=next;
  restart();
 }
 function invalidate(){
  if(!live||!enabled())return false;
  restart();
  return true;
 }
 async function train(kind){
  if(trainingBusy||!eligible()){status("Open Black Cloud Merchant outside the Abyss first.");return;}
  trainingBusy=true;const run=++trainingEpoch;committing=false;
  controls();
  closeBadges();
  restart();
  try{
   const delay=[4,8,12].includes(Number(get("shop-capture-delay")?.value))?Number(get("shop-capture-delay").value):4;
   status("Switch back to AION 2 with the "+labels[kind]+" visible. Sampling in "+delay+" seconds.");
   await sleep(delay*1000);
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
    status("Shop grid captured. Open an item’s purchase panel and capture it next.");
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
   status("Visual detection active. Badges show only on the confirmed shop grid.");
  }catch(error){if(run===trainingEpoch)status(error.message||String(error));}
  finally{if(run===trainingEpoch){trainingBusy=false;committing=false;controls();restart();}}
 }
 const cancel=get("shop-vision-cancel");if(cancel)cancel.onclick=()=>{if((!trainingBusy&&!training)||committing)return;trainingEpoch++;trainingBusy=false;training=null;status("Capture cancelled. Existing saved detection is unchanged.");controls();restart();};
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
   status("Pixel detection cleared. The existing shop controls are active.");
  }catch(error){status(error.message||String(error));}
  finally{trainingBusy=false;committing=false;controls();restart();}
 };
 async function load(){
  const saved=await storage.get(key).catch(()=>null);
  if(model.validProfile(saved)){profile=saved;
   profiles=Array.isArray(saved.profiles)?saved.profiles.slice(0,4).filter(p=>typeof p?.size==="string"&&model.validProfile(p.profile)):[];status("Ready · visual detection active. Badges show only on the confirmed shop grid.");}else status("Calibration required · align cards and capture both shop views. Fallback visibility remains available.");
  loaded=true;controls();restart();
 }
 controls();
 return {allowed,enabled,invalidate,load,watch};
};
