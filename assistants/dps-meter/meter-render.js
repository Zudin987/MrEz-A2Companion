const MeterRender=(()=>{
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
 const iconFiles={templar:"templar",gladiator:"gladiator",assassin:"assassin",ranger:"ranger",sorcerer:"sorcerer",elementalist:"spiritmaster",cleric:"cleric",chanter:"chanter",fighter:"brawler"};
 const missing=new Set(),states=new WeakMap();
 const ns="http://www.w3.org/2000/svg";const glyphs={more:"M8 3h.1M8 8h.1M8 13h.1",lock:"M5 10V7a3 3 0 016 0v3M4 10h8v6H4z",unlock:"M5 10V7a3 3 0 015.5-1.7M4 10h8v6H4z",settings:"M8 2v2m0 8v2M2 8h2m8 0h2M3.8 3.8l1.4 1.4m5.6 5.6 1.4 1.4m0-8.4-1.4 1.4m-5.6 5.6-1.4 1.4M8 5a3 3 0 100 6 3 3 0 000-6z",collapse:"M3 8h10",expand:"M3 8h10M8 3v10",hide:"M4 4l8 8m0-8-8 8",tracking:"M2.5 4h11M2.5 8h11M2.5 12h11M6 2v4M10 6v4M5 10v4",metric:"M3 5h10M3 8h7M3 11h4",reset:"M3 8a5 5 0 115 5M3 3v5h5",accuracy:"M8 1v3m0 8v3M1 8h3m8 0h3M8 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8z",critical:"M9 1 3 9h5l-1 6 6-9H8z"};
 function glyph(key){const s=document.createElementNS(ns,"svg");s.setAttribute("viewBox","-1 -1 18 18");s.setAttribute("aria-hidden","true");const p=document.createElementNS(ns,"path");for(const [k,v] of Object.entries({d:glyphs[key],fill:"none",stroke:"currentColor","stroke-width":"1.5","stroke-linecap":"round","stroke-linejoin":"round"}))p.setAttribute(k,v);s.append(p);return s;}
 // Pause decorative work immediately even if capture stops producing frames.
 const syncMaterialVisibility=()=>document.documentElement.classList.toggle("materials-paused",document.hidden);
 document.addEventListener("visibilitychange",syncMaterialVisibility);
 syncMaterialVisibility();
 const reduced=matchMedia("(prefers-reduced-motion: reduce)");
 function motion(p){return p.animation!=="instant"&&p.motion!==false&&!reduced.matches;}
 function time(ms,p){return MeterLogic.motionDuration(ms,p);}
 function effect(node,frames,ms,p,key="effect"){
  if(!node||typeof node.animate!=="function")return;
  node[key]?.cancel();node[key]=node.animate(frames,{duration:time(ms,p),easing:"ease-out"});
 }
 function classImage(file,pack){
  return (pack==="jewel"?"assets/class-jewels/":"assets/classes/")+file+".png";
 }
 // Preserve CSS transitions and Aura timelines when a rank changes. Older WebViews
 // fall back to moving only the nodes that are actually out of order.
 function reorderRows(list,nodes){
  const place=(node,before)=>{if(node.nextElementSibling===before)return;if(typeof list.moveBefore==="function")list.moveBefore(node,before);else list.insertBefore(node,before);};
  const anchor=nodes.findIndex(node=>node.dataset.aura);
  let before=null;
  for(let i=nodes.length-1;i>anchor;i--){place(nodes[i],before);before=nodes[i];}
  if(anchor>=0){before=nodes[anchor];for(let i=anchor-1;i>=0;i--){place(nodes[i],before);before=nodes[i];}}
 }
 function entryFrames(mode,exit=false){
  const from=mode==="slide"?{opacity:0,transform:"translateX(8px)"}:mode==="scale"?{opacity:0,transform:"scale(.97)"}:{opacity:0},to={opacity:1,transform:"none"};
  return exit?[to,from]:[from,to];
 }
 function rowEffects(entry,r,i,metric,p,ctx,fill){
  const prev=entry.motionPrevious,cur={fight:ctx.fight,metric,place:i,dead:!!r.dead,damage:r.damage,dps:r.currentDps??r.dps,fill,value:r[metric]};
  entry.motionPrevious=cur;
  const eligible=ctx.active&&p.motionIntensity>0&&!r.dead,old=prev&&prev.fight===cur.fight&&prev.metric===metric?prev:null;
  if(entry.edge.effect&&(p.barEdge!=="spark"||!eligible||!p.edgeSpeed||!p.edgeParticles||!motion(p))){
   entry.edge.effect.cancel();entry.edge.effect=null;
  }
  if(p.barEdge==="spark"&&eligible&&old&&fill-old.fill>.035&&ctx.budget>0&&p.edgeSpeed&&p.edgeParticles&&motion(p)){
   ctx.budget--;
   entry.edge.effect?.cancel();
   const distance=p.barDirection==="right"?10:-10;
   entry.edge.effect=entry.edge.animate([{translate:"0px",opacity:p.edgeOpacity/100},{translate:distance+"px",opacity:0}],
    {duration:460*100/p.edgeSpeed*(p.effectSync?100/p.motionSpeed:1),easing:"ease-out"});
  }
  if(entry.aura||!ctx.active||!p.motionIntensity){for(const node of [entry.line,entry.flare,entry.trail,entry.metric,entry.rank])for(const k of ["effect","numberFx"])node[k]?.cancel();return;}
  if(!old)return;
  const strength=p.motionIntensity/100,delta=Number.isFinite(old.dps)&&old.dps>0&&Number.isFinite(cur.dps)?(cur.dps-old.dps)/old.dps:0;
  const hit=Number.isFinite(old.damage)&&Number.isFinite(cur.damage)&&cur.damage>old.damage,burst=hit&&delta>=.18;
  if(eligible&&ctx.budget>0&&(Math.abs(fill-old.fill)>.012||(hit&&Math.abs(delta)>=.08))&&p.motionBar!=="off"&&p.motionBar!=="smooth"){
   if(p.motionBar==="trail"){ctx.budget--;effect(entry.trail,[{transform:"scaleX("+old.fill+")",opacity:.42*strength},{transform:"scaleX("+fill+")",opacity:0}],520,p);}
   else if(p.motionBar!=="shock"||burst){
    ctx.budget--;entry.flare.dataset.kind=p.motionBar;entry.flareMask.style.setProperty("--effect-fill",String(fill));
    const rtl=p.barDirection==="right",from=rtl?"translateX(100%)":"translateX(-100%)",to=rtl?"translateX(-100%)":"translateX(100%)";
    const frames=p.motionBar==="flow"||p.motionBar==="shock"?[{transform:from,opacity:0},{opacity:.75*strength,offset:.45},{transform:to,opacity:0}]:[{opacity:.85*strength},{opacity:0}];
    effect(entry.flare,frames,p.motionBar==="flow"?650:420,p);
   }
  }
  if(ctx.budget<=0)return;
  const rank=old.place!==i,life=old.dead!==cur.dead,first=rank&&i===0;
  if((life&&p.motionLife)||(eligible&&((first&&p.motionFirst)||(rank&&p.motionRankFlash)||(burst&&p.motionBurst)))){
   ctx.budget--;const color=first&&p.motionFirst?"#f7d58a":life&&cur.dead?"#9ba3af":"var(--job)";
   effect(entry.line,[{outline:"2px solid "+color,outlineOffset:"-2px",opacity:Math.max(.55,1-.35*strength)},{outline:"2px solid transparent",outlineOffset:"-2px",opacity:1}],440,p);
  }
  if(eligible&&ctx.budget>0&&p.motionNumbers!=="instant"&&Number.isFinite(cur.value)&&Number.isFinite(old.value)&&cur.value!==old.value&&Math.abs(cur.value-old.value)>=Math.max(1,Math.abs(old.value)*.015)){
   ctx.budget--;const dir=cur.value>old.value?1:-1,mode=p.motionNumbers;
   const frames=mode==="rolling"?[{opacity:.35,transform:"translateY("+dir*5+"px)"},{opacity:1,transform:"none"}]:mode==="impact"?[{transform:"scale("+(1+.14*strength)+")"},{transform:"none"}]:mode==="color"?[{color:dir>0?"#a6efc6":"#ffb5a2"},{color:""}]:[{opacity:.45},{opacity:1}];
   effect(entry.metric,frames,mode==="rolling"?240:300,p,"numberFx");
  }
 }
 const put=(n,v)=>{v=String(v);if(n.textContent!==v)n.textContent=v;};
 function numberCell(className){
  const cell=el("span",className);
  cell.append(el("span","number-full"),el("span","number-short"));
  return cell;
 }
 function animateNumber(cell,previous,value){
  if(!Number.isFinite(previous)||!Number.isFinite(value)||previous===value||typeof cell.animate!=="function")return;
  // Do not restart on every combat packet: let the current 170 ms transition finish.
  if(cell._valueMotion?.playState==="running")return;
  cell._valueMotion?.cancel();
  cell._valueMotion=cell.animate(
   [{opacity:.58,transform:"translateY("+ (value>previous?"3px":"-3px") +")"},{opacity:1,transform:"translateY(0)"}],
   {duration:170,easing:"cubic-bezier(.2,.7,.2,1)"}
  );
 }
 function updateNumber(cell,value,format,rate=false,animate=false){
  if(cell.lastNumber===value&&cell.lastFormat===format&&cell.lastRate===rate)return;
  const previous=cell.lastNumber;
  cell.lastNumber=value;cell.lastFormat=format;cell.lastRate=rate;
  const label=MeterLogic.numberLabel(value,format,rate);
  // Animate presentation only: the source value and all DPS calculations stay untouched.
  if(animate)animateNumber(cell,previous,value);
  const long=format==="full"&&label.length>7;
  put(cell.firstChild,label);
  put(cell.lastChild,long?MeterLogic.numberLabel(value,"original",rate):"");
  cell.dataset.digits=String(label.length);
  cell.style.setProperty("--number-length",String(Math.max(1,label.length)));
  cell.classList.toggle("rate-number",rate);
  cell.classList.toggle("long-number",long);
  cell.classList.toggle("very-long-number",long&&label.length>12);
  cell.title=cell.fullLabel=Number.isFinite(value)?MeterLogic.numberLabel(value,"full",rate):"";
  cell.setAttribute("aria-label",label);
 }
 function createLivePveStats(){
  const root=el("div","live-pve-stats");root.hidden=true;root.setAttribute("role","group");root.setAttribute("aria-label","Current PvE combat ratings");
  const entries=[["accuracy","PvE ACC","PvE Accuracy: (weapon accuracy + accuracy bonus) × Accuracy multiplier + PvE Accuracy."],["critical","CRIT","Critical Hit rating: raw Critical Hit × Critical Hit multiplier. Excludes front/back, skill-only and target-specific modifiers."]].map(([key,label,description])=>{
   const item=el("span","live-pve-stat "+key),caption=el("span","live-pve-label",label),value=el("strong","live-pve-value","—");
   item.append(glyph(key),caption,value);item.title=description;root.append(item);return {key,item,value,description};
  });
  return {root,entries};
 }
 function updateLivePveStats(group,stats,prefs,mode){
  const chosen=MeterLogic.livePveSelection(prefs,mode);
  group.root.hidden=!chosen.some(Boolean);
  group.entries.forEach(({key,item,value,description},i)=>{
   item.hidden=!chosen[i];const n=stats?.[key],known=Number.isSafeInteger(n)&&n>=0;
   put(value,known?n.toLocaleString("en-US"):"—");
   const title=description+(known?" Current reconstructed packet rating.":" Unavailable: waiting for a complete current-character stat sheet (relog if needed).");
   if(item.title!==title)item.title=title;
   if(item.getAttribute("aria-label")!==title)item.setAttribute("aria-label",title);
  });
  return !group.root.hidden;
 }
 function updateTelemetry(node,metric,value,unit=""){
  const available=Number.isFinite(value);
  const tone=MeterLogic.telemetryTone(metric,value);
  node.dataset.quality=tone;
  node.title=tone==="good"?"Good":tone==="warn"?"Moderate":tone==="bad"?"Poor":"Unavailable";
  put(node,available?Math.round(value)+unit:"—");
 }
 // Keep the same rolling/encounter averages, but expose them only in tooltips.
 function updateFooterTelemetry(state,view,prefs,historical){
  const avg=historical?view?.performance:MeterLogic.rollingPerformance(view,prefs.performanceWindow);
  const ping=historical?null:view?.ping,fps=historical?null:view?.fps;
  updateTelemetry(state.ping,"ping",ping," ms");
  if(!historical&&!Number.isFinite(ping)&&view?.rollingPerformance?.transition===true)put(state.ping,"Loading…");
  const pingAt=view?.rollingPerformance?.pingAt;
  if(!historical&&Number.isFinite(ping)&&Number.isFinite(pingAt))state.ping.title+=" · Measured "+new Date(pingAt).toLocaleTimeString()+" · "+Math.max(0,Math.floor((Date.now()-pingAt)/1000))+"s ago";
  updateTelemetry(state.fps,"fps",fps);
  if(!historical&&view?.rollingPerformance?.transition===true)put(state.fps,"—");
  const period=historical?"Fight avg":MeterLogic.performanceLabel(prefs.performanceWindow)+" avg";
  for(const [node,label,value,unit] of [[state.ping,"Ping",avg?.ping," ms"],[state.fps,"FPS",avg?.fps," FPS"]]){
   const average=Number.isFinite(value)?Math.round(value)+unit:"Unavailable";
   node.title=(historical?"Current unavailable":node.title)+" · "+period+": "+average;
   node.parentElement.title=label+" "+node.textContent+" · "+node.title;
  }
  state.telemetry.hidden=prefs.showPerformance===false;
 }
 function action(symbol,title,fn){const b=el("button","");b.append(glyph(symbol));b.type="button";b.title=title;b.setAttribute("aria-label",title);b.addEventListener("pointerdown",e=>e.stopPropagation());b.addEventListener("dblclick",e=>e.stopPropagation());b.addEventListener("click",fn);return b;}
 function init(root,onPlayer,onAction){
  const header=el("div","meter-header");
  const state={rows:new Map(),onPlayer,onAction,order:"",ghosts:new Set(),metric:null,sortKey:null,descending:true,lastView:null,lastPrefs:null,hpKey:null,lastHp:null};
  const summary=el("div","meter-summary"),target=el("span","target"),attempt=el("span","attempt");
  const clock=el("strong","clock"),total=el("strong","total");
  const historyControl=el("label","history-control"),historyLabel=el("span","history-mode","Live"),history=el("select","quick-history");
  historyLabel.setAttribute("aria-hidden","true");
  history.setAttribute("aria-label","Quick encounter history");
  history.addEventListener("pointerdown",e=>e.stopPropagation());
  history.addEventListener("dblclick",e=>e.stopPropagation());
  history.addEventListener("change",()=>state.onAction?.("history",history.value));
  historyControl.append(historyLabel,history);
  const controls=el("div","meter-actions"),menu=el("div","encounter-menu");
  const more=action("more","More meter actions",()=>toggleMenu(menu.hidden));
  function toggleMenu(open){
   menu.hidden=!open;more.setAttribute("aria-expanded",String(open));
  }
  toggleMenu(false);
  function item(key,label){
   const button=action(key,label,()=>{
    toggleMenu(false);
    state.onAction?.(key);
    if(key==="collapse")state.expand.focus();
   });
   button.append(el("span","",label));menu.append(button);return button;
  }
  state.switchMetric=item("metric","Switch DPS / damage");
  item("settings","Open DPS Meter settings");
  item("lock","Lock position");
  item("collapse","Collapse meter");
  state.reset=item("reset","Reset encounter");
  state.expand=action("expand","Expand meter",()=>{state.onAction?.("collapse");more.focus();});
  state.sampleTracking=action("tracking","Quick tracking preview",()=>{});
  controls.append(state.sampleTracking,more,state.expand);
  summary.append(target,attempt,historyControl,controls);
  header.append(summary,menu);
  state.closeMenu=()=>toggleMenu(false);
  header.addEventListener("keydown",e=>{
   if(e.key==="Escape"&&!menu.hidden){e.preventDefault();toggleMenu(false);more.focus();}
  });
  root.addEventListener("pointerdown",e=>{if(!menu.hidden&&!menu.contains(e.target)&&!more.contains(e.target))toggleMenu(false);},true);
  header.addEventListener("focusout",e=>{if(!menu.hidden&&!menu.contains(e.relatedTarget)&&e.relatedTarget!==more)toggleMenu(false);});
  const stats=el("div","encounter-stats"),duration=el("div","stat-time"),damage=el("div","stat-total"),averageCell=el("div","stat-average");
  const timeLabel=el("span","","Duration"),paceLabel=el("span","group-pace-label"),paceValue=el("strong","group-pace-value");
  duration.append(timeLabel,clock);damage.append(el("span","","Total DMG"),total);averageCell.append(paceLabel,paceValue);
  stats.append(duration,damage,averageCell);
  const pace=el("div","pace-comparison"),paceStatus=el("span","group-pace-status"),paceNeed=el("span","group-pace-need");
  const paceRequired=el("strong","group-pace-required"),paceRequiredLabel=el("span","group-pace-required-label","Required DPS");
  pace.append(paceRequiredLabel,paceRequired,paceStatus,paceNeed);
  Object.assign(state,{header,stats,averageCell,timeLabel,pace,paceLabel,paceValue,paceNeed,paceStatus,paceRequired,paceRequiredLabel});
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
  const paceMarker=el("span","hp-pace-marker");paceMarker.hidden=true;
  hpTrack.append(hpFill,paceMarker);
  const stagger=el("div","boss-stagger"),staggerTrack=el("div","stagger-track"),staggerFill=el("span","stagger-fill"),staggerValue=el("span","stagger-value");
  stagger.hidden=true;staggerTrack.append(staggerFill);stagger.append(el("span","stagger-label","Stagger"),staggerTrack,staggerValue);
  hp.append(hpLabels,hpTrack,stagger);
  Object.assign(state,{paceMarker,stagger,staggerTrack,staggerFill,staggerValue});

  const prediction=el("div","meter-prediction"),enrage=el("span","enrage"),margin=el("span","enrage-margin");
  const etaCell=el("span","raid-eta");etaCell.hidden=true;prediction.append(enrage,etaCell,margin);state.etaCell=etaCell;
  const head=el("div","meter-head"),metricHead=el("button","metric sort-button","Avg DPS"),shareHead=el("button","share sort-button","Share"),damageHead=el("button","damage-col sort-button","Dmg");for(const b of [metricHead,shareHead,damageHead])b.type="button";head.append(el("span","rank","#"),el("span","name-head","Player"),damageHead,metricHead,shareHead);
  for(const [button,key] of [[metricHead,"metric"],[shareHead,"share"],[damageHead,"damage"]]){button.addEventListener("click",()=>{if(state.sortKey===key)state.descending=!state.descending;else{state.sortKey=key;state.descending=true;}render(root,state.lastView,state.lastPrefs,state.onPlayer,state.onAction);});}
  const list=el("div","meter-list"),empty=el("div","meter-empty","Waiting for damage on a tracked target");list.append(empty);
  const foot=el("div","meter-footer"),telemetry=el("div","footer-telemetry");
  telemetry.setAttribute("role","group");telemetry.setAttribute("aria-label","Network and frame rate");
  const fps=el("strong","fps"),ping=el("strong","ping");
  for(const [label,current] of [["Ping",ping],["FPS",fps]]){
   const item=el("span","telemetry-item");
   item.append(el("span","telemetry-label",label),current);
   telemetry.append(item);
  }
  const livePve=createLivePveStats();foot.append(livePve.root,telemetry);state.livePve=livePve;
  const scopeNote=el("div","meter-scope-note");scopeNote.hidden=true;state.scopeNote=scopeNote;const targetSelect=el("select","quick-history meter-target-select");targetSelect.setAttribute("aria-label","Lock tracked target");targetSelect.title="Choose a tracked target or follow automatically";targetSelect.addEventListener("pointerdown",e=>e.stopPropagation());targetSelect.addEventListener("change",()=>state.onAction?.("select-target",targetSelect.value));state.targetSelect=targetSelect;targetSelect.hidden=true;const content=el("div","meter-content"),inner=el("div","meter-content-inner");const frames=el("div","party-frames");frames.hidden=true;state.frames=frames;inner.append(hp,stats,pace,prediction,targetSelect,scopeNote,frames,head,list,foot);content.append(inner);
  Object.assign(state,{target,clock,total,attempt,history,historyControl,historyLabel,savedBanner,returnLive,hp,hpTrack,hpFill,hpText,hpNumbers,prediction,enrage,eta,status,margin,damageHead,telemetry,metricHead,shareHead,list,empty,foot,content,fps,ping});
  root.prepend(header,content);states.set(root,state);
  new ResizeObserver(()=>{
   if(!root.offsetWidth||!state.lastPrefs||root.classList.contains("is-standby"))return;
   const columns=MeterLogic.visibleColumns(root.offsetWidth,state.lastPrefs);
   if(columns.damage===root.classList.contains("hide-damage")){
    render(root,state.lastView,state.lastPrefs,state.onPlayer,state.onAction);
   }
  }).observe(root,{box:"border-box"});
  return state;
 }
 function createRow(state,r){
  const line=el(state.onPlayer?"button":"div","meter-row");if(state.onPlayer){line.type="button";line.addEventListener("pointerdown",e=>e.stopPropagation());line.addEventListener("dblclick",e=>e.stopPropagation());line.addEventListener("click",()=>state.onPlayer(entry.data));}
  const track=el("span","meter-track"),bar=el("span","meter-bar"),trail=el("span","meter-motion-trail"),flareMask=el("span","meter-motion-mask"),flare=el("span","meter-motion-flare");flareMask.append(flare);const edge=el("span","meter-elemental-edge");edge.setAttribute("aria-hidden","true");bar.append(edge);track.append(trail,bar,flareMask);const rank=el("span","rank"),player=el("span","player"),icon=el("span","class-icon"),name=el("span","name"),power=el("span","power"),metric=numberCell("metric"),share=el("span","share");const death=el("span","player-deaths");player.append(icon,name,power,death);const damage=numberCell("damage-col");line.append(track,rank,player,damage,metric,share);
  const entry={line,bar,edge,trail,flareMask,flare,rank,icon,name,power,death,metric,share,damage,job:null,data:r};return entry;
 }
 // The native bar owns geometry, direction, opacity and fill interpolation.
 // Shared by the actual owner and the theme swatches. Never fade the text itself.
 function stylePlate(line,p){
  if(!p?.auraPlate||!p.auraPlateOpacity){
   line.classList.remove("aura-plate");
   delete line.dataset.plate;
   delete line.dataset.plateMotion;
   line.style.removeProperty("--plate-alpha");
   line.style.removeProperty("--plate-accent");
   return;
  }
  line.classList.toggle("aura-plate",true);
  line.dataset.plate=p.auraPlateStyle;
  line.dataset.plateMotion=p.auraPlateMotion;
  line.style.setProperty("--plate-alpha",String(p.auraPlateOpacity/100));
  line.style.setProperty("--plate-accent",p.auraPlateTint==="custom"?p.auraPlateColor:
   p.auraPlateTint==="neutral"?"#dde5ee":"var(--glint)");
 }
 function syncAura(entry,row,p,active){
  const {line}=entry;
  const enabled=row.own===true&&!row.dead&&p.auraTheme!=="off"&&p.auraIntensity>0
   &&((p.auraPlate&&p.auraPlateOpacity>0)||p.auraTexture||p.auraFrame||p.auraParticles);
  if(!enabled){
   if(entry.aura){
    entry.aura.remove();
    entry.aura=null;
    entry.auraStyle=null;
    delete line.dataset.aura;
    stylePlate(line,null);
    line.classList.remove("aura-plate","aura-frame","aura-motion","aura-particles","aura-paint");
    line.style.removeProperty("--aura-strength");
    line.style.removeProperty("--aura-cycle");
   }
   return;
  }
  if(!entry.aura){
   const layer=el("span","aura-layer");
   layer.setAttribute("aria-hidden","true");
   layer.append(el("span","aura-art"),el("span","aura-light"),el("span","aura-sparks"));
   entry.bar.append(layer);
   entry.aura=layer;
  }
  line.classList.toggle("aura-motion",active&&p.auraSpeed>0);
  if(entry.auraStyle===p)return;
  entry.auraStyle=p;
  if(line.dataset.aura!==p.auraTheme)line.dataset.aura=p.auraTheme;
  stylePlate(line,p);
  line.classList.toggle("aura-frame",p.auraFrame);
  line.classList.toggle("aura-paint",p.auraTexture);
  line.classList.toggle("aura-particles",p.auraParticles);
  line.style.setProperty("--aura-strength",String(p.auraIntensity/100));
  line.style.setProperty("--aura-cycle",400/Math.max(1,p.auraSpeed)+"s");
 }
 function updateRow(entry,r,i,metric,leader,prefs,ctx){
  entry.data=r;entry.line.classList.toggle("own",r.own===true);entry.line.classList.toggle("dead",r.dead===true);entry.line.title=r.dead?"Dead · "+(r.deaths||0)+" deaths":(r.deaths||0)+" deaths";
  const job=MeterLogic.job(r.job);
  const key=Object.hasOwn(iconFiles,job)?job:"unknown";
  const visual=prefs.palette[key]??=MeterLogic.visualColor(key,prefs);if(entry.visual!==visual){entry.visual=visual;entry.line.style.setProperty("--job",visual);}if(job!==entry.job||entry.classArtwork!==prefs.classArtwork){entry.classArtwork=prefs.classArtwork;entry.line.style.setProperty("--class-hue",MeterLogic.color(job));entry.job=job;entry.icon.title=MeterLogic.displayJob(job)||"Unknown class";entry.icon.textContent=MeterLogic.displayJob(job).slice(0,1)||"?";
   const file=Object.hasOwn(iconFiles,job)?iconFiles[job]:null;
   const url=file&&classImage(file,prefs.classArtwork);
   entry.iconUrl=url;
   if(url&&!missing.has(url)){
    const img=el("img");img.alt=MeterLogic.displayJob(job)||job;img.decoding="async";
    img.onload=()=>{if(entry.iconUrl===url)entry.icon.replaceChildren(img)};
    img.onerror=()=>missing.add(url);
    img.src=url;
   }
  }
  if(entry.aura||r.own===true)syncAura(entry,r,prefs,ctx.auraActive);
  if(entry.aura||r.dead||!r.own||!ctx.active||prefs.ownHighlight==="off"||prefs.highlightAnimation!=="rank")entry.flash?.cancel();
  else if(entry.place!==undefined&&entry.place!==i&&r.own){
   entry.flash?.cancel();
   entry.flash=entry.line.animate([{outline:"2px solid var(--mark)",outlineOffset:"-2px"},{outline:"2px solid transparent",outlineOffset:"-2px"}],{duration:400});
  }
  if(entry.place!==i){entry.place=i;put(entry.rank,String(i+1));entry.rank.dataset.place=String(i+1);}
  entry.line.classList.toggle("long-name",(r.name||"").length>11);put(entry.name,r.name||"Unknown");
  put(entry.power,MeterLogic.compactPower(r.cp));
  if(Number.isFinite(r.cp))entry.power.title=Math.round(r.cp).toLocaleString("en-US")+" combat power";
  else entry.power.removeAttribute("title");
  const deaths=Number.isFinite(r.deaths)?Math.max(0,Math.floor(r.deaths)):null;
  put(entry.death,deaths===null||deaths===0?"":"· D-"+deaths);
  entry.death.classList.toggle("has-deaths",deaths>0);
  entry.death.title=deaths===null?"":deaths+" recorded deaths";

  updateNumber(entry.damage,r.damage,prefs.numberFormat,false,ctx.active&&motion(prefs));
  updateNumber(entry.metric,r[metric],prefs.numberFormat,prefs.rateSuffix&&metric==="dps",ctx.active&&motion(prefs));
  // Reuse the precise label and only reformat the five-second sample when it changes.
  const sample=ctx.live&&Number.isFinite(r.currentDps)?r.currentDps:null;
  if(entry.recentSample!==sample){
   entry.recentSample=sample;
   entry.recentTip=sample===null?"":"Last 5s · "+MeterLogic.format(sample,"full")+" DPS";
  }
  const tip=entry.recentTip,exact=entry.metric.fullLabel||"";
  const metricTip=tip&&exact?exact+" · "+tip:tip||exact;
  const nameTip=(r.name||"Unknown")+(ctx.nameTip&&tip?" · "+tip:"");
  if(entry.metric.title!==metricTip)entry.metric.title=metricTip;
  if(entry.name.title!==nameTip)entry.name.title=nameTip;
  put(entry.share,MeterLogic.percentage(r,metric,leader,prefs.percentBasis));
  entry.share.title=prefs.percentBasis==="leader"?"Percentage of highest "+(metric==="damage"?"damage":"average DPS"):"Share of tracked damage";
  const fill=MeterLogic.ratio(r,metric,leader,prefs.barBasis);
  if(entry.bar.style.getPropertyValue("--fill")!==String(fill))entry.bar.style.setProperty("--fill",String(fill));
  BarMotion.set(entry.bar,fill,{key:ctx.fight+":"+metric+":"+prefs.barBasis,enabled:ctx.fillMotion,duration:ctx.fillDuration,property:"--visual-fill"});
  const edgeActive=fill>0&&!r.dead;if(entry.edgeActive!==edgeActive){entry.edgeActive=edgeActive;entry.edge.hidden=!edgeActive;}rowEffects(entry,r,i,metric,prefs,ctx,fill);
 }
 const fonts={inter:'MeterInter,"Segoe UI Variable","Segoe UI",sans-serif',manrope:'MeterManrope,"Segoe UI Variable","Segoe UI",sans-serif',default:'"Segoe UI Variable","Segoe UI",system-ui,sans-serif',segoe:'"Segoe UI",sans-serif',arial:'Arial,sans-serif',bahnschrift:'Bahnschrift,"Segoe UI",sans-serif',trebuchet:'"Trebuchet MS",sans-serif',georgia:'Georgia,serif',verdana:'Verdana,sans-serif',tahoma:'Tahoma,sans-serif',consolas:'Consolas,monospace'};
 const layout=new WeakMap();
 // Share paint parameters between the real meter and the small gallery samples.
 function materialStyle(root,s){
  const speed=s.edgeSpeed*(s.effectSync?s.motionSpeed/100:1);
  const width=s.edgeWidth<0?({line:1,precision:3,glow:6}[s.barEdge]||24):Math.max(1,s.edgeWidth);
  const tint=s.edgeTint==="custom"?s.edgeColor:"";
  root.dataset.edgeTint=s.edgeTint;
  root.classList.toggle("balanced-material",s.effectBalance);
  root.classList.toggle("still-edge",!speed);
  root.classList.toggle("tinted-edge",s.edgeTint!=="auto");
  const vars={
   "--edge-tint":tint||"", "--tip-width":width+"px", "--tip-cycle":(180/Math.max(1,speed))+"s",
   "--grain-depth":s.materialDepth/100, "--mote-spacing":(36-s.edgeParticles*.25)+"px",
   "--motes":s.edgeParticles?1:0,"--v-edge-intensity":s.edgeIntensity/100,"--v-edge-opacity":s.edgeOpacity/100
  };
  for(const [k,v] of Object.entries(vars))root.style.setProperty(k,v);
 }
 function applyAppearance(root,prefs){
  const opacity=Number(prefs.opacity),overall=Number(prefs.overall),scale=Number(prefs.scale);
  const sig=[opacity,overall,scale,prefs.width,prefs.lock].join("/");
  if(layout.get(root)===sig)return Math.max(320,Math.min(640,Number(prefs.width)||398));
  layout.set(root,sig);
  root.style.setProperty("--alpha",String(Math.max(.1,Math.min(1,(Number.isFinite(opacity)?opacity:72)/100))));root.style.setProperty("--overall",String(Math.max(.2,Math.min(1,(Number.isFinite(overall)?overall:100)/100))));root.style.setProperty("--scale",String(Math.max(.65,Math.min(1.4,(Number.isFinite(scale)?scale:110)/100))));
  const width=Math.max(320,Math.min(640,Number(prefs.width)||398));
  root.style.setProperty("--width",width+"px");root.classList.toggle("narrow",width<=352);root.classList.toggle("is-locked",prefs.lock===true);
  return width;
 }
 function render(root,view,prefs={},onPlayer,onAction){
  const state=states.get(root)||init(root,onPlayer,onAction);state.onPlayer=onPlayer;state.onAction=onAction;state.lastView=view;state.lastPrefs=prefs;
  const width=applyAppearance(root,prefs);
  root.classList.toggle("strong-ink",prefs.inkContrast===true);
  root.classList.toggle("accessible-pace",prefs.accessiblePace===true);
  root.classList.toggle("tight-names",width<365);
  const nearby=view?.captureScope==="nearby",selfOnly=view?.captureScope==="self";
  const gap=prefs.historyView===true?"":MeterLogic.groupGap(view),quality=MeterLogic.coverage(view);
  const gapText=gap==="roster"?"Party roster not confirmed":gap?"Waiting for teammate hits":"";

  let scopeText=view?.truncated?"Partial capture · tracking limit reached":nearby?"Observed damage only":"";
  if(view&&!nearby&&!view.truncated&&(quality==="Limited"||quality==="Partial")){
   const reason=gapText|| (view.groupCoverage===false?"incomplete roster":quality==="Limited"?"skill details incomplete":view.unresolvedActors>0?"player identity pending":view.captureIncomplete?"unresolved damage lost":view.rosterConfirmed===false&&view.captureScope==="party"?"roster unconfirmed":"possible late start");
   scopeText=quality+" coverage · "+reason;
  }else if(gapText)scopeText=[scopeText,gapText].filter(Boolean).join(" · ");
  state.scopeNote.hidden=!scopeText;put(state.scopeNote,scopeText);
  state.scopeNote.title=gap==="roster"?"Party or Force roster missing. Open DPS Meter → Training Lab.":gap?"Only observed hits are shown; teammates may not have attacked this target yet.":scopeText;
  const trackedTargets=Array.isArray(view?.targets)?view.targets.slice(0,8):[],targetSignature=JSON.stringify(trackedTargets);state.targetSelect.hidden=!onAction||prefs.historyView===true||trackedTargets.length<2&&!view?.targetLocked;if(state.targetSelect.dataset.key!==targetSignature){state.targetSelect.dataset.key=targetSignature;state.targetSelect.replaceChildren(new Option("Follow target",""),...trackedTargets.map(t=>new Option((t.name||"Target")+" · "+t.id,String(t.id))));}state.targetSelect.value=view?.targetLocked?String(view.target):"";
  const columns=MeterLogic.visibleColumns(root.offsetWidth||width,prefs);
  // One sanitized appearance and at most ten class colors per root.
  let style=state.style;
  if(!style||MeterLogic.appearanceKeys.some(k=>state.tokens[k]!==prefs[k])){
   state.tokens=Object.fromEntries(MeterLogic.appearanceKeys.map(k=>[k,prefs[k]]));
   style=state.style={...MeterLogic.appearanceDefaults,...MeterLogic.appearance(prefs),palette:Object.create(null)};
  materialStyle(root,style);
  root.classList.toggle("themed-header",MeterLogic.themedHeader(style.headerStyle));
  const header=MeterLogic.headerPresentation(style);
  root.classList.toggle("hp-strip",header.strip);
  root.dataset.groupDpsSize=header.size;
  root.classList.toggle("custom-header-opacity",style.relayHeaderOpacity>=0);
  state.inlineHp=header.strip;
  // Move the same stat nodes only when the composition changes.
  const above=["minimal","portrait","silk","frost","eclipse","tide"].includes(style.headerStyle)&&style.showHeader!==false;
  if(above!==state.statsAbove){
   state.statsAbove=above;
   if(above)state.header.append(state.stats);else state.hp.after(state.stats);
  }
  for(const k of ["meterStyle","barShape","barDirection","barFill","ownHighlight","numberFormat","animation","rowStyle","deadStyle","barEdge","headerStyle","footerStyle","iconStyle","textShadow","highlightAnimation","panelShadow","barColorMode","cpPresentation"])if(root.dataset[k]!==style[k])root.dataset[k]=style[k];


 const rtl=style.barDirection==="right";
 const weights={normal:400,medium:500,semibold:600,bold:750},angles={horizontal:rtl?"270deg":"90deg",reverse:rtl?"90deg":"270deg",vertical:"180deg",diagonal:rtl?"225deg":"135deg"};
 const vars={"--bar-light":style.barIntensity===100?"none":"brightness(var(--v-intensity,1))","--v-panel-surface":style.panelSurfaceOpacity<0?"":style.panelSurfaceOpacity/100,"--v-relay-header":style.relayHeaderOpacity<0?"":style.relayHeaderOpacity/100,"--v-relay-hp-height":style.relayHpHeight+"px","--v-relay-hp-opacity":style.relayHpOpacity/100,"--v-relay-hp-color":style.relayHpColor,"--v-column-space":style.columnSpacing<0?"":style.columnSpacing+"px","--v-gauge-end":style.gaugeFade/100,"--v-track-color":style.trackColor,"--v-track-opacity":style.trackOpacity+"%","--v-nameColor":style.nameColor,"--v-ownNameColor":style.ownNameColor,"--v-dpsColor":style.dpsColor,"--v-cpColor":style.cpColor,"--v-shareColor":style.shareColor,"--v-clockColor":style.clockColor,"--v-totalColor":style.totalColor, "--v-font":style.fontFamily==="default"?"":fonts[style.fontFamily],"--v-number-font":style.numberFont==="default"?"":fonts[style.numberFont],"--v-weight":weights[style.fontWeight]||"","--v-num-weight":weights[style.numberWeight]||"","--v-name-size":style.nameSize/100,"--v-number-size":style.numberSize/100,"--v-small-size":style.smallSize/100,"--v-header-size":style.headerSize/100,"--v-letter":style.letterSpacing/100+"em","--v-text":style.textContrast/100,"--v-angle":angles[style.gradientDirection],"--v-intensity":style.barIntensity/100,"--v-texture":style.barTexture/100,"--v-sheen":style.barSheen/100,"--v-border":style.barBorder+"px","--v-bar-radius":style.barRadius<0?"":style.barRadius+"px","--v-row-opacity":style.rowOpacity/100,"--v-row-gap":style.rowGap<0?"":style.rowGap+"px","--v-row-radius":style.rowRadius<0?"":style.rowRadius+"px","--v-row-border":style.rowBorder+"px","--v-hover":style.hoverBrightness/100,"--v-highlight":style.highlightColor,"--v-highlight-strength":style.highlightStrength+"%","--v-panel":style.panelColor,"--v-panel-tint":style.panelTint+"%","--v-panel-radius":style.panelRadius<0?"":style.panelRadius+"px","--v-panel-border":style.panelBorder<0?"":style.panelBorder+"px","--v-panel-edge":style.panelBorderColor,"--v-accent":style.accentColor,"--v-accent-strength":style.accentStrength+"%","--v-darkness":Math.abs(style.backgroundDarkness-100)*2+"%","--v-dark-target":style.backgroundDarkness>100?"black":"#d7e0e8","--v-icon":style.iconSize/100,"--v-gradient-start":MeterLogic.visualColor("",style,style.gradientStart),"--v-gradient-end":MeterLogic.visualColor("",style,style.gradientEnd)};
 for(const [key,value] of Object.entries(vars))root.style.setProperty(key,String(value));root.classList.toggle("v-panel-radius",style.panelRadius>=0);root.classList.toggle("v-panel-border",style.panelBorder>=0);root.classList.toggle("v-row-gap",style.rowGap>=0);root.classList.toggle("v-custom-gradient",style.customGradient);root.classList.toggle("v-panel-tinted",style.panelTint>0);root.classList.toggle("v-protect",style.lowOpacityProtection);root.classList.toggle("v-typography",style.fontFamily!=="default"||style.numberFont!=="default"||style.fontWeight!=="original"||style.numberWeight!=="original"||style.nameSize!==100||style.numberSize!==100||style.smallSize!==100||style.headerSize!==100||style.letterSpacing!==0);root.classList.toggle("v-custom-font",style.fontFamily!=="default");root.classList.toggle("v-custom-number",style.numberFont!=="default");root.classList.toggle("v-custom-accent",style.accentColor!=="#dcc896"||style.accentStrength!==100);root.classList.toggle("v-dark-panel",style.backgroundDarkness!==100);root.classList.toggle("v-adjusted-text",style.textContrast!==100);root.classList.toggle("v-bar-border",style.barBorder>0);root.classList.toggle("v-bar-radius",style.barRadius>=0&&!["angle","bevel"].includes(style.barShape));
  root.classList.toggle("v-gauge-fade",style.gaugeFade<100);root.classList.toggle("v-custom-track",style.customTrack);root.classList.toggle("v-text-palette",style.customTextColors);
  root.classList.toggle("custom-edge",style.panelBorderColor!=="#68778a");
  root.classList.toggle("custom-mark",style.highlightColor!=="#e5c48e"||style.highlightStrength!==65);
  root.classList.toggle("wide-type",style.numberSize>105||style.smallSize>105||style.letterSpacing>3||style.numberFont==="consolas");
  root.classList.toggle("v-column-spacing",style.columnSpacing>=0);
  root.classList.toggle("v-row-border",style.rowBorder>0);
  root.classList.toggle("v-row-radius",style.rowRadius>=0);
  root.classList.toggle("v-row-opacity",style.rowOpacity!==100);
  root.classList.toggle("v-hover",style.hoverBrightness!==100);
  root.classList.toggle("v-numbers",style.numberWeight!=="original");
  root.classList.toggle("v-custom-size",style.numberSize!==100);
  root.style.setProperty("--mark-alpha",String(style.highlightStrength/100));
  root.style.setProperty("--bar-side",rtl?"2px":"-2px");
  root.style.setProperty("--bar-axis",rtl?"270deg":"90deg");
 root.classList.toggle("hide-header",style.showHeader===false);
  root.classList.toggle("hide-column-labels",style.showColumnLabels===false);

  root.style.setProperty("--custom-row",style.rowHeight?style.rowHeight+"px":"");
  root.style.setProperty("--bar-opacity",style.barOpacity<0?"calc(var(--alpha)*.84)":String(style.barOpacity/100));
  const duration=style.motionBar==="off"?0:time(style.animation==="gentle"?600:style.animation==="instant"?0:350,style);
  root.style.setProperty("--bar-duration",duration+"ms");
  }
  root.classList.toggle("has-actions",!!onAction);
  root.classList.toggle("compact",prefs.compact!==false);root.classList.toggle("hide-cp",prefs.cp===false);root.classList.toggle("hide-share",prefs.share===false);const hidden=document.hidden||!root.getClientRects().length;
   root.classList.toggle("no-motion",!motion(prefs)||!MeterLogic.motionAllowed(style,view,hidden));
   root.classList.toggle("smooth-fill",motion(prefs)&&MeterLogic.fillMotionAllowed(style,view,hidden||root.classList.contains("collapsed")||prefs.historyView===true));
  // Dynamic Aura has its own speed control. Keep it animated in live combat even
  // when ordinary DPS-row motion is disabled by the global performance guard.
  // The stylesheet still honours the OS reduced-motion accessibility setting.
  const auraActive=!document.hidden&&!!root.getClientRects().length&&!root.classList.contains("collapsed")&&prefs.historyView!==true&&!!view&&!view.retained;
  const sample=!!prefs.previewControls&&!onAction;
  state.historyControl.inert=sample;
  root.classList.toggle("sample-controls",sample);
  state.sampleTracking.parentElement.inert=sample;
  state.sampleTracking.hidden=!sample||prefs.quickTracking===false;
  if(prefs.lock||!onAction)state.closeMenu();
  const historical=prefs.historyView===true;
  const liveGauge=motion(style)&&MeterLogic.basicMotionAllowed(style,view,hidden||root.classList.contains("collapsed")||historical);
  const fillMotion=root.classList.contains("smooth-fill")&&liveGauge;
  const fillDuration=time(style.animation==="gentle"?480:300,style),gaugeDuration=Math.min(320,time(240,style));
  const gaugeKey=String(view?.id??"")+":"+String(view?.target??view?.npc??"")+":"+String(view?.mapId??"");
  const group=!historical&&prefs.showParty!==false&&style.showHeader!==false?MeterLogic.groupPace(view,prefs.enrageDurations):null;
  root.classList.toggle("low-panel",prefs.opacity<45&&style.lowOpacityProtection);
  const raid=!!group&&group.active;root.classList.toggle("raid-focus",raid);
  const inCombat=!!view&&!view.idle&&!view.ended&&!view.retained&&!historical;
  const partial=group?.partial||view?.observedOnly||view?.captureScope==="party"&&view?.rosterConfirmed===false||view?.truncated||view?.captureIncomplete||view?.unresolvedActors>0||view?.groupCoverage===false||!!gap;
  const label=selfOnly?"Personal DPS":nearby||partial?"Observed DPS":group?.label||(view?.groupSize>4?"Force DPS":"Party DPS");
  const elapsed=view?.duration??view?.elapsed;
  const average=group?.average??view?.partyAverageDps??(Number.isFinite(view?.total)&&elapsed>0?view.total*1000/elapsed:null);
  const recent=group?group.current:view?.partyCurrentDps;
  put(state.paceLabel,label);
  put(state.paceValue,Number.isFinite(average)?MeterLogic.fmt(average):"—");
  state.averageCell.title=[Number.isFinite(average)?"Encounter average · "+MeterLogic.format(average,"full")+" DPS":"Average unavailable",
   inCombat&&Number.isFinite(recent)?"Last 5s · "+MeterLogic.format(recent,"full")+" DPS":"",
   group?.partial?"Observed players · "+group.coverage:""].filter(Boolean).join("\n");
  if(group){
   const predictive=prefs.showPrediction!==false;
   const key=String(view?.id??"")+":"+String(view?.target??view?.npc??"");
   const valid=predictive?group:{...group,tone:"unknown",required:null};
   state.stablePace=MeterLogic.stablePace(state.stablePace,valid,key,view?.elapsed??view?.duration);
   const tone=state.stablePace.tone,required=predictive&&Number.isFinite(group.required);
   const pending=!!state.stablePace.pending;
   const status=group.partial?(group.active?"Partial capture":"Partial avg"):!group.active?"Final avg":!predictive?"":required?(pending?"Reassessing pace":({bad:"Behind",warn:"Near",good:"Ahead"})[tone]||"Sampling"):group.tone==="bad"?"Enraged":group.status||"Pace unavailable";
   put(state.paceRequired,required?MeterLogic.fmt(group.required)+"/s":"—");
   put(state.paceStatus,status);
   put(state.paceNeed,required&&Number.isFinite(group.ratio)&&!pending?(group.ratio>=1?"+":"−")+Math.round(Math.abs(group.ratio-1)*100)+"% recent pace":"");
   state.pace.hidden=!group.active||!predictive||group.partial||(!required&&!["Enraged","HP stale","Late start","Sampling"].includes(status));
   state.paceRequiredLabel.hidden=state.paceRequired.hidden=!required;
   state.paceStatus.hidden=!status;state.paceNeed.hidden=!required||pending;
   // The status reflects the last stable comparison while the next sample settles.
   state.paceStatus.dataset.quality=tone;
   state.pace.title=group.reason+(Number.isFinite(group.paceRate)?" · Recent pace "+MeterLogic.fmt(group.paceRate)+"/s":"");
  }else{state.pace.hidden=true;state.stablePace=null;}
  root.classList.add("hide-now");root.classList.toggle("hide-damage",!columns.damage);root.classList.toggle("hide-party",prefs.showParty===false);root.classList.toggle("hide-performance",prefs.showPerformance===false);const metric=prefs.metric==="damage"?"damage":"dps";if(state.metric!==null&&state.metric!==metric){state.sortKey="metric";state.descending=true;}state.sortKey??="metric";if(state.sortKey==="damage"&&root.classList.contains("hide-damage")||state.sortKey==="share"&&prefs.share===false)state.sortKey="metric";const key=state.sortKey==="metric"||state.sortKey==="share"&&style.percentBasis==="leader"?metric:state.sortKey;
  if(root.dataset.metric!==metric)root.dataset.metric=metric;
  const all=MeterLogic.rows(view),leader=all.reduce((max,r)=>Math.max(max,Number.isFinite(r[metric])?r[metric]:0),0);const ranked=all.sort((a,b)=>(b[key]||0)-(a[key]||0)||a.id-b.id),places=new Map(ranked.map((r,i)=>[r.id,i]));const filtered=MeterLogic.filtered(ranked,prefs.playerFilter);const rows=state.descending?filtered:filtered.slice().sort((a,b)=>(a[key]||0)-(b[key]||0)||places.get(a.id)-places.get(b.id));
  root.classList.toggle("historical",historical);
  const frames=!historical&&!view?.idle&&!view?.ended&&Array.isArray(view?.partyFrames)?view.partyFrames.slice(0,32):[];state.frames.hidden=!frames.length;
  const frameSig=JSON.stringify([frames,liveGauge,gaugeKey]);if(state.frameSig!==frameSig){state.frameSig=frameSig;
   state.frameRows??=[];while(state.frameRows.length>frames.length)state.frameRows.pop().node.remove();
   frames.forEach((f,i)=>{let n=state.frameRows[i];if(!n){const node=el("div","party-frame"),name=el("span","frame-name"),bar=el("span","frame-bar"),fill=el("span","frame-fill"),value=el("strong","frame-value");bar.append(fill);node.append(name,value,bar);state.frames.append(node);n={node,name,fill,value};state.frameRows.push(n);}
    const known=Number.isFinite(f.hp)&&f.hp>=0,max=known&&Number.isFinite(f.max)&&f.max>0&&f.hp<=f.max,pct=max?100*f.hp/f.max:null;
    n.node.dataset.state=!known?"unknown":f.hp===0?"dead":pct!==null&&pct<30?"low":"observed";n.node.style.setProperty("--frame-job",MeterLogic.color(f.job));put(n.name,f.name||"Unknown member");n.name.title=f.name||"Unknown member";BarMotion.set(n.fill,(pct??0)/100,{key:gaugeKey+":"+String(f.id??f.entity??f.name),enabled:liveGauge&&pct!==null&&pct>0,duration:gaugeDuration});put(n.value,!known?"Unknown":f.hp===0?"Dead":pct===null?MeterLogic.fmt(f.hp)+" HP":Math.round(pct)+"%");
   });
  }
  const target=MeterLogic.encounterLabel(view,"Waiting for combat");
  const partyCount=view?.partySize?ranked.length+"/"+view.partySize:ranked.length;
  put(state.target,target);
  state.target.title=[target,view?partyCount+" players":"",gapText].filter(Boolean).join(" · ");
  put(state.attempt,Number.isFinite(view?.attempt)&&!view.dummy?"Try "+view.attempt:"");
  state.attempt.hidden=!state.attempt.textContent;
  const left=historical?null:MeterLogic.trialRemaining(view);
  put(state.timeLabel,left==null?"Duration":"Remaining");
  put(state.clock,left==null?MeterLogic.elapsed(view?.elapsed??view?.duration):"↓ "+MeterLogic.elapsed(left*1000));
  state.clock.classList.toggle("trial-ending",left!=null&&left<=10);
  state.clock.title=(left==null?"Encounter duration":"Trial remaining · "+MeterLogic.elapsed(view.elapsed)+" elapsed")+" · "+quality+" coverage";
  const totalLabel=MeterLogic.format(view?.total,style.numberFormat);
  put(state.total,style.numberFormat==="full"&&totalLabel.length>8&&width<540?MeterLogic.fmt(view?.total):totalLabel);
  state.total.title=Number.isFinite(view?.total)?Math.round(view.total).toLocaleString("en-US")+" total damage":"";

  const choices=Array.isArray(prefs.quickHistory)?prefs.quickHistory:[];
  const selectedHistory=prefs.historyId||"";
  const historySig=JSON.stringify([selectedHistory,choices.map(x=>[x.id,x.targetName,x.ownDps])]);
  if(state.historySig!==historySig){
   state.historySig=historySig;
   const options=[el("option","","Live")];
   options[0].value="";
   for(const item of choices){
    const option=el("option","",MeterLogic.encounterLabel(item,"Fight")+" · "+MeterLogic.fmt(item.ownDps));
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
  put(state.historyLabel,historical?"History":view?.idle||view?.ended||view?.retained?"Final":"Live");
  state.history.title=historical?"Viewing a saved fight. Select Live to return.":"Quick encounter history (last ten)";
  state.historyControl.hidden=!state.onAction&&!sample;
  state.history.disabled=sample||prefs.lock||(!choices.length&&!selectedHistory);
  state.reset.hidden=historical||!inCombat;
  state.switchMetric.hidden=historical;
  const showReturn=historical&&style.showHeader===false&&!!state.onAction;
  state.standbyAction=!!(view?.idle&&prefs.canShowStandby&&!historical&&state.onAction&&!prefs.lock);
  state.savedBanner.hidden=!showReturn&&!state.standbyAction;
  if(!state.savedBanner.hidden){
   put(state.savedBanner.firstElementChild,showReturn?"Saved fight":scopeText);
   if(!showReturn)state.scopeNote.hidden=true;
   put(state.returnLive,showReturn?"Return to live":"Show standby");
  }
  state.returnLive.disabled=prefs.lock===true;
  root.classList.toggle("has-history-return",showReturn||state.standbyAction);

  const hpKey=view?.id!=null?String(view.id)+":"+String(view.target??""):(view?.target!=null?String(view.target):null);
  if(state.hpKey!==hpKey){state.hpKey=hpKey;state.lastHp=null;}
  const validHp=Number.isFinite(view?.hpPercent)&&view.hpPercent>=0&&view.hpPercent<=100;
  if(validHp){
   const knownAmounts=Number.isFinite(view.hpCurrent)&&Number.isFinite(view.hpMax)&&view.hpMax>0&&view.hpCurrent>=0&&view.hpCurrent<=view.hpMax;
   state.lastHp={percent:view.hpPercent,current:knownAmounts?view.hpCurrent:null,max:knownAmounts?view.hpMax:null,numbers:knownAmounts?"HP "+MeterLogic.fmt(view.hpCurrent)+" / "+MeterLogic.fmt(view.hpMax):"HP"};
  }
  const hp=validHp||hpKey!==null?state.lastHp:null;
  const stale=hp!==null&&(!validHp||view?.hpStale===true);
  const outcome=view?.outcome==="timed"?"Trial complete":view?.outcome==="kill"?"Cleared":view?.outcome==="wipe"?"Wipe":"";
  const showPrediction=prefs.showPrediction!==false&&!historical&&!outcome&&!view?.ended&&!view?.idle;
  const prediction=showPrediction?MeterLogic.enrage(view,prefs.enrageDurations):null;
  const eta=showPrediction&&MeterLogic.predictionReady(view)&&hp&&!stale&&Number.isFinite(view?.killEta)?view.killEta:null;
  const margin=eta!==null?prediction?.margin:null;
  const raidTimers=raid&&!!prediction;state.etaCell.hidden=!raidTimers;put(state.etaCell,raidTimers?"ETA "+(eta===null?"—":MeterLogic.elapsed(eta)):"");

  state.hp.hidden=hp===null&&!outcome;
  state.hpTrack.hidden=state.hpNumbers.hidden=state.hpText.hidden=hp===null;
  state.hp.toggleAttribute("data-stale",stale);
  BarMotion.set(state.hpFill,(hp?.percent??0)/100,{key:hpKey+":"+!!hp+":"+stale,enabled:liveGauge&&!stale&&!!hp&&hp.percent>0,duration:gaugeDuration,property:"transform"});
  const indicators=historical||stale||!hp?{pace:null,stagger:null}:MeterLogic.bossIndicators(view,prefs.enrageDurations,prefs.showPrediction!==false);
  state.paceMarker.hidden=indicators.pace===null;
  BarMotion.set(state.paceMarker,(indicators.pace??0)/100,{key:hpKey+":"+(indicators.pace!==null),enabled:liveGauge&&indicators.pace!==null,duration:gaugeDuration,property:"--pace-position"});
  if(indicators.pace!==null){state.paceMarker.title="Target HP to finish before enrage: "+indicators.pace.toFixed(1)+"% · linear benchmark";}
  state.stagger.hidden=indicators.stagger===null;
  BarMotion.set(state.staggerFill,(indicators.stagger??0)/100,{key:hpKey+":"+(indicators.stagger!==null),enabled:liveGauge&&indicators.stagger!==null&&indicators.stagger>0,duration:gaugeDuration,property:"transform"});
  if(indicators.stagger!==null){put(state.staggerValue,indicators.stagger.toFixed(1)+"%");state.stagger.dataset.full=String(indicators.stagger===100);state.stagger.setAttribute("aria-label","Last observed boss stagger progress "+indicators.stagger.toFixed(1)+"%");}
  const hpFull=hp&&Number.isFinite(hp.current)&&Number.isFinite(hp.max)?"HP "+MeterLogic.format(hp.current,"full")+" / "+MeterLogic.format(hp.max,"full"):"";
  const hpDisplay=state.inlineHp&&hpFull&&width>=350&&hpFull.length<=35?hpFull:hp?.numbers??"";
  put(state.hpNumbers,hpDisplay);state.hpNumbers.title=hpFull||hpDisplay;
  put(state.hpText,hp===null?"":(stale?"Last seen · ":"")+hp.percent.toFixed(1)+"%");
  state.eta.hidden=eta===null||raidTimers;
  put(state.eta,eta===null||raidTimers?"":"ETA "+MeterLogic.elapsed(eta));
  state.status.hidden=!outcome;
  state.status.dataset.outcome=view?.outcome||"";
  put(state.status,outcome);
  state.prediction.hidden=!prediction;
  put(state.enrage,prediction?"Enrage "+MeterLogic.elapsed(prediction.remaining):"");
  put(state.margin,Number.isFinite(margin)?(margin>=0?"+":"−")+MeterLogic.elapsed(Math.abs(margin))+" margin":raidTimers?"Margin —":"");
  state.enrage.dataset.urgency=prediction&&prediction.remaining<=15000?"critical":prediction&&prediction.remaining<=60000?"soon":"normal";
  state.margin.dataset.quality=Number.isFinite(margin)?margin>=0?"good":"bad":"unknown";
  for(const [btn,k,label] of [[state.metricHead,"metric",metric==="damage"?"Damage":"Avg DPS"],[state.shareHead,"share",style.percentBasis==="leader"?"Lead %":"Share"],[state.damageHead,"damage","Dmg"]]){put(btn,label);btn.dataset.sort=state.sortKey===k?(state.descending?"descending":"ascending"):"none";btn.setAttribute("aria-label","Sort by "+label+(state.sortKey===k?(state.descending?", descending":", ascending"):""));}
  const order=rows.map(r=>r.id).join(","),changed=order!==state.order,active=!root.classList.contains("no-motion")&&!root.classList.contains("collapsed")&&!historical&&!!view&&!view.retained;const ctx={live:inCombat,nameTip:prefs.showNow,active,auraActive,fillMotion,fillDuration,fight:gaugeKey,budget:8};const animate=motion(prefs)&&MeterLogic.rankMotionAllowed(style,view,hidden||root.classList.contains("collapsed")||historical);
 const old=new Map();if(changed&&animate)for(const [id,e] of state.rows)old.set(id,e.line.getBoundingClientRect().top);
 if(changed||!animate){for(const ghost of state.ghosts){for(const animation of ghost.getAnimations())animation.cancel();ghost.remove();}state.ghosts.clear();}
 const ids=new Set(rows.map(r=>r.id));for(const [id,e] of state.rows)if(!ids.has(id)){
  e.anim?.cancel();e.rankAnim?.cancel();BarMotion.finishWithin(e.line);
  if(active&&style.motionEntry!=="off"&&state.ghosts.size<8){const y=e.line.offsetTop;e.line.classList.add("is-exiting");e.line.style.top=y+"px";e.line.setAttribute("aria-hidden","true");e.line.tabIndex=-1;state.ghosts.add(e.line);const a=e.line.animate(entryFrames(style.motionEntry,true),{duration:time(style.animation==="gentle"?300:150,style),easing:"ease-out",fill:"forwards"});a.onfinish=()=>{e.line.remove();state.ghosts.delete(e.line);};}else e.line.remove();state.rows.delete(id);}
 rows.forEach(r=>{let e=state.rows.get(r.id);if(!e){e=createRow(state,r);state.rows.set(r.id,e);state.list.append(e.line);if(active&&style.motionEntry!=="off")e.anim=e.line.animate(entryFrames(style.motionEntry),{duration:time(style.animation==="gentle"?380:190,style),easing:"ease-out"});}updateRow(e,r,places.get(r.id),metric,leader,style,ctx);});
 if(changed){
  reorderRows(state.list,rows.map(r=>state.rows.get(r.id).line));
  state.order=order;
  if(animate){
   const zoom=parseFloat(getComputedStyle(root).zoom)||1,existing=rows.filter(r=>old.has(r.id)).map(r=>[r,state.rows.get(r.id)]);
   // Read the current visual positions before canceling, then batch layout reads.
   // A second rank change during a slide starts exactly where the first left off.
   for(const [,e] of existing){e.anim?.cancel();e.anim=null;e.rankAnim?.cancel();e.rankAnim=null;}
   const offsets=existing.map(([r,e])=>[e,(old.get(r.id)-e.line.getBoundingClientRect().top)/zoom]);
   for(const [e,dy] of offsets)if(Math.abs(dy)>.5)e.rankAnim=e.line.animate(style.motionRank==="fade"&&!e.aura?[{opacity:.4},{opacity:1}]:[{transform:"translateY("+dy+"px)"},{transform:"none"}],{duration:time(style.animation==="gentle"?560:280,style),easing:style.motionRank==="spring"?"cubic-bezier(.2,.85,.3,1.18)":"cubic-bezier(.2,.7,.2,1)"});
  }
 }
 if(!active||!animate)for(const e of state.rows.values()){
  if(!active&&e.anim){e.anim.cancel();e.anim=null;}
  if(!animate&&e.rankAnim){e.rankAnim.cancel();e.rankAnim=null;}
 }state.empty.hidden=rows.length>0;
 if(!rows.length)put(state.empty,view&&prefs.playerFilter==="mine"?"No identified damage from your character":view?.unresolvedActors>0?"Waiting for player identities":"Waiting for damage on a tracked target");
 if(state.metric!==null&&state.metric!==metric&&active&&animate){state.metricAnim?.cancel();state.metricAnim=state.list.animate([{opacity:.65},{opacity:1}],{duration:style.animation==="gentle"?360:180,easing:"ease-out"});}if(!active||!animate)state.metricAnim?.cancel();state.metric=metric;
  const hpNow=hp?.percent,previous=state.motionHeader;state.motionHeader={fight:ctx.fight,hp:hpNow,outcome:view?.outcome,best:view?.personalBest};if(active&&style.motionIntensity>0&&previous?.fight===ctx.fight){const low=Number.isFinite(previous.hp)&&previous.hp>25&&Number.isFinite(hpNow)&&hpNow<=25&&hpNow>0&&!stale,ended=view?.outcome!==previous.outcome&&["kill","wipe"].includes(view?.outcome),best=view?.personalBest===true&&!previous.best;if((style.motionBoss&&(low||ended))||(style.motionBest&&best)){const color=best||view?.outcome==="kill"?"#f0ce89":view?.outcome==="wipe"?"#a0aab8":"#ef8888";effect(state.hp,[{outline:"2px solid "+color,outlineOffset:"-2px"},{outline:"2px solid transparent",outlineOffset:"-2px"}],650,style);}}else if(!active)state.hp.effect?.cancel();
  updateFooterTelemetry(state,view,prefs,historical);
  const statsVisible=!historical&&updateLivePveStats(state.livePve,view?.livePveStats,prefs,"meter");
  if(historical)state.livePve.root.hidden=true;
  root.classList.toggle("has-live-pve",statsVisible);
  state.foot.title=view?.truncated?"Partial data: actor limit reached":MeterLogic.rows(view).some(r=>r.omitted>0)?"Partial skill breakdown: skill limit reached":"";
 }
 function resize(root,width){
  layout.delete(root);
  root.style.setProperty("--width",width+"px");
  root.classList.toggle("narrow",width<=352);root.classList.toggle("tight-names",width<365);
  const state=states.get(root);
  if(state?.lastPrefs&&!root.classList.contains("is-standby"))state.lastPrefs={...state.lastPrefs,width};
 }
 function collapse(root,value){root.classList.toggle("collapsed",value);const s=states.get(root);if(s){if(value)BarMotion.finishWithin(s.content);s.content.inert=value;s.content.setAttribute("aria-hidden",String(value));s.closeMenu();}}
 return {fonts,render,el,materialStyle,stylePlate,collapse,resize,applyAppearance,updateTelemetry,createLivePveStats,updateLivePveStats,action,iconFiles,classImage};
})();
const MeterDetails=(()=>{
 const E=MeterRender.el,fmt=MeterLogic.fmt,rate=x=>Number.isFinite(x)?x.toFixed(1)+"%":"—",num=x=>Number.isFinite(x)?Math.round(x).toLocaleString("en-US"):"—";
 const put=(n,v)=>{v=String(v);if(n.textContent!==v)n.textContent=v;},states=new WeakMap();
 const colors=["#dbc18a","#85a9c0","#a696cb","#78b3a0","#ce9179","#94a1b2"];
 const key=s=>String(s.code??s.name)+":"+Number(!!s.dot),share=(s,r)=>r.damage>0&&Number.isFinite(s.damage)?100*s.damage/r.damage:null;
 const hit=s=>!s.dot&&Number.isFinite(s.hits)&&Number.isFinite(s.misses)&&Number.isFinite(s.resists)&&s.hits+s.misses+s.resists>0?100*s.hits/(s.hits+s.misses+s.resists):null,crit=s=>Number.isFinite(s.crits)&&s.hits>0?100*s.crits/s.hits:null;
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
 const delta=x=>Number.isFinite(x)?(x>=.05?"+":x<=-.05?"−":"")+Math.abs(x).toFixed(1)+" pp":"—";
 const label=s=>(s.name||String(s.code))+(s.dot?" · DoT":"");
 function headline(parent,title){
  const el=E("div","detail-number"),caption=E("span","",title),value=E("strong",""),note=E("small","");
  el.append(caption,value,note);parent.append(el);return {el,caption,value,note};
 }
 function mode(st,value){
  st.mode=value;st.root.dataset.skillMode=value;st.accuracyNote.hidden=value!=="hit";if(value==="crit"||value==="hit")st.hitDetails.open=true;
  for(const tab of st.tabs)tab.setAttribute("aria-pressed",String(tab.dataset.mode===value));
  const labels={damage:["Skill","Crit","Damage","Share"],crit:["Skill","Crits / hits","Crit","Impact"],hit:["Skill","Hit rate","Miss","Resist"]}[value];
  st.columns.replaceChildren(...labels.map(text=>E("span","",text)));
  st.guide.hidden=value==="damage";
  put(st.guide,value==="crit"?"Impact = overall crit minus crit without this skill, in percentage points (pp).":"Direct attempts exclude periodic ticks. Blocks and parries can still land.");
 }
 function buildSummary(st,root){
  const numbers=E("div","detail-numbers");
  st.damage=headline(numbers,"Avg DPS");st.damage.el.title="Total observed damage divided by encounter duration, not a recent burst.";st.crit=headline(numbers,"Direct crit");st.hit=headline(numbers,"Hit rate");st.accuracyNote=E("p","analysis-note");
  st.hit.el.title="Direct hits divided by direct hits, misses and resists when decoded. Older data uses all events. This is separate from the Accuracy Bonus on your character sheet.";
  st.crit.el.title="Direct crit excludes periodic damage. Older records without direct hit flags show all-hit crit.";
  root.append(numbers);
  st.rank=E("div","analysis-rank");st.heals=E("span","detail-heals");st.record=E("span","");st.rank.append(st.record,st.heals);root.append(st.rank);
  const defense=E("div","detail-defense");
  st.defense=["Misses","Resists","Parries","Shield blocks"].map(text=>metric(defense,text));
  defense.title="Parry and shield block are observed flags on direct damage. They can overlap. Zero-damage blocks are unavailable.";
  const advanced=E("details","analysis-effect ux-stat-details");advanced.append(E("summary","","More hit statistics"));advanced.append(defense,st.accuracyNote);root.append(advanced);st.hitDetails=advanced;
  st.sheet=E("div","detail-sheet");
  st.accuracy=E("strong","");st.critical=E("strong","");
  st.accuracyLabel=E("span","","Avg PvE Accuracy");st.criticalLabel=E("span","","Avg Critical Hit");st.sheet.append(st.accuracyLabel,st.accuracy,st.criticalLabel,st.critical);advanced.append(st.sheet);
  const box=E("section","detail-drivers"),head=E("div","driver-title");
  st.driverLabel=E("strong","","Crit drivers");st.sample=E("span","");head.append(st.driverLabel,st.sample);box.append(head);
  st.drivers=["Raises","Lowers"].map((name,i)=>{
   const line=E("div","driver-line"),tag=E("span","driver-tag",name),skill=E("span","driver-skill"),count=E("span","driver-count"),impact=E("strong","driver-impact");
   line.dataset.dir=i?"down":"up";line.append(tag,skill,count,impact);box.append(line);
   return {line,skill,count,impact};
  });
  st.explanation=E("small","driver-note");box.append(st.explanation);advanced.append(box);
  const glossary=E("details","analysis-effect metric-help");
  glossary.append(E("summary","","How to read these numbers"));
  const definitions=[
   ["Avg DPS","Total observed damage divided by encounter seconds. Now uses a rolling five-second window."],
   ["Direct crit","Critical direct hits divided by landed direct hits. All-hit crit also counts periodic ticks."],
   ["Hit rate","Landed hits divided by hits, misses and resists. Older records can include periodic ticks. A block or parry can still deal damage."],
   ["Crit impact","The change in percentage points (pp) when a skill is included. This describes the sample, not a class target."],
   ["Damage share","A player’s share of tracked damage. Skill shares use that player’s total."],
   ["Healing","Observed healing and healing per second (HPS) may include overhealing. Effective healing is unavailable."],
   ["Flags","Double, multi-hit, perfect and positional effects can overlap. They are not separate attacks to add together."],
   ["Missing values","A dash means unavailable. Only recorded samples are shown. A partial fight can omit players or skills."]
  ];
  for(const [term,description] of definitions){const line=E("p","analysis-note");line.append(E("strong","",term+" · "),document.createTextNode(description));glossary.append(line);}
  st.glossary=glossary;
 }
 function updateSummary(st,r,v){
  const {flags,all,crit,direct,crits,partial,up,down}=st.analysis;
  const status=v.detailStatus||(v.ended||v.idle||v.retained?"Final":"Live");
  put(st.status,status);st.status.dataset.state=status;
  st.status.title=status==="Waiting"?"Showing the last sample until this player returns":status==="Live"?"Following this player through combat":"Recorded encounter";
  put(st.damage.value,num(r.dps));put(st.damage.note,fmt(r.damage)+" damage");
  st.damage.value.title=num(r.damage)+" total damage";
  put(st.crit.caption,flags?"Direct crit":"All-hit crit");
  put(st.crit.value,rate(crit));put(st.crit.note,crit==null?"No sample":num(crits)+" / "+num(direct)+" landed hits");
  const directKnown=st.analysis.attempts!=null;
  const landed=directKnown?direct:all.hits,attempts=directKnown?st.analysis.attempts:all.hits+all.misses+all.resists;
  const accuracy=directKnown?st.analysis.directHit:all.hit;
  put(st.hit.caption,directKnown?"Direct hit rate (Accuracy)":"Event hit rate");
  put(st.hit.value,rate(accuracy));put(st.hit.note,accuracy==null?"Unavailable":num(landed)+" landed / "+num(attempts)+" attempts");
  put(st.accuracyNote,"All events · Hit "+rate(all.hit)+" · Crit "+rate(all.crit)+(flags?" · Periodic crit "+rate(st.analysis.periodicCrit)+" ("+num(st.analysis.periodic)+" ticks) · Direct miss "+rate(st.analysis.missRate)+" · Resist "+rate(st.analysis.resistRate):" · Direct split unavailable"));
  const ranked=MeterLogic.rows(v).sort((a,b)=>b.damage-a.damage),rank=ranked.findIndex(x=>x.id===r.id);
  put(st.record,[MeterLogic.coverage(v)+" coverage",rank>=0&&!v.truncated?"#"+(rank+1):null,v.truncated?"Partial":null,Number.isFinite(r.share)?rate(r.share)+(v.captureScope==="nearby"?" observed":" share"):null,
   MeterLogic.elapsed(v.duration),Number.isFinite(r.deaths)?num(r.deaths)+(r.deaths===1?" death":" deaths"):null].filter(Boolean).join("  ·  "));
  st.heals.hidden=!(r.healing>0);put(st.heals,fmt(r.hps)+" observed HPS");st.heals.title="Observed healing may include overheal; not verified effective healing.";
  [r.misses,r.resists,flags?r.effectsV1[9]:null,flags?r.effectsV1[8]:null].forEach((value,i)=>{
   put(st.defense[i],num(value));st.defense[i].classList.toggle("has-events",value>0);
  });
  const small=direct<100;
  put(st.sample,partial?"Partial details":small?"Small sample · "+num(direct)+" hits":num(direct)+(flags?" direct hits":" hits"));
  [up,down].forEach((item,i)=>{
   const o=st.drivers[i];o.line.hidden=!item;
   if(!item)return;
   put(o.skill,label(item.s));put(o.count,num(item.k)+"/"+num(item.n)+" · "+rate(item.rate));
   put(o.impact,delta(item.impact));o.line.title=label(item.s)+" · Without this skill "+rate(item.without)+" · "+delta(item.impact);
  });
  let note=flags?"Impact is the change in percentage points (pp) versus other skills.":"All recorded hits included. Direct hit flags unavailable.";
  if(up&&flags)note="Without "+label(up.s)+", direct crit is "+rate(up.without)+".";
  if(up?.rate===100&&flags)note+=" Observed sample only.";
  if([up,down].some(x=>x&&(x.n<10||direct-x.n<10)))note="Few hits in one group. These differences may change quickly.";
  if(!up&&!down)note=partial?"Waiting for a complete skill breakdown.":!direct?"No qualifying hits yet.":"No measurable difference yet. Compare two or more skills.";
  if(r.skillDetailsIncluded===false)note="Waiting for the next skill sample.";
  if(r.partialSkills)note="Showing the last saved skill sample. Impact unavailable.";
  if(status==="Waiting")note="Last reading shown. Waiting for this player to resume combat.";
  put(st.explanation,note);
 }
 function init(root){
  root.classList.add("player-report");
  root.replaceChildren();const st={root,standalone:root.classList.contains("detail-window"),rows:new Map(),segments:new Map(),expanded:new Set(),actor:"",chart:true};
  const top=E("div","analysis-title premium-player"),avatar=E("img","analysis-class-icon"),title=E("div","analysis-identity");avatar.alt="";avatar.onerror=()=>avatar.hidden=true;st.avatar=avatar;st.name=E("strong","");st.sub=E("small","");title.append(st.name,st.sub);
  const copy=button("Copy",async()=>{const r=st.r,v=st.v;const value=[r.name+" · "+(v.targetName||"Encounter"),"DPS: "+num(r.dps)+" · Damage: "+num(r.damage)+" · "+MeterLogic.elapsed(v.duration),"Direct hit rate (Accuracy): "+rate(st.analysis.directHit)+" · Event hit rate: "+rate(st.analysis.all.hit)+" · Misses: "+num(r.misses)+" · Resists: "+num(r.resists),...effectLabels.flatMap(([k,label])=>{const value=MeterLogic.effectiveness(r)?.[k];return Number.isFinite(value)?[label+": "+rate(value)]:[];}),...st.skills.slice().sort((a,b)=>b.damage-a.damage).map(s=>label(s)+": "+num(s.damage)+" ("+rate(share(s,r))+") · Crit "+rate(st.analysis.data.get(s)?.rate)+" · Impact "+delta(st.analysis.data.get(s)?.impact))].join("\n");try{await navigator.clipboard.writeText(value);put(st.notice,"Copied combat summary.");}catch{st.text.hidden=false;st.text.value=value;st.text.focus();st.text.select();put(st.notice,"Select and copy with Ctrl+C.");}});
  st.close=button("Close",()=>st.onClose?.());st.close.setAttribute("aria-label","Close player details");st.status=E("span","detail-status");st.status.setAttribute("role","status");top.append(avatar,title,st.status,copy,st.close);root.append(top);
  st.text=E("textarea","analysis-copy");st.text.readOnly=true;st.text.hidden=true;st.text.setAttribute("aria-label","Combat summary to copy");st.notice=E("small","analysis-notice");st.notice.setAttribute("role","status");root.append(st.text,st.notice);
  buildSummary(st,root);
  const modes=E("div","detail-modes");modes.setAttribute("role","group");modes.setAttribute("aria-label","Skill columns");
  st.tabs=[["damage","Damage"],["crit","Crit impact"],["hit","Accuracy"]].map(([value,text])=>{
   const tab=button(text,()=>{mode(st,value);st.select.value=value==="crit"?"impact":value==="hit"?"lost":"damage";st.list.scrollTop=0;draw(st,true);});
   tab.dataset.mode=value;modes.append(tab);return tab;
  });root.append(modes);
  st.guide=E("small","driver-note mode-guide");root.append(st.guide);
  const heading=E("div","analysis-tools");heading.classList.add("detail-distribution-heading");st.toggle=button("Hide chart",()=>{st.chart=!st.chart;st.distribution.hidden=!st.chart;put(st.toggle,st.chart?"Hide chart":"Show chart");st.toggle.setAttribute("aria-expanded",String(st.chart));});st.toggle.setAttribute("aria-expanded","true");heading.append(st.toggle);root.append(heading);
  st.distribution=E("div","analysis-distribution");st.stack=E("div","analysis-stack");st.stack.setAttribute("role","img");st.legend=E("small","analysis-legend");st.distribution.append(st.stack);heading.prepend(st.legend);root.append(st.distribution);
  const tools=E("div","analysis-tools premium-tools"),select=E("select","skill-sort"),search=E("input","skill-search");search.type="search";search.placeholder="Find skill";search.setAttribute("aria-label","Find skill");select.setAttribute("aria-label","Sort skills");
  for(const [k,label] of [["damage","Most damage"],["hits","Most hits"],["impact","Largest crit impact"],["lost","Misses + resists"],["crit","Critical rate"],["hit","Hit rate"],["max","Largest hit"],["average","Average hit"],["double","Double rate"],["multi","Multi-hit proc rate"],["back","Back attack rate"],["name","Skill name"]])select.append(new Option(label,k));tools.append(select,search);root.append(tools);st.select=select;st.search=search;
  st.columns=E("div","analysis-columns");root.append(st.columns);mode(st,"damage");
  st.list=E("div","analysis-skills");root.append(st.list);
  const settleOrder=()=>{if(st.deferredOrder&&st.section==="skills"&&!st.list.matches(":hover")&&!st.list.contains(document.activeElement))draw(st,true);};
  st.list.addEventListener("pointerleave",settleOrder);st.list.addEventListener("focusout",()=>queueMicrotask(settleOrder));st.empty=E("p","empty","No matching skill data.");st.other=E("small","analysis-other");root.append(st.other);
  st.effects=effectPanel(root);
  st.effectUnavailable=E("small","effect-note","Detailed hit flags are unavailable for this record.");root.append(st.effectUnavailable);
  const more=E("details","analysis-effect detail-more");more.append(E("summary","","Character & support"));
  st.support=E("div","analysis-metrics analysis-support");st.supportValues=["Observed healing","Observed HPS","Boss damage taken","Extra hit components","Combat power","All-hit crit"].map(x=>metric(st.support,x));more.append(st.support);
  root.append(more);
  st.connection=E("div","detail-connection");
  st.ping=E("strong","");st.fps=E("strong","");st.connection.append(E("span","","Avg ping"),st.ping,E("span","","Avg FPS"),st.fps);root.append(st.connection);
  st.castBox=E("details","analysis-casts");st.castBox.append(E("summary","","Own observed skill starts"));st.castList=E("div","");st.castBox.append(st.castList);root.append(st.castBox);root.append(E("p","analysis-note","Damage events count packets, not skill casts or individual hit components. Healing and boss damage taken are observed for tracked actors during the focused fight; missing events are not estimated."));
  st.rotation=E("details","analysis-casts");st.rotation.append(E("summary","","Skill rotation (your observed casts)"));st.rotationFilter=E("select","review-range-select");st.rotationFilter.setAttribute("aria-label","Opening rotation range");for(const [n,label] of [[0,"All retained"],[15,"Opening 15s"],[30,"Opening 30s"],[60,"Opening 60s"]])st.rotationFilter.append(new Option(label,String(n)));st.rotationRows=E("div","");st.rotation.append(st.rotationFilter,st.rotationRows);root.append(st.rotation);
  st.survival=E("details","analysis-casts");st.survival.append(E("summary","","Deaths & survival (observed damage)"));st.survivalRows=E("div","");st.survival.append(st.survivalRows);root.append(st.survival);
  st.range=E("details","analysis-casts");st.range.append(E("summary","","Damage timeline"));st.rangeStart=E("select","review-range-select");st.rangeEnd=E("select","review-range-select");st.rangeStart.setAttribute("aria-label","First bucket");st.rangeEnd.setAttribute("aria-label","Last bucket");st.rangeRows=E("p","analysis-note");st.personalRangeRows=E("p","analysis-note");st.rangeReset=button("Entire fight",()=>{st.rangeKey=null;renderRoadmap(st);});const lastWindow=seconds=>button("Last "+seconds+"s",()=>{
   const end=st.rangeEnd.options.length-1;if(end<0)return;
   st.rangeEnd.selectedIndex=end;
   const min=Number(st.rangeEnd.value)+5000-seconds*1000;
   st.rangeStart.selectedIndex=Array.from(st.rangeStart.options).findIndex(option=>Number(option.value)>=min);
   renderRoadmap(st);
  });
  st.rangeLast=lastWindow(30);st.rangeMinute=lastWindow(60);
  st.chartMode=E("select","review-range-select");st.chartMode.setAttribute("aria-label","Timeline series");for(const [v,l] of [["group","Tracked group"],["self","Personal"],["both","Group + personal"]])st.chartMode.append(new Option(l,v));
 st.chartMetric=E("select","review-range-select");st.chartMetric.setAttribute("aria-label","Timeline metric");st.chartMetric.append(new Option("DPS","dps"),new Option("Damage per bucket","damage"));
 const chartTools=E("div","timeline-tools");chartTools.append(st.chartMode,st.chartMetric,st.rangeStart,st.rangeEnd,st.rangeReset,st.rangeLast,st.rangeMinute);
 st.timelineChart=E("div","timeline-chart");st.chartStats=E("div","timeline-stats");st.chartHint=E("p","analysis-note","Hover or use Left/Right on the chart to inspect a bucket.");st.chartReadout=E("div","timeline-readout");st.chartReadout.setAttribute("aria-label","Selected timeline bucket");
 st.range.append(chartTools,st.timelineChart,st.chartStats,st.chartReadout,st.chartHint,st.rangeRows,st.personalRangeRows);root.append(st.range);st.chartMode.onchange=st.chartMetric.onchange=()=>{st.chartSig=null;renderRoadmap(st);};
  st.rotationFilter.onchange=st.rangeStart.onchange=st.rangeEnd.onchange=()=>renderRoadmap(st);for(const box of [st.rotation,st.survival,st.range])box.ontoggle=()=>{if(box.open)renderRoadmap(st);};
  const sections={...(st.standalone?{}:{overview:E("section","ux-analysis-section")}),skills:E("section","ux-analysis-section"),timeline:E("section","ux-analysis-section"),advanced:E("section","ux-analysis-section")};
  const nav=E("div","ux-analysis-nav");nav.setAttribute("role","group");nav.setAttribute("aria-label","Player analysis sections");
  st.topSkills=E("p","analysis-note");st.topSkills.setAttribute("aria-label","Top damage skills");
  sections.skills.append(modes,st.guide,heading,st.distribution,tools,st.columns,st.list,st.other);
  sections.timeline.append(st.range,st.rotation,st.survival,st.castBox);
  if(st.standalone){
   const expand=(details)=>{const section=E("section",details.className+" detail-expanded-section");const title=details.querySelector(":scope > summary");if(title){section.append(E("h3","detail-section-title",title.textContent));title.remove();}section.append(...details.childNodes);details.replaceWith(section);return section;};
   st.hitDetails=expand(st.hitDetails);st.effects.box=expand(st.effects.box);const expandedMore=expand(more);st.glossary=expand(st.glossary);
   const connection=E("section","analysis-effect detail-expanded-section");connection.append(E("h3","detail-section-title","Connection & performance"),st.connection);
   sections.advanced.append(st.hitDetails,st.effects.box,st.effectUnavailable,expandedMore,connection,st.glossary);
   st.range.open=true;
  }else{sections.overview.append(st.topSkills,st.connection,st.glossary);sections.advanced.append(st.hitDetails,st.effects.box,st.effectUnavailable,more);}
  const note=root.querySelector(":scope > p.analysis-note");if(note)sections.advanced.append(note);
  const tabs2=[];st.chooseSection=value=>{if(!sections[value])value="skills";const changed=st.section!==value;st.section=value;for(const [key,section] of Object.entries(sections))section.hidden=key!==value;for(const b of tabs2)b.setAttribute("aria-pressed",String(b.dataset.section===value));if(value==="timeline"&&st.r)renderRoadmap(st);if(value==="skills"&&st.r)draw(st,true);if(changed&&st.standalone){root.scrollTop=0;const panel=sections[value];panel.getAnimations?.().forEach(a=>a.cancel());if(!matchMedia("(prefers-reduced-motion: reduce)").matches)panel.animate?.([{opacity:.7,transform:"translateY(3px)"},{opacity:1,transform:"none"}],{duration:150,easing:"ease-out"});}};
  for(const [key,label] of Object.entries(st.standalone?{skills:"Skills",timeline:"Timeline",advanced:"Advanced"}:{overview:"Overview",skills:"Skills",timeline:"Timeline",advanced:"Advanced"})){const b=button(label,()=>st.chooseSection(key));b.dataset.section=key;tabs2.push(b);nav.append(b);}root.append(nav,...Object.values(sections));st.chooseSection(st.standalone?"skills":"overview");
  select.onchange=search.oninput=()=>draw(st,true);states.set(root,st);return st;
 }
 function renderRoadmap(st){
  const v=st.v,r=st.r;if(!v||!r)return;
  const putRows=(node,lines)=>{const sig=JSON.stringify(lines);if(node.dataset.sig!==sig){node.dataset.sig=sig;node.replaceChildren(...lines.map(line=>E("p","analysis-note",line)));}};
  st.rotation.hidden=!r.own;st.survival.hidden=!r.own;
  if(st.rotation.open&&r.own){const entries=MeterLogic.rotation(v,Number(st.rotationFilter.value)||Infinity);putRows(st.rotationRows,[v.castOrderPartial?"Earlier casts omitted by retention limit.":"Observed starts only; not damage events or cast completion.",...entries.map(c=>"+"+(c.ms/1000).toFixed(2)+"s · "+c.name+(c.gap===null?"":" · gap "+(c.gap/1000).toFixed(2)+"s")), ...(!entries.length?["No ordered casts available in this range."]:[])]);}
  if(st.survival.open&&r.own){const recaps=Array.isArray(v.deathRecaps)?v.deathRecaps.slice(-8):[];const lines=["Only observed focused-boss damage; skill name or code when decoded. No verified killing blow, HP, shield or healing attribution."];for(const recap of recaps){if(!Array.isArray(recap)||!Number.isFinite(recap[0])||!Array.isArray(recap[2]))continue;const [at,partial,events]=recap;lines.push("Death at +"+((at-v.start)/1000).toFixed(1)+"s"+(partial?" · buffer limited":""));for(const x of events.slice(-128))if(Array.isArray(x)&&Number.isFinite(x[0])&&Number.isFinite(x[2]))lines.push("−"+((at-x[0])/1000).toFixed(2)+"s · "+num(x[2])+" damage · source #"+String(x[1])+(Number.isInteger(x[3])&&x[3]>0?" · "+(typeof v.deathSkillNames?.[x[3]]==="string"?v.deathSkillNames[x[3]]:"skill #"+x[3]):""));}if(!recaps.length)lines.push("No retained death recap.");putRows(st.survivalRows,lines);}
  if(st.selecting&&st.rangeKey!==String(v.id)){const id=st.selecting.id;st.selecting=null;if(st.chartSvg?.hasPointerCapture(id))st.chartSvg.releasePointerCapture(id);}
  if(!st.range.open||st.selecting)return;
  const buckets=(Array.isArray(v.timeline)?v.timeline:[]).slice(-120)
   .filter(b=>Array.isArray(b)&&Number.isSafeInteger(b[0])&&Number.isFinite(b[1])&&b[1]>=0)
   .sort((a,b)=>a[0]-b[0]);
  const key=String(v.id),changed=st.rangeKey!==key;
  const origin=Number.isFinite(v.start)?v.start:buckets[0]?.[0]??0;
  const signature=JSON.stringify([origin,buckets.map(b=>b[0])]);
  if(changed||st.rangeSignature!==signature){
   st.rangeKey=key;st.rangeSignature=signature;
   const first=st.rangeStart.value,last=st.rangeEnd.value;
   const follow=st.rangeEnd.selectedIndex===st.rangeEnd.options.length-1;
   for(const select of [st.rangeStart,st.rangeEnd]){
    const offset=select===st.rangeEnd?5000:0;
    select.replaceChildren(...buckets.map(([at])=>new Option(MeterLogic.elapsed(Math.max(0,at+offset-origin)),String(at))));
    select.disabled=!buckets.length;
   }
   if(!changed&&buckets.some(b=>String(b[0])===first))st.rangeStart.value=first;
   if(!changed&&!follow&&buckets.some(b=>String(b[0])===last))st.rangeEnd.value=last;
   else st.rangeEnd.selectedIndex=buckets.length-1;
   for(const control of [st.rangeReset,st.rangeLast,st.rangeMinute])control.disabled=!buckets.length;
  }
  const from=Number(st.rangeStart.value),to=Number(st.rangeEnd.value)+5000;
  const x=buckets.length?MeterLogic.reviewRange(v,from,to):null;
  const own=r.own&&x?MeterLogic.personalRange(v,from,to):null;
  put(st.rangeRows,x?fmt(x.damage)+" tracked damage · "+x.seconds+"s / "+x.span+"s · "+Math.round(x.coverage)+"% bucket coverage"+(x.partial?" · gaps excluded":""):buckets.length?"Choose an end after the start.":"No buckets retained for this encounter.");
  put(st.personalRangeRows,!x?"":own?"Self · "+fmt(own.damage)+" damage · "+fmt(own.dps)+" bucket DPS · "+num(own.hits)+" observed hits · all-hit crit "+rate(own.crit)+(own.partial?" · partial":""):r.own?"Personal data unavailable for this capture.":"Personal data is available for your character only.");
  for(const opt of st.chartMode.options)opt.disabled=opt.value!=="group"&&!own;
  if(!own)st.chartMode.value="group";
  drawTimeline(st,v,origin);
 }
 function drawTimeline(st,v,start){
 const from=Number(st.rangeStart.value),to=Number(st.rangeEnd.value)+5000,mode=st.chartMode.value,metric=st.chartMetric.value,series=MeterLogic.timelineSeries(v,from,to,mode,metric);
 const marks=[];for(const recap of (Array.isArray(v.deathRecaps)?v.deathRecaps.slice(-8):[])){if(Number.isFinite(recap?.[0]))marks.push({at:recap[0],label:"Observed death",kind:"death"});}
 for(const mark of (Array.isArray(v.review?.markers)?v.review.markers.slice(0,4):[])){if(Number.isFinite(mark?.ms)&&Number.isFinite(mark.threshold))marks.push({at:start+mark.ms,label:"Boss HP crossed "+mark.threshold+"%",kind:"hp"});}
 for(const mark of (Array.isArray(v.review?.buffMarkers)?v.review.buffMarkers.slice(-24):[])){if(Number.isFinite(mark?.ms)&&typeof mark.label==="string")marks.push({at:start+mark.ms,label:mark.label.slice(0,90),kind:"buff"});}
 const markers=marks.filter(x=>x.at>=from&&x.at<to).sort((a,b)=>a.at-b.at);
 const sig=JSON.stringify([v.id,mode,metric,series,markers,start]);if(sig===st.chartSig)return;
 // Keep the live graph stable while inspecting it; apply the newest snapshot
 // when the pointer leaves. Selection already has its own capture guard.
 if(st.chartHover&&st.chartEncounter===String(v.id)&&st.chartModeKey===mode+":"+metric&&st.chartRangeKey===from+":"+to)return;
 st.chartEncounter=String(v.id);st.chartModeKey=mode+":"+metric;st.chartRangeKey=from+":"+to;const inspectAt=st.chartInspectId===String(v.id)?st.chartInspectAt:null;st.chartSig=sig;if(st.chartMoveFrame){cancelAnimationFrame(st.chartMoveFrame);st.chartMoveFrame=0;}
 st.timelineChart.hidden=st.chartHint.hidden=st.chartStats.hidden=st.chartReadout.hidden=!series;if(!series){put(st.chartReadout,"");return;}
 const ns="http://www.w3.org/2000/svg",make=(tag,attrs={},text)=>{const e=document.createElementNS(ns,tag);for(const [k,val] of Object.entries(attrs))e.setAttribute(k,String(val));if(text!==undefined)e.textContent=text;return e;};
 const W=440,H=180,L=60,R=15,T=14,B=31,plotW=W-L-R,plotH=H-T-B,span=Math.max(5000,series.to-series.from),X=at=>L+(at-series.from)/span*plotW,Y=n=>T+plotH*(1-n/series.axis);
 const svg=st.chartSvg||(st.chartSvg=make("svg",{viewBox:"0 0 "+W+" "+H,role:"img",tabindex:0,"aria-label":"Observed combat timeline. Use left and right arrows to inspect buckets."}));svg.replaceChildren();if(!svg.isConnected)st.timelineChart.append(svg);
 const grid=make("g",{class:"timeline-grid"});for(let i=0;i<=4;i++){const val=series.axis*i/4,y=Y(val);grid.append(make("line",{x1:L,y1:y,x2:W-R,y2:y}),make("text",{x:L-6,y:y+3,"text-anchor":"end"},val>0&&val<10?String(+val.toFixed(2)):fmt(val)));}const ticks=Math.min(4,Math.ceil(span/5000));for(let i=0;i<=ticks;i++){const at=series.from+span*i/ticks;grid.append(make("text",{x:X(at),y:H-12,"text-anchor":i===0?"start":i===ticks?"end":"middle"},MeterLogic.elapsed(Math.max(0,at-start))));}svg.append(grid);
 const draw=(key,klass)=>{let chunks=[],chunk=[];for(const point of series.points){const val=point[key];if(!Number.isFinite(val)){if(chunk.length)chunks.push(chunk);chunk=[];continue;}if(chunk.length&&point.at-chunk.at(-1).at!==5000){chunks.push(chunk);chunk=[];}chunk.push(point);}if(chunk.length)chunks.push(chunk);
 for(const part of chunks){const coords=part.map(point=>[X(point.at+2500),Y(point[key])]);if(coords.length===1){svg.append(make("circle",{cx:coords[0][0],cy:coords[0][1],r:3,class:klass+" timeline-point"}));continue;}
 const line=coords.map(([x,y],i)=>(i?"L":"M")+x+" "+y).join(" ");svg.append(make("path",{d:line+" L"+coords.at(-1)[0]+" "+(H-B)+" L"+coords[0][0]+" "+(H-B)+" Z",class:klass+" timeline-area"}),make("path",{d:line,class:klass+" timeline-line"}));}};
 if(mode!=="self")draw("group","timeline-group");if(mode!=="group"&&series.ownAvailable)draw("self","timeline-self");
 const markGroup=make("g",{class:"timeline-markers"});for(const mark of markers){const x=X(mark.at),node=make("g",{class:"timeline-mark-"+mark.kind});node.append(make("line",{x1:x,x2:x,y1:T,y2:H-B}),make("circle",{cx:x,cy:T+4,r:2.8}),make("title",{},mark.label));markGroup.append(node);}svg.append(markGroup);
 const cursor=make("g",{class:"timeline-cursor",visibility:"hidden"}),line=make("line",{y1:T,y2:H-B}),dot=make("circle",{r:3.5});cursor.append(line,dot);svg.append(cursor);
 let statIndex=0;const summary=(label,value)=>{let n=st.chartStats.children[statIndex++];if(!n){n=E("div","timeline-stat");n.append(E("small",""),E("strong",""));st.chartStats.append(n);}put(n.firstChild,label);put(n.lastChild,value);};const which=mode==="self"?"Self ":"Group ";summary(which+(metric==="damage"?"avg / bucket":"avg DPS"),fmt(series.average));summary(which+(metric==="damage"?"peak damage":"peak DPS"),fmt(series.peak));summary("Bucket time",series.seconds+"s");
 if(mode==="both"&&series.ownAvailable){
  summary(metric==="damage"?"Self avg / bucket":"Self avg DPS",fmt(series.selfAverage));
  summary(metric==="damage"?"Self peak damage":"Self peak DPS",fmt(series.selfPeak));
  summary("Buckets",String(series.points.length));
 }
 while(st.chartStats.children.length>statIndex)st.chartStats.lastChild.remove();const info=st.chartLegend||(st.chartLegend=E("div","timeline-legend"));info.replaceChildren();if(mode!=="self")info.append(E("span","timeline-group","● Tracked group"));if(mode!=="group")info.append(E("span","timeline-self","● Personal"));for(const [kind,label] of [["death","Death"],["hp","Boss HP"],["buff","Buff"]])if(markers.some(x=>x.kind===kind))info.append(E("span","timeline-"+kind,"│ "+label));if(!info.isConnected)st.timelineChart.append(info);
 let index=-1;function inspect(i){const next=Math.max(0,Math.min(series.points.length-1,i));if(index===next)return;index=next;const q=series.points[index],x=X(q.at+2500);st.chartInspectId=String(v.id);st.chartInspectAt=q.at;cursor.setAttribute("visibility","visible");line.setAttribute("x1",x);line.setAttribute("x2",x);dot.setAttribute("cx",x);const val=mode==="self"?q.self:q.group;dot.setAttribute("visibility",Number.isFinite(val)?"visible":"hidden");if(Number.isFinite(val))dot.setAttribute("cy",Y(val));const events=markers.filter(m=>m.at>=q.at&&m.at<q.at+5000).map(m=>m.label);const label=MeterLogic.elapsed(Math.max(0,q.at-start))+"–"+MeterLogic.elapsed(Math.max(0,q.at+5000-start));put(st.chartReadout,label+" · "+(mode==="self"?"Self "+fmt(q.self):"Group "+fmt(q.group))+(mode==="both"?" · Self "+fmt(q.self):"")+(metric==="dps"?" DPS":" damage")+(events.length?" · "+events.join("; "):""));}
 const selection=make("rect",{y:T,height:plotH,fill:"#8dd4f12a",visibility:"hidden"});
 svg.insertBefore(selection,cursor);
 function bucketAt(e){
  const ctm=svg.getScreenCTM();if(!ctm)return -1;
  const at=series.from+((e.clientX-ctm.e)/ctm.a-L)/plotW*span;
  return series.points.findIndex(p=>at>=p.at&&at<p.at+5000);
 }
 function clearCursor(){
  index=-1;st.chartInspectAt=null;cursor.setAttribute("visibility","hidden");put(st.chartReadout,"Hover over the chart to inspect a bucket.");
 }
 const move=e=>{
  const i=bucketAt(e);
  if(i<0){if(!st.selecting)clearCursor();return;}
  inspect(i);
  if(!st.selecting)return;
  const a=st.selecting.at,b=series.points[i].at;
  selection.setAttribute("x",X(Math.min(a,b)));
  selection.setAttribute("width",X(Math.max(a,b)+5000)-X(Math.min(a,b)));
  selection.setAttribute("visibility","visible");
 };
 svg.onpointerenter=()=>{st.chartHover=true;};
 svg.onpointermove=e=>{st.chartHover=true;st.chartPointer=e;if(!st.chartMoveFrame)st.chartMoveFrame=requestAnimationFrame(()=>{st.chartMoveFrame=0;move(st.chartPointer);});};
 svg.onpointerleave=()=>{st.chartHover=false;if(st.chartMoveFrame){cancelAnimationFrame(st.chartMoveFrame);st.chartMoveFrame=0;}if(!st.selecting&&document.activeElement!==svg)clearCursor();if(!st.selecting)renderRoadmap(st);};
 svg.onfocus=()=>inspect(index<0?0:index);
 svg.onkeydown=e=>{
  if(["ArrowLeft","ArrowRight","Home","End"].includes(e.key)){
   e.preventDefault();inspect(e.key==="Home"?0:e.key==="End"?series.points.length-1:index+(e.key==="ArrowRight"?1:-1));
  }
 };
 svg.onpointerdown=e=>{
  e.stopPropagation();const i=bucketAt(e);
  if(e.button!==0||i<0||st.selecting)return;
  svg.setPointerCapture(e.pointerId);st.selecting={id:e.pointerId,at:series.points[i].at};
  inspect(i);
 };
 function finish(e){
  if(e.pointerId!==st.selecting?.id)return;
  if(st.chartMoveFrame){cancelAnimationFrame(st.chartMoveFrame);st.chartMoveFrame=0;}const finalIndex=e.type==="pointerup"?bucketAt(e):-1;const a=st.selecting.at,b=series.points[finalIndex>=0?finalIndex:index]?.at;st.selecting=null;
  selection.setAttribute("visibility","hidden");
  if(e.type==="pointerup"&&a!==b&&b!=null&&st.v.id===v.id){
   st.rangeStart.value=String(Math.min(a,b));st.rangeEnd.value=String(Math.max(a,b));
  }
  renderRoadmap(st);
 }
 svg.onpointerup=svg.onpointercancel=svg.onlostpointercapture=finish;
 if(inspectAt!=null){const i=series.points.findIndex(q=>q.at===inspectAt);if(i>=0)inspect(i);else clearCursor();}else if(document.activeElement===svg)inspect(0);else clearCursor();
 st.chartHint.textContent=(series.partial?"Partial observation. ":"")+"Five-second buckets. Edges may be partial. Drag to select a range or use the arrow keys to inspect.";
 }
 function createSkill(st,k){
  const item=E("div","analysis-skill premium-skill"),b=E("button","skill-row");b.type="button";b.setAttribute("aria-expanded","false");
  const icon=E("span","skill-symbol"),name=E("span","skill-name"),damage=E("strong","skill-damage"),pct=E("span","skill-share"),rail=E("span","skill-rail"),fill=E("span","");rail.append(fill);
  const ident=E("span","skill-ident"),arrow=E("span","skill-chevron","›");ident.append(icon,name,arrow);const extra=E("span","skill-extra");b.append(ident,extra,damage,pct,rail);
  const expanded=E("div","skill-expanded");expanded.hidden=true;const values=["Damage events","All-hit crit","Observed hit rate","Average event","Max event","Misses","Resists","Extra hit components","Crit without skill"].map(label=>metric(expanded,label));
  const node={item,b,icon,name,damage,pct,fill,expanded,values,arrow,extra,effect:null};b.onclick=()=>{const open=!st.expanded.has(k);if(open)st.expanded.add(k);else st.expanded.delete(k);draw(st,true);};
  item.append(b,expanded);return node;
 }
 function draw(st,explicit=false){
  if(!st.r)return;const r=st.r,skills=st.skills,q=st.search.value.trim().toLowerCase(),sort=st.select.value;
  const stats=st.analysis.data;
  const score=s=>sort==="impact"?Math.abs(stats.get(s)?.impact??0):sort==="lost"?(s.misses||0)+(s.resists||0):["double","multi","back"].includes(sort)?stats.get(s)?.e?.[sort]??-1:sort==="crit"?stats.get(s)?.rate??-1:sort==="hit"?hit(s)??-1:sort==="average"?s.hits>0?s.damage/s.hits:-1:s[sort]??-1;
  const ranked=skills.slice().sort((a,b)=>(b.damage||0)-(a.damage||0)||key(a).localeCompare(key(b))),palette=new Map(ranked.slice(0,5).map((s,i)=>[key(s),colors[i]])),filtered=skills.filter(s=>String(s.name||s.code).toLowerCase().includes(q)).sort((a,b)=>sort==="name"?String(a.name||a.code).localeCompare(String(b.name||b.code)):score(b)-score(a)||(b.damage||0)-(a.damage||0)||key(a).localeCompare(key(b)));
  const needed=new Set(filtered.map(key)),available=new Set(skills.map(key));
  // Keep table rows in their final physical slots. Cross-fade live rank changes
  // instead of translating the rows through each other. Explicit edits settle immediately.
  const oldOrder=Array.from(st.list.children),nextOrder=filtered.map(s=>st.rows.get(key(s))?.item);
  const reorder=nextOrder.some((item,i)=>item&&item!==oldOrder[i]);
  const sortKey=JSON.stringify([st.actor,st.v?.id,st.mode,sort,q]);
  const interacting=st.list.matches(":hover")||st.list.contains(document.activeElement);
  if(!explicit&&st.sortKey===sortKey&&interacting&&st.v?.detailStatus==="Live"&&reorder){
   const positions=new Map(oldOrder.map((item,i)=>[item.dataset.skillKey,i]));
   filtered.sort((a,b)=>(positions.get(key(a))??Infinity)-(positions.get(key(b))??Infinity));st.deferredOrder=true;
  }else st.deferredOrder=false;
  const sameContext=st.sortKey===sortKey;st.sortKey=sortKey;
  if(explicit||!sameContext||st.v?.detailStatus!=="Live"){for(const item of oldOrder){item._rankMotion?.cancel();item._rankMotion=null;}}
  const animate=!explicit&&sameContext&&!st.deferredOrder&&reorder&&st.standalone&&st.v?.detailStatus==="Live"&&st.list.isConnected&&!st.list.matches(":hover")&&!st.list.contains(document.activeElement)&&!globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  const moved=animate?new Set(nextOrder.filter((item,i)=>item&&item!==oldOrder[i])):null;
  for(const [k,node] of st.rows)if(!needed.has(k)){node.item._rankMotion?.cancel();node.item._rankMotion=null;node.item.remove();if(!available.has(k))st.rows.delete(k);}
  for(let i=0;i<filtered.length;i++){const s=filtered[i],k=key(s);let n=st.rows.get(k);if(!n){n=createSkill(st,k);n.item.dataset.skillKey=k;st.rows.set(k,n);}
   const accent=palette.get(k)||colors[5],percent=share(s,r),open=st.expanded.has(k);n.item.style.setProperty("--skill-accent",accent);if(typeof CombatIcons!=="undefined")CombatIcons.paint(n.icon,s.code,"skill",s.dot?"◈":"✦",s.name,r.job);else put(n.icon,s.dot?"◈":"✦");n.icon.title=s.dot?"Damage over time":"Damage skill";put(n.name,(s.name||String(s.code))+(s.dot?" · DoT":""));n.name.title=n.name.textContent;const x=stats.get(s);
   const values=st.mode==="crit"?[x.rate==null?"—":num(x.k)+"/"+num(x.n),rate(x.rate),delta(x.impact)]:
    st.mode==="hit"?[s.dot?"DoT":rate(hit(s)),num(s.misses),num(s.resists)]:[rate(x.rate),fmt(s.damage),rate(percent)];
   put(n.extra,values[0]);put(n.damage,values[1]);put(n.pct,values[2]);
   n.pct.dataset.sign=st.mode!=="crit"?"":x.impact>=.05?"up":x.impact<=-.05?"down":"";
   n.damage.title=st.mode==="damage"?num(s.damage):st.mode==="crit"?"Without this skill "+rate(x.without):"Misses";
   n.b.title=label(s)+" · "+(st.analysis.flags?"Direct":"All-hit")+" crit "+rate(x.rate)+" · "+num(s.hits)+" damage events";
   n.fill.style.width=Math.max(0,Math.min(100,percent||0))+"%";n.expanded.hidden=!open;n.b.setAttribute("aria-expanded",String(open));put(n.arrow,open?"⌄":"›");if(open)[num(s.hits),rate(crit(s)),rate(hit(s)),s.hits>0?fmt(s.damage/s.hits):"—",fmt(s.max),num(s.misses),num(s.resists),num(s.multiHits),rate(x.without)].forEach((v,j)=>put(n.values[j],v));if(open&&x.e){if(!n.effect)n.effect=effectPanel(n.expanded,true);updateEffects(n.effect,s);}else if(n.effect)n.effect.box.hidden=true;if(st.list.children[i]!==n.item)st.list.insertBefore(n.item,st.list.children[i]||null);
  }
  if(moved?.size){for(const item of moved){if(!item.isConnected)continue;item._rankMotion?.cancel();if(typeof item.animate==="function"){const motion=item.animate([{opacity:.68},{opacity:1}],{duration:150,easing:"ease-out"});item._rankMotion=motion;motion.onfinish=()=>{if(item._rankMotion===motion)item._rankMotion=null;};}}}
  if(filtered.length)st.empty.remove();else{put(st.empty,r.skillDetailsIncluded===false?"Waiting for selected skill details…":"No matching skill data.");if(!st.empty.isConnected)st.list.append(st.empty);}
  const known=ranked.reduce((a,s)=>a+Math.max(0,s.damage||0),0),denom=Math.max(known,Number(r.damage)||0),top=ranked.slice(0,5),rest=Math.max(0,denom-top.reduce((a,s)=>a+Math.max(0,s.damage||0),0));
  const segments=top.map(s=>({key:key(s),name:s.name||String(s.code),damage:Math.max(0,s.damage||0),color:palette.get(key(s))}));if(rest>0)segments.push({key:"other",name:"Other / unlisted",damage:rest,color:colors[5]});
  const segKeys=new Set(segments.map(s=>s.key));for(const [k,n] of st.segments)if(!segKeys.has(k)){n.remove();st.segments.delete(k);}
  for(let i=0;i<segments.length;i++){const s=segments[i];let n=st.segments.get(s.key);if(!n){n=E("span","");st.segments.set(s.key,n);}n.style.background=s.color;n.style.flexBasis=(denom?s.damage/denom*100:0)+"%";n.title=s.name+" · "+rate(denom?s.damage/denom*100:null);if(st.stack.children[i]!==n)st.stack.insertBefore(n,st.stack.children[i]||null);}
  st.stack.setAttribute("aria-label",segments.map(s=>s.name+" "+rate(denom?s.damage/denom*100:null)).join(", ")||"No damage distribution");put(st.legend,denom?"Top "+Math.min(3,ranked.length)+(ranked.length===1?" skill":" skills")+" · "+rate(100*ranked.slice(0,3).reduce((a,s)=>a+Math.max(0,s.damage||0),0)/denom)+" of damage":"No damage distribution yet");put(st.other,r.omitted?"Unlisted skill damage: "+fmt(r.omitted):"");
 }
 function render(root,r,v,close){if(!r||!v)return;let st=states.get(root);if(!st||!st.name.isConnected)st=init(root);const actor=JSON.stringify([!!r.own,r.own?"self":r.id,r.name]);if(st.actor!==actor){for(const node of st.rows.values()){node.item._rankMotion?.cancel();node.item.remove();}st.rows.clear();st.actor=actor;st.expanded.clear();st.search.value="";st.select.value="damage";mode(st,"damage");st.list.scrollTop=0;st.text.hidden=true;put(st.notice,"");st.r=null;st.chooseSection(st.standalone?"skills":"overview");}
  st.r=r;st.v=v;st.onClose=close;st.analysis=MeterLogic.breakdown(r);updateSummary(st,r,v);updateEffects(st.effects,r);st.effectUnavailable.hidden=!!MeterLogic.effectiveness(r)||!Number.isFinite(r.hits)||r.hits<=0;st.close.hidden=!close;st.skills=(Array.isArray(r.skills)?r.skills:[]).slice(0,96);const top=st.skills.slice().sort((a,b)=>b.damage-a.damage).slice(0,3);put(st.topSkills,top.length?"Top damage skills: "+top.map(s=>label(s)+" ("+rate(share(s,r))+")").join(" · "):"No skill breakdown received yet.");const job=MeterLogic.job(r.job),file=MeterRender.iconFiles[job];root.style.setProperty("--analysis-accent",MeterLogic.color(job));
  if(file){const url=MeterRender.classImage(file,v.classArtwork);if(st.avatar.getAttribute("src")!==url){st.avatar.hidden=false;st.avatar.src=url;}}else st.avatar.hidden=true;
  put(st.name,r.name||"Unknown");st.name.title=st.name.textContent;const className=MeterLogic.displayJob(r.job);put(st.sub,(className?className+" · ":"")+(v.targetName||"Encounter"));
  const p=v.performance||{};st.connection.hidden=!r.own;
  st.sheet.hidden=!r.own||![p.pveAccuracyStat,p.effectiveCriticalStat,p.accuracyStat,p.criticalStat].some(Number.isFinite);
  put(st.ping,Number.isFinite(p.ping)?num(p.ping)+" ms":"—");put(st.fps,num(p.fps));
  put(st.accuracyLabel,Number.isFinite(p.pveAccuracyStat)?"Avg PvE Accuracy":"Avg raw accuracy bonus (legacy)");put(st.criticalLabel,Number.isFinite(p.effectiveCriticalStat)?"Avg Critical Hit":"Avg raw critical rating (legacy)");put(st.accuracy,num(p.pveAccuracyStat??p.accuracyStat));put(st.critical,num(p.effectiveCriticalStat??p.criticalStat));
  [fmt(r.healing),fmt(r.hps),fmt(r.damageTaken),num(r.multiHits),num(r.cp),rate(st.analysis.all.crit)].forEach((x,i)=>put(st.supportValues[i],x));
  const castRows=r.own&&Array.isArray(v.ownCasts)?v.ownCasts.slice(0,96).sort((a,b)=>b.count-a.count):[];st.castBox.hidden=!castRows.length;const castSig=JSON.stringify(castRows);if(st.castList.dataset.sig!==castSig){st.castList.dataset.sig=castSig;st.castList.replaceChildren(...castRows.map(c=>E("p","analysis-note",(c.name||String(c.code))+" · "+num(c.count))));}if(st.section==="timeline")renderRoadmap(st);if(st.section==="skills")draw(st);
 }
 return {render};
})();
