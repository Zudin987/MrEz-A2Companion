"use strict";
const P=CombatPulse,$=id=>document.getElementById(id),preview=$("preview"),status=$("status");
let customPresets=[],prefs=P.simplifyLook(),visible=false,game=false,ready=false,paused=false,previewTimer=0,mode="Normal combat",serial=0,history=[],seq=0,epoch=Date.now().toString(36),lastDelivery=0,receivedAt=0,generation=null;
const engine=P.renderer($("personal-preview"),(id,name,job)=>CombatIcons.resolve(id,"skill",name,job)),buffer=new P.HitBuffer(),previewQueue=new P.StreamQueue();
const partyPreview=P.partyRenderer($("party-preview"),(id,name,job)=>CombatIcons.resolve(id,"skill",name,job));
let previewFrame=0;
function previewPrefs(){return {...prefs,healing:mode==="Healer"||prefs.healing,incoming:mode==="PvP"||prefs.incoming};}
function clearPreviewQueue(){partyPreview.clear();cancelAnimationFrame(previewFrame);previewFrame=0;previewQueue.clear();buffer.clear();}
function previewEnqueue(hit){previewQueue.push({...hit,received:Date.now()},performance.now(),P.groupMode(prefs)==="Accumulating");if(previewQueue.length&&!previewFrame)previewFrame=requestAnimationFrame(renderPreview);}
function renderPreview(now){previewFrame=0;const {hits,pressure}=previewQueue.take(now);const scene=previewPrefs();for(const hit of hits)engine.hit(hit,scene,pressure);if(previewQueue.length)previewFrame=requestAnimationFrame(renderPreview);}
const overlay=Companion.overlay("floater",()=>({width:prefs.personalWidth,height:prefs.personalHeight}),s=>status.textContent=s||"");
const partyOverlay=Companion.overlay("party-pulse",()=>({width:prefs.partyWidth,height:prefs.partyHeight}),s=>status.textContent=s||"");
const save=Companion.preference(v=>a2.storage.set("pulse-prefs",v),$("save-status"));
const tabs=["General","Appearance","Motions & Effects","Layout & Position"];
const controls=new Map(),panels=new Map(),previewModes=["Normal combat","Fast rotation","Heavy hits","Multi-hit","DoT spam","Burst","Healer","PvP","Stress test","Manual"];
const schema={
"General":[["partyMode","Party highlights",["Off","Rare","Balanced","Frequent"]],["partyLock","Lock party overlay","bool"],["partyMotion","Party animation",["Fade","Rise","Impact","Spotlight"]],["partyScale","Party highlight size (%)",50,200,5],["partyOpacity","Party opacity (%)",20,100,5],["partyShake","Party impact shake (%)",0,200,5],["partySource","Track teammates",["All party","Selected teammate"]],["partyName","Teammate name","text"],["partySide","Teammate display side",["Left","Right"]],["partyY","Teammate vertical position (%)",15,85,1],["overlay","Show live overlay","bool"],["lock","Lock overlay / click through","bool"],["healing","Outgoing healing","bool"],["incoming","Incoming damage","bool"],["abyss","Allow Abyss (personal only)","bool"],["pvp","Recognized PvP hits (experimental)","bool"],["group","Hit grouping",["Individual","Combined","Accumulating","Largest hit"]],["groupMs","Grouping window (ms)",30,300,10],["minDamage","Minimum damage",1,1000000,1],["critOnly","Critical hits only","bool"],["heavyOnly","Heavy hits only","bool"],["dot","Include periodic damage","bool"],["summon","Include summon damage","bool"],["exclude","Exclude skill IDs (comma separated)","text"],["adaptive","Adaptive impact thresholds","bool"],["reducedMotion","Reduced motion","bool"]],
"Appearance":[["font","Font",Object.keys(P.fonts)],["scale","Number size (%)",50,200,5],["weight","Font weight",400,900,100],["italic","Italic","bool"],["spacing","Letter spacing",-1,4,.5],["outline","Outline",0,4,.5],["shadow","Shadow",0,5,1],["opacity","Text opacity (%)",20,100,5],["normalColor","Normal color","color"],["criticalColor","Critical color","color"],["strongColor","Strong color","color"],["heavyColor","Heavy color","color"],["format","Number format",["Full","Compact"]],["precision","Decimal places",0,3,1],["separator","Thousands separators","bool"],["criticalMark","Critical symbol","bool"],["skillName","Skill name subtitle","bool"],["backMark","Back attack indicator","bool"],["hitBreakdown","Multi-hit breakdown","bool"],["criticalScale","Critical size (%)",75,160,5],["criticalWeight","Critical font weight",400,900,50],["criticalFont","Critical font",["Same",...Object.keys(P.fonts)]],["criticalLife","Critical duration (%)",75,160,5],["iconSide","Skill icon placement",["Left","Right"]],["iconShape","Skill icon shape",["Rounded","Square","Circle"]],["iconMode","Icon scaling",P.iconModes.slice(0,2)],["iconScale","Icon size (%)",60,140,5],["iconOpacity","Icon opacity (%)",20,100,5],["iconGap","Icon spacing",0,20,1],["iconBorder","Icon border","bool"]],
"Motions & Effects":[["motion","Normal motion",P.motions],["heavyMotion","Heavy hit motion",P.motions],["emphasis","Heavy hit emphasis",0,100,5],["duration","Number duration",P.durationModes],["effectTier","Show artistic effects on",P.effectModes],["glow","Text & icon glow",0,100,5],["impactShake","Impact shake (legacy)",P.shakeModes],["shakeStrength","Personal impact shake (%)",0,200,5],["effect","Impact effect",P.effects],["effectIntensity","Effect intensity",0,100,5],["speed","Motion speed (%)",50,180,5],["distance","Travel distance (%)",25,180,5],["fadeIn","Fade-in (%)",0,30,1],["fadeOut","Fade-out (%)",10,70,5],["hold","Hold (%)",0,60,5]],
"Layout & Position":[["displayMode","Personal display behavior",P.displayModes],["anchorX","Fixed horizontal position (%)",5,95,1],["anchorY","Fixed vertical position (%)",5,95,1],["separateRegions","Separate damage and healing regions","bool"],["layout","Layout",P.layouts],["regionWidth","Region width (%)",30,100,5],["regionHeight","Region height (%)",30,100,5],["gap","Number spacing",0,30,1],["overlapMode","Overlap behavior",P.overlapModes],["maxVisible","Maximum simultaneous numbers",3,24,1]]
};
const groups={
 General:[["Start here","Show your own hits; unlock to position the overlay.",["overlay","lock","displayMode","scale","opacity","shakeStrength"]],["Party Pulse","Independent overlay for impressive teammate hits. Unlock to drag or resize.",["partyMode","partyMotion","partyScale","partyOpacity","partyShake","partyLock","partySource","partyName"]],["Damage display","Choose how your own skill hits appear.",["group"]],["Filters","Fine-tune which personal hits appear.",["minDamage","critOnly","heavyOnly","dot","summon","exclude","healing","incoming","abyss","pvp"]]],
 Appearance:[["Damage numbers","Choose the everyday look.",["font","format","criticalScale"]],["Skill icons","Match the number or keep a consistent icon size.",["iconMode","iconScale"]],["Fine-tune typography","Optional font and contrast details.",["weight","italic"]],["Damage colors","Optional individual colors.",["normalColor","criticalColor","strongColor","heavyColor"]],["Hit labels","Optional extra combat information.",["criticalMark","skillName","backMark","hitBreakdown"]],["Icon details","Optional icon position and shape.",["iconSide"]]],
 "Motions & Effects":[["Movement","Choose the usual movement.",["motion","speed","reducedMotion"]],["Damage emphasis","Control the entire damage hierarchy without editing each tier.",["emphasis","duration","glow"]],["Impact effects","Select artwork and when it appears.",["effect","effectIntensity","effectTier"]],["Advanced movement","Override the motion of heavy hits and travel distance.",["heavyMotion","distance"]]],
 "Layout & Position":[["Placement","Choose a display pattern and the available region.",["anchorX","anchorY","layout"]],["Clutter control","Keep simultaneous numbers readable.",["overlapMode","maxVisible"]],["Advanced placement","Optional spacing and feedback regions.",["separateRegions"]]]
};
const desc={"Clean Combat":"Fixed anchor · clean hits",Signature:"Balanced & readable",Precision:"Compact lane", "Classic RPG":"Classic typography",Overdrive:"Electric impact",Seraph:"Ethereal feather accents",Phantom:"Subtle & compact",Resonance:"Cumulative impact",Divinity:"Radiant accents",Ember:"Warm fire accents",Tempest:"Fluid movement"};
const notes={partyMode:"Rare: standout hits only. Balanced: strong hits and big moments. Frequent: more Tier 2 highlights. Each teammate is calibrated independently.",partyName:"Enter the exact character name. Empty means no selected teammate.",partySide:"The party lane stays separate from your personal numbers.",partyY:"Move the teammate lane vertically without changing personal placement.",impactShake:"Brief synchronized number and icon shake on critical and heavy hits. Automatically weakens in crowded combat; respects reduced motion.",overlapMode:"Dynamic mode: prevent collisions, allow modest overlap, or remove collision restrictions. The visible-number limit always applies.",emphasis:"0% uses uniform damage-tier sizes; critical size remains independent.",duration:"Changes how long every damage tier stays visible.",glow:"Glow grows with the rendered number and icon. Set to 0% to disable.",iconMode:"Matched icons grow with damage and critical hits. Fixed icons keep a constant size.",overlay:"Personal combat feedback is enabled by default when the assistant is active.",lock:"Unlock to drag; lock to pass clicks to the game.",groupMs:"Applies to grouped hits.",exclude:"Comma-separated skill IDs.",adaptive:"Learn impact tiers from observed damage.",reducedMotion:"Gentler transitions and no impact art.",regionWidth:"Width within the overlay.",regionHeight:"Height within the overlay.",maxVisible:"Upper limit; stronger hits take priority."};
const rangeKeys=new Set(["partyScale","partyOpacity","partyShake","shakeStrength","partyY","emphasis","glow","anchorX","anchorY","criticalScale","criticalLife","scale","iconScale","iconOpacity","iconGap","spacing","outline","shadow","opacity","effectIntensity","speed","distance","fadeIn","fadeOut","hold","regionWidth","regionHeight","gap","maxVisible","groupMs"]);
function getValue(key){const m=key.match(/^(\w+):(\d+)$/);return m?prefs[m[1]][+m[2]]:prefs[key];}
function update(){
 partyPreview.configure(prefs);
 for(const [key,node] of controls){const v=getValue(key);if(node.type==="checkbox")node.checked=!!v;else node.value=v;const out=node.parentElement.querySelector("output");if(out)out.textContent=String(v);}
 for(const b of document.querySelectorAll("[data-preset],[data-quick-look]"))b.setAttribute("aria-pressed",String((b.dataset.preset||b.dataset.quickLook)===prefs.preset));
 for(const [key,on] of [["group",prefs.displayMode!=="Fixed — Accumulate"],["groupMs",P.groupMode(prefs)!=="Individual"],["anchorX",P.fixed(prefs)],["anchorY",P.fixed(prefs)],["layout",!P.fixed(prefs)],["overlapMode",!P.fixed(prefs)],["regionWidth",!P.fixed(prefs)],["regionHeight",!P.fixed(prefs)],["separateRegions",!P.fixed(prefs)],["precision",prefs.format!=="Full"],["separator",prefs.format==="Full"],["effectIntensity",prefs.effect!=="Clean"&&!prefs.reducedMotion],["effectTier",prefs.effect!=="Clean"&&!prefs.reducedMotion],["impactShake",!prefs.reducedMotion],["motion",!prefs.reducedMotion&&!P.fixed(prefs)],["heavyMotion",!prefs.reducedMotion&&!P.fixed(prefs)],["distance",!prefs.reducedMotion&&!P.fixed(prefs)],["gap",prefs.displayMode==="Dynamic"||prefs.displayMode==="Fixed — Stack"]]){const n=controls.get(key);if(n){n.disabled=!on;const row=n.closest(".pulse-control");if(row)row.hidden=!on;}}
 for(const key of ["partySource","partyName","partyMotion","partyScale","partyOpacity","partyShake","partyLock"]){const n=controls.get(key);if(n){const show=prefs.partyMode!=="Off"&&(key!=="partyName"||prefs.partySource==="Selected teammate");n.disabled=!show;n.closest(".pulse-control").hidden=!show;}}
 const advancedTiers=$("pulse-advanced-tiers");if(advancedTiers)advancedTiers.hidden=prefs.iconMode!==P.iconModes[2]&&prefs.adaptive;
 for(let i=0;i<5;i++){const icon=controls.get("tierIcon:"+i);if(icon){icon.disabled=prefs.iconMode!==P.iconModes[2];icon.closest(".pulse-control").hidden=icon.disabled;}const n=controls.get("thresholds:"+i);if(n){n.disabled=prefs.adaptive;n.closest(".pulse-control").hidden=n.disabled;}if(icon){const group=icon.closest(".pulse-group");if(group)group.hidden=icon.disabled&&(!n||n.disabled);}}
}
let lockBusy=false;
async function changed(key,value){
 if(!ready){update();return;}
 if(key==="lock"){if(lockBusy)return;lockBusy=true;const n=controls.get(key);n.disabled=true;try{await a2.widgets.lock(value);}catch(e){status.textContent="Unable to change overlay lock: "+String(e);return;}finally{lockBusy=false;n.disabled=false;update();}}
 const m=key.match(/^(\w+):(\d+)$/);
 if(m)prefs[m[1]][+m[2]]=value;else prefs[key]=value;
 if(key==="shakeStrength")prefs.impactShake=value===0?"Off":"Adaptive";
 if(key==="impactShake")prefs.shakeStrength=({Off:0,Subtle:50,Adaptive:100,Cinematic:130})[value];
 if(!key.startsWith("party")&&!["overlay","lock","group","groupMs","minDamage","critOnly","heavyOnly","dot","summon","exclude","shakeStrength"].includes(key))prefs.preset="Custom";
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
function group(parent,title,description){const section=document.createElement("section"),h=document.createElement("h3"),p=document.createElement("p"),grid=document.createElement("div");section.className="pulse-group";h.textContent=title;p.textContent=description;grid.className="pulse-settings";section.append(h,p,grid);parent.append(section);return grid;}
function tab(name){for(const [n,p] of panels)p.hidden=n!==name;for(const b of document.querySelectorAll(".pulse-tabs [role=tab]")){const on=b.dataset.tab===name;b.setAttribute("aria-selected",String(on));b.tabIndex=on?0:-1;}}
const prefsKeep=["partyMotion","partyScale","partyOpacity","partyShake","partyLock","partyWidth","partyHeight","personalWidth","personalHeight","shakeStrength","partyMode","partySource","partyName","partySide","partyY","reducedMotion","impactShake","overlapMode","abyss","pvp","displayMode","anchorX","anchorY","separateRegions","overlay","lock","group","groupMs","minDamage","critOnly","heavyOnly","dot","summon","exclude","adaptive","thresholds","healing","incoming"];
function applyLook(name){
 if(!ready)return;const look=P.preset(name),keep=Object.fromEntries(prefsKeep.map(k=>[k,prefs[k]]));
 prefs=P.simplifyLook({...look,...keep,...(name==="Clean Combat"?{displayMode:look.displayMode,impactShake:look.impactShake,shakeStrength:look.shakeStrength,group:look.group}: {})});
 update();clearPreviewQueue();engine.clear();void save(prefs);send();if(visible)sample(true);
}
for(const [index,name] of tabs.entries()){
 const b=document.createElement("button");b.type="button";b.dataset.tab=name;b.id="pulse-tab-"+index;b.setAttribute("role","tab");b.setAttribute("aria-controls","pulse-panel-"+index);b.textContent=name;b.onclick=()=>tab(name);b.onkeydown=e=>{const delta=e.key==="ArrowRight"?1:e.key==="ArrowLeft"?-1:0;if(!delta&&!["Home","End"].includes(e.key))return;e.preventDefault();const i=e.key==="Home"?0:e.key==="End"?tabs.length-1:(index+delta+tabs.length)%tabs.length;tab(tabs[i]);$("pulse-tab-"+i).focus();};document.querySelector(".pulse-tabs").append(b);
 const section=document.createElement("section");section.id="pulse-panel-"+index;section.className="pulse-panel";section.setAttribute("role","tabpanel");section.setAttribute("aria-labelledby",b.id);
 if(name==="Appearance"){
  const gallery=document.createElement("section"),h=document.createElement("h3"),p=document.createElement("p"),list=document.createElement("div");gallery.className="pulse-group";h.textContent="Choose a look";p.textContent="Eight distinct looks. Timing, impact thresholds and spacing adapt automatically; tracking and filters stay intact.";list.className="pulse-presets";
  for(const preset of P.featuredPresets){const button=document.createElement("button"),swatch=document.createElement("span"),label=document.createElement("b"),sub=document.createElement("small"),look=P.preset(preset);button.type="button";button.className="pulse-preset";button.dataset.preset=preset;swatch.className="pulse-swatch";swatch.style.setProperty("--sample",look.criticalColor);swatch.style.fontFamily=P.fonts[look.font];const sampleText=document.createElement("span");sampleText.textContent=P.amountText(86420,look);if(P.effectAssets[look.effect]){const art=document.createElement("img");art.src=P.effectUrl(look.effect);art.alt="";swatch.append(art);}swatch.append(sampleText);label.textContent=preset;sub.textContent=desc[preset];button.append(swatch,label,sub);button.onclick=()=>applyLook(preset);list.append(button);}gallery.append(h,p,list);section.append(gallery);
  const custom=document.createElement("div");custom.className="pulse-group pulse-custom";custom.innerHTML='<h3>Saved looks</h3><p>Save, load, rename or duplicate your own appearance.</p><div class="pulse-custom-row"><input id="pulse-custom-name" maxlength="32" placeholder="Preset name" aria-label="Preset name"><button type="button" id="pulse-custom-save">Save current</button></div><div class="pulse-custom-row"><select id="pulse-custom-list" aria-label="Saved looks"></select><button type="button" id="pulse-custom-load">Load</button><button type="button" id="pulse-custom-rename">Rename</button><button type="button" id="pulse-custom-delete">Delete</button></div>';section.append(custom);
 }
 if(name==="General"){
 const quick=document.createElement("section");quick.className="pulse-quick";const title=document.createElement("h3");title.textContent="Choose your personal style";quick.append(title);
 const choices=document.createElement("div");choices.className="pulse-quick-choices";
 for(const [look,label,detail] of [["Clean Combat","Clean","Fixed · minimal effects"],["Signature","Balanced","Adaptive damage emphasis"],["Overdrive","Expressive","Animated · electric impact"]]){
  const button=document.createElement("button");button.type="button";button.dataset.quickLook=look;const strong=document.createElement("b"),small=document.createElement("small");strong.textContent=label;small.textContent=detail;button.append(strong,small);button.onclick=()=>{if(!ready)return;if(look!=="Clean Combat")prefs.displayMode=P.preset(look).displayMode;applyLook(look);};choices.append(button);
 }quick.append(choices);section.append(quick);
 }
 const specs=new Map(Object.values(schema).flat().map(s=>[s[0],s]));
 for(const [title,description,keys] of groups[name]){
  let parent=section;if(["Filters","Timing","Fine-tune typography","Damage colors","Hit labels","Critical hits","Icon details","Advanced movement","Advanced placement"].includes(title)){parent=document.createElement("details");parent.className="pulse-advanced";const summary=document.createElement("summary");summary.textContent=title;parent.append(summary);section.append(parent);}
  const grid=group(parent,title,description);for(const key of keys)control(grid,specs.get(key));
 }
 if(name==="General"){const p=document.createElement("p");p.className="pulse-scope";p.textContent="Personal damage, healing and incoming hits have independent filters. Party Pulse shows confirmed direct teammate damage in supported instanced PvE only; it does not change DPS Meter totals.";section.append(p);}
 $("panels").append(section);panels.set(name,section);
}
tab("General");update();
function refreshCustom(selected=""){const n=$("pulse-custom-list");n.replaceChildren(new Option("Select saved look",""));for(const x of customPresets)n.append(new Option(x.name,x.name));n.value=selected;}
async function persistCustom(next,selected=""){try{await a2.storage.set("pulse-custom-presets",next);customPresets=next;refreshCustom(selected);}catch(e){status.textContent="Unable to save looks: "+String(e);}}
$("pulse-custom-save").onclick=()=>{if(!ready)return;const name=$("pulse-custom-name").value.trim();if(!name||name.length>32||customPresets.some(x=>x.name===name)||customPresets.length>=16){status.textContent="Use a unique name (up to 16 saved looks).";return;}void persistCustom([...customPresets,{name,prefs:P.normalize(prefs)}],name);};
$("pulse-custom-load").onclick=()=>{if(!ready)return;const x=customPresets.find(x=>x.name===$("pulse-custom-list").value);if(!x)return;const keep=Object.fromEntries(prefsKeep.map(k=>[k,prefs[k]]));prefs=P.simplifyLook({...x.prefs,...keep,preset:"Custom"});update();clearPreviewQueue();engine.clear();void save(prefs);send();sample(true);};
$("pulse-custom-rename").onclick=()=>{if(!ready)return;const old=$("pulse-custom-list").value,name=$("pulse-custom-name").value.trim();if(!old||!name||name.length>32||customPresets.some(x=>x.name===name))return;void persistCustom(customPresets.map(x=>x.name===old?{...x,name}:x),name);};
$("pulse-custom-delete").onclick=()=>{if(!ready)return;const old=$("pulse-custom-list").value;if(old)void persistCustom(customPresets.filter(x=>x.name!==old));};refreshCustom();
for(const m of previewModes)$("preview-mode").append(new Option(m,m));
$("preview-mode").onchange=e=>{mode=e.target.value;engine.clear();clearPreviewQueue();syncPreview();};$("preview-background").onchange=e=>preview.dataset.bg=e.target.value;
$("preview-pause").onclick=()=>{paused=!paused;$("preview-pause").textContent=paused?"Resume":"Pause";$("preview-pause").setAttribute("aria-pressed",String(paused));$("preview-state").textContent=paused?"Preview paused":"Simulated combat";$("preview-state").dataset.paused=String(paused);syncPreview();};$("preview-heavy").onclick=()=>sample(true);
$("reset").onclick=()=>{if(!ready)return;const {overlay,lock}=prefs;prefs=P.simplifyLook({...P.preset("Clean Combat"),overlay,lock});engine.clear();clearPreviewQueue();update();void save(prefs);send();if(visible)sample(true);};
const iconIds=Object.keys(globalThis.CompanionSkillIndex?.byId||{}).filter(x=>/^\d+$/.test(x)).map(Number);
function sample(force=false){const r=Math.random(),n=force||mode==="Heavy hits"||mode==="Burst"?186520+Math.round(r*250000):mode==="DoT spam"?1000+Math.round(r*6000):Math.round((r<.2?4280:r<.65?28640:r<.9?86420:r<.98?186520:428960)*(.8+Math.random()*.4));const k=serial++;const h={back:k%5===0,parts:mode==="Multi-hit"?[Math.round(n*.7),n-Math.round(n*.7)]:undefined,amount:n,skill:iconIds[k%Math.max(1,iconIds.length)]||0,target:1,kind:mode==="Healer"&&k%3===0?"heal":mode==="PvP"&&k%3===0?"incoming":"damage",at:Date.now(),crit:k%3===0,dot:!force&&mode==="DoT spam"};if(prefs.partyMode!=="Off"){
 const actor=k%2+10,actorName=prefs.partySource==="Selected teammate"?(prefs.partyName||"Selected teammate"):k%2?"Ranger":"Sorcerer";
 const ph={...h,name:"Simulated skill",party:true,actor,actorName,job:k%2?"Ranger":"Sorcerer",kind:"damage",dot:false};
 if(force||!partyPreview.model.players.has(actor+":"+actorName)){for(let i=0;i<8;i++)partyPreview.model.offer({...ph,amount:20000+i*7000},prefs);}
 partyPreview.hit({...ph,amount:force?1286420:n},prefs);
 }const scenePrefs=mode==="Healer"?{...prefs,healing:true}:mode==="PvP"?{...prefs,incoming:true}:prefs;const demoPrefs=force?{...scenePrefs,minDamage:1,critOnly:false,heavyOnly:false,dot:true,exclude:"",adaptive:false}:scenePrefs;const hits=mode==="Multi-hit"?Array.from({length:4},()=>({...h,amount:Math.round(n/4)})):mode==="Burst"?Array.from({length:4},(_,i)=>({...h,at:h.at+i*8,amount:Math.round(n*[1,.36,.72,.18][i]),crit:i===0||i===2,skill:iconIds[(k+i)%Math.max(1,iconIds.length)]||0})):[h];if(force||mode==="Manual"){engine.hit(h,demoPrefs);return;}for(const hit of hits)for(const output of buffer.push(hit,demoPrefs))previewEnqueue(output);}
let lastSample=0;
const samplePeriod=()=>({"Fast rotation":180,"Stress test":100,"DoT spam":120,"Burst":260,"Heavy hits":720}[mode]||420);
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
 const personal=items.filter(h=>!h.party).slice(-128),party=items.filter(h=>h.party).slice(-Math.max(1,Math.min(16,128-personal.length)));
 return personal.concat(personal.length===128?[]:party).sort((a,b)=>a.seq-b.seq);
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

