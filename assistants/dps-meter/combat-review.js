// Bounded encounter samples. Raw packets and per-hit timelines never enter storage.
const CombatReview=(()=>{
 const own=v=>MeterLogic.rows(v).find(r=>r.own);
 const fmt=n=>Number.isFinite(n)?Math.round(n).toLocaleString():"—";
 const pct=n=>Number.isFinite(n)?n.toFixed(1)+"%":"—";
 const sec=n=>Math.max(1,n/1000);
 function ingest(v,prev,buff){
  if(v.id!==prev?.id||v.serverId&&prev?.serverId&&v.serverId!==prev.serverId)prev=null;
  if(v.skillDetailsComplete!==false&&prev){
   if(v.bossCasts==null&&Array.isArray(prev.bossCasts))v.bossCasts=prev.bossCasts;
   if(v.staggerWindows==null&&Array.isArray(prev.staggerWindows)){
    const oldRows=new Map(MeterLogic.rows(prev).map(r=>[r.id,r]));
    const retained=new Set(MeterLogic.rows(v).filter(r=>{const old=oldRows.get(r.id);return old&&old.name===r.name&&old.playerKey===r.playerKey;}).map(r=>r.id));
    // Checkpoint reuse must not resurrect evicted/reused actor IDs or pretend complete coverage.
    v.staggerWindows=prev.staggerWindows.map(w=>{
     const rows=w.rows.filter(r=>retained.has(r.id));
     return rows.length===w.rows.length?w:{...w,rows,complete:false};
    });
   }
   for(const row of MeterLogic.rows(v)){
    if(row.observedCasts!=null)continue;
    const old=prev.rows?.find(r=>r.id===row.id&&r.name===row.name&&r.playerKey===row.playerKey);
    if(Array.isArray(old?.observedCasts))row.observedCasts=old.observedCasts;
   }
  }
  for(const row of MeterLogic.rows(v)){
   if(!row.reuseSkills)continue;
   const last=prev?.rows?.find(r=>r.id===row.id);
   if(last?.skillDetailsIncluded!==true||!["damage","hits","misses","resists","name"].every(k=>last[k]===row[k])){
    v.skillDetailsComplete=false;continue;
   }
   row.skills=last.skills;row.skillDetailsIncluded=true;
  }
  const t=v.sampleAt??v.last;
  const r=v.review=prev?.review||{events:[],buffs:[],buffTicks:0,ticks:0,initial:{},markers:[]};
  if(prev?.notes!=null){v.notes=prev.notes;v.session=prev.session;}
  if(prev?.runLabel!=null)v.runLabel=prev.runLabel;
  if(v.idle||v.ended||!Number.isFinite(t)||r.tick!=null&&t<=r.tick)return v;
  const continuous=r.tick!=null&&t>r.tick&&t-r.tick<3500;
  r.tick=t;r.ticks++;
  if(Number.isFinite(v.groupCurrentDps)&&v.groupCoverage&&!v.truncated){
   v.smoothedDps=v.groupCurrentDps>0&&continuous&&Number.isFinite(prev?.smoothedDps) ? .65*prev.smoothedDps+.35*v.groupCurrentDps : v.groupCurrentDps;
  }
  for(const key of ["pveAccuracyStat","effectiveCriticalStat","accuracyStat","criticalStat"])if(r.ticks<=3&&Number.isFinite(v[key]))r.initial[key]??=v[key];
  const self=own(v);
  if(r.start!=null&&r.start!==v.start){
   const shift=r.start-v.start;
   for(const list of [r.markers,r.events,r.buffMarkers||[]])for(const item of list)item.ms+=shift;
  }
  r.start=v.start;
  if(!v.dummy&&Number.isFinite(v.hpPercent)&&!v.hpStale&&v.hpAgeMs<=5000){
   for(const threshold of [75,50,25,10]){
    if(r.lastHp>threshold&&v.hpPercent<=threshold&&!r.markers.some(x=>x.threshold===threshold)){
     r.markers.push({threshold,ms:Math.max(0,t-v.start),damage:self?.damage,healing:self?.healing});
    }
   }
   r.lastHp=v.hpPercent;
  }
  if(!v.rollingPerformance?.transition){
   for(const k of ["ping","fps"]){
    const n=v[k];if(!Number.isFinite(n)||n<0||k==="fps"&&!n)continue;
    const bad=MeterLogic.telemetryTone(k,n)==="bad";
    if(bad&&(!continuous||!r[k])){r.events.push({ms:Math.max(0,t-v.start),k,n});if(r.events.length>40)r.events.shift();}
    r[k]=bad;
   }
  }
  const player=own(v);
  if(buff&&v.serverId&&player&&buff.identity===v.serverId+":"+player.name&&Math.abs(t-buff.at)<2000&&Array.isArray(buff.buffs)){
   if(r.buffLastIdentity===buff.identity&&Number.isFinite(r.buffLastAt)&&buff.at<=r.buffLastAt){delete r.buffPrevious;return v;}
   r.buffLastIdentity=buff.identity;r.buffLastAt=buff.at;
   r.buffTicks++;
   const observed=new Map(buff.buffs.slice(0,64).filter(b=>b&&Number.isSafeInteger(b.id)).map(b=>[b.id,b]));
   const prior=r.buffPrevious,paired=continuous&&prior?.identity===buff.identity&&prior.tick<t&&t-prior.tick<3500&&buff.at>prior.sampleAt&&buff.at-prior.sampleAt<3500&&Number.isFinite(player.damage)&&Number.isFinite(prior.damage)&&player.damage>=prior.damage;
   const previousIds=new Set(paired?prior.ids:[]);const damage=paired?player.damage-prior.damage:null;
   for(const [id,b] of observed){
    let x=r.buffs.find(item=>item.id===id);
    if(!x&&r.buffs.length<48)r.buffs.push(x={id,name:String(b.name||id).slice(0,60),ticks:0});
    if(x&&x.last!==t){x.ticks++;x.last=t;if(paired){if(previousIds.has(id)){x.pairedIntervals=(x.pairedIntervals||0)+1;x.alignedDamage=(x.alignedDamage||0)+damage;}else{x.observedStarts=(x.observedStarts||0)+1;}}}
   }
   if(paired){const add=label=>{const list=r.buffMarkers??=[];list.push({ms:Math.max(0,t-v.start),label});if(list.length>24)list.shift();};for(const x of r.buffs){if(previousIds.has(x.id)&&!observed.has(x.id)){x.observedEnds=(x.observedEnds||0)+1;add(x.name+" · observed end");}else if(!previousIds.has(x.id)&&observed.has(x.id))add(x.name+" · observed start");}}
   r.buffPrevious={identity:buff.identity,tick:t,sampleAt:buff.at,damage:player.damage,ids:[...observed.keys()]};
  }else delete r.buffPrevious;
  return v;
 }
 function stats(values){
  const v=values.filter(Number.isFinite).sort((a,b)=>a-b),n=v.length;
  if(!n)return null;
  const mean=v.reduce((a,b)=>a+b,0)/n,sd=Math.sqrt(v.reduce((s,x)=>s+(x-mean)**2,0)/n);
  return {n,mean,median:(v[Math.floor((n-1)/2)]+v[Math.floor(n/2)])/2,min:v[0],max:v[n-1],cv:mean?100*sd/mean:null};
 }
 function cohort(v,history){
  const a=own(v);
  if(!a?.job||!a.name||a.name==="You"||!MeterLogic.eligibleRecord(v)||v.truncated||!v.mapId||!v.npc||!["kill","timed"].includes(v.outcome))return [];
  return history.filter(h=>MeterLogic.eligibleRecord(h)&&h.ownName===a.name&&h.serverId===v.serverId&&h.ownClass===MeterLogic.job(a.job)&&
   h.mapId===v.mapId&&MeterLogic.sameStage(h,v)&&h.npc===v.npc&&h.captureScope===v.captureScope&&h.outcome===v.outcome&&!!h.dummy===!!v.dummy&&
   (!v.dummy||h.duration===v.duration&&h.dummySeconds===v.dummySeconds)&&(h.session||"")===(v.session||"")&&Number.isFinite(h.ownDps))
   .sort((a,b)=>a.start-b.start);
 }
 function skills(a){
  const out=new Map();
  for(const s of a?.skills||[])out.set(s.code+":"+!!s.dot,s);
  return out;
 }
 // All data comes from accepted native events; these views never run in
 // detached overlays and never start timers or play audio.
 function staggerAnalysis(v,index){
  const w=v.staggerWindows?.[index];if(!w||!Number.isSafeInteger(w.start)||!Number.isSafeInteger(w.end)||w.end<=w.start)return null;
  const seconds=(w.end-w.start)/1000, known=new Map(MeterLogic.rows(v).map(r=>[r.id,r]));
  const rows=(w.rows||[]).filter(r=>known.has(r.id)&&Number.isSafeInteger(r.damage)&&r.damage>=0).map(r=>{
   const source=known.get(r.id),names=new Map((source.skills||[]).map(x=>[x.code,x.name]));
   return {...r,name:source.name,dps:r.damage/seconds,skills:(r.skills||[]).map(x=>({...x,name:names.get(x.code)||String(x.code)})).sort((a,b)=>b.damage-a.damage)};
  }).sort((a,b)=>b.damage-a.damage);
  const damage=rows.reduce((sum,r)=>sum+r.damage,0);
  return {start:w.start,end:w.end,seconds,damage,dps:damage/seconds,rows,partial:w.complete!==true||v.captureIncomplete===true||v.groupCoverage===false||v.truncated===true||v.observedOnly===true};
 }
 function reviewExtensions(body,v,line){
  const names=MeterLogic.rows(v).filter(r=>!r.own&&r.observedCasts?.length);
  if(names.length){
   line("Party skill uses · observed",true);
   const select=document.createElement("select"),detail=document.createElement("div");
   select.setAttribute("aria-label","Party member skill uses");
   for(const row of names){const o=document.createElement("option");o.value=String(row.id);o.textContent=row.name;select.append(o);}
   const draw=()=>{detail.replaceChildren();const row=names.find(r=>String(r.id)===select.value)||names[0];for(const c of [...row.observedCasts].sort((a,b)=>b.count-a.count)){const p=document.createElement("p");p.textContent=(c.name||c.code)+" · "+fmt(c.count)+" observed uses"+(Number.isFinite(c.intervalMs)?" · "+(c.intervalMs/1000).toFixed(2)+"s mean interval":"");detail.append(p);}};
   select.onchange=draw;body.append(select,detail);draw();
   line("Only decoded use records after the player joined the tracked encounter; not hit counts or a full rotation.");
  }
  const windows=(v.staggerWindows||[]).map((w,i)=>({w,i,analysis:staggerAnalysis(v,i)})).filter(x=>x.analysis);
  if(windows.length){
   line("Stagger window analysis",true);
   const select=document.createElement("select"),detail=document.createElement("div");
   select.setAttribute("aria-label","Stagger window");
   for(const {i,analysis:a} of windows){const o=document.createElement("option");o.value=String(i);o.textContent=MeterLogic.elapsed(a.start-v.start)+" – "+MeterLogic.elapsed(a.end-v.start)+(a.partial?" · partial":"");select.append(o);}
   const draw=()=>{detail.replaceChildren();const a=staggerAnalysis(v,Number(select.value));if(!a)return;
    const add=text=>{const p=document.createElement("p");p.textContent=text;detail.append(p);};
    add((a.partial?"Observed partial":"Observed")+" DPS "+fmt(a.dps)+" · "+fmt(a.damage)+" damage · "+a.seconds.toFixed(1)+"s");
    for(const row of a.rows){add(row.name+" · "+fmt(row.dps)+" DPS · "+row.skills.slice(0,3).map(s=>s.name+" "+fmt(s.damage)).join(" · ")+(row.omitted?" · other skills omitted":""));}
   };
   select.onchange=draw;body.append(select,detail);draw();
   line("Measured break-to-refill/kill interval, not a guaranteed vulnerability duration. Open or interrupted intervals are not presented as complete.");
  }
  const casts=(v.bossCasts||[]).filter(c=>Array.isArray(c)&&Number.isSafeInteger(c[0])&&Number.isInteger(c[1])).slice(-96);
  if(casts.length){
   line("Boss skill replay · recent observed uses",true);
   const detail=document.createElement("p"),prev=document.createElement("button"),next=document.createElement("button");
   prev.type=next.type="button";prev.textContent="Previous";next.textContent="Next";let index=0;
   const draw=()=>{const [at,code,name]=casts[index];detail.textContent=(index+1)+"/"+casts.length+" · "+MeterLogic.elapsed(Math.max(0,at-v.start))+" · "+(name||code);prev.disabled=index===0;next.disabled=index===casts.length-1;};
   prev.onclick=()=>{if(index>0)index--;draw();};next.onclick=()=>{if(index+1<casts.length)index++;draw();};
   body.append(detail,prev,next);draw();
   line("Offline event review. These are observed skill uses, not proof that a live voice or visual warning fired.");
  }
 }
 function render(v,base,history){
  const body=$("review-body"),me=own(v),r=v.review;
  body.replaceChildren();
  const line=(s,heading=false)=>{const el=document.createElement(heading?"strong":"p");el.textContent=s;body.append(el);};
  if(body.dataset.id!==v.id){
   body.dataset.id=v.id;$("review-session").value=v.session||"";$("review-note").value=v.notes||"";$("review-status").textContent="";
  }
  $("review-save").disabled=v.id===live?.id&&!v.idle;
  const warnings=[];
  if(v.skillDetailsComplete===false)warnings.push("missing skill checkpoint");
  if(v.truncated||me?.omitted)warnings.push("capture limit reached");
  if(v.groupCoverage===false)warnings.push("incomplete roster");
  if(v.unresolvedActors>0)warnings.push("pending player identification");else if(v.captureIncomplete)warnings.push("unresolved damage lost");
  if(v.captureScope==="party"&&v.rosterConfirmed!==true)warnings.push("roster unconfirmed");
  if(!v.dummy&&!Number.isFinite(v.initialHpPercent))warnings.push("opening HP unknown");
  if(v.observedOnly)warnings.push("nearby players only");
  if(!v.serverId)warnings.push("server unverified");
  if(v.initialHpPercent!=null&&v.initialHpPercent<95&&!v.dummy)warnings.push("first HP "+pct(v.initialHpPercent)+" · possible late start");
  if(!me)warnings.push("no personal observations");
  if(me?.firstDamageAt-v.start>10000)warnings.push("first personal damage +"+Math.round((me.firstDamageAt-v.start)/1000)+"s");
  line(MeterLogic.coverage(v)+" coverage"+(warnings.length?" · "+warnings.join(" · "):""),true);
  if(!me)return;
  const quality=MeterLogic.coverage(v);
  if(quality!=="Good")line("Excluded from matched records.");
  if(v.dummy&&v.outcome!=="timed")line("Unscored practice · complete a timed trial for benchmarking.");
  const duration=sec(v.duration),elapsed=sec(v.elapsed||v.duration);
  line("Elapsed DPS "+fmt(me.damage/elapsed)+" · Healing "+fmt(me.healing)+" · Observed HPS "+fmt(me.hps)+" · Damage taken "+fmt(me.damageTaken));
  if(me.activityIncomplete)line("Activity timing incomplete · late damage outside the correction window.");
  if(me.activeSeconds&&!me.activityIncomplete){
   line("Active DPS "+fmt(me.damage/me.activeSeconds)+" · Damage in "+me.activeSeconds+" one-second buckets ("+pct(Math.min(100,100*me.activeSeconds/elapsed))+")");
   line("Longest observed damage gap "+fmt(me.longestGap)+"s · Recorded dead time "+fmt(me.deadMs/1000)+"s");
   const inactive=Math.max(0,elapsed-me.activeSeconds),dead=Math.min(inactive,Math.max(0,(me.deadMs||0)/1000));
   if(inactive>=1&&me.damage>0){
    const activeRate=me.damage/me.activeSeconds;
    line("At active pace · "+fmt(inactive*activeRate)+" hypothetical damage across inactive time, including up to "+fmt(dead*activeRate)+" during recorded death. Mechanics and missed observations can inflate this estimate.");
   }
   line("Peak DPS · "+[5,10,30].map((s,i)=>s+"s "+(duration>=s?fmt(me.peakDamage?.[i]/s):"—")).join(" · "));
  }
  if(Array.isArray(me.healSkills)&&me.healSkills.length){
   line("Observed healing by skill · may include overheal",true);
   for(const h of me.healSkills.slice(0,32).filter(h=>Number.isFinite(h?.amount)).sort((a,b)=>b.amount-a.amount)){
    line((h.name||h.code)+(h.hot?" · periodic":" · direct")+" · "+fmt(h.amount)+" · "+fmt(h.amount/duration)+" HPS");
   }
   const players=new Map(MeterLogic.rows(v).map(x=>[x.id,x.name]));
   for(const recipient of Array.isArray(me.healTargets)?me.healTargets.slice(0,16):[]){
    if(Array.isArray(recipient)&&players.get(recipient[0]))line("Received by "+players.get(recipient[0])+" · "+fmt(recipient[1]));
   }
  }
  if(Array.isArray(v.targetSummary)&&v.targetSummary.length>1){
   line("Overlapping targets · personal damage per target",true);
   for(const target of v.targetSummary.slice(0,8)){
    if(!Array.isArray(target))continue;
    const [id,npc,damage,limited]=target;
    line((v.targets?.find?.(x=>x?.id===id)?.name||"NPC "+npc)+" #"+id+" · "+fmt(damage)+(limited?" · partial":""));
   }
  }
  if(r?.initial)line("Opening samples · "+(Number.isFinite(r.initial.pveAccuracyStat)?"PvE Accuracy "+fmt(r.initial.pveAccuracyStat):"Raw accuracy bonus (legacy) "+fmt(r.initial.accuracyStat))+" · "+(Number.isFinite(r.initial.effectiveCriticalStat)?"Critical Hit "+fmt(r.initial.effectiveCriticalStat):"Raw critical rating (legacy) "+fmt(r.initial.criticalStat)));
  const effects=MeterLogic.effectiveness(me);
  if(effects)line("Direct crit "+pct(effects.crit)+" · Double "+pct(effects.double)+" · Perfect "+pct(effects.perfect)+" · Multi-hit "+pct(effects.multi));
  if(me.hits<100)line("Under 100 hits. Proc and critical rates may vary substantially.");
  const group=cohort(v,history),s=stats(group.map(x=>x.ownDps));
  if(s){
   line((v.session||"Matching runs")+" · "+s.n+" results",true);
   const previous=group.filter(x=>x.start<v.start).slice(-5),recent=stats(previous.map(x=>x.ownDps));
   if(recent&&Number.isFinite(me.dps)){
    const delta=me.dps-recent.median;
    line("Previous "+previous.length+" median "+fmt(recent.median)+" DPS · "+(delta>0?"+":"")+fmt(delta)+" DPS · Last run "+fmt(previous.at(-1).ownDps));
   }
   line("Median "+fmt(s.median)+" · Mean "+fmt(s.mean)+" · Range "+fmt(s.min)+"–"+fmt(s.max)+" DPS");
   if(s.n>1){
    const delta=group.at(-1).ownDps-group[0].ownDps;
    line("Variation "+pct(s.cv)+" · First to latest "+(delta>0?"+":"")+fmt(delta)+" DPS");
   }
   if(s.n<5)line("Small sample. Compare at least five matching runs per build.");
  }else if(v.dummy)line("Use a completed timed run with a known character and server for session statistics.");
  if(Array.isArray(v.castOrder)&&v.castOrder.length>1){
   const casts=MeterLogic.rotation(v),gaps=casts.slice(1).map(x=>x.gap);
   const intervals=stats(gaps);
   if(intervals)line("Cast spacing · median "+fmt(intervals.median)+" ms · variation "+pct(intervals.cv)+" · "+intervals.n+" intervals"+(v.castOrderPartial?" · recent only":""));
  }
  if(v.ownCasts?.length){
   line("Observed cast starts",true);
   for(const c of v.ownCasts)line((c.name||c.code)+" · "+fmt(c.count)+" starts · "+(60*c.count/duration).toFixed(1)+"/min"+(c.intervalMs!=null?" · "+(c.intervalMs/1000).toFixed(2)+"s mean interval":""));
  }
  reviewExtensions(body,v,line);
  const before=skills(own(base)),after=skills(me),match=base&&base.id!==v.id&&MeterLogic.compareFights(base,v)?.comparable;
  line(match?"Skills · change from baseline":"Skills · highest observed hit",true);
  for(const key of new Set([...after.keys(),...(match?before.keys():[])])){
   const a=after.get(key),b=before.get(key),skill=a||b;
   const diff=(a?.damage||0)/duration-(b?.damage||0)/sec(base?.duration||1000);
   line((skill.name||skill.code)+(skill.dot?" · periodic":" · direct")+" · Max "+fmt(a?.max)+(match?" · "+(diff>0?"+":"")+fmt(diff)+" DPS":""));
  }
  if(r?.buffTicks){
   line("Sampled buff presence · "+r.buffTicks+" of "+r.ticks+" samples (not verified uptime)",true);
   const prior=match&&base?.review?.buffTicks?new Map(base.review.buffs.map(b=>[b.id,b])):null;
   for(const b of r.buffs){const coverage=b.ticks*100/r.buffTicks,old=prior?.get(b.id),delta=old?coverage-old.ticks*100/base.review.buffTicks:null;line(b.name+" · "+pct(coverage)+(delta===null?"":(" · "+(delta>=0?"+":"")+delta.toFixed(1)+" pp vs baseline"))+(b.pairedIntervals?" · "+fmt(b.alignedDamage)+" damage between "+b.pairedIntervals+" consecutive presence pairs":"")+(b.observedStarts||b.observedEnds?" · observed transitions +"+(b.observedStarts||0)+"/−"+(b.observedEnds||0):"")); }
   line("Damage between presence samples is not verified full-time buff coverage or added damage. Buff overlaps may count the same damage; do not sum these figures.");
  }
  if(base&&base.id!==v.id&&MeterLogic.rotationComparable(base,v)&&Array.isArray(base.castOrder)&&Array.isArray(v.castOrder)){
   const a=MeterLogic.rotation(base,30),b=MeterLogic.rotation(v,30);line("Private rotation comparison · opening 30s",true);
   if(own(base)?.name!==me.name)line("Two different local observers. Same class, server, map, target and capture scope; gear, role and pull conditions may differ.");
   line("Baseline ("+(own(base)?.name||"Unknown")+"): "+(a.map(x=>x.name+" +"+(x.ms/1000).toFixed(1)+"s").join(" → ")||"No ordered casts"));
   line("Current ("+(me.name||"Unknown")+"): "+(b.map(x=>x.name+" +"+(x.ms/1000).toFixed(1)+"s").join(" → ")||"No ordered casts"));
   if(base.castOrderPartial||v.castOrderPartial)line("One or both sequences were truncated.");
  }
  if(r?.markers?.length){
   line("Observed boss HP crossings",true);
   let previous={ms:0,damage:0,healing:0};
   const phases=[...r.markers];
   if(v.ended)phases.push({ms:v.duration,damage:me.damage,healing:me.healing});
   for(const x of phases){
    const dt=(x.ms-previous.ms)/1000;
    const valid=dt>=1&&Number.isFinite(x.damage)&&Number.isFinite(previous.damage)&&x.damage>=previous.damage;
    const heals=x.healing-previous.healing;
    line(MeterLogic.elapsed(x.ms)+" · "+(x.threshold?x.threshold+"% HP":"End")+(valid?" · ~"+fmt((x.damage-previous.damage)/dt)+" personal DPS"+(heals>0?" · "+fmt(heals)+" healing":""):""));
    previous=x;
   }
  }
  if(r?.events?.length){
   line("Performance drops · latest 40 onsets",true);
   for(const e of r.events)line(MeterLogic.elapsed(e.ms)+" · "+fmt(e.n)+(e.k==="ping"?" ms":" FPS"));
  }
  line("Damage gaps can include mechanics, movement or missed observations. Healing may include overheal.");
 }
 function anonymous(v){
  return ["Encounter · "+MeterLogic.elapsed(v.duration)+" · "+MeterLogic.coverage(v)+" coverage",...MeterLogic.rows(v).map((r,i)=>
   (r.own?"Self":"Player "+(i+1))+" · "+fmt(r.dps)+" DPS · "+fmt(r.hps)+" HPS · "+fmt(r.deaths)+" deaths")].join("\n");
 }
 return {ingest,stats,cohort,render,anonymous,staggerAnalysis};
})();
