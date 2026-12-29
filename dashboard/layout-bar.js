(() => {
  "use strict";
  const invoke=window.__TAURI__?.core?.invoke;
  const $=q=>document.querySelector(q);
  const snapBtn=$(".snap"),gridBtn=$(".grid"),hint=$(".hint"),buttons=[...document.querySelectorAll("button")];
  const grids=[0,8,16,32];
  let snap=true,grid=0,busy=false;const chosen=new Set(),targets=$(".targets");
  const normal="Drag freely positioned overlays. Done saves; Cancel restores. Anchored overlays are excluded.";
  function message(text,error=false){hint.textContent=text;hint.classList.toggle("error",error)}
  function render(){snapBtn.setAttribute("aria-pressed",String(snap));gridBtn.setAttribute("aria-pressed",String(grid>0));gridBtn.textContent=grid?"Grid: "+grid+" px":"Grid: off";for(const b of buttons)b.disabled=busy||!!b.dataset.arrange&&!chosen.size;const inputs=[...targets.querySelectorAll("input")];for(const input of inputs)input.disabled=busy;$(".select-all").disabled=busy||!inputs.length;$(".select-all").textContent=inputs.length&&inputs.every(i=>i.checked)?"Clear selection":"Select all";$(".selected-count").textContent=chosen.size+" selected";}
  async function perform(fn){
    if(busy)return;
    busy=true;render();
    try{if(!invoke)throw Error("Companion engine unavailable");const result=await fn();message(typeof result==="string"?result:normal)}
    catch(error){message(String(error?.message||error),true)}
    finally{busy=false;render()}
  }
  const update=(nextSnap,nextGrid)=>perform(async()=>{await invoke("layout_set_options",{snap:nextSnap,grid:nextGrid});snap=nextSnap;grid=nextGrid;});
  function readable(label){const names={"pw_boss-telegraph_callout":"Raid Assistant · Callout","pw_heal-alert_cooldowns":"Combat Tracker · Cooldowns","pw_heal-alert_buffs":"Combat Tracker · Buffs","pw_hidden-cube-radar_radar":"Hidden Cube Radar","pw_cleric-helper_party":"Cleric Helper · Party strip"};if(names[label])return names[label];return label.replace(/^pw_/,"").replace(/_/g," · ").replace(/-/g," ").replace(/\b\w/g,c=>c.toUpperCase())}
  async function refresh(){
    const rows=await invoke("companion_arrange_list");
    if(!Array.isArray(rows))throw Error("Could not read visible overlays.");
    for(const key of chosen)if(!rows.includes(key))chosen.delete(key);
    targets.replaceChildren(...rows.map(key=>{const label=document.createElement("label"),input=document.createElement("input");input.type="checkbox";input.checked=chosen.has(key);input.onchange=()=>{if(input.checked)chosen.add(key);else chosen.delete(key);render()};label.append(input,document.createTextNode(readable(key)));return label}));
    if(!rows.length)targets.textContent="No freely positioned overlays are visible.";
  }
  $(".refresh").onclick=()=>void perform(refresh);
  $(".select-all").onclick=()=>{const inputs=[...targets.querySelectorAll("input")];const all=inputs.some(i=>!i.checked);for(const input of inputs){input.checked=all;input.onchange()} };
  for(const b of buttons.filter(b=>b.dataset.arrange))b.onclick=()=>void perform(async()=>{await invoke("companion_arrange_group",{labels:[...chosen],operation:b.dataset.arrange});return chosen.size+" overlay"+(chosen.size===1?"":"s")+" arranged. Done saves; Cancel restores.";});
  const stop=keep=>perform(()=>invoke("layout_edit_stop",{keep}));
  snapBtn.onclick=()=>void update(!snap,grid);
  gridBtn.onclick=()=>void update(snap,grids[(grids.indexOf(grid)+1)%grids.length]);
  $(".cancel").onclick=()=>void stop(false);
  $(".done").onclick=()=>void stop(true);
  document.addEventListener("keydown",event=>{
    if(event.key==="Escape"){event.preventDefault();void stop(false);}
    else if(event.key==="Enter"&&!event.target.closest("button,input,label,.targets")){event.preventDefault();void stop(true);}
  });
  document.addEventListener("mousedown",event=>{if(event.button===0&&!event.target.closest("button,input,label,.targets")&&!busy)invoke?.("layout_bar_drag").catch(error=>message(String(error?.message||error),true))});
  render();
  void perform(async()=>{const options=await invoke("layout_options");snap=options?.snap!==false;grid=grids.includes(Number(options?.grid))?Number(options.grid):0;await refresh();});
})();
