
/* Local, on-demand planner. Never mutates game state or capture settings. */
let pveCurrent=null,pveBaseline=null,pveIdentity="",pveLoading=false,pveTabEpoch=0,pveSignature="",pveArmory=null,pveArmoryLoading=false,pveArmoryNotice="";
const pveFmt=n=>Number.isFinite(n)?n.toLocaleString("en-US",{maximumFractionDigits:1}):"—";
const pveSigned=n=>(n>=0?"+":"")+pveFmt(n);
const pveGet=id=>document.getElementById("pve-"+id);
function pveClear(){pveCurrent=null;pveBaseline=null;pveIdentity="";pveSignature="";pveArmory=null;pveArmoryNotice="";pveGet("class").disabled=false;pveGet("class").value="Unknown / other";pveRender();}
function pveRow(parent,values){const tr=document.createElement("tr");for(const [i,v] of values.entries()){const c=document.createElement(i===0?"th":"td");if(i===0)c.scope="row";c.textContent=v;tr.append(c);}parent.append(tr);}
function pveOptions(){return {aura:pveGet("aura").value,food:pveGet("food").value,foodValue:Math.max(0,Math.min(2000,Number(pveGet("food-value").value)||0)),pos:pveGet("position").value,doom:pveGet("doom").checked,ranger:pveGet("class").value==="Ranger"&&pveGet("precision").checked,bow:pveGet("class").value==="Ranger"&&pveGet("bow").checked,accord:pveGet("accord").checked,deltaA:Math.max(-5000,Math.min(5000,Number(pveGet("delta-a").value)||0)),deltaC:Math.max(-5000,Math.min(5000,Number(pveGet("delta-c").value)||0))};}
function pveRender(){
 const M=PveStatModel, boss=M.catalog.find(x=>x.id===pveGet("target").value)||M.catalog[0], base=pveCurrent?.base||null, opt=pveOptions(), live=M.scenario(base,{pos:opt.pos}),sim=M.scenario(pveBaseline?.base,opt);
 pveGet("context").textContent=boss.note;
 const detected=M.mapTarget(pveCurrent?.map);pveGet("map-hint").textContent=detected?"Supported instance detected · final/group benchmark, not a confirmed current boss.":"Planning mode · choose an encounter manually.";
 pveGet("acc-basis").textContent=boss.accBasis==="raw"&&live?"Comparison uses "+pveFmt(live.accuracyRaw)+" before rating increase (source basis).":"Comparison uses effective rating; approximate community reference.";
 pveGet("identity").textContent=pveCurrent?.name?(pveCurrent.name+(pveCurrent.class?" · "+pveCurrent.class:"")):"Waiting for character";
 pveGet("class-hint").textContent=({Cleric:"Guaranteed and conditional crit can lower the value of additional crit. Voice of Doom is a target-only window.",Templar:"Some specializations bypass avoidance or guarantee critical hits; frontal attack conditions matter.",Ranger:"Precision and Bow of Blessing are temporary rating bonuses, not sustained baseline stats.",Assassin:"Back-attack bonuses and crit-triggered effects change the value of ratings.",Chanter:"Mantra must have the relevant specializations; do not assume a second aura stacks.",Spiritmaster:"Summons and periodic attacks may have different rating behavior; ordinary hit targets are not summon-specific.",Gladiator:"Skill-dependent block bypass and guaranteed crit can change upgrade value.",Sorcerer:"Skill-specific bonuses and burst windows can change upgrade value."})[pveGet("class").value]||"Class-specific advice is unavailable until your class is known.";
 pveGet("capture").textContent=base?"Game snapshot · may include active buffs":pveCurrent?"Incomplete game stat sheet · log in again if needed":"Waiting for game telemetry";
 pveGet("armory-refresh").disabled=!base||pveArmoryLoading;
 pveGet("armory-clear").disabled=!pveArmory;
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
 const stat=pveGet("distribution-stat").value,d=M.distribution(base,pveCurrent?.genus,stat,pveArmory),chart=pveGet("sources"),details=pveGet("board-body");chart.replaceChildren();details.replaceChildren();
 if(!d||d.invalid){chart.textContent=d?.invalid?"Genus and live ratings disagree. Refresh the Genus window; no source estimate shown.":"Awaiting a complete stat sheet and active Genus data.";pveGet("attribution").textContent="—";}
 else{
  pveGet("attribution").textContent=d.armoryConflict?"Armory figures conflict with live ratings; excluded.":pveArmory?"Provisional armory lines + live Genus + residual":d.genusKnown?"Active Genus lines + residual":"No Genus snapshot yet";
  const labels={2:"Cogni",3:"Fera",4:"Natura",5:"Varian",6:"Special"};
  for(const row of d.rows){const line=make("div","pve-source"),head=make("div","pve-source-head"),meter=make("div","pve-track"),fill=make("span","pve-fill");head.append(make("span","",row.name),make("strong","",pveSigned(row.value)));fill.style.width=(d.total>0?Math.min(100,Math.max(0,row.value/d.total*100)):0)+"%";if(row.name.startsWith("Unattributed"))fill.classList.add("pve-unknown");meter.append(fill);line.append(head,meter);chart.append(line);}
  for(const row of d.boards)pveRow(details,[labels[row.id]||"Board "+row.id,pveFmt(row.direct),pveFmt(row.pve)]);
 }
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
  if(identity!==pveIdentity){pveBaseline=null;pveArmory=null;pveArmoryNotice="";pveIdentity=identity;pveGet("class").value="Unknown / other";}
  if(s.class&&[...pveGet("class").options].some(o=>o.value===s.class)){pveGet("class").value=s.class;pveGet("class").disabled=true;}else pveGet("class").disabled=false;
  const signature=JSON.stringify(s);if(signature===pveSignature)return;pveSignature=signature;
  pveCurrent={...s,base:PveStatModel.decode(s)};const detected=PveStatModel.mapTarget(s.map);if(detected&&pveGet("follow-map").checked)pveGet("target").value=detected;pveRender();
 }catch{if(epoch===pveTabEpoch&&activeTab==="pve-stat"){pveClear();pveGet("capture").textContent="Stat snapshot unavailable · retrying while this page is open";}}
 finally{pveLoading=false;}
}
async function pveLoadArmory(){
 if(!pveCurrent?.base||pveArmoryLoading||!invoke||workspaceHidden||document.hidden||activeTab!=="pve-stat"||gameState!=="connected")return;
 const epoch=pveTabEpoch,identity=pveIdentity;
 pveArmoryLoading=true;pveArmory=null;pveArmoryNotice="";pveRender();
 try{
  const s=await invoke("companion_pve_armory");
  if(epoch!==pveTabEpoch||identity!==pveIdentity||activeTab!=="pve-stat"||workspaceHidden||document.hidden||gameState!=="connected")return;
  if(!s||JSON.stringify([s.name,s.server,s.actor])!==identity||!Array.isArray(s.items)||!Array.isArray(s.boards))throw Error("Armory snapshot identity or shape was not verified.");
  pveArmory=s;
 }catch(e){if(epoch===pveTabEpoch&&identity===pveIdentity)pveArmoryNotice=String(e?.message||e).slice(0,200);}
 finally{pveArmoryLoading=false;if(activeTab==="pve-stat")pveRender();}
}
function pveMount(){
 const target=pveGet("target");for(const b of PveStatModel.catalog){const opt=make("option","",b.name);opt.value=b.id;target.append(opt);}
 for(const id of ["target","position","class","aura","food","food-value","doom","precision","bow","accord","delta-a","delta-c","distribution-stat"])pveGet(id).addEventListener("input",pveRender);
 pveGet("target").addEventListener("change",()=>{pveGet("follow-map").checked=false;pveRender();});
 pveGet("follow-map").addEventListener("change",()=>{const id=PveStatModel.mapTarget(pveCurrent?.map);if(id&&pveGet("follow-map").checked)pveGet("target").value=id;pveRender();});
 pveGet("baseline").onclick=()=>{if(!pveCurrent?.base)return;pveBaseline={base:{...pveCurrent.base},at:Date.now()};pveRender();};
 pveGet("clear-baseline").onclick=()=>{pveBaseline=null;pveRender();};
 pveGet("armory-refresh").onclick=()=>void pveLoadArmory();
 pveGet("armory-clear").onclick=()=>{pveArmory=null;pveArmoryNotice="";pveRender();};
 pveGet("back").onclick=()=>nav("meter");
 pveRender();
}
pveMount();
