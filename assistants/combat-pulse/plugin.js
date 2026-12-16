"use strict";
const P=CombatPulse,$=id=>document.getElementById(id),preview=$("preview"),status=$("status");
let prefs=P.normalize(),visible=false,game=false,ready=false,paused=false,previewTimer=0,mode="Normal combat",serial=0,history=[],seq=0,epoch=Date.now().toString(36),lastDelivery=0,receivedAt=0;
const engine=P.renderer(preview,(id,name)=>CombatIcons.resolve(id,"skill",name)),buffer=new P.HitBuffer();
const overlay=Companion.overlay("floater",{width:520,height:340},s=>status.textContent=s||"");
const save=Companion.preference(v=>a2.storage.set("pulse-prefs",v),$("save-status"));
const tabs=["General","Appearance","Motions & Effects","Layout & Position"];
const controls=new Map(),panels=new Map(),previewModes=["Normal combat","Fast rotation","Heavy hits","Multi-hit","DoT spam","Burst","Healer","PvP","Stress test","Manual"];
const schema={
"General":[["overlay","Show live overlay","bool"],["lock","Lock overlay / click through","bool"],["group","Hit grouping",["Individual","Combined","Accumulating","Largest hit"]],["groupMs","Grouping window (ms)",30,300,10],["minDamage","Minimum damage",1,1000000,1],["critOnly","Critical hits only","bool"],["heavyOnly","Heavy hits only","bool"],["dot","Include periodic damage","bool"],["summon","Include summon damage","bool"],["exclude","Exclude skill IDs (comma separated)","text"],["adaptive","Adaptive impact thresholds","bool"],["reducedMotion","Reduced motion","bool"]],
"Appearance":[["font","Font",Object.keys(P.fonts)],["scale","Number size (%)",50,200,5],["weight","Font weight",400,900,100],["italic","Italic","bool"],["spacing","Letter spacing",-1,4,.5],["outline","Outline",0,4,.5],["shadow","Shadow",0,5,1],["opacity","Text opacity (%)",20,100,5],["normalColor","Normal color","color"],["criticalColor","Critical color","color"],["strongColor","Strong color","color"],["heavyColor","Heavy color","color"],["format","Number format",["Full","Compact","Precise"]],["precision","Decimal places",0,3,1],["separator","Thousands separators","bool"],["criticalMark","Critical symbol","bool"],["skillName","Skill name subtitle","bool"],["iconSide","Skill icon placement",["Left","Right"]],["iconShape","Skill icon shape",["Rounded","Square","Circle"]],["iconScale","Icon size (%)",60,140,5],["iconOpacity","Icon opacity (%)",20,100,5],["iconGap","Icon spacing",0,20,1],["iconBorder","Icon border","bool"]],
"Motions & Effects":[["motion","Normal motion",P.motions],["heavyMotion","Heavy hit motion",P.motions],["effect","Impact effect",P.effects],["effectIntensity","Effect intensity",0,100,5],["speed","Motion speed (%)",50,180,5],["distance","Travel distance (%)",25,180,5],["fadeIn","Fade-in (%)",0,30,1],["fadeOut","Fade-out (%)",10,70,5],["hold","Hold (%)",0,60,5]],
"Layout & Position":[["layout","Layout",P.layouts],["regionWidth","Region width (%)",30,100,5],["regionHeight","Region height (%)",30,100,5],["gap","Number spacing",0,30,1],["maxVisible","Maximum simultaneous numbers",3,24,1]]
};
const groups={
 General:[["Overlay","Display the floater during gameplay.",["overlay","lock"]],["Damage display","Choose how individual skill hits are presented.",["group","groupMs","minDamage"]],["Filters","Fine-tune which personal hits appear.",["critOnly","heavyOnly","dot","summon","exclude"]]],
 Appearance:[["Typography","Adjust the numbers without changing tracking.",["font","scale","weight","italic","spacing","outline","shadow","opacity"]],["Damage colors","Critical status and impact magnitude use separate colors.",["normalColor","criticalColor","strongColor","heavyColor"]],["Number format","Control damage text and its supporting label.",["format","precision","separator","criticalMark","skillName"]],["Skill icons","Tune the size and placement of the existing skill artwork.",["iconSide","iconShape","iconScale","iconOpacity","iconGap","iconBorder"]]],
 "Motions & Effects":[["Movement","Choose how ordinary and heavy hits move.",["motion","heavyMotion","speed","distance","reducedMotion"]],["Impact effects","Style the strongest hits without making every hit noisy.",["effect","effectIntensity","adaptive"]],["Timing","Fine-tune the entrance, readable hold and exit.",["fadeIn","hold","fadeOut"]]],
 "Layout & Position":[["Placement","Choose a display pattern and the available region.",["layout","regionWidth","regionHeight"]],["Clutter control","Keep simultaneous numbers readable.",["gap","maxVisible"]]]
};
const desc={Signature:"Balanced & readable",Precision:"Compact lane", "Classic RPG":"Classic typography",Overdrive:"Energetic impact",Inkblade:"Brush accents",Phantom:"Subtle & compact",Resonance:"Cumulative impact",Divinity:"Radiant accents",Ember:"Warm fire accents",Tempest:"Fluid movement"};
const notes={overlay:"Personal PvE damage outside Abyss.",lock:"Unlock to drag; lock to pass clicks to the game.",groupMs:"Applies to grouped hits.",exclude:"Comma-separated skill IDs.",adaptive:"Learn impact tiers from observed damage.",reducedMotion:"Gentler transitions and no impact art.",regionWidth:"Width within the overlay.",regionHeight:"Height within the overlay.",maxVisible:"Upper limit; stronger hits take priority."};
const rangeKeys=new Set(["scale","iconScale","iconOpacity","iconGap","spacing","outline","shadow","opacity","effectIntensity","speed","distance","fadeIn","fadeOut","hold","regionWidth","regionHeight","gap","maxVisible","groupMs"]);
function getValue(key){const m=key.match(/^(\w+):(\d+)$/);return m?prefs[m[1]][+m[2]]:prefs[key];}
function update(){
 for(const [key,node] of controls){const v=getValue(key);if(node.type==="checkbox")node.checked=!!v;else node.value=v;const out=node.parentElement.querySelector("output");if(out)out.textContent=String(v);}
 for(const b of document.querySelectorAll("[data-preset]"))b.setAttribute("aria-pressed",String(b.dataset.preset===prefs.preset));
 for(const [key,on] of [["groupMs",prefs.group!=="Individual"],["precision",prefs.format!=="Full"],["separator",prefs.format==="Full"],["effectIntensity",prefs.effect!=="Clean"&&!prefs.reducedMotion],["motion",!prefs.reducedMotion],["heavyMotion",!prefs.reducedMotion],["distance",!prefs.reducedMotion]]){const n=controls.get(key);if(n)n.disabled=!on;}
 for(let i=0;i<4;i++){const n=controls.get("thresholds:"+i);if(n)n.disabled=prefs.adaptive;}
}
let lockBusy=false;
async function changed(key,value){
 if(!ready)return;
 if(key==="lock"){if(lockBusy)return;lockBusy=true;const n=controls.get(key);n.disabled=true;try{await a2.widgets.lock(value);}catch(e){status.textContent="Unable to change overlay lock: "+String(e);return;}finally{lockBusy=false;n.disabled=false;update();}}
 const m=key.match(/^(\w+):(\d+)$/);
 if(m)prefs[m[1]][+m[2]]=value;else prefs[key]=value;
 if(!["overlay","lock","group","groupMs","minDamage","critOnly","heavyOnly","dot","summon","exclude"].includes(key))prefs.preset="Custom";
 prefs=P.normalize(prefs);update();buffer.clear();engine.clear();void save(prefs);send();if(visible)sample(true);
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
function group(parent,title,description){const section=document.createElement("section"),h=document.createElement("h3"),p=document.createElement("p"),grid=document.createElement("div");section.className="pulse-group";h.textContent=title;p.textContent=description;grid.className="pulse-settings";section.append(h,p,grid);parent.append(section);return grid;}
function tab(name){for(const [n,p] of panels)p.hidden=n!==name;for(const b of document.querySelectorAll(".pulse-tabs [role=tab]")){const on=b.dataset.tab===name;b.setAttribute("aria-selected",String(on));b.tabIndex=on?0:-1;}}
const prefsKeep=["overlay","lock","group","groupMs","minDamage","critOnly","heavyOnly","dot","summon","exclude","adaptive","thresholds","healing","incoming"];
for(const [index,name] of tabs.entries()){
 const b=document.createElement("button");b.type="button";b.dataset.tab=name;b.id="pulse-tab-"+index;b.setAttribute("role","tab");b.setAttribute("aria-controls","pulse-panel-"+index);b.textContent=name;b.onclick=()=>tab(name);b.onkeydown=e=>{const delta=e.key==="ArrowRight"?1:e.key==="ArrowLeft"?-1:0;if(!delta&&!["Home","End"].includes(e.key))return;e.preventDefault();const i=e.key==="Home"?0:e.key==="End"?tabs.length-1:(index+delta+tabs.length)%tabs.length;tab(tabs[i]);$("pulse-tab-"+i).focus();};document.querySelector(".pulse-tabs").append(b);
 const section=document.createElement("section");section.id="pulse-panel-"+index;section.className="pulse-panel";section.setAttribute("role","tabpanel");section.setAttribute("aria-labelledby",b.id);
 if(name==="Appearance"){
  const gallery=document.createElement("section"),h=document.createElement("h3"),p=document.createElement("p"),list=document.createElement("div");gallery.className="pulse-group";h.textContent="Choose a look";p.textContent="Presets change presentation only. Your tracking and filters stay intact.";list.className="pulse-presets";
  for(const preset of Object.keys(P.presets)){const button=document.createElement("button"),swatch=document.createElement("span"),label=document.createElement("b"),sub=document.createElement("small"),look=P.preset(preset);button.type="button";button.className="pulse-preset";button.dataset.preset=preset;swatch.className="pulse-swatch";swatch.style.setProperty("--sample",look.criticalColor);swatch.style.fontFamily=P.fonts[look.font];swatch.textContent=P.amountText(86420,look);label.textContent=preset;sub.textContent=desc[preset];button.append(swatch,label,sub);button.onclick=()=>{if(!ready)return;const keep=Object.fromEntries(prefsKeep.map(k=>[k,prefs[k]]));prefs=P.normalize({...look,...keep});update();buffer.clear();engine.clear();void save(prefs);send();sample(true);};list.append(button);}gallery.append(h,p,list);section.append(gallery);
 }
 const specs=new Map(Object.values(schema).flat().map(s=>[s[0],s]));
 for(const [title,description,keys] of groups[name]){
  let parent=section;if(title==="Filters"||title==="Timing"){parent=document.createElement("details");parent.className="pulse-advanced";const summary=document.createElement("summary");summary.textContent=title;parent.append(summary);section.append(parent);}
  const grid=group(parent,title,description);for(const key of keys)control(grid,specs.get(key));
 }
 if(name==="Motions & Effects"){const details=document.createElement("details"),summary=document.createElement("summary"),advanced=document.createElement("div");details.className="pulse-advanced";summary.textContent="Advanced impact tiers";advanced.className="pulse-tier-grid";for(let i=0;i<5;i++){const title=P.tiers[i],grid=group(advanced,title,i===0?"Smallest observed damage.":"Size, duration and impact art for this tier.");control(grid,["tierScale:"+i,"Number scale (%)",50,250,5]);control(grid,["tierIcon:"+i,"Icon scale (%)",50,180,5]);control(grid,["tierLife:"+i,"Duration (ms)",300,3000,100]);control(grid,["tierEffect:"+i,"Impact effect","bool"]);if(i<4)control(grid,["thresholds:"+i,"Threshold to "+P.tiers[i+1],1,1e9,1]);}details.append(summary,advanced);section.append(details);}
 if(name==="General"){const p=document.createElement("p");p.className="pulse-scope";p.textContent="Live support: personal PvE damage outside Abyss. Healing and PvP scenarios are simulation only.";section.append(p);}
 $("panels").append(section);panels.set(name,section);
}
tab("General");update();
for(const m of previewModes)$("preview-mode").append(new Option(m,m));
$("preview-mode").onchange=e=>{mode=e.target.value;engine.clear();buffer.clear();};$("preview-background").onchange=e=>preview.dataset.bg=e.target.value;
$("preview-pause").onclick=()=>{paused=!paused;$("preview-pause").textContent=paused?"Resume":"Pause";$("preview-pause").setAttribute("aria-pressed",String(paused));$("preview-state").textContent=paused?"Preview paused":"Simulated combat";$("preview-state").dataset.paused=String(paused);syncPreview();};$("preview-heavy").onclick=()=>sample(true);
$("reset").onclick=()=>{if(!ready)return;const {overlay,lock}=prefs;prefs=P.normalize({...P.base,overlay,lock});engine.clear();buffer.clear();update();if(ready){void save(prefs);send();}};
const iconIds=Object.keys(globalThis.CompanionSkillIndex?.byId||{}).filter(x=>/^\d+$/.test(x)).map(Number);
function sample(force=false){const r=Math.random(),n=force||mode==="Heavy hits"||mode==="Burst"?186520+Math.round(r*250000):mode==="DoT spam"?1000+Math.round(r*6000):Math.round([4280,28640,86420,186520][Math.min(3,Math.floor(r*4))]*(.8+Math.random()*.4));const k=serial++;const h={amount:n,skill:iconIds[k%Math.max(1,iconIds.length)]||0,target:1,kind:mode==="Healer"&&k%3===0?"heal":mode==="PvP"&&k%3===0?"incoming":"damage",at:Date.now(),crit:k%3===0,dot:mode==="DoT spam"};const demoPrefs=mode==="Healer"?{...prefs,healing:true}:mode==="PvP"?{...prefs,incoming:true}:prefs;const hits=mode==="Multi-hit"?Array.from({length:4},()=>({...h,amount:Math.round(n/4)})):[h];if(force||mode==="Manual"){engine.hit(h,demoPrefs);return;}for(const hit of hits)for(const output of buffer.push(hit,demoPrefs))engine.hit(output,demoPrefs);}
let lastSample=0;function syncPreview(){clearInterval(previewTimer);previewTimer=0;if(!visible||document.hidden){engine.clear();buffer.clear();return;}if(paused){buffer.clear();engine.clear();return;}previewTimer=setInterval(()=>{if(mode!=="Manual"&&Date.now()-lastSample>({"Fast rotation":180,"Stress test":100,"DoT spam":120,"Burst":260,"Heavy hits":720}[mode]||420)){lastSample=Date.now();sample();}for(const h of buffer.flush(prefs))engine.hit(h,{...prefs,healing:mode==="Healer"||prefs.healing,incoming:mode==="PvP"||prefs.incoming});},30);}
function send(){if(!ready)return;if(!prefs.overlay||!game){history=[];void overlay(null);return;}const now=Date.now();history=history.filter(h=>now-h.received<1800).slice(-128);void overlay({epoch,prefs,hits:history,clear:false});lastDelivery=now;}
a2.on("companionPulse",data=>{if(!ready)return;const was=game;game=data?.game===true;if(!game){if(was)send();return;}if(!was){epoch=Date.now().toString(36);history=[];}if(Array.isArray(data.hits)){for(const h of data.hits.slice(-128)){if(Number.isFinite(h.amount)&&h.amount>0)history.push({...h,seq:++seq,received:Date.now()});}history=history.slice(-128);}if(prefs.overlay&&(history.length||!was||Date.now()-lastDelivery>5000))send();else if(!prefs.overlay)history=[];if(data.hits?.length)receivedAt=Date.now();window.reportAssistant?.(!prefs.overlay?"Overlay off":Date.now()-receivedAt<5000?"Receiving personal damage":"Waiting for personal damage");});
a2.on("game",v=>{if(v?.running===false){game=false;send();}});a2.on("visible",v=>{visible=v!==false;syncPreview();});document.addEventListener("visibilitychange",syncPreview);
window.addEventListener("pagehide",()=>{clearInterval(previewTimer);buffer.clear();engine.clear();},{once:true});
(async()=>{await a2.ready();const saved=await a2.storage.get("pulse-prefs");prefs=P.normalize(saved||{});update();await a2.widgets.lock(prefs.lock);ready=true;syncPreview();window.reportAssistant?.("Waiting for personal damage");})().catch(e=>{status.textContent="Unable to load settings: "+String(e);});
