// Desktop-only layout and accessibility. The assistant runtime stays active.
(() => {
 let previous=0,frame=null,visible=true,stopped=false,timer=null;
 const roots=()=>[document,...Array.from(document.querySelectorAll('[id^="host-"]')).map(e=>e.shadowRoot).filter(Boolean)];
 const shown=()=>!stopped&&visible&&!document.hidden&&document.documentElement.clientWidth>=30;
 function readouts(){
  if(!shown())return;
  for(const root of roots())for(const out of root.querySelectorAll("output[data-readout]")){
   const key=out.dataset.readout;
   const input=out.dataset.readoutType==="id"?root.getElementById(key):root.querySelector("input."+key);
   if(input){const value=input.value+"%";if(out.textContent!==value)out.textContent=value}
  }
 }
 window.a2?.on?.("companionTask",task=>{if(task!=="preview")return;const selectors=["#appearance-preview",".test","#preview","#test-alert","#test","#overlay","#add-skill"];const control=selectors.flatMap(selector=>roots().map(root=>root.querySelector(selector))).find(node=>node&&node.getClientRects().length);if(!control)return;if(!control.disabled)control.focus({preventScroll:true});control.scrollIntoView({block:"center",behavior:"instant"});control.dispatchEvent(new Event("companion-reveal",{bubbles:true,composed:true}));});
 let reveal=null;
 document.addEventListener("companion-reveal",e=>{
  reveal=e.target;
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
