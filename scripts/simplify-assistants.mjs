import fs from "node:fs";
import path from "node:path";

// Final UI cleanup after staging the checksum-pinned assistant archive.
export function simplifyAssistants(bundle) {
 const edit=(id,file,patches)=>{
  const target=path.join(bundle,id,file);
  let s=fs.readFileSync(target,"utf8").replace(/\r\n/g,"\n");
  for(const [before,after] of patches){
   if(s.split(before).length!==2)throw Error("Assistant cleanup anchor missing or ambiguous: "+id+"/"+file+" "+before.slice(0,100));
   s=s.replace(before,()=>after);
  }
  fs.writeFileSync(target,s);
 };
 edit("objective-tracker","plugin.js",[
  ['limit: num(src.limit, 1, 8, 4), visible: num(src.visible, 1, 4, 2),','limit: Math.max(num(src.limit, 1, 8, 4), num(src.visible, 1, 4, 2)), visible: num(src.visible, 1, 4, 2),'],
  ['const settingsIds = ["mode", "limit", "visible",\n    "scale", "opacity", "accent", "short", "medium", "overlay", "age", "locked", "autoBoss", "feed"];','const settingsIds = ["mode", "visible", "scale", "opacity", "accent", "overlay", "age", "locked", "autoBoss", "avoidDuplicate"];'],
  ['      $("refresh-feed").disabled = true /* local-only: never fetch community HP */ || !server || running !== true || !inAbyss;','      $("manual-tracking").hidden = !inAbyss;'],
  ['  $("refresh-feed").addEventListener("click", () => { if (feedActive || Date.now() - lastManualRefresh < 5000) return; lastManualRefresh = Date.now(); dismissed.clear(); for (const f of Object.values(feeds)) f.next = 0; poll(Date.now()); changed(); });',''],
  ['accent: "#dfc08a", age: true, overlay: true, locked: false }); tracker.configure(settings); output.lock(false); fill();','accent: "#dfc08a" }); tracker.configure(settings); fill();'],
  ['$("clear-all").disabled = !tracker.items.size;','$("clear-all").hidden = !tracker.items.size;'],
  ['$("resume-discovery").disabled = !dismissed.size;','$("resume-discovery").hidden = !dismissed.size;']
 ]);
 // The previous stages preserve the remote polling code for legacy compatibility.
 // It must not run, even if an older profile stored feed=true.
 {
  const target=path.join(bundle,"objective-tracker","plugin.js");
  let code=fs.readFileSync(target,"utf8");
  const declarations=[...code.matchAll(/\b(?:async\s+)?function\s+poll\s*\([^)]*\)\s*\{|\b(?:const|let)\s+poll\s*=\s*(?:async\s*)?\([^)]*\)\s*=>\s*\{/g)];
  if(declarations.length!==1)throw Error("Expected one objective polling function");
  const at=declarations[0].index+declarations[0][0].length;
  code=code.slice(0,at)+"\n    return; // Companion local HP only; never request remote reports.\n"+code.slice(at);
  fs.writeFileSync(target,code);
 }
 edit("objective-tracker","index.html",[
  ['<details><summary>Manual tracking</summary>','<details id="manual-tracking" hidden><summary>Manual tracking</summary>'],
  ['<div hidden><div class="toolbar"><button type="button" id="refresh-feed">Refresh reports</button></div></div>',''],
  ['<div hidden><label class="setting"><span><b>Community reports</b><small>Disabled in local-only mode.</small></span><input id="feed" type="checkbox" role="switch"></label></div>',''],
  ['<details><summary>Advanced tracking & prediction</summary><label class="field"><span><b>Tracking limit</b></span><input id="limit" type="number" min="1" max="8"></label><label class="field"><span><b>Short trend (s)</b></span><input id="short" type="number" min="5" max="30"></label><label class="field"><span><b>Long trend (s)</b></span><input id="medium" type="number" min="5" max="60"></label></details>','<p class="muted">Prediction uses internal timing defaults or previously saved values. HP is local to your game client.</p>']
 ]);
 edit("hidden-cube-radar","panel.js",[
  ['    $("clear-dismissed").disabled = !state.dismissed;\n    $("undo-dismissed").disabled = !state.canUndo;','    const clear=$("clear-dismissed"),undo=$("undo-dismissed"),dismissals=clear.closest("details");\n    clear.hidden=!state.dismissed;clear.disabled=!state.dismissed;undo.hidden=!state.canUndo;undo.disabled=!state.canUndo;\n    if(dismissals){dismissals.hidden=!state.dismissed&&!state.canUndo;if(state.canUndo&&dismissals.dataset.canUndo!=="true")dismissals.open=true;dismissals.dataset.canUndo=String(!!state.canUndo);}\n    const volume=$("volume").closest("label");if(volume)volume.hidden=!preferences.sound;'],
  ['["compact","dragLocked","opacity","size"]','["compact","opacity","size"]'],
  ['Object.assign(preferences,{compact:false,dragLocked:false,opacity:100,size:100}); $("compact").checked=false;$("lock").checked=false;','Object.assign(preferences,{compact:false,opacity:100,size:100}); $("compact").checked=false;']
 ]);
 edit("boss-telegraph","index.html",[
  ['>Enable all</button>','>Enable standard callouts</button>']
 ]);
 edit("boss-telegraph","plugin.js",[
  ['$(".groups").replaceChildren(...out);','$(".groups").replaceChildren(...out);\n  if(q||mapChanged)$(".groups").scrollTop=0;'],
  ['const openGroups = new Set();','const openGroups = new Set();\nlet lastLibraryMap = null;'],
  ['  for (const g of Object.keys(DATA.groups)) {','  const current=engine.currentMap();\n  const groups=Object.keys(DATA.groups).sort((a,b)=>Number((DATA.groups[b]?.maps||[]).includes(current))-Number((DATA.groups[a]?.maps||[]).includes(current)));\n  const mapChanged=current!==lastLibraryMap;\n  if(mapChanged){lastLibraryMap=current;const group=groups.find(g=>(DATA.groups[g]?.maps||[]).includes(current));if(group)openGroups.add(group);}\n  for (const g of groups) {'],
  ['    showMapStatus();\n    void placeWidget();\n    void syncBingoWidget();','    showMapStatus();\n    renderBosses();\n    void placeWidget();\n    void syncBingoWidget();']
 ]);
 edit("boss-telegraph","plugin.js",[
  [
    "$(\".lock\").addEventListener(\"change\", (e) => a2.widgets.lock(e.target.checked).catch(() => {}));",
    "$(\".lock\").addEventListener(\"change\", async e => {\n  const input=e.target, desired=input.checked;input.disabled=true;\n  try{await a2.widgets.lock(desired);locked=desired;}\n  catch(error){input.checked=locked;$(\".saveState\").textContent=\"Could not change overlay lock: \"+String(error?.message||error);}\n  finally{input.disabled=false;input.checked=locked;}\n});"
  ],
  [
    "    showMapStatus();\n    renderBosses();\n    void placeWidget();",
    "    showMapStatus();\n    if(!$(\".groups\").contains(document.activeElement))renderBosses();else libraryRefreshPending=true;\n    void placeWidget();"
  ],
  [
    "let lastLibraryMap = null;",
    "let lastLibraryMap = null;let libraryRefreshPending=false;"
  ],
  [
    "function renderBosses() {",
    "function renderBosses() {\n  libraryRefreshPending=false;"
  ],
  [
    "$(\".filter\").addEventListener(\"input\", renderBosses);",
    "$(\".filter\").addEventListener(\"input\", renderBosses);\n$(\".groups\").addEventListener(\"focusout\",()=>queueMicrotask(()=>{if(libraryRefreshPending&&!$(\".groups\").contains(document.activeElement))renderBosses()}));"
  ]
]);
 // Keep the raid runtime and event subscriptions alive even when its editor
 // is hidden. Only discard the expensive, reconstructible mechanics DOM.
 edit("boss-telegraph","plugin.js",[
  ["let lastLibraryMap = null;let libraryRefreshPending=false;",
   "let lastLibraryMap = null;let libraryRefreshPending=false;\nlet raidSettingsVisible=true,libraryScrollTop=0;"],
  ["function renderBosses() {\n  libraryRefreshPending=false;",
   "function renderBosses() {\n  libraryRefreshPending=false;\n  if(!raidSettingsVisible){libraryRefreshPending=true;return;}"],
  ["$(\".filter\").addEventListener(\"input\", renderBosses);",
   `a2.on("visible",value=>{
      const next=value!==false;
      if(next===raidSettingsVisible)return;
      raidSettingsVisible=next;
      const library=$(".groups");
      if(!next){libraryScrollTop=library.scrollTop;library.replaceChildren();libraryRefreshPending=true;return;}
      const map=lastLibraryMap;
      renderBosses();
      if(map===lastLibraryMap)library.scrollTop=libraryScrollTop;
    });
    $(".filter").addEventListener("input", renderBosses);`]
 ]);
 // Black Cloud's stock clock has no purpose before a timed stock arrives.
 // Once stock exists, preserve the original one-second expiry/label cadence.
 edit("black-cloud-cards","panel.js",[
  ["let board = null;","let board = null;\nlet stockClock=null;"],
  ["  board = stock;","  board = stock;\n  syncStockClock();"],
  [`setInterval(() => {
  if (board?.refreshAt && !activeBoard()) {
    stockExpired = true;
    board = null;
    viewCache = null;
    viewDirty = true;
    if (['edit', 'live'].includes(marketOverlay.mode())) marketOverlay.close();
    draw();
  } else if (panelVisible && activeBoard()?.refreshAt) {
    byId('stock-clock').textContent = refreshLabel(board.refreshAt);
  }
}, 1000);`,`function syncStockClock(){
  if(!board?.refreshAt){
    if(stockClock!==null){clearInterval(stockClock);stockClock=null;}
    return;
  }
  if(stockClock!==null)return;
  stockClock=setInterval(()=>{
    if (board?.refreshAt && !activeBoard()) {
      stockExpired = true;
      board = null;
      viewCache = null;
      viewDirty = true;
      if (['edit', 'live'].includes(marketOverlay.mode())) marketOverlay.close();
      draw();
    } else if (panelVisible && activeBoard()?.refreshAt) {
      byId('stock-clock').textContent = refreshLabel(board.refreshAt);
    }
    syncStockClock();
  },1000);
}
window.addEventListener("pagehide",()=>{if(stockClock!==null)clearInterval(stockClock);stockClock=null;},{once:true});`]
 ]);
 edit("objective-tracker","render.js",[
  [
    "const hasEta = Number.isFinite(row.eta);",
    "const hasEta = (state[1] === \"current\" || state[1] === \"preview\") && Number.isFinite(row.eta);"
  ],
  [
    "vital.append(metric(\"Health\", hp, \"monitor-hp\"));",
    "vital.append(metric(state[1] === \"old\" && (hasPercent || hasHp) ? \"Last known HP\" : \"Health\", hp, \"monitor-hp\"));"
  ],
  [
    "const rate = row.rate ?",
    "const rate = state[1] !== \"old\" && row.rate ?"
  ],
  [
    "if (Number.isFinite(row.enrage)) details.append",
    "if (state[1] !== \"old\" && Number.isFinite(row.enrage)) details.append"
  ],
  [
    "if (Number.isFinite(row.required) && mode === \"dungeon\")",
    "if (state[1] !== \"old\" && Number.isFinite(row.required) && mode === \"dungeon\")"
  ],
  [
    "if (pace) details.append",
    "if (state[1] !== \"old\" && pace) details.append"
  ]
]);
 edit("hidden-cube-radar","index.html",[
  [
    "<button type=\"button\" id=\"test-alert\" class=\"primary\">Test alert</button>",
    "<button type=\"button\" id=\"test-alert\" class=\"primary\">Test alert</button><button type=\"button\" id=\"retry-radar\" hidden>Restart radar</button>"
  ]
]);
 edit("hidden-cube-radar","panel.js",[
  [
    "    setText(\"note\", note ||",
    "    $(\"retry-radar\").hidden=!(ackPaused||widgetErrors>=3)||!preferences.enabled||!state.running||paused;\n    setText(\"note\", note ||"
  ],
  [
    "  $(\"test-alert\").addEventListener(\"click\", testAlert);",
    "  $(\"test-alert\").addEventListener(\"click\", testAlert);\n  $(\"retry-radar\").addEventListener(\"click\",()=>{ackPaused=false;missedAckRetry=false;widgetErrors=0;widgetRetryAt=0;pendingDelivery=null;lastPayload=\"\";note=\"\";update();});"
  ],
  [
    "Radar stopped responding. Use Test alert to restart it.",
    "Radar stopped responding. Use Restart radar to retry without a test alert."
  ],
  [
    "Radar overlay paused after repeated failures. Use Test alert to retry.",
    "Radar overlay paused after repeated failures. Use Restart radar to retry."
  ]
]);
 console.log("Polished assistant recovery and stale-data presentation.");
}
