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
  ['const recentOpens = [];','const recentOpens = [], discoveryHistory=[]; const DEPARTURE_AGE=12000;'],
  ['      character = nextCharacter;','      if(identityChanged)discoveryHistory.length=0;\n      character = nextCharacter;'],
  ['let announced = Boolean(previous?.announced && sameSpot(previous.spot, location));',`const departure=recentRemovals.get(data.object)?.departure;
        let announced = Boolean(previous?.announced && sameSpot(previous.spot, location) ||
          departure?.announced && at-departure.at<=DEPARTURE_AGE && sameSpot(departure.spot,location) ||
          [...recentRemovals.values()].some(entry=>entry.departure?.announced&&at-entry.at<=DEPARTURE_AGE&&sameSpot(entry.departure.spot,location)&&!recentOpens.some(open=>open.at>=entry.at&&sameSpot(open.spot,location))));
        // A new object ID for a recently departed cube is not a new discovery.
        if(!announced&&!previous&&!Array.from(cubes.values()).some(cube=>sameSpot(cube.spot,location))&&!discoveryHistory.some(item=>sameSpot(item.spot,location)&&at-item.at<=EVENT_AGE)){
          discoveryHistory.unshift({spot:location,at});
          if(discoveryHistory.length>32)discoveryHistory.pop();
        }`],
  ['{ spot: removed.spot, at } : prior?.departure','{ spot: removed.spot, at, announced:removed.announced } : prior?.departure'],
  ['        for (const [id, cube] of cubes) {\n          if (dismissed.some',`        const lingering=[...recentRemovals].filter(([id,entry])=>!cubes.has(id)&&entry.departure&&at-entry.at<DEPARTURE_AGE&&!recentOpens.some(open=>open.at>=entry.at&&sameSpot(open.spot,entry.departure.spot)))
          .map(([id,entry])=>[id,{spot:entry.departure.spot,at:entry.at,announced:true,uncertain:true}]);
        for (const [id, cube] of [...cubes,...lingering]) {
          if (dismissed.some`],
  ['if (at - removal.at > EVENT_AGE) recentRemovals.delete(id);','if (at - removal.at > (removal.departure ? DEPARTURE_AGE : EVENT_AGE)) recentRemovals.delete(id);'],
  ['departure && at - departure.at <= EVENT_AGE ? departure.spot : null','departure && at - departure.at <= DEPARTURE_AGE ? departure.spot : null'],
  ['        recentRemovals.delete(data.object);\n        cubes.set(data.object, { spot: location, at, announced });', `        // Cube objects are stationary. A contradictory coordinate for the same
        // live ID is not silently interpreted as movement. Require corroboration.
        if(previous?.candidate&&at<=previous.candidate.at)return false;
        if(previous&&!sameSpot(previous.spot,location)){
          if(!previous.candidate||at<=previous.candidate.at||!sameSpot(previous.candidate.spot,location)){
            previous.candidate={spot:location,at};previous.uncertain=true;return true;
          }
        }
        recentRemovals.delete(data.object);
        cubes.set(data.object, { spot: location, at, announced });`],
  ['const target = { id, spot: cube.spot, observedAt: cube.at, announced: cube.announced };','const target = { id, spot: cube.spot, observedAt: cube.at, announced: cube.announced, accessible:true, uncertain:Boolean(cube.uncertain) };'],
  ['dismissed: dismissed.length, canUndo: lastDismissal.length > 0','discoveries:discoveryHistory.map(item=>({type:item.spot.cubeType,at:item.at})), dismissed: dismissed.length, canUndo: lastDismissal.length > 0'],
  ['    setText("status", status);',`    setText("status", status);
    setText("cube-discoveries",discoveryLog.slice(0,5).map(item=>new Date(item.at).toLocaleString(undefined,{month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"})+" · "+(item.type==="large"?"Large Hidden Cube":"Hidden Cube")).join(" | ")||"No confirmed discoveries yet.");`],

  // Position freshness and cube existence are intentionally independent.
  ['let position = null;', 'let position = null, visualPosition=null, facing=null; const positionSources=new Map();'],
  ['const MAX_ESTIMATE = 650;', 'const MAX_ESTIMATE = 150;'],
  ['(data.flags !== 0x13 || data.marker !== 2)', '(data.flags !== 0x13 || data.marker !== 2 || data.caster !== data.entity)'],
  ['    function snapshot() {', `    function setVisual(value) {
      visualPosition=value&&position&&value.fixAt===position.at&&[value.x,value.y,value.z,value.at,value.until,value.error].every(Number.isFinite)&&value.error<=3&&value.until>now()?value:null;
    }
    function snapshot() {`],
  ['game, inventory, record, snapshot, acknowledge, dismiss, currentMap:', 'game, inventory, record, snapshot, setVisual, acknowledge, dismiss, currentMap:'],
  ['position = null;\n      samples.length = 0;', 'position = null; visualPosition=null; facing=null; positionSources.clear();\n      samples.length = 0;'],
  ['    function record(type, data, meta) {', `    function recordFacing(word,at,source){
      const yaw=coordinate(word);if(!Number.isFinite(yaw)||Math.abs(yaw)>360||at<(facing?.at??-Infinity))return false;
      if(at===facing?.at&&source==="map-heading"&&facing.source!=="map-heading")return false;
      facing={degrees:((yaw+90)%360+360)%360,at,until:at+1200,source};return true;
    }
    function record(type, data, meta) {`],
  ['      if (spawn) {\n        const point = world(data);', `      if(type==="own-heading-turn")return recordFacing(data.yaw,at,type);
      if(type==="map-heading")return data.map===map&&recordFacing(data.yaw,at,type);
      if(type==="own-heading-dodge"){
        const action=data.skill%1000000;
        return Number.isSafeInteger(data.skill)&&data.skill>=11000000&&data.skill<20000000&&(action===100||action===101)&&!(data.castFlags&1)&&!(data.targetFlags&1)&&recordFacing(data.yaw,at,type);
      }
      if (spawn) {
        const point = world(data);`],
  ['const warp = type === "teleport-position" || mapUpdate;', `const warp = type === "teleport-position" || mapUpdate;
      const explicitFix=warp||type==="own-relocation"||type.startsWith("own-stop-")||type.startsWith("own-correction-");`],
  ['        sceneAt = at;\n        recentRemovals.clear();', '        sceneAt = at; facing=null; visualPosition=null; positionSources.clear();\n        recentRemovals.clear();'],
  ['const fix = { ...point, at };', `const fix = { ...point, at, source:type };
      if(type==="own-relocation")recordFacing(data.yaw,at,type);
      if(explicitFix)visualPosition=null;
      const previousSource=positionSources.get(type);
      positionSources.set(type,{source:type,at,count:(previousSource?.count??0)+1});`],
  ['if (warp || step > Math.max(150, elapsed * MAX_SPEED) ||', 'if (explicitFix || step > Math.max(150, elapsed * MAX_SPEED) ||'],
  ["const POSITION_AGE = 6000;", `const POSITION_AGE = 6000;
  const STATIONARY_POSITION_AGE = 60000;`],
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
      // Preserve last-known coordinates until the scene/identity changes.
      // Age gates direction and extrapolation, not the existence of the radar.
      const visual=position&&visualPosition?.fixAt===position.at&&visualPosition.until>at?visualPosition:null;
      const localPosition = visual || (position && at<=positionDeadline(position) && canProject() ? estimate(position, at) || position : position);`],
  ["if (position && (at < position.at || (!warp && at - position.at < SAMPLE_GAP))) return false;",
   'if (position && (at < position.at || (!explicitFix && at === position.at))) return false;'],
  ["position.at+POSITION_AGE:null", "visual?visual.until:Math.max(positionDeadline(position),at+2000):null, positionFreshUntil:localPosition?(visual?visual.until:position.at+1500):null, positionOld:Boolean(localPosition && !visual && at-position.at>=1500), positionFix:position?{x:position.x,y:position.y,z:position.z,at:position.at,source:position.source}:null, visualEstimate:visual, characterHeading:facing&&facing.until>at?facing:null, positionSources:[...positionSources.values()]"],
  ["const point = world(data);\n      if (!point && !mapUpdate) return false;",`const point = world(data);
      if (!point && (!mapUpdate || map === data.map)) return false;`],
  ['const projection = canProject() && position?.motion', 'const projection = !visual && canProject() && position?.motion'],
  ['positioned: markers.length > 0,', 'positioned: markers.length > 0, positionOld:state.positionOld, estimated:Boolean(state.visualEstimate), heightUnknown:!state.positionFix||Date.now()-state.positionFix.at>1500,'],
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
  ['const range = 115;', 'let range = 115; const zoom=DirectionNavigation.radarZoom();'],
  ['for (const metres of [25, 50, 75, range]) {','for (const metres of [range/4,range/2,range*3/4,range]) {'],
  ['return { cubeType: target.cubeType, east, north, height, distance: Math.hypot(east, north) };','return { cubeType: target.cubeType, east, north, height, distance: Math.hypot(east, north), primary:target.primary, uncertain:target.uncertain };'],
  ['}).sort((a, b) => a.distance - b.distance);','}).sort((a, b) => Number(Boolean(b.primary))-Number(Boolean(a.primary)) || a.distance - b.distance);'],
  ['const distance = Math.round(target.distance);',`const distance = Math.round(target.distance);
    const stale=current.positionOld||target.uncertain;
    const zoomState=zoom.step(target.distance,stale,at);range=zoomState.range;
    canvas.style.opacity=stale?".45":"1";`],
  ['setText("direction", distance < 3 ? "HERE" : current.compact ? `${arrows[bearing]} ${compass[bearing]}` : compass[bearing]);', 'setText("direction", stale ? "Refresh position" : current.estimated&&distance<3 ? "Nearby (est.)" : distance < 3 ? "HERE" : current.compact ? `${arrows[bearing]} ${compass[bearing]}` : compass[bearing]);'],
  ['setText("distance", `~${distance} m`);', 'setText("distance", stale ? `Last ~${distance} m` : current.estimated ? `Est. ~${distance} m` : `~${distance} m`);'],
  ['setText("elevation", Math.abs(height) >= 3 ? `${height > 0 ? "↑" : "↓"} ${Math.abs(height)} m` : "Level");','setText("elevation", stale||current.heightUnknown||!Number.isFinite(height) ? "" : Math.abs(height) >= 3 ? `${height > 0 ? "↑" : "↓"} ${Math.abs(height)} m` : "Level");'],
  ['current.travelHeading, targets]','current.travelHeading, range, targets]'],
  ['  function drawPlayer(heading) {',`  function drawRangeLabel() {
    screen.save();screen.font="600 9px system-ui";screen.textAlign="left";screen.textBaseline="top";
    screen.strokeStyle=ink;screen.lineWidth=2.5;screen.fillStyle="#a7c9cf";
    const label=Math.round(range)+" m";screen.strokeText(label,5,5);screen.fillText(label,5,5);screen.restore();
  }

  function drawPlayer(heading) {`],
  ['drawPlayer(current.travelHeading);','drawPlayer(current.positionOld?null:current.travelHeading);drawRangeLabel();'],
  ['if (projection && at < projection.until) queuePaint();','if (!canvas.hidden&&zoomState.moving) queuePaint(34);else if (projection && at < projection.until) queuePaint();'],
  ['function queuePaint() {','function queuePaint(delay=paintInterval) {'],
  ['}, paintInterval);','}, delay);'],
  ['current = state;','if(!state?.positioned||state.preview!==current?.preview||state.revision!==current?.revision){zoom.reset();range=115;}\n    current = state;'],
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


