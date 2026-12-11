const MeterRender=(()=>{
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
 const iconJobs=new Set(["guardian","templar","gladiator","assassin","ranger","sorcerer","spiritmaster","cleric","chanter"]);
 let missing=new Set();
 function render(root,view,prefs={},onPlayer){
  root.style.setProperty("--alpha",String(Math.max(.15,Math.min(1,(Number(prefs.opacity)||76)/100))));
  root.classList.toggle("compact",prefs.compact!==false);root.classList.toggle("hide-cp",prefs.cp===false);root.classList.toggle("hide-share",prefs.share===false);
  const rows=MeterLogic.rows(view).sort((a,b)=>b.damage-a.damage||a.id-b.id);
  const metric=prefs.metric==="damage"?"damage":"dps",max=Math.max(1,...rows.map(r=>r[metric]||0));
  const header=el("div","meter-header");header.append(el("b","","DPS METER"),el("span","",view?.targetName||"Waiting for combat"),el("span","",MeterLogic.elapsed(view?.duration)));
  const head=el("div","meter-head");for(const t of ["#","Player","CP",metric==="damage"?"DMG":"DPS","%"])head.append(el("span",t==="CP"?"power":t==="%"?"share":"",t));
  const list=el("div","meter-list");rows.forEach((r,i)=>{
   const line=el(onPlayer?"button":"div","meter-row"+(r.own?" own":""));if(onPlayer){line.type="button";line.addEventListener("click",()=>onPlayer(r));}
   line.style.setProperty("--job",MeterLogic.color(r.job));
   const bar=el("span","meter-bar");bar.style.width=Math.max(0,Math.min(100,(r[metric]||0)/max*100))+"%";
   const player=el("span","player"),name=el("span","name",r.name||"Unknown");const job=MeterLogic.job(r.job);
   const icon=el("span","class-icon",job.slice(0,1).toUpperCase()||"?");
   if(iconJobs.has(job)&&!missing.has(job)){const img=el("img");img.alt="";img.src="assets/classes/"+job+".png";img.onload=()=>icon.replaceChildren(img);img.onerror=()=>missing.add(job);}
   player.append(icon,name);line.append(bar,el("span","rank",String(i+1)),player,el("span","power",r.cp?MeterLogic.fmt(r.cp)+" CP":"—"),el("span","",MeterLogic.fmt(r[metric])),el("span","share",Number.isFinite(r.share)?r.share.toFixed(1)+"%":"—"));list.append(line);
  });
  if(!rows.length)list.append(el("div","meter-empty","No confirmed party damage yet"));
  const foot=el("div","meter-footer");foot.append(el("span","",rows.length+" observed · "+(view?.idle?"Ended":"PvE")),el("span","",view?.truncated?"Partial data":"Total "+MeterLogic.fmt(view?.total)));
  root.replaceChildren(header,head,list,foot);
 }
 return {render,el};
})();