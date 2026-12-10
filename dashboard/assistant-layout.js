// Size the desktop settings document to its actual contents; preserve sandbox isolation.
(() => {
  let previous=0,pending=false;
  function measure(){
    pending=false;
    if(!document.body||document.documentElement.clientWidth<30)return;
    const h=Math.ceil(document.body.getBoundingClientRect().height+4);
    if(!Number.isFinite(h)||h<20||Math.abs(previous-h)<3)return;
    previous=h;
    window.parent.postMessage({a2:1,companionHeight:h},"*");
  }
  function request(){if(!pending){pending=true;requestAnimationFrame(measure)}}
  new ResizeObserver(request).observe(document.body);
  addEventListener("resize",request);addEventListener("load",request);
  request();
})();
