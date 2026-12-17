// Automatic, fail-closed shop visibility. No scans outside a live stock session.
window.createShopVisibility=({get,sample,eligible,change,expired})=>{
 const model=window.CompanionShopVision;
 const ACTIVE=85, IDLE=400, BURST=600, RECOVERY=12000, UNAVAILABLE=20000, CONFIRMED_UNAVAILABLE=60000, RECOVERY_IDLE=1000;
 let live=false,visible=false,state="unknown",streak=0,rect=null,timer=null,epoch=0,pending=null,pendingEpoch=0,anchor=null,cached=null,unknownSince=null,confirmedSession=false,startedAt=0,cardLayout=null,layoutCache=null;
 const enabled=()=>true,allowed=()=>!live||visible;
 const reusable=(r,a)=>Boolean(layoutCache&&a&&model.sameRect(r,layoutCache.rect)&&['x','y','w','h'].every(k=>a[k]===layoutCache.anchor[k]));
 const status=(id,text)=>{const node=get(id);if(node&&node.textContent!==text)node.textContent=text;};
 function verifyReset(){status("shop-verify-grid","Grid: not yet verified");status("shop-verify-purchase","Purchase: not yet verified");}
 function useState(next,frameRect){
  const moved=frameRect&&!model.sameRect(frameRect,rect);
  if(moved){if(rect&&(rect.width!==frameRect.width||rect.height!==frameRect.height))verifyReset();rect=frameRect;state="unknown";streak=0;}
  streak=next===state?streak+1:1;state=next;
  const nextVisible=next==="grid"&&streak>=2,altered=nextVisible!==visible||moved;
  visible=nextVisible;
  if(visible||next==="purchase"&&streak>=2)confirmedSession=true;
  if(visible)status("shop-verify-grid","Grid: confirmed · badges eligible");
  if(next==="purchase"&&streak>=2)status("shop-verify-purchase","Purchase: confirmed · badges hidden");
  status("shop-live-status",next==="purchase"?"Purchase window - badges hidden":visible?"Shop grid confirmed - badges visible":next==="grid"?"Checking timer signature...":"Shop timer not visible - badges hidden");
  if(altered)change(frameRect);
 }
 function restart(){
  const run=++epoch;clearTimeout(timer);timer=null;
  rect=null;state="unknown";streak=0;visible=false;anchor=null;cardLayout=null;unknownSince=null;startedAt=Date.now();
  change(null);
  if(!live){status("shop-live-status","Detection idle - open the shop normally");return;}
  async function poll(){
   if(run!==epoch||!live)return;
   if(!eligible()){useState("unknown",null);status("shop-live-status","Paused - game unavailable");timer=setTimeout(poll,IDLE);return;}
   if(!pending){
    pendingEpoch=run;
    const anchors=state==='grid'&&streak===1&&!visible&&!reusable(rect,anchor)?window.CompanionShopGrid?.predictedAnchors(anchor):null;
    pending=Promise.resolve().then(()=>sample(anchors||null)).catch(()=>null).finally(()=>{pending=null;});
   }
   const sampleRun=pendingEpoch,frame=await pending;
   if(run!==epoch||!live)return;
   // Never use a frame captured before a close/reopen or eligibility change.
   if(sampleRun!==run){timer=setTimeout(poll,ACTIVE);return;}
   if(!eligible()){useState("unknown",null);status("shop-live-status","Paused - game unavailable");timer=setTimeout(poll,IDLE);return;}
   const available=model.validFrame(frame);
   const same=available&&model.sameRect(frame.rect,rect);
   if(available&&!same)anchor=cached&&model.sameRect(frame.rect,cached.rect)?cached.anchor:null;
   // A missing known signature is an immediate hide, not a full expensive
   // scan. Broader detection resumes on a later sample if needed.
   const quick=Boolean(available&&same&&anchor&&(visible||state==="grid"||state==="purchase"));
   const result=available?model.detect(frame,anchor,quick):{state:"unknown",anchor:null};
   if(result.anchor){anchor=result.anchor;if(result.state==="grid"||result.state==="purchase")cached={rect:{...frame.rect},anchor:{...anchor}};}
   if(result.state!=='grid'||!same)cardLayout=null;
   if(result.state==='grid'&&same){
    if(frame.card_samples){
     cardLayout=window.CompanionShopGrid?.detectAnchors(frame.card_samples,result.anchor)||null;
     layoutCache=cardLayout&&result.anchor?{rect:{...frame.rect},anchor:{...result.anchor},layout:cardLayout}:null;
    }else if(reusable(frame.rect,result.anchor))cardLayout=layoutCache.layout;
    else cardLayout=null;
   }
   useState(result.state,available?frame.rect:null);
   if(!available)status("shop-live-status","Game capture unavailable - badges hidden");
   let recovering=false;
   if(result.state==="unknown"){
    unknownSince??=Date.now();
    const elapsed=Date.now()-unknownSince;
    // A confirmed shop may briefly lose the capture device (Alt+Tab, driver
    // reset). Keep the stock session, never the old badges, for a bounded retry.
    const limit=available?RECOVERY:confirmedSession?CONFIRMED_UNAVAILABLE:UNAVAILABLE;
    if(elapsed>=limit){status("shop-live-status",available?"Detection idle - timer signature not recognized":"Detection idle - game capture unavailable");expired();return;}
    recovering=!available&&confirmedSession&&elapsed>=UNAVAILABLE;
    if(recovering)status("shop-live-status","Capture interrupted - retrying slowly; badges hidden");
   }else unknownSince=null;
   timer=setTimeout(poll,recovering?RECOVERY_IDLE:result.state!=="unknown"||quick||Date.now()-startedAt<BURST?ACTIVE:IDLE);
  }
  timer=setTimeout(poll,0);
 }
 function watch(next){if(live===next)return;live=next;layoutCache=null;confirmedSession=false;if(next)verifyReset();restart();}
 // A close/unknown menu signal is only a hint: hide immediately and
 // require fresh pixel confirmation before showing again. No idle scan.
 function invalidate(){if(live)restart();return live;}
 async function load(){
  const progress=get("shop-progress");if(progress){progress.dataset.phase="ready";progress.textContent="Automatic detection ready";}
  status("shop-vision-status","Visual detection active. No pixel calibration needed.");
  const fallback=get("shop-fallback");if(fallback)fallback.hidden=true;
 }
 return {allowed,enabled,invalidate,load,watch,anchor:()=>visible&&anchor?{...anchor}:null,cardLayout:()=>visible?cardLayout:null};
};
