// Server clock conversion and showing cache adapted from A2Tools Event Timers.
const TimerLogic = (() => {
  const DAY = 86_400_000;
  const ZONES = {1:"America/New_York", 2:"America/Los_Angeles", 3:"Europe/Berlin", 4:"America/Sao_Paulo", 5:"Asia/Seoul"};
  const formats = new Map();
  const cached = new WeakMap();
  function timezone(server) {
    return ZONES[String(server)[1]] ?? null;
  }
  function wallTime(zone, at) {
    if (!formats.has(zone)) formats.set(zone, new Intl.DateTimeFormat("en-US", {
      timeZone: zone, hourCycle:"h23", year:"numeric", month:"numeric", day:"numeric", hour:"numeric", minute:"numeric", second:"numeric"
    }));
    const p = Object.fromEntries(formats.get(zone).formatToParts(new Date(at)).map(part => [part.type, Number(part.value)]));
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  }
  function fromWall(zone, wall) {
    const offset = at => wallTime(zone, at) - at;
    return wall - offset(wall - offset(wall));
  }
  function nextOf(event, zone, now, serverId) {
    zone = event.utc ? "UTC" : zone;
    if (!zone) return null;
    const correction = event.serverStartOffsetMinutes?.[serverId] ?? event.regionalStartOffsetMinutes?.[zone] ?? 0;
    const old = cached.get(event);
    if (old?.zone === zone && old.correction === correction && now >= old.from && now < old.next.end) return old.next;
    const duration = (event.enter || (event.scheduledWindowMinutes ?? event.minutes) * 60 || 0) * 1000;
    const today = Math.floor(wallTime(zone, Math.floor(now / 1000) * 1000) / DAY) * DAY;
    for (let offset = -1; offset <= 7; offset++) {
      const day = today + offset * DAY;
      if (!event.days.includes(new Date(day).getUTCDay())) continue;
      for (const minutes of event.starts) {
        const at = fromWall(zone, day + (minutes + correction) * 60_000);
        const end = at + Math.max(duration, 8000);
        if (end <= now) continue;
        const next = {at, end};
        cached.set(event, {zone, correction, from: now, next});
        return next;
      }
    }
    return null;
  }
  // A scheduled window is not confirmation that the battle is still running.
  function siegeState(event,zone,now,serverId){
    const next=nextOf(event,zone,now,serverId);if(!next)return null;
    const battle=next.at+event.preparationMinutes*60000;
    if(now<next.at)return {at:next.at,end:battle,label:"Prep in "+countdown(next.at,now),source:"Server schedule",active:false,phase:"prep"};
    if(now<battle)return {at:battle,end:next.end,label:"Battle in "+countdown(battle,now),source:"Server schedule",active:true,phase:"preparation",prepAt:next.at};
    return {at:battle,end:next.end,label:"Battle window",source:"Scheduled window · end may vary",active:true,phase:"battle"};
  }
  function observation(raw, now) {
    if (!raw || !["up", "dead"].includes(raw.state)) return null;
    const killed=raw.state==="up"&&raw.hp!=null&&Number(raw.hp)===0&&Number(raw.hpAt)>0;const seen = Math.max(Number(raw.reportedAt)||0,killed?Number(raw.hpAt):0) * 1000;
    if (!(seen > now - 7 * DAY && seen <= now + 30_000)) return null;
    const respawn = Number(raw.nextSpawn) * 1000;
    return {state: killed?"dead":raw.state, seen, at: !killed&&respawn > 0 && respawn < now + 8 * DAY ? respawn : null};
  }
  function worldBoss(local, shared, now, game) {
    if(local&&now-local.seen>7*DAY)local=null;
    if(shared&&now-shared.seen>7*DAY)shared=null;
    const fresh = game && local && now - local.seen <= 45_000;
    const newerDeath=shared?.state==="dead"&&shared.seen>(local?.seen||0);const source = local && (!newerDeath&&(fresh || !shared || local.seen >= shared.seen)) ? "Game map" : shared ? "Community" : "";
    const info = source === "Game map" ? local : shared;
    if (!info) return {label:"Unknown", source:"Awaiting boss report"};
    if (info.state === "up") {
      return {label:now-info.seen<=45_000 ? "Alive" : "Last seen alive", source, seen:info.seen, active:now-info.seen<=45_000};
    }
    if (!info.at) return {label:"No spawn time", source, seen:info.seen, dead:true};
    if (info.at <= now) return info.seen>=info.at?{label:"Dead",source,seen:info.seen,dead:true}:{at:info.at,label:"Due", source:source + " · awaiting update", seen:info.seen,active:now-info.at<=180_000};
    return {at:info.at, source, seen:info.seen,dead:true};
  }
  // Global game data specifies a maximum round window, not confirmed entry or combat.
  function outlandState(next,now){
    if(now<next.at)return {at:next.at,source:"Server schedule",active:false};
    return {at:next.at,end:next.end,label:"Round window · "+countdown(next.end,now),source:"Scheduled maximum · may end early",active:true};
  }
  // Never manufacture an active duration from a schedule, nor let an incomplete
  // two-spawn Nahma report hide the other possible spawn.
  function middleBossState(reports,next,now,game){
    if(game){
      const recent=reports.filter(r=>r&&r.seen<=now+30000&&now-r.seen<=45000&&r.state==="up");
      if(recent.length)return {label:"Alive",source:"Game map",active:true,seen:Math.max(...recent.map(r=>r.seen))};
      const dead=reports.filter(r=>r&&r.state==="dead"&&r.seen<=now+30000&&now-r.seen<=DAY&&Number.isFinite(r.at)&&r.at>=now-8000&&r.at>r.seen);
      if(dead.length&&dead.length===reports.length){
        const r=dead.reduce((a,b)=>a.at<=b.at?a:b);
        return {at:r.at,label:r.at<=now?"Scheduled start":null,source:"Game map",active:false,seen:r.seen};
      }
    }
    return {at:next.at,label:next.at<=now?"Scheduled start":null,source:"Server schedule",active:false};
  }
  // Scheduled invasion windows are opportunities, never confirmed openings.
  function invasionState(event,zone,now,confirmed){
    if(confirmed?.id===event.id&&confirmed.at<=now&&confirmed.end>now)return {at:confirmed.at,end:confirmed.end,label:countdown(confirmed.end,now),source:"Game confirmed",active:true};
    let next=nextOf(event,zone,now);if(!next)return null;
    if(next.at<=now){next=nextOf(event,zone,next.end);if(!next)return null;}
    return {at:next.at,source:"Possible window",active:false};
  }
  function countdown(at, now) {
    const seconds = Math.max(0, Math.ceil((at - now) / 1000));
    if (seconds >= 86400) return `${Math.floor(seconds / 86400)}d ${Math.floor(seconds % 86400 / 3600)}h`;
    if (seconds >= 3600) return `${Math.floor(seconds / 3600)}h ${Math.floor(seconds % 3600 / 60)}m`;
    return `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, "0")}s`;
  }
  function reminderPhase(at,now,lead=300000){const left=at-now;return left>0&&left<=lead?"before":left<=0&&left>=-8000?"start":null;}
  function showReminder(state,now,lead=300000){return !!(state.at&&((state.at>now&&state.at-now<=lead)||(state.at<=now&&((state.end&&state.end>now)||now-state.at<=8000))));}
  function bossVisible(state,now,lead=300000){return !state.dead&&state.active===true||!!(state.at&&state.at>now&&state.at-now<=lead);}
  function countdownDeadline(state, isBoss, now) {
    if (isBoss && state.active) return Infinity;
    const at = state.active && Number.isFinite(state.end) ? state.end : state.at;
    return Number.isFinite(at) ? Math.max(now, at) : Infinity;
  }
  function presetPins(mode,items,category){
    if(mode==="all")return items.map(i=>i.id);
    const side=mode==="asmodian"||mode==="minmax-asmodian"?"asmodian":"elyos";
    const base=["festival-"+side,"invasion-"+side];
    if(mode==="minimal")return base;
    const minmax=mode==="minmax-elyos"||mode==="minmax-asmodian";
    return [...new Set([...base,...items.filter(i=>category(i)==="abyss"||category(i)==="middle"||minmax&&i.id==="abyss-outland"||i.id==="artifact"||i.kind==="siege"||
      i.side===side&&(/^field:(101|111)02[1-4]$/.test(i.id)||
        minmax&&i.id.startsWith("field:")&&(i.respawnHours===3||i.respawnHours===6))).map(i=>i.id)])];
  }
  return {presetPins,timezone, nextOf, siegeState, observation, worldBoss, middleBossState, outlandState, countdown,reminderPhase,showReminder,bossVisible,invasionState,countdownDeadline};
})();
