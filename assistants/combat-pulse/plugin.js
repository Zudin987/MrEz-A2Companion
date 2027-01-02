"use strict";
const P=CombatPulse,$=id=>document.getElementById(id),preview=$("preview"),status=$("status");
let customPresets=[],partyPresets=[],prefs=P.simplifyLook(),visible=false,game=false,ready=false,paused=false,previewTimer=0,mode="Normal combat",serial=0,history=[],seq=0,epoch=Date.now().toString(36),lastDelivery=0,receivedAt=0,generation=null;
const engine=P.renderer($("personal-preview"),(id,name,job)=>CombatIcons.resolvePulse(id,name,job)),buffer=new P.HitBuffer(),previewQueue=new P.StreamQueue();
const previewRate=P.rateDisplay($("personal-preview"));
const partyPreview=P.partyRenderer($("party-preview"),(id,name,job)=>CombatIcons.resolvePulse(id,name,job));
let previewFrame=0,sliderFrame=0;
let workspaceReduced=false;
function effectivePulse(){return workspaceReduced?{...prefs,reducedMotion:true}:prefs;}
a2.on("companionComfort",value=>{
 workspaceReduced=value?.reduceMotion===true;
 if(ready){update();send();syncPreview();}
});
function previewPrefs(){return {...effectivePulse(),adaptive:false};}
function describeImpact(key,v,node){
 if(["iconGap","gap"].includes(key))return v+" px";if(key==="groupMs")return v+" ms";if(key==="maxVisible")return String(v);if(key==="criticalWeight")return String(v);
 if(!["shakeStrength","partyShake"].includes(key))return v+"%";
 const label=v===0?"Off":v<=25?"Subtle":v<=50?"Light":v<=100?"Strong":v<=150?"Heavy":"Extreme";
 node.setAttribute("aria-valuetext",v+" · "+label);
 node.title=label;
 return v+" · "+label;
}
function clearPreviewQueue(){previewRate.clear();partyPreview.clear();cancelAnimationFrame(previewFrame);previewFrame=0;previewQueue.clear();buffer.clear();}
function previewEnqueue(hit){previewQueue.push({...hit,received:Date.now()},performance.now(),P.groupMode(prefs)==="Accumulating");if(previewQueue.length&&!previewFrame)previewFrame=requestAnimationFrame(renderPreview);}
function renderPreview(now){previewFrame=0;const {hits,pressure}=previewQueue.take(now);const scene=previewPrefs();for(const hit of hits)engine.hit(hit,scene,pressure);if(previewQueue.length)previewFrame=requestAnimationFrame(renderPreview);}
const overlay=Companion.overlay("floater",()=>({width:prefs.personalWidth,height:prefs.personalHeight}),s=>status.textContent=s||"");
const partyOverlay=Companion.overlay("party-pulse",()=>({width:prefs.partyWidth,height:prefs.partyHeight}),s=>status.textContent=s||"");
const save=Companion.preference(v=>a2.storage.set("pulse-prefs",v),$("save-status"));
const tabs=["Personal","Party","Advanced Custom"];
let activeTab="Personal",movingAnchor=false,editingAnchor=false;
let skillDiscovery=false,skillDiscoveryTimer=0;const discoveredSkills=new Map();
const controls=new Map(),panels=new Map(),previewModes=["Normal combat","Fast rotation","Sustained damage","Critical hits","Heavy hits","Exceptional hits","Manual"];
const schema={
 Personal:[["overlay","Enable overlay","bool"],["lock","Lock overlay","bool"],["scale","Size",50,200,5],["opacity","Opacity",20,100,5],["font","Font",Object.keys(P.fonts)],["format","Number format",["Full","Compact"]],["colorTheme","Color theme",[...Object.keys(P.colorThemes),"Custom"]],["normalColor","Normal","color"],["criticalColor","Critical","color"],["strongColor","Strong","color"],["heavyColor","Heavy","color"],["displayMode","Placement",P.displayModes],["layout","Direction",P.layouts],["duration","Duration",P.durationModes],["stackSpacing","Stack spacing",["Compact","Balanced","Spacious"]],["transition","Stack transition",["Smooth","Snappy"]],["showRate","Show damage/sec","bool"],["shakeStrength","Impact shake",0,200,5],["effect","Impact effect",P.effects]],
 Party:[["partyEnabled","Enable overlay","bool"],["partyLock","Lock overlay","bool"],["partyScale","Size",50,200,5],["partyOpacity","Opacity",20,100,5],["partyFont","Font",Object.keys(P.fonts)],["partyFormat","Number format",["Full","Compact"]],["partyColorTheme","Color theme",["Class colors","Custom"]],["partyNormalColor","Normal","color"],["partyCriticalColor","Critical","color"],["partyMode","Highlight frequency",["Rare","Balanced","Frequent"]],["partyShake","Impact shake",0,200,5],["partyMotion","Animation style",["Fade","Rise","Impact","Spotlight"]]],
 Advanced:[["customFont","Font",Object.keys(P.fonts)],["customFontSize","Font size",50,200,5],["customIconSize","Skill icon size",60,140,5],["iconMode","Icon sizing",P.iconModes],["iconSide","Icon position",["Left","Right"]],["iconShape","Icon shape",["Rounded","Square","Circle"]],["iconOpacity","Icon opacity",20,100,5],["iconGap","Icon spacing",0,20,1],["iconBorder","Icon border","bool"],["skillName","Show skill name","bool"],["showFrontTag","Show front-attack label","bool"],["frontTagText","Front-attack text","text"],["showBackTag","Show back-attack label","bool"],["backTagText","Back-attack text","text"],["showCriticalTag","Show critical label","bool"],["criticalTagText","Critical text","text"],["showDoubleTag","Show double-hit label","bool"],["doubleTagText","Double-hit text","text"],["showPerfectTag","Show perfect-hit label","bool"],["perfectTagText","Perfect-hit text","text"],["showDotTag","Show DoT label","bool"],["dotTagText","DoT text","text"],["showSummonTag","Show summon label","bool"],["summonTagText","Summon text","text"],["showShieldBlockTag","Show shield-block label","bool"],["shieldBlockTagText","Shield-block text","text"],["showParryTag","Show parry label","bool"],["parryTagText","Parry text","text"],["showPerfectBlockTag","Show perfect-block label","bool"],["perfectBlockTagText","Perfect-block text","text"],["detailFontSize","Detail text size",50,150,5],["detailColor","Detail text color","color"],["detailPosition","Detail position",["Above","Below"]],["detailStyle","Detail style",["Text","Badge"]],["detailSeparator","Detail separator",[" · "," | "," / "]],["criticalMark","Critical marker","bool"],["criticalFont","Critical font",["Same",...Object.keys(P.fonts)]],["criticalScale","Critical size",75,160,5],["criticalWeight","Critical weight",400,900,50],["criticalLife","Critical duration",75,160,5],["showNormal","Normal attack","bool"],["showCritical","Critical","bool"],["showDouble","Double chance","bool"],["showPerfect","Perfect","bool"],["showFront","Front attack","bool"],["showBack","Back attack","bool"],["showShieldBlock","Shield block","bool"],["showParry","Parry","bool"],["showPerfectBlock","Perfect block","bool"],["showDot","Damage over time","bool"],["showSummon","Summon damage","bool"],["showHealing","Endurance / restoration","bool"],["showIncoming","Incoming damage","bool"],["showRecovery","Recovery events (when identified)","bool"],["showMisc","Miscellaneous","bool"],["minDamage","Minimum damage",1,1000000,100],["critOnly","Critical-only filter","bool"],["heavyOnly","Heavy-only filter","bool"],["dot","Include DoT","bool"],["summon","Include summons","bool"],["healing","Include healing","bool"],["incoming","Include incoming damage","bool"],["abyss","Include Abyss","bool"],["pvp","Include PvP","bool"],["include","Manual include IDs (advanced)","text"],["exclude","Manual exclude IDs (advanced)","text"],["motion","Normal animation",P.motions],["heavyMotion","Heavy animation",P.motions],["effectTier","Effect threshold",P.effectModes],["glow","Glow intensity",0,100,5],["effectIntensity","Effect intensity",0,100,5],["speed","Animation speed",50,180,5],["distance","Travel distance",25,180,5],["fadeIn","Fade in",0,30,1],["fadeOut","Fade out",10,70,1],["hold","Hold time",0,60,1],["regionWidth","Display region width",30,100,5],["regionHeight","Display region height",30,100,5],["gap","Stack gap",0,30,1],["maxVisible","Maximum visible hits",3,24,1],["group","Hit grouping",["Individual","Combined","Accumulating","Largest hit"]],["groupMs","Grouping window",30,300,10],["overlapMode","Overlap handling",P.overlapModes]],
 Shared:[["reducedMotion","Reduced motion","bool"]]
};
const groups={
 Personal:[["Overlay","Unlock to move or resize either overlay.",["overlay","lock"]],["Appearance","",["font","format","scale","opacity","colorTheme","normalColor","criticalColor","strongColor","heavyColor"]],["Behavior","",["displayMode","layout","duration","stackSpacing","transition","showRate"]],["Animation","",["shakeStrength","effect"]]],
 Party:[["Overlay","Unlock to move or resize either overlay.",["partyEnabled","partyLock"]],["Appearance","",["partyFont","partyFormat","partyScale","partyOpacity","partyColorTheme","partyNormalColor","partyCriticalColor"]],["Behavior","Highlights from confirmed teammates in supported instanced PvE.",["partyMode"]],["Animation","",["partyShake","partyMotion"]]],
 "Advanced Custom":[
  ["Damage text","",["customFont","customFontSize","skillName"]],
  ["Critical hits","",["criticalFont","criticalScale","criticalWeight","criticalMark","criticalLife"]],
  ["Skill icons","",["iconMode","customIconSize","iconSide","iconShape","iconOpacity","iconGap","iconBorder"]],
  ["Hit detail labels","Display only classifications confirmed by the decoded combat packet. Customize each label, size, color, position and style.",["showFrontTag","frontTagText","showBackTag","backTagText","showCriticalTag","criticalTagText","showDoubleTag","doubleTagText","showPerfectTag","perfectTagText","showDotTag","dotTagText","showSummonTag","summonTagText","showShieldBlockTag","shieldBlockTagText","showParryTag","parryTagText","showPerfectBlockTag","perfectBlockTagText","detailFontSize","detailColor","detailPosition","detailStyle","detailSeparator"]],
  ["Attack types","Flags apply when identified by capture; unclassified hits remain visible.",["showNormal","showCritical","showDouble","showPerfect","showFront","showBack"]],
  ["Defensive events","",["showShieldBlock","showParry","showPerfectBlock"]],
  ["Other combat events","",["showDot","showSummon","showHealing","showIncoming","showRecovery","showMisc"]],
  ["Damage threshold","",["minDamage","critOnly","heavyOnly"]],
  ["Source eligibility","Choose which sources are eligible before hit-type filters are applied.",["dot","summon","healing","incoming"]],
  ["Combat areas","",["abyss","pvp"]],
  ["Skill discovery & lists","Discover skills by name or enter IDs manually. Separate IDs with commas, spaces or new lines. Exclusions take priority.",["include","exclude"]],
  ["Motion style","",["motion","heavyMotion","speed","distance"]],
  ["Impact effects","",["effectTier","effectIntensity","glow"]],
  ["Timing","",["fadeIn","hold","fadeOut"]],
  ["Display area","",["regionWidth","regionHeight","maxVisible","gap"]],
  ["Grouping & overlap","",["group","groupMs","overlapMode"]]
 ],
 Shared:[["Accessibility","Applies to both overlays.",["reducedMotion"]]]
};
const advancedCategories=[["Appearance",["Damage text","Critical hits","Skill icons"]],["Hit details",["Hit detail labels"]],["Hit filters",["Attack types","Defensive events","Other combat events"]],["Damage sources",["Damage threshold","Source eligibility","Combat areas"]],["Skills",["Skill discovery & lists"]],["Animation",["Motion style","Impact effects","Timing"]],["Layout",["Display area","Grouping & overlap"]]];
const styleSummary={Precision:"Single hit · minimal",Impact:"Punchy · electric",Ascendant:"Layered · cinematic","Combat Flow":"Vertical stack"};
const notes={partyMode:"Important hits and skill totals",reducedMotion:"Gentle transitions without shake or impact art."};
const placementLabels={"Dynamic":["Dynamic","Floating numbers"],"Fixed — Replace":["Fixed","Replace last hit"],"Fixed — Accumulate":["Accumulate","Combine damage"],"Fixed — Stack":["Stack","Vertical history"]};
function demoPrefs(){return activeTab==="Party"&&prefs.partyMode==="Off"?{...effectivePulse(),partyMode:prefs.partyFrequency}:effectivePulse();}
const rangeKeys=new Set(["partyScale","partyOpacity","partyShake","shakeStrength","scale","opacity","customFontSize","customIconSize","iconOpacity","iconGap","criticalScale","criticalWeight","criticalLife","detailFontSize","glow","effectIntensity","speed","distance","fadeIn","fadeOut","hold","regionWidth","regionHeight","gap","maxVisible","groupMs"]);
function getValue(key){return key==="partyEnabled"?prefs.partyMode!=="Off":key==="partyMode"?prefs.partyFrequency:key==="customFont"?prefs.font:key==="customFontSize"?prefs.scale:key==="customIconSize"?prefs.iconScale:prefs[key];}
function syncPreviewVisibility(){
 const isParty=activeTab==="Party";
 preview.dataset.previewChannel=isParty?"party":"personal";
 $("personal-preview").hidden=isParty;
 $("party-preview").hidden=!isParty;
 $("edit-anchor").hidden=isParty||!P.fixed(prefs);
 if(isParty||!P.fixed(prefs))editingAnchor=false;
 $("edit-anchor").setAttribute("aria-pressed",String(editingAnchor));
 $("edit-anchor").textContent=editingAnchor?"Done positioning":"Position anchor";
 $("pulse-anchor").hidden=!editingAnchor;
 $("anchor-hint").hidden=$("pulse-anchor").hidden;
 $("pulse-anchor").style.left=prefs.anchorX+"%";
 $("pulse-anchor").style.top=P.anchorPercent(prefs)+"%";
 $("pulse-anchor").setAttribute("aria-label","Fixed anchor, "+prefs.anchorX+"% horizontal, "+P.anchorPercent(prefs)+"% vertical. Drag or use arrow keys.");
 $("preview-title").textContent=isParty?"Party preview":"Personal preview";
 $("preview-state").textContent=paused?"Preview paused":(isParty?prefs.partyMode==="Off":!prefs.overlay)?"Overlay off · Preview":"Simulated combat";
}
function renderSkillDiscovery(){
 const list=$("pulse-discovered-skills");if(!list)return;const selectedIds=new Set([...list.querySelectorAll("input:checked")].map(n=>n.value));
 list.replaceChildren();
 if(!discoveredSkills.size){const note=document.createElement("small");note.textContent=skillDiscovery?"Waiting for skill use…":"No skills discovered yet. Start discovery and use skills in game.";list.append(note);return;}
 for(const [id,name] of discoveredSkills){const label=document.createElement("label"),check=document.createElement("input"),text=document.createElement("span"),meta=document.createElement("small"),icon=document.createElement("span");label.className="pulse-discovered-skill";check.type="checkbox";check.value=id;check.checked=selectedIds.has(id);icon.className="pulse-discovered-icon";icon.setAttribute("aria-hidden","true");if(typeof CombatIcons!=="undefined")CombatIcons.paint(icon,Number(id),"skill");text.textContent=name;meta.textContent="Skill";label.append(check,icon,text,meta);list.append(label);}
}
function applyDiscoveredSkills(mode){
 const list=$("pulse-discovered-skills");if(!list)return;const ids=[...list.querySelectorAll("input:checked")].map(n=>n.value);if(!ids.length){status.textContent="Select at least one discovered skill.";return;}
 const key=mode==="include"?"include":"exclude",existing=String(prefs[key]||"").split(/[,\s;]+/).filter(Boolean),merged=[...new Set(mode==="include"?ids:[...existing,...ids])];
 prefs=P.simplifyLook({...prefs,[key]:merged.join(",")});prefs.preset="Custom";update();void save(prefs);send();status.textContent=mode==="include"?"Monitoring only the selected skills.":"Selected skills excluded.";
}
function update(){
 engine.prepareFont(prefs);
 controls.get("reducedMotion").disabled=workspaceReduced;
 partyPreview.configure(demoPrefs());syncPreviewVisibility();
 for(const [key,node] of controls){const v=key==="reducedMotion"?effectivePulse().reducedMotion:getValue(key);if(node.type==="checkbox")node.checked=!!v;else node.value=v;const out=node.parentElement.querySelector("output");if(out)out.textContent=describeImpact(key,v,node);}
 for(const b of document.querySelectorAll("[data-preset]"))b.setAttribute("aria-pressed",String(b.dataset.preset==="Combat Flow"?prefs.displayMode==="Fixed — Stack"&&prefs.flowAnchor:b.dataset.preset===prefs.preset));
 for(const b of document.querySelectorAll("[data-placement]"))b.setAttribute("aria-pressed",String(b.dataset.placement===prefs.displayMode));
 for(const b of document.querySelectorAll("[data-palette]")){b.setAttribute("aria-pressed",String(b.dataset.palette===prefs.colorTheme));if(b.dataset.palette==="Custom")b.querySelectorAll("i").forEach((dot,i)=>dot.style.backgroundColor=prefs[["normalColor","criticalColor","strongColor","heavyColor"][i]]);}
 for(const b of document.querySelectorAll("[data-party-palette]")){b.setAttribute("aria-pressed",String(b.dataset.partyPalette===prefs.partyColorTheme));if(b.dataset.partyPalette==="Custom")b.querySelectorAll("i").forEach((dot,i)=>dot.style.backgroundColor=prefs[["partyNormalColor","partyCriticalColor"][i]]);}
 for(const [id,theme] of [["personal-colors",prefs.colorTheme],["party-colors",prefs.partyColorTheme]]){const details=$(id);details.hidden=theme!=="Custom";if(details.hidden)details.open=false;}
 const customNote=$("pulse-custom-active");if(customNote)customNote.hidden=prefs.preset!=="Custom"||prefs.flowAnchor;
 const frequencyNote=controls.get("partyMode").closest(".pulse-control").querySelector("small");frequencyNote.textContent=({Rare:"Standout hits",Balanced:"Important hits and skill totals",Frequent:"More active combat highlights"})[prefs.partyFrequency];
 const relevant=[["layout",!P.fixed(prefs)],["normalColor",prefs.colorTheme==="Custom"],["criticalColor",prefs.colorTheme==="Custom"],["strongColor",prefs.colorTheme==="Custom"],["heavyColor",prefs.colorTheme==="Custom"]];
 relevant.push(["partyNormalColor",prefs.partyColorTheme==="Custom"],["partyCriticalColor",prefs.partyColorTheme==="Custom"],["partyShake",!effectivePulse().reducedMotion]);
 const stack=prefs.displayMode==="Fixed — Stack";
 relevant.push(["stackSpacing",stack],["transition",stack&&!effectivePulse().reducedMotion],["showRate",stack]);
 relevant.push(["shakeStrength",!effectivePulse().reducedMotion],["effect",!effectivePulse().reducedMotion]);
 for(const [key,enabled] of [["frontTagText","showFrontTag"],["backTagText","showBackTag"],["criticalTagText","showCriticalTag"],["doubleTagText","showDoubleTag"],["perfectTagText","showPerfectTag"],["dotTagText","showDotTag"],["summonTagText","showSummonTag"],["shieldBlockTagText","showShieldBlockTag"],["parryTagText","showParryTag"],["perfectBlockTagText","showPerfectBlockTag"]])relevant.push([key,prefs[enabled]]);
 for(const [key,on] of relevant){const node=controls.get(key);if(node){node.disabled=!on;node.closest(".pulse-control").hidden=!on;}}
 for(const section of panels.values())for(const group of section.querySelectorAll(".pulse-group[data-controls]"))group.hidden=![...group.querySelectorAll(".pulse-control")].some(row=>!row.hidden);

}
let lockBusy=false;
async function changed(key,value){
 if(!ready){update();return;}
 if(key==="lock"){if(lockBusy)return;lockBusy=true;const n=controls.get(key);n.disabled=true;try{await a2.widgets.lock(value);}catch(e){status.textContent="Unable to change overlay lock: "+String(e);return;}finally{lockBusy=false;n.disabled=false;update();}}
 if(key==="customFont")key="font";else if(key==="customFontSize")key="scale";else if(key==="customIconSize")key="iconScale";
 if(key==="colorTheme")prefs=P.setColorTheme(prefs,value);
 else if(key==="partyEnabled")prefs=P.setPartyEnabled(prefs,value);
 else if(key==="partyMode")prefs=P.setPartyFrequency(prefs,value);
 else prefs[key]=value;
 if(key==="displayMode"){prefs.flowAnchor=false;editingAnchor=false;}
 if(key==="font"){prefs.weight=P.fontWeightFor(value);prefs.italic=false;}
 if(key==="shakeStrength")prefs.impactShake=value===0?"Off":"Adaptive";
 if(["normalColor","criticalColor","strongColor","heavyColor"].includes(key))prefs.colorTheme="Custom";
 if(!key.startsWith("party")&&!["overlay","lock","scale","opacity","duration","shakeStrength","reducedMotion"].includes(key))prefs.preset="Custom";
 if(value==="Custom"&&(key==="colorTheme"||key==="partyColorTheme"))$(key==="colorTheme"?"personal-colors":"party-colors").open=true;
 prefs=P.simplifyLook(prefs);if(key.startsWith("party")){history=history.filter(h=>!h.party);partyAck=seq;}else if(key==="overlay"&&!value){history=history.filter(h=>h.party);acknowledged=seq;}update();clearPreviewQueue();engine.clear();void save(prefs);send();if(visible)sample(true);if(key==="partyMode"||key==="partyEnabled")syncPreview();
}
function control(parent,spec){
 const [key,label,kind,max,step]=spec,l=document.createElement("label"),caption=document.createElement("span"),node=document.createElement(Array.isArray(kind)?"select":"input");
 l.className="pulse-control"+(["include","exclude"].includes(key)?" is-wide":"");caption.className="pulse-label";caption.textContent=label;if(notes[key]){const n=document.createElement("small");n.textContent=notes[key];caption.append(n);}l.append(caption);
 node.setAttribute("aria-label",label);node.id=key==="lock"||key==="overlay"?key:"pulse-"+key.replace(":","-");
 if(Array.isArray(kind)){for(const option of kind)node.append(new Option(option,option));}
 else if(typeof kind==="number"){node.type=rangeKeys.has(key)?"range":"number";node.min=kind;node.max=max;node.step=step;}
 else {node.type=kind==="bool"?"checkbox":kind;if(kind==="bool")node.setAttribute("role","switch");}
 if(node.type==="range"){const wrap=document.createElement("span"),out=document.createElement("output");wrap.className="pulse-range";out.setAttribute("for",node.id);wrap.append(node,out);l.append(wrap);node.addEventListener("input",()=>{
  out.textContent=describeImpact(key,Number(node.value),node);
  if(!ready||!visible||document.hidden||paused)return;
  cancelAnimationFrame(sliderFrame);
  sliderFrame=requestAnimationFrame(()=>{
   if(!visible||document.hidden||paused)return;
   const original=prefs;
   try{prefs=P.simplifyLook({...prefs,[key]:Number(node.value)});engine.clear();clearPreviewQueue();partyPreview.configure(demoPrefs());sample(true);}
   finally{prefs=original;}
  });
 });}
 else l.append(node);
 node.addEventListener("change",()=>{if(node.type==="number"&&node.value===""){update();return;}void changed(key,node.type==="checkbox"?node.checked:["number","range"].includes(node.type)?Number(node.value):node.value);});
 parent.append(l);controls.set(key,node);
 if(key==="displayMode"){
  const cards=document.createElement("div");cards.className="pulse-choice-grid";
  for(const [value,[title,description]] of Object.entries(placementLabels)){const b=document.createElement("button"),mini=document.createElement("span"),text=document.createElement("b"),sub=document.createElement("small");b.type="button";b.dataset.placement=value;mini.className="pulse-placement-mini";mini.dataset.mode=value;mini.innerHTML=value==="Dynamic"?"<i>2,800</i><i>86,420</i><i>12,450</i>":value==="Fixed — Stack"?"<i>2,800</i><i>12,450</i><i>86,420</i>":value==="Fixed — Accumulate"?"<i>128,450</i><i>×12</i>":"<i>86,420</i>";text.textContent=title;sub.textContent=description;b.append(mini,text,sub);b.onclick=()=>void changed(key,value);cards.append(b);}
  l.classList.add("pulse-native-choice");node.tabIndex=-1;node.setAttribute("aria-hidden","true");parent.append(cards);
 }
 if(key==="colorTheme"||key==="partyColorTheme"){const palettes=document.createElement("div");palettes.className="pulse-palette-grid";for(const [name,colors] of Object.entries(key==="partyColorTheme"?{"Class colors":["#ff9a89","#a9e0a4","#bad9ff","#c0a6f5"],Custom:["#e8edf7","#ffdc8b"]}:{...P.colorThemes,Custom:["#9ba4b8","#ffd078","#96daed","#e0d0f7"]})){const b=document.createElement("button");b.type="button";if(key==="partyColorTheme")b.dataset.partyPalette=name;else b.dataset.palette=name;const dots=document.createElement("span");dots.className="pulse-swatches";for(const color of colors){const dot=document.createElement("i");dot.style.backgroundColor=color;dots.append(dot);}b.append(dots,document.createTextNode(name));b.onclick=()=>void changed(key,name);palettes.append(b);}l.classList.add("pulse-native-choice");node.tabIndex=-1;node.setAttribute("aria-hidden","true");parent.append(palettes);}

}
function group(parent,title,description){const section=document.createElement("section"),h=document.createElement("h3"),p=document.createElement("p"),grid=document.createElement("div");section.className="pulse-group";section.dataset.controls="true";h.textContent=title;p.textContent=description;grid.className="pulse-settings";section.append(h);if(description)section.append(p);section.append(grid);parent.append(section);return grid;}
// Category navigation is presentation-only: controls stay mounted and retain their original IDs.
function advancedNavigation(parent){
 const nav=document.createElement("nav"),body=document.createElement("div"),destinations=new Map(),entries=[];
 nav.className="pulse-advanced-nav";nav.setAttribute("role","tablist");nav.setAttribute("aria-label","Advanced Custom categories");
 body.className="pulse-advanced-body";
 const select=i=>{for(const [index,{button,pane}] of entries.entries()){const active=index===i;button.setAttribute("aria-selected",String(active));button.tabIndex=active?0:-1;pane.hidden=!active;}};
 for(const [index,[label,titles]] of advancedCategories.entries()){
  const button=document.createElement("button"),pane=document.createElement("section");
  button.type="button";button.id="pulse-advanced-tab-"+index;button.textContent=label;button.setAttribute("role","tab");button.setAttribute("aria-controls","pulse-advanced-panel-"+index);
  pane.id="pulse-advanced-panel-"+index;pane.className="pulse-advanced-category";pane.setAttribute("role","tabpanel");pane.setAttribute("aria-labelledby",button.id);
  entries.push({button,pane});nav.append(button);body.append(pane);for(const title of titles)destinations.set(title,pane);
  button.onclick=()=>select(index);
  button.onkeydown=e=>{const delta=e.key==="ArrowRight"||e.key==="ArrowDown"?1:e.key==="ArrowLeft"||e.key==="ArrowUp"?-1:0;if(!delta&&!["Home","End"].includes(e.key))return;e.preventDefault();const next=e.key==="Home"?0:e.key==="End"?entries.length-1:(index+delta+entries.length)%entries.length;select(next);entries[next].button.focus();};
 }
 parent.append(nav,body);select(0);return destinations;
}
function tab(name){if(activeTab!==name)document.querySelector(".pulse-editor").scrollTop=0;editingAnchor=false;activeTab=name;for(const [n,p] of panels)p.hidden=n!==name;for(const b of document.querySelectorAll(".pulse-tabs [role=tab]")){const on=b.dataset.tab===name;b.setAttribute("aria-selected",String(on));b.tabIndex=on?0:-1;}syncPreviewVisibility();engine.clear();clearPreviewQueue();if(ready)syncPreview();}
function applyLook(name){
 if(!ready)return;editingAnchor=false;
 prefs=name==="Combat Flow"?P.combatFlow(prefs):P.selectLook(prefs,name);
 update();clearPreviewQueue();engine.clear();void save(prefs);send();if(visible)sample(true);
}
function lookCard(name){
 const button=document.createElement("button"),swatch=document.createElement("span"),minor=document.createElement("span"),major=document.createElement("span"),label=document.createElement("b"),sub=document.createElement("small"),look=name==="Combat Flow"?P.combatFlow(P.preset("Impact")):P.simplifyLook(P.preset(name));
 button.type="button";button.className="pulse-preset";button.dataset.preset=name;if(name==="Combat Flow")button.id="combat-flow";
 swatch.className="pulse-look-sample";swatch.style.fontFamily=P.fonts[look.font];swatch.style.fontWeight=look.weight;
 swatch.style.setProperty("--sample-normal",look.normalColor);swatch.style.setProperty("--sample-critical",look.criticalColor);
 minor.className="pulse-look-minor";minor.textContent=P.amountText(18420,look);
 major.className="pulse-look-major";major.textContent=P.amountText(864200,look);
 if(name==="Ascendant"&&P.effectAssets[look.effect]){const art=document.createElement("img");art.src=P.effectUrl(look.effect);art.alt="";major.prepend(art);}
 swatch.append(minor,major);label.textContent=name;sub.textContent=styleSummary[name];
 button.append(swatch,label,sub);button.onclick=()=>applyLook(name);return button;
}
for(const [index,name] of tabs.entries()){
 const b=document.createElement("button");b.type="button";b.dataset.tab=name;b.id="pulse-tab-"+index;b.setAttribute("role","tab");b.setAttribute("aria-controls","pulse-panel-"+index);b.textContent=name;b.onclick=()=>tab(name);b.onkeydown=e=>{const delta=e.key==="ArrowRight"?1:e.key==="ArrowLeft"?-1:0;if(!delta&&!["Home","End"].includes(e.key))return;e.preventDefault();const i=e.key==="Home"?0:e.key==="End"?tabs.length-1:(index+delta+tabs.length)%tabs.length;tab(tabs[i]);$("pulse-tab-"+i).focus();};document.querySelector(".pulse-tabs").append(b);
 const section=document.createElement("section");section.id="pulse-panel-"+index;section.className="pulse-panel";section.setAttribute("role","tabpanel");section.setAttribute("aria-labelledby",b.id);
 const specs=new Map(Object.values(schema).flat().map(s=>[s[0],s]));
 const destinations=name==="Advanced Custom"?advancedNavigation(section):null;
 for(const [title,description,keys] of groups[name]){
  const grid=group(destinations?.get(title)||section,title,description);
  if(title==="Skill discovery & lists"&&name==="Advanced Custom"){
   const box=document.createElement("div"),intro=document.createElement("p"),actions=document.createElement("div"),start=document.createElement("button"),stop=document.createElement("button"),list=document.createElement("div"),apply=document.createElement("button"),exclude=document.createElement("button"),clear=document.createElement("button");
   box.className="pulse-skill-discovery";intro.textContent="Record skills you actually use in AION 2. Their names appear here automatically; you never need to know their IDs.";
   actions.className="pulse-custom-row";start.type=stop.type=apply.type=exclude.type=clear.type="button";start.id="pulse-discover-skills";stop.id="pulse-stop-discovery";list.id="pulse-discovered-skills";list.className="pulse-discovered-skills";
   start.textContent="Start skill discovery";stop.textContent="Stop";apply.textContent="Monitor selected only";exclude.textContent="Exclude selected";clear.textContent="Clear list";
   actions.append(start,stop);box.append(intro,actions,list);
   const choices=document.createElement("div");choices.className="pulse-custom-row";choices.append(apply,exclude,clear);box.append(choices);grid.prepend(box);
   start.onclick=()=>{skillDiscovery=true;discoveredSkills.clear();start.disabled=true;stop.disabled=false;intro.textContent="Discovery active · use the skills you want to find in AION 2. You can stop whenever ready.";clearTimeout(skillDiscoveryTimer);skillDiscoveryTimer=setTimeout(()=>{skillDiscovery=false;start.disabled=false;stop.disabled=true;intro.textContent="Discovery stopped · select skills below.";},60000);renderSkillDiscovery();};
   stop.onclick=()=>{skillDiscovery=false;clearTimeout(skillDiscoveryTimer);start.disabled=false;stop.disabled=true;intro.textContent="Discovery stopped · select skills below.";};
   clear.onclick=()=>{discoveredSkills.clear();renderSkillDiscovery();};
   apply.onclick=()=>applyDiscoveredSkills("include");exclude.onclick=()=>applyDiscoveredSkills("exclude");
   stop.disabled=true;renderSkillDiscovery();
  }
  if(title==="Appearance"&&name==="Personal"){
   const gallery=document.createElement("div"),note=document.createElement("p");gallery.className="pulse-presets";for(const preset of [...P.featuredPresets,"Combat Flow"])gallery.append(lookCard(preset));note.id="pulse-custom-active";note.className="pulse-custom-active";note.textContent="Custom look";note.hidden=true;grid.before(gallery,note);
  }
  const colorKeys=name==="Personal"?["normalColor","criticalColor","strongColor","heavyColor"]:["partyNormalColor","partyCriticalColor"];
  for(const key of keys.filter(k=>!colorKeys.includes(k)))control(grid,specs.get(key));
  if(title==="Appearance"){const custom=document.createElement("details"),summary=document.createElement("summary"),colors=document.createElement("div");custom.id=name==="Personal"?"personal-colors":"party-colors";summary.textContent="Custom colors";colors.className="pulse-settings";custom.className="pulse-color-details";custom.open=false;custom.append(summary,colors);grid.append(custom);for(const key of colorKeys)control(colors,specs.get(key));}
 }
 if(name!=="Advanced Custom"){
 const prefix=name==="Personal"?"pulse-custom":"party-custom",custom=document.createElement("details");custom.className="pulse-group pulse-custom";custom.innerHTML='<summary>Saved looks</summary><div class="pulse-custom-row"><input id="'+prefix+'-name" maxlength="32" placeholder="Look name" aria-label="Look name"><button type="button" id="'+prefix+'-save">Save current</button></div><div class="pulse-custom-row"><select id="'+prefix+'-list" aria-label="Saved looks"></select><button type="button" id="'+prefix+'-load">Apply</button><button type="button" id="'+prefix+'-rename">Rename</button><button type="button" id="'+prefix+'-delete">Delete</button></div>';section.append(custom);
 const footer=document.createElement("div"),reset=document.createElement("button");footer.className="pulse-channel-footer";reset.type="button";reset.id=name==="Personal"?"reset-personal":"reset-party";reset.textContent=name==="Personal"?"Reset personal settings":"Reset party settings";
 reset.onclick=()=>{if(!ready)return;prefs=P.resetChannel(prefs,name==="Personal"?"personal":"party");update();clearPreviewQueue();engine.clear();void save(prefs);send();if(visible)sample(true);};
 footer.append(reset);section.append(footer);
 }
 $("panels").append(section);panels.set(name,section);
}
const shared=group($("pulse-shared"),...groups.Shared[0].slice(0,2));control(shared,schema.Shared[0]);
tab("Personal");update();
$("edit-anchor").onclick=()=>{editingAnchor=!editingAnchor;syncPreviewVisibility();if(editingAnchor)$("pulse-anchor").focus();};
const anchor=$("pulse-anchor");
function anchorPosition(x,y){
 prefs.flowAnchor=false;prefs.anchorX=Math.round(Math.max(5,Math.min(95,x)));prefs.anchorY=Math.round(Math.max(5,Math.min(95,y)));syncPreviewVisibility();
}
function anchorFromPointer(e){const r=preview.getBoundingClientRect();anchorPosition((e.clientX-r.left)/Math.max(1,r.width)*100,(e.clientY-r.top)/Math.max(1,r.height)*100);}
function saveAnchor(){prefs.preset="Custom";update();engine.clear();clearPreviewQueue();void save(prefs);send();if(visible)sample(true);}
anchor.addEventListener("pointerdown",e=>{if(!ready||e.button!==0)return;e.preventDefault();movingAnchor=true;anchor.setPointerCapture(e.pointerId);anchorFromPointer(e);});
anchor.addEventListener("pointermove",e=>{if(movingAnchor)anchorFromPointer(e);});
anchor.addEventListener("pointerup",e=>{if(!movingAnchor)return;movingAnchor=false;anchorFromPointer(e);saveAnchor();});
anchor.addEventListener("pointercancel",()=>{if(movingAnchor){movingAnchor=false;saveAnchor();}});
anchor.addEventListener("lostpointercapture",()=>{if(movingAnchor){movingAnchor=false;saveAnchor();}});
anchor.addEventListener("keydown",e=>{const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];if(!ready||!d)return;e.preventDefault();const step=e.shiftKey?5:1;anchorPosition(prefs.anchorX+d[0]*step,P.anchorPercent(prefs)+d[1]*step);saveAnchor();});
function setupLooks(isParty){
 const prefix=isParty?"party-custom":"pulse-custom",storage=isParty?"pulse-party-presets":"pulse-custom-presets",list=()=>isParty?partyPresets:customPresets,field=suffix=>$(prefix+"-"+suffix);
 function refresh(selected=""){const n=field("list");n.replaceChildren(new Option("Select saved look",""));for(const x of list())n.append(new Option(x.name,x.name));n.value=selected;}
 let busy=false;
 async function persist(next,selected=""){if(busy)return;busy=true;try{await a2.storage.set(storage,next);if(isParty)partyPresets=next;else customPresets=next;refresh(selected);}catch(e){status.textContent="Unable to save looks: "+String(e);}finally{busy=false;}}
 field("save").onclick=()=>{if(!ready||busy)return;const name=field("name").value.trim();if(!name||name.length>32||list().some(x=>x.name===name)||list().length>=16){status.textContent="Use a unique name (up to 16 saved looks).";return;}void persist([...list(),{name,prefs:P.normalize(prefs)}],name);};
 field("load").onclick=()=>{if(!ready)return;const x=list().find(x=>x.name===field("list").value);if(!x)return;prefs=isParty?P.selectPartyLook(prefs,x.prefs):P.selectLook(prefs,"Custom",x.prefs);update();clearPreviewQueue();engine.clear();void save(prefs);send();sample(true);};
 field("rename").onclick=()=>{if(!ready||busy)return;const old=field("list").value,name=field("name").value.trim();if(!old||!name||name.length>32||list().some(x=>x.name===name))return;void persist(list().map(x=>x.name===old?{...x,name}:x),name);};
 field("delete").onclick=()=>{if(!ready||busy)return;const old=field("list").value;if(old)void persist(list().filter(x=>x.name!==old));};refresh();return refresh;
}
const refreshCustom=setupLooks(false),refreshParty=setupLooks(true);
for(const m of previewModes)$("preview-mode").append(new Option(m,m));
$("preview-mode").onchange=e=>{mode=e.target.value;engine.clear();clearPreviewQueue();syncPreview();};$("preview-background").onchange=e=>preview.dataset.bg=e.target.value;
$("preview-pause").onclick=()=>{paused=!paused;$("preview-pause").textContent=paused?"Resume":"Pause";$("preview-pause").setAttribute("aria-pressed",String(paused));syncPreviewVisibility();$("preview-state").dataset.paused=String(paused);syncPreview();};$("preview-heavy").onclick=()=>sample(true);
const iconIds=Object.keys(globalThis.CompanionSkillIndex?.byId||{}).filter(x=>/^\d+$/.test(x)).map(Number);
function sample(force=false){
 if(!ready||!visible||document.hidden)return;
 const k=serial++,sustained=!force&&mode==="Sustained damage",rapid=!force&&mode==="Fast rotation";
 const fixture=sustained?0:k%Math.max(1,iconIds.length);
 const id=iconIds[fixture]||17010000,at=Date.now(),actor=sustained?10:k%2+10,actorName=actor===10?"Aurora":"Kael";
 const cycle=[2800,12450,18420,38600,86420,12600,428960];
 const party=activeTab==="Party";
 const n=force||mode==="Heavy hits"?(party?425000:86420):mode==="Exceptional hits"?(party?1286420:428960):mode==="Critical hits"?(party?153000:18420):cycle[k%cycle.length];
 const h={amount:sustained?22000:n,skill:id,name:sustained?"Periodic skill":"Example skill",target:1,kind:"damage",at,
  crit:!sustained&&(force||mode==="Critical hits"||mode==="Exceptional hits"||k%7===2||k%7===6),front:!sustained&&(force||k%7===0),back:!sustained&&!force&&k%7===1,double:!sustained&&k%7===4,perfect:!sustained&&k%7===5,shieldBlock:!sustained&&k%11===3,parry:!sustained&&k%11===6,perfectBlock:!sustained&&k%13===8,dot:sustained,summon:!sustained&&k%9===0,multi:rapid&&k%4===0?3:0};
 if(activeTab==="Party"){
  const partyPrefs=demoPrefs();
  const ph={...h,party:true,actor,actorName,job:actor===10?"Sorcerer":"Ranger"};
  if(!sustained&&(force||!partyPreview.model.players.has(actor+":"+actorName))){for(let i=0;i<8;i++)partyPreview.model.offer({...ph,amount:20000+i*7000},partyPrefs);}
  if(rapid&&k%3===0)for(let i=0;i<4;i++)partyPreview.hit({...ph,amount:Math.max(10000,Math.round(n/2)),dot:true},partyPrefs);
  else partyPreview.hit({...ph,amount:force?1286420:ph.amount},partyPrefs);
  return;
 }
 const personalDemo={...effectivePulse(),adaptive:false};
 if(force||mode==="Manual"){previewRate.add(h,prefs);engine.hit(h,personalDemo);return;}
 const hits=rapid&&k%3===0?Array.from({length:3},(_,i)=>({...h,amount:Math.round(n/3),at:h.at+i*8})): [h];
 for(const hit of hits){previewRate.add(hit,prefs);for(const output of buffer.push(hit,personalDemo))previewEnqueue(output);}
}
let lastSample=0;
const samplePeriod=()=>({"Fast rotation":150,"Sustained damage":650,"Heavy hits":720}[mode]||420);
function previewTick(){
 previewTimer=0;
 if(!ready||!visible||document.hidden||paused||mode==="Manual")return;
 const now=Date.now();
 if(now-lastSample>=samplePeriod()){lastSample=now;sample();}
 if(activeTab!=="Party")for(const h of buffer.flush(prefs,now))previewEnqueue(h);
 previewTimer=setTimeout(previewTick,P.previewWakeDelay(lastSample+samplePeriod(),buffer,prefs,Date.now()));
}
function syncPreview(){
 clearTimeout(previewTimer);previewTimer=0;
 if(!ready||!visible||document.hidden){cancelAnimationFrame(sliderFrame);engine.clear();clearPreviewQueue();return;}
 if(paused||mode==="Manual"){clearPreviewQueue();return;}
 previewTick();
}
function retainHistory(items){
 const personal=items.filter(h=>!h.party).slice(-128),party=items.filter(h=>h.party).slice(-48);
 return personal.concat(party).sort((a,b)=>a.seq-b.seq);
}
const personalLearning=new P.PersonalLearning();
let memoryPressure=false,lastSentPressure=false,lastSentSeq=0,epochSerial=0,lastReported="",acknowledged=0,partyAck=0;function report(message){if(message!==lastReported){lastReported=message;window.reportAssistant?.(message);}}function send(){
 if(!ready)return;
 if(!game){personalLearning.clear();history=[];void overlay(null);void partyOverlay(null);return;}
 const now=Date.now();history=retainHistory(history.filter(h=>h.seq>(h.party?partyAck:acknowledged)&&P.freshHit(h,now)));
 if(!prefs.overlay)personalLearning.clear();
 const common={epoch,prefs:effectivePulse(),clear:false,memoryPressure};
 void overlay(prefs.overlay?{...common,channel:"personal",learning:personalLearning.snapshot(),hits:history.filter(h=>!h.party)}:null);
 void partyOverlay(prefs.partyMode!=="Off"?{...common,channel:"party",hits:history.filter(h=>h.party)}:null);
 lastDelivery=now;lastSentSeq=seq;lastSentPressure=memoryPressure;
}
a2.on("companionPulse",data=>{
 if(!ready)return;
 const nextGeneration=data?.generation;
 // Ignore an older worker/heartbeat already in transit after a login or map change.
 if(Number.isSafeInteger(nextGeneration)&&Number.isSafeInteger(generation)&&nextGeneration<generation)return;
 const was=game;game=data?.game===true;memoryPressure=data?.memoryPressure===true;engine.setMemoryPressure(memoryPressure);
 if(!game){personalLearning.clear();receivedAt=0;if(Number.isSafeInteger(nextGeneration))generation=nextGeneration;if(was)send();report(!prefs.overlay&&prefs.partyMode==="Off"?"Overlay off":"Waiting for supported PvE area and character");return;}
 if(!was||nextGeneration!==generation){personalLearning.clear();generation=nextGeneration;epoch=Date.now().toString(36)+":"+String(generation)+":"+ ++epochSerial;history=[];acknowledged=partyAck=seq;receivedAt=0;lastDelivery=0;}
 const now=Date.now();
 if(skillDiscovery&&Array.isArray(data.hits)){for(const h of data.hits.slice(-128)){if(h.party)continue;const id=Number(h.skill),name=typeof h.name==="string"&&h.name.trim()?h.name.trim():"";if(Number.isSafeInteger(id)&&id>0&&name&&discoveredSkills.size<128)discoveredSkills.set(String(id),name);}renderSkillDiscovery();}
 if((prefs.overlay||prefs.partyMode!=="Off")&&Array.isArray(data.hits)){
  for(const h of data.hits.slice(-128)){
   if(!h.party&&P.freshHit(h,now))personalLearning.observe(h,prefs,now);
   if(Number.isFinite(h.amount)&&h.amount>0&&P.freshHit(h,now)&&(h.party?!h.abyss&&!h.pvp&&prefs.partyMode!=="Off"&&h.kind==="damage":prefs.overlay&&P.accepted(h,prefs)))history.push({...h,seq:++seq,received:now});
  }
  history=retainHistory(history.filter(h=>P.freshHit(h,now)));
 }
 if((prefs.overlay||prefs.partyMode!=="Off")&&(seq!==lastSentSeq||memoryPressure!==lastSentPressure||!was||!lastDelivery||now-lastDelivery>5000))send();else if(!prefs.overlay&&prefs.partyMode==="Off")history=[];
 if(data.hits?.length)receivedAt=now;
 report(!prefs.overlay&&prefs.partyMode==="Off"?"Overlay off":now-receivedAt<5000?"Receiving combat hits":"Waiting for combat hits");
});
let sizeSave=0;
a2.on("widget-message",({name,data})=>{if(!["floater","party-pulse"].includes(name))return;
 if(data?.action==="pulse-size"&&Number.isFinite(data.width)&&Number.isFinite(data.height)){const prefix=name==="party-pulse"?"party":"personal";prefs[prefix+"Width"]=data.width;prefs[prefix+"Height"]=data.height;prefs=P.simplifyLook(prefs);clearTimeout(sizeSave);sizeSave=setTimeout(()=>{sizeSave=0;void save(prefs);},120);return;}
 if(data?.action==="party-lock-state"){if(prefs.partyLock!==data.locked){prefs.partyLock=data.locked===true;update();void save(prefs);}return;}
 if(data?.pulseEpoch!==epoch)return;
 if(Number.isSafeInteger(data.ack)&&data.ack<=seq){if(name==="party-pulse")partyAck=Math.max(partyAck,data.ack);else acknowledged=Math.max(acknowledged,data.ack);history=history.filter(h=>h.seq>(h.party?partyAck:acknowledged));}if(name==="floater"&&data.diagnostics){const d=data.diagnostics;const ms=Number.isFinite(d.meanMs)?Math.round(d.meanMs)+" ms":"—";$("pulse-diagnostics").textContent=`Decoded hit → animation submission: ${ms} average · ${d.shown} displayed/updated · ${d.suppressed} layout suppressions · ${d.dropped} render queue drops · ${d.peak} peak queue`;}});
a2.on("game",v=>{if(v?.running===false){game=false;skillDiscovery=false;clearTimeout(skillDiscoveryTimer);const start=$("pulse-discover-skills"),stop=$("pulse-stop-discovery");if(start)start.disabled=false;if(stop)stop.disabled=true;send();}});a2.on("visible",v=>{visible=v!==false;syncPreview();});document.addEventListener("visibilitychange",syncPreview);
window.addEventListener("pagehide",()=>{clearTimeout(skillDiscoveryTimer);clearTimeout(sizeSave);if(sizeSave)void save(prefs);cancelAnimationFrame(sliderFrame);clearTimeout(previewTimer);clearPreviewQueue();engine.destroy();},{once:true});
(async()=>{await a2.ready();const saved=await a2.storage.get("pulse-prefs");prefs=P.restorePreferences(saved);customPresets=P.cleanCustom(await a2.storage.get("pulse-custom-presets"));partyPresets=P.cleanCustom(await a2.storage.get("pulse-party-presets"));refreshCustom();refreshParty();update();await a2.widgets.lock(prefs.lock);ready=true;if(saved&&saved.settingsVersion!==3)void save(prefs);document.body.dataset.pulseReady="true";update();syncPreview();window.reportAssistant?.("Waiting for combat hits");})().catch(e=>{status.textContent="Unable to load settings: "+String(e);});


