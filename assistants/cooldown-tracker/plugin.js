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
const selected=g=>Object.entries(config(g)).filter(([,v])=>v?.selected).slice(0,8);
const active=g=>new Map((g.key==="cooldowns"?live.rows:live.buffs).map(r=>[String(r.id),r]));
function change(g,id,key,value,name){
 if(!live.identity)return;
 const all=allConfig(g);
 if(!Object.hasOwn(all,live.identity)){if(Object.keys(all).length>=32)delete all[Object.keys(all)[0]];Object.defineProperty(all,live.identity,{value:{},enumerable:true,writable:true,configurable:true})}
 const c=all[live.identity];
 if(!Object.hasOwn(c,id)&&Object.keys(c).length>=128)return;
 if(key==="selected"&&value&&selected(g).length>=8&&!c[id]?.selected){feedback("Select up to eight entries.");settings(g,true);return}
 c[id]={...c[id],...(key==="selected"&&typeof name==="string"?{name}:{}),[key]:value};if(g.key==="cooldowns")void save(structuredClone(prefs));else void saveBuff(structuredClone(buffPrefs));render();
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
  const item=speechQueue.shift();if(Date.now()-item.at>5000||!modes[item.group])continue;
  const u=new SpeechSynthesisUtterance(item.text);u.lang="en-US";speaking=u;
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
 if(c.popup)popup(g,message);
 if(c.tts&&!speechQueue.some(x=>x.text===message&&x.group===g.key)){if(speechQueue.length>=4)speechQueue.shift();speechQueue.push({text:message,at:Date.now(),group:g.key});nextSpeech()}
}
function entryState(g,id,r){
 if(!r&&!g.known.has(id))return "Awaiting observation";
 return label(g,r);
}
const discoverPending=new Map(),latestDiscovered=new Map();
function discoveryUi(g){const button=$(g.key==="buffs"?"add-buff":"add-skill"),note=$(g.key==="buffs"?"buff-discovery":"skill-discovery");button.onclick=()=>{discoverPending.set(g.key,true);$(g.search).value="";$(g.list+"-selected-only").checked=false;settings(g,true);Companion.put(note,g.key==="buffs"?"Gain a timed buff in game. Its name will appear here.":"Use the skill in game. Its name will appear here.");};}
for(const g of groups){discoveryUi(g);$(g.key==="buffs"?"copy-buff-alerts":"copy-skill-alerts").onclick=()=>{const entries=selected(g);if(entries.length<2){feedback("Select at least two entries first.");return;}const [sourceId,source]=entries[0],keys=["popup","tts","lead","message","timer"];let count=0;for(const [id] of entries.slice(1)){const target=config(g)[id];for(const k of keys){if(Object.hasOwn(source,k))target[k]=source[k];else delete target[k];}count++;}if(g.key==="cooldowns")void save(structuredClone(prefs));else void saveBuff(structuredClone(buffPrefs));settings(g,true);feedback("Copied alert options to "+count+" selected entries.");};}
function settings(g,force=false){
 if(!visible&&!force)return;
 const query=$(g.search).value.toLowerCase(),c=config(g),rows=active(g),only=$(g.list+"-selected-only").checked;Companion.put($(g.list+"-count"),selected(g).length+" / 8 selected");
 const ids=[...new Set([...Object.keys(c),...g.known.keys()])].slice(0,128).filter(id=>(!only||c[id]?.selected)&&(g.known.get(id)||c[id]?.name||id).toLowerCase().includes(query)).sort((a,b)=>Number(!!c[b]?.selected)-Number(!!c[a]?.selected));
 const signature=live.identity+"|"+ids.join(",");
 const list=$(g.list),editing=list.contains(document.activeElement)&&document.activeElement.matches("input[type=text],input[type=number]");
 if(!force&&editing&&list.dataset.identity===live.identity&&list.dataset.ids!==signature){g.deferred=true;for(const [id,ui] of g.controls)Companion.put(ui.status,entryState(g,id,rows.get(id)));return;}
 g.deferred=false;list.dataset.identity=live.identity;
 if(force||$(g.list).dataset.ids!==signature){$(g.list).dataset.ids=signature;g.controls.clear();$(g.list).replaceChildren();
  for(const id of ids){const v=c[id]||{},name=g.known.get(id)||v.name||id;const section=document.createElement("section");section.className="surface";
   const line=document.createElement("label");line.className="setting";const info=document.createElement("span"),title=document.createElement("b"),status=document.createElement("small"),cb=document.createElement("input");
   title.textContent=name;info.append(title,status);cb.type="checkbox";cb.checked=!!v.selected;cb.addEventListener("change",()=>{change(g,id,"selected",cb.checked,name)});line.append(info,cb);section.append(line);
   const options=document.createElement("div"),alertFields=document.createElement("div");
   for(const [key,label] of [["popup","Popup alert"],["tts","Read alert aloud"]]){const l=document.createElement("label"),input=document.createElement("input");l.className="setting";input.type="checkbox";input.checked=!!v[key];input.addEventListener("change",()=>change(g,id,key,input.checked));l.append(label,input);options.append(l)}
   const lead=document.createElement("input"),ll=document.createElement("label");lead.type="number";lead.min="0";lead.max="60";lead.value=v.lead||0;lead.setAttribute("aria-label",g.key==="buffs"?"Seconds before expiration":"Seconds before ready");lead.addEventListener("change",()=>change(g,id,"lead",Math.min(60,Math.max(0,Number(lead.value)||0))));ll.className="setting";ll.append(g.key==="buffs"?"Alert before buff expires (seconds)":"Alert before skill is ready (seconds)",lead);alertFields.append(ll);
   const msg=document.createElement("input");msg.type="text";msg.setAttribute("aria-label","Custom alert message for "+name);msg.maxLength=120;msg.placeholder="Optional custom message (default uses skill name)";msg.value=v.message||"";msg.addEventListener("change",()=>change(g,id,"message",msg.value));alertFields.append(msg);const preview=document.createElement("button");preview.type="button";preview.textContent="Test alert";preview.addEventListener("click",()=>{const current=config(g)[id];if(!current?.selected||!modes[g.key]||!live.game||!live.identity){feedback("Connect to your character and select this entry before testing.");return;}if(!current.popup&&!current.tts){feedback("Enable a popup or voice alert first.");return;}announce(g,"Test · "+(current.message||(g.known.get(id)||current.name||id)+(g.key==="buffs"?" ended":" ready")),current);render();});alertFields.append(preview);const outcome=document.createElement("small");outcome.className="tracker-outcome";options.prepend(outcome);options.append(alertFields);section.append(options);$(g.list).append(section);g.controls.set(id,{status,cb,options,alertFields,outcome});
  }
 }
 for(const [id,ui] of g.controls){const row=rows.get(id),phase=row?(g.key==="buffs"?"Active":row.remaining>0?"Cooling down":""):(g.known.has(id)&&g.key==="buffs"?"Inactive / expired":"Waiting for observation");Companion.put(ui.status,(latestDiscovered.get(g.key)===id?"Just discovered · ":"")+(phase?phase+" · ":"")+entryState(g,id,row));ui.cb.checked=!!c[id]?.selected;ui.options.hidden=!ui.cb.checked;ui.alertFields.hidden=!(c[id]?.popup||c[id]?.tts);
  if(ui.cb.checked){
   const v=c[id],channels=[prefs.overlay&&"List",v.popup&&"Popup",v.tts&&"Voice"].filter(Boolean);
   const event=g.key==="buffs"?"expiry":"ready";
   Companion.put(ui.outcome,!channels.length?"Tracking only · enable a list or alert":channels.join(" + ")+(ui.alertFields.hidden?" · no alert":(v.lead>0?" · "+v.lead+"s before and at ":" · at ")+event));
  }
 }
 $(g.empty).hidden=ids.length>0;Companion.put($(g.empty),only?"No selected entries match. Turn off Selected only to add one.":query?"No matching entries.":g.key==="buffs"?"Gain a timed buff in AION 2, then select it here.":"Use a skill in AION 2, then select it here.");
}
function render(){if(!ready)return;if(visible){const preview=$("tracker-preview-samples"),sig=prefs.cooldownLayout+"|"+prefs.buffLayout;if(preview.dataset.layout!==sig){preview.dataset.layout=sig;preview.replaceChildren(...groups.map(g=>{const row=document.createElement("div");row.className="setting";const name=document.createElement("b"),value=document.createElement("small");name.textContent=g.title;value.textContent=(g.key==="buffs"?prefs.buffLayout:prefs.cooldownLayout)==="tiles"?(g.key==="buffs"?"[ Buff · 12s ]":"[ Skill · 8s ]"):(g.key==="buffs"?"Example buff — 12s":"Example skill — 8s");row.append(name,value);return row;}));}}if(visible)Companion.put($("tracking-status"),!modes.cooldowns&&!modes.buffs?"Tracking disabled · enable a mode below":!live.game?"Waiting for AION 2":!live.identity?"Waiting for live character data":[modes.cooldowns&&("Cooldowns · "+selected(groups[0]).length+"/8"),modes.buffs&&("Buffs · "+selected(groups[1]).length+"/8")].filter(Boolean).join("   /   "));for(const g of groups){$(g.option).hidden=!modes[g.key];settings(g);const map=active(g);const rows=selected(g).map(([id,c])=>{const r=map.get(id),charge=g.key==="cooldowns"&&isCharge(r);return {name:g.known.get(id)||c.name||id,time:entryState(g,id,r),pending:!r&&!g.known.has(id),kind:g.key==="buffs"?"buff":charge?"charge":"skill",estimated:r?.estimated===true,charges:charge?r?.charges:null,max:charge?r?.max:null,next:charge?r?.next:null,remaining:r?.remaining,stacks:g.key==="buffs"?r?.stacks:null,known:!!r};});const notice=g.until>Date.now()?g.notice:null;const persistent=prefs.overlay&&rows.length>0;void g.overlay(modes[g.key]&&live.game&&live.identity&&(persistent||notice)?{title:persistent?g.title:(g.key==="buffs"?"Buff alert":"Skill alert"),rows:persistent?rows:[],layout:g.key==="cooldowns"?prefs.cooldownLayout:prefs.buffLayout,opacity:prefs.opacity,notice}:null)}}
function clear(g){discoverPending.delete(g.key);latestDiscovered.delete(g.key);Companion.put($(g.key==="buffs"?"buff-discovery":"skill-discovery"),"");clearTimeout(g.noticeTimer);g.known.clear();g.previous.clear();g.notice=null;g.until=0;$(g.list).dataset.ids="!";}
function sample(data){
 if(!data||typeof data.game!=="boolean"||typeof data.identity!=="string"||!Array.isArray(data.rows))return;
 if(data.identity!==live.identity||!data.game||data.dead===true||Date.now()-(live.sampledAt||Date.now())>4500){for(const g of groups)clear(g);clearSpeech()}
 const valid=r=>Number.isSafeInteger(r.id)&&r.id>0&&typeof r.name==="string"&&Number.isFinite(r.remaining)&&r.remaining>=0;
 live={...data,sampledAt:Date.now(),rows:modes.cooldowns?data.rows.filter(valid).slice(0,128):[],buffs:modes.buffs&&Array.isArray(data.buffs)?data.buffs.filter(valid).slice(0,128):[]};
 const ended=new Set(modes.buffs&&Array.isArray(data.endedBuffs)?data.endedBuffs.slice(0,128):[]);
 if(live.game&&live.identity)for(const g of groups){
  if(!modes[g.key])continue;
  const rows=active(g),popups=[];
  for(const [id,r] of rows){const fresh=!g.known.has(id);if(fresh&&g.known.size>=128)g.known.delete(g.known.keys().next().value);g.known.set(id,r.name);if(fresh&&discoverPending.get(g.key)){discoverPending.delete(g.key);latestDiscovered.set(g.key,id);Companion.put($(g.key==="buffs"?"buff-discovery":"skill-discovery"),"Found "+r.name+". Select it below to track it.");}}
  for(const [id,c] of selected(g)){
   const r=rows.get(id),old=g.previous.get(id),buff=g.key==="buffs",charge=!buff&&isCharge(r);
   const time=r?(charge?r.next:r.remaining):null;
   const oldTime=old?(!buff&&isCharge(old)?old.next:old.remaining):null;
   const recovered=charge&&Number.isSafeInteger(r.charges)&&Number.isSafeInteger(old?.charges)&&r.charges>old.charges;
   const soon=old&&r&&!recovered&&c.lead>0&&oldTime>c.lead*1000&&time>0&&time<=c.lead*1000;
   const done=buff?!r&&g.known.has(id)&&ended.has(Number(id)):old&&(charge?recovered:r&&!isCharge(old)&&oldTime>0&&time===0);
   if(done||soon){
    const status=buff?(soon?" ending soon":" ended")
     :charge?(soon?" next charge almost ready":old.charges===0?(r.estimated?" ready (estimated)":" ready")
      :(r.estimated?" charge recovered (estimated)":" charge recovered"))
     :(soon?" almost ready":" ready");
    const message=c.message||(r?.name||g.known.get(id)||c.name||id)+status;
    if(c.popup)popups.push(message);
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
 render();
}
a2.on("companionCooldowns",sample);a2.on("game",data=>{if(data?.running===false&&live.game)sample({game:false,identity:"",rows:[],buffs:[]})});window.addEventListener("pagehide",clearSpeech,{once:true});a2.on("visible",v=>{visible=v!==false;if(visible){for(const g of groups)settings(g,true);render()}});
for(const g of groups){
 $(g.search).addEventListener("input",()=>settings(g,true));$(g.list+"-selected-only").addEventListener("change",()=>settings(g,true));
 $(g.list).addEventListener("focusout",()=>queueMicrotask(()=>{if(g.deferred&&!$(g.list).contains(document.activeElement))settings(g,true)}));
}
let modeBusy=false;
for(const g of groups)$(g.toggle).addEventListener("change",async e=>{
 if(modeBusy){e.target.checked=modes[g.key];return}
 modeBusy=true;for(const x of groups)$(x.toggle).disabled=true;
 const next={...modes,[g.key]:e.target.checked};
 try{await a2.storage.set("tracking-modes",next);modes=next;if(!modes[g.key]){clearSpeech();clear(g);if(g.key==="cooldowns")live.rows=[];else live.buffs=[]}settings(g,true);render()}
 catch(error){feedback(String(error))}finally{modeBusy=false;for(const x of groups){$(x.toggle).checked=modes[x.key];$(x.toggle).disabled=false}}
});
for(const id of ["overlay","lock","opacity"])$(id).addEventListener("change",async e=>{
 const value=id==="opacity"?Number(e.target.value):e.target.checked;
 if(id==="lock"&&await Companion.lock(e.target,prefs.lock,feedback)===null)return;
 prefs[id]=value;void save(structuredClone(prefs));render();
});
for(const [id,key] of [["cooldown-layout","cooldownLayout"],["buff-layout","buffLayout"]])$(id).addEventListener("change",e=>{prefs[key]=e.target.value==="tiles"?"tiles":"list";void save(structuredClone(prefs));render();});
async function start(){await a2.ready();const saved=await a2.storage.get("cooldowns-v2").catch(()=>null);
 if(saved&&typeof saved==="object")prefs={overlay:saved.overlay===true,lock:saved.lock===true,opacity:Math.min(100,Math.max(30,Number(saved.opacity)||90)),cooldownLayout:saved.cooldownLayout==="tiles"?"tiles":"list",buffLayout:saved.buffLayout==="tiles"?"tiles":"list",characters:saved.characters&&typeof saved.characters==="object"&&!Array.isArray(saved.characters)?Object.fromEntries(Object.entries(saved.characters).slice(0,32)): {}};
 const sm=await a2.storage.get("tracking-modes").catch(()=>null);modes={cooldowns:sm?.cooldowns===true,buffs:sm?.buffs===true};const bp=await a2.storage.get("buffs-v1").catch(()=>null);if(bp&&typeof bp==="object"&&!Array.isArray(bp))buffPrefs=Object.fromEntries(Object.entries(bp).slice(0,32));
 for(const g of groups)$(g.toggle).checked=modes[g.key];
 $("overlay").checked=prefs.overlay;$("lock").checked=prefs.lock;$("opacity").value=prefs.opacity;$("cooldown-layout").value=prefs.cooldownLayout;$("buff-layout").value=prefs.buffLayout;
 await a2.widgets.lock(prefs.lock).catch(()=>{});
 ready=true;for(const g of groups)settings(g,true);render();
}
start().catch(e=>feedback(String(e)));
