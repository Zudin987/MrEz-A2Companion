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
  ["if (!identityChanged && same) return false;",`
      const expired=now()-inventoryAt>120000;
      if(next!==null)inventoryAt=now();
      if (!identityChanged && same && !expired) return false;`],
  ["return { running, paused, targets, travelHeading, projection, keys, blocked,","return { running, paused, targets, travelHeading, projection, inventoryOld:now()-inventoryAt>120000, keys, blocked,"],
  ['else if (!keys.regular) status =', 'else if (state.inventoryOld) status = "Last known key count · waiting for a bag update";\n    else if (!keys.regular) status ='],
  ["const localPosition = canProject() ? estimate(position, at) : position;",`
      // Keep the cube and bag count while waiting for a reliable new fix.
      const localPosition = position && at-position.at>POSITION_AGE ? null : canProject() ? estimate(position, at) : position;`],
  ["if (position && (at < position.at || (!warp && at - position.at < SAMPLE_GAP))) return false;",
   'if (position && (at < position.at || (!warp && type !== "own-cast-position" && at - position.at < SAMPLE_GAP))) return false;']
 ]);
 edit("boss-telegraph/plugin.js",[
  ["const engine = BossLogic.create(DATA, {",`
const recentCalls=[];
function rememberCalls(items){
 for(const item of items){
  if(item.preview||!item.text||recentCalls.some(call=>call.id===item.id))continue;
  recentCalls.unshift({id:item.id,text:String(item.text).slice(0,90),at:Date.now()});
  if(recentCalls.length>20)recentCalls.pop();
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
  ["shown = items;",'shown = items;rememberCalls(items);if(document.getElementById("recent-raid-log")?.open)showCalls();'],
  ["function showMapStatus() {",`function showMapStatus() {
  const anchor=$(".mapStatus");
  if(anchor&&!document.getElementById("recent-raid-log")){
   const log=document.createElement("details"),title=document.createElement("summary"),list=document.createElement("ol");
   log.id="recent-raid-log";list.id="recent-raid-calls";title.textContent="Recent callouts";
   log.append(title,list);log.ontoggle=showCalls;(anchor.closest(".callout-options")||anchor).after(log);
  }`],
  ["const slot = { node: null,", "const slot = { valid:next.active, node: null,"],
  ["if (!playing || Date.now() < playing.until) return;", "if (!playing || (Date.now() < playing.until && (!playing.valid || playing.valid()))) return;"],
  ["waiting = { text, clip, prio, valid, test };", `const queuedAt=Date.now(),original=valid;
  waiting = { text, clip, prio, active:original, valid:()=> (test||Date.now()-queuedAt<4000)&&(!original||original()), test };`],
  ["engine.clear(Date.now());","engine.clear(Date.now());recentCalls.length=0;showCalls();"]
 ]);
}
