const MeterRender=(()=>{
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
 const iconFiles={templar:"templar",gladiator:"gladiator",assassin:"assassin",ranger:"ranger",sorcerer:"sorcerer",elementalist:"spiritmaster",cleric:"cleric",chanter:"chanter",fighter:"brawler"};
 const missing=new Set(),states=new WeakMap();
 const put=(n,v)=>{v=String(v);if(n.textContent!==v)n.textContent=v;};
 function action(symbol,title,fn){const b=el("button","",symbol);b.type="button";b.title=title;b.setAttribute("aria-label",title);b.addEventListener("pointerdown",e=>e.stopPropagation());b.addEventListener("dblclick",e=>e.stopPropagation());b.addEventListener("click",fn);return b;}
 function labeled(cls,label){const n=el("span",cls),value=el("strong","","—");n.append(el("span","",label),value);return {n,value};}
 function init(root,onPlayer,onAction){
  const header=el("div","meter-header"),brand=el("div","meter-brand"),logo=el("strong","","AION");logo.append(el("em","","2"));brand.append(logo,el("span","","· DPS Meter"));header.append(brand);
  const state={rows:new Map(),onPlayer,onAction,order:""};
  if(onAction){const controls=el("div","meter-actions");state.lock=action("⌖","Lock position",()=>state.onAction("lock"));controls.append(state.lock,action("⚙","Open DPS Meter settings",()=>state.onAction("settings")),action("−","Collapse or expand meter",()=>state.onAction("collapse")),action("×","Hide overlay",()=>state.onAction("hide")));header.append(controls);}
  const summary=el("div","meter-summary"),party=el("span",""),partyCount=el("span","","0");party.append(el("span","summary-icon","♟"),partyCount);
  const target=el("span","target"),clock=el("span","clock"),total=el("span","");summary.append(party,target,clock,total);
  const head=el("div","meter-head"),metricHead=el("span","metric","DPS ▼");head.append(el("span","rank","#"),el("span","name-head","Name"),el("span","power","CP"),metricHead,el("span","share","%"));
  const list=el("div","meter-list"),empty=el("div","meter-empty","No confirmed party damage yet");list.append(empty);
  const foot=el("div","meter-footer"),peak=labeled("peak","Peak"),fps=labeled("fps","FPS"),ping=labeled("ping","Ping");foot.append(peak.n,fps.n,ping.n);
  Object.assign(state,{partyCount,target,clock,total,metricHead,list,empty,foot,peak:peak.value,fps:fps.value,ping:ping.value});root.replaceChildren(header,summary,head,list,foot);states.set(root,state);return state;
 }
 function createRow(state,r){
  const line=el(state.onPlayer?"button":"div","meter-row new-row");if(state.onPlayer){line.type="button";line.addEventListener("click",()=>state.onPlayer(entry.data));}
  const track=el("span","meter-track"),bar=el("span","meter-bar");track.append(bar);const rank=el("span","rank"),player=el("span","player"),icon=el("span","class-icon"),name=el("span","name"),power=el("span","power"),metric=el("span","metric"),share=el("span","share");player.append(icon,name);line.append(track,rank,player,power,metric,share);
  const entry={line,bar,rank,icon,name,power,metric,share,job:null,data:r};return entry;
 }
 function updateRow(entry,r,i,max,metric){
  entry.data=r;entry.line.classList.toggle("own",r.own===true);
  const job=MeterLogic.job(r.job);if(job!==entry.job){entry.job=job;entry.line.style.setProperty("--job",MeterLogic.color(r.job));entry.icon.title=job||"Unknown class";entry.icon.textContent=job.slice(0,1).toUpperCase()||"?";
   if(iconFiles[job]&&!missing.has(job)){const img=el("img");img.alt=job;img.decoding="async";img.onload=()=>{if(entry.job===job)entry.icon.replaceChildren(img)};img.onerror=()=>missing.add(job);img.src="assets/classes/"+iconFiles[job]+".png";}}
  put(entry.rank,(i===0?"♛ ":"")+String(i+1));entry.rank.style.color=i===0?"var(--gold)":"";
  put(entry.name,r.name||"Unknown");put(entry.power,r.cp?MeterLogic.fmt(r.cp)+" CP":"—");put(entry.metric,MeterLogic.fmt(r[metric]));put(entry.share,Number.isFinite(r.share)?r.share.toFixed(1)+"%":"—");
  const fill=String(Math.max(0,Math.min(1,(r[metric]||0)/max)));if(entry.bar.style.getPropertyValue("--fill")!==fill)entry.bar.style.setProperty("--fill",fill);
 }
 function render(root,view,prefs={},onPlayer,onAction){
  const state=states.get(root)||init(root,onPlayer,onAction);state.onPlayer=onPlayer;state.onAction=onAction;
  const opacity=Number(prefs.opacity);root.style.setProperty("--alpha",String(Math.max(.1,Math.min(1,(Number.isFinite(opacity)?opacity:82)/100))));
  root.classList.toggle("compact",prefs.compact!==false);root.classList.toggle("hide-cp",prefs.cp===false);root.classList.toggle("hide-share",prefs.share===false);root.classList.toggle("no-motion",prefs.motion===false);
  if(state.lock){const label=prefs.lock?"Unlock position":"Lock position";state.lock.title=label;state.lock.setAttribute("aria-label",label);}
  const rows=MeterLogic.rows(view).sort((a,b)=>b.damage-a.damage||a.id-b.id),metric=prefs.metric==="damage"?"damage":"dps",max=Math.max(1,...rows.map(r=>r[metric]||0));
  put(state.partyCount,view?.partySize?rows.length+"/"+view.partySize:rows.length);put(state.target,view?.targetName?"⚔  "+view.targetName:"Waiting for combat");state.target.title=view?.targetName||"Waiting for combat";
  put(state.clock,MeterLogic.elapsed(view?.duration));put(state.total,Number.isFinite(view?.total)?Math.round(view.total).toLocaleString("en-US"):"—");put(state.metricHead,metric==="damage"?"DMG ▼":"DPS ▼");
  const ids=new Set(rows.map(r=>r.id));for(const [id,e] of state.rows)if(!ids.has(id)){e.line.remove();state.rows.delete(id);}
  rows.forEach((r,i)=>{let e=state.rows.get(r.id);if(!e){e=createRow(state,r);state.rows.set(r.id,e);state.list.append(e.line);}updateRow(e,r,i,max,metric);});
  const order=rows.map(r=>r.id).join(",");if(order!==state.order){const nodes=rows.map(r=>state.rows.get(r.id).line);state.list.append(...nodes);state.order=order;}state.empty.hidden=rows.length>0;
  put(state.peak,MeterLogic.fmt(view?.peak));put(state.fps,Number.isFinite(view?.fps)?Math.round(view.fps):"—");put(state.ping,Number.isFinite(view?.ping)?Math.round(view.ping)+" ms":"—");state.foot.title=view?.truncated?"Partial data: actor limit reached":"";
 }
 return {render,el};
})();