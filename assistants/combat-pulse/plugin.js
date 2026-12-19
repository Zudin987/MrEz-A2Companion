"use strict";
const P=CombatPulse,$=id=>document.getElementById(id),preview=$("preview"),status=$("status");
let customPresets=[],prefs=P.simplifyLook(),visible=false,game=false,ready=false,paused=false,previewTimer=0,mode="Normal combat",serial=0,history=[],seq=0,epoch=Date.now().toString(36),lastDelivery=0,receivedAt=0,generation=null;
const engine=P.renderer($("personal-preview"),(id,name,job)=>CombatIcons.resolve(id,"skill",name,job)),buffer=new P.HitBuffer(),previewQueue=new P.StreamQueue();
const partyPreview=P.partyRenderer($("party-preview"),(id,name,job)=>CombatIcons.resolve(id,"skill",name,job));
let previewFrame=0;
function previewPrefs(){return prefs;}
function clearPreviewQueue(){partyPreview.clear();cancelAnimationFrame(previewFrame);previewFrame=0;previewQueue.clear();buffer.clear();}
function previewEnqueue(hit){previewQueue.push({...hit,received:Date.now()},performance.now(),P.groupMode(prefs)==="Accumulating");if(previewQueue.length&&!previewFrame)previewFrame=requestAnimationFrame(renderPreview);}
function renderPreview(now){previewFrame=0;const {hits,pressure}=previewQueue.take(now);const scene=previewPrefs();for(const hit of hits)engine.hit(hit,scene,pressure);if(previewQueue.length)previewFrame=requestAnimationFrame(renderPreview);}
const overlay=Companion.overlay("floater",()=>({width:prefs.personalWidth,height:prefs.personalHeight}),s=>status.textContent=s||"");
const partyOverlay=Companion.overlay("party-pulse",()=>({width:prefs.partyWidth,height:prefs.partyHeight}),s=>status.textContent=s||"");
const save=Companion.preference(v=>a2.storage.set("pulse-prefs",v),$("save-status"));
const tabs=["Personal","Party","Advanced"];
const controls=new Map(),panels=new Map(),previewModes=["Normal combat","Fast rotation","Heavy hits","Manual"];
const schema={
 Personal:[["overlay","Enable Personal Pulse","bool"],["lock","Lock personal overlay","bool"],["scale","Number size (%)",50,200,5],["opacity","Text opacity (%)",20,100,5],["shakeStrength","Personal impact shake (%)",0,200,5],["emphasis","Damage emphasis",0,100,5],["duration","Number duration",P.durationModes]],
 Party:[["partyMode","Party highlights",["Off","Rare","Balanced","Frequent"]],["partyLock","Lock party overlay","bool"],["partyMotion","Party animation",["Fade","Rise","Impact","Spotlight"]],["partyScale","Party highlight size (%)",50,200,5],["partyOpacity","Party opacity (%)",20,100,5],["partyShake","Party impact shake (%)",0,200,5],["partySource","Track teammates",["All party","Selected teammate"]],["partyName","Teammate name","text"]],
 Advanced:[["displayMode","Personal display behavior",P.displayModes],["anchorX","Fixed horizontal position (%)",5,95,1],["anchorY","Fixed vertical position (%)",5,95,1],["layout","Dynamic layout",P.layouts],["group","Hit grouping",["Individual","Combined","Accumulating","Largest hit"]],["damageFilter","Outgoing damage filter",P.hitFilters],["minDamage","Minimum outgoing damage",1,1000000,1],["dot","Include periodic damage","bool"],["summon","Include summon damage","bool"],["exclude","Exclude skill IDs (comma separated)","text"],["healing","Outgoing healing","bool"],["incoming","Incoming damage","bool"],["abyss","Allow Abyss (personal only)","bool"],["pvp","Recognized PvP hits (experimental)","bool"],["font","Font",Object.keys(P.fonts)],["format","Number format",["Full","Compact"]],["colorTheme","Damage color theme",[...Object.keys(P.colorThemes),"Custom"]],["normalColor","Normal color","color"],["criticalColor","Critical color","color"],["strongColor","Strong color","color"],["heavyColor","Heavy color","color"],["skillName","Skill name subtitle","bool"],["backMark","Back attack indicator","bool"],["iconScale","Skill icon size (%)",60,140,5],["motion","Normal motion",P.motions],["heavyMotion","Heavy hit motion",P.motions],["effect","Impact effect",P.effects],["effectIntensity","Effect intensity",0,100,5],["glow","Text & icon glow",0,100,5],["reducedMotion","Reduced motion","bool"]]
};
const groups={
 Personal:[["Display","Unlock and drag or resize your personal overlay.",["overlay","lock","scale","opacity"]],["Impact","Adjust how strongly hits stand out.",["shakeStrength","emphasis","duration"]]],
 Party:[["Teammate highlights","Enable a separate overlay for meaningful party hits.",["partyMode","partyScale","partyOpacity","partyMotion","partyShake","partyLock"]],["Teammates","Choose whose hits you want to see.",["partySource","partyName"]]],
 Advanced:[["Placement and grouping","Set a fixed anchor or dynamic layout. Collision protection is automatic.",["displayMode","anchorX","anchorY","layout","group"]],["Damage filters","Filters affect displayed damage only; healing and incoming damage have separate switches.",["damageFilter","minDamage","dot","summon","exclude"]],["Capture scope","Choose the kinds of feedback displayed.",["healing","incoming","abyss","pvp"]],["Appearance","Choose a palette, or customize it.",["font","format","colorTheme","normalColor","criticalColor","strongColor","heavyColor","skillName","backMark","iconScale"]],["Animation and accessibility","Effects appear on major hits only.",["motion","heavyMotion","effect","effectIntensity","glow","reducedMotion"]]]
};
const styleSummary={"Clean Combat":["Fixed · minimal","One clear number, no effects"],"Battle Flow":["Compact · scrolling","Ordered, readable rapid hits"],"Aether Impact":["Expressive · major hits","Big gold crits and impact art"]};
const notes={partyMode:"Rare: standout damage. Balanced: strong hits and meaningful skill totals. Frequent: more sustained-skill highlights.",partyName:"Enter the exact character name.",emphasis:"Scales high damage and critical impact together.",duration:"Controls how long numbers remain visible.",glow:"Set to 0% for no glow.",overlay:"Controls personal hits only.",lock:"Unlock to position or resize.",partyLock:"Unlock to position or resize the party window independently.",damageFilter:"Choose one mode; Critical & heavy preserves the combined legacy filter.",group:"Individual shows live hits and occasional labeled skill totals. Other modes preserve their chosen grouping.",minDamage:"Applies only to outgoing damage.",exclude:"Comma-separated skill IDs.",reducedMotion:"Gentler transitions and no impact art.",colorTheme:"Select Custom to edit individual colors."};
const rangeKeys=new Set(["partyScale","partyOpacity","partyShake","shakeStrength","emphasis","glow","anchorX","anchorY","scale","iconScale","opacity","effectIntensity"]);
function getValue(key){return key==="damageFilter"?P.filterMode(prefs):prefs[key];}
function update(){
 partyPreview.configure(prefs);
 for(const [key,node] of controls){const v=getValue(key);if(node.type==="checkbox")node.checked=!!v;else node.value=v;const out=node.parentElement.querySelector("output");if(out)out.textContent=String(v);}
 for(const b of document.querySelectorAll("[data-preset]"))b.setAttribute("aria-pressed",String(b.dataset.preset===prefs.preset));const customNote=$("pulse-custom-active");if(customNote)customNote.hidden=prefs.preset!=="Custom";
 const relevant=[["group",prefs.displayMode!=="Fixed — Accumulate"],["anchorX",P.fixed(prefs)],["anchorY",P.fixed(prefs)],["layout",!P.fixed(prefs)],["effectIntensity",prefs.effect!=="Clean"&&!prefs.reducedMotion],["motion",!prefs.reducedMotion&&!P.fixed(prefs)],["heavyMotion",!prefs.reducedMotion&&!P.fixed(prefs)],["normalColor",prefs.colorTheme==="Custom"],["criticalColor",prefs.colorTheme==="Custom"],["strongColor",prefs.colorTheme==="Custom"],["heavyColor",prefs.colorTheme==="Custom"]];
 for(const key of ["partySource","partyName","partyMotion","partyScale","partyOpacity","partyShake","partyLock"])relevant.push([key,prefs.partyMode!=="Off"&&(key!=="partyName"||prefs.partySource==="Selected teammate")]);
 for(const [key,on] of relevant){const node=controls.get(key);if(node){node.disabled=!on;node.closest(".pulse-control").hidden=!on;}}
 for(const section of panels.values())for(const group of section.querySelectorAll(".pulse-group[data-controls]"))group.hidden=![...group.querySelectorAll(".pulse-control")].some(row=>!row.hidden);

}
let lockBusy=false;
async function changed(key,value){
 if(!ready){update();return;}
 if(key==="lock"){if(lockBusy)return;lockBusy=true;const n=controls.get(key);n.disabled=true;try{await a2.widgets.lock(value);}catch(e){status.textContent="Unable to change overlay lock: "+String(e);return;}finally{lockBusy=false;n.disabled=false;update();}}
 if(key==="damageFilter")prefs=P.setFilterMode(prefs,value);
 else if(key==="colorTheme")prefs=P.setColorTheme(prefs,value);
 else prefs[key]=value;
 if(key==="emphasis")prefs.criticalScale=P.emphasisCriticalSize(value);
 if(key==="font"){prefs.weight=P.fontWeightFor(value);prefs.italic=value==="Elegant";}
 if(key==="shakeStrength")prefs.impactShake=value===0?"Off":"Adaptive";
 if(["normalColor","criticalColor","strongColor","heavyColor"].includes(key))prefs.colorTheme="Custom";
 if(!key.startsWith("party")&&!["overlay","lock","group","damageFilter","minDamage","dot","summon","exclude","healing","incoming","abyss","pvp","shakeStrength"].includes(key))prefs.preset="Custom";
 prefs=P.simplifyLook(prefs);if(key.startsWith("party")){history=history.filter(h=>!h.party);partyAck=seq;}else if(key==="overlay"&&!value){history=history.filter(h=>h.party);acknowledged=seq;}update();clearPreviewQueue();engine.clear();void save(prefs);send();if(visible)sample(true);
}
function control(parent,spec){
 const [key,label,kind,max,step]=spec,l=document.createElement("label"),caption=document.createElement("span"),node=document.createElement(Array.isArray(kind)?"select":"input");
 l.className="pulse-control"+(key==="exclude"?" is-wide":"");caption.className="pulse-label";caption.textContent=label;if(notes[key]){const n=document.createElement("small");n.textContent=notes[key];caption.append(n);}l.append(caption);
 node.setAttribute("aria-label",label);node.id=key==="lock"||key==="overlay"?key:"pulse-"+key.replace(":","-");
 if(Array.isArray(kind)){for(const option of kind)node.append(new Option(option,option));}
 else if(typeof kind==="number"){node.type=rangeKeys.has(key)?"range":"number";node.min=kind;node.max=max;node.step=step;}
 else {node.type=kind==="bool"?"checkbox":kind;if(kind==="bool")node.setAttribute("role","switch");}
 if(node.type==="range"){const wrap=document.createElement("span"),out=document.createElement("output");wrap.className="pulse-range";out.setAttribute("for",node.id);wrap.append(node,out);l.append(wrap);node.addEventListener("input",()=>out.textContent=node.value);}
 else l.append(node);
 node.addEventListener("change",()=>{if(node.type==="number"&&node.value===""){update();return;}void changed(key,node.type==="checkbox"?node.checked:["number","range"].includes(node.type)?Number(node.value):node.value);});
 parent.append(l);controls.set(key,node);
}
function group(parent,title,description){const section=document.createElement("section"),h=document.createElement("h3"),p=document.createElement("p"),grid=document.createElement("div");section.className="pulse-group";section.dataset.controls="true";h.textContent=title;p.textContent=description;grid.className="pulse-settings";section.append(h,p,grid);parent.append(section);return grid;}
function tab(name){for(const [n,p] of panels)p.hidden=n!==name;for(const b of document.querySelectorAll(".pulse-tabs [role=tab]")){const on=b.dataset.tab===name;b.setAttribute("aria-selected",String(on));b.tabIndex=on?0:-1;}}
function applyLook(name){
 if(!ready)return;
 prefs=P.selectLook(prefs,name);
 update();clearPreviewQueue();engine.clear();void save(prefs);send();if(visible)sample(true);
}
function lookCard(name){
 const button=document.createElement("button"),swatch=document.createElement("span"),minor=document.createElement("span"),major=document.createElement("span"),label=document.createElement("b"),sub=document.createElement("small"),look=P.simplifyLook(P.preset(name));
 button.type="button";button.className="pulse-preset";button.dataset.preset=name;
 swatch.className="pulse-look-sample";swatch.style.fontFamily=P.fonts[look.font];swatch.style.fontWeight=look.weight;
 swatch.style.setProperty("--sample-normal",look.normalColor);swatch.style.setProperty("--sample-critical",look.heavyColor);
 minor.className="pulse-look-minor";minor.textContent=P.amountText(18420,look);
 major.className="pulse-look-major";major.textContent=P.amountText(864200,look);
 if(name==="Aether Impact"&&P.effectAssets[look.effect]){const art=document.createElement("img");art.src=P.effectUrl(look.effect);art.alt="";swatch.append(art);}
 swatch.append(minor,major);label.textContent=name;sub.textContent=styleSummary[name][1];
 button.append(swatch,label,sub);button.onclick=()=>applyLook(name);return button;
}
for(const [index,name] of tabs.entries()){
 const b=document.createElement("button");b.type="button";b.dataset.tab=name;b.id="pulse-tab-"+index;b.setAttribute("role","tab");b.setAttribute("aria-controls","pulse-panel-"+index);b.textContent=name;b.onclick=()=>tab(name);b.onkeydown=e=>{const delta=e.key==="ArrowRight"?1:e.key==="ArrowLeft"?-1:0;if(!delta&&!["Home","End"].includes(e.key))return;e.preventDefault();const i=e.key==="Home"?0:e.key==="End"?tabs.length-1:(index+delta+tabs.length)%tabs.length;tab(tabs[i]);$("pulse-tab-"+i).focus();};document.querySelector(".pulse-tabs").append(b);
 const section=document.createElement("section");section.id="pulse-panel-"+index;section.className="pulse-panel";section.setAttribute("role","tabpanel");section.setAttribute("aria-labelledby",b.id);
 if(name==="Personal"){
  const gallery=document.createElement("section"),h=document.createElement("h3"),list=document.createElement("div"),note=document.createElement("p");gallery.className="pulse-group";h.textContent="Choose your style";list.className="pulse-presets";
  for(const preset of P.featuredPresets)list.append(lookCard(preset));
  note.id="pulse-custom-active";note.className="pulse-custom-active";note.textContent="Custom look active · Save it in Advanced before switching.";note.hidden=true;
  gallery.append(h,list,note);section.append(gallery);
 }
 const specs=new Map(Object.values(schema).flat().map(s=>[s[0],s]));
 for(const [title,description,keys] of groups[name]){const grid=group(section,title,description);for(const key of keys)control(grid,specs.get(key));}
 if(name==="Advanced"){
  const custom=document.createElement("div");custom.className="pulse-group pulse-custom";custom.innerHTML='<h3>Saved looks</h3><div class="pulse-custom-row"><input id="pulse-custom-name" maxlength="32" placeholder="Preset name" aria-label="Preset name"><button type="button" id="pulse-custom-save">Save current</button></div><div class="pulse-custom-row"><select id="pulse-custom-list" aria-label="Saved looks"></select><button type="button" id="pulse-custom-load">Load</button><button type="button" id="pulse-custom-rename">Rename</button><button type="button" id="pulse-custom-delete">Delete</button></div>';section.append(custom);
 }
 if(name!=="Advanced"){
  const footer=document.createElement("div"),reset=document.createElement("button");footer.className="pulse-channel-footer";reset.type="button";reset.id=name==="Personal"?"reset-personal":"reset-party";reset.textContent=name==="Personal"?"Reset personal settings":"Reset party settings";
  reset.onclick=()=>{if(!ready)return;prefs=P.resetChannel(prefs,name==="Personal"?"personal":"party");update();clearPreviewQueue();engine.clear();void save(prefs);send();if(visible)sample(true);};
  footer.append(reset);section.append(footer);
 }
 if(name==="Party"){const note=document.createElement("p");note.className="pulse-scope";note.textContent="Only confirmed direct teammate damage in supported instanced PvE. Does not alter DPS Meter totals.";section.append(note);}
 $("panels").append(section);panels.set(name,section);
}
tab("Personal");update();
function refreshCustom(selected=""){const n=$("pulse-custom-list");n.replaceChildren(new Option("Select saved look",""));for(const x of customPresets)n.append(new Option(x.name,x.name));n.value=selected;}
async function persistCustom(next,selected=""){try{await a2.storage.set("pulse-custom-presets",next);customPresets=next;refreshCustom(selected);}catch(e){status.textContent="Unable to save looks: "+String(e);}}
$("pulse-custom-save").onclick=()=>{if(!ready)return;const name=$("pulse-custom-name").value.trim();if(!name||name.length>32||customPresets.some(x=>x.name===name)||customPresets.length>=16){status.textContent="Use a unique name (up to 16 saved looks).";return;}void persistCustom([...customPresets,{name,prefs:P.normalize(prefs)}],name);};
$("pulse-custom-load").onclick=()=>{if(!ready)return;const x=customPresets.find(x=>x.name===$("pulse-custom-list").value);if(!x)return;prefs=P.selectLook(prefs,"Custom",x.prefs);update();clearPreviewQueue();engine.clear();void save(prefs);send();sample(true);};
$("pulse-custom-rename").onclick=()=>{if(!ready)return;const old=$("pulse-custom-list").value,name=$("pulse-custom-name").value.trim();if(!old||!name||name.length>32||customPresets.some(x=>x.name===name))return;void persistCustom(customPresets.map(x=>x.name===old?{...x,name}:x),name);};
$("pulse-custom-delete").onclick=()=>{if(!ready)return;const old=$("pulse-custom-list").value;if(old)void persistCustom(customPresets.filter(x=>x.name!==old));};refreshCustom();
for(const m of previewModes)$("preview-mode").append(new Option(m,m));
$("preview-mode").onchange=e=>{mode=e.target.value;engine.clear();clearPreviewQueue();syncPreview();};$("preview-background").onchange=e=>preview.dataset.bg=e.target.value;
$("preview-pause").onclick=()=>{paused=!paused;$("preview-pause").textContent=paused?"Resume":"Pause";$("preview-pause").setAttribute("aria-pressed",String(paused));$("preview-state").textContent=paused?"Preview paused":"Simulated combat";$("preview-state").dataset.paused=String(paused);syncPreview();};$("preview-heavy").onclick=()=>sample(true);
const iconIds=Object.keys(globalThis.CompanionSkillIndex?.byId||{}).filter(x=>/^\d+$/.test(x)).map(Number);
function sample(force=false){const r=Math.random(),n=force||mode==="Heavy hits"?186520+Math.round(r*250000):Math.round((r<.2?4280:r<.65?28640:r<.9?86420:r<.98?186520:428960)*(.8+Math.random()*.4));const k=serial++,kind=!force&&mode==="Normal combat"&&prefs.healing&&k%7===0?"heal":!force&&mode==="Normal combat"&&prefs.incoming&&k%11===0?"incoming":"damage";const h={back:k%5===0,amount:n,skill:iconIds[k%Math.max(1,iconIds.length)]||0,target:1,kind,at:Date.now(),crit:k%3===0,dot:!force&&mode==="Fast rotation"&&k%5===0};if(prefs.partyMode!=="Off"){
 const actor=k%2+10,actorName=prefs.partySource==="Selected teammate"?(prefs.partyName||"Selected teammate"):k%2?"Ranger":"Sorcerer";
 const ph={...h,name:"Simulated skill",party:true,actor,actorName,job:k%2?"Ranger":"Sorcerer",kind:"damage",dot:false};
 if(force||!partyPreview.model.players.has(actor+":"+actorName)){for(let i=0;i<8;i++)partyPreview.model.offer({...ph,amount:20000+i*7000},prefs);}
 if(!force&&mode==="Fast rotation"&&k%3===0){
  const parts=Array.from({length:4},()=>({...ph,amount:Math.max(10000,Math.round(n/2)),dot:true}));
  for(const hit of parts)partyPreview.hit(hit,prefs);
 }else partyPreview.hit({...ph,amount:force?1286420:n},prefs);
 }
 const demoPrefs=force?{...prefs,minDamage:1,critOnly:false,heavyOnly:false,dot:true,exclude:"",adaptive:false}:prefs;
 const hits=!force&&mode==="Fast rotation"&&k%3===0?Array.from({length:3},(_,i)=>({...h,amount:Math.round(n/3),at:h.at+i*8})): [h];
 if(force||mode==="Manual"){engine.hit(h,demoPrefs);return;}
 for(const hit of hits)for(const output of buffer.push(hit,demoPrefs))previewEnqueue(output);}
let lastSample=0;
const samplePeriod=()=>({"Fast rotation":150,"Heavy hits":720}[mode]||420);
function previewTick(){
 previewTimer=0;
 if(!ready||!visible||document.hidden||paused||mode==="Manual")return;
 const now=Date.now();
 if(now-lastSample>=samplePeriod()){lastSample=now;sample();}
 for(const h of buffer.flush(prefs,now))previewEnqueue(h);
 previewTimer=setTimeout(previewTick,P.previewWakeDelay(lastSample+samplePeriod(),buffer,prefs,Date.now()));
}
function syncPreview(){
 clearTimeout(previewTimer);previewTimer=0;
 if(!ready||!visible||document.hidden){engine.clear();clearPreviewQueue();return;}
 if(paused||mode==="Manual"){clearPreviewQueue();return;}
 previewTick();
}
function retainHistory(items){
 const personal=items.filter(h=>!h.party).slice(-128),party=items.filter(h=>h.party).slice(-48);
 return personal.concat(party).sort((a,b)=>a.seq-b.seq);
}
let memoryPressure=false,lastSentPressure=false,lastSentSeq=0,epochSerial=0,lastReported="",acknowledged=0,partyAck=0;function report(message){if(message!==lastReported){lastReported=message;window.reportAssistant?.(message);}}function send(){
 if(!ready)return;
 if(!game){history=[];void overlay(null);void partyOverlay(null);return;}
 const now=Date.now();history=retainHistory(history.filter(h=>h.seq>(h.party?partyAck:acknowledged)&&P.freshHit(h,now)));
 const common={epoch,prefs,clear:false,memoryPressure};
 void overlay(prefs.overlay?{...common,channel:"personal",hits:history.filter(h=>!h.party)}:null);
 void partyOverlay(prefs.partyMode!=="Off"?{...common,channel:"party",hits:history.filter(h=>h.party)}:null);
 lastDelivery=now;lastSentSeq=seq;lastSentPressure=memoryPressure;
}
a2.on("companionPulse",data=>{
 if(!ready)return;
 const nextGeneration=data?.generation;
 // Ignore an older worker/heartbeat already in transit after a login or map change.
 if(Number.isSafeInteger(nextGeneration)&&Number.isSafeInteger(generation)&&nextGeneration<generation)return;
 const was=game;game=data?.game===true;memoryPressure=data?.memoryPressure===true;engine.setMemoryPressure(memoryPressure);
 if(!game){receivedAt=0;if(Number.isSafeInteger(nextGeneration))generation=nextGeneration;if(was)send();report(!prefs.overlay&&prefs.partyMode==="Off"?"Overlay off":"Waiting for supported PvE area and character");return;}
 if(!was||nextGeneration!==generation){generation=nextGeneration;epoch=Date.now().toString(36)+":"+String(generation)+":"+ ++epochSerial;history=[];acknowledged=partyAck=seq;receivedAt=0;lastDelivery=0;}
 const now=Date.now();
 if((prefs.overlay||prefs.partyMode!=="Off")&&Array.isArray(data.hits)){
  for(const h of data.hits.slice(-128)){
   if(Number.isFinite(h.amount)&&h.amount>0&&P.freshHit(h,now)&&(!h.abyss||prefs.abyss)&&(!h.pvp||prefs.pvp)&&(h.party?prefs.partyMode!=="Off":prefs.overlay))history.push({...h,seq:++seq,received:now});
  }
  history=retainHistory(history.filter(h=>P.freshHit(h,now)));
 }
 if((prefs.overlay||prefs.partyMode!=="Off")&&(seq!==lastSentSeq||memoryPressure!==lastSentPressure||!was||!lastDelivery||now-lastDelivery>5000))send();else if(!prefs.overlay&&prefs.partyMode==="Off")history=[];
 if(data.hits?.length)receivedAt=now;
 report(!prefs.overlay&&prefs.partyMode==="Off"?"Overlay off":now-receivedAt<5000?"Receiving combat hits":"Waiting for combat hits");
});
a2.on("widget-message",({name,data})=>{if(!["floater","party-pulse"].includes(name))return;
 if(data?.action==="pulse-size"&&Number.isFinite(data.width)&&Number.isFinite(data.height)){const prefix=name==="party-pulse"?"party":"personal";prefs[prefix+"Width"]=data.width;prefs[prefix+"Height"]=data.height;prefs=P.simplifyLook(prefs);void save(prefs);return;}
 if(data?.action==="party-lock-state"){if(prefs.partyLock!==data.locked){prefs.partyLock=data.locked===true;update();void save(prefs);}return;}
 if(data?.pulseEpoch!==epoch)return;
 if(Number.isSafeInteger(data.ack)&&data.ack<=seq){if(name==="party-pulse")partyAck=Math.max(partyAck,data.ack);else acknowledged=Math.max(acknowledged,data.ack);history=history.filter(h=>h.seq>(h.party?partyAck:acknowledged));}if(name==="floater"&&data.diagnostics){const d=data.diagnostics;const ms=Number.isFinite(d.meanMs)?Math.round(d.meanMs)+" ms":"—";$("pulse-diagnostics").textContent=`Decoded hit → animation submission: ${ms} average · ${d.shown} displayed/updated · ${d.suppressed} layout suppressions · ${d.dropped} render queue drops · ${d.peak} peak queue`;}});
a2.on("game",v=>{if(v?.running===false){game=false;send();}});a2.on("visible",v=>{visible=v!==false;syncPreview();});document.addEventListener("visibilitychange",syncPreview);
window.addEventListener("pagehide",()=>{clearTimeout(previewTimer);clearPreviewQueue();engine.destroy();},{once:true});
(async()=>{await a2.ready();const saved=await a2.storage.get("pulse-prefs");prefs=P.simplifyLook(saved||P.preset("Clean Combat"));customPresets=P.cleanCustom(await a2.storage.get("pulse-custom-presets"));refreshCustom();update();await a2.widgets.lock(prefs.lock);ready=true;document.body.dataset.pulseReady="true";update();syncPreview();window.reportAssistant?.("Waiting for personal damage");})().catch(e=>{status.textContent="Unable to load settings: "+String(e);});


