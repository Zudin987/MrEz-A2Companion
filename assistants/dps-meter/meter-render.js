const MeterRender=(()=>{
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
 const iconFiles={templar:"templar",gladiator:"gladiator",assassin:"assassin",ranger:"ranger",sorcerer:"sorcerer",elementalist:"spiritmaster",cleric:"cleric",chanter:"chanter",fighter:"brawler"};
 const missing=new Set(),states=new WeakMap();
 const ns="http://www.w3.org/2000/svg";const glyphs={lock:"M5 10V7a3 3 0 016 0v3M4 10h8v6H4z",unlock:"M5 10V7a3 3 0 015.5-1.7M4 10h8v6H4z",settings:"M8 2v2m0 8v2M2 8h2m8 0h2M3.8 3.8l1.4 1.4m5.6 5.6 1.4 1.4m0-8.4-1.4 1.4m-5.6 5.6-1.4 1.4M8 5a3 3 0 100 6 3 3 0 000-6z",collapse:"M3 8h10",expand:"M3 8h10M8 3v10",hide:"M4 4l8 8m0-8-8 8",metric:"M3 5h10M3 8h7M3 11h4",reset:"M3 8a5 5 0 115 5M3 3v5h5"};
 function glyph(key){const s=document.createElementNS(ns,"svg");s.setAttribute("viewBox","0 0 16 18");s.setAttribute("aria-hidden","true");const p=document.createElementNS(ns,"path");for(const [k,v] of Object.entries({d:glyphs[key],fill:"none",stroke:"currentColor","stroke-width":"1.5","stroke-linecap":"round","stroke-linejoin":"round"}))p.setAttribute(k,v);s.append(p);return s;}
 function motion(p){return p.motion!==false&&!matchMedia("(prefers-reduced-motion: reduce)").matches;}
 const put=(n,v)=>{v=String(v);if(n.textContent!==v)n.textContent=v;};
 function action(symbol,title,fn){const b=el("button","");b.append(glyph(symbol));b.type="button";b.title=title;b.setAttribute("aria-label",title);b.addEventListener("pointerdown",e=>e.stopPropagation());b.addEventListener("dblclick",e=>e.stopPropagation());b.addEventListener("click",fn);return b;}
 function labeled(cls,label){const n=el("span",cls),value=el("strong","","—");n.append(el("span","",label),value);return {n,value};}
 function init(root,onPlayer,onAction){
  const header=el("div","meter-header");
  const state={rows:new Map(),onPlayer,onAction,order:"",ghosts:new Set(),locked:null,metric:null};
  if(onAction){const controls=el("div","meter-actions");state.lock=action("lock","Lock position",()=>state.onAction("lock"));state.collapse=action("collapse","Collapse or expand meter",()=>state.onAction("collapse"));controls.append(action("reset","Reset encounter",()=>state.onAction("reset")),action("metric","Switch DPS / damage",()=>state.onAction("metric")),state.lock,action("settings","Open DPS Meter settings",()=>state.onAction("settings")),state.collapse,action("hide","Hide overlay",()=>state.onAction("hide")));header.append(controls);}
  const summary=el("div","meter-summary"),party=el("span",""),partyCount=el("span","","0");party.append(el("span","summary-icon","♟"),partyCount);
  const target=el("span","target"),clock=el("span","clock"),total=el("span","");summary.append(party,target,clock,total);header.prepend(summary);const hp=el("div","target-hp"),hpFill=el("span","target-hp-fill"),hpText=el("span","target-hp-label","HP —");hp.append(hpFill,hpText);
  const head=el("div","meter-head"),metricHead=el("span","metric","DPS ▼");head.append(el("span","rank","#"),el("span","name-head","Name"),metricHead,el("span","share","%"));
  const list=el("div","meter-list"),empty=el("div","meter-empty","No confirmed party damage yet");list.append(empty);
  const foot=el("div","meter-footer"),peak=labeled("peak","Peak"),fps=labeled("fps","FPS"),ping=labeled("ping","Ping");const deaths=labeled("deaths","Deaths");foot.append(peak.n,deaths.n,fps.n,ping.n);
  const content=el("div","meter-content"),inner=el("div","meter-content-inner");inner.append(hp,head,list,foot);content.append(inner);Object.assign(state,{partyCount,target,clock,total,hp,hpFill,hpText,deaths:deaths.value,metricHead,list,empty,foot,content,peak:peak.value,fps:fps.value,ping:ping.value});root.replaceChildren(header,content);states.set(root,state);return state;
 }
 function createRow(state,r){
  const line=el(state.onPlayer?"button":"div","meter-row");if(state.onPlayer){line.type="button";line.addEventListener("click",()=>state.onPlayer(entry.data));}
  const track=el("span","meter-track"),bar=el("span","meter-bar");track.append(bar);const rank=el("span","rank"),player=el("span","player"),icon=el("span","class-icon"),name=el("span","name"),power=el("span","power"),metric=el("span","metric"),share=el("span","share");player.append(icon,name,power);line.append(track,rank,player,metric,share);
  const entry={line,bar,rank,icon,name,power,metric,share,job:null,data:r};return entry;
 }
 function updateRow(entry,r,i,max,metric){
  entry.data=r;entry.line.classList.toggle("own",r.own===true);entry.line.classList.toggle("dead",r.dead===true);entry.line.title=r.dead?"Dead · "+(r.deaths||0)+" deaths":(r.deaths||0)+" deaths";
  const job=MeterLogic.job(r.job);if(job!==entry.job){entry.job=job;entry.line.style.setProperty("--job",MeterLogic.color(r.job));entry.icon.title=job||"Unknown class";entry.icon.textContent=job.slice(0,1).toUpperCase()||"?";
   if(iconFiles[job]&&!missing.has(job)){const img=el("img");img.alt=job;img.decoding="async";img.onload=()=>{if(entry.job===job)entry.icon.replaceChildren(img)};img.onerror=()=>missing.add(job);img.src="assets/classes/"+iconFiles[job]+".png";}}
  put(entry.rank,String(i+1));entry.rank.classList.toggle("leading",i===0);
  put(entry.name,r.name||"Unknown");entry.name.title=r.name||"Unknown";put(entry.power,r.cp?((r.cp>=1e6?(r.cp/1e6).toFixed(1)+"M":(r.cp/1000).toFixed(1)+"K")):"");put(entry.metric,MeterLogic.fmt(r[metric]));entry.metric.title=Number.isFinite(r[metric])?Math.round(r[metric]).toLocaleString("en-US"):"";put(entry.share,Number.isFinite(r.share)?r.share.toFixed(1)+"%":"—");
  const fill=String(Math.max(0,Math.min(1,(r[metric]||0)/max)));if(entry.bar.style.getPropertyValue("--fill")!==fill)entry.bar.style.setProperty("--fill",fill);
 }
 function render(root,view,prefs={},onPlayer,onAction){
  const state=states.get(root)||init(root,onPlayer,onAction);state.onPlayer=onPlayer;state.onAction=onAction;
  const opacity=Number(prefs.opacity),overall=Number(prefs.overall),scale=Number(prefs.scale);root.style.setProperty("--alpha",String(Math.max(.1,Math.min(1,(Number.isFinite(opacity)?opacity:72)/100))));root.style.setProperty("--overall",String(Math.max(.2,Math.min(1,(Number.isFinite(overall)?overall:100)/100))));root.style.setProperty("--scale",String(Math.max(.65,Math.min(1.25,(Number.isFinite(scale)?scale:100)/100))));
  const width=Math.max(320,Math.min(640,Number(prefs.width)||420));root.style.setProperty("--width",width+"px");root.classList.toggle("narrow",width<385);root.classList.toggle("is-locked",prefs.lock===true);root.classList.toggle("compact",prefs.compact!==false);root.classList.toggle("hide-cp",prefs.cp===false);root.classList.toggle("hide-share",prefs.share===false);root.classList.toggle("no-motion",prefs.motion===false);
  if(state.lock&&state.locked!==!!prefs.lock){state.locked=!!prefs.lock;const label=prefs.lock?"Unlock position":"Lock position";state.lock.title=label;state.lock.setAttribute("aria-label",label);state.lock.replaceChildren(glyph(prefs.lock?"unlock":"lock"));}
  const rows=MeterLogic.rows(view).sort((a,b)=>b.damage-a.damage||a.id-b.id),metric=prefs.metric==="damage"?"damage":"dps",max=Math.max(1,...rows.map(r=>r[metric]||0));
  put(state.partyCount,view?.partySize?rows.length+"/"+view.partySize:rows.length);put(state.target,view?.targetName?"⚔  "+view.targetName:"Waiting for combat");state.target.title=view?.targetName||"Waiting for combat";
  const hpValue=Number.isFinite(view?.hpPercent)?Math.max(0,Math.min(100,view.hpPercent)):null;state.hp.classList.toggle("unknown",hpValue===null);state.hpFill.style.transform="scaleX("+((hpValue??0)/100)+")";put(state.hpText,hpValue===null?"HP —":hpValue.toFixed(1)+"%");put(state.deaths,view?.id?rows.reduce((sum,r)=>sum+(Number(r.deaths)||0),0):"—");
  put(state.clock,MeterLogic.elapsed(view?.duration));put(state.total,Number.isFinite(view?.total)?MeterLogic.fmt(view.total):"—");state.total.title=Number.isFinite(view?.total)?Math.round(view.total).toLocaleString("en-US")+" total damage":"";put(state.metricHead,metric==="damage"?"DMG ▼":"DPS ▼");
  const order=rows.map(r=>r.id).join(","),changed=order!==state.order,animate=motion(prefs)&&!root.classList.contains("collapsed");
 const old=new Map();if(changed&&animate)for(const [id,e] of state.rows)old.set(id,e.line.getBoundingClientRect().top);
 if(changed||!animate){for(const ghost of state.ghosts){for(const animation of ghost.getAnimations())animation.cancel();ghost.remove();}state.ghosts.clear();}
 const ids=new Set(rows.map(r=>r.id));for(const [id,e] of state.rows)if(!ids.has(id)){
  if(e.anim)e.anim.cancel();
  if(animate&&state.ghosts.size<16){const y=e.line.offsetTop;e.line.classList.add("is-exiting");e.line.style.top=y+"px";e.line.setAttribute("aria-hidden","true");e.line.tabIndex=-1;state.ghosts.add(e.line);const a=e.line.animate([{opacity:1},{opacity:0,transform:"translateX(5px)"}],{duration:150,easing:"ease-out",fill:"forwards"});a.onfinish=()=>{e.line.remove();state.ghosts.delete(e.line);};}else e.line.remove();state.rows.delete(id);}
 rows.forEach((r,i)=>{let e=state.rows.get(r.id);if(!e){e=createRow(state,r);state.rows.set(r.id,e);state.list.append(e.line);if(animate)e.anim=e.line.animate([{opacity:0,transform:"translateY(3px)"},{opacity:1,transform:"none"}],{duration:190,easing:"ease-out"});}updateRow(e,r,i,max,metric);});
 if(changed){const nodes=rows.map(r=>state.rows.get(r.id).line);state.list.append(...nodes);state.order=order;if(animate){const zoom=parseFloat(getComputedStyle(root).zoom)||1;for(const r of rows){const e=state.rows.get(r.id);if(!old.has(r.id))continue;if(e.anim)e.anim.cancel();const dy=(old.get(r.id)-e.line.getBoundingClientRect().top)/zoom;if(Math.abs(dy)>.5)e.anim=e.line.animate([{transform:"translateY("+dy+"px)"},{transform:"none"}],{duration:280,easing:"cubic-bezier(.2,.7,.2,1)"});}}}
 if(!animate)for(const e of state.rows.values())if(e.anim)e.anim.cancel();state.empty.hidden=rows.length>0;
 if(state.metric!==null&&state.metric!==metric&&animate){state.metricAnim?.cancel();state.metricAnim=state.list.animate([{opacity:.65},{opacity:1}],{duration:180,easing:"ease-out"});}if(!animate)state.metricAnim?.cancel();state.metric=metric;
  put(state.peak,MeterLogic.fmt(view?.peak));put(state.fps,Number.isFinite(view?.fps)?Math.round(view.fps):"—");put(state.ping,Number.isFinite(view?.ping)?Math.round(view.ping)+" ms":"—");state.foot.title=view?.truncated?"Partial data: actor limit reached":"";
 }
 function collapse(root,value){root.classList.toggle("collapsed",value);const s=states.get(root);if(s){s.content.inert=value;s.content.setAttribute("aria-hidden",String(value));if(s.collapse)s.collapse.replaceChildren(glyph(value?"expand":"collapse"));}}
 return {render,el,collapse};
})();