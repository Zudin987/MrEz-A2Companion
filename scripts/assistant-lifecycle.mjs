import fs from "node:fs";
import path from "node:path";

// Keep the original source archive intact. Refuse to build on an unexpected input.
export function hardenAssistants(bundle){
 function edit(file,pairs){
  const target=path.join(bundle,file);
  let code=fs.readFileSync(target,"utf8");
  for(const [old,next] of pairs){
   if(code.split(old).length!==2)throw Error("Unexpected assistant source in "+file+" at "+old.slice(0,48));
   code=code.replace(old,()=>next);
  }
  fs.writeFileSync(target,code);
 }
 edit("objective-tracker/logic.js",[
  ["remote ? 15_000 : 8500","remote ? 15_000 : 5000"]
 ]);
 edit("objective-tracker/plugin.js",[
  ["seenLocal.set(key,{at,npc,generation:tracker.generation});",`
      if(item&&row.encounter&&prev?.encounter&&prev.encounter!==row.encounter){
        // A confirmed retry can reuse an entity. Discard only prediction samples.
        item.samples.fill(0);item.hp=null;item.started=null;item.lastDrop=0;item.trend=null;item.resetAt=at;
      }
      seenLocal.set(key,{at,npc,encounter:row.encounter||prev?.encounter,generation:tracker.generation});`]
 ]);
 edit("hidden-cube-radar/panel.js",[
  ["let keyStacks = null;","let keyStacks = null, inventoryAt = 0;"],
  // Position freshness and cube existence are intentionally independent.
  ["const POSITION_AGE = 6000;", `const POSITION_AGE = 6000;
  const STATIONARY_POSITION_AGE = 30000;`],
  ["function estimate(fix, at) {\n    if (!fix || at - fix.at > POSITION_AGE) return null;",`function positionDeadline(fix) {
    return fix ? fix.at + (fix.motion ? POSITION_AGE : STATIONARY_POSITION_AGE) : 0;
  }

  function estimate(fix, at) {
    if (!fix || at > positionDeadline(fix)) return null;`],
  ["const same = next === null ? keyStacks === null",`// A partial snapshot for the same character is not an empty bag.
      if (!identityChanged && nextCharacter && next === null) return false;
      const same = next === null ? keyStacks === null`],

  ["if (!identityChanged && same) return false;",`
      const expired=now()-inventoryAt>120000;
      if(next!==null)inventoryAt=now();
      if (!identityChanged && same && !expired) return false;`],
  ["return { running, paused, targets, travelHeading, projection, keys, blocked,","return { running, paused, targets, travelHeading, projection, inventoryOld:now()-inventoryAt>120000, keys, blocked,"],
  ['else if (!keys.regular) status =', 'else if (state.inventoryOld) status = "Last known key count · waiting for a bag update";\n    else if (!keys.regular) status ='],
  ["const localPosition = canProject() ? estimate(position, at) : position;",`
      // Keep the cube and bag count while waiting for a reliable new fix.
      const localPosition = position && at>positionDeadline(position) ? null : canProject() ? estimate(position, at) : position;`],
  ["if (position && (at < position.at || (!warp && at - position.at < SAMPLE_GAP))) return false;",
   'if (position && (at < position.at || (!warp && type !== "own-cast-position" && at - position.at < SAMPLE_GAP))) return false;'],
  ["position.at+POSITION_AGE:null", "positionDeadline(position):null, positionOld:Boolean(localPosition && at-position.at>POSITION_AGE)"],
  ["const point = world(data);\n      if (!point && !mapUpdate) return false;",`const point = world(data);
      if (!point && (!mapUpdate || map === data.map)) return false;`],
  ['positioned: markers.length > 0,', 'positioned: markers.length > 0, positionOld:state.positionOld,'],
  ['else if(!targets.length && !blocked && keys?.regular)', 'else if(state.positionOld && targets.length)status+=" · last known position";\n      else if(!targets.length && !blocked && keys?.regular)'],
  ['const ackFailure = "Radar stopped responding. Use Restart radar to retry without a test alert.";', 'const ackFailure = "Radar stopped responding. Recovering automatically.";' ],
  ['if (ackPaused) return;', 'ackPaused=false;'],
  ['ackPaused=true; note=ackFailure; render(state);\n      return;',`note=ackFailure; render(state);
      throw Error("Radar acknowledgment timeout");`],
  ['let widgetErrors=0, widgetRetryAt=0;', 'let widgetErrors=0, widgetRetryAt=0, widgetWanted=false;'],
  ['if (widgetErrors >= 3 || Date.now() < widgetRetryAt) return;', `const wanted=Boolean(widgetPayload(state));
        // A collection or map change cancels an outstanding reopen delay.
        // Subsequent failed closes still respect the same bounded backoff.
        if (!wanted && widgetWanted) widgetRetryAt=0;
        widgetWanted=wanted;
        if (Date.now() < widgetRetryAt) return;`],
  ['widgetErrors=0; widgetRetryAt=0;\n        if (note === widgetFailure) {',`widgetRetryAt=0;
        if (!widgetPayload(state)) widgetErrors=0;
        if (!widgetErrors && (note === widgetFailure || note === ackFailure)) {`],
  ['widgetErrors++; widgetRetryAt=Date.now()+500*2**widgetErrors;\n        if(widgetErrors>=3)window.MrEzDiag?.("radar-overlay-retry-exhausted");\n        note = widgetErrors>=3 ? "Radar overlay paused after repeated failures. Use Restart radar to retry." : widgetFailure;',`widgetErrors=Math.min(5,widgetErrors+1); widgetRetryAt=Date.now()+Math.min(8000,500*2**widgetErrors);
        if(widgetErrors===3)window.MrEzDiag?.("radar-overlay-recovery");
        note = note === ackFailure ? ackFailure : widgetFailure;`],
  ['if (data?.ready && !widgetReady) {', 'if (data?.ready) {'],
  ['widgetReady = true;\n      pendingDelivery = null;', 'widgetReady = true;\n      missedAckRetry=false; pendingDelivery = null;'],
  ['lastPayload = pendingDelivery.serialized;\n      missedAckRetry = false;',`lastPayload = pendingDelivery.serialized;
      widgetErrors=0;widgetRetryAt=0;
      if(note===widgetFailure||note===ackFailure)note="";
      missedAckRetry = false;`],
  ['(widgetOpen && widgetErrors < 3) || (!([20, 21, 22, 23].includes(model.currentMap())) && note === widgetFailure && widgetErrors<3)', '(widgetOpen || widgetRetryAt > 0)'],

 ]);
 edit("hidden-cube-radar/widget.js",[
  ['setText("distance", `~${distance} m`);', 'setText("distance", current.positionOld ? `Last ~${distance} m` : `~${distance} m`);'],
 ]);
 edit("boss-telegraph/plugin.js",[
  ["const engine = BossLogic.create(DATA, {",`
const recentCalls=[];
function rememberCalls(items){
 for(const item of items){
  if(item.preview||!item.text||recentCalls.some(call=>call.id===item.id))continue;
  recentCalls.unshift({id:item.id,text:String(item.text).slice(0,90),at:Date.now()});
  if(recentCalls.length>5)recentCalls.pop();
 }
}
function showCalls(){
 const list=document.getElementById("recent-raid-calls");
 if(!list)return;
 list.replaceChildren(...recentCalls.map(c=>{
  const li=document.createElement("li");li.textContent=new Date(c.at).toLocaleTimeString()+" · "+c.text;return li;
 }));
 if(!recentCalls.length)list.textContent="No recent callouts.";
}
const engine = BossLogic.create(DATA, {`],
  ["shown = items;",'shown = items;rememberCalls(items);if(document.getElementById("recent-raid-log"))showCalls();'],
  ["function showMapStatus() {",`function showMapStatus() {
  const anchor=$(".mapStatus");
  if(anchor&&!document.getElementById("recent-raid-log")){
   const log=document.createElement("section"),title=document.createElement("h3"),list=document.createElement("ol");
   log.id="recent-raid-log";list.id="recent-raid-calls";title.textContent="Recent callouts";
   log.className="raid-activity";log.append(title,list);anchor.after(log);showCalls();
  }`],
  // Queued validity is enforced by the voice scheduler before playback. Do not
  // abort an already audible instruction when its visual mechanic expires.
  ["engine.clear(Date.now());","engine.clear(Date.now());recentCalls.length=0;showCalls();"]
 ]);
}

