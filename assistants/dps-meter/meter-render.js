const MeterRender=(()=>{
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
 const iconFiles={templar:"templar",gladiator:"gladiator",assassin:"assassin",ranger:"ranger",sorcerer:"sorcerer",elementalist:"spiritmaster",cleric:"cleric",chanter:"chanter",fighter:"brawler"};
 const missing=new Set();
 function labeled(cls,label,value){const n=el("span",cls);n.append(el("span","",label),el("strong","",value));return n;}
 function action(symbol,title,fn){const b=el("button","",symbol);b.type="button";b.title=title;b.setAttribute("aria-label",title);b.addEventListener("pointerdown",e=>e.stopPropagation());b.addEventListener("dblclick",e=>e.stopPropagation());b.addEventListener("click",fn);return b;}
 function render(root,view,prefs={},onPlayer,onAction){
  root.style.setProperty("--alpha",String(Math.max(.15,Math.min(1,(Number(prefs.opacity)||82)/100))));
  root.classList.toggle("compact",prefs.compact!==false);root.classList.toggle("hide-cp",prefs.cp===false);root.classList.toggle("hide-share",prefs.share===false);
  const rows=MeterLogic.rows(view).sort((a,b)=>b.damage-a.damage||a.id-b.id),metric=prefs.metric==="damage"?"damage":"dps",max=Math.max(1,...rows.map(r=>r[metric]||0));
  const header=el("div","meter-header"),brand=el("div","meter-brand"),logo=el("strong","","AION");logo.append(el("em","","2"));brand.append(logo,el("span","","· DPS Meter"));header.append(brand);
  if(onAction){const controls=el("div","meter-actions");controls.append(action("⌖",prefs.lock?"Unlock position":"Lock position",()=>onAction("lock")),action("⚙","Open DPS Meter settings",()=>onAction("settings")),action("−","Collapse or expand meter",()=>onAction("collapse")),action("×","Hide overlay",()=>onAction("hide")));header.append(controls);}
  const summary=el("div","meter-summary"),party=el("span","");party.append(el("span","summary-icon","♟"),el("span","",view?.partySize?rows.length+"/"+view.partySize:String(rows.length)));
  const target=el("span","target",view?.targetName?"⚔  "+view.targetName:"Waiting for combat");target.title=view?.targetName||"Waiting for combat";
  const clock=el("span","clock",MeterLogic.elapsed(view?.duration)),total=el("span","",Number.isFinite(view?.total)?Math.round(view.total).toLocaleString("en-US"):"—");summary.append(party,target,clock,total);
  const head=el("div","meter-head");for(const [t,c] of [["#","rank"],["Name","name-head"],["CP","power"],[metric==="damage"?"DMG ▼":"DPS ▼","metric"],["%","share"]])head.append(el("span",c,t));
  const list=el("div","meter-list");rows.forEach((r,i)=>{
   const line=el(onPlayer?"button":"div","meter-row"+(r.own?" own":""));if(onPlayer){line.type="button";line.addEventListener("click",()=>onPlayer(r));}
   line.style.setProperty("--job",MeterLogic.color(r.job));
   const rank=el("span","rank");if(i===0)rank.append(el("span","crown","♛"));rank.append(document.createTextNode(String(i+1)));
   const player=el("span","player"),track=el("span","meter-track"),bar=el("span","meter-bar");bar.style.width=Math.max(0,Math.min(100,(r[metric]||0)/max*100))+"%";track.append(bar);
   const job=MeterLogic.job(r.job),icon=el("span","class-icon",job.slice(0,1).toUpperCase()||"?");icon.title=job||"Unknown class";
   if(iconFiles[job]&&!missing.has(job)){const img=el("img");img.alt=job;img.onload=()=>icon.replaceChildren(img);img.onerror=()=>missing.add(job);img.src="assets/classes/"+iconFiles[job]+".png";}
   player.append(track,icon,el("span","name",r.name||"Unknown"));line.append(rank,player,el("span","power",r.cp?MeterLogic.fmt(r.cp)+" CP":"—"),el("span","metric",MeterLogic.fmt(r[metric])),el("span","share",Number.isFinite(r.share)?r.share.toFixed(2)+"%":"—"));list.append(line);
  });
  if(!rows.length)list.append(el("div","meter-empty","No confirmed party damage yet"));
  const foot=el("div","meter-footer");foot.append(labeled("peak","Peak",MeterLogic.fmt(view?.peak)),labeled("fps","FPS",Number.isFinite(view?.fps)?String(Math.round(view.fps)):"—"),labeled("ping","Ping",Number.isFinite(view?.ping)?Math.round(view.ping)+" ms":"—"));
  if(view?.truncated)foot.title="Partial data: actor limit reached";
  root.replaceChildren(header,summary,head,list,foot);
 }
 return {render,el};
})();