// Desktop-only layout and accessibility. The assistant runtime stays active.
(() => {
 let previous=0,frame=null,visible=true,stopped=false,timer=null;
 const roots=()=>[document,...Array.from(document.querySelectorAll('[id^="host-"]')).map(e=>e.shadowRoot).filter(Boolean)];
 const shown=()=>!stopped&&visible&&!document.hidden&&document.documentElement.clientWidth>=30;
 let lastReport="";
 function readouts(){
  if(!shown())return;
  const statusSelectors=["#shop-vision-status","#tracking-status",".mapStatus","#session-status","#key-status","#fps-note","#source","#active-tracking-preset","#status"];const report=statusSelectors.flatMap(selector=>roots().map(root=>root.querySelector(selector))).map(node=>node?.textContent?.trim()).find(Boolean)?.slice(0,240)||"";if(report!==lastReport){lastReport=report;window.parent.postMessage({a2:1,companionStatus:report},"*");}
  const library=document.querySelector(".groups");if(library&&!document.getElementById("supported-encounters")){const groups=[...library.querySelectorAll(".group > summary")].map(x=>x.textContent.trim()).filter(Boolean);if(groups.length){const details=document.createElement("details"),summary=document.createElement("summary"),list=document.createElement("ul");details.id="supported-encounters";summary.textContent="Supported encounter groups ("+groups.length+")";for(const group of groups){const li=document.createElement("li");li.textContent=group;list.append(li);}details.append(summary,list);library.before(details);}}
  const voice=document.querySelector("select.voiceName"),voiceList=document.querySelector(".voice-list");if(voice&&voiceList&&voice.options.length){for(const row of voiceList.children){if(row.querySelector("button"))continue;const name=row.querySelector("b")?.textContent?.trim().toLowerCase();const option=[...voice.options].find(o=>name&&(o.textContent.toLowerCase().includes(name)||o.value.toLowerCase().includes(name)));if(!option)continue;const button=document.createElement("button");button.type="button";button.textContent="Select & preview";button.onclick=()=>{voice.value=option.value;voice.dispatchEvent(new Event("change",{bubbles:true}));document.querySelector(".previewVoice")?.click();};row.append(button);}}
  for(const root of roots())for(const out of root.querySelectorAll("output[data-readout]")){
   const key=out.dataset.readout;
   const input=out.dataset.readoutType==="id"?root.getElementById(key):root.querySelector("input."+key);
   if(input){const value=input.value+"%";if(out.textContent!==value)out.textContent=value}
  }
 }
 window.a2?.on?.("companionTask",task=>{const direct=typeof task==="string"&&task.match(/^control-(id|class):([A-Za-z][A-Za-z0-9_-]{0,79})$/);if(direct){const selector=(direct[1]==="id"?"#":".")+direct[2];const target=roots().map(root=>root.querySelector(selector)).find(Boolean);if(!target)return;const panel=target.closest("[role=tabpanel]");if(panel?.hidden){const tabId=panel.getAttribute("aria-labelledby");if(tabId)document.getElementById(tabId)?.click();}if(target.closest("#settings")?.hidden)document.getElementById("options")?.click();if(target.closest(".appearance-options")&&!target.getClientRects().length)document.getElementById("visual-advanced")?.click();for(let parent=target.parentElement;parent;parent=parent.parentElement)if(parent.tagName==="DETAILS")parent.open=true;const focus=target.getClientRects().length&&!target.disabled?target:target.closest(".setting,.field,details")?.querySelector("summary")||target.closest(".setting,.field")||target;if(!focus.matches("button,input,select,textarea,summary"))focus.tabIndex=-1;focus.focus({preventScroll:true});focus.scrollIntoView({block:"center",behavior:"instant"});focus.dispatchEvent(new Event("companion-reveal",{bubbles:true,composed:true}));return;}const targets={"raid-voice":["#tab-voice","select.voiceName"],"raid-look":["#tab-look",".size"],cooldown:[null,"#cooldown-enabled"],buffs:[null,"#buff-enabled"],"boss-auto":[null,"#autoBoss"],"boss-layout":[null,"#mode"],"shop-align":[null,"#align"],"shop-filter":[null,"#badge-filter"],"cube-detect":[null,"#radar-enabled"],"cube-look":[null,"#compact"],"timer-options":["#options","#show-overlay"],"perf-record":[null,"#record-fps"]};if(typeof task==="string"&&task.startsWith("focus:")){const target=targets[task.slice(6)];if(!target)return;const [tab,selector]=target;const find=selector=>roots().map(root=>root.querySelector(selector)).find(Boolean);const control=find(selector);if(!control)return;if(tab&&!control.getClientRects().length)find(tab)?.click();for(let p=control.parentElement;p;p=p.parentElement)if(p.tagName==="DETAILS")p.open=true;control.focus({preventScroll:true});control.scrollIntoView({block:"center",behavior:"instant"});control.dispatchEvent(new Event("companion-reveal",{bubbles:true,composed:true}));return;}if(task!=="preview")return;const selectors=["#appearance-preview",".test","#preview","#test-alert","#test","#overlay","#add-skill"];const control=selectors.flatMap(selector=>roots().map(root=>root.querySelector(selector))).find(node=>node&&node.getClientRects().length);if(!control)return;if(!control.disabled)control.focus({preventScroll:true});control.scrollIntoView({block:"center",behavior:"instant"});control.dispatchEvent(new Event("companion-reveal",{bubbles:true,composed:true}));});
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
