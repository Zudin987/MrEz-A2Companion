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
  header.prepend(summary);
  const savedBanner=el("div","meter-saved-banner");
  const returnLive=el("button","return-live","Return to live");
  returnLive.type="button";
  returnLive.addEventListener("pointerdown",e=>e.stopPropagation());
  returnLive.addEventListener("click",()=>state.onAction?.("history",""));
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
  party.append(el("span","","Party DPS"),partyValues);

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
  const content=el("div","meter-content"),inner=el("div","meter-content-inner");inner.append(hp,prediction,party,head,list,foot);content.append(inner);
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
  const historical=prefs.historyView===true;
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
  put(state.historyLabel,historical?"History":"Live");
  state.history.title=historical?"Viewing a saved fight. Select Live to return.":"Quick encounter history (last ten)";
  state.historyControl.hidden=!state.onAction||(!choices.length&&!selectedHistory);
  const showReturn=historical&&style.showHeader===false&&!!state.onAction;
  state.savedBanner.hidden=!showReturn;
  state.returnLive.disabled=prefs.lock===true;
  root.classList.toggle("has-history-return",showReturn);

  const hpKey=view?.id!=null?String(view.id)+":"+String(view.target??""):(view?.target!=null?String(view.target):null);
  if(state.hpKey!==hpKey){state.hpKey=hpKey;state.lastHp=null;}
  const validHp=Number.isFinite(view?.hpPercent)&&view.hpPercent>=0&&view.hpPercent<=100;
  if(validHp){
   const knownAmounts=Number.isFinite(view.hpCurrent)&&Number.isFinite(view.hpMax)&&view.hpMax>0&&view.hpCurrent>=0&&view.hpCurrent<=view.hpMax;
   state.lastHp={percent:view.hpPercent,numbers:knownAmounts?"HP "+MeterLogic.fmt(view.hpCurrent)+" / "+MeterLogic.fmt(view.hpMax):"HP"};
  }
  const hp=validHp||hpKey!==null?state.lastHp:null;
  const stale=hp!==null&&(!validHp||view?.hpStale===true);
  const outcome=view?.outcome==="kill"?"Cleared":view?.outcome==="wipe"?"Wipe":"";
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
  updateTelemetry(state.avgPing,"ping",avg?.ping," ms");
  updateTelemetry(state.fps,"fps",fps);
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
 function render(root,r,v,close){const actor=String(r?.id??""),same=root.dataset.actor===actor;const old=same?root.querySelector(".skill-sort")?.value||"damage":"damage",query=same?root.querySelector(".skill-search")?.value||"":"",paged=!!close;let page=same?Number(root.dataset.page)||0:0;root.dataset.actor=actor;root.replaceChildren();if(!r||!v)return;
 const top=E("div","analysis-title"),title=E("div","");title.append(E("strong","",r.name||"Unknown"),E("small","",(v.targetName||"Encounter")+" · "+MeterLogic.elapsed(v.duration)));top.append(title);if(close){const b=E("button","analysis-back","Close");b.type="button";b.setAttribute("aria-label","Close player details");b.onclick=close;top.append(b);}root.append(top);
 const rates=MeterLogic.rates(r),grid=E("div","analysis-metrics");for(const [name,value] of [["DPS",fmt(r.dps)],["Total damage",fmt(r.damage)],["Battle time",MeterLogic.elapsed(v.duration)],["Critical rate",rate(rates.crit)],["Observed hit rate",rate(rates.hit)],["Deaths",num(r.deaths)]]){const b=E("div","analysis-stat");b.append(E("small","",name),E("strong","",value));grid.append(b);}root.append(grid);
 if(r.own){const perf=E("div","analysis-perf"),p=v.performance||{};for(const [label,value] of [["Avg ping",Number.isFinite(p.ping)?num(p.ping)+" ms":"—"],["Avg FPS",num(p.fps)],["Avg Accuracy Bonus",num(p.accuracyStat)],["Avg Critical Hit",num(p.criticalStat)]]){const x=E("span","");x.append(E("small","",label),E("strong","",value));perf.append(x);}root.append(perf);}
 const toolbar=E("div","analysis-tools"),select=E("select","skill-sort"),search=E("input","skill-search");search.type="search";search.value=query;search.placeholder="Find skill";search.setAttribute("aria-label","Find skill");select.setAttribute("aria-label","Sort skills");for(const [key,label] of [["damage","Most damage"],["hits","Most hits"],["crit","Critical rate"],["hit","Hit rate"],["max","Largest hit"]]){const o=E("option","",label);o.value=key;select.append(o);}select.value=old;toolbar.append(E("strong","","Skill breakdown"),select,search);root.append(toolbar);
 const list=E("div","analysis-skills");root.append(list);const nav=E("div","skill-pages"),prev=E("button","","Previous"),next=E("button","","Next"),count=E("span","","");prev.type=next.type="button";nav.append(prev,count,next);if(paged)root.append(nav);const skills=(Array.isArray(r.skills)?r.skills:[]).slice(0,96);function draw(){list.replaceChildren();const q=search.value.toLowerCase(),key=select.value;const hit=s=>Number.isFinite(s.misses)&&Number.isFinite(s.resists)&&s.hits+s.misses+s.resists?s.hits/(s.hits+s.misses+s.resists):null;const val=s=>key==="crit"?(s.hits?s.crits/s.hits:-1):key==="hit"?(hit(s)??-1):s[key]||0;const max=Math.max(1,...skills.map(s=>s.damage||0));const filtered=skills.filter(s=>String(s.name||s.code).toLowerCase().includes(q)).sort((a,b)=>val(b)-val(a)||(b.damage||0)-(a.damage||0)||(a.code||0)-(b.code||0)||Number(!!a.dot)-Number(!!b.dot));const perPage=12,pages=Math.max(1,Math.ceil(filtered.length/perPage));page=Math.max(0,Math.min(page,pages-1));root.dataset.page=String(page);prev.disabled=page===0;next.disabled=page>=pages-1;count.textContent=(page+1)+" / "+pages+" · "+filtered.length+" skills";nav.hidden=pages<=1;for(const s of paged?filtered.slice(page*perPage,page*perPage+perPage):filtered){const item=E("div","analysis-skill"),line=E("div","skill-line"),name=E("span","skill-name",s.name||String(s.code));if(s.dot)name.append(E("small","skill-type"," DoT"));line.append(name,E("strong","",fmt(s.damage)),E("span","skill-share",r.damage?rate(s.damage/r.damage*100):"—"));const bar=E("div","skill-rail"),fill=E("span","");fill.style.width=100*(s.damage||0)/max+"%";bar.append(fill);const meta=E("div","skill-meta");for(const x of [num(s.hits)+" hits","Crit "+rate(s.hits?s.crits/s.hits*100:null),"Hit "+rate(hit(s)===null?null:hit(s)*100),"Max "+fmt(s.max)])meta.append(E("span","",x));item.append(line,bar,meta);list.append(item);}if(!list.children.length)list.append(E("p","empty","No matching skill data."));if(r.omitted)list.append(E("small","","Other skills: "+fmt(r.omitted)));}select.onchange=search.oninput=()=>{page=0;draw();};prev.onclick=()=>{page--;draw();};next.onclick=()=>{page++;draw();};draw();
 root.append(E("p","analysis-note","Crit = critical damage hits / recorded damage hits. Observed hit rate includes captured misses and resists, not the character Accuracy stat. Skill levels and active/passive types are not reliably available."));
 }return {render};
})();
