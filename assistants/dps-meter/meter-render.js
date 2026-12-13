const MeterRender=(()=>{
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
 const iconFiles={templar:"templar",gladiator:"gladiator",assassin:"assassin",ranger:"ranger",sorcerer:"sorcerer",elementalist:"spiritmaster",cleric:"cleric",chanter:"chanter",fighter:"brawler"};
 const missing=new Set(),states=new WeakMap();
 const ns="http://www.w3.org/2000/svg";const glyphs={lock:"M5 10V7a3 3 0 016 0v3M4 10h8v6H4z",unlock:"M5 10V7a3 3 0 015.5-1.7M4 10h8v6H4z",settings:"M8 2v2m0 8v2M2 8h2m8 0h2M3.8 3.8l1.4 1.4m5.6 5.6 1.4 1.4m0-8.4-1.4 1.4m-5.6 5.6-1.4 1.4M8 5a3 3 0 100 6 3 3 0 000-6z",collapse:"M3 8h10",expand:"M3 8h10M8 3v10",hide:"M4 4l8 8m0-8-8 8",metric:"M3 5h10M3 8h7M3 11h4",reset:"M3 8a5 5 0 115 5M3 3v5h5"};
 function glyph(key){const s=document.createElementNS(ns,"svg");s.setAttribute("viewBox","0 0 16 18");s.setAttribute("aria-hidden","true");const p=document.createElementNS(ns,"path");for(const [k,v] of Object.entries({d:glyphs[key],fill:"none",stroke:"currentColor","stroke-width":"1.5","stroke-linecap":"round","stroke-linejoin":"round"}))p.setAttribute(k,v);s.append(p);return s;}
 function motion(p){return p.animation!=="instant"&&p.motion!==false&&!matchMedia("(prefers-reduced-motion: reduce)").matches;}
 const put=(n,v)=>{v=String(v);if(n.textContent!==v)n.textContent=v;};
 function numberCell(className){
  const cell=el("span",className);
  cell.append(el("span","number-full"),el("span","number-short"));
  return cell;
 }
 function updateNumber(cell,value,format){
  const label=MeterLogic.format(value,format);
  const long=format==="full"&&label.length>8;
  put(cell.firstChild,label);
  put(cell.lastChild,long?MeterLogic.fmt(value):"");
  cell.classList.toggle("long-number",long);
  cell.classList.toggle("very-long-number",long&&label.length>12);
  cell.title=Number.isFinite(value)?Math.round(value).toLocaleString("en-US"):"";
  cell.setAttribute("aria-label",label);
 }
 function updateTelemetry(node,metric,value,unit=""){
  const available=Number.isFinite(value);
  const tone=MeterLogic.telemetryTone(metric,value);
  node.dataset.quality=tone;
  node.title=tone==="good"?"Good":tone==="warn"?"Moderate":tone==="bad"?"Poor":"Unavailable";
  put(node,available?Math.round(value)+unit:"—");
 }
 function action(symbol,title,fn){const b=el("button","");b.append(glyph(symbol));b.type="button";b.title=title;b.setAttribute("aria-label",title);b.addEventListener("pointerdown",e=>e.stopPropagation());b.addEventListener("dblclick",e=>e.stopPropagation());b.addEventListener("click",fn);return b;}
 function init(root,onPlayer,onAction){
  const header=el("div","meter-header");
  const state={rows:new Map(),onPlayer,onAction,order:"",ghosts:new Set(),locked:null,metric:null,sortKey:null,descending:true,lastView:null,lastPrefs:null,hpKey:null,lastHp:null};
  if(onAction){const controls=el("div","meter-actions");state.lock=action("lock","Lock position",()=>state.onAction("lock"));state.collapse=action("collapse","Collapse or expand meter",()=>state.onAction("collapse"));controls.append(action("reset","Reset encounter",()=>state.onAction("reset")),action("metric","Switch DPS / damage",()=>state.onAction("metric")),state.lock,action("settings","Open DPS Meter settings",()=>state.onAction("settings")),state.collapse,action("hide","Hide overlay",()=>state.onAction("hide")));header.append(controls);}
  const summary=el("div","meter-summary"),target=el("span","target"),attempt=el("span","attempt");
  const clock=el("strong","clock"),total=el("strong","total");
  const historyControl=el("label","history-control"),historyLabel=el("span","history-mode","Live"),history=el("select","quick-history");
  historyLabel.setAttribute("aria-hidden","true");
  history.setAttribute("aria-label","Quick encounter history");
  history.addEventListener("pointerdown",e=>e.stopPropagation());
  history.addEventListener("dblclick",e=>e.stopPropagation());
  history.addEventListener("change",()=>state.onAction?.("history",history.value));
  historyControl.append(historyLabel,history);
  summary.append(target,attempt,clock,total,historyControl);
  header.prepend(summary);const pace=el("div","group-pace"),paceLabel=el("span","group-pace-label"),paceValue=el("strong","group-pace-value"),paceNeed=el("span","group-pace-need");pace.append(paceLabel,paceValue,paceNeed);header.append(pace);pace.hidden=true;Object.assign(state,{pace,paceLabel,paceValue,paceNeed});
  const savedBanner=el("div","meter-saved-banner");
  const returnLive=el("button","return-live","Return to live");
  returnLive.type="button";
  returnLive.addEventListener("pointerdown",e=>e.stopPropagation());
  returnLive.addEventListener("click",()=>state.onAction?.(state.standbyAction?"standby":"history",""));
  savedBanner.append(el("span","","Saved fight"),returnLive);
  header.append(savedBanner);

  const hp=el("div","target-hp"),hpTrack=el("div","hp-track"),hpFill=el("span","target-hp-fill");
  const hpLabels=el("div","hp-labels"),hpNumbers=el("span","hp-numbers"),hpText=el("span","target-hp-label");
  const eta=el("span","kill-eta"),status=el("span","encounter-status");
  hpLabels.append(hpNumbers,eta,status,hpText);
  hpTrack.append(hpFill);
  hp.append(hpLabels,hpTrack);

  const prediction=el("div","meter-prediction"),enrage=el("span","enrage"),margin=el("span","enrage-margin");
  prediction.append(enrage,margin);
  const party=el("div","party-summary"),partyValues=el("div","party-values");
  const partyCurrent=el("span","party-current","Now "),partyAverage=el("span","","Avg ");
  const partyNow=el("strong","party-now"),partyAvg=el("strong","party-avg");
  partyCurrent.append(partyNow);
  partyAverage.append(partyAvg);
  partyValues.append(partyCurrent,partyAverage);
  const partyLabel=el("span","","Party DPS");party.append(partyLabel,partyValues);state.partyLabel=partyLabel;

  const head=el("div","meter-head"),metricHead=el("button","metric sort-button","Avg DPS"),shareHead=el("button","share sort-button","Share"),nowHead=el("button","now-dps sort-button","Now"),damageHead=el("button","damage-col sort-button","Dmg");for(const b of [metricHead,shareHead,nowHead,damageHead])b.type="button";head.append(el("span","rank","#"),el("span","name-head","Player"),damageHead,nowHead,metricHead,shareHead);
  for(const [button,key] of [[metricHead,"metric"],[shareHead,"share"],[nowHead,"currentDps"],[damageHead,"damage"]]){button.addEventListener("click",()=>{if(state.sortKey===key)state.descending=!state.descending;else{state.sortKey=key;state.descending=true;}render(root,state.lastView,state.lastPrefs,state.onPlayer,state.onAction);});}
  const list=el("div","meter-list"),empty=el("div","meter-empty","No confirmed party damage yet");list.append(empty);
  const foot=el("div","meter-footer"),avgHeading=el("span","telemetry-heading");
  const fps=el("strong","fps"),ping=el("strong","ping"),avgFps=el("strong","avg-fps"),avgPing=el("strong","avg-ping");
  for(const [label,current,average] of [["Ping",ping,avgPing],["FPS",fps,avgFps]]){
   const item=el("span","telemetry-item");
   item.append(el("span","telemetry-label",label),current,el("span","telemetry-slash","/"),average);
   foot.append(item);
  }
  foot.append(avgHeading);
  const scopeNote=el("div","meter-scope-note");scopeNote.hidden=true;state.scopeNote=scopeNote;const targetSelect=el("select","quick-history meter-target-select");targetSelect.setAttribute("aria-label","Lock tracked target");targetSelect.title="Choose a tracked target or follow automatically";targetSelect.addEventListener("pointerdown",e=>e.stopPropagation());targetSelect.addEventListener("change",()=>state.onAction?.("select-target",targetSelect.value));state.targetSelect=targetSelect;targetSelect.hidden=true;const content=el("div","meter-content"),inner=el("div","meter-content-inner");inner.append(hp,prediction,targetSelect,scopeNote,party,head,list,foot);content.append(inner);
  Object.assign(state,{target,clock,total,attempt,history,historyControl,historyLabel,savedBanner,returnLive,hp,hpTrack,hpFill,hpText,hpNumbers,prediction,enrage,eta,status,margin,partyNow,partyAvg,nowHead,damageHead,avgFps,avgPing,avgHeading,metricHead,shareHead,list,empty,foot,content,fps,ping});
  root.prepend(header,content);states.set(root,state);
  new ResizeObserver(()=>{
   if(!root.offsetWidth||!state.lastPrefs||root.classList.contains("is-standby"))return;
   const columns=MeterLogic.visibleColumns(root.offsetWidth,state.lastPrefs);
   if(columns.now===root.classList.contains("hide-now")||columns.damage===root.classList.contains("hide-damage")){
    render(root,state.lastView,state.lastPrefs,state.onPlayer,state.onAction);
   }
  }).observe(root,{box:"border-box"});
  return state;
 }
 function createRow(state,r){
  const line=el(state.onPlayer?"button":"div","meter-row");if(state.onPlayer){line.type="button";line.addEventListener("pointerdown",e=>e.stopPropagation());line.addEventListener("dblclick",e=>e.stopPropagation());line.addEventListener("click",()=>state.onPlayer(entry.data));}
  const track=el("span","meter-track"),bar=el("span","meter-bar");track.append(bar);const rank=el("span","rank"),player=el("span","player"),icon=el("span","class-icon"),name=el("span","name"),power=el("span","power"),metric=numberCell("metric"),share=el("span","share");const death=el("span","player-deaths");player.append(icon,name,power,death);const now=numberCell("now-dps"),damage=numberCell("damage-col");line.append(track,rank,player,damage,now,metric,share);
  const entry={line,bar,rank,icon,name,power,death,metric,share,now,damage,job:null,data:r};return entry;
 }
 function updateRow(entry,r,i,metric,leader,prefs){
  entry.data=r;entry.line.classList.toggle("own",r.own===true);entry.line.classList.toggle("dead",r.dead===true);entry.line.title=r.dead?"Dead · "+(r.deaths||0)+" deaths":(r.deaths||0)+" deaths";
  const job=MeterLogic.job(r.job);if(job!==entry.job){entry.job=job;entry.line.style.setProperty("--job",MeterLogic.color(r.job));entry.icon.title=job||"Unknown class";entry.icon.textContent=job.slice(0,1).toUpperCase()||"?";
   if(iconFiles[job]&&!missing.has(job)){const img=el("img");img.alt=job;img.decoding="async";img.onload=()=>{if(entry.job===job)entry.icon.replaceChildren(img)};img.onerror=()=>missing.add(job);img.src="assets/classes/"+iconFiles[job]+".png";}}
  put(entry.rank,String(i+1));entry.rank.dataset.place=String(i+1);
  put(entry.name,r.name||"Unknown");entry.name.title=r.name||"Unknown";
  put(entry.power,r.cp?((r.cp>=1e6?(r.cp/1e6).toFixed(1)+"M":(r.cp/1000).toFixed(1)+"K")):"");
  if(Number.isFinite(r.cp))entry.power.title=Math.round(r.cp).toLocaleString("en-US")+" combat power";
  else entry.power.removeAttribute("title");
  const deaths=Number.isFinite(r.deaths)?Math.max(0,Math.floor(r.deaths)):null;
  put(entry.death,deaths===null||deaths===0?"":"· D-"+deaths);
  entry.death.classList.toggle("has-deaths",deaths>0);
  entry.death.title=deaths===null?"":deaths+" recorded deaths";
  updateNumber(entry.now,r.currentDps,prefs.numberFormat);
  updateNumber(entry.damage,r.damage,prefs.numberFormat);
  updateNumber(entry.metric,r[metric],prefs.numberFormat);
  put(entry.share,MeterLogic.percentage(r,metric,leader,prefs.percentBasis));
  entry.share.title=prefs.percentBasis==="leader"?"Percentage of highest "+(metric==="damage"?"damage":"average DPS"):"Party damage contribution";
  const fill=String(MeterLogic.ratio(r,metric,leader,prefs.barBasis));if(entry.bar.style.getPropertyValue("--fill")!==fill)entry.bar.style.setProperty("--fill",fill);
 }
 function applyAppearance(root,prefs){
  const opacity=Number(prefs.opacity),overall=Number(prefs.overall),scale=Number(prefs.scale);root.style.setProperty("--alpha",String(Math.max(.1,Math.min(1,(Number.isFinite(opacity)?opacity:72)/100))));root.style.setProperty("--overall",String(Math.max(.2,Math.min(1,(Number.isFinite(overall)?overall:100)/100))));root.style.setProperty("--scale",String(Math.max(.65,Math.min(1.25,(Number.isFinite(scale)?scale:100)/100))));
  const width=Math.max(320,Math.min(640,Number(prefs.width)||398));
  root.style.setProperty("--width",width+"px");root.classList.toggle("narrow",width<=352);root.classList.toggle("is-locked",prefs.lock===true);
  return width;
 }
 function render(root,view,prefs={},onPlayer,onAction){
  const state=states.get(root)||init(root,onPlayer,onAction);state.onPlayer=onPlayer;state.onAction=onAction;state.lastView=view;state.lastPrefs=prefs;
  const width=applyAppearance(root,prefs);
  const nearby=view?.captureScope==="nearby",selfOnly=view?.captureScope==="self";put(state.partyLabel,nearby?"Observed DPS":selfOnly?"Personal DPS":"Party DPS");state.scopeNote.hidden=!(nearby||view?.truncated);put(state.scopeNote,view?.truncated?"Partial capture · tracking limit reached":nearby?"Observed damage only":"");
  const trackedTargets=Array.isArray(view?.targets)?view.targets.slice(0,8):[],targetSignature=JSON.stringify(trackedTargets);state.targetSelect.hidden=!onAction||prefs.historyView===true||trackedTargets.length<2&&!view?.targetLocked;if(state.targetSelect.dataset.key!==targetSignature){state.targetSelect.dataset.key=targetSignature;state.targetSelect.replaceChildren(new Option("Follow target",""),...trackedTargets.map(t=>new Option((t.name||"Target")+" · "+t.id,String(t.id))));}state.targetSelect.value=view?.targetLocked?String(view.target):"";
  const columns=MeterLogic.visibleColumns(root.offsetWidth||width,prefs);
  const style={...MeterLogic.appearanceDefaults,...MeterLogic.appearance(prefs)};
  for(const k of ["meterStyle","barShape","barDirection","barFill","ownHighlight","numberFormat","animation"])if(root.dataset[k]!==style[k])root.dataset[k]=style[k];
  root.classList.toggle("hide-header",style.showHeader===false);
  root.classList.toggle("hide-column-labels",style.showColumnLabels===false);
  root.classList.toggle("has-actions",!!onAction);
  root.style.setProperty("--custom-row",style.rowHeight?style.rowHeight+"px":"");
  root.style.setProperty("--bar-opacity",style.barOpacity<0?"calc(var(--alpha)*.84)":String(style.barOpacity/100));
  const duration=style.animation==="slow"?600:style.animation==="instant"?0:350;
  root.style.setProperty("--bar-duration",duration+"ms");
  root.classList.toggle("compact",prefs.compact!==false);root.classList.toggle("hide-cp",prefs.cp===false);root.classList.toggle("hide-share",prefs.share===false);root.classList.toggle("no-motion",!motion(prefs));
  if(state.lock&&state.locked!==!!prefs.lock){state.locked=!!prefs.lock;const label=prefs.lock?"Unlock position":"Lock position";state.lock.title=label;state.lock.setAttribute("aria-label",label);state.lock.replaceChildren(glyph(prefs.lock?"unlock":"lock"));}
  const historical=prefs.historyView===true;const group=!historical&&prefs.showParty!==false&&style.showHeader!==false?MeterLogic.groupPace(view,prefs.enrageDurations):null;state.pace.hidden=!group;root.classList.toggle("has-group-pace",!!group);
  root.classList.toggle("low-panel",prefs.opacity<45);
  if(group){
   const label=group.partial?"Observed · "+group.coverage:group.label;
   const status=group.partial?(group.active?"Partial DPS":"Partial avg"):!group.active?"Final avg":
    Number.isFinite(group.required)?({bad:"Behind",warn:"Near",good:"Ahead"})[group.tone]+" · Need "+MeterLogic.fmt(group.required)+"/s":
    group.tone==="bad"?"Enraged":group.status;
   put(state.paceLabel,label);
   put(state.paceValue,MeterLogic.fmt(group.current)+"/s");
   put(state.paceNeed,status);
   state.paceValue.dataset.quality=group.tone;
   state.pace.title=group.reason+" · Average "+MeterLogic.fmt(group.average)+"/s";
  }
  root.classList.toggle("hide-now",!columns.now);root.classList.toggle("hide-damage",!columns.damage);root.classList.toggle("hide-party",prefs.showParty===false);root.classList.toggle("hide-performance",prefs.showPerformance===false);const metric=prefs.metric==="damage"?"damage":"dps";if(state.metric!==null&&state.metric!==metric){state.sortKey="metric";state.descending=true;}state.sortKey??="metric";if(state.sortKey==="currentDps"&&root.classList.contains("hide-now")||state.sortKey==="damage"&&root.classList.contains("hide-damage")||state.sortKey==="share"&&prefs.share===false)state.sortKey="metric";const key=state.sortKey==="metric"||state.sortKey==="share"&&style.percentBasis==="leader"?metric:state.sortKey;
  if(root.dataset.metric!==metric)root.dataset.metric=metric;
  const all=MeterLogic.rows(view),leader=all.reduce((max,r)=>Math.max(max,Number.isFinite(r[metric])?r[metric]:0),0);const ranked=all.sort((a,b)=>(b[key]||0)-(a[key]||0)||a.id-b.id),places=new Map(ranked.map((r,i)=>[r.id,i]));const filtered=MeterLogic.filtered(ranked,prefs.playerFilter);const rows=state.descending?filtered:filtered.slice().sort((a,b)=>(a[key]||0)-(b[key]||0)||places.get(a.id)-places.get(b.id));
  root.classList.toggle("historical",historical);
  const target=view?.targetName||"Waiting for combat";
  const partyCount=view?.partySize?ranked.length+"/"+view.partySize:ranked.length;
  put(state.target,target);
  state.target.title=view?target+" · "+partyCount+" players":target;
  put(state.attempt,Number.isFinite(view?.attempt)&&!view.dummy?"Try "+view.attempt:"");
  state.attempt.hidden=!state.attempt.textContent;
  put(state.clock,MeterLogic.elapsed(view?.elapsed??view?.duration));
  state.clock.title="Encounter duration";
  const totalLabel=MeterLogic.format(view?.total,style.numberFormat);
  put(state.total,style.numberFormat==="full"&&totalLabel.length>10&&width<470?MeterLogic.fmt(view?.total):totalLabel);
  state.total.title=Number.isFinite(view?.total)?Math.round(view.total).toLocaleString("en-US")+" total damage":"";

  const choices=Array.isArray(prefs.quickHistory)?prefs.quickHistory:[];
  const selectedHistory=prefs.historyId||"";
  const historySig=JSON.stringify([selectedHistory,choices.map(x=>[x.id,x.targetName,x.ownDps])]);
  if(state.historySig!==historySig){
   state.historySig=historySig;
   const options=[el("option","","Live")];
   options[0].value="";
   for(const item of choices){
    const option=el("option","",(item.targetName||"Fight")+" · "+MeterLogic.fmt(item.ownDps));
    option.value=item.id;
    options.push(option);
   }
   if(selectedHistory&&!choices.some(item=>item.id===selectedHistory)){
    const option=el("option","",target);
    option.value=selectedHistory;
    options.push(option);
   }
   state.history.replaceChildren(...options);
  }
  if(state.history.value!==selectedHistory)state.history.value=selectedHistory;
  put(state.historyLabel,historical?"History":view?.idle?"Final":"Live");
  state.history.title=historical?"Viewing a saved fight. Select Live to return.":"Quick encounter history (last ten)";
  state.historyControl.hidden=!state.onAction||(!choices.length&&!selectedHistory);
  const showReturn=historical&&style.showHeader===false&&!!state.onAction;
  state.standbyAction=!!(view?.idle&&prefs.canShowStandby&&!historical&&state.onAction&&!prefs.lock);
  state.savedBanner.hidden=!showReturn&&!state.standbyAction;
  if(!state.savedBanner.hidden){
   put(state.savedBanner.firstElementChild,showReturn?"Saved fight":"Last encounter");
   put(state.returnLive,showReturn?"Return to live":"Show standby");
  }
  state.returnLive.disabled=prefs.lock===true;
  root.classList.toggle("has-history-return",showReturn||state.standbyAction);

  const hpKey=view?.id!=null?String(view.id)+":"+String(view.target??""):(view?.target!=null?String(view.target):null);
  if(state.hpKey!==hpKey){state.hpKey=hpKey;state.lastHp=null;}
  const validHp=Number.isFinite(view?.hpPercent)&&view.hpPercent>=0&&view.hpPercent<=100;
  if(validHp){
   const knownAmounts=Number.isFinite(view.hpCurrent)&&Number.isFinite(view.hpMax)&&view.hpMax>0&&view.hpCurrent>=0&&view.hpCurrent<=view.hpMax;
   state.lastHp={percent:view.hpPercent,numbers:knownAmounts?"HP "+MeterLogic.fmt(view.hpCurrent)+" / "+MeterLogic.fmt(view.hpMax):"HP"};
  }
  const hp=validHp||hpKey!==null?state.lastHp:null;
  const stale=hp!==null&&(!validHp||view?.hpStale===true);
  const outcome=view?.outcome==="kill"?"Cleared":view?.outcome==="wipe"?"Wipe":view?.retained?"Last encounter":view?.idle?"Ended":"";
  const showPrediction=prefs.showPrediction!==false&&!historical&&!outcome&&!view?.ended&&!view?.idle;
  const prediction=showPrediction?MeterLogic.enrage(view,prefs.enrageDurations):null;
  const eta=showPrediction&&hp&&!stale&&Number.isFinite(view?.killEta)?view.killEta:null;
  const margin=eta!==null?prediction?.margin:null;

  state.hp.hidden=hp===null&&!outcome;
  state.hpTrack.hidden=state.hpNumbers.hidden=state.hpText.hidden=hp===null;
  state.hp.toggleAttribute("data-stale",stale);
  state.hpFill.style.transform="scaleX("+((hp?.percent??0)/100)+")";
  put(state.hpNumbers,hp?.numbers??"");
  put(state.hpText,hp===null?"":(stale?"Last seen · ":"")+hp.percent.toFixed(1)+"%");
  state.eta.hidden=eta===null;
  put(state.eta,eta===null?"":"ETA "+MeterLogic.elapsed(eta));
  state.status.hidden=!outcome;
  state.status.dataset.outcome=view?.outcome||"";
  put(state.status,outcome);
  state.prediction.hidden=!prediction;
  put(state.enrage,prediction?"Enrage "+MeterLogic.elapsed(prediction.remaining):"");
  put(state.margin,Number.isFinite(margin)?(margin>=0?"+":"−")+MeterLogic.elapsed(Math.abs(margin))+" margin":"");
  state.margin.dataset.quality=Number.isFinite(margin)?margin>=0?"good":"bad":"unknown";
  put(state.partyNow,historical?"—":MeterLogic.fmt(view?.partyCurrentDps));
  put(state.partyAvg,MeterLogic.fmt(view?.partyAverageDps??(Number.isFinite(view?.total)&&view?.duration>0?view.total*1000/view.duration:null)));
  for(const [btn,k,label] of [[state.metricHead,"metric",metric==="damage"?"Damage":"Avg DPS"],[state.shareHead,"share",style.percentBasis==="leader"?"Lead %":"Share"],[state.nowHead,"currentDps","Now"],[state.damageHead,"damage","Dmg"]]){put(btn,label);btn.dataset.sort=state.sortKey===k?(state.descending?"descending":"ascending"):"none";btn.setAttribute("aria-label","Sort by "+label+(state.sortKey===k?(state.descending?", descending":", ascending"):""));}
  const order=rows.map(r=>r.id).join(","),changed=order!==state.order,animate=motion(prefs)&&!root.classList.contains("collapsed");
 const old=new Map();if(changed&&animate)for(const [id,e] of state.rows)old.set(id,e.line.getBoundingClientRect().top);
 if(changed||!animate){for(const ghost of state.ghosts){for(const animation of ghost.getAnimations())animation.cancel();ghost.remove();}state.ghosts.clear();}
 const ids=new Set(rows.map(r=>r.id));for(const [id,e] of state.rows)if(!ids.has(id)){
  if(e.anim)e.anim.cancel();
  if(animate&&state.ghosts.size<16){const y=e.line.offsetTop;e.line.classList.add("is-exiting");e.line.style.top=y+"px";e.line.setAttribute("aria-hidden","true");e.line.tabIndex=-1;state.ghosts.add(e.line);const a=e.line.animate([{opacity:1},{opacity:0,transform:"translateX(5px)"}],{duration:style.animation==="slow"?300:150,easing:"ease-out",fill:"forwards"});a.onfinish=()=>{e.line.remove();state.ghosts.delete(e.line);};}else e.line.remove();state.rows.delete(id);}
 rows.forEach(r=>{let e=state.rows.get(r.id);if(!e){e=createRow(state,r);state.rows.set(r.id,e);state.list.append(e.line);if(animate)e.anim=e.line.animate([{opacity:0,transform:"translateY(3px)"},{opacity:1,transform:"none"}],{duration:style.animation==="slow"?380:190,easing:"ease-out"});}updateRow(e,r,places.get(r.id),metric,leader,style);});
 if(changed){const nodes=rows.map(r=>state.rows.get(r.id).line);state.list.append(...nodes);state.order=order;if(animate){const zoom=parseFloat(getComputedStyle(root).zoom)||1;for(const r of rows){const e=state.rows.get(r.id);if(!old.has(r.id))continue;if(e.anim)e.anim.cancel();const dy=(old.get(r.id)-e.line.getBoundingClientRect().top)/zoom;if(Math.abs(dy)>.5)e.anim=e.line.animate([{transform:"translateY("+dy+"px)"},{transform:"none"}],{duration:style.animation==="slow"?560:280,easing:"cubic-bezier(.2,.7,.2,1)"});}}}
 if(!animate)for(const e of state.rows.values())if(e.anim)e.anim.cancel();state.empty.hidden=rows.length>0;
 if(state.metric!==null&&state.metric!==metric&&animate){state.metricAnim?.cancel();state.metricAnim=state.list.animate([{opacity:.65},{opacity:1}],{duration:style.animation==="slow"?360:180,easing:"ease-out"});}if(!animate)state.metricAnim?.cancel();state.metric=metric;
  const avg=historical?view?.performance:MeterLogic.rollingPerformance(view,prefs.performanceWindow);
  const ping=historical?null:view?.ping,fps=historical?null:view?.fps;
  updateTelemetry(state.ping,"ping",ping,Number.isFinite(avg?.ping)?"":" ms");
  if(!historical&&view?.rollingPerformance?.transition===true)put(state.ping,"Loading…");
  updateTelemetry(state.avgPing,"ping",avg?.ping," ms");
  updateTelemetry(state.fps,"fps",fps);
  if(!historical&&view?.rollingPerformance?.transition===true)put(state.fps,"—");
  updateTelemetry(state.avgFps,"fps",avg?.fps);
  const period=MeterLogic.performanceLabel(prefs.performanceWindow);
  put(state.avgHeading,historical?"Fight avg":"Now / "+period+" avg");
  state.avgHeading.title=historical?"Recorded encounter averages":"Current / rolling "+period+" average";
  state.foot.title=view?.truncated?"Partial data: actor limit reached":MeterLogic.rows(view).some(r=>r.omitted>0)?"Partial skill breakdown: skill limit reached":"";
 }
 function resize(root,width){
  root.style.setProperty("--width",width+"px");
  root.classList.toggle("narrow",width<=352);
  const state=states.get(root);
  if(state?.lastPrefs&&!root.classList.contains("is-standby"))state.lastPrefs={...state.lastPrefs,width};
 }
 function collapse(root,value){root.classList.toggle("collapsed",value);const s=states.get(root);if(s){s.content.inert=value;s.content.setAttribute("aria-hidden",String(value));if(s.collapse)s.collapse.replaceChildren(glyph(value?"expand":"collapse"));}}
 return {render,el,collapse,resize,applyAppearance,updateTelemetry,action,iconFiles};
})();
const MeterDetails=(()=>{
 const E=MeterRender.el,fmt=MeterLogic.fmt,rate=x=>Number.isFinite(x)?x.toFixed(1)+"%":"—",num=x=>Number.isFinite(x)?Math.round(x).toLocaleString("en-US"):"—";
 const put=(n,v)=>{v=String(v);if(n.textContent!==v)n.textContent=v;},states=new WeakMap();
 const colors=["#dbc18a","#85a9c0","#a696cb","#78b3a0","#ce9179","#94a1b2"];
 const key=s=>String(s.code??s.name)+":"+Number(!!s.dot),share=(s,r)=>r.damage>0&&Number.isFinite(s.damage)?100*s.damage/r.damage:null;
 const hit=s=>Number.isFinite(s.hits)&&Number.isFinite(s.misses)&&Number.isFinite(s.resists)&&s.hits+s.misses+s.resists>0?100*s.hits/(s.hits+s.misses+s.resists):null,crit=s=>Number.isFinite(s.crits)&&s.hits>0?100*s.crits/s.hits:null;
 const button=(label,fn)=>{const b=E("button","analysis-back",label);b.type="button";b.onclick=fn;return b;};
 function metric(grid,label){const b=E("div","analysis-stat"),v=E("strong","");b.append(E("small","",label),v);grid.append(b);return v;}
 const effectLabels=[["crit","Direct critical"],["double","Double / Smite"],["perfect","Perfect"],["multi","Multi-hit proc"],["front","Front attack"],["back","Back attack"],["shield","Shield block"],["parry","Parry"],["perfectBlock","Perfect block"]];
 function effectPanel(parent,compact=false){
  const box=E(compact?"div":"details","analysis-effect");if(!compact){box.append(E("summary","","Combat effectiveness"));box.open=false;}
  const caption=E("small","effect-note");box.append(caption);
  const grid=E("div","effect-grid"),cells=effectLabels.map(([key,label])=>{const card=E("div","effect-cell"),line=E("div","effect-line"),value=E("strong",""),rail=E("div","effect-rail"),fill=E("span","");line.append(E("span","",label),value);rail.append(fill);card.append(line,rail);grid.append(card);return {key,value,fill};});box.append(grid);
  const avg=E("div","analysis-metrics effect-avg"),averages=["Noncritical primary avg","Critical primary avg"].map(x=>metric(avg,x));box.append(avg);
  const comp=E("div","effect-composition"),stack=E("div","analysis-stack");stack.setAttribute("role","img");const labels=["Direct primary","Extra multi-hit","DoT"],keys=["primary","extra","dot"],palette=["#d5b477","#79b7ca","#9682b9"];const items=keys.map((key,i)=>{const segment=E("span","");segment.style.background=palette[i];stack.append(segment);const line=E("div","effect-line"),label=E("span","effect-key",labels[i]),value=E("strong","");label.style.setProperty("--effect-color",palette[i]);line.append(label,value);return {key,segment,line,value,label:labels[i]};});comp.append(E("strong","","Damage composition"),stack,...items.map(x=>x.line));box.append(comp);parent.append(box);
  return {box,caption,grid,cells,avg,averages,comp,stack,items};
 }
 function updateEffects(panel,r){
  const e=MeterLogic.effectiveness(r);panel.box.hidden=!e;if(!e)return;
  put(panel.caption,num(e.direct)+" observed direct damage events · flags may overlap; zero-damage blocks not counted.");
  for(const c of panel.cells){const v=e[c.key];put(c.value,rate(v));c.fill.style.width=(v??0)+"%";}
  [e.noncriticalAverage,e.criticalAverage].forEach((v,i)=>put(panel.averages[i],Number.isFinite(v)?fmt(v):"—"));panel.avg.hidden=!e.composition;
  panel.comp.hidden=!e.composition;if(e.composition){for(const item of panel.items){const d=e.composition[item.key],p=r.damage>0?100*d/r.damage:0;item.segment.style.flexBasis=p+"%";put(item.value,fmt(d)+" · "+rate(p));}panel.stack.setAttribute("aria-label",panel.items.map(i=>i.label+" "+i.value.textContent).join(", "));}
 }
 function init(root){
  root.replaceChildren();const st={rows:new Map(),segments:new Map(),expanded:new Set(),actor:"",chart:true};
  const top=E("div","analysis-title premium-player"),avatar=E("img","analysis-class-icon"),title=E("div","analysis-identity");avatar.alt="";avatar.onerror=()=>avatar.hidden=true;st.avatar=avatar;st.name=E("strong","");st.sub=E("small","");title.append(st.name,st.sub);
  const copy=button("Copy",async()=>{const r=st.r,v=st.v;const value=[r.name+" · "+(v.targetName||"Encounter"),"DPS: "+num(r.dps)+" · Damage: "+num(r.damage)+" · "+MeterLogic.elapsed(v.duration),...effectLabels.flatMap(([k,label])=>{const value=MeterLogic.effectiveness(r)?.[k];return Number.isFinite(value)?[label+": "+rate(value)]:[];}),...st.skills.slice().sort((a,b)=>b.damage-a.damage).map(s=>(s.name||s.code)+": "+num(s.damage)+" ("+rate(share(s,r))+")")].join("\n");try{await navigator.clipboard.writeText(value);put(st.notice,"Copied combat summary.");}catch{st.text.hidden=false;st.text.value=value;st.text.focus();st.text.select();put(st.notice,"Select and copy with Ctrl+C.");}});
  st.close=button("Close",()=>st.onClose?.());st.close.setAttribute("aria-label","Close player details");top.append(avatar,title,copy,st.close);root.append(top);
  st.text=E("textarea","analysis-copy");st.text.readOnly=true;st.text.hidden=true;st.text.setAttribute("aria-label","Combat summary to copy");st.notice=E("small","analysis-notice");st.notice.setAttribute("role","status");root.append(st.text,st.notice);
  const hero=E("div","analysis-hero");st.dps=metric(hero,"Damage per second");st.total=metric(hero,"Total damage");root.append(hero);st.rank=E("div","analysis-rank");root.append(st.rank);st.support=E("div","analysis-metrics analysis-support");st.supportValues=["Observed healing","Observed HPS","Boss damage taken","Extra multi-hit components"].map(x=>metric(st.support,x));root.append(st.support);
  const grid=E("div","analysis-metrics");st.metrics=["Critical rate","Observed hit rate","Deaths","Battle time","Combat power","Party damage"].map(x=>metric(grid,x));root.append(grid);
  st.perf=E("div","analysis-perf");st.pvalues=["Avg ping","Avg FPS","Avg Accuracy Bonus","Avg Critical Hit"].map(x=>metric(st.perf,x));root.append(st.perf);st.effects=effectPanel(root);st.effectUnavailable=E("small","effect-note","Detailed hit flags are unavailable for this record.");root.append(st.effectUnavailable);
  const heading=E("div","analysis-tools");heading.append(E("strong","","Skill distribution"));st.toggle=button("Hide chart",()=>{st.chart=!st.chart;st.distribution.hidden=!st.chart;put(st.toggle,st.chart?"Hide chart":"Show chart");st.toggle.setAttribute("aria-expanded",String(st.chart));});st.toggle.setAttribute("aria-expanded","true");heading.append(st.toggle);root.append(heading);
  st.distribution=E("div","analysis-distribution");st.stack=E("div","analysis-stack");st.stack.setAttribute("role","img");st.legend=E("small","analysis-legend");st.distribution.append(st.stack,st.legend);root.append(st.distribution);
  const tools=E("div","analysis-tools premium-tools"),select=E("select","skill-sort"),search=E("input","skill-search");search.type="search";search.placeholder="Find skill";search.setAttribute("aria-label","Find skill");select.setAttribute("aria-label","Sort skills");
  for(const [k,label] of [["damage","Most damage"],["hits","Most hits"],["crit","Critical rate"],["hit","Hit rate"],["max","Largest hit"],["average","Average hit"],["double","Double rate"],["multi","Multi-hit proc rate"],["back","Back attack rate"],["name","Skill name"]])select.append(new Option(label,k));tools.append(E("strong","","Skill breakdown"),select,search);root.append(tools);st.select=select;st.search=search;
  const columns=E("div","analysis-columns");columns.append(E("span","","Skill"),E("span","","Damage"),E("span","","Share"));root.append(columns);
  st.list=E("div","analysis-skills");root.append(st.list);st.empty=E("p","empty","No matching skill data.");st.other=E("small","analysis-other");root.append(st.other);
  st.castBox=E("details","analysis-casts");st.castBox.append(E("summary","","Own observed skill starts"));st.castList=E("div","");st.castBox.append(st.castList);root.append(st.castBox);st.timeline=E("div","analysis-timeline");st.timeline.append(E("small","","Tracked encounter damage · 5s buckets (latest 10 min)"));st.bars=E("div","timeline-bars");st.timeline.append(st.bars);root.append(st.timeline);root.append(E("p","analysis-note","Damage events count packets, not skill casts or individual hit components. Healing and boss damage taken are observed for tracked actors during the focused fight; missing events are not estimated."));
  select.onchange=search.oninput=()=>draw(st);states.set(root,st);return st;
 }
 function createSkill(st,k){
  const item=E("div","analysis-skill premium-skill"),b=E("button","skill-row");b.type="button";b.setAttribute("aria-expanded","false");
  const icon=E("span","skill-symbol"),name=E("span","skill-name"),damage=E("strong","skill-damage"),pct=E("span","skill-share"),rail=E("span","skill-rail"),fill=E("span","");rail.append(fill);
  const ident=E("span","skill-ident"),arrow=E("span","skill-chevron","›");ident.append(icon,name,arrow);b.append(ident,damage,pct,rail);
  const expanded=E("div","skill-expanded");expanded.hidden=true;const values=["Damage events","Critical rate","Observed hit rate","Average event","Max event","Misses","Resists","Extra hit components"].map(label=>metric(expanded,label));
  const node={item,b,icon,name,damage,pct,fill,expanded,values,arrow,effect:null};b.onclick=()=>{const open=!st.expanded.has(k);if(open)st.expanded.add(k);else st.expanded.delete(k);draw(st);};
  item.append(b,expanded);return node;
 }
 function draw(st){
  if(!st.r)return;const r=st.r,skills=st.skills,q=st.search.value.trim().toLowerCase(),sort=st.select.value;
  const score=s=>["double","multi","back"].includes(sort)?MeterLogic.effectiveness(s)?.[sort]??-1:sort==="crit"?crit(s)??-1:sort==="hit"?hit(s)??-1:sort==="average"?s.hits>0?s.damage/s.hits:-1:s[sort]??-1;
  const ranked=skills.slice().sort((a,b)=>(b.damage||0)-(a.damage||0)||key(a).localeCompare(key(b))),palette=new Map(ranked.slice(0,5).map((s,i)=>[key(s),colors[i]])),filtered=skills.filter(s=>String(s.name||s.code).toLowerCase().includes(q)).sort((a,b)=>sort==="name"?String(a.name||a.code).localeCompare(String(b.name||b.code)):score(b)-score(a)||(b.damage||0)-(a.damage||0)||key(a).localeCompare(key(b)));
  const needed=new Set(filtered.map(key));for(const [k,node] of st.rows)if(!needed.has(k)){node.item.remove();st.rows.delete(k);}
  for(let i=0;i<filtered.length;i++){const s=filtered[i],k=key(s);let n=st.rows.get(k);if(!n){n=createSkill(st,k);st.rows.set(k,n);}
   const accent=palette.get(k)||colors[5],percent=share(s,r),open=st.expanded.has(k);n.item.style.setProperty("--skill-accent",accent);put(n.icon,s.dot?"◈":"✦");n.icon.title=s.dot?"Damage over time":"Damage skill (generic icon)";put(n.name,(s.name||String(s.code))+(s.dot?" · DoT":""));n.name.title=n.name.textContent;put(n.damage,fmt(s.damage));n.damage.title=num(s.damage);put(n.pct,rate(percent));n.fill.style.width=Math.max(0,Math.min(100,percent||0))+"%";n.expanded.hidden=!open;n.b.setAttribute("aria-expanded",String(open));put(n.arrow,open?"⌄":"›");[num(s.hits),rate(crit(s)),rate(hit(s)),s.hits>0?fmt(s.damage/s.hits):"—",fmt(s.max),num(s.misses),num(s.resists),num(s.multiHits)].forEach((v,j)=>put(n.values[j],v));if(open&&MeterLogic.effectiveness(s)){if(!n.effect)n.effect=effectPanel(n.expanded,true);updateEffects(n.effect,s);}else if(n.effect)n.effect.box.hidden=true;if(st.list.children[i]!==n.item)st.list.insertBefore(n.item,st.list.children[i]||null);
  }
  if(filtered.length)st.empty.remove();else{put(st.empty,r.skillDetailsIncluded===false?"Waiting for selected skill details…":"No matching skill data.");if(!st.empty.isConnected)st.list.append(st.empty);}
  const known=ranked.reduce((a,s)=>a+Math.max(0,s.damage||0),0),denom=Math.max(known,Number(r.damage)||0),top=ranked.slice(0,5),rest=Math.max(0,denom-top.reduce((a,s)=>a+Math.max(0,s.damage||0),0));
  const segments=top.map(s=>({key:key(s),name:s.name||String(s.code),damage:Math.max(0,s.damage||0),color:palette.get(key(s))}));if(rest>0)segments.push({key:"other",name:"Other / unlisted",damage:rest,color:colors[5]});
  const segKeys=new Set(segments.map(s=>s.key));for(const [k,n] of st.segments)if(!segKeys.has(k)){n.remove();st.segments.delete(k);}
  for(let i=0;i<segments.length;i++){const s=segments[i];let n=st.segments.get(s.key);if(!n){n=E("span","");st.segments.set(s.key,n);}n.style.background=s.color;n.style.flexBasis=(denom?s.damage/denom*100:0)+"%";n.title=s.name+" · "+rate(denom?s.damage/denom*100:null);if(st.stack.children[i]!==n)st.stack.insertBefore(n,st.stack.children[i]||null);}
  st.stack.setAttribute("aria-label",segments.map(s=>s.name+" "+rate(denom?s.damage/denom*100:null)).join(", ")||"No damage distribution");put(st.legend,denom?"Top "+Math.min(3,ranked.length)+" skills · "+rate(100*ranked.slice(0,3).reduce((a,s)=>a+Math.max(0,s.damage||0),0)/denom)+" of recorded damage":"No damage distribution yet");put(st.other,r.omitted?"Unlisted skill damage: "+fmt(r.omitted):"");
 }
 function render(root,r,v,close){if(!r||!v)return;let st=states.get(root);if(!st||!st.name.isConnected)st=init(root);const actor=String(v.id??"")+":"+String(r.id??"");if(st.actor!==actor){st.actor=actor;st.expanded.clear();st.search.value="";st.select.value="damage";st.list.scrollTop=0;st.text.hidden=true;put(st.notice,"");}
  st.r=r;st.v=v;st.onClose=close;updateEffects(st.effects,r);st.effectUnavailable.hidden=!!MeterLogic.effectiveness(r)||!Number.isFinite(r.hits)||r.hits<=0;st.close.hidden=!close;st.skills=(Array.isArray(r.skills)?r.skills:[]).slice(0,96);const job=MeterLogic.job(r.job),file=MeterRender.iconFiles[job];root.style.setProperty("--analysis-accent",MeterLogic.color(job));
  if(file){const url="assets/classes/"+file+".png";if(st.avatar.getAttribute("src")!==url){st.avatar.hidden=false;st.avatar.src=url;}}else st.avatar.hidden=true;
  put(st.name,r.name||"Unknown");put(st.sub,(job?job[0].toUpperCase()+job.slice(1)+" · ":"")+(v.targetName||"Encounter"));put(st.dps,num(r.dps));put(st.total,fmt(r.damage));const rates=MeterLogic.rates(r);
  const ranked=MeterLogic.rows(v).slice().sort((a,b)=>b.damage-a.damage),rank=ranked.findIndex(x=>x.id===r.id);put(st.rank,(r.partialSkills?"Partial skills · ":"")+(rank>=0&&!v.truncated?"Rank #"+(rank+1)+" · ":"")+rate(r.share)+(v.captureScope==="nearby"?" observed damage":v.captureScope==="self"?" personal damage":" party damage"));
  [rate(rates.crit),rate(rates.hit),num(r.deaths),MeterLogic.elapsed(v.duration),num(r.cp),rate(r.share)].forEach((x,i)=>put(st.metrics[i],x));st.perf.hidden=!r.own;const p=v.performance||{};[Number.isFinite(p.ping)?num(p.ping)+" ms":"—",num(p.fps),num(p.accuracyStat),num(p.criticalStat)].forEach((x,i)=>put(st.pvalues[i],x));st.support.hidden=!["healing","damageTaken","multiHits"].some(k=>Number.isFinite(r[k]));[fmt(r.healing),fmt(r.hps),fmt(r.damageTaken),num(r.multiHits)].forEach((x,i)=>put(st.supportValues[i],x));const castRows=r.own&&Array.isArray(v.ownCasts)?v.ownCasts.slice(0,96).sort((a,b)=>b.count-a.count):[];st.castBox.hidden=!castRows.length;const castSig=JSON.stringify(castRows);if(st.castList.dataset.sig!==castSig){st.castList.dataset.sig=castSig;st.castList.replaceChildren(...castRows.map(c=>E("p","analysis-note",(c.name||String(c.code))+" · "+num(c.count))));}const buckets=Array.isArray(v.timeline)?v.timeline.slice(-120):[];st.timeline.hidden=!buckets.length;const signature=JSON.stringify(buckets);if(st.bars.dataset.sig!==signature){st.bars.dataset.sig=signature;const max=Math.max(1,...buckets.map(b=>Number(b[1])||0));st.bars.replaceChildren(...buckets.map(([at,d])=>{const bar=E("span","");bar.style.height=Math.max(1,100*d/max)+"%";bar.title=new Date(at).toLocaleTimeString()+" · "+fmt(d/5)+" DPS";return bar;}));}draw(st);
 }
 return {render};
})();
