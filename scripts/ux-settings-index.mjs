// Build only from packaged, static UI labels. No live game or user data.
import fs from "node:fs";
import path from "node:path";
const modules=[["dps-meter","meter","DPS Meter"],["boss-telegraph","raid","Raid Assistant"],["heal-alert","combat","Combat Tracker"],["objective-tracker","objective","Boss HP Tracker"],["black-cloud-cards","utility","Black Cloud Shop"],["hidden-cube-radar","cube","Hidden Cube Radar"],["event-timers","timers","Event Timers"],["performance-monitor","performance","Ping & FPS"],["combat-pulse","pulse","Combat Pulse"],["cleric-helper","cleric","Cleric Helper"]];
const safe=/^[A-Za-z][A-Za-z0-9_-]{0,79}$/;
const text=s=>s.replace(/<[^>]*>/g," ").replace(/&(?:amp|quot|lt|gt|nbsp|#39);/g,e=>({"&amp;":"&","&quot;":'"',"&lt;":"<","&gt;":">","&nbsp;":" ","&#39;":"'" }[e]||" ")).replace(/\s+/g," ").trim();
// Transient confirmations are not settings and must never be search destinations.
const transient=/^(?:draft-full|draft-style|apply-look|cancel-look|(?:retention|shop-reset|preset)-(?:confirm|keep)|clear-(?:accept|cancel)|history-delete-(?:accept|cancel)|crop-(?:apply|cancel|reset|rotate|center)|meter-hint-dismiss|practice-session-action|lab-details|history-retry|admin|capture-cancel|history-prev|history-next)$/;
const attr=(s,k)=>s.match(new RegExp("\\b"+k+"\\s*=\\s*(['\"])(.*?)\\1","i"))?.[2]||"";
export function buildSettingsIndex(bundle){
 const rows=[],seen=new Set();
 const captions={
  "capture-abyss":"Track damage in the Abyss","skills-selected-only":"Selected skills only","buffs-selected-only":"Selected buffs only",
  "history-from":"History start date","history-to":"History end date","history-reset":"Reset history filters",
  "preset-delete":"Delete saved appearance","preset-copy":"Duplicate saved appearance","preset-rename":"Rename saved appearance",
  "preset-save":"Save current appearance","preset-load":"Preview saved appearance","history-pin":"Compare with another fight"
 };
 function add(tab,module,label,target,kind="id",desc=""){
  const managed={
    meter:["pvpTimeout","motionProtect","lowOpacityProtection","standbyIdleOpacity","standbyHoverOpacity","capture-protect","standbyPerformanceWindow"],
    objective:["autoBoss","type-corridor","type-abyss","visible"],
    cube:["compact"],utility:["auto","allow-abyss","badge-filter","hide-after"],timers:["motion"]
  };
  if(managed[tab]?.includes(target))return;
  if(transient.test(target)||!safe.test(target)||!label||label.length>110||rows.length>=768)return;
  // Prefer the actual destination over duplicate buttons linking to the same tab.
  if(tab==="meter"&&["open-visuals","live","history-back","playerFilter","capture-frames","transfer-in","transfer-out","transfer-private","transfer-batch","transfer-text","manage-storage","history-search","history-sort","history-player","history-class","history-index"].includes(target))return;
  if((tab==="raid"&&target==="enabled")||(tab==="objective"&&["refresh-feed","age","avoidDuplicate"].includes(target))||(tab==="cube"&&["radar-enabled","radar"].includes(target))||(tab==="timers"&&target==="community")||(tab==="meter"&&["clear","clear-confirm","standbyInfo","appearance-preview"].includes(target)))return;
  if(target==="nowPlaying"){label="Now Playing";desc="Spotify Spicetify YouTube Music YTM Pear Desktop music player";}
  if(Object.hasOwn(captions,target))label=captions[target];
  if(tab==="meter"&&target.startsWith("theme-"))label+=" appearance by activity";
  const key=tab+":"+kind+":"+target;if(seen.has(key))return;seen.add(key);
  rows.push({tab,name:module+" · "+label,desc,task:"control-"+kind+":"+target});
 }
 for(const [id,tab,module] of modules){
  const file=path.join(bundle,id,"index.html");if(!fs.existsSync(file))continue;
  const page=fs.readFileSync(file,"utf8");
  for(const m of page.matchAll(/<label\b([^>]*)>([\s\S]*?)<\/label>/gi)){
   const body=m[2],control=body.match(/<(?:input|select|textarea)\b[^>]*>/i),label=body.match(/<b\b[^>]*>([\s\S]*?)<\/b>/i);
   if(!control){
    const target=attr(m[1],"for");
    if(safe.test(target)&&page.includes('id="'+target+'"'))add(tab,module,text(label?.[1]||body),target);
    continue;
   }
   const caption=text(label?.[1]||body.slice(0,control.index)||body.slice(control.index+control[0].length));
   const target=attr(control[0],"id")||attr(m[1],"for");
   const help=body.match(/<small\b[^>]*>([\s\S]*?)<\/small>/i);
   if(target)add(tab,module,caption,target,"id",text(help?.[1]||"").slice(0,180));
   else if(id==="boss-telegraph"){const cls=attr(control[0],"class");if(safe.test(cls))add(tab,module,caption,cls,"class",text(help?.[1]||"").slice(0,180));}
  }
  for(const m of page.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/gi)){
   const target=attr(m[1],"id"),caption=text(m[2]);if(target&&caption&&!/^[×+−*]$/.test(caption))add(tab,module,caption,target);
  }
  for(const m of page.matchAll(/<(?:input|select|textarea)\b[^>]*>/gi)){
   const target=attr(m[0],"id"),caption=attr(m[0],"aria-label");
   if(caption&&target)add(tab,module,text(caption),target);
  }
  if(id==="combat-pulse"){
   const js=path.join(bundle,id,"plugin.js");
   if(fs.existsSync(js)){
    const source=fs.readFileSync(js,"utf8");
    const schema=source.match(/const schema=\{([\s\S]*?)\n\};/)?.[1]||"";
    const groups=source.match(/const groups=\{([\s\S]*?)\n\};/)?.[1]||"";
    const labels=new Map([...schema.matchAll(/\["([A-Za-z][A-Za-z0-9]*)","([^"]+)",/g)].map(m=>[m[1],m[2]]));
    // Index only controls actually generated by the active groups, not hidden legacy schema.
    for(const group of groups.matchAll(/\["[^"]+","[^"]*",\[([^\]]+)\]\]/g)){
     for(const m of group[1].matchAll(/"([A-Za-z][A-Za-z0-9]*)"/g)){
      const key=m[1],label=labels.get(key);
      if(label){
       // The short visible labels are deliberately identical across channels.
       // Search needs channel context so "personal impact shake" and "party
       // impact shake" resolve to distinct controls, without changing UI labels.
       const advanced=group.index>groups.indexOf('"Advanced Custom"')&&group.index<groups.indexOf("Shared:");
       const channel=key==="reducedMotion"?"":advanced?"Advanced Custom ":key.startsWith("party")?"Party ":"Personal ";
       add(tab,module,channel+label,key==="overlay"||key==="lock"?key:"pulse-"+key);
      }
     }
    }
   }
  }
  if(id==="dps-meter"){
   add(tab,module,"Information preset","information-preset");
   const js=path.join(bundle,id,"plugin.js");if(fs.existsSync(js)){
    const labels=fs.readFileSync(js,"utf8").match(/const cardLabels=\{([\s\S]*?)\};/)?.[1]||"";
    for(const m of labels.matchAll(/([A-Za-z][A-Za-z0-9_]+):"([^"]+)"/g))add(tab,module,m[2],m[1]);
   }
  }
 }
 return rows;
}


