const $=id=>document.getElementById(id);
let live={game:false,identity:"",rows:[]},visible=false,ready=false,revision=0,notice=null,noticeUntil=0;
let prefs={overlay:false,lock:false,opacity:90,characters:{}};
const previous=new Map(),controls=new Map();
const feedback=t=>Companion.put($("feedback"),t);
const save=Companion.latest(v=>a2.storage.set("cooldowns-v2",v),feedback);
const overlay=Companion.overlay("cooldowns",{width:330,height:285},feedback);
const character=()=>live.identity&&Object.hasOwn(prefs.characters,live.identity)?prefs.characters[live.identity]:{};
function selected(){return Object.entries(character()).filter(([,v])=>v?.selected).slice(0,8)}
function change(id,key,value){
 if(!live.identity)return;
 if(!Object.hasOwn(prefs.characters,live.identity)){
  if(Object.keys(prefs.characters).length>=32)delete prefs.characters[Object.keys(prefs.characters)[0]];
  Object.defineProperty(prefs.characters,live.identity,{value:{},writable:true,enumerable:true,configurable:true});
 }
 const c=prefs.characters[live.identity];
 if(!Object.hasOwn(c,id)&&Object.keys(c).length>=128)return;
 if(key==="selected"&&value&&selected().length>=8&&!c[id]?.selected){feedback("Select up to eight skills.");renderSettings(true);return}
 c[id]={...c[id],[key]:value};void save(structuredClone(prefs));render();
}
function label(r){
 if(!r)return "Unknown";
 if(r.charges!==null&&r.charges!==undefined){
  const suffix=r.estimated?" · refresh pending":r.next>0?" · next "+Math.ceil(r.next/1000)+"s":"";
  return r.charges+" charges"+suffix;
 }
 return r.remaining>0?Math.ceil(r.remaining/1000)+"s":"Ready";
}
function announce(message,config){
 if(config.popup){notice=message;noticeUntil=Date.now()+3500}
 if(config.tts&&typeof speechSynthesis!=="undefined"&&typeof SpeechSynthesisUtterance!=="undefined"){
  try{if(!speechSynthesis.speaking){const u=new SpeechSynthesisUtterance(message);u.lang="en-US";speechSynthesis.speak(u)}}catch{}
 }
}
function renderSettings(rebuild=false){
 if(!visible&&!rebuild)return;
 const query=$("search").value.toLowerCase();
 const byId=new Map(live.rows.map(r=>[String(r.id),r]));
 const ids=[...new Set([...Object.keys(character()),...byId.keys()])].slice(0,128);
 const show=ids.filter(id=>(byId.get(id)?.name||character()[id]?.name||id).toLowerCase().includes(query));
 const signature=show.join(",");
 if(rebuild||signature!==$("skills").dataset.ids){
  $("skills").dataset.ids=signature;controls.clear();$("skills").replaceChildren();
  for(const id of show){
   const r=byId.get(id),c=character()[id]||{};
   const section=document.createElement("section");section.className="surface";
   const line=document.createElement("label");line.className="setting";
   const name=document.createElement("b");name.textContent=r?.name||c.name||id;
   const status=document.createElement("small");const info=document.createElement("span");info.append(name,status);
   const checkbox=document.createElement("input");checkbox.type="checkbox";checkbox.checked=!!c.selected;
   checkbox.addEventListener("change",()=>{if(r)change(id,"name",r.name);change(id,"selected",checkbox.checked)});
   line.append(info,checkbox);section.append(line);
   const options=document.createElement("div");options.hidden=!c.selected;
   for(const [key,title] of [["popup","Popup alert"],["tts","Read alert aloud"]]){
    const l=document.createElement("label");l.className="setting";const input=document.createElement("input");input.type="checkbox";input.checked=!!c[key];input.addEventListener("change",()=>change(id,key,input.checked));l.append(title,input);options.append(l);
   }
   const lead=document.createElement("input");lead.type="number";lead.min="0";lead.max="60";lead.value=c.lead||0;lead.setAttribute("aria-label","Seconds before ready");lead.addEventListener("change",()=>change(id,"lead",Math.min(60,Math.max(0,Number(lead.value)||0))));const ll=document.createElement("label");ll.className="setting";ll.append("Alert seconds early",lead);options.append(ll);
   const message=document.createElement("input");message.type="text";message.maxLength=120;message.placeholder="Custom alert message";message.value=c.message||"";message.addEventListener("change",()=>change(id,"message",message.value));options.append(message);section.append(options);$("skills").append(section);
   controls.set(id,{status,checkbox,options});
  }
 }
 for(const [id,ui] of controls){Companion.put(ui.status,label(byId.get(id)));ui.checkbox.checked=!!character()[id]?.selected;ui.options.hidden=!ui.checkbox.checked}
 $("empty").hidden=show.length>0;
}
function render(){
 if(!ready)return;
 renderSettings();
 const map=new Map(live.rows.map(r=>[String(r.id),r]));
 const rows=selected().map(([id,c])=>({name:map.get(id)?.name||c.name||id,time:label(map.get(id))}));
 void overlay(prefs.overlay&&live.game&&live.identity&&rows.length?{rows,opacity:prefs.opacity,notice:noticeUntil>Date.now()?notice:null}:null);
}
function sample(data){
 if(!data||typeof data.game!=="boolean"||typeof data.identity!=="string"||!Array.isArray(data.rows))return;
 const changed=data.identity!==live.identity||!data.game;
 if(changed){previous.clear();notice=null;noticeUntil=0;$("skills").dataset.ids="!";if(typeof speechSynthesis!=="undefined")try{speechSynthesis.cancel()}catch{}}
 live={...data,rows:data.rows.filter(r=>Number.isSafeInteger(r.id)&&r.id>0&&typeof r.name==="string"&&Number.isFinite(r.remaining)&&r.remaining>=0).slice(0,128)};
 for(const r of live.rows){
  const id=String(r.id),c=character()[id],old=previous.get(id);if(!c?.selected)continue;
  const charged=r.charges!==null&&r.charges!==undefined;
  const remaining=charged?r.next:r.remaining;
  const oldRemaining=old?.charged?old.next:old?.remaining;
  const recovered=old&&(charged?(r.charges>old.charges||(!old.estimated&&r.estimated)):oldRemaining>0&&remaining===0);
  const lead=(c.lead||0)*1000;
  const soon=old&&lead>0&&oldRemaining>lead&&remaining>0&&remaining<=lead;
  if(recovered||soon)announce(c.message||r.name+(soon?" almost ready":charged?" charge recovered (estimated if no fresh report)":" is ready"),c);
  previous.set(id,{...r,charged});
 }
 for(const id of previous.keys())if(!character()[id]?.selected)previous.delete(id);
 render();
}
a2.on("companionCooldowns",sample);
a2.on("visible",v=>{visible=v!==false;if(visible)renderSettings(true)});
$("search").addEventListener("input",()=>renderSettings(true));
for(const id of ["overlay","lock","opacity"])$(id).addEventListener("change",async e=>{
 const value=id==="opacity"?Number(e.target.value):e.target.checked;
 if(id==="lock")try{await a2.widgets.lock(value)}catch(error){feedback(String(error));e.target.checked=prefs.lock;return}
 prefs[id]=value;void save(structuredClone(prefs));render();
});
async function start(){await a2.ready();const saved=await a2.storage.get("cooldowns-v2").catch(()=>null);
 if(saved&&typeof saved==="object"){prefs={overlay:saved.overlay===true,lock:saved.lock===true,opacity:Math.min(100,Math.max(30,Number(saved.opacity)||90)),characters:saved.characters&&typeof saved.characters==="object"&&!Array.isArray(saved.characters)?Object.fromEntries(Object.entries(saved.characters).slice(0,32)): {}}}
 $("overlay").checked=prefs.overlay;$("lock").checked=prefs.lock;$("opacity").value=prefs.opacity;
 if(prefs.overlay)await a2.widgets.lock(prefs.lock).catch(()=>{});
 ready=true;renderSettings(true);render();
}
start().catch(e=>feedback(String(e)));
