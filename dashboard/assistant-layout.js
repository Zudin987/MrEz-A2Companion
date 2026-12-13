// Desktop-only layout and accessibility. The assistant runtime stays active.
(() => {
 let previous=0,frame=null,visible=true,stopped=false,timer=null;
 const roots=()=>[document,...Array.from(document.querySelectorAll('[id^="host-"]')).map(e=>e.shadowRoot).filter(Boolean)];
 const shown=()=>!stopped&&visible&&!document.hidden&&document.documentElement.clientWidth>=30;
 let lastReport="";
 function readouts(){
  if(!shown())return;
  const trees=roots();
  const find=sel=>trees.map(root=>root.querySelector(sel)).find(Boolean);
  const indicator=find("#shop-vision-status")||find("#tracking-status,.mapStatus,#session-status,#status,#fps-note,#source,#active-tracking-preset");
  const keys=find("#key-status");
  const report=[indicator?.textContent,keys&&!keys.hidden?keys.textContent:""].filter(Boolean).join(" · ").trim().slice(0,240);
  if(report!==lastReport){lastReport=report;window.parent.postMessage({a2:1,companionStatus:report},"*");}
  const voice=find("select.voiceName");
  if(voice?.options.length)for(const row of document.querySelectorAll(".voice-list > div")){
   const name=row.querySelector("b")?.textContent.trim().toLowerCase();
   const option=[...voice.options].find(o=>name&&o.textContent.toLowerCase().includes(name));
   if(!option)continue;
   let button=row.querySelector("button");
   if(!button){
    button=document.createElement("button");button.type="button";button.textContent="Select & preview";
    button.setAttribute("aria-label","Select and preview "+name);
    button.onclick=()=>{
     voice.value=option.value;voice.dispatchEvent(new Event("change",{bubbles:true}));
     document.querySelector(".previewVoice")?.click();
    };
    row.append(button);
   }
   button.disabled=option.disabled;
  }
  const mode=find("#mode");
  if(mode)for(const b of document.querySelectorAll("[data-layout-mode]")){
   const selected=String(mode.value===b.dataset.layoutMode);
   if(b.getAttribute("aria-pressed")!==selected)b.setAttribute("aria-pressed",selected);
  }
  for(const root of trees)for(const out of root.querySelectorAll("output[data-readout]")){
   const key=out.dataset.readout;
   const input=out.dataset.readoutType==="id"?root.getElementById(key):root.querySelector("input."+key);
   if(input){const value=input.value+"%";if(out.textContent!==value)out.textContent=value}
  }
 }
 document.addEventListener("click",event=>{
  const b=event.target.closest("[data-layout-mode]"),mode=document.getElementById("mode");
  if(!mode||!b||mode.disabled)return;
  mode.value=b.dataset.layoutMode;
  mode.dispatchEvent(new Event("change",{bubbles:true}));
 });
 const shortcuts={
  "raid-voice":"select.voiceName","raid-look":".size",cooldown:"#cooldown-enabled",buffs:"#buff-enabled",
  "boss-auto":"#autoBoss","boss-layout":"#mode","shop-align":"#align","shop-filter":"#badge-filter",
  "cube-detect":"#radar-enabled","cube-look":"#compact","timer-options":"#show-overlay","perf-record":"#record-fps"
 };
 // Search must never enable tracking, change a preset, start a capture or confirm an action.
 const requires={
  "sound-options":"sound","cooldown-options":"cooldown-enabled","buff-options":"buff-enabled",
  "history-export":"export-csv","standby-crop":"standby-image","history-delete-confirm":"history-delete",
  "clear-confirm":"clear","quick-text-size-field":"visual-quick",
  barTexture:"barFill",barSheen:"barFill",customGradient:"barFill",gradientDirection:"barFill",
  gradientStart:"customGradient",gradientEnd:"customGradient",singleColor:"barColorMode",iconSize:"iconStyle",
  barRadius:"barShape",highlightAnimation:"ownHighlight",highlightColor:"ownHighlight",highlightStrength:"ownHighlight",
  headerStyle:"showHeader",footerStyle:"showPerformance",standbyScale:"standbyFollowScale",standbyOpacity:"standbyFollowOpacity",
  standbyBrightness:"standbyPhoto",standbyTint:"standbyPhoto",standbyTintAmount:"standbyPhoto",standbyImageOpacity:"standbyPhoto",
  standbyNameFont:"standbyIdentity",standbyNameSize:"standbyIdentity",standbyPowerFont:"standbyIdentity",standbyPowerSize:"standbyIdentity",standbyIcon:"standbyIdentity"
 };
 function revealControl(target){
  const root=target.getRootNode(),find=id=>root.getElementById(id);
  if(target.matches('[role=tab][aria-selected=false]'))target.click();
  const panel=target.closest("[role=tabpanel]");
  if(panel?.hidden)find(panel.getAttribute("aria-labelledby"))?.click();
  if(target.closest("#settings")?.hidden)find("options")?.click();
  if(target.closest("#quick-text-size-field"))find("visual-quick")?.click();
  else if(target.closest(".appearance-options")&&!target.getClientRects().length)find("visual-advanced")?.click();
  let message="";
  function guide(id,why){
   const parent=find(id);
   if(parent){target=parent;message=why;}
  }
  if(target.id==="view"&&!target.getClientRects().length){
   target=root.querySelector(".event-tabs [aria-pressed=true]")||target;
  }
  if(target.closest(".history-browser")&&find("history-back")?.getClientRects().length&&!target.closest(".history-browser").getClientRects().length){
   guide("history-back","Return to Encounters to use the history filters. Your selected fight is unchanged.");
  }else if(target.closest("#history-report")&&find("history-report").hidden){
   guide("history-search","Choose a saved fight first. Its details include comparisons, notes, reports and run labels.");
  }else if(target.closest("#history-custom")&&find("history-custom").hidden){
   guide("history-period","Choose Custom dates to set a start or end date.");
  }else if(target.closest("#manual-tracking")&&find("manual-tracking").hidden){
   guide("autoBoss","Manual pinning is available in the Abyss. A pin still needs nearby HP updates.");
  }else if(target.closest("#shop-fallback")&&find("shop-fallback").hidden){
   guide("shop-vision-grid","Badge timeout is only used without calibration. Visual detection is already active.");
  }else if(target.id==="refresh-feed"&&target.hidden){
   guide("community","Refresh is available with optional community reports. No network setting was changed.");
  }else if(target.disabled&&/^preset-(load|copy|delete|rename)$/.test(target.id)){
   guide("custom-preset","Choose a saved appearance first, or name and save the current look.");
  }else if(target.id==="shop-vision-purchase"&&target.disabled){
   guide("shop-vision-grid","Capture the grid first, then open a purchase panel without resizing the game.");
  }else if(target.id==="standby-restore"&&target.hidden){
   guide("standby-image","The default background is already in use.");
  }else if(target.id==="preset-reapply"&&!target.getClientRects().length){
   guide("appearance-preset","Reapply becomes available after changing a preset.");
  }else if((target.id==="appearance-undo"||target.id==="appearance-before")&&(target.hidden||target.disabled)){
   guide("appearance-preset","Change the appearance first to compare or undo it.");
  }else if(["clear-all","resume-discovery"].includes(target.id)&&target.hidden){
   guide("autoBoss",target.id==="clear-all"?"There are no tracked bosses to dismiss.":"There are no dismissed bosses to show.");
  }else if(["undo-dismissed","clear-dismissed"].includes(target.id)&&target.hidden){
   guide("radar-enabled","There are no eligible dismissals to restore. Use × on the radar to dismiss a cube.");
  }else if(target.id==="history-index"&&target.hidden){
   guide("history-player","No older fights need indexing. Use the player filter to search saved encounters.");
  }else if(target.id==="volume"&&find("radar-enabled")&&!find("sound")?.checked){
   guide("sound","Turn on the alert sound to adjust its volume.");
  }else if(target.id==="retry-radar"&&target.hidden){
   guide("radar-enabled","Restart is available after a radar error.");
  }
  for(let depth=0;depth<4;depth++){
   for(let p=target.parentElement;p;p=p.parentElement)if(p.tagName==="DETAILS")p.open=true;
   if(target.getClientRects().length)break;
   const parent=target.closest("[hidden]"),key=requires[target.id]||requires[parent?.id];
   if(!key||!find(key))break;
   target=find(key);message="This setting depends on the highlighted option. Your settings are unchanged.";
  }
  if(!target.getClientRects().length){
   target=panel?.querySelector("h2,h3,summary")||root.querySelector("h2,summary");
   message="This control appears when the relevant data or options are available.";
  }
  if(!target)return;
  if(target.id==="barOpacity"&&target.disabled&&find("bar-opacity-auto")?.checked){
   target=find("bar-opacity-auto");
   message="Turn off Auto to choose a fixed bar opacity.";
  }
  if(target.disabled){
   message=target.title||"This option is currently unavailable. Check the settings above it.";
   target=target.closest("label,.toolbar,.appearance-buttons")||target.parentElement;
  }
  root.querySelector(".jump-note")?.remove();
  if(message){
   const note=document.createElement("p");note.className="jump-note";note.setAttribute("role","status");note.textContent=message;
   (target.closest("label,.toolbar")||target).after(note);
  }
  if(!target.matches("button,input,select,textarea,summary"))target.tabIndex=-1;
  target.focus({preventScroll:true});
  target.scrollIntoView({block:"center",behavior:"instant"});
  target.dispatchEvent(new Event("companion-reveal",{bubbles:true,composed:true}));
 }
 window.a2?.on?.("companionTask",task=>{
  if(typeof task!=="string")return;
  const direct=task.match(/^control-(id|class):([A-Za-z][A-Za-z0-9_-]{0,79})$/);
  const selector=direct?(direct[1]==="id"?"#":".")+direct[2]:
   task==="preview"?".test,#preview,#test-alert,#tracker-preview-toggle,#performance-preview > summary":
   task.startsWith("focus:")?shortcuts[task.slice(6)]:"";
  if(!selector)return;
  let target=roots().map(root=>root.querySelector(selector)).find(Boolean);
  if(task==="preview"&&target?.id==="test-alert"&&target.disabled){
   const sample=target.getRootNode().getElementById("radar-sample");
   if(sample){sample.open=true;target=sample.querySelector("summary");}
  }
  if(!target)return;
  if(task==="preview"&&target.id==="tracker-preview-toggle"&&target.getAttribute("aria-expanded")!=="true")target.click();
  if(task==="preview"&&target.parentElement.id==="performance-preview")target.parentElement.open=true;
  revealControl(target);
 });
 let reveal=null;
 document.addEventListener("companion-reveal",e=>{
  reveal=e.composedPath()[0]||e.target;
  request();
 });
 function measure(){
  frame=null;
  if(!shown())return;
  readouts();
  const h=Math.ceil(document.body.getBoundingClientRect().height+4);
  const target=reveal;
  reveal=null;
  if(!Number.isFinite(h)||h<20||(!target&&Math.abs(previous-h)<3))return;
  previous=h;
  const message={a2:1,companionHeight:h};
  if(target?.isConnected&&target.getClientRects().length){
   window.scrollTo(0,0);
   message.sectionTop=target.getBoundingClientRect().top+window.scrollY;
  }
  window.parent.postMessage(message,"*");
 }
 function request(){if(shown()&&frame===null)frame=requestAnimationFrame(measure)}
 const observer=new ResizeObserver(request);observer.observe(document.body);
 const tabs=document.querySelector('[role="tablist"]');
 function tabStops(){for(const b of tabs?.querySelectorAll('[role="tab"]')||[])b.tabIndex=b.getAttribute("aria-selected")==="true"?0:-1}
 const tabObserver=new MutationObserver(tabStops);
 if(tabs){
  tabStops();tabObserver.observe(tabs,{subtree:true,attributes:true,attributeFilter:["aria-selected"]});
  tabs.addEventListener("keydown",e=>{
   const buttons=Array.from(tabs.querySelectorAll('[role="tab"]:not([disabled])'));
   const i=buttons.indexOf(e.target);if(i<0||!buttons.length)return;
   let n;
   if(e.key==="ArrowRight")n=(i+1)%buttons.length;
   else if(e.key==="ArrowLeft")n=(i+buttons.length-1)%buttons.length;
   else if(e.key==="Home")n=0;else if(e.key==="End")n=buttons.length-1;else return;
   e.preventDefault();buttons[n].click();buttons[n].focus();
  });
 }
 addEventListener("resize",request);addEventListener("load",request);addEventListener("input",request);addEventListener("change",request);
 document.addEventListener("visibilitychange",request);
 // The native host provides visibility separately from document.visibilityState.
 window.a2?.on?.("visible",value=>{visible=value!==false;if(visible){previous=0;request()}else if(frame!==null){cancelAnimationFrame(frame);frame=null}syncReadoutTimer()});
 // Programmatic preference restoration may not dispatch an input event.
 function syncReadoutTimer(){if(shown()){if(timer===null)timer=setInterval(readouts,1000);readouts();}else if(timer!==null){clearInterval(timer);timer=null;}}
 document.addEventListener("visibilitychange",syncReadoutTimer);syncReadoutTimer();
 addEventListener("pagehide",()=>{stopped=true;clearInterval(timer);if(frame!==null)cancelAnimationFrame(frame);observer.disconnect();tabObserver.disconnect()},{once:true});
 request();
})();
// Keyboard events cannot bubble out of a sandboxed assistant.
document.addEventListener("keydown",event=>{
 if(!event.isTrusted||event.defaultPrevented||event.altKey||event.shiftKey||!(event.ctrlKey||event.metaKey)||event.key.toLowerCase()!=="k")return;
 event.preventDefault();
 window.parent.postMessage("companion:quick-navigation","*");
});
