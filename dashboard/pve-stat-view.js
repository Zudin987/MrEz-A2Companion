
/* Local, on-demand planner. Never mutates game state or capture settings. */
let pveClassManual=false;
let pveCurrent=null,pveBaseline=null,pveIdentity="",pveLoading=false,pveTabEpoch=0,pveSignature="",pveArmory=null,pveArmoryLoading=false,pveArmoryNotice="",pveManual={},pveManualKey="",pveManualNotice="",pveObservedTitles=[],pveArmoryAt=0,pveMaxPets=false;
const pveFmt=n=>Number.isFinite(n)?n.toLocaleString("en-US",{maximumFractionDigits:1}):"—";
const pveSigned=n=>(n>=0?"+":"")+pveFmt(n);
const pveGet=id=>document.getElementById("pve-"+id);
function pveManualInputs(){return [...document.querySelectorAll("[data-pve-manual]")];}
function pveStorageKey(s){return s?.name&&Number.isInteger(s.server)&&s.server>0?"mrez.pve.collections.v1:"+JSON.stringify([s.server,s.name]):"";}
function pveFillManual(){
 for(const el of pveManualInputs()){const [key,stat]=el.dataset.pveManual.split(":");el.value=pveManual[key]?.[stat]??"";}
}
function pveLoadManual(s){
 const key=pveStorageKey(s);pveManualKey=key;pveManualNotice="";pveManual={};pveObservedTitles=[];pveMaxPets=false;
 try{if(key){const saved=JSON.parse(localStorage.getItem(key)||"{}");pveManual=PveStatModel.validateManual(saved.totals);pveMaxPets=saved.maxPets===true;pveObservedTitles=Array.isArray(saved.titles)?saved.titles.filter(t=>Number.isInteger(t?.id)&&typeof t.name==="string"&&typeof t.category==="string"&&Array.isArray(t.equipped)).slice(0,100):[];}}
 catch{pveManualNotice="Saved collection data could not be read.";}
 pveFillManual();
}
function pvePersistManual(totals){
 if(!pveManualKey)return false;
 try{localStorage.setItem(pveManualKey,JSON.stringify({totals,titles:pveObservedTitles,maxPets:pveMaxPets}));return true;}
 catch{pveManualNotice="Could not save to this PC. Previous totals retained.";return false;}
}
function pvePets(){return PveStatModel.resolvePets(pveCurrent?.pets,pveMaxPets);}
function pveReadArmory(s){
 pveArmory=null;pveArmoryAt=0;pveArmoryNotice="";
 try{const key=PveStatModel.armoryCacheKey(s);if(!key)return;
  const entry=PveStatModel.validArmoryCache(JSON.parse(localStorage.getItem(key)||"null"),s);
  if(entry){pveArmory=entry.snapshot;pveArmoryAt=entry.at;}
 }catch{pveArmoryNotice="Saved import could not be read. Import again to refresh.";}
}
function pveSaveArmory(snapshot,at){
 const key=PveStatModel.armoryCacheKey(snapshot);
 if(!key)return false;
 try{localStorage.setItem(key,JSON.stringify({snapshot,at}));return true;}catch{return false;}
}
function pveSaveManual(clear=false){
 if(!pveCurrent?.base||!pveManualKey)return;
 const automatic=pvePets();
 const draft={};
 if(!clear&&pveManual.petOwned){for(const stat of ["acc","crit"]){if(PveStatModel.petComplete(automatic,stat)&&Number.isFinite(pveManual.petOwned[stat]))(draft.petOwned??={})[stat]=pveManual.petOwned[stat];}}
 if(!clear)for(const el of pveManualInputs()){
  if(el.disabled)continue;
  if(el.value==="")continue;
  if(!el.validity.valid||!Number.isFinite(el.valueAsNumber)){pveManualNotice="Enter flat values between 0 and 10,000, or leave blank.";el.reportValidity();pveRender();return;}
  const [key,stat]=el.dataset.pveManual.split(":");(draft[key]??={})[stat]=el.valueAsNumber;
 }
 const checked=PveStatModel.validateManual(draft);
 const conflict=["acc","crit"].some(stat=>{const d=PveStatModel.distribution(pveCurrent.base,pveCurrent.genus,stat,pveArmory,checked,pvePets());return d?.invalid||d?.manualConflict||d?.armoryConflict;});
 if(conflict&&!clear){pveManualNotice="Totals conflict with the current game snapshot or import. Refresh the import or check the values; nothing saved.";pveRender();return;}
 if(pvePersistManual(checked)){pveManual=checked;pveFillManual();pveManualNotice=clear?"Collection totals cleared.":"Collection totals saved on this PC.";}
 pveRender();
}
function pveRememberTitles(snapshot){
 const known=new Map(pveObservedTitles.map(t=>[t.id,t]));
 for(const t of PveStatModel.equippedTitles(snapshot))known.set(t.id,{id:t.id,name:t.name,category:t.category,equipped:t.equipped});
 pveObservedTitles=[...known.values()].slice(-100);
 if(pveManualKey&&!pvePersistManual(pveManual))pveManualNotice="Title references could not be saved; imported effects remain visible.";
}
function pveClear(){pveClassManual=false;pveLoadManual(null);pveCurrent=null;pveBaseline=null;pveIdentity="";pveSignature="";pveArmory=null;pveArmoryAt=0;pveArmoryNotice="";pveGet("class").disabled=false;pveGet("class").value="Unknown / other";pveRender();}
function pveRow(parent,values){const tr=document.createElement("tr");for(const [i,v] of values.entries()){const c=document.createElement(i===0?"th":"td");if(i===0)c.scope="row";c.textContent=v;tr.append(c);}parent.append(tr);}
function pveOptions(){return {aura:pveGet("aura").value,food:pveGet("food").value,foodValue:Math.max(0,Math.min(2000,Number(pveGet("food-value").value)||0)),pos:pveGet("position").value,doom:pveGet("doom").checked,ranger:pveGet("class").value==="Ranger"&&pveGet("precision").checked,bow:pveGet("class").value==="Ranger"&&pveGet("bow").checked,accord:pveGet("accord").checked,deltaA:Math.max(-5000,Math.min(5000,Number(pveGet("delta-a").value)||0)),deltaC:Math.max(-5000,Math.min(5000,Number(pveGet("delta-c").value)||0))};}
function pveEffectCard(parent,title,lines,source,owned){
 const card=make("div","pve-effect-card"),heading=make("strong","",title);
 card.append(heading,make("small","pve-muted",source));
 const body=make("p","",Array.isArray(lines)&&lines.length?lines.join(" · "):"Effect data unavailable.");
 card.append(body);
 if(Array.isArray(owned)&&owned.length)card.append(make("small","pve-muted","Listed owned lines (scope not confirmed; not counted): "+owned.join(" · ")));
 parent.append(card);
}
function pveRenderEffects(){
 const root=pveGet("equipped-effects"),snapshot=pveArmory?.collections,M=PveStatModel;root.replaceChildren();
 if(!snapshot)root.append(make("p","pve-muted","Import your public profile to see equipped titles and the actual wing, not its skin."));
 else{
  const accepted=M.equippedTitles(pveArmory),titles=Array.isArray(snapshot.titles)?snapshot.titles:[];
  if(!titles.length)root.append(make("p","pve-muted","Equipped title effects unavailable in this response."));
  for(const t of titles)pveEffectCard(root,t.name+(t.category?" · "+t.category:""),t.equipped,accepted.includes(t)?"Official listed equipped effects":"Official listed effects · attribution not verified",t.listedOwned);
  if(Number.isInteger(snapshot.titleOwnedCount))root.append(make("small","pve-muted","Titles owned: "+snapshot.titleOwnedCount+(Number.isInteger(snapshot.titleTotalCount)?" / "+snapshot.titleTotalCount:"")+" · complete owned rating totals not verified."));
  if(snapshot.wing){const wing=M.wingEffects(snapshot.wing);pveEffectCard(root,snapshot.wing.name+(Number.isInteger(snapshot.wing.enchant)?" · +"+snapshot.wing.enchant:""),wing?.lines,wing?.source||"Official equipped wing identity · no matching effect reference");}
  if(snapshot.pet)pveEffectCard(root,snapshot.pet.name+(Number.isInteger(snapshot.pet.level)?" · Lv. "+snapshot.pet.level:""),null,"Official active pet/mount · collection effects are independent of the active pet");
 }
 const pet=pvePets();
 if(pet){
  const status=pet.confirmed?"User-confirmed maxed collection":pet.groups?.some(g=>!g.complete)?"Partial detected collection":"Automatic collection";
  pveEffectCard(root,"Pet / mount Owned Effects",["Accuracy Bonus +"+pet.acc,"Critical Hit +"+pet.crit,"Precision +"+pet.precision],status+" · "+pet.count+" normal owned pets · Precision conversion not attributed.");
  for(const g of pet.groups||[]){
   const label=g.genus[0].toUpperCase()+g.genus.slice(1),effect={acc:"Accuracy Bonus",crit:"Critical Hit",precision:"Precision",evasion:"Evasion"}[g.key];
   pveEffectCard(root,label,[g.maxed+" / "+g.max+" at Lv. 3",g.owned+" owned",effect+" +"+g.bonus],g.complete?"Collection coverage confirmed":"Partial · known pets only");
  }
  if(pet.unknown>0)root.append(make("p","pve-muted",pet.unknown+" unrecognized owned IDs; Special pets excluded. Recognized groups remain available."));
 }else root.append(make("p","pve-muted","Pet list not captured. Log in with Companion open, confirm a fully maxed collection below, or enter actual totals."));

 const reference=pveGet("wing-reference"),previous=reference.value;
 reference.replaceChildren();const placeholder=make("option","","Select a wing");placeholder.value="";reference.append(placeholder);
 for(const w of M.wingReference){const opt=make("option","",w.name);opt.value=String(w.ids[0]);reference.append(opt);}
 reference.value=previous;
 const selected=M.wingReference.find(w=>String(w.ids[0])===reference.value),current=M.wingEffects(snapshot?.wing);
 const parts=selected?[selected.lines.join(" · ")]:[];
 if(selected&&current){
  const a=M.effectRatings(current.lines),b=M.effectRatings(selected.lines);
  parts.push("Raw change vs imported wing: "+pveSigned(b.acc-a.acc)+" Accuracy · "+pveSigned(b.crit-a.crit)+" Crit Hit · "+pveSigned(b.pve-a.pve)+" PvE Accuracy.");
 }
 pveGet("wing-reference-result").textContent=parts.join(" ")||"Select a supported wing to inspect its equipped effects.";
 const titleSelect=pveGet("title-reference"),prior=titleSelect.value;titleSelect.replaceChildren();
 const empty=make("option","","Select a previously imported title");empty.value="";titleSelect.append(empty);
 for(const title of pveObservedTitles){const opt=make("option","",title.name+" · "+title.category);opt.value=String(title.id);titleSelect.append(opt);}
 titleSelect.value=prior;
 const title=pveObservedTitles.find(t=>String(t.id)===titleSelect.value);
 const comparison=title&&M.equippedTitles(pveArmory).find(t=>t.category===title.category);
 let result=title?title.equipped.join(" · "):"Titles are remembered as you import them while equipped. A complete Global title catalogue is not yet verified.";
 if(title&&comparison){const a=M.effectRatings(comparison.equipped),b=M.effectRatings(title.equipped);result+=" · Raw change vs same-category title: "+pveSigned(b.acc-a.acc)+" Accuracy · "+pveSigned(b.crit-a.crit)+" Crit Hit · "+pveSigned(b.pve-a.pve)+" PvE Accuracy.";}
 pveGet("title-reference-result").textContent=result;
}
function pveRender(){
 const M=PveStatModel, boss=M.catalog.find(x=>x.id===pveGet("target").value)||M.catalog[0], base=pveCurrent?.base||null, opt=pveOptions(), live=M.scenario(base,{pos:opt.pos}),sim=M.scenario(pveBaseline?.base,opt);
 pveGet("context").textContent=boss.note;
 const detected=M.mapTarget(pveCurrent?.map);pveGet("map-hint").textContent=detected?"Supported instance detected · final/group benchmark, not a confirmed current boss.":"Planning mode · choose an encounter manually.";
 pveGet("acc-basis").textContent=boss.accBasis==="raw"&&live?"Comparison uses "+pveFmt(live.accuracyRaw)+" before rating increase (source basis).":"Comparison uses effective rating; approximate community reference.";
 pveGet("identity").textContent=pveCurrent?.name?(pveCurrent.name+(pveCurrent.class?" · "+M.displayClass(pveCurrent.class):"")):"Waiting for character";
 pveGet("class-hint").textContent=({Cleric:"Condemnation opens for 2 s after Debilitating Mark or 3 s after Chain of Torment. Specialty 4 grants +300 Skill Critical Hit; Specialty 5 removes its cooldown within the window. Earth Punishment Specialty 1 shortens the DoT interval, rather than guaranteeing Condemnation crit. Voice of Doom is a target-only window.",Templar:"Some specializations bypass avoidance or guarantee critical hits; frontal attack conditions matter.",Ranger:"Precision and Bow of Blessing are temporary rating bonuses, not sustained baseline stats.",Assassin:"Back-attack bonuses and crit-triggered effects change the value of ratings.",Chanter:"Undefeated Mantra Specialty 2 grants +5% Critical Damage Boost instead of Accuracy; damage boost is not a rating. The +100 Crit preview is an unverified legacy assumption; confirm the relevant skill and specialization.",Spiritmaster:"Summons and periodic attacks may have different rating behavior; ordinary hit targets are not summon-specific.",Gladiator:"Skill-dependent block bypass and guaranteed crit can change upgrade value.",Sorcerer:"Skill-specific bonuses and burst windows can change upgrade value.",Brawler:"Gauntlets and Rage/Rampage are class-specific; rating targets and temporary effects require current Global evidence."})[pveGet("class").value]||"Class-specific advice is unavailable until your class is known.";
 pveGet("capture").textContent=base?"Game snapshot · may include active buffs":pveCurrent?"Incomplete game stat sheet · log in again if needed":"Waiting for game telemetry";
 pveGet("armory-refresh").disabled=!base||pveArmoryLoading;
 pveGet("armory-clear").disabled=!pveArmory||pveArmoryLoading;
 const manualEnabled=!!base&&!!pveManualKey,pet=pvePets();
 const autoAcc=M.petComplete(pet,"acc"),autoCrit=M.petComplete(pet,"crit");
 for(const el of pveManualInputs()){const [key,stat]=el.dataset.pveManual.split(":");el.disabled=!manualEnabled||(key==="petOwned"&&(stat==="acc"&&autoAcc||stat==="crit"&&autoCrit));}
 pveGet("pet-maxed").disabled=!manualEnabled;pveGet("pet-maxed").checked=pveMaxPets;
 pveGet("manual-pet-row").hidden=autoAcc&&autoCrit&&!pveManual.petOwned?.pve;pveGet("manual-save").disabled=!manualEnabled;pveGet("manual-clear").disabled=!manualEnabled;
 pveGet("manual-state").textContent=pveManualNotice|| (manualEnabled?"Optional · saved per character and server.":"Connect a character with a complete stat sheet to enter collection totals.");
 pveGet("armory-last").textContent=pveArmoryAt?"Last imported: "+new Date(pveArmoryAt).toLocaleString()+" · saved on this PC"+(Date.now()-pveArmoryAt>86400000?" · older than 24h; refresh if your gear changed":""):"Last imported: Never";
 pveGet("armory-refresh").textContent=pveArmory?"Refresh public gear":"Import public gear";
 pveGet("armory-state").textContent=pveArmoryLoading?"Reading public armory… equipment slots are requested sequentially.":pveArmoryNotice|| (pveArmory?`${pveArmory.items.length}/${pveArmory.slotCount} equipment details · ${pveArmory.boards.length}/${pveArmory.boardCount??"?"} boards · snapshot may lag the game.`:"Optional: retrieve your public character equipment and board details from NCSOFT. No automatic network polling.");
 pveGet("baseline").disabled=!base;pveGet("clear-baseline").disabled=!pveBaseline;
 pveGet("raw-main").textContent=base?pveFmt(base.weapon)+" weapon + "+pveFmt(base.bonus)+" bonus + "+pveFmt(base.pve)+" PvE; accuracy multiplier ×"+pveFmt(base.af)+" · crit "+pveFmt(base.crit)+" ×"+pveFmt(base.cf):"Not yet available";
 pveGet("raw-position").textContent=base?"Front +"+pveFmt(base.front)+" · Back +"+pveFmt(base.back):"Not yet available";
 pveGet("baseline-state").textContent=pveBaseline?"Unbuffed snapshot confirmed by you · "+new Date(pveBaseline.at).toLocaleTimeString():"Capture an unbuffed snapshot before adding simulated buffs. Remove existing food and aura first.";
 pveGet("precision-row").hidden=pveGet("class").value!=="Ranger";pveGet("bow-row").hidden=pveGet("class").value!=="Ranger";
 pveGet("food-value").disabled=opt.food==="none";
 pveGet("food-value").parentElement.hidden=opt.food==="none";
 for(const [key,val,range] of [["acc",live?.accuracy,boss.acc],["crit",live?.critical,boss.crit]]){
  const card=pveGet(key+"-card"),comparison=key==="acc"?M.compareAccuracy(live,boss):val,state=M.assessment(comparison,range);
  pveGet(key+"-value").textContent=pveFmt(val);pveGet(key+"-target").textContent=range?(range[0]===range[1]?"~"+pveFmt(range[0]):pveFmt(range[0])+"–"+pveFmt(range[1])):"Unverified";
  pveGet(key+"-status").textContent=state.label;card.dataset.state=state.kind;
  pveGet(key+"-bar").style.width=(range&&Number.isFinite(comparison)?Math.min(100,Math.max(0,comparison/range[1]*100)):0)+"%";
 }
 const body=pveGet("scenario-body");body.replaceChildren();
 const rows=[["Current observed",live],["Confirmed unbuffed",M.scenario(pveBaseline?.base,{pos:opt.pos})],["Party aura",M.scenario(pveBaseline?.base,{pos:opt.pos,aura:opt.aura})],["Aura + food",M.scenario(pveBaseline?.base,{pos:opt.pos,aura:opt.aura,food:opt.food,foodValue:opt.foodValue})],["Full hypothetical scenario",sim]];
 for(const [name,v] of rows)pveRow(body,[name,pveFmt(v?.accuracy),pveFmt(v?.critical),v?(M.assessment(M.compareAccuracy(v,boss),boss.acc).kind==="good"&&M.assessment(v.critical,boss.crit).kind==="good"?"Both references met":"See benchmark ranges"):"—"]);
 pveGet("delta-result").textContent=sim?"Simulated vs confirmed baseline: "+pveSigned(sim.accuracy-pveBaseline.base.accuracy)+" accuracy · "+pveSigned(sim.critical-M.scenario(pveBaseline.base,{pos:opt.pos}).critical)+" crit equivalent":"Simulation unavailable until a baseline is confirmed.";
 const stat=pveGet("distribution-stat").value,d=M.distribution(base,pveCurrent?.genus,stat,pveArmory,pveManual,pvePets()),chart=pveGet("sources"),details=pveGet("board-body");chart.replaceChildren();details.replaceChildren();
 if(!d||d.invalid){chart.textContent=d?.invalid?"Genus and live ratings disagree. Refresh the Genus window; no source estimate shown.":"Awaiting a complete stat sheet and active Genus data.";pveGet("attribution").textContent="—";}
 else{
  pveGet("attribution").textContent=d.petConflict?"Automatic pet ratings conflict with the current stat sheet; excluded.":d.armoryConflict?"Armory figures conflict with live ratings; imported and manual figures excluded.":d.manualConflict?"Saved collection totals exceed the unexplained ratings; excluded until corrected.":pveArmory?"Provisional armory effects + live Genus + saved collections + residual":d.genusKnown?"Active Genus lines + saved collections + residual":"No Genus snapshot yet · saved collections and residual";
  const labels={2:"Cogni",3:"Fera",4:"Natura",5:"Varian",6:"Special"};
  for(const row of d.rows){const line=make("div","pve-source"),head=make("div","pve-source-head"),meter=make("div","pve-track"),fill=make("span","pve-fill");head.append(make("span","",row.name),make("strong","",pveSigned(row.value)));fill.style.width=(d.total>0?Math.min(100,Math.max(0,row.value/d.total*100)):0)+"%";if(row.name.startsWith("Unattributed"))fill.classList.add("pve-unknown");meter.append(fill);line.append(head,meter);chart.append(line);}
  for(const row of d.boards)pveRow(details,[labels[row.id]||"Board "+row.id,pveFmt(row.direct),pveFmt(row.pve)]);
 }
 pveRenderEffects();
}
async function pveRefresh(){
 if(activeTab!=="pve-stat"||workspaceHidden||document.hidden||pveLoading||!invoke)return;
 if(gameState!=="connected"){pveClear();return;}
 const epoch=pveTabEpoch;pveLoading=true;
 try{
  const s=await readNative("companion_pve_stats");
  if(epoch!==pveTabEpoch||activeTab!=="pve-stat"||workspaceHidden||document.hidden)return;
  if(!s?.name||!s?.actor){pveClear();return;}
  const identity=JSON.stringify([s.name,s.server,s.actor]);
  if(identity!==pveIdentity){pveClassManual=false;pveBaseline=null;pveIdentity=identity;pveLoadManual(s);pveReadArmory(s);pveGet("class").value="Unknown / other";}
  const displayClass=PveStatModel.displayClass(s.class);
   if(!pveClassManual&&displayClass&&[...pveGet("class").options].some(o=>o.value===displayClass))pveGet("class").value=displayClass;pveGet("class").disabled=false;
  const signature=JSON.stringify(s);if(signature===pveSignature)return;pveSignature=signature;
  pveCurrent={...s,base:PveStatModel.decode(s)};const detected=PveStatModel.mapTarget(s.map);if(detected&&pveGet("follow-map").checked)pveGet("target").value=detected;pveRender();
 }catch{if(epoch===pveTabEpoch&&activeTab==="pve-stat"){pveClear();pveGet("capture").textContent="Stat snapshot unavailable · retrying while this page is open";}}
 finally{pveLoading=false;}
}
async function pveLoadArmory(){
 if(!pveCurrent?.base||pveArmoryLoading||!invoke||workspaceHidden||document.hidden||activeTab!=="pve-stat"||gameState!=="connected")return;
 const epoch=pveTabEpoch,identity=pveIdentity;
 pveArmoryLoading=true;pveArmoryNotice="";pveRender();
 try{
  const s=await invoke("companion_pve_armory");
  const at=Date.now();
  if(!s||JSON.stringify([s.name,s.server,s.actor])!==identity||!PveStatModel.validArmoryCache({snapshot:s,at},s))throw Error("Armory snapshot identity or shape was not verified.");
  const saved=pveSaveArmory(s,at);
  if(epoch!==pveTabEpoch||identity!==pveIdentity||activeTab!=="pve-stat")return;
  pveArmory=s;pveArmoryAt=at;pveRememberTitles(s);
  if(!saved)pveArmoryNotice="Imported, but local saving failed; the previous saved import is retained.";

 }catch(e){if(epoch===pveTabEpoch&&identity===pveIdentity)pveArmoryNotice=String(e?.message||e).slice(0,200);}
 finally{pveArmoryLoading=false;if(activeTab==="pve-stat")pveRender();}
}
function pveMount(){
 const target=pveGet("target");for(const b of PveStatModel.catalog){const opt=make("option","",b.name);opt.value=b.id;target.append(opt);}
 for(const id of ["target","position","class","aura","food","food-value","doom","precision","bow","accord","delta-a","delta-c","distribution-stat"])pveGet(id).addEventListener("input",pveRender);
 pveGet("class").addEventListener("change",()=>{pveClassManual=true;pveRender();});
 pveGet("target").addEventListener("change",()=>{pveGet("follow-map").checked=false;pveRender();});
 pveGet("follow-map").addEventListener("change",()=>{const id=PveStatModel.mapTarget(pveCurrent?.map);if(id&&pveGet("follow-map").checked)pveGet("target").value=id;pveRender();});
 pveGet("baseline").onclick=()=>{if(!pveCurrent?.base)return;pveBaseline={base:{...pveCurrent.base},at:Date.now()};pveRender();};
 pveGet("clear-baseline").onclick=()=>{pveBaseline=null;pveRender();};
 pveGet("armory-refresh").onclick=()=>void pveLoadArmory();
 pveGet("armory-clear").onclick=()=>{
  try{const key=PveStatModel.armoryCacheKey(pveCurrent);if(!key)return;localStorage.removeItem(key);pveArmory=null;pveArmoryAt=0;pveArmoryNotice="";}catch{pveArmoryNotice="Could not clear saved import. Previous import retained.";}pveRender();
 };
 pveGet("pet-maxed").onchange=()=>{
  const previous=pveMaxPets;pveMaxPets=pveGet("pet-maxed").checked;
  if(!pvePersistManual(pveManual))pveMaxPets=previous;
  pveRender();
 };
 pveGet("manual-save").onclick=()=>pveSaveManual();
 pveGet("manual-clear").onclick=()=>pveSaveManual(true);
 pveGet("wing-reference").onchange=pveRenderEffects;
 pveGet("title-reference").onchange=pveRenderEffects;
 pveGet("back").onclick=()=>nav("meter");
 pveRender();
}
pveMount();

