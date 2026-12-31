// Reuses the existing native snapshot. Preferences and estimates are isolated
// from legacy tracker settings. Only explicit local observations start timers.
window.comboController=(()=>{
 const M=CombatCombos,el=id=>document.getElementById(id),node=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text||""});
 let data={characters:{}},cache={},identity="",draft=null,previousBuffs=null,previousCasts=new Map(),previousHits=new Map(),previousTriggers=new Map(),castBaseline=false,buffBaseline=false,lastGame=new Map(),states=new Map(),known={skill:new Map(),buff:new Map()},context=false,loaded=false,cacheDirty=false,nextSave=0,previewUntil=0,previewTimer=0,learning=null;
 const output=Companion.preference(v=>a2.storage.set("combat-combos-v1",v),el("combo-save-state"));
 const writeCache=Companion.latest(v=>a2.storage.set("combo-deadlines-v1",v),err=>{if(err){cacheDirty=true;Companion.put(el("combo-status"),"Timer estimates could not be saved.");}});
 const overlays=Array.from({length:M.MAX_SLOTS+1},(_,i)=>Companion.overlay(i?"combo-"+i:"combos",{width:i?330:670,height:i?106:620},feedback));
 const getCombos=()=>Object.hasOwn(data.characters,identity)?data.characters[identity]:[];
 const getCache=()=>identity&&Object.hasOwn(cache,identity)?cache[identity]:{};
 function switchIdentity(next){
  if(identity===next)return;
  identity=next;draft=null;learning=null;states.clear();previousBuffs=null;previousCasts.clear();previousHits.clear();previousTriggers.clear();buffBaseline=false;castBaseline=false;lastGame.clear();known.skill.clear();known.buff.clear();
  drawEditor();drawList();
 }
 function safeSet(obj,key,value){Object.defineProperty(obj,key,{value,writable:true,configurable:true,enumerable:true});}
 function ensureCache(){if(!Object.hasOwn(cache,identity)){if(Object.keys(cache).length>=M.MAX_CHARACTERS)delete cache[Object.keys(cache)[0]];safeSet(cache,identity,{});}return cache[identity];}
 function persist(now){if(cacheDirty&&now>=nextSave){cacheDirty=false;nextSave=now+5000;void writeCache(structuredClone(cache));}}
 function remember(r,end,at,source){if(!identity||!Number.isFinite(end)||end<at||end>at+M.MAX_CD)return;const c=ensureCache(),old=c[r.id];if(old&&old.source===source&&Math.abs(old.end-end)<800)return;if(!Object.hasOwn(c,r.id)&&Object.keys(c).length>=128)delete c[Object.keys(c)[0]];c[r.id]={end,at,source};cacheDirty=true;}
 function currentRules(){return getCombos().filter(c=>c.enabled).flatMap(c=>c.rules).filter(r=>r.kind==="skill");}
 function sample(s){
  if(!loaded)return;
  const now=Date.now();if(s.identity)switchIdentity(s.identity);
  context=!!(s.game&&s.identity&&s.identity===identity&&!s.dead);
  if(!context){learning=null;previousBuffs=null;previousCasts.clear();previousHits.clear();previousTriggers.clear();buffBaseline=false;lastGame.clear();castBaseline=false;states.clear();render(s);persist(now);return;}
  const skills=new Map(s.rows.map(r=>[r.id,r])),buffs=new Map(s.buffs.map(r=>[r.id,r]));
  for(const [key,list] of [["skill",s.rows],["buff",s.buffs]])for(const r of list){if(known[key].size>=128&&!known[key].has(r.id))known[key].delete(known[key].keys().next().value);known[key].set(r.id,r.name);}
  if(learning&&modes.buffs&&draft?.id===learning.combo&&previousBuffs){
   const added=[...buffs].filter(([id,b])=>!previousBuffs.has(id)&&(!learning.effect||b.ownRemaining>0));
   if(now>learning.until){learning=null;Companion.put(el("combo-status"),"Learning timed out. Try again or choose a discovered buff.");}
   else if(added.length){const rule=draft.rules.includes(learning.rule)?learning.rule:null;if(added.length===1&&rule){const [id,b]=added[0];if(learning.effect)rule.effect=id;else{rule.id=id;rule.name=b.name;}Companion.put(el("combo-status"),"Learned "+b.name+". Verify the effect before saving.");}else Companion.put(el("combo-status"),"Multiple buffs appeared. Select the intended effect from the discoveries.");learning=null;drawEditor();}
  }
  const casts=new Map((Array.isArray(s.casts)?s.casts:[]).filter(r=>M.validId(r?.id)&&Number.isFinite(r.at)).map(r=>[r.id,r.at]));
  const hits=new Map((Array.isArray(s.hits)?s.hits:[]).filter(r=>M.validId(r?.id)&&Number.isFinite(r.at)).map(r=>[r.id,r.at]));
  const triggers=(Array.isArray(s.buffTriggers)?s.buffTriggers:[]).filter(r=>M.validId(r?.id)&&(r.skill==null||M.validId(r.skill))&&Number.isFinite(r.at));
  for(const r of currentRules()){
   const row=skills.get(r.id),old=lastGame.get(r.id),cast=casts.get(r.id);
   if(row&&row.remaining>0&&!row.chargeTracked&&modes.cooldowns){remember(r,now+row.remaining,now,"game");}
   else if(r.manual>0&&r.trigger==="cast"&&castBaseline&&cast&&cast>now-2500&&cast<=now+1000&&previousCasts.get(r.id)!==cast){remember(r,cast+r.manual,cast,"manual");}
   else if(r.manual>0&&r.trigger==="hit"&&castBaseline&&modes.cooldowns){
    const at=M.hitTrigger(r,hits.get(r.id),previousHits.get(r.id),getCache()[r.id],now);if(at!==null)remember(r,at+r.manual,at,"manual");
   }
   else if(r.manual>0&&r.trigger==="buff"&&buffBaseline&&modes.buffs){
    const at=M.buffTrigger(r,triggers,previousTriggers,now);if(at!==null)remember(r,at+r.manual,at,"manual");
   }
   else if(row&&row.remaining===0&&old>0&&getCache()[r.id]?.source==="game"){remember(r,now,now,"game");}
   if(row)lastGame.set(r.id,row.remaining);
  }
  previousBuffs=modes.buffs?new Set(buffs.keys()):null;previousCasts=casts;previousHits=hits;previousTriggers=new Map(triggers.map(e=>[e.id+":"+String(e.skill),e.at]));castBaseline=modes.cooldowns;buffBaseline=modes.buffs;persist(now);
  render(s);
 }
 function render(s){
  if(!loaded)return;const now=Date.now(),skills=new Map((s.rows||[]).map(r=>[r.id,r])),buffs=new Map((s.buffs||[]).map(r=>[r.id,r])),slots=Array.from({length:M.MAX_SLOTS+1},()=>[]);
  const active=context&&s.game&&!s.dead&&now-(s.sampledAt||now)<4500;
  for(const c of getCombos()){
   const tracking=c.rules.every(r=>r.kind==="skill"?modes.cooldowns&&(r.trigger!=="buff"||modes.buffs):modes.buffs);
   const v=active&&c.enabled&&tracking?M.evaluate(c,skills,buffs,modes.cooldowns?getCache():{},now):{state:active?(c.enabled?"enable tracking":"disabled"):"waiting",remaining:null,met:0,estimated:false};
   const old=states.get(c.id),confirmed=v.state==="ready"&&!v.estimated;
   if(confirmed&&old&&!["waiting","disabled","enable tracking","unknown","setup"].includes(old.state)&&!(old.state==="ready"&&!old.estimated)&&c.sound!=="off"&&!window.companionQuiet){
    if(c.sound==="voice")announce({key:"combos"},c.message||c.name+" ready",{tts:true,voice:c.voice});
    else chime();
   }
   states.set(c.id,v);
   if(active&&c.enabled&&(v.state==="ready"||v.state==="soon"))slots[c.slot].push({id:c.id,name:c.name,icon:c.icon,animation:c.animation,state:v.state,remaining:v.remaining,estimated:v.estimated,met:v.met,total:c.rules.length});
  }
  if(previewUntil>now&&draft)slots[draft.slot]=[{id:"preview",name:draft.name||"Combo preview",icon:draft.icon,animation:draft.animation,state:"ready",remaining:0,estimated:false,met:3,total:3}];
  for(let i=0;i<overlays.length;i++)void overlays[i](slots[i].length?{title:"Combat combos",combos:slots[i],opacity:prefs.opacity}:null);
  if(visible){updateReadings();if(draft)for(const e of el("combo-rules").querySelectorAll("[data-rule-reading]")){const r=draft.rules[Number(e.dataset.ruleReading)];if(!r)continue;const b=buffs.get(r.id);const result=r.kind==="skill"?M.skillState(r,skills.get(r.id),getCache()[r.id],now):{ms:M.buffRemaining(r,b)||null,estimated:false};Companion.put(e,!active||result.ms===null?"Unknown":r.kind==="buff"?Math.ceil(result.ms/1000)+"s active"+(r.kind==="buff"?(b.ownRemaining>0?" · Self":b.otherRemaining>0?" · Other":" · Source unknown"):""):result.ms===0?"Ready"+(result.estimated?" · Est.":""):Math.ceil(result.ms/1000)+"s"+(result.estimated?" · Est.":""));}}
 }
 function chime(){try{const a=new AudioContext(),o=a.createOscillator(),g=a.createGain();o.frequency.value=660;g.gain.setValueAtTime(.12,a.currentTime);g.gain.exponentialRampToValueAtTime(.001,a.currentTime+.2);o.connect(g).connect(a.destination);o.start();o.stop(a.currentTime+.21);o.onended=()=>void a.close();}catch{}}
 function updateReadings(){for(const b of el("combo-list").querySelectorAll("[data-combo-state]")){const v=states.get(b.dataset.comboState);b.dataset.state=v?.state||"waiting";b.dataset.estimated=String(!!v?.estimated);Companion.put(b,v?(v.state==="soon"||v.state==="cooling"?Math.ceil(v.remaining/1000)+"s":v.state)+(v.estimated?" · Est.":""):"Waiting");}}
 function drawList(){
  const list=el("combo-list");list.replaceChildren();for(const c of getCombos()){const b=node("button");b.type="button";b.className="combo-card";b.append(node("strong",c.name),Object.assign(node("small",c.rules.length+" conditions"),{className:"combo-count"}));const status=node("span","Waiting");status.dataset.comboState=c.id;b.append(status);b.onclick=()=>{draft=structuredClone(c);drawEditor();};list.append(b);}
  el("combo-empty").hidden=!!getCombos().length;Companion.put(el("combo-character"),identity?"Profile · "+identity:"Waiting for character");el("combo-new").disabled=!identity||getCombos().length>=M.MAX_COMBOS;updateReadings();
 }
 function bind(id,key,number=false){const e=el(id);e.onchange=()=>{if(draft)draft[key]=number?Number(e.value):e.type==="checkbox"?e.checked:e.value;};}
 for(const [id,key,num] of [["combo-name","name"],["combo-enabled","enabled"],["combo-lead","lead",true],["combo-sound","sound"],["combo-message","message"],["combo-voice","voice"],["combo-animation","animation"],["combo-icon","icon"],["combo-slot","slot",true]])bind(id,key,num);
 function learn(index,effect=false){if(!context||!modes.buffs||!previousBuffs){Companion.put(el("combo-status"),"Enable buff tracking and connect before learning.");return;}learning={combo:draft.id,rule:draft.rules[index],effect,until:Date.now()+15000};Companion.put(el("combo-status"),"Gain only the intended timed effect within 15 seconds. Fallback learning requires your own cast.");}
 function voices(){const e=el("combo-voice"),value=draft?.voice||"";e.replaceChildren(new Option("System default",""));for(const v of (window.speechSynthesis?.getVoices()||[]).filter(v=>v.localService).slice(0,100))e.append(new Option(v.name,v.name));if(value&&![...e.options].some(o=>o.value===value))e.append(new Option(value+" (unavailable)",value));e.value=value;}
 window.speechSynthesis?.addEventListener?.("voiceschanged",voices);
 function drawEditor(){
  delete el("combo-delete").dataset.confirm;el("combo-delete").textContent="Delete";
  voices();el("combo-editor").hidden=!draft;el("combo-delete").hidden=!draft||!getCombos().some(c=>c.id===draft.id);if(!draft)return;
  for(const [id,key] of [["combo-name","name"],["combo-enabled","enabled"],["combo-lead","lead"],["combo-sound","sound"],["combo-message","message"],["combo-voice","voice"],["combo-animation","animation"],["combo-icon","icon"],["combo-slot","slot"]]){const e=el(id);if(e.type==="checkbox")e.checked=draft[key];else e.value=draft[key];}
  const list=el("combo-rules");list.replaceChildren();
  for(const [i,r] of draft.rules.entries()){
   const row=node("div");row.className="combo-rule";row.dataset.kind=r.kind;const title=node("div");title.className="combo-rule-head";title.append(node("b",r.kind==="skill"?"Skill ready":"Buff active"));const reading=node("small","Waiting");reading.dataset.ruleReading=String(i);title.append(reading);let del=node("button","Remove");del.type="button";del.onclick=()=>{if(learning){learning=null;Companion.put(el("combo-status"),"Learning cancelled because rules changed.");}draft.rules.splice(i,1);drawEditor();};title.append(del);row.append(title);
   let select=node("select");select.setAttribute("aria-label","Choose "+r.kind);select.append(new Option("Select discovered "+r.kind,""));for(const [id,name] of known[r.kind])select.append(new Option(name+" · "+id,String(id)));if(r.id&&!known[r.kind].has(r.id))select.append(new Option(r.name||String(r.id),String(r.id)));select.value=String(r.id||"");select.onchange=()=>{r.id=Number(select.value);r.name=known[r.kind].get(r.id)||String(r.id);drawEditor();};row.append(select);
   if(r.kind==="skill"){
    const catalogue=node("details");catalogue.className="combo-catalog";catalogue.append(node("summary","Browse class skill catalog"));
    const job=node("select"),query=node("input"),results=node("select");
    job.setAttribute("aria-label","Class");query.type="search";query.placeholder="Search skill name";query.setAttribute("aria-label","Search class skills");results.setAttribute("aria-label","Catalog skill");
    const classes=["Gladiator","Templar","Assassin","Ranger","Sorcerer","Spiritmaster","Cleric","Chanter","Brawler"];
    for(const [i,n] of classes.entries())job.append(new Option(n,String(i+11)));
    if(r.id>=11000000&&r.id<20000000)job.value=String(Math.floor(r.id/1000000));
    function fill(){const q=query.value.toLowerCase().trim();results.replaceChildren(new Option("Choose exact skill variant",""));for(const [id,name] of (globalThis.CompanionComboCatalog||[]).filter(([id,name])=>Math.floor(id/1000000)===Number(job.value)&&name.toLowerCase().includes(q)).slice(0,200))results.append(new Option(name+" · "+id,String(id)));}
    job.onchange=fill;query.oninput=fill;results.onchange=()=>{const id=Number(results.value),match=(globalThis.CompanionComboCatalog||[]).find(x=>x[0]===id);if(match){r.id=id;r.name=match[1];drawEditor();}};fill();catalogue.append(job,query,results);row.append(catalogue);
   }
   let field=node("input");field.type="number";field.min=1;field.max=4294967295;field.placeholder="Effect or skill ID";field.value=r.id||"";field.setAttribute("aria-label","Manual "+r.kind+" ID");field.onchange=()=>{r.id=Number(field.value);r.name=known[r.kind].get(r.id)||String(r.id);};row.append(field);
   if(r.kind==="buff"){
    const source=node("label");source.className="setting";const check=node("input");check.type="checkbox";check.checked=!!r.ownOnly;check.onchange=()=>r.ownOnly=check.checked;source.append(node("span","Only buffs cast by me"),check);row.append(source);
    const learnButton=node("button","Learn next buff");learnButton.type="button";learnButton.onclick=()=>learn(i);row.append(learnButton);}
   if(r.kind==="skill"){
    const advanced=node("details"),summary=node("summary","Fallback & charge requirements");advanced.append(summary);
    const add=(label,input)=>{const l=node("label");l.className="setting";l.append(node("span",label),input);advanced.append(l);};
    const cd=node("input");cd.type="number";cd.min=0;cd.max=3600;cd.value=r.manual/1000;cd.onchange=()=>r.manual=Math.max(0,Number(cd.value)*1000);add("Manual cooldown (seconds)",cd);
    const trigger=node("select");trigger.append(new Option("Observed skill cast","cast"),new Option("My direct hit (estimated)","hit"),new Option("My matching buff (estimated)","buff"));trigger.value=r.trigger;trigger.onchange=()=>{r.trigger=trigger.value;effect.disabled=r.trigger!=="buff";};add("Fallback starts on",trigger);
    const effect=node("input");effect.type="number";effect.min=1;effect.max=4294967295;effect.value=r.effect||"";effect.disabled=r.trigger!=="buff";effect.onchange=()=>r.effect=Number(effect.value);add("Matching buff effect ID",effect);const learnEffect=node("button","Learn fallback effect");learnEffect.type="button";learnEffect.onclick=()=>learn(i,true);advanced.append(learnEffect);
    const count=node("input");count.type="number";count.min=1;count.max=8;count.value=r.minCharges;count.onchange=()=>r.minCharges=Number(count.value);add("Minimum available charges",count);row.append(advanced);
   }list.append(row);
  }
  for(const id of ["combo-add-skill","combo-add-buff"])el(id).disabled=draft.rules.length>=M.MAX_RULES;
 }
 el("combo-new").onclick=()=>{if(!identity)return;draft={id:"combo-"+Date.now().toString(36),name:"New combo",enabled:true,lead:5,sound:"voice",voice:"",message:"",animation:"glow",icon:"burst",slot:0,rules:[]};const type=el("combo-template").value;
 const make=kind=>({kind,id:0,name:"",manual:0,trigger:"cast",effect:0,minCharges:1});
 if(type==="burst"){draft.name="Burst window";draft.rules=[make("skill"),make("buff")];}
 if(type==="utility"){draft.name="Utility ready";draft.icon="shield";draft.rules=[make("skill")];}
 if(type==="pair"){draft.name="Skill pair";draft.rules=[make("skill"),make("skill")];}
 drawEditor();};
 for(const kind of ["skill","buff"])el("combo-add-"+kind).onclick=()=>{if(!draft||draft.rules.length>=M.MAX_RULES)return;draft.rules.push({kind,id:0,name:"",manual:0,trigger:"cast",effect:0,minCharges:1});drawEditor();};
 el("combo-refresh").onclick=()=>drawEditor();
 el("combo-cancel").onclick=()=>{draft=null;learning=null;drawEditor();};
 el("combo-save").onclick=()=>{
  if(!draft||!identity)return;if(!draft.name.trim()||!draft.rules.length||draft.rules.some(r=>!M.validId(r.id)||(r.kind==="skill"&&r.trigger==="buff"&&(!M.validId(r.effect)||!r.manual))||(r.kind==="skill"&&r.trigger==="hit"&&!r.manual))){Companion.put(el("combo-status"),"Enter a name and valid conditions. Buff or hit fallback requires a duration; buff fallback also needs an effect ID.");return;}
  if(!Object.hasOwn(data.characters,identity)&&Object.keys(data.characters).length>=M.MAX_CHARACTERS){Companion.put(el("combo-status"),"Character limit reached; existing profiles retained.");return;}
  const next=getCombos().filter(c=>c.id!==draft.id);
  const rules=[...next.flatMap(c=>c.rules),...draft.rules].filter(r=>r.kind==="skill");
  for(const r of rules)if(rules.some(o=>o.id===r.id&&(o.manual!==r.manual||o.trigger!==r.trigger||o.effect!==r.effect))){Companion.put(el("combo-status"),"Use the same fallback timer and trigger for a skill shared by multiple combos.");return;}
  if(draft.slot&&next.some(c=>c.slot===draft.slot)){Companion.put(el("combo-status"),"That independent overlay position is in use. Select another slot or grouped.");return;}
  if(next.length>=M.MAX_COMBOS)return;safeSet(data.characters,identity,M.normalize([...next,draft]));void output(data);states.delete(draft.id);draft=null;learning=null;drawEditor();drawList();render(live);
 };
 el("combo-delete").onclick=()=>{if(!draft||!identity)return;if(!el("combo-delete").dataset.confirm){el("combo-delete").dataset.confirm=draft.id;el("combo-delete").textContent="Confirm delete";return;}if(el("combo-delete").dataset.confirm!==draft.id){delete el("combo-delete").dataset.confirm;return;}safeSet(data.characters,identity,getCombos().filter(c=>c.id!==draft.id));void output(data);states.delete(draft.id);draft=null;learning=null;delete el("combo-delete").dataset.confirm;el("combo-delete").textContent="Delete";drawEditor();drawList();render(live);};
 el("combo-test").onclick=()=>{if(!draft)return;clearTimeout(previewTimer);previewUntil=Date.now()+3500;if(!window.companionQuiet){if(draft.sound==="voice")announce({key:"combos"},draft.message||draft.name+" ready",{tts:true,voice:draft.voice});else if(draft.sound==="chime")chime();}render(live);previewTimer=setTimeout(()=>render(live),3550);};
 async function start(){
  const raw=await a2.storage.get("combat-combos-v1"),saved=await a2.storage.get("combo-deadlines-v1");
  if(raw!=null&&(!raw.characters||typeof raw.characters!=="object"||Array.isArray(raw.characters)))throw Error("Saved combo profiles are invalid; recovery required.");
  for(const [k,v] of Object.entries(raw?.characters||{}).slice(0,M.MAX_CHARACTERS))safeSet(data.characters,k,M.normalize(v));
  if(saved&&typeof saved==="object"&&!Array.isArray(saved))for(const [k,v] of Object.entries(saved).slice(0,M.MAX_CHARACTERS)){const valid={};for(const [id,d] of Object.entries(v||{}).slice(0,128))if(M.validId(id)&&d&&Number.isFinite(d.at)&&Number.isFinite(d.end)&&d.end>=d.at&&d.end<=d.at+M.MAX_CD&&d.at<=Date.now()+1000&&["game","manual"].includes(d.source))valid[id]=d;safeSet(cache,k,valid);}
  loaded=true;drawList();sample(live);
 }
 window.addEventListener("pagehide",()=>{clearTimeout(previewTimer);if(cacheDirty)void writeCache(structuredClone(cache));},{once:true});
 return {start,sample,render,count:()=>getCombos().filter(c=>c.enabled).length};
})();

startCombatTracker();
