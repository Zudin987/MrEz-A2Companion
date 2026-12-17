const box = document.querySelector(".hud");
let locked = false;
let previousArea = "",areaPending=null,areaBusy=false,areaDisposed=false,areaRetries=0,areaRetryTimer=0;
function drainArea(){
 if(areaDisposed||areaBusy||!areaPending)return;
 const item=areaPending;areaPending=null;if(item.key===previousArea)return;
 areaBusy=true;
 Promise.resolve().then(()=>{if(!areaDisposed)return a2.widget.area(item.rect);}).then(()=>{previousArea=item.key;areaRetries=0;}).catch(()=>{
  if(areaDisposed||areaPending)return;
  // One bounded retry also recovers a stationary window after a transient IPC failure.
  if(areaRetries<1){areaRetries++;areaPending=item;areaRetryTimer=setTimeout(()=>{areaRetryTimer=0;drainArea();},120);}
 }).finally(()=>{areaBusy=false;if(!areaRetryTimer)drainArea();});
}
function area() {
  if(areaDisposed)return;
  const { width, height } = box.getBoundingClientRect();
  if(!width||!height)return;
  const rect = {x: 0, y: 0, width: Math.ceil(width), height: Math.ceil(height)};
  const key = JSON.stringify(rect);
  if(!areaBusy&&!areaPending&&key===previousArea)return;
  if(!areaPending||areaPending.key!==key){areaPending={key,rect};if(areaRetryTimer){clearTimeout(areaRetryTimer);areaRetryTimer=0;}areaRetries=0;}
  drainArea();
}
let pointer = null;
box.addEventListener("pointerdown", e => {
  if (e.button === 0 && !locked && !e.target.closest("button,input,select,option,textarea,a,summary,[role=button]")) {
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
box.addEventListener("dblclick", e => { if (!locked && !e.target.closest("button,input,select,option,textarea,a,summary,[role=button]")) a2.widget.post({open: true}).catch(() => {}); });
a2.on("locked", value => { locked = value === true; if(locked)pointer=null; });
let areaTimer=0;
const areaObserver=new ResizeObserver(()=>{if(!areaDisposed&&!areaTimer)areaTimer=setTimeout(()=>{areaTimer=0;area();},40);});areaObserver.observe(box);
window.addEventListener('pagehide',()=>{areaDisposed=true;areaPending=null;areaObserver.disconnect();clearTimeout(areaTimer);clearTimeout(areaRetryTimer);pointer=null;},{once:true});
a2.on("widget", payload => {
  if (Number.isSafeInteger(payload?.companionDelivery)) {
    a2.widget.post({companionDelivery:payload.companionDelivery}).catch(() => {});
  }
});
a2.ready().then(() => a2.widget.post({ready: true})).catch(() => {});
