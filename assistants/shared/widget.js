// Native Cleric Helper is sized and positioned by the verified physical
// game-client bounds, not the generic draggable widget area.
if(a2.widget?.name==="native-party" || (typeof location!=="undefined" && new URLSearchParams(location.search).get("name")==="native-party")){
 a2.on("widget",payload=>{if(Number.isSafeInteger(payload?.companionDelivery))a2.widget.post({companionDelivery:payload.companionDelivery}).catch(()=>{});});
 a2.ready().then(()=>a2.widget.post({ready:true})).catch(()=>{});
}else{
const box = document.querySelector(".hud");
const eventAnchor=box.querySelector?.("#event-anchor")||null;
let locked = false;
let previousArea = "",areaPending=null,areaBusy=false,areaDisposed=false,areaRetries=0,areaRetryTimer=0;
function drainArea(){
 if(areaDisposed||areaBusy||!areaPending)return;
 const item=areaPending;areaPending=null;if(item.key===previousArea)return;
 areaBusy=true;
 Promise.resolve().then(()=>{if(!areaDisposed)return item.rects?a2.widget.areas(item.rects):a2.widget.area(item.rect);}).then(()=>{previousArea=item.key;areaRetries=0;}).catch(()=>{
  if(areaDisposed||areaPending)return;
  // One bounded retry also recovers a stationary window after a transient IPC failure.
  if(areaRetries<1){areaRetries++;areaPending=item;areaRetryTimer=setTimeout(()=>{areaRetryTimer=0;drainArea();},120);}
 }).finally(()=>{areaBusy=false;if(!areaRetryTimer)drainArea();});
}
function area() {
  if(areaDisposed)return;
  const { width, height } = box.getBoundingClientRect();
  if((!width||!height)&&!eventAnchor)return;
  const rect = {x: 0, y: 0, width: Math.ceil(width), height: Math.ceil(height)};
  // Event Timers sends full visual bounds followed by the only interactive rectangle.
  // The pinned native handler fits the full bounds and registers just the handle.
  const handle=eventAnchor?.getBoundingClientRect();
  const rects=eventAnchor&&(!width||!height)?[]:handle&&handle.width>0&&handle.height>0?[rect,{x:Math.floor(handle.left),y:Math.floor(handle.top),width:Math.ceil(handle.right)-Math.floor(handle.left),height:Math.ceil(handle.bottom)-Math.floor(handle.top)}]:null;
  const key = JSON.stringify(rects||rect);
  if(!areaBusy&&!areaPending&&key===previousArea)return;
  if(!areaPending||areaPending.key!==key){areaPending={key,rect,rects};if(areaRetryTimer){clearTimeout(areaRetryTimer);areaRetryTimer=0;}areaRetries=0;}
  drainArea();
}
let pointer = null;
box.addEventListener("pointerdown", e => {
  if (e.button === 0 && !locked && (eventAnchor?eventAnchor.contains(e.target):!e.target.closest("button,input,select,option,textarea,a,summary,[role=button]"))) {
    pointer = [e.screenX, e.screenY];
    box.setPointerCapture(e.pointerId);
  }
});
box.addEventListener("pointermove", e => {
  if (!pointer || Math.hypot(pointer[0] - e.screenX, pointer[1] - e.screenY) < 4) return;
  pointer = null;
  a2.widget.drag().catch(() => {});
});
box.addEventListener("pointerup", () => { pointer = null; });
box.addEventListener("pointercancel", () => { pointer = null; });
box.addEventListener("lostpointercapture", () => { pointer = null; });
box.addEventListener("dblclick", e => { if (!eventAnchor && !locked && !e.target.closest("button,input,select,option,textarea,a,summary,[role=button]")) a2.widget.post({open: true}).catch(() => {}); });
a2.on("locked", value => { locked = value === true; if(locked)pointer=null;if(eventAnchor){eventAnchor.disabled=locked;eventAnchor.title=locked?"Unlock the move handle in Event Timers settings":"Click and drag to move Event Timers";} });
let areaTimer=0;
const areaObserver=new ResizeObserver(()=>{if(!areaDisposed&&!areaTimer)areaTimer=setTimeout(()=>{areaTimer=0;area();},40);});areaObserver.observe(box);if(eventAnchor)areaObserver.observe(eventAnchor);
window.addEventListener('pagehide',()=>{areaDisposed=true;areaPending=null;areaObserver.disconnect();clearTimeout(areaTimer);clearTimeout(areaRetryTimer);pointer=null;},{once:true});
a2.on("widget", payload => {
  if (Number.isSafeInteger(payload?.companionDelivery)) {
    a2.widget.post({companionDelivery:payload.companionDelivery}).catch(() => {});
  }
});
a2.ready().then(() => a2.widget.post({ready: true})).catch(() => {});

}
