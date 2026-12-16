const box = document.querySelector(".hud");
let locked = false;
let previousArea = "";
function area() {
  const { width, height } = box.getBoundingClientRect();
  const rect = {x: 0, y: 0, width: Math.ceil(width), height: Math.ceil(height)};
  const key = JSON.stringify(rect);
  if (key === previousArea || !width || !height) return;
  previousArea = key;
  a2.widget.area(rect).catch(() => { previousArea = ""; });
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
const areaObserver=new ResizeObserver(()=>{if(!areaTimer)areaTimer=setTimeout(()=>{areaTimer=0;area();},40);});areaObserver.observe(box);
window.addEventListener('pagehide',()=>{areaObserver.disconnect();clearTimeout(areaTimer);pointer=null;},{once:true});
a2.on("widget", payload => {
  if (Number.isSafeInteger(payload?.companionDelivery)) {
    a2.widget.post({companionDelivery:payload.companionDelivery}).catch(() => {});
  }
});
a2.ready().then(() => a2.widget.post({ready: true})).catch(() => {});
