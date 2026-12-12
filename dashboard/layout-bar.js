(() => {
  "use strict";
  const invoke=window.__TAURI__?.core?.invoke;
  const $=q=>document.querySelector(q);
  const snapBtn=$(".snap"),gridBtn=$(".grid"),hint=$(".hint"),buttons=[...document.querySelectorAll("button")];
  const grids=[0,8,16,32];
  let snap=true,grid=0,busy=false;
  const normal="Drag overlays into place. Done keeps the new positions; Cancel restores them.";
  function message(text,error=false){hint.textContent=text;hint.classList.toggle("error",error)}
  function render(){snapBtn.setAttribute("aria-pressed",String(snap));gridBtn.setAttribute("aria-pressed",String(grid>0));gridBtn.textContent=grid?"Grid: "+grid+" px":"Grid: off";for(const b of buttons)b.disabled=busy}
  async function perform(fn){
    if(busy)return;
    busy=true;render();
    try{if(!invoke)throw Error("Companion engine unavailable");await fn();message(normal)}
    catch(error){message(String(error?.message||error),true)}
    finally{busy=false;render()}
  }
  const update=(nextSnap,nextGrid)=>perform(async()=>{await invoke("layout_set_options",{snap:nextSnap,grid:nextGrid});snap=nextSnap;grid=nextGrid;});
  const stop=keep=>perform(()=>invoke("layout_edit_stop",{keep}));
  snapBtn.onclick=()=>void update(!snap,grid);
  gridBtn.onclick=()=>void update(snap,grids[(grids.indexOf(grid)+1)%grids.length]);
  $(".cancel").onclick=()=>void stop(false);
  $(".done").onclick=()=>void stop(true);
  document.addEventListener("keydown",event=>{
    if(event.key==="Escape"){event.preventDefault();void stop(false);}
    else if(event.key==="Enter"&&!event.target.closest("button")){event.preventDefault();void stop(true);}
  });
  document.addEventListener("mousedown",event=>{if(event.button===0&&!event.target.closest("button")&&!busy)invoke?.("layout_bar_drag").catch(error=>message(String(error?.message||error),true))});
  render();
  void perform(async()=>{const options=await invoke("layout_options");snap=options?.snap!==false;grid=grids.includes(Number(options?.grid))?Number(options.grid):0;});
})();