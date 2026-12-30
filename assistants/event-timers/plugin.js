const $ = id => document.getElementById(id);
const defaults = {overlay:true, lock:false, alerts:true, sound:false, chime:"chime", volume:65, community:true, communityVersion:1, visualVersion:1, leadMinutes:5, horizon:0, manualServer:0, motion:true, size:"normal", autoFactionPins:true, pins:["festival-elyos","invasion-elyos"]};
const presetNames={minimal:"Minimal",elyos:"Recommended · Elyos",asmodian:"Recommended · Asmo","minmax-elyos":"Minmax Elyos","minmax-asmodian":"Minmax Asmo",all:"Enable All"};
const items = [...EVENTS, ...BOSSES];
const byId = new Map(items.map(item => [item.id, item]));
const mapBosses = new Set(BOSSES.map(item => item.id));
const scheduledSpawns={"field:2001":["2001"],"boss-kaira":["2002"],"boss-nahma":["2003","2004","2005"],"boss-executor-tamasa":["2006"],"boss-executor-argo":["2007"],"boss-executor-kaira":["2008"]};
// Global Dec 30 A2Tools 2.1.32 field_bosses mapping; only local map 22 is trusted here.
const middleSpawns={"boss-middle-nahma":["2201","2202"],"boss-middle-dramos":["2203"],"boss-middle-ducal":["2204"],"boss-middle-marakha":["2205"]};
const middleIds=new Set(Object.values(middleSpawns).flat().map(id=>"field:"+id));
const reportIds=new Set([...mapBosses,...Object.values(scheduledSpawns).flat().map(id=>"field:"+id),...middleIds]),scheduledActive=new Map(),seenUp=new Map();
const clock = () => typeof a2.now === "function" ? a2.now() : Date.now();
let prefs = {...defaults,preset:"minimal",pins:[...defaults.pins]};
let pinCache=null;
function presetPins(mode){return TimerLogic.presetPins(mode,items,EventArt.category);}
function renderPreset(){for(const b of document.querySelectorAll("[data-timer-preset]"))b.setAttribute("aria-pressed",String(prefs.preset===b.dataset.timerPreset));Companion.put($("timer-preset-state"),presetNames[prefs.preset]||"Custom");}
function applyPreset(mode){prefs.preset=mode;prefs.autoFactionPins=mode!=="all";prefs.pins=presetPins(mode);void savePrefs(prefs);renderPreset();tick();}

function effectivePins(){
 const side=String(server)[0]==="2"?"asmodian":"elyos";
 if(pinCache?.pins===prefs.pins&&pinCache.side===side&&pinCache.auto===prefs.autoFactionPins)return pinCache.ids;
 const ids=[...new Set(prefs.pins.map(id=>prefs.autoFactionPins&&/^(festival|invasion)-(elyos|asmodian)$/.test(id)?id.replace(/-(elyos|asmodian)$/,"-"+side):id))];
 pinCache={pins:prefs.pins,side,auto:prefs.autoFactionPins,ids,set:new Set(ids)};
 return ids;
}
function isPinned(id){effectivePins();return pinCache.set.has(id);}
let server = 0, detectedServer=0, game = false, visible = false, ready = false, cacheDirty = false;
let local = new Map(), shared = new Map(), rows = new Map(), order = [];
const serverCaches = new Map();
function retainCache(id, entries){if(!validServer(id))return;serverCaches.delete(id);serverCaches.set(id,[...entries].slice(0,64));while(serverCaches.size>16)serverCaches.delete(serverCaches.keys().next().value);}
function restoreCache(id, entries, middleMappingCurrent=false){if(!validServer(id)||!Array.isArray(entries))return;const restored=new Map(),now=clock();for(const row of entries.slice(0,64)){if(!Array.isArray(row)||!reportIds.has(row[0])||(!middleMappingCurrent&&middleIds.has(row[0])))continue;const v=TimerLogic.observation({state:row[1]?.state,reportedAt:row[1]?.seen/1000,nextSpawn:row[1]?.at/1000},now);if(v)restored.set(row[0],v);}retainCache(id,restored);}
function activateCache(id){for(const [key,value] of serverCaches.get(id)||[]){if((local.get(key)?.seen||0)<=value.seen)local.set(key,value);recentMap=Math.max(recentMap,value.seen);}}
let request = null, retryAt = 0, fetchError = false, nextSave = 0, feedEpoch = 0, followedServer=0, followedKey="", followBusy=false, liveConnected=false, feedSeen=0, followRetry=0;
let recentMap = 0, lastTick = 0, alert = null, invasion = null, audio = null;
const CHIMES={chime:[[760,0,.18],[1000,.14,.3]],bell:[[660,0,.7],[1320,0,.35]],sparkle:[[1047,0,.16],[1319,.08,.16],[1568,.16,.24]],soft:[[523,0,.45],[659,.22,.45]],harp:[[523,0,.25],[659,.08,.25],[784,.16,.25],[1047,.24,.35]],ping:[[1400,0,.18],[1400,.26,.18]],gong:[[147,0,.9],[294,0,.45]]};
let lastChime=0;
const notices=new Map();
const fired = new Map(), snoozed = new Map();
function snoozeRemaining(id,now=clock()){const until=snoozed.get(id)||0;if(until<=now){snoozed.delete(id);return 0;}return until-now;}
const feedback = message => Companion.put($("feedback"), message);
const savePrefs = Companion.preference(value => a2.storage.set("preferences", value), $("save-state"));
const saveMaps = Companion.latest(value => a2.storage.set("maps", value), message => {
  if (message) { cacheDirty = true; feedback(message); }
});
const overlay = Companion.overlay("event-timers", {width: 440, height: 156}, feedback);
const when = new Intl.DateTimeFormat(undefined, {month:"short", day:"numeric", hour:"numeric", minute:"2-digit"});

function restore(raw) {
  if (!raw || typeof raw !== "object") return {...defaults,preset:"minimal",pins:[...defaults.pins]};
  return {
    ...raw,preset:Object.hasOwn(presetNames,raw.preset)?raw.preset:"custom",overlay:raw.visualVersion===1?raw.overlay!==false:true, visualVersion:1, lock:raw.lock === true, alerts:raw.alerts !== false,
    sound:raw.sound === true, chime:Object.hasOwn(CHIMES,raw.chime)?raw.chime:"chime",volume:Number.isFinite(raw.volume)?Math.max(0,Math.min(100,raw.volume)):65, community:true, communityVersion:1, manualServer:validServer(Number(raw.manualServer))?Number(raw.manualServer):0, motion:true, size:["small","normal","large"].includes(raw.size)?raw.size:"normal",
    horizon:[0,5,10,15,30].includes(raw.horizon)?raw.horizon:0,
    leadMinutes:[1,3,5,10,15].includes(Number(raw.leadMinutes))?Number(raw.leadMinutes):5,
    autoFactionPins:raw.autoFactionPins===true,
    pins:[...new Set(Array.isArray(raw.pins) ? raw.pins.flatMap(id=>id==="boss-tamasa-argo-kaira"?["boss-executor-tamasa","boss-executor-argo","boss-executor-kaira"]:[id]).filter(id => byId.has(id)) : [])].slice(0, items.length)
  };
}
function rememberCache() {
  if (!server) return;
  nextSave = Date.now() + 60_000;
  cacheDirty = false;
  retainCache(server,local);
  void saveMaps({version:3,server,servers:[...serverCaches]});
}
function validServer(id){const slots={1:9,2:5,3:23,4:6,5:10};return Number.isInteger(id)&&[1,2].includes(Math.floor(id/1000))&&id%100>=1&&id%100<=(slots[Math.floor(id/100)%10]||0);}
function switchServer(id) {
  if ((id!==0&&!validServer(id)) || server === id) return;
  if(server){retainCache(server,local);if(cacheDirty)rememberCache();}
  server = id;
  local.clear();
  shared.clear();scheduledActive.clear();seenUp.clear();
  fired.clear();notices.clear();snoozed.clear();alert=null;fetchError=false;followRetry=0;lastTick=0;
  feedEpoch += 1;
  recentMap = retryAt = feedSeen = 0; liveConnected=false;
  cacheDirty = false;
  invasion = null;
  activateCache(server);
}
function acceptMap(map) {
  if (!map?.bosses || typeof map.bosses !== "object" || map.server !== server || !server) return;
  const now = clock();
  for (const [boss, raw] of Object.entries(map.bosses)) {
    const id = "field:" + boss;
    const entry = TimerLogic.observation(raw, now);
    if (!reportIds.has(id) || (middleIds.has(id)&&map.map!==22) || !entry || (local.get(id)?.seen ?? 0) > entry.seen) continue;
    const prior = local.get(id);
    if (!prior || prior.seen !== entry.seen || prior.state !== entry.state || prior.at !== entry.at) cacheDirty = true;
    local.set(id, entry);
    recentMap = Math.max(recentMap, entry.seen);
  }
  if (cacheDirty && Date.now() >= nextSave) rememberCache();
}
async function fetchCommunity() {
  if (!server || !prefs.community || (!visible && (!game || !prefs.pins.length)) || request || Date.now() < retryAt) return;
  const captured = feedEpoch;
  retryAt = Date.now() + (liveConnected ? 120_000 : 30_000);
  request = a2.bossTimers(server);
  try {
    const response = await request;
    if (captured !== feedEpoch || !prefs.community) return;
    if (!response?.bosses || (response.server && Number(response.server) !== server)) throw Error("Community feed unavailable");
    const now = clock();
    for(const [boss,raw] of Object.entries(response.bosses)) acceptShared(boss,raw,now);
    feedSeen=Date.now();
    fetchError = false;
  } catch {
    if (captured === feedEpoch) fetchError = true;
  } finally {
    request = null;
  }
}
function acceptShared(boss,raw,now=clock()){
 const id="field:"+boss,entry=TimerLogic.observation(raw,now);
 if(reportIds.has(id)&&!middleIds.has(id)&&entry&&entry.seen>=(shared.get(id)?.seen||0))shared.set(id,entry);
}
async function syncFollow(){
 if(followBusy||Date.now()<followRetry||typeof a2.followBosses!=="function")return;
 const ids=prefs.community&&server&&game?[...new Set(prefs.pins.flatMap(id=>mapBosses.has(id)?[id.slice(6)]:scheduledSpawns[id]||[]))].sort((a,b)=>Number(b.length<6)-Number(a.length<6)||a.localeCompare(b)).slice(0,50):[];
 const target=ids.length?server:0,key=ids.join(",");
 if(followedServer===target&&followedKey===key)return;
 followBusy=true;
 try{
  if(followedServer&&followedServer!==target){await a2.followBosses(followedServer,[]);followedServer=0;followedKey="";liveConnected=false;}
  if(target){await a2.followBosses(target,ids);followedServer=target;followedKey=key;}
 }catch{liveConnected=false;retryAt=0;followRetry=Date.now()+30000;}
 finally{followBusy=false;}
}
a2.on("bossLive",m=>{
 if(!prefs.community||Number(m?.server)!==server)return;
 if(m.type==="status"){liveConnected=m.connected===true;retryAt=0;}
 else if(m.type==="state"){for(const [id,raw] of Object.entries(m.bosses||{}))acceptShared(id,raw);feedSeen=Date.now();}
 else if(m.type==="boss"){acceptShared(m.boss,m.entry);feedSeen=Date.now();}
});
function timer(item, now) {
  if (mapBosses.has(item.id)&&!scheduledSpawns[item.id]) return TimerLogic.worldBoss(local.get(item.id), prefs.community ? shared.get(item.id) : null, now, game);
  const side = String(server)[0] === "2" ? "asmodian" : String(server)[0] === "1" ? "elyos" : null;
  if (item.side && item.side !== side) return null;
  if(item.id.startsWith("invasion"))return TimerLogic.invasionState(item,TimerLogic.timezone(server),now,game?invasion:null);
  if(item.id==="artifact")return TimerLogic.siegeState(item,TimerLogic.timezone(server),now,server);
  const next = TimerLogic.nextOf(item, TimerLogic.timezone(server), now, server);
  if (!next) return null;
  // A published start is not a live match/boss or an inferred end time.
  if(middleSpawns[item.id])return TimerLogic.middleBossState(middleSpawns[item.id].map(id=>local.get("field:"+id)),next,now,game);
  if(item.id==="abyss-outland")return TimerLogic.outlandState(next,now);
  if(item.startOnly)return {at:next.at,label:next.at<=now?"Scheduled start":null,source:"Server schedule",active:false};
  if(scheduledSpawns[item.id]){
    const ids=scheduledSpawns[item.id],reports=ids.map(id=>{const key="field:"+id,a=local.get(key),b=prefs.community?shared.get(key):null;return {id,info:!a?b:!b||a.seen>=b.seen?a:b};});
    const old=scheduledActive.get(item.id);const at=next.at<=now?next.at:old;
    if(at!==undefined){
      // Retain the spawn identity even after the scheduled window expires,
      // so a later live report can correct an unconfirmed result.
      scheduledActive.set(item.id,at);
      const recent=reports.filter(r=>r.info&&r.info.seen>=at&&r.info.seen<=now+30000);
      const alive=recent.filter(r=>r.info.state==="up");
      const freshAlive=alive.filter(r=>now-r.info.seen<=45000);
      if(alive.length){const previous=seenUp.get(item.id);seenUp.set(item.id,{at,ids:[...new Set([...(previous?.at===at?previous.ids:[]),...alive.map(r=>r.id)])]});}
      const known=seenUp.get(item.id),needed=item.id==="boss-nahma"&&known?.at===at?known.ids:ids;
      const dead=needed.every(id=>recent.some(r=>r.id===id&&r.info.state==="dead"));
      if(!dead&&(freshAlive.length||now<at+180000)){
        return {at,active:true,label:freshAlive.length?"Alive": "Due / unconfirmed",source:freshAlive.length?"Boss report":"Schedule · awaiting confirmation"};
      }
      if(notices.get(item.id)?.at<=at)notices.delete(item.id);
      const later=next.at<=now?TimerLogic.nextOf(item,TimerLogic.timezone(server),next.end+1,server):next;
      return later?{at:later.at,end:later.end,source:dead?"Boss defeated":"Previous spawn unconfirmed",dead:dead||undefined}:null;
    }
    return {at:next.at,end:next.end,source:"Server schedule"};
  }
  const chance = item.id.startsWith("invasion");
  return {
    at: next.at,end:next.end, label:next.at <= now ? TimerLogic.countdown(next.end,now) : null,
    source:chance ? "Possible window" : "Server schedule",
    active:next.at <= now
  };
}
function star(item) {
  const row = document.createElement("article");
  row.className = "timer-row";
  const head = document.createElement("div");
  const icon=EventArt.create(EventArt.icon(item,false));
  const name = document.createElement("strong");
  name.textContent = item.name;
  const info = document.createElement("small");
  const reminder=document.createElement("small");reminder.className="event-reminder-state";head.append(name, info,reminder);
  const time = document.createElement("time");
  time.className = "timer-time";
  const pin = document.createElement("button");
  pin.className = "pin";
  pin.type = "button";
  pin.addEventListener("click", () => {
    const active = isPinned(item.id);
    if(active)snoozed.delete(item.id);
    prefs.pins = active ? prefs.pins.filter(id => id !== item.id && !(prefs.autoFactionPins&&/^(festival|invasion)-/.test(item.id)&&id.split("-")[0]===item.id.split("-")[0])) : [...prefs.pins, item.id];
    prefs.preset="custom";renderPreset();
    void savePrefs(prefs);
    feedback("");
    tick();
    if (!row.isConnected) (document.querySelector(".event-tabs button[aria-pressed=true]")?.offsetWidth?document.querySelector(".event-tabs button[aria-pressed=true]"):$("view")).focus();
  });
  const snooze=document.createElement("button");snooze.type="button";snooze.className="event-snooze";snooze.title="Temporarily hide this event and silence its reminders";
  snooze.onclick=()=>{if(!isPinned(item.id))return;if(snoozeRemaining(item.id))snoozed.delete(item.id);else{snoozed.set(item.id,clock()+15*60000);notices.delete(item.id);if(alert?.message?.startsWith(item.name+" ·"))alert=null;}tick();};
  head.append(snooze);row.append(icon, head, time, pin);
  return {row, info, time, pin, icon, reminder,snooze};
}
let mutedUntil=0,reducedByWorkspace=false;
a2.on("companionComfort",value=>{reducedByWorkspace=value?.reduceMotion===true;});
const muteButton=document.createElement("button");
muteButton.type="button";muteButton.textContent="Mute for one hour";
$("test").after(muteButton);
muteButton.onclick=()=>{mutedUntil=Date.now()<mutedUntil?0:Date.now()+3600000;tick();};
const horizon=document.createElement("label");
horizon.className="setting";
horizon.innerHTML='<span><b>Show pinned events within</b><small>Overlay only. Reminder times stay unchanged.</small></span><select id="horizon"><option value="0">Automatic</option><option value="5">5 minutes</option><option value="10">10 minutes</option><option value="15">15 minutes</option><option value="30">30 minutes</option></select>';
$("size").closest("label").after(horizon);
function render(list, now) {
  muteButton.textContent=Date.now()<mutedUntil?"Resume reminders":"Mute for one hour";
  let next=null;
  for(const {item,state} of list){
   if(!isPinned(item.id)||snoozeRemaining(item.id,now))continue;
   const prep=state.phase==="prep";
   const at=state.at;
   if(Number.isFinite(at)&&at>now&&(!next||at<next.at))next={item,state,at,phase:prep?" · Preparation":item.id==="artifact"?" · Battle starts":""};
  }
  Companion.put($("reminder-summary"),effectivePins().length+" pinned · "+(prefs.alerts?"Reminders "+prefs.leadMinutes+" min before and at start":"Reminders off"));
  Companion.put($("next-event"),next?"Next pinned · "+next.item.name+next.phase+" · "+TimerLogic.countdown(next.at,now)+" · "+next.state.source:"No upcoming pinned time. Browse events to add a pin.");
  if(prefs.alerts&&next){
    const lead=next.at-prefs.leadMinutes*60000;
    const at=lead>now?lead:next.at;
    const action=mutedUntil>Date.now()?"Muted until "+when.format(mutedUntil):"Scheduled reminder · "+when.format(Date.now()+at-now);
    Companion.put($("reminder-summary"),effectivePins().length+" pinned · "+action);
  }
  const words = $("search").value.trim().toLowerCase();
  const selected = $("view").value;
  const shown = list.filter(({item, state}) => {
    if (words && !`${item.name} ${item.area ?? ""}`.toLowerCase().includes(words)) return false;
    if (selected === "pinned") return isPinned(item.id);
    return EventArt.category(item)===selected;
  });
  shown.sort((a,b)=>Number(isPinned(b.item.id))-Number(isPinned(a.item.id)));
  const wanted = shown.map(({item}) => item.id);
  if (wanted.join() !== order.join()) {
    const container = $("timers");
    const focused = container.contains(document.activeElement) ? document.activeElement : null;
    const nextRows = new Map(wanted.map(id => [id, rows.get(id) ?? star(byId.get(id))]));
    container.replaceChildren(...Array.from(nextRows.values(), entry => entry.row));
    if (focused?.isConnected) focused.focus({preventScroll:true});
    else if (focused) $("view").focus({preventScroll:true});
    rows = nextRows;
    order = wanted;
  }
  $("empty").hidden = shown.length > 0;
  for (const {item, state} of shown) {
    const row = rows.get(item.id);
    const pinned = isPinned(item.id),remaining=snoozeRemaining(item.id,now);
    row.snooze.hidden=!pinned;Companion.put(row.snooze,remaining?"Resume · "+Math.ceil(remaining/60000)+"m":"Snooze 15m");row.snooze.setAttribute("aria-pressed",String(!!remaining));
    Companion.put(row.reminder,pinned?(prefs.alerts?"Pinned · reminders on":"Pinned · reminders off"):"");row.reminder.hidden=true;
    EventArt.update(row.icon,EventArt.icon(item,state.active===true));
    Companion.put(row.pin, pinned ? "Unpin" : "Pin");
    row.pin.setAttribute("aria-label", `${pinned ? "Unpin" : "Pin"} ${item.name}`);
    row.pin.setAttribute("aria-pressed", String(pinned));row.pin.title=pinned?"Unpin event; reminders follow your reminder settings":"Pin event for quick access and optional reminders";
    Companion.put(row.time, state.label ?? TimerLogic.countdown(state.at, now));
    row.time.title = state.at ? when.format(state.at) : "";
    const age = state.seen ? ` · read ${TimerLogic.countdown(now + Math.max(0, now - state.seen), now)} ago` : "";
    const tp=EventArt.teleport(item,server);Companion.put(row.info, [item.area,tp?"TP "+tp:"", state.source + age].filter(Boolean).join(" · "));
  }
  const zone = TimerLogic.timezone(server);
  Companion.put($("server"), server ? `${SERVERS[server] ?? "Server " + server}${zone ? " · " + zone : ""}` : "Log in to identify your server.");
  const source = prefs.community ? (fetchError ? "Community reports unavailable · keeping last known observations." : liveConnected ? "Live community updates connected." : feedSeen ? `Community refreshed ${when.format(feedSeen)}.` : "Waiting for community reports.") : recentMap ? `Last boss-map update ${when.format(recentMap)}.` : "Local-only mode · open the game map for field boss reports.";
  Companion.put($("source"), source);
}

async function enableSound() {
  if (!prefs.sound) return;
  try {
    audio ??= new AudioContext();
    await audio.resume();
  } catch { feedback("Use Test reminder to enable sound in this session."); }
}
async function playChime(preview=false){
  if(window.companionVolume===0||!preview&&window.companionQuiet)return;
 if((!prefs.sound&&!preview)||prefs.volume<=0)return;
 if(!preview&&Date.now()-lastChime<800)return;
 lastChime=Date.now();
 try{audio??=new AudioContext();await audio.resume();if(audio.state!=="running")return;const at=audio.currentTime;
 for(const [frequency,delay,length] of CHIMES[prefs.chime]||CHIMES.chime){const osc=audio.createOscillator(),gain=audio.createGain();osc.type=prefs.chime==="harp"?"triangle":"sine";osc.frequency.value=frequency;const start=at+delay;gain.gain.setValueAtTime(.001,start);gain.gain.linearRampToValueAtTime(.13*prefs.volume/100*(window.companionVolume??1),start+.015);gain.gain.exponentialRampToValueAtTime(.001,start+length);osc.connect(gain).connect(audio.destination);osc.start(start);osc.stop(start+length+.02);osc.onended=()=>{osc.disconnect();gain.disconnect();};}return true;}catch{feedback("Use Preview sound to enable audio.");}
}
function remind(message, now) {
  alert = {message, end:now + 7000};
  void a2.notify(message).catch(() => {if(alert?.message===message&&(visible||alert.test))feedback("The desktop notification could not be delivered. Check Windows notification settings.");});
  return playChime();

}
function checkAlerts(pinned, now) {
  for (const [key, at] of fired) if (now - at > 12 * 3600_000) fired.delete(key);
  if (!prefs.alerts || !game) return;
  for (const {item, state} of pinned) {
    if (!state.at) continue;
    const deadline=state.prepAt&&now-state.prepAt<8000?state.prepAt:state.at;
    const phase=TimerLogic.reminderPhase(deadline,now,prefs.leadMinutes*60000);
    if(!phase||item.id.startsWith("invasion")&&phase==="start"&&!state.active)continue;
    const key=item.id+"@"+deadline+":"+phase;
    if(fired.has(key))continue;
    fired.set(key,now);
    if(snoozeRemaining(item.id,now))continue;
    const label=item.id==="artifact"?(phase==="before"?state.label:deadline===state.prepAt?"Preparation begins": "Battle begins"):phase==="before"?TimerLogic.countdown(state.at,now):state.source==="Possible window"?"May open now":state.source.includes("awaiting")?"Due · unconfirmed":"Starting now";
    notices.set(item.id,{end:phase==="before"?deadline:Math.max(now+7000,state.end||0),at:deadline,phase});
    if(!window.companionQuiet&&Date.now()>=mutedUntil)remind(item.name+" · "+label,now);
  }
}
function confidence(state){
 const source=state.source||"";
 if(state.label==="Last seen alive")return "Last seen";
 if(source.includes("awaiting"))return "Unconfirmed";
 if(source==="Possible window")return "Possible";
 if(source==="Game map"||source==="Game confirmed")return "Local";
 if(source==="Community")return "Shared";
 if(source==="Boss report")return "Reported";
 return source==="Server schedule"?"Scheduled":"";
}
function tick() {
  if (!ready) return;
  const now = clock();
  const candidates=visible?items:[...new Set([...effectivePins(),...Object.keys(scheduledSpawns)])].map(id=>byId.get(id)).filter(Boolean);
  const list = candidates.flatMap(item => {
    const state = timer(item, now);
    return state ? [{item, state}] : [];
  });
  if(visible)list.sort((a,b)=>Number(isPinned(b.item.id))-Number(isPinned(a.item.id))||(a.state.at??Infinity)-(b.state.at??Infinity)||a.item.name.localeCompare(b.item.name));
  const pinned = effectivePins().flatMap(id => list.find(entry => entry.item.id === id) ?? []);
  // Publish the next pinned event from the existing timer tick, without another feed request.
  const upcoming=pinned.filter(({item,state})=>!snoozeRemaining(item.id,now)&&Number.isFinite(state.at)&&state.at>now).sort((a,b)=>a.state.at-b.state.at)[0];
  if(window.parent!==window)window.parent.postMessage({companionNextEvent:upcoming?{name:upcoming.item.name,at:Date.now()+upcoming.state.at-now}:null},"*");
  if (visible) {render(list, now);$("sound-options").hidden=!prefs.sound;$("refresh-feed").hidden=!prefs.community;}
  window.reportAssistant?.(!pinned.length?"No pins · browse events":pinned.length+" pinned · reminders "+(prefs.alerts?"on":"off"));
  checkAlerts(pinned, now);
  for(const [id,notice] of notices)if(notice.end<=now||!isPinned(id)||id.startsWith("invasion")&&notice.phase==="start"&&!(game&&invasion?.id===id&&invasion.end>now))notices.delete(id);
  const isBoss=item=>mapBosses.has(item.id)||!!scheduledSpawns[item.id];
  const deadline=({item,state})=>TimerLogic.countdownDeadline(state,isBoss(item),now);
  const due=pinned.filter(({item,state})=>!snoozeRemaining(item.id,now)&&(!prefs.horizon||state.active||!Number.isFinite(state.at)||state.at-now<=prefs.horizon*60000)).filter(({item,state})=>isBoss(item)?TimerLogic.bossVisible(state,now,prefs.leadMinutes*60000):((item.id==="artifact"||middleSpawns[item.id])&&state.active)||TimerLogic.showReminder(state,now,prefs.leadMinutes*60000)||notices.has(item.id))
    .sort((a,b)=>deadline(a)-deadline(b)||a.item.name.localeCompare(b.item.name));
  const testing=!!(alert?.test&&alert.end>now);const notice = game&&prefs.overlay&&alert && alert.end > now && !due.length&&!testing ? alert.message : "";
  void overlay((testing||game&&prefs.overlay&&(due.length||notice)) ? {
    rows: testing?[{id:"test",name:"Shugo Festival · Test",icon:"Shugo_Festival_Upcoming.png",time:TimerLogic.countdown(alert.end,now),active:false}]:prefs.overlay && game ? due.slice(0,24).map(({item, state}) => ({id:item.id,name:item.name,confidence:confidence(state),icon:EventArt.icon(item,state.active===true),time:(mapBosses.has(item.id)||scheduledSpawns[item.id])&&state.active?"":state.label ?? TimerLogic.countdown(state.at, now),teleport:EventArt.teleport(item,server),active:state.active===true})) : [],
    notice:due.length>24?`${due.length-24} more due · see Event Timers`:notice,motion:prefs.motion&&!reducedByWorkspace,size:prefs.size
  } : null);
  if (cacheDirty && Date.now() >= nextSave) rememberCache();
  void fetchCommunity();
  void syncFollow();
}
a2.on("character", who => { const id=Number(who?.serverId);if(validServer(id)){detectedServer=id;if(!prefs.manualServer)switchServer(id);}tick(); });
a2.on("bossMap", map => { acceptMap(map); tick(); });
a2.on("bossMapsInitial", maps => {
  for (const map of Array.isArray(maps) ? maps : []) acceptMap(map);
  tick();
});
a2.on("game", data => { game = data?.running === true; if (!game) {invasion=null;alert=null;notices.clear();} tick(); });
a2.on("visible", value => { visible = value !== false; if (visible) tick(); });
a2.on("second", () => {
  const now = Date.now();
  if (now - lastTick >= 800) { lastTick = now; tick(); }
});
a2.on("decoded:timed-event", raw => {
  if (raw?.kind !== 3 || !game) return;
  if(raw.state!==1){const side={12:"elyos",22:"asmodian"}[Math.floor(Number(raw.event)/10000)];if(side&&invasion?.id==="invasion-"+side&&raw.state===0){invasion=null;tick();}return;}
  const side = {12:"elyos",22:"asmodian"}[Math.floor(Number(raw.event) / 10000)];
  const at = Number(raw.windowStart) || Number(raw.start);
  const now = clock();
  if (!side || !Number.isFinite(at) || Math.abs(at - now) > 5 * 60_000) return;
  const id = "invasion-" + side;
  if (invasion?.id === id && invasion.at === at) return;
  invasion = {id, at, end:at + 180_000};
  if (prefs.alerts && game && isPinned(id) && !snoozeRemaining(id,now)) {
    const key=`${id}@${at}:start`;if(!fired.has(key)){fired.set(key,now);if(!window.companionQuiet&&Date.now()>=mutedUntil)remind("Dimensional Invasion · opening confirmed", now);}notices.set(id,{end:at+180000,at,phase:"start"});
  }
  tick();
});
for(const b of document.querySelectorAll("[data-timer-preset]"))b.addEventListener("click",()=>applyPreset(b.dataset.timerPreset));
$("search").addEventListener("input", tick);
$("view").value="pinned";
const tabs=document.querySelector(".event-tabs");
const browse=document.createElement("button");
browse.id="event-browse";browse.type="button";browse.textContent="Browse events";browse.setAttribute("aria-expanded","false");
tabs.before(browse);
function expandEvents(open){
 browse.setAttribute("aria-expanded",String(open));
 browse.textContent=open?"Show pinned":"Browse events";
 tabs.hidden=!open;
}
browse.onclick=()=>{
 $("view").value=tabs.hidden?"general":"pinned";categoryChanged();
};
for(const opt of $("view").options){const b=document.createElement("button");b.type="button";b.textContent=opt.textContent;b.dataset.category=opt.value;b.onclick=()=>{$("view").value=opt.value;$("view").dispatchEvent(new Event("change"));};tabs.append(b);}
function categoryChanged(){expandEvents($("view").value!=="pinned");for(const b of tabs.children)b.setAttribute("aria-pressed",String(b.dataset.category===$("view").value));tick();}
$("view").addEventListener("change",categoryChanged);categoryChanged();
const regionNames={1:"NA East",2:"NA West",3:"Europe",4:"South America",5:"Asia"};
for(const [raw,name] of Object.entries(SERVERS)){const id=Number(raw);if(!validServer(id))continue;const o=document.createElement("option");o.value=raw;o.textContent=regionNames[Math.floor(id/100)%10]+" · "+name+" · "+(id<2000?"Elyos":"Asmodian");$("server-select").append(o);}
$("server-select").addEventListener("change",()=>{prefs.manualServer=Number($("server-select").value)||0;switchServer(prefs.manualServer||detectedServer);void savePrefs(prefs);tick();});
$("refresh-feed").addEventListener("click",()=>{retryAt=0;tick();});
$("options").addEventListener("click", event => {
  const settings = $("settings");
  settings.hidden = !settings.hidden;
  event.target.textContent = settings.hidden ? "Timer settings" : "Hide timer settings";
  event.target.setAttribute("aria-expanded", String(!settings.hidden));
  if (!settings.hidden) $("show-overlay").focus();
});
a2.on("companionTask",task=>{if(task!=="preview")return;const page=$("timer-pages-notifications-tab");if(page)page.click();else if($("settings").hidden)$("options").click();$("test").focus({preventScroll:true});$("test").dispatchEvent(new Event("companion-reveal",{bubbles:true}));});
const fields = {horizon:"horizon","show-overlay":"overlay", lock:"lock", alerts:"alerts", sound:"sound",size:"size",chime:"chime",volume:"volume","lead-minutes":"leadMinutes"};
for (const [id, key] of Object.entries(fields)) {
  $(id).addEventListener("change", async event => {
    const control = event.target;
    if(key==="lock"&&await Companion.lock(control,prefs.lock,feedback)===null)return;
    prefs[key] = control.type === "checkbox" ? control.checked : ["size","chime"].includes(key)?control.value:Number(control.value);
    if (key === "sound") {if(prefs.sound)void enableSound();else if(audio)void audio.suspend().catch(()=>{});}
    if (key === "volume") $("volume-value").textContent=prefs.volume+"%";
    void savePrefs(prefs);
    tick();
  });
}
$("reset-display").onclick=()=>{
  prefs.horizon=0;$("horizon").value="0";prefs.size=defaults.size;prefs.motion=defaults.motion;
  $("size").value=prefs.size;$("motion").checked=prefs.motion;
  void savePrefs(prefs);tick();
};
$("volume").addEventListener("input",()=>{prefs.volume=Number($("volume").value);$("volume-value").textContent=prefs.volume+"%";});
$("preview-chime").addEventListener("click",()=>void playChime(true));
$("test").addEventListener("click", async () => {
  await enableSound();
  const now=clock(),playing=remind("Event Timers · test reminder",now);
  const test=alert;test.test=true;test.end=now+10000;tick();
  const played=await playing;
  if(alert===test)Companion.put($("reminder-result"),"10-second overlay requested · "+(played?"chime started":!prefs.sound?"sound off":!prefs.volume?"muted":"sound unavailable, try Preview sound"));
});
async function start() {
  await a2.ready();
  const [settings, remembered] = await Promise.all(["preferences","maps"].map(key => a2.storage.get(key)));
  prefs = restore(settings);
  if(Object.hasOwn(presetNames,prefs.preset)){prefs.pins=presetPins(prefs.preset);prefs.autoFactionPins=prefs.preset!=="all";}
  renderPreset();
  if(settings?.communityVersion!==1||settings?.visualVersion!==1||settings?.pins?.includes("boss-tamasa-argo-kaira"))void savePrefs(prefs);
  if(prefs.manualServer)switchServer(prefs.manualServer);
  else if(detectedServer)switchServer(detectedServer);
  $("server-select").value=String(prefs.manualServer);
  if([2,3].includes(remembered?.version)&&Array.isArray(remembered.servers)){for(const row of remembered.servers.slice(-16)){if(Array.isArray(row))restoreCache(Number(row[0]),row[1],remembered.version===3);}}
  else if(remembered)restoreCache(Number(remembered.server),remembered.bosses);
  if(!server&&validServer(Number(remembered?.server)))switchServer(Number(remembered.server));
  activateCache(server);
  for (const [id, key] of Object.entries(fields)) {
    if ($(id).type === "checkbox") $(id).checked = prefs[key];
    else $(id).value = prefs[key];
  }
  $("volume-value").textContent=prefs.volume+"%";
  $("options").setAttribute("aria-controls", "settings");
  $("options").setAttribute("aria-expanded", "false");
  if (prefs.lock) await a2.widgets.lock(true).catch(() => {});
  ready = true;
  tick();
}
start().catch(error => feedback(String(error.message || error)));

