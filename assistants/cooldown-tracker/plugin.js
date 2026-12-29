const $=id=>document.getElementById(id);
let live={game:false,identity:"",rows:[],buffs:[]},ready=false,visible=false;
let modes={cooldowns:false,buffs:false},prefs={overlay:false,lock:false,opacity:90,cooldownLayout:"list",buffLayout:"list",characters:{}},buffPrefs={};
const feedback=t=>Companion.put($("feedback"),t);
const save=Companion.preference(v=>a2.storage.set("cooldowns-v2",v),$("save-state")),saveBuff=Companion.preference(v=>a2.storage.set("buffs-v1",v),$("buff-save-state"));
const groups=[
 {key:"cooldowns",list:"skills",search:"search",empty:"empty",option:"cooldown-options",toggle:"cooldown-enabled",title:"Skill cooldowns",known:new Map(),previous:new Map(),controls:new Map(),notice:null,until:0,overlay:Companion.overlay("cooldowns",{width:330,height:285},feedback)},
 {key:"buffs",list:"buffs",search:"buff-search",empty:"buff-empty",option:"buff-options",toggle:"buff-enabled",title:"Buffs",known:new Map(),previous:new Map(),controls:new Map(),notice:null,until:0,overlay:Companion.overlay("buffs",{width:330,height:285},feedback)}
];
const allConfig=g=>g.key==="cooldowns"?prefs.characters:buffPrefs;
function config(g){const c=allConfig(g);return live.identity&&Object.hasOwn(c,live.identity)?c[live.identity]:{}}
// One output selector retains every legacy combination, including alert-only.
const outputModes=[["none","No output"],["timer","Timer only"],["popup","Popup only"],["tts","Voice only"],["timer,popup","Timer + popup"],["timer,tts","Timer + voice"],["popup,tts","Popup + voice"],["timer,popup,tts","Timer + popup + voice"]];
const outputMode=v=>["timer","popup","tts"].filter(k=>k==="timer"?v?.timer!==false:!!v?.[k]).join(",")||"none";
const outputPatch=mode=>Object.fromEntries(["timer","popup","tts"].map(k=>[k,mode.split(",").includes(k)]));
const selected=g=>Object.entries(config(g)).filter(([,v])=>v?.selected).slice(0,8);
// Both alert handling and overlay/settings rendering look up the same sample.
// Reuse its index until that group's rows are replaced (including mode toggles).
const activeIndexes=new WeakMap();
function active(g){
 const rows=g.key==="cooldowns"?live.rows:live.buffs;
 let index=activeIndexes.get(rows);
 if(!index){index=new Map(rows.map(r=>[String(r.id),r]));activeIndexes.set(rows,index);}
 return index;
}
function persistTracker(g){if(g.key==="cooldowns")void save(structuredClone(prefs));else void saveBuff(structuredClone(buffPrefs));render();}
function change(g,id,key,value,name,commit=true){
 if(!live.identity)return;
 const all=allConfig(g);
 if(!Object.hasOwn(all,live.identity)){if(Object.keys(all).length>=32){feedback("Saved character limit reached (32). Existing character settings are retained.");settings(g,true);return;}Object.defineProperty(all,live.identity,{value:{},enumerable:true,writable:true,configurable:true})}
 const c=all[live.identity];
 if(!Object.hasOwn(c,id)&&Object.keys(c).length>=128){
  const unused=Object.keys(c).find(k=>!c[k]?.selected&&!c[k]?.tts&&!c[k]?.popup&&!c[k]?.message&&!c[k]?.lead&&c[k]?.timer!==false);
  if(unused)delete c[unused];
  else {feedback("Saved entry limit reached. Clear unused alert options first.");settings(g,true);return;}
 }
 if(key==="selected"&&value&&selected(g).length>=8&&!c[id]?.selected){feedback("Eight selected. Deselect one before adding another.");settings(g,true);return}
 // A selection made between two samples must keep its first observed transition.
 if(key==="selected"){
  const current=active(g).get(id);
  if(value&&current)g.previous.set(id,current);else g.previous.delete(id);
 }
 c[id]={...c[id],...(key==="selected"&&typeof name==="string"?{name}:{}),...(key==="output"?outputPatch(value):{[key]:value})};if(commit)persistTracker(g);return true;
}
const isCharge=r=>r?.chargeTracked===true||Number.isSafeInteger(r?.charges);
function label(g,r){
 if(!r)return g.key==="buffs"?"Inactive":"Unknown";
 if(g.key==="buffs")return Math.ceil(r.remaining/1000)+"s"+(r.stacks>1?" · ×"+r.stacks:"");
 if(isCharge(r)){
  const count=Number.isSafeInteger(r.charges)?r.charges+(Number.isSafeInteger(r.max)?"/"+r.max:"")+" charges":"Charge count unknown";
  if(r.next>0)return count+" · Next in "+Math.ceil(r.next/1000)+"s"+(r.estimated?" · Est.":"");
  return count+(r.charges===0?" · Waiting for recharge timer":r.charges>0?" · Ready":"")+(r.estimated?" · Est.":"");
 }
 return (r.remaining>0?Math.ceil(r.remaining/1000)+"s":"Ready")+(r.estimated?" · Est.":"");
}
const speechQueue=[];let speaking=null,speechDeadline;
function nextSpeech(){
 if(speaking||typeof speechSynthesis==="undefined"||typeof SpeechSynthesisUtterance==="undefined")return;
 while(speechQueue.length){
  const item=speechQueue.shift();if(Date.now()-item.at>5000||(!modes[item.group]&&item.group!=="combos"))continue;
  const u=new SpeechSynthesisUtterance(item.text);u.lang="en-US";u.volume=window.companionVolume??1;if(item.voice){const voice=speechSynthesis.getVoices().find(v=>v.localService&&v.name===item.voice);if(voice){u.voice=voice;u.lang=voice.lang;}}speaking=u;
  const finish=()=>{if(speaking===u){clearTimeout(speechDeadline);speaking=null;nextSpeech()}};
  u.onend=finish;u.onerror=finish;
  speechDeadline=setTimeout(()=>{
   if(speaking!==u)return;
   speaking=null;
   try{speechSynthesis.cancel()}catch{}
   nextSpeech();
  },12000);
  try{speechSynthesis.speak(u)}catch{clearTimeout(speechDeadline);speaking=null;continue;}break;
 }
}
function clearSpeech(){clearTimeout(speechDeadline);speechQueue.length=0;speaking=null;if(typeof speechSynthesis!=="undefined")try{speechSynthesis.cancel()}catch{}}
function popup(g,message){
 g.notice=message;g.until=Date.now()+3500;
 clearTimeout(g.noticeTimer);
 g.noticeTimer=setTimeout(()=>{g.notice=null;g.until=0;render()},3500);
}
function announce(g,message,c){
 if(window.companionQuiet)return feedback("Non-raid alerts are muted for this session. Resume them on Home.");
 if(c.popup)popup(g,message);
 if(c.tts&&!speechQueue.some(x=>x.text===message&&x.group===g.key)){if(speechQueue.length>=4)speechQueue.shift();speechQueue.push({text:message,at:Date.now(),group:g.key,voice:c.voice});nextSpeech()}
}
function entryState(g,id,r){
 if(!r&&!g.known.has(id))return "Waiting for data";
 if(!r&&g.key==="buffs"&&g.expired?.has(id))return "Expired";
 if(!r&&g.key==="cooldowns")return "Waiting for data";
 return label(g,r);
}
const discoverPending=new Map(),latestDiscovered=new Map();
function discoveryUi(g){const button=$(g.key==="buffs"?"add-buff":"add-skill"),note=$(g.key==="buffs"?"buff-discovery":"skill-discovery");button.onclick=()=>{if(discoverPending.delete(g.key)){Companion.put(note,"Discovery cancelled.");return;}
 discoverPending.set(g.key,true);g.expand=true;$(g.search).value="";$(g.list+"-selected-only").checked=false;settings(g,true);Companion.put(note,g.key==="buffs"?"Gain a new timed buff in game or search the list below. Click Add again to cancel.":"Use a new skill in game or search the list below. Click Add again to cancel.");};}
for(const g of groups){discoveryUi(g);$(g.key==="buffs"?"copy-buff-alerts":"copy-skill-alerts").onclick=()=>{const entries=selected(g);if(entries.length<2){feedback("Select at least two entries first.");return;}const [sourceId,source]=entries[0],keys=["popup","tts","lead","message","timer"];let count=0;for(const [id] of entries.slice(1)){const target=config(g)[id];for(const k of keys){if(Object.hasOwn(source,k))target[k]=source[k];else delete target[k];}count++;}if(g.key==="cooldowns")void save(structuredClone(prefs));else void saveBuff(structuredClone(buffPrefs));settings(g,true);render();feedback("Copied alert options to "+count+" selected entries.");};}
// Suggest only observed, named entries for the active character. Never enable tracking here.
const trackerClasses={11:"Gladiator",12:"Templar",13:"Assassin",14:"Ranger",15:"Sorcerer",16:"Elementalist",17:"Cleric",18:"Chanter",19:"Brawler"};
let trackerClass="";
a2.on("character",character=>{trackerClass=trackerClasses[character?.classId]||"";});
function offerStarter(g){
 const button=document.createElement("button"),review=document.createElement("div");
 button.type="button";button.hidden=true;button.textContent="Suggest a starter list";
 $(g.list).before(button,review);
 g.suggest=button;g.review=review;
 button.onclick=()=>{
  const identity=live.identity,already=config(g);
  const patterns={Gladiator:/cleave|whirlwind|rage|smash/i,Templar:/shield|guard|protection|taunt/i,
   Assassin:/ambush|poison|shadow|rune/i,Ranger:/arrow|trap|bow|shot/i,Sorcerer:/flame|frost|ice|meteor/i,
   Elementalist:/spirit|summon|command/i,Brawler:/punch|kick|fist|counter/i};
  const fav=trackerClass==="Cleric"?/radiant recovery|divine aura|condemnation|earth.s retribution|bolt|debilitating mark/i:
   trackerClass==="Chanter"?/mantra|protection|blessing|burst/i:patterns[trackerClass];
  const choices=[...g.known].reverse().filter(([id])=>!already[id]?.selected)
   .sort((a,b)=>Number(!!fav?.test(b[1]))-Number(!!fav?.test(a[1]))||
    (g.uses?.get(b[0])||0)-(g.uses?.get(a[0])||0)).slice(0,Math.min(4,8-selected(g).length));
  if(!choices.length)return;
  const note=document.createElement("p"),apply=document.createElement("button"),cancel=document.createElement("button");
  note.textContent=(trackerClass||"Current character")+" · Select recently observed skills or buffs to track";
  const picks=choices.map(([id,name])=>{const label=document.createElement("label"),input=document.createElement("input");input.type="checkbox";input.checked=true;label.append(input,document.createTextNode(" "+name));return {id,name,input,label};});
  apply.type=cancel.type="button";apply.textContent="Add selected";cancel.textContent="Cancel";
  cancel.onclick=()=>review.replaceChildren();
  apply.onclick=()=>{
   review.replaceChildren();
   if(!identity||live.identity!==identity||!modes[g.key])return;
   let changed=false;for(const {id,name,input} of picks)if(input.checked&&g.known.get(id)===name&&!config(g)[id]?.selected&&selected(g).length<8)changed=change(g,id,"selected",true,name,false)||changed;
   if(changed)persistTracker(g);
   settings(g,true);
  };
  for(const {input} of picks)input.onchange=()=>{apply.disabled=!picks.some(p=>p.input.checked);};
  review.replaceChildren(note,...picks.map(p=>p.label),apply,cancel);
 };
}
for(const g of groups)offerStarter(g);
function settings(g,force=false){
 if(!visible&&!force)return;
 g.suggest.hidden=!live.identity||!modes[g.key]||!g.known.size||selected(g).length>=8;
 const query=$(g.search).value.toLowerCase(),c=config(g),rows=active(g),only=$(g.list+"-selected-only").checked;Companion.put($(g.list+"-count"),selected(g).length+" / 8 selected");
 const ids=[...new Set([...Object.keys(c),...g.known.keys()])].filter(id=>(!only||c[id]?.selected)&&(g.known.get(id)||c[id]?.name||id).toLowerCase().includes(query)).sort((a,b)=>Number(!!c[b]?.selected)-Number(!!c[a]?.selected)||Number(b===latestDiscovered.get(g.key))-Number(a===latestDiscovered.get(g.key))).slice(0,128);
 const fold=!only&&!query&&ids.filter(id=>!c[id]?.selected).length>0&&(selected(g).length>0||ids.length>3);
 const signature=JSON.stringify([live.identity,fold,ids.map(id=>[id,!!c[id]?.selected])]);
 const list=$(g.list),editing=list.contains(document.activeElement)&&document.activeElement.matches("input[type=text],input[type=number]");
 if(!force&&editing&&list.dataset.identity===live.identity&&list.dataset.ids!==signature){g.deferred=true;for(const [id,ui] of g.controls)Companion.put(ui.status,entryState(g,id,rows.get(id)));return;}
 g.deferred=false;list.dataset.identity=live.identity;
 if(force||$(g.list).dataset.ids!==signature){$(g.list).dataset.ids=signature;const focused=[...g.controls].find(([,ui])=>ui.cb===document.activeElement)?.[0];
  g.controls.clear();list.replaceChildren();
  const more=document.createElement("details"),summary=document.createElement("summary");
  summary.textContent="More discovered entries ("+ids.filter(id=>!c[id]?.selected).length+")";
  more.open=!!g.expand;more.ontoggle=()=>{if(more.isConnected)g.expand=more.open;};more.append(summary);
  for(const id of ids){const v=c[id]||{},name=g.known.get(id)||v.name||id;const section=document.createElement("section");section.className="surface";
   const line=document.createElement("label");line.className="setting";const info=document.createElement("span"),title=document.createElement("b"),status=document.createElement("small"),cb=document.createElement("input");
   title.textContent=name;const icon=document.createElement("span");icon.className="tracker-entry-icon";icon.setAttribute("aria-hidden","true");CombatIcons.paint(icon,id,g.key==="buffs"?"effect":"skill");title.prepend(icon);info.append(title,status);cb.type="checkbox";cb.checked=!!v.selected;cb.addEventListener("change",()=>{change(g,id,"selected",cb.checked,name)});line.append(info,cb);section.append(line);
   const options=document.createElement("div"),alertFields=document.createElement("details"),advanced=document.createElement("summary");
   options.className="channel-options";advanced.textContent="Early alert and custom message";alertFields.append(advanced);
   const outputLabel=document.createElement("label"),output=document.createElement("select");outputLabel.className="setting";output.setAttribute("aria-label","Alert output for "+name);
   for(const [value,label] of outputModes)output.append(new Option(label,value));
   output.value=outputMode(v);output.onchange=()=>change(g,id,"output",output.value);outputLabel.append("Alert output",output);options.append(outputLabel);

   const lead=document.createElement("input"),ll=document.createElement("label");lead.type="number";lead.min="0";lead.max="60";lead.value=v.lead||0;lead.setAttribute("aria-label",g.key==="buffs"?"Seconds before expiration":"Seconds before ready");lead.addEventListener("change",()=>change(g,id,"lead",Math.min(60,Math.max(0,Number(lead.value)||0))));ll.className="setting";ll.append(g.key==="buffs"?"Alert before buff expires (seconds)":"Alert before skill is ready (seconds)",lead);alertFields.append(ll);
   const msg=document.createElement("input");msg.type="text";msg.setAttribute("aria-label","Custom alert message for "+name);msg.maxLength=120;msg.placeholder="Optional custom message (default uses skill name)";msg.value=v.message||"";msg.addEventListener("change",()=>change(g,id,"message",msg.value));alertFields.append(msg);const preview=document.createElement("button");preview.type="button";preview.textContent="Test alert";preview.addEventListener("click",()=>{const current=config(g)[id];if(!current?.selected||!modes[g.key]||!live.game||!live.identity){feedback("Connect to your character and select this entry before testing.");return;}if(!current.popup&&!current.tts){feedback("Enable a popup or voice alert first.");return;}announce(g,"Test · "+(current.message||(g.known.get(id)||current.name||id)+(g.key==="buffs"?" ended":" ready")),current);render();});options.append(preview);const outcome=document.createElement("small");outcome.className="tracker-outcome";const repair=document.createElement("button");
   repair.type="button";repair.textContent="Show list";repair.title="Enables the shared list overlay for selected entries, as well as this entry’s timer. Does not enable speech.";
   repair.onclick=()=>{
    if(!prefs.overlay){$("overlay").click();return;}
    if(config(g)[id]?.timer===false)change(g,id,"timer",true);
    settings(g,true);
   };
   options.prepend(outcome,repair);options.append(alertFields);section.append(options);(fold&&!v.selected?more:list).append(section);g.controls.set(id,{section,status,cb,options,alertFields,outcome,preview,repair,output});
  }
 if(fold&&!more.isConnected)list.append(more);
 if(focused&&g.controls.has(focused)){
  if(more.contains(g.controls.get(focused).cb))more.open=true;
  g.controls.get(focused).cb.focus({preventScroll:true});
 }
 }
 for(const [id,ui] of g.controls){const row=rows.get(id),phase=row?(g.key==="buffs"?"Active":!isCharge(row)&&row.remaining>0?"Cooling down":""):"";Companion.put(ui.status,(latestDiscovered.get(g.key)===id?"Just discovered · ":"")+(phase?phase+" · ":"")+entryState(g,id,row));ui.cb.checked=!!c[id]?.selected;ui.section.dataset.selected=String(ui.cb.checked);ui.status.dataset.state=phase==="Active"?"active":phase==="Cooling down"?"cooling":"unknown";ui.options.hidden=!ui.cb.checked;ui.alertFields.hidden=!(c[id]?.popup||c[id]?.tts);ui.preview.disabled=ui.alertFields.hidden;
  if(ui.cb.checked){
   const v=c[id];ui.output.value=outputMode(v);const channels=[prefs.overlay&&v.timer!==false&&"List",v.popup&&"Popup",v.tts&&"Voice"].filter(Boolean);
   ui.repair.hidden=channels.length>0;ui.repair.textContent=prefs.overlay?"Show list for this entry":"Show list (shared overlay)";
   const event=g.key==="buffs"?"expiry":"ready";
   Companion.put(ui.outcome,!channels.length?"No output · show the list or choose an alert":channels.join(" + ")+(window.companionQuiet&&(v.popup||v.tts)?" · alerts muted for this session":"")+(ui.alertFields.hidden?" · no alert":(v.lead>0?" · "+v.lead+"s before and at ":" · at ")+event));
  }
 }
 $(g.empty).hidden=ids.length>0;Companion.put($(g.empty),only?"No selected entries match. Turn off Selected only to add one.":query?"No matching entries.":g.key==="buffs"?"Gain a timed buff in AION 2, then select it here.":"Use a skill in AION 2, then select it here.");
}
$("tracker-preview-toggle").onclick=()=>{
 const demo=$("tracker-layout-preview");demo.hidden=!demo.hidden;
 $("tracker-preview-toggle").setAttribute("aria-expanded",String(!demo.hidden));render();
};
$("tracker-reset").onclick=()=>{
 Object.assign(prefs,{opacity:90,cooldownLayout:"list",buffLayout:"list"});
 $("opacity").value="90";$("cooldown-layout").value=$("buff-layout").value="list";
 void save(structuredClone(prefs));render();feedback("Display reset. Selections and alerts are unchanged.");
};
a2.on("companionQuiet",v=>{
 window.companionQuiet=v===true;
 if(v){clearSpeech();for(const g of groups){g.notice=null;g.until=0;clearTimeout(g.noticeTimer)}}render();
});
function render(){if(!ready)return;
 window.comboController?.render(live);
 const enabledGroups=groups.filter(g=>modes[g.key]);
 const chosen=enabledGroups.flatMap(g=>selected(g));
 window.reportAssistant?.(!enabledGroups.length?"Tracking paused · choose Cooldowns or Buffs":
 !live.identity?"Waiting for a character":!chosen.length&&!(window.comboController?.count()||0)?"Choose a recent skill, buff or combo":
 chosen.some(([,c])=>!(prefs.overlay&&c.timer!==false)&&!c.popup&&!c.tts)?"Missing output · choose a list or alert":chosen.length+" selected · "+(window.comboController?.count()||0)+" combos");
 if(visible&&!$("tracker-layout-preview").hidden){const preview=$("tracker-preview-samples"),sig=prefs.cooldownLayout+"|"+prefs.buffLayout+"|"+prefs.opacity;if(preview.dataset.layout!==sig){preview.dataset.layout=sig;preview.replaceChildren(...groups.map(g=>{const row=document.createElement("div");row.className="tracker-samples "+(g.key==="buffs"?prefs.buffLayout:prefs.cooldownLayout);
 for(const name of (g.key==="buffs"?["Buff · 12s","Buff · 5s"]:["Skill · 8s","Skill · Ready"])){
  const chip=document.createElement("span");chip.className="ux-sample";chip.textContent=name;row.append(chip);
 }row.style.opacity=String(Math.max(.6,prefs.opacity/100));return row;}));}}if(visible)Companion.put($("tracking-status"),!modes.cooldowns&&!modes.buffs?"Tracking disabled · enable a mode above":!live.game?"Waiting for AION 2":!live.identity?"Waiting for live character data":[modes.cooldowns&&("Cooldowns · "+selected(groups[0]).length+"/8"),modes.buffs&&("Buffs · "+selected(groups[1]).length+"/8")].filter(Boolean).join("   /   "));for(const g of groups){$(g.option).hidden=!modes[g.key];settings(g);const map=active(g);const rows=selected(g).filter(([,c])=>c.timer!==false).map(([id,c])=>{const r=map.get(id),charge=g.key==="cooldowns"&&isCharge(r);return {id,name:g.known.get(id)||c.name||id,time:entryState(g,id,r),pending:!r&&!g.known.has(id),kind:g.key==="buffs"?"buff":charge?"charge":"skill",estimated:r?.estimated===true,charges:charge?r?.charges:null,max:charge?r?.max:null,next:charge?r?.next:null,remaining:r?.remaining,stacks:g.key==="buffs"?r?.stacks:null,known:!!r};});const notice=g.until>Date.now()?g.notice:null;const persistent=prefs.overlay&&rows.length>0;void g.overlay(modes[g.key]&&live.game&&live.identity&&(persistent||notice)?{title:persistent?g.title:(g.key==="buffs"?"Buff alert":"Skill alert"),rows:persistent?rows:[],layout:g.key==="cooldowns"?prefs.cooldownLayout:prefs.buffLayout,opacity:prefs.opacity,notice}:null)}}
function clear(g){g.review.replaceChildren();g.suggest.hidden=true;discoverPending.delete(g.key);latestDiscovered.delete(g.key);Companion.put($(g.key==="buffs"?"buff-discovery":"skill-discovery"),"");clearTimeout(g.noticeTimer);g.expired?.clear();g.observed=null;g.uses?.clear();g.known.clear();g.previous.clear();g.notice=null;g.until=0;$(g.list).dataset.ids="!";}
// Stop the watchdog when offline, but preserve the original one-second check
// cadence while live. Expiring at an exact 4501 ms deadline could clear alerts
// earlier than the former periodic check during brief packet gaps.
let trackerWatch=null,trackerDisposed=false;
const trackerWatchEpoch=Date.now();
function stopTrackerWatch(){if(trackerWatch!==null){clearTimeout(trackerWatch);trackerWatch=null;}}
function scheduleTrackerCheck(){
 const elapsed=Math.max(0,Date.now()-trackerWatchEpoch);
 trackerWatch=setTimeout(checkTrackerFreshness,1000-elapsed%1000);
}
function checkTrackerFreshness(){
 trackerWatch=null;
 if(trackerDisposed||!live.game)return;
 if(Date.now()-(live.sampledAt||0)>4500)sample({game:false,identity:"",rows:[],buffs:[]});
 else scheduleTrackerCheck();
}
function syncTrackerWatch(){
 if(trackerDisposed||!live.game)stopTrackerWatch();
 else if(trackerWatch===null)scheduleTrackerCheck();
}
function sample(data){
 if(trackerDisposed||!data||typeof data.game!=="boolean"||typeof data.identity!=="string"||!Array.isArray(data.rows))return;
 if(data.identity!==live.identity||!data.game||data.dead===true||Date.now()-(live.sampledAt||Date.now())>4500){for(const g of groups)clear(g);clearSpeech()}
 const valid=r=>r&&Number.isSafeInteger(r.id)&&r.id>0&&typeof r.name==="string"&&Number.isFinite(r.remaining)&&r.remaining>=0;
 live={...data,casts:modes.cooldowns&&Array.isArray(data.casts)?data.casts:[],hits:modes.cooldowns&&Array.isArray(data.hits)?data.hits.slice(0,128):[],buffTriggers:modes.buffs&&Array.isArray(data.buffTriggers)?data.buffTriggers.slice(0,128):[],sampledAt:Date.now(),rows:modes.cooldowns?data.rows.filter(valid).slice(0,128):[],buffs:modes.buffs&&Array.isArray(data.buffs)?data.buffs.filter(valid).slice(0,128):[]};
 syncTrackerWatch();
 const ended=new Set(modes.buffs&&Array.isArray(data.endedBuffs)?data.endedBuffs.slice(0,128):[]);
 if(live.game&&live.identity)for(const g of groups){
  if(!modes[g.key])continue;
  const rows=active(g),popups=[];
  for(const [id,r] of rows){const fresh=!g.known.has(id);if(fresh&&g.known.size>=128){const first=g.known.keys().next().value;g.known.delete(first);g.uses?.delete(first);g.expired?.delete(first);}
   const previous=g.observed?.get(id);
   if(fresh||!previous||r.remaining>previous.remaining+500){
    g.uses??=new Map();g.uses.set(id,(g.uses.get(id)||0)+1);
   }
   g.known.set(id,r.name);g.expired?.delete(id);if(fresh&&discoverPending.get(g.key)){discoverPending.delete(g.key);latestDiscovered.set(g.key,id);Companion.put($(g.key==="buffs"?"buff-discovery":"skill-discovery"),"Found "+r.name+". Select it below to track it.");}}
  g.observed=rows;
  if(g.key==="buffs"){
   g.expired??=new Set();
   for(const id of ended)if(g.known.has(String(id))&&!rows.has(String(id)))g.expired.add(String(id));
  }
  for(const [id,c] of selected(g)){
   const r=rows.get(id),old=g.previous.get(id),buff=g.key==="buffs",charge=!buff&&isCharge(r);
   const time=r?(charge?r.next:r.remaining):null;
   const oldTime=old?(!buff&&isCharge(old)?old.next:old.remaining):null;
   const recovered=charge&&Number.isSafeInteger(r.charges)&&Number.isSafeInteger(old?.charges)&&r.charges>old.charges;
   const soon=old&&r&&!recovered&&c.lead>0&&oldTime>c.lead*1000&&time>0&&time<=c.lead*1000;
   const done=buff?!r&&!!old&&g.known.has(id)&&ended.has(Number(id)):old&&(charge?recovered:r&&!isCharge(old)&&oldTime>0&&time===0);
   if(done||soon){
    const status=buff?(soon?" ending soon":" ended")
     :charge?(soon?" next charge almost ready":old.charges===0?(r.estimated?" ready (estimated)":" ready")
      :(r.estimated?" charge recovered (estimated)":" charge recovered"))
     :(soon?" almost ready":" ready");
    const message=c.message||(r?.name||g.known.get(id)||c.name||id)+status;
    if(c.popup&&!window.companionQuiet)popups.push(message);
    if(c.tts)announce(g,message,{tts:true});
   }
   if(r)g.previous.set(id,r);else g.previous.delete(id);
  }
  if(popups.length){
   const messages=[...new Set(popups)];
   popup(g,messages.slice(0,2).join(" · ")+(messages.length>2?" · +"+(messages.length-2):""));
  }
  for(const id of g.previous.keys())if(!config(g)[id]?.selected)g.previous.delete(id);
 }
 window.comboController?.sample(live);render();
}
a2.on("companionCooldowns",sample);a2.on("game",data=>{if(data?.running===false&&live.game)sample({game:false,identity:"",rows:[],buffs:[]})});window.addEventListener("pagehide",()=>{trackerDisposed=true;stopTrackerWatch();clearSpeech();for(const g of groups)clearTimeout(g.noticeTimer);},{once:true});a2.on("visible",v=>{visible=v!==false;if(visible){for(const g of groups)settings(g,true);render()}});
for(const g of groups){
 $(g.search).addEventListener("input",()=>settings(g,true));$(g.list+"-selected-only").addEventListener("change",()=>settings(g,true));
 $(g.list).addEventListener("focusout",()=>queueMicrotask(()=>{if(g.deferred&&!$(g.list).contains(document.activeElement))settings(g,true)}));
}
let modeBusy=false;
for(const g of groups)$(g.toggle).addEventListener("change",async e=>{
 if(modeBusy){e.target.checked=modes[g.key];return}
 modeBusy=true;for(const x of groups)$(x.toggle).disabled=true;
 const next={...modes,[g.key]:e.target.checked};
 try{await a2.storage.set("tracking-modes",next);modes=next;if(!modes[g.key]){clearSpeech();clear(g);if(g.key==="cooldowns"){live.rows=[];live.casts=[];live.hits=[];}else {live.buffs=[];live.buffTriggers=[];}window.comboController?.sample(live)}settings(g,true);render()}
 catch(error){feedback(String(error))}finally{modeBusy=false;for(const x of groups){$(x.toggle).checked=modes[x.key];$(x.toggle).disabled=false}}
});
for(const id of ["overlay","lock","opacity"])$(id).addEventListener("change",async e=>{
 const value=id==="opacity"?Number(e.target.value):e.target.checked;
 if(id==="lock"&&await Companion.lock(e.target,prefs.lock,feedback)===null)return;
 prefs[id]=value;void save(structuredClone(prefs));render();
});
for(const [id,key] of [["cooldown-layout","cooldownLayout"],["buff-layout","buffLayout"]])$(id).addEventListener("change",e=>{prefs[key]=e.target.value==="tiles"?"tiles":"list";void save(structuredClone(prefs));render();});
async function start(){await a2.ready();const saved=await a2.storage.get("cooldowns-v2");if(saved!=null&&(typeof saved!=="object"||Array.isArray(saved)))throw Error("Saved cooldown settings are invalid; recover them before editing.");
 if(saved&&typeof saved==="object")prefs={...saved,overlay:saved.overlay===true,lock:saved.lock===true,opacity:Math.min(100,Math.max(30,Number(saved.opacity)||90)),cooldownLayout:saved.cooldownLayout==="tiles"?"tiles":"list",buffLayout:saved.buffLayout==="tiles"?"tiles":"list",characters:saved.characters&&typeof saved.characters==="object"&&!Array.isArray(saved.characters)?Object.fromEntries(Object.entries(saved.characters)): {}};
 const sm=await a2.storage.get("tracking-modes");if(sm!=null&&(typeof sm!=="object"||Array.isArray(sm)))throw Error("Saved tracking modes are invalid; recover them before editing.");modes={cooldowns:sm?.cooldowns===true,buffs:sm?.buffs===true};const bp=await a2.storage.get("buffs-v1");if(bp!=null&&(typeof bp!=="object"||Array.isArray(bp)))throw Error("Saved buff settings are invalid; recover them before editing.");if(bp)buffPrefs=Object.fromEntries(Object.entries(bp));
 for(const g of groups)$(g.toggle).checked=modes[g.key];
 $("overlay").checked=prefs.overlay;$("lock").checked=prefs.lock;$("opacity").value=prefs.opacity;$("cooldown-layout").value=prefs.cooldownLayout;$("buff-layout").value=prefs.buffLayout;
 await a2.widgets.lock(prefs.lock).catch(()=>{});
 ready=true;await window.comboController?.start().catch(e=>Companion.put($("combo-status"),String(e)));for(const g of groups)settings(g,true);render();
}
function startCombatTracker(){start().catch(e=>{feedback(String(e));for(const node of document.querySelectorAll("input,select,textarea,button"))node.disabled=true;window.reportAssistant?.("Settings unavailable · restart or recover your profile");});}


