// Desktop-only layout/readouts. Never controls the assistant runtime.
(() => {
 let previous=0,pending=false;
 const roots=()=>[document,...Array.from(document.querySelectorAll('[id^="host-"]')).map(e=>e.shadowRoot).filter(Boolean)];
 function readouts(){
  for(const root of roots())for(const out of root.querySelectorAll("output[data-readout]")){
   const key=out.dataset.readout;
   const input=out.dataset.readoutType==="id"?root.getElementById(key):root.querySelector("input."+key);
   if(input){const value=input.value+"%";if(out.textContent!==value)out.textContent=value}
  }
 }
 function measure(){
  pending=false;
  if(!document.body||document.documentElement.clientWidth<30)return;
  readouts();
  const h=Math.ceil(document.body.getBoundingClientRect().height+4);
  if(!Number.isFinite(h)||h<20||Math.abs(previous-h)<3)return;
  previous=h;
  window.parent.postMessage({a2:1,companionHeight:h},"*");
 }
 function request(){if(!pending){pending=true;requestAnimationFrame(measure)}}
 const observer=new ResizeObserver(request);observer.observe(document.body);
 addEventListener("resize",request);addEventListener("load",request);addEventListener("input",request);addEventListener("change",request);
 // Programmatic restoration of preferences does not dispatch input events.
 // Refresh readouts at low frequency only for a displayed settings frame.
 const timer=setInterval(()=>{if(!document.hidden&&document.documentElement.clientWidth>=30)readouts()},1000);
 addEventListener("pagehide",()=>{clearInterval(timer);observer.disconnect()},{once:true});
 request();
})();
