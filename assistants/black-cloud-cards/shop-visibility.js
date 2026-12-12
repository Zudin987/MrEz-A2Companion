window.createShopVisibility = ({get, sample, storage, eligible, blockedRegions, change, expired, closeBadges}) => {
 const model=window.CompanionShopVision;
 const key="shop-appearance-samples";
 let profile=null,loaded=false,training=null,trainingBusy=false,pending=null;
 let live=false,visible=false,state="unknown",streak=0,rect=null,timer=null,epoch=0,unknownSince=null;
 const enabled=()=>profile!==null;
 const allowed=()=>!live||(loaded&&!trainingBusy&&(!enabled()||visible));
 const labels={grid:"shop grid",purchase:"purchase panel"};
 const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const status=text=>{get("shop-vision-status").textContent=text;};
 function controls(){
  get("shop-vision-grid").disabled=!loaded||trainingBusy;
  get("shop-vision-purchase").disabled=!loaded||trainingBusy||!training;
  get("shop-vision-reset").disabled=!loaded||trainingBusy||(!profile&&!training);
   const fallback=get("shop-fallback");if(fallback)fallback.hidden=enabled();
 }
 async function read(){
  pending??=Promise.resolve().then(sample).catch(()=>null).finally(()=>{pending=null;});
  return pending;
 }
 function useState(next,frameRect=null){
  const moved=frameRect&&!model.sameRect(frameRect,rect);
  if(moved){
   rect=frameRect;
   state="unknown";
   streak=0;
  }
  streak=next===state?streak+1:1;
  state=next;
  const nextVisible=next==="grid"&&streak>=2;
  const altered=nextVisible!==visible||moved;
  visible=nextVisible;
  if(altered)change(frameRect);
 }
 function restart(){
  const run=++epoch;
  clearTimeout(timer);
  timer=null;
  rect=null;state="unknown";streak=0;visible=false;unknownSince=null;
  change(null);
  if(!enabled()||!live||trainingBusy||!eligible())return;
  const poll=async()=>{
   const frame=await read();
   if(run!==epoch||!live||!eligible())return;
   const available=model.validFrame(frame);
   const next=available?model.classify(frame,profile):"unknown";
   useState(next,available?frame.rect:null);
   if(next==="unknown"){
    unknownSince??=Date.now();
    if(Date.now()-unknownSince>=6000){expired();return;}
   }else unknownSince=null;
   timer=setTimeout(poll,!available?400:streak>=5?250:streak>=2?200:100);
  };
  timer=setTimeout(poll,100);
 }
 function watch(next){
  if(live===next)return;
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
  trainingBusy=true;
  controls();
  closeBadges();
  restart();
  try{
   status("Switch back to AION 2 with the "+labels[kind]+" visible. Sampling in 4 seconds.");
   await sleep(4000);
   if(!eligible())throw new Error("Open the shop in the foreground and try again.");
   const first=await read();
   await sleep(180);
   const second=await read();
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
   await storage.set(key,next);
   profile=next;
   training=null;
   status("Visual detection active. Badges show only on the confirmed shop grid.");
  }catch(error){status(error.message||String(error));}
  finally{trainingBusy=false;controls();restart();}
 }
 get("shop-vision-grid").onclick=()=>void train("grid");
 get("shop-vision-purchase").onclick=()=>{if(training)void train("purchase");};
 get("shop-vision-reset").onclick=async()=>{
  if(trainingBusy)return;
  trainingBusy=true;
  controls();
  try{
   await storage.set(key,null);
   training=null;
   profile=null;
   status("Pixel detection cleared. The existing shop controls are active.");
  }catch(error){status(error.message||String(error));}
  finally{trainingBusy=false;controls();restart();}
 };
 async function load(){
  const saved=await storage.get(key).catch(()=>null);
  if(model.validProfile(saved)){profile=saved;status("Ready · visual detection active. Badges show only on the confirmed shop grid.");}else status("Calibration required · align cards and capture both shop views. Fallback visibility remains available.");
  loaded=true;controls();restart();
 }
 controls();
 return {allowed,enabled,invalidate,load,watch};
};
