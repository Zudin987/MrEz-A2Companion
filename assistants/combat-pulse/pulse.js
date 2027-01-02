/* Shared deterministic appearance and bounded hit model; no capture or storage. */
(function(root){
"use strict";
const shakeModes=["Off","Subtle","Adaptive","Cinematic"];
const motions=["Rise","Arc","Scatter","Cascade","Impact","Still"];
const displayModes=["Dynamic","Fixed — Replace","Fixed — Accumulate","Fixed — Stack"];
const motionAliases={Drift:"Arc",Wave:"Arc",Sticky:"Still",Stream:"Rise"};
const effects=["Clean","Divine","Fire","Water","Crystal","Lightning","Wing"];
const legacyEffects=Object.freeze({"Brush Stroke":"Divine","Holy Light":"Divine","Shadow":"Lightning","Shockwave":"Lightning","Wind":"Wing"});
const layouts=["Central","Left Wing","Right Wing","Dual Wing","Wide Scatter","Vertical Lane"];
const layoutAliases={Horizontal:"Wide Scatter","Arc Halo":"Central","Custom Region":"Central"};
// Local subset faces, with genuine medium/regular weights and system glyph fallback.
const fontFaces={"Google Sans":["PulseFace1",500],"Chakra Petch":["PulseFace2",500],"Jersey 15":["PulseFace3",400],Qahiri:["PulseFace4",400],Rationale:["PulseFace5",400],Sniglet:["PulseFace6",400]};
const fallbackFont='"Segoe UI", Arial, sans-serif';
const fonts=Object.fromEntries(Object.entries(fontFaces).map(([name,[face]])=>[name,face+", "+fallbackFont]));
const legacyFonts={Arena:"Chakra Petch",Radiant:"Rationale",Modern:"Google Sans","Classic RPG":"Rationale",Action:"Chakra Petch",Elegant:"Rationale",Technical:"Google Sans",Heavy:"Chakra Petch"};
const tiers=["Minor","Normal","Strong","Heavy","Exceptional"];
// Keep skill artwork tracking the rendered hit size; fixed and independent modes remain opt-in.
const iconModes=["Match damage number size","Fixed icon size","Independent scaling"];
const durationModes=["Short","Normal","Long","2× longer","3× longer"],effectModes=["All hits","Heavy & exceptional","Exceptional only"];
const overlapModes=["Prevent overlap","Allow partial overlap","Allow full overlap"];
const colorThemes={"Warm gold":["#f0f3f8","#ffc98a","#f0f3f8","#ffe1ac"],"Cool cyan":["#e9f0f8","#ffe1a6","#a9e0e4","#ffdb8d"],"Aether gold":["#e7edf7","#ffda8b","#c5d9ee","#ffe4ad"],"High contrast":["#ffffff","#ffe063","#d4eeff","#fff6c7"]};
const colorKeys=["normalColor","criticalColor","strongColor","heavyColor"];
const hitFilters=["All damage","Critical hits","Heavy hits","Critical & heavy"];
const base={settingsVersion:3,style:"Impact",stackSpacing:"Balanced",transition:"Smooth",showRate:false,flowAnchor:false,partyMode:"Off",partyFrequency:"Balanced",partyFont:"Google Sans",partyFormat:"Full",partyColorTheme:"Class colors",partyNormalColor:"#e8edf7",partyCriticalColor:"#ffdc8b",partyMotion:"Spotlight",partyScale:95,partyOpacity:90,partyShake:55,partyLock:true,partyWidth:340,partyHeight:180,personalWidth:520,personalHeight:340,shakeStrength:100,partySource:"All party",partyName:"",preset:"Signature",colorTheme:"Custom",overlapMode:overlapModes[0],emphasis:65,duration:"Normal",showNormal:true,showCritical:true,showDouble:true,showPerfect:true,showFront:true,showBack:true,showShieldBlock:true,showParry:true,showPerfectBlock:true,showDot:true,showSummon:true,showHealing:true,showIncoming:true,showRecovery:true,showMisc:true,effectTier:"Heavy & exceptional",glow:100,iconMode:iconModes[0],displayMode:"Dynamic",abyss:false,pvp:false,anchorX:50,anchorY:60,criticalScale:110,criticalWeight:700,criticalFont:"Same",criticalLife:110,backMark:false,hitBreakdown:false,scale:95,iconScale:100,iconSide:"Left",iconShape:"Rounded",iconBorder:true,iconOpacity:100,iconGap:6,font:"Google Sans",weight:650,italic:false,spacing:0,outline:1,shadow:2,opacity:100,normalColor:"#e9edf5",criticalColor:"#ffcf87",strongColor:"#bcd9f6",heavyColor:"#ffe0a6",format:"Full",precision:1,separator:true,criticalMark:true,skillName:true,showFrontTag:false,frontTagText:"FRONT ATTACK",showBackTag:false,backTagText:"BACK ATTACK",showCriticalTag:false,criticalTagText:"CRITICAL",showDoubleTag:false,doubleTagText:"DOUBLE",showPerfectTag:false,perfectTagText:"PERFECT",showDotTag:false,dotTagText:"DoT",showSummonTag:false,summonTagText:"SUMMON",showShieldBlockTag:false,shieldBlockTagText:"SHIELD BLOCK",showParryTag:false,parryTagText:"PARRY",showPerfectBlockTag:false,perfectBlockTagText:"PERFECT BLOCK",detailFontSize:60,detailColor:"#d9e7ff",detailPosition:"Below",detailStyle:"Badge",detailSeparator:" · ",motion:"Rise",heavyMotion:"Impact",effect:"Divine",effectIntensity:100,speed:100,distance:100,fadeIn:12,fadeOut:30,hold:35,layout:"Central",regionWidth:100,regionHeight:100,gap:8,maxVisible:10,group:"Individual",groupMs:100,minDamage:1,critOnly:false,heavyOnly:false,dot:true,summon:true,healing:false,incoming:false,include:"",exclude:"",adaptive:true,thresholds:[5000,25000,60000,120000],tierScale:[78,100,118,138,158],tierIcon:[76,90,98,108,116],tierLife:[650,950,1350,2200,3000],tierEffect:[false,false,false,true,true],impactShake:"Adaptive",reducedMotion:false,overlay:true,lock:true,customPresets:{}};
const presets={
Precision:{displayMode:"Fixed — Replace",font:"Google Sans",weight:700,scale:95,motion:"Still",heavyMotion:"Still",effect:"Clean",duration:"Short",shakeStrength:20,normalColor:"#eff5ff",criticalColor:"#ffe05e",strongColor:"#b1e6fa",heavyColor:"#ffecc3",transition:"Snappy"},
Impact:{font:"Chakra Petch",weight:850,format:"Compact",motion:"Rise",heavyMotion:"Impact",effect:"Lightning",shakeStrength:100,normalColor:"#d7f5ed",criticalColor:"#ffdc51",strongColor:"#9ce9ee",heavyColor:"#ffb98f"},
Ascendant:{layout:"Dual Wing",font:"Rationale",weight:800,motion:"Arc",heavyMotion:"Impact",effect:"Divine",duration:"Long",shakeStrength:125,normalColor:"#ecedff",criticalColor:"#ffdf75",strongColor:"#c5c4ff",heavyColor:"#ffbfce"},
Signature:{},"Clean Combat":{displayMode:"Fixed — Replace",motion:"Still",heavyMotion:"Still",effect:"Clean",scale:95,weight:700,normalColor:"#f0f3f8",strongColor:"#f0f3f8",criticalColor:"#ffc98a",heavyColor:"#ffe1ac",criticalMark:false,maxVisible:4},
// Original curated styles: stationary precision, orderly scrolling, and a major-hit spectacle.
"Battle Flow":{displayMode:"Dynamic",layout:"Vertical Lane",motion:"Rise",heavyMotion:"Still",effect:"Clean",scale:95,font:"Google Sans",weight:750,normalColor:"#e9f0f8",strongColor:"#a9e0e4",criticalColor:"#ffe1a6",heavyColor:"#ffdb8d",format:"Compact",criticalMark:true,duration:"Normal",speed:105,distance:75,maxVisible:6},
"Aether Impact":{displayMode:"Dynamic",layout:"Central",motion:"Rise",heavyMotion:"Impact",effect:"Divine",effectTier:"Heavy & exceptional",scale:100,font:"Chakra Petch",weight:800,normalColor:"#e7edf7",strongColor:"#c5d9ee",criticalColor:"#ffda8b",heavyColor:"#ffe4ad",format:"Full",criticalMark:true,duration:"Long",speed:100,distance:85,maxVisible:6},
"Classic RPG":{font:"Rationale",motion:"Rise",heavyMotion:"Rise",effect:"Clean",criticalColor:"#ffdd73"},
Overdrive:{motion:"Scatter",heavyMotion:"Impact",effect:"Lightning",weight:700,heavyColor:"#d3c5ff",criticalColor:"#eee5ff"},
Seraph:{font:"Rationale",weight:650,italic:true,motion:"Drift",heavyMotion:"Impact",effect:"Wing",heavyColor:"#f2dfbe",criticalColor:"#fff0d2"},
Phantom:{scale:75,opacity:75,effect:"Clean",motion:"Drift",heavyMotion:"Sticky",maxVisible:7},
Resonance:{motion:"Arc",heavyMotion:"Sticky",effect:"Crystal",heavyColor:"#b0e3dc",criticalColor:"#d5fff3"},
Divinity:{layout:"Dual Wing",effect:"Divine",heavyColor:"#f6e4a6",motion:"Rise"},
Ember:{effect:"Fire",heavyColor:"#ffc49a",criticalColor:"#ffdaaf",heavyMotion:"Impact",italic:false,weight:700},
Tempest:{effect:"Water",motion:"Wave",heavyMotion:"Arc",heavyColor:"#b8e3ef",criticalColor:"#e1f5ff"}};
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
function normalize(value={}){
 const out=structuredClone(base);
 for(const k of Object.keys(base)){
  const v=value?.[k],d=base[k];
  if(typeof d==="boolean"&&typeof v==="boolean")out[k]=v;
  else if(typeof d==="number"&&Number.isFinite(v))out[k]=v;
  else if(typeof d==="string"&&typeof v==="string")out[k]=v.slice(0,300);
  else if(Array.isArray(d)&&Array.isArray(v)&&v.length===d.length&&v.every((n,i)=>typeof n===typeof d[i]&&(typeof n!=="number"||Number.isFinite(n))))out[k]=v.slice();
 }
 if(value?.partyMode==="Encounter records")out.partyMode="Rare";
 if(value?.partyMode==="Smart highlights")out.partyMode="Balanced";
 if(value?.partyMode==="Detailed")out.partyMode="Frequent";
 if(!Number.isFinite(value?.shakeStrength)&&typeof value?.impactShake==="string")out.shakeStrength=({Off:0,Subtle:50,Adaptive:100,Cinematic:130})[out.impactShake]??200;
 if(Object.hasOwn(legacyEffects,out.effect))out.effect=legacyEffects[out.effect];
 for(const key of ["font","criticalFont"])if(Object.hasOwn(legacyFonts,out[key]))out[key]=legacyFonts[out[key]];
 if(out.preset==="Inkblade")out.preset="Seraph";
 if(Object.hasOwn(motionAliases,out.motion))out.motion=motionAliases[out.motion];if(Object.hasOwn(motionAliases,out.heavyMotion))out.heavyMotion=motionAliases[out.heavyMotion];if(Object.hasOwn(layoutAliases,out.layout))out.layout=layoutAliases[out.layout];
 const limits={partyScale:[50,200],partyOpacity:[20,100],partyShake:[0,200],shakeStrength:[0,200],partyWidth:[180,800],partyHeight:[90,800],personalWidth:[180,800],personalHeight:[90,800],emphasis:[0,100],glow:[0,100],anchorX:[5,95],anchorY:[5,95],criticalScale:[75,160],criticalWeight:[400,900],criticalLife:[75,160],scale:[50,200],iconScale:[60,140],iconOpacity:[20,100],iconGap:[0,20],weight:[400,900],spacing:[-1,4],outline:[0,4],shadow:[0,5],opacity:[20,100],precision:[0,3],effectIntensity:[0,100],speed:[50,180],distance:[25,180],fadeIn:[0,30],fadeOut:[10,70],hold:[0,60],regionWidth:[30,100],regionHeight:[30,100],gap:[0,30],maxVisible:[3,24],groupMs:[30,300],minDamage:[1,1e9]};
 for(const [k,[a,b]] of Object.entries(limits))out[k]=clamp(out[k],a,b);
 for(const [k,opts] of Object.entries({style:featuredPresets,transition:["Smooth","Snappy"],stackSpacing:["Compact","Balanced","Spacious"],partyMode:["Off","Rare","Balanced","Frequent"],partyFrequency:["Rare","Balanced","Frequent"],partyFont:Object.keys(fonts),partyFormat:["Full","Compact"],partyColorTheme:["Class colors","Custom"],partyMotion:["Fade","Rise","Impact","Spotlight"],partySource:["All party","Selected teammate"],impactShake:shakeModes,overlapMode:overlapModes,duration:durationModes,effectTier:effectModes,iconMode:iconModes,displayMode:displayModes,criticalFont:["Same",...Object.keys(fonts)],motion:motions,heavyMotion:motions,effect:effects,layout:layouts,font:Object.keys(fonts),iconSide:["Left","Right"],iconShape:["Rounded","Square","Circle"],format:["Full","Compact","Precise"],group:["Individual","Combined","Accumulating","Largest hit"]}))if(!opts.includes(out[k]))out[k]=base[k];
 if(out.partyMode!=="Off")out.partyFrequency=out.partyMode;
 out.weight=fontWeightFor(out.font);out.italic=false;
 for(const k of ["frontTagText","backTagText","criticalTagText","doubleTagText","perfectTagText","dotTagText","summonTagText","shieldBlockTagText","parryTagText","perfectBlockTagText"])out[k]=String(out[k]||"").trim().slice(0,24)||base[k];
 out.detailFontSize=Math.round(clamp(out.detailFontSize,50,150));
 if(!/^#[0-9a-f]{6}$/i.test(out.detailColor))out.detailColor=base.detailColor;
 if(!["Above","Below"].includes(out.detailPosition))out.detailPosition="Below";
 if(!["Text","Badge"].includes(out.detailStyle))out.detailStyle="Badge";
 if(![" · "," | "," / "].includes(out.detailSeparator))out.detailSeparator=" · ";
 for(const k of [...colorKeys,"partyNormalColor","partyCriticalColor"])if(!/^#[0-9a-f]{6}$/i.test(out[k]))out[k]=base[k];
 if(out.colorTheme!=="Custom"&&!Object.hasOwn(colorThemes,out.colorTheme))out.colorTheme="Custom";
 if(value?.colorTheme===undefined||out.colorTheme!=="Custom"&&!colorKeys.every((k,i)=>out[k]===colorThemes[out.colorTheme][i]))out.colorTheme=Object.keys(colorThemes).find(name=>colorKeys.every((k,i)=>out[k]===colorThemes[name][i]))||"Custom";
 out.thresholds=out.thresholds.map(n=>Math.round(clamp(n,1,1e12-4))).sort((a,b)=>a-b);for(let i=1;i<4;i++)out.thresholds[i]=Math.max(out.thresholds[i],out.thresholds[i-1]+1);for(const k of ["precision","maxVisible","groupMs","minDamage"])out[k]=Math.round(out[k]);
 out.spacing=0;out.separator=true;out.precision=1;if(out.format==="Precise")out.format="Compact";
 // Old manual tier choices migrate to the closest simple controls once; normalized saves use the new controls thereafter.
 if(!Number.isFinite(value?.emphasis)&&Array.isArray(value?.tierScale)&&value.tierScale.length===5&&value.tierScale.every(Number.isFinite))out.emphasis=clamp(Math.round((value.tierScale[4]-100)/58*65),0,100);
 if(!durationModes.includes(value?.duration)&&Array.isArray(value?.tierLife)&&Number.isFinite(value.tierLife[1]))out.duration=value.tierLife[1]<850?"Short":value.tierLife[1]>1250?"Long":"Normal";
 if(!effectModes.includes(value?.effectTier)&&Array.isArray(value?.tierEffect)&&value.tierEffect.length===5){if(value.tierEffect.slice(0,3).some(Boolean))out.effectTier="All hits";else if(!value.tierEffect[3]&&value.tierEffect[4])out.effectTier="Exceptional only";else if(!value.tierEffect.some(Boolean))out.effect="Clean";}
 out.tierScale=[-22,0,18,38,58].map(delta=>Math.round(100+delta*out.emphasis/65));
 out.tierIcon=out.tierIcon.map(n=>clamp(n,50,180));
 const durationFactor=({"Short":.72,"Normal":1,"Long":1.35,"2× longer":2,"3× longer":3})[out.duration]||1;out.tierLife=[650,950,1350,2200,3000].map(n=>Math.round(n*7*Math.round(durationFactor*100)/2000));
 out.tierEffect=tiers.map((_,i)=>out.effectTier==="All hits"||i>=(out.effectTier==="Exceptional only"?4:3));
 return out;
}
// Glow is a bounded static shadow, not a continuously animated filter. Spread follows rendered size.
function glowGeometry(size,icon,tier,intensity){const strength=clamp(intensity/100,0,1),factor=[.28,.44,.66,.85,1][tier]||0;return {text:Math.min(16,size*.32)*strength*factor,icon:Math.min(13,icon*.30)*strength*factor,alpha:strength*(.30+.46*factor)};}
function iconSize(p,tier,critical=false){const baseSize=24*p.scale/100*p.iconScale/100;if(p.iconMode===iconModes[1])return baseSize;if(p.iconMode===iconModes[2])return 24*p.iconScale/100*p.tierIcon[tier]/100;return baseSize*p.tierScale[tier]/100*(critical?p.criticalScale/100:1);}
function preset(name){
 const style=featuredPresets.includes(name)?name:legacyStyles[name]||"Impact";
 const colorTheme={"Clean Combat":"Warm gold","Battle Flow":"Cool cyan","Aether Impact":"Aether gold"}[name];
 return simplifyLook({...base,...presets[name],style,preset:name,colorTheme});
}
function combatFlow(p){
 return simplifyLook({...p,preset:"Custom",displayMode:"Fixed — Stack",stackSpacing:"Spacious",transition:"Smooth",font:"Chakra Petch",weight:850,italic:false,format:"Full",duration:"Long",flowAnchor:true,showRate:true,colorTheme:"Custom",normalColor:"#abe5d5",criticalColor:"#ffdc52",strongColor:"#f2a6d1",heavyColor:"#ffb18c"});
}
function setColorTheme(value,name){if(name==="Custom")return {...value,colorTheme:"Custom"};if(!Object.hasOwn(colorThemes,name))return value;return {...value,colorTheme:name,...Object.fromEntries(colorKeys.map((k,i)=>[k,colorThemes[name][i]]))};}
function filterMode(p){return p.critOnly?(p.heavyOnly?hitFilters[3]:hitFilters[1]):p.heavyOnly?hitFilters[2]:hitFilters[0];}
function setFilterMode(p,mode){if(!hitFilters.includes(mode))return p;return {...p,critOnly:mode===hitFilters[1]||mode===hitFilters[3],heavyOnly:mode===hitFilters[2]||mode===hitFilters[3]};}
function resetChannel(value,channel){const p=normalize(value),defaults=channel==="party"?normalize():preset("Impact");const keep=channel==="party"?new Set(["partyMode","partyFrequency","partyLock","partyWidth","partyHeight"]):new Set(["overlay","lock","personalWidth","personalHeight","anchorX","anchorY","reducedMotion"]);for(const k of Object.keys(base)){if((channel==="party")===k.startsWith("party")&&!keep.has(k))p[k]=structuredClone(defaults[k]);}return simplifyLook(p);}
function stackGap(p){return ({Compact:5,Balanced:11,Spacious:20})[p.stackSpacing]*p.scale/100;}
function visibleCapacity(p,w,h){
 // Exact row bounds are checked during placement.
 if(p.displayMode==="Fixed — Stack")return clamp(Math.floor(h/(26*p.scale/100+stackGap(p))),1,18);
 const scale=clamp(p.scale/100,.5,2),cellH=54*scale,cellW=145*scale;const rows=Math.max(1,Math.floor(h/cellH)),columns=Math.max(1,Math.floor(w/cellW));return Math.min(p.maxVisible,clamp(rows*columns,2,12));}
function emphasisCriticalSize(n){return Math.round(118+clamp(n,0,100)*.12);}
function fontWeightFor(font){return fontFaces[font]?.[1]||500;}
function fixed(p){return p.displayMode!=="Dynamic";}
function groupMode(p){return p.displayMode==="Fixed — Accumulate"?"Accumulating":p.group;}
function cleanCustom(value){if(!Array.isArray(value))return [];const seen=new Set();return value.filter(x=>x&&typeof x.name==="string"&&x.name.trim()&&x.name.length<=32&&x.prefs&&typeof x.prefs==="object").filter(x=>!seen.has(x.name)&&seen.add(x.name)).slice(0,16).map(x=>({name:x.name,prefs:restorePreferences(x.prefs)}));}
function anchorPercent(p){return p.flowAnchor&&p.displayMode==="Fixed — Stack"?90:p.anchorY;}
function fixedAnchor(p,w,h){return {x:w*p.anchorX/100,y:h*anchorPercent(p)/100};}
function desiredDetailSize(p){return Math.max(9,Math.round(24*p.scale/100*p.detailFontSize/100));}
function hitDetails(h,p){
 const parts=[],add=(enabled,flag,text)=>{if(enabled&&flag===true&&text)parts.push(text);};
 add(p.showFrontTag,h.front,p.frontTagText);add(p.showBackTag,h.back,p.backTagText);add(p.showCriticalTag,h.crit,p.criticalTagText);add(p.showDoubleTag,h.double,p.doubleTagText);add(p.showPerfectTag,h.perfect,p.perfectTagText);add(p.showShieldBlockTag,h.shieldBlock,p.shieldBlockTagText);add(p.showParryTag,h.parry,p.parryTagText);add(p.showPerfectBlockTag,h.perfectBlock,p.perfectBlockTagText);add(p.showDotTag,h.dot,p.dotTagText);add(p.showSummonTag,h.summon,p.summonTagText);
 if((p.skillName||h.total)&&(h.name||h.skill))parts.push(h.name||(h.skill?"Skill "+h.skill:null));
 if(p.hitBreakdown&&Array.isArray(h.parts)&&h.parts.length>1)parts.push(h.parts.slice(0,4).map(v=>amountText(v,p)).join(" + "));
 return parts.join(p.detailSeparator);
}
function amountText(n,p){if(p.format!=="Full"&&Math.abs(n)>=1000){const u=Math.abs(n)>=1e9?[1e9,"B"]:Math.abs(n)>=1e6?[1e6,"M"]:[1e3,"K"];return (n/u[0]).toFixed(p.format==="Precise"?Math.max(2,p.precision):p.precision)+u[1];}return p.separator?Math.round(n).toLocaleString("en-US"):String(Math.round(n));}
// Numeric-only bounded history. Quantiles are refreshed at event deadlines,
// not on a timer, and a single maximum never determines the upper tier.
class Impact{
 constructor(){this.samples=[];this.thresholds=null;this.last=0;}
 classify(n,p,learn=true,now=Date.now()){
  const limits=p.adaptive&&this.thresholds?this.thresholds:p.thresholds;
  const tier=limits.reduce((t,v)=>t+(n>=v?1:0),0);
  if(learn&&p.adaptive&&Number.isFinite(n)&&n>0){
   this.samples.push(n);if(this.samples.length>256)this.samples.shift();
   if(this.samples.length>=32&&(now-this.last>=10000||!this.thresholds)){
    const sorted=this.samples.slice().sort((a,b)=>a-b);
    const desired=[.15,.45,.75,.95].map(q=>sorted[Math.floor((sorted.length-1)*q)]);
    this.thresholds=desired.map((v,i)=>{
     const old=this.thresholds?.[i];return (old==null?v:old*.4+v*.6)*(1+i*.00001);
    });this.last=now;
   }
  }
  return tier;
 }
}
function damageLane(h){return h.dot?"periodic":h.summon?"summon":"direct";}
function damageScope(h){return (h.pvp?"pvp":"pve")+(h.abyss?":abyss":"")+":"+damageLane(h);}
function learningEligible(h,p){return !h?.party&&valid(h)&&(h.kind==null||h.kind==="damage")&&(!h.abyss||p.abyss)&&(!h.pvp||p.pvp)&&!h.total&&(h.count||1)===1;}
class PersonalLearning{
 constructor(){this.clear();}
 clear(){this.profiles=new Map();this.totals=new SkillTotals();}
 observe(h,p,now=Date.now()){
  if(!p.overlay||!p.adaptive||!learningEligible(h,p))return;
  const key=damageScope(h);let model=this.profiles.get(key);
  if(!model){model={direct:new Impact(),total:new Impact()};this.profiles.set(key,model);}
  model.direct.classify(h.amount,p,true,now);
  // Disjoint observed aggregates, including hits hidden by display preferences.
  const total=this.totals.observe(h,now,0);
  if(total){model.total.classify(total.amount,p,true,now);this.totals.discard(h);}
 }
 snapshot(){return Object.fromEntries([...this.profiles].map(([k,m])=>[k,{direct:m.direct.thresholds,total:m.total.thresholds}]));}
}
function learnedTier(h,p,snapshot){
 const profile=snapshot?.[damageScope(h)],kind=h.total?"total":"direct";
 const scoped=p.adaptive&&(h.kind==null||h.kind==="damage");
 const learned=scoped&&profile?.[kind];
 const limits=learned||((scoped&&h.total)?(profile?.direct||p.thresholds).map(n=>n*2):p.thresholds);
 return Math.max(h.total?2:0,limits.reduce((t,v)=>t+(h.amount>=v?1:0),0));
}
function valid(h){return h&&Number.isFinite(h.amount)&&h.amount>0&&Number.isSafeInteger(h.skill)&&h.skill>=0&&Number.isFinite(h.at);}
let excludeText,excludeIds=new Set(),includeText,includeIds=new Set();
function parseSkillIds(text){return new Set(String(text||"").split(/[,\s;]+/).map(v=>v.trim()).filter(v=>/^\d+$/.test(v)));}
function excluded(skill,text){if(text!==excludeText){excludeText=text;excludeIds=parseSkillIds(text);}return excludeIds.has(String(skill));}
function included(skill,text){if(text!==includeText){includeText=text;includeIds=parseSkillIds(text);}return !includeIds.size||includeIds.has(String(skill));}
function accepted(h,p){if(h?.party||!valid(h)||h.abyss&&!p.abyss||h.pvp&&!p.pvp||!included(h.skill,p.include)||excluded(h.skill,p.exclude))return false;if(h.kind==="heal")return p.healing&&p.showHealing&&p.showRecovery&&(!h.dot||p.dot)&&(!h.summon||p.summon);
 if(h.kind==="incoming")return p.incoming&&p.showIncoming;
 if(h.kind!=null&&h.kind!=="damage")return p.showMisc;
 if(h.crit===true&&!p.showCritical||h.crit===false&&!p.showNormal)return false;
 if(h.double===true&&!p.showDouble||h.perfect===true&&!p.showPerfect||h.front===true&&!p.showFront||h.back===true&&!p.showBack)return false;
 if(h.shieldBlock===true&&!p.showShieldBlock||h.parry===true&&!p.showParry||h.perfectBlock===true&&!p.showPerfectBlock)return false;
 return h.amount>=p.minDamage&&(!p.critOnly||h.crit)&&(!h.dot||p.dot&&p.showDot)&&(!h.summon||p.summon&&p.showSummon);}
// Non-overlapping observed damage buckets. Never combine different actors,
// targets, skill IDs, periodic/direct damage, or summon ownership.
// A total is emitted only when multiple decoded events actually qualify.
class SkillTotals{
 constructor(){this.buckets=new Map();}
 clear(){this.buckets.clear();}
 key(h){return JSON.stringify([h.party?h.actor:null,h.party?h.actorName:null,h.skill,h.target,!!h.dot,!!h.summon,!!h.pvp,!!h.abyss]);}
 discard(h){this.buckets.delete(this.key(h));}
 observe(h,now,floor){
  if(!valid(h)||h.skill===0||!Number.isSafeInteger(h.target))return null;
  const key=this.key(h),window=h.dot||h.summon?3200:1200;
  const stamp=Number.isFinite(h.capturedAt)&&h.capturedAt<=now&&now-h.capturedAt<=750?h.capturedAt:now;
  let b=this.buckets.get(key);
  if(!b||stamp<b.first||stamp-b.first>window){
   if(!b&&this.buckets.size>=64)this.buckets.delete(this.buckets.keys().next().value);
   b={first:stamp,amount:0,events:0,hits:0,peak:0,front:false,back:false,double:false,perfect:false,shieldBlock:false,parry:false,perfectBlock:false,dot:!!h.dot,summon:!!h.summon};this.buckets.set(key,b);
  }
  b.crit=!!(b.crit||h.crit);for(const k of ["front","back","double","perfect","shieldBlock","parry","perfectBlock","summon"])b[k]=!!(b[k]||h[k]);b.amount+=h.amount;b.events++;b.hits+=1+Math.max(0,Number.isSafeInteger(h.multi)?h.multi:0);b.peak=Math.max(b.peak,h.amount);
  const minimum=h.dot?2:3;
  if(b.events<minimum&&!(b.events===2&&b.amount>=floor*2&&!h.dot))return null;
  if(b.amount<Math.max(floor,b.peak*1.65))return null;
  return {...h,amount:b.amount,count:b.hits,multi:0,crit:!!b.crit,front:b.front,back:b.back,double:b.double,perfect:b.perfect,shieldBlock:b.shieldBlock,parry:b.parry,perfectBlock:b.perfectBlock,summon:b.summon,total:true,totalStart:b.first,totalEnd:stamp,totalMs:Math.max(0,stamp-b.first),parts:undefined};
 }
}
// Individual mode keeps immediate ordinary hits, replacing the threshold-crossing
// hit with a labeled total. Explicit Combined / Accumulating / Largest hit
// settings keep their chosen behavior.
class HitBuffer{
 constructor(){this.pending=new Map();this.totals=new SkillTotals();this.lastTotal=-Infinity;}
 push(h,p,now=Date.now()){
  if(!accepted(h,p))return [];
  const group=groupMode(p);
  if(group==="Individual"){
   if((h.kind||"damage")==="damage"&&!h.pvp&&!h.abyss&&!p.critOnly){
    if(!h.dot&&h.amount>=Math.max(350000,p.thresholds[3]*3))this.totals.discard(h);
    else{
     const total=this.totals.observe(h,now,Math.max(p.minDamage,12000,Math.min(60000,p.thresholds[1])));
     if(total&&now-this.lastTotal>=800){this.lastTotal=now;this.totals.discard(h);return [total];}
    }
   }
   return [{...h,count:1}];
  }
  const key=[h.skill,h.target,h.kind||"damage",!!h.dot,!!h.summon,!!h.pvp,!!h.abyss].join(":");
  const current=this.pending.get(key);let ready=[];
  if(current&&(now-current.opened>=p.groupMs||Math.abs(h.at-current.hit.at)>=p.groupMs)){if(group!=="Accumulating")ready.push(current.hit);this.pending.delete(key);}
  const prev=this.pending.get(key);
  if(prev){const old=prev.hit;const parts=(old.parts||[old.amount]).concat(h.parts||[h.amount]).slice(0,8);if(group==="Largest hit"){if(h.amount>old.amount)prev.hit={...h,count:old.count+1,accKey:old.accKey};else old.count++;}else{old.amount+=h.amount;old.count++;old.hitCount=(old.hitCount||1+Math.max(0,old.multi||0))+1+Math.max(0,h.multi||0);old.total=true;old.totalMs=Math.max(0,now-prev.opened);old.crit=old.crit||h.crit;for(const k of ["front","back","double","perfect","shieldBlock","parry","perfectBlock","dot","summon"])old[k]=!!(old[k]||h[k]);old.parts=parts;}}
  else{if(this.pending.size>=64){const oldest=this.pending.keys().next().value;if(group!=="Accumulating")ready.push(this.pending.get(oldest).hit);this.pending.delete(oldest);}this.pending.set(key,{opened:now,hit:{...h,count:1,accKey:key+":"+now+":"+h.at}});}
  if(group==="Accumulating")ready.push({...this.pending.get(key).hit});
  return ready;
 }
 flush(p,now=Date.now()){const group=groupMode(p);const out=[];for(const [k,v] of this.pending)if(now-v.opened>=p.groupMs){if(group!=="Accumulating")out.push(v.hit);this.pending.delete(k);}return out;}
 clear(){this.pending.clear();this.totals.clear();this.lastTotal=-Infinity;}
}
// Settings preview wakes at the next sample or pending group deadline, not on a fixed polling loop.
function visualCacheLimits(pressured){return pressured?{images:24,measurements:128,pool:6}:{images:96,measurements:512,pool:24};}
function previewWakeDelay(nextSample,buffer,prefs,now){
 let next=nextSample;
 for(const item of buffer.pending.values())next=Math.min(next,item.opened+prefs.groupMs);
 return Math.max(1,Math.ceil(next-now));
}
// Keep the first hit immediate. Preserve short capture-time gaps in a delivered
// burst, compress long gaps rather than replaying old combat, and bound pressure.
const STREAM_MAX_AGE=750, STREAM_MAX_DELAY=48;
const featuredPresets=["Precision","Impact","Ascendant"];
const legacyStyles={"Clean Combat":"Precision","Battle Flow":"Impact","Aether Impact":"Ascendant"};
// These settings are independent of visual style. Choosing a look never changes
// scope, filtering, grouping, positioning, party preferences or privacy.
const preserveAcrossLook=[...Object.keys(base).filter(k=>k.startsWith("party")),"personalWidth","personalHeight","reducedMotion","anchorX","anchorY","overlay","lock","font","scale","iconScale","iconMode","iconSide","iconShape","iconBorder","iconOpacity","iconGap","skillName","criticalMark","criticalFont","criticalScale","criticalWeight","criticalLife","showNormal","showCritical","showDouble","showPerfect","showFront","showBack","showShieldBlock","showParry","showPerfectBlock","showDot","showSummon","showHealing","showIncoming","showRecovery","showMisc","minDamage","critOnly","heavyOnly","dot","summon","healing","incoming","abyss","pvp","include","exclude","effectTier","glow","effectIntensity","speed","distance","fadeIn","fadeOut","hold","regionWidth","regionHeight","gap","maxVisible","group","groupMs","overlapMode"];
function setPartyEnabled(value,enabled){const p=normalize(value);return simplifyLook({...p,partyMode:enabled?p.partyFrequency:"Off"});}
function setPartyFrequency(value,frequency){const p=normalize(value);if(!["Rare","Balanced","Frequent"].includes(frequency))return p;return simplifyLook({...p,partyFrequency:frequency,partyMode:p.partyMode==="Off"?"Off":frequency});}
function selectPartyLook(value,saved){const p=normalize(value),look=normalize(saved);for(const k of Object.keys(base))if(k.startsWith("party")&&!["partyMode","partyLock","partyWidth","partyHeight"].includes(k))p[k]=look[k];return simplifyLook({...p,partyMode:p.partyMode==="Off"?"Off":p.partyFrequency});}

function selectLook(current,name,custom=null){
 const before=normalize(current);
 if(custom===null&&!featuredPresets.includes(name))return simplifyLook(before);
 const look=custom===null?preset(name):normalize(custom);
 const keep=Object.fromEntries(preserveAcrossLook.map(k=>[k,before[k]]));
 if(custom===null)for(const k of Object.keys(base))if(/^show.*Tag$|TagText$|^detail/.test(k))keep[k]=before[k];
 return simplifyLook({...look,...keep,preset:custom===null?name:"Custom"});
}
// The display policy is shared by settings, saved looks and both native widgets.
function simplifyLook(value={}){
 const out=normalize(value);
 // Advanced Custom values must survive every settings edit and save.
 // Keep the original preset defaults, but do not overwrite user-exposed controls.
 // The retired teammate selector is not an Advanced Custom preference.
 out.partySource="All party";out.partyName="";out.settingsVersion=3;
 out.emphasis={Precision:34,Impact:62,Ascendant:85}[out.style]??out.emphasis;
 out.tierScale=[-22,0,18,38,58].map(delta=>Math.round(100+delta*out.emphasis/65));
 out.impactShake=out.shakeStrength===0?"Off":"Adaptive";
 if(!featuredPresets.includes(out.preset))out.preset="Custom";
 return out;
}
// Keep actual fonts, palette and placement. Old factory 200 and an explicit
// choice of 200 are indistinguishable, so apply a conservative ceiling once.
function restorePreferences(saved){
 if(!saved||typeof saved!=="object")return preset("Impact");
 const value={...saved};
 if(value.settingsVersion!==3){
  const style=Object.hasOwn(legacyStyles,value.preset)?legacyStyles[value.preset]:"Impact";
  value.style=style;value.preset="Custom";
  const remap=(n,limit)=>Number.isFinite(n)?Math.min(limit,Math.max(0,Math.round(n*.65/5)*5)):limit;
  value.shakeStrength=value.impactShake==="Off"?0:remap(value.shakeStrength,presets[style].shakeStrength);
  value.partyShake=remap(value.partyShake,55);
 }
 return simplifyLook(value);
}
function animationProfile(p,tier,critical,pressure,active){
 const busy=pressure>=8||active>=Math.max(3,Math.ceil(p.maxVisible*.6));
 const heavy=tier>=3||critical;
 const duration=p.tierLife[tier]/(p.speed/100)*(critical?p.criticalLife/100:1);
 const stack=p.displayMode==="Fixed — Stack";
 const holdFactor={"Short":.68,"Normal":.85,"Long":1,"2× longer":2,"3× longer":3}[p.duration]||1;
 const cap=p.duration==="3× longer"?12000:p.duration==="2× longer"?9000:4500;
 const life=Math.min(cap,stack?Math.max(duration,Math.min(2800,900+p.personalHeight*2.2)*holdFactor):duration*(busy&&!heavy?.64:1));
 return {life,enter:clamp(Math.min(p.fadeIn/100,(heavy?65:35)/life),.01,.30),opacityStart:p.reducedMotion?1:.72};
}
// Display-only priority. Never modify the captured damage or DPS totals.
function canDisplace(tier,amount,old,now){
 if(old.retiring)return true;
 if(tier!==old.tier)return tier>old.tier;
 if(tier>=3)return amount>old.amount||(amount===old.amount&&now-old.born>=250);
 return now-old.born>=180;
}
function victimOrder(a,b){return Number(!!b.retiring)-Number(!!a.retiring)||a.tier-b.tier||a.amount-b.amount||a.born-b.born;}
function skipMinor(tier,pressure,active,maxVisible,serial,critical=false){
 if(tier>=2)return false;
 const busy=pressure>=24||active>=Math.max(3,Math.ceil(maxVisible*.6));
 if(!busy)return false;
 if(tier===0)return (!critical||pressure>=64)&&serial%3!==0;
 return pressure>=64&&!critical&&serial%2!==0;
}
// A short, bounded horizontal impulse; no changes to the main float trajectory.
function shakeProfile(p,tier,hit,pressure=0,active=0,systemReduced=false){
 const mode=p.impactShake??"Adaptive";
 if(mode==="Off"||p.reducedMotion||systemReduced||hit.dot||hit.kind==="heal"||hit.kind==="incoming"||(hit.count||1)>1||hit.multi>0||(!hit.crit&&tier<3))return {amplitude:0,duration:0};
 const crowded=pressure>=8||active>=Math.max(3,Math.ceil(p.maxVisible*.6)),extreme=pressure>=24||active>=Math.min(8,p.maxVisible);
 if(extreme&&tier<4)return {amplitude:0,duration:0};
 const strength=mode==="Subtle"?.5:mode==="Cinematic"?1.3:Number.isFinite(p.shakeStrength)?p.shakeStrength/100:1;
 const gain=strength<=1?Math.pow(strength,.8):1+.42*Math.sqrt(strength-1);
 const scale=clamp(Math.sqrt((p.scale||100)/100),.78,1.2);
 const amplitude=Math.min(16,[1.8,3.2,5,8,12][tier]*gain*scale*(extreme?.32:crowded?.56:1));
 if(!amplitude)return {amplitude:0,duration:0};
 return {amplitude,duration:[86,104,126,158,192][tier]+Math.round(18*(Math.min(1,strength)-1))};
}
function recoil(amplitude,tier,direction){
 const wave=tier>=3?[0,1,-.65,.37,-.19,.08,0]:[0,1,-.45,.14,0];
 const times=tier>=3?[0,.10,.24,.40,.58,.77,1]:[0,.14,.37,.66,1];
 return wave.map((v,i)=>({offset:times[i],translate:(v*amplitude*direction).toFixed(2)+"px 0px",easing:"ease-out"}));
}
function shakeRoom(rect,occupied,w,gap,mode,amplitude){
 // Reserve the swept horizontal footprint, respecting the selected overlap policy.
 const limit=Math.max(0,Math.min(amplitude,rect.left-5,w-5-rect.right));
 for(const a of [limit,limit*.5,0]){
  const expanded={...rect,left:rect.left-a,right:rect.right+a};
  if(a===0||occupied.every(other=>!collision(expanded,other,gap,mode)))return {amplitude:a,rect:expanded};
 }
}
function freshHit(h,now=Date.now()){const stamp=Number.isFinite(h.capturedAt)?h.capturedAt:h.received;return !Number.isFinite(stamp)||now-stamp<=STREAM_MAX_AGE;}
class StreamQueue{
 constructor(){this.items=[];this.lastAt=null;this.lastDue=-Infinity;this.dropped=0;this.peak=0;}
 clear(){this.items.length=0;this.lastAt=null;this.lastDue=-Infinity;this.dropped=0;this.peak=0;}
 push(hit,now,accumulate=false){
  if(accumulate&&hit.accKey){const i=this.items.findIndex(item=>item.hit.accKey===hit.accKey);if(i>=0){this.items[i].hit=hit;return true;}}
  if(this.items.length>=128){let i=0;for(let j=1;j<this.items.length;j++)if(this.items[j].hit.amount<this.items[i].hit.amount)i=j;this.dropped++;if(!(this.items[i].hit.amount<hit.amount))return false;this.items.splice(i,1);}
  const at=Number.isFinite(hit.at)?hit.at:hit.capturedAt;
  const delta=Number.isFinite(at)&&Number.isFinite(this.lastAt)?at-this.lastAt:0;
  const spacing=delta>0?clamp(delta,12,32):12;
  const due=Math.min(now+STREAM_MAX_DELAY,Math.max(now,this.lastDue+spacing));
  this.items.push({hit,due,enqueued:now});this.peak=Math.max(this.peak,this.items.length);this.lastAt=at;this.lastDue=due;return true;
 }
 take(now,wall=Date.now()){
  const pressure=this.items.length,age=pressure?Math.max(0,now-this.items[0].enqueued):0,budget=pressure>=64||age>=160?6:pressure>=24||age>=90?4:pressure>=8||age>=55?3:1,out=[];
  while(this.items.length&&out.length<budget){
   const next=this.items[0];
   if(!freshHit(next.hit,wall)){this.items.shift();this.dropped++;continue;}
   if(next.due>now)break;
   out.push(this.items.shift().hit);
  }
  return {hits:out,pressure};
 }
 get length(){return this.items.length;}
}
function timing(p){const enter=clamp(p.fadeIn/100,.01,.30),exit=clamp(1-p.fadeOut/100,enter+.04,.95),hold=clamp(enter+(exit-enter)*(p.hold/100),enter+.01,exit-.01);return {enter,hold,exit};}
const effectAssets=Object.freeze({Divine:"divine.webp",Fire:"fire.webp",Water:"water.webp",Crystal:"crystal.webp",Lightning:"lightning.webp",Wing:"wing.webp"});
function effectUrl(effect){return Object.hasOwn(effectAssets,effect)?"assets/impact/"+effectAssets[effect]:null;}
// Maintain the 3:1 aspect ratio of the uploaded textures; use the same envelope in the collision solver.
function effectGeometry(labelWidth,labelHeight,tier,availableWidth,availableHeight){
 const width=Math.min(Math.max(labelWidth*(tier>=4?1.24:1.14),labelHeight*3.65),availableWidth,availableHeight*3);
 return {width:Math.max(0,width),height:Math.max(0,width)/3};
}
function overlaps(a,b,gap=0){return a.left<b.right+gap&&a.right+gap>b.left&&a.top<b.bottom+gap&&a.bottom+gap>b.top;}
function trajectory(motion,dir,travel,distance,reduced=false){
 const dy=-travel,dx=dir*27*distance/100;
 if(reduced)return [[0,0],[0,0],[0,0]];
 switch(motion){
 case "Still":return [[0,0],[0,0],[0,0]];
 case "Impact":return [[0,0],[0,-travel*.08],[0,-travel*.28]];
 case "Arc":return [[0,0],[dx*.55,dy*.78],[dx,dy*.46]];
 case "Scatter":return [[0,0],[dx*.55,dy*.38],[dx,dy*.75]];
 case "Cascade":return [[0,0],[0,travel*.48],[0,travel]];
 default:return [[0,0],[0,dy*.45],[0,dy]];
 }
}
function sweptRect(x,y,width,height,points,peak=1){
 const xs=points.map(v=>v[0]),ys=points.map(v=>v[1]),halfW=width*peak/2,halfH=height*peak/2;
 return {left:x+Math.min(...xs)-halfW,right:x+Math.max(...xs)+halfW,top:y+Math.min(...ys)-halfH,bottom:y+Math.max(...ys)+halfH};
}
// Reserve the complete travel envelope for the lifetime of a hit. No per-frame
// collision checks or layout reads; shorten travel before suppressing a hit.
function collision(a,b,gap,mode=overlapModes[0]){if(mode===overlapModes[2])return false;if(mode===overlapModes[0])return overlaps(a,b,gap);const iw=Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left)),ih=Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));return iw*ih>Math.min((a.right-a.left)*(a.bottom-a.top),(b.right-b.left)*(b.bottom-b.top))*.18;}
function choosePlacement({w,h,width,height,x,y,motion,dir,travel,distance,peak,gap,reduced,overlapMode},occupied){
 const margin=5,stepX=Math.max(20,width*.55+gap),stepY=Math.max(16,height*.65+gap);
 // Large labels should leave a viable second lane rather than consume the full stage with decorative travel.
 const full=sweptRect(0,0,width,height,trajectory(motion,dir,travel,distance,reduced),peak);
 const crowdedEnvelope=(full.right-full.left)>w*.40&&(full.bottom-full.top)>h*.50;
 const factors=reduced||motion==="Still"?[1]:crowdedEnvelope&&overlapMode!==overlapModes[2]?[.5,0,1]:[1,.5,0];
 for(const factor of factors){
  const points=trajectory(motion,dir,travel*factor,distance*factor,reduced||factor===0);
  const rel=sweptRect(0,0,width,height,points,peak),minX=margin-rel.left,maxX=w-margin-rel.right,minY=margin-rel.top,maxY=h-margin-rel.bottom;
  if(minX>maxX||minY>maxY)continue;
  // Compute trajectory extrema once per motion, not for every candidate.
  // Preserve the arithmetic order used by sweptRect, including boundary rounding.
  const minDX=Math.min(...points.map(v=>v[0])),maxDX=Math.max(...points.map(v=>v[0])),minDY=Math.min(...points.map(v=>v[1])),maxDY=Math.max(...points.map(v=>v[1])),halfW=width*peak/2,halfH=height*peak/2;
  const rectAt=(cx,cy)=>({left:cx+minDX-halfW,right:cx+maxDX+halfW,top:cy+minDY-halfH,bottom:cy+maxDY+halfH});
  for(const [ox,oy] of [[0,0],[0,-1],[0,1],[-1,0],[1,0],[-1,-1],[1,-1],[-1,1],[1,1],[0,-2],[0,2],[-2,0],[2,0],[-2,-1],[2,-1],[-2,1],[2,1],[0,-3],[0,3]]){
   const cx=clamp(x+ox*stepX,minX,maxX),cy=clamp(y+oy*stepY,minY,maxY),rect=rectAt(cx,cy);
   if(!occupied.some(other=>collision(rect,other,gap,overlapMode)))return {x:cx,y:cy,rect,points};
  }
  // Search the free edges of existing envelopes, rather than only a coarse lattice.
  const xs=[minX,maxX,clamp(x,minX,maxX)],ys=[minY,maxY,clamp(y,minY,maxY)];
  for(const r of occupied){xs.push(r.left-gap-rel.right-.01,r.right+gap-rel.left+.01);ys.push(r.top-gap-rel.bottom-.01,r.bottom+gap-rel.top+.01);}
  const candidates=[];for(const cx of new Set(xs))for(const cy of new Set(ys)){if(cx>=minX&&cx<=maxX&&cy>=minY&&cy<=maxY)candidates.push([cx,cy,(cx-x)**2+(cy-y)**2]);}
  candidates.sort((a,b)=>a[2]-b[2]);
  for(const [cx,cy] of candidates){const rect=rectAt(cx,cy);if(!occupied.some(r=>collision(rect,r,gap,overlapMode)))return {x:cx,y:cy,rect,points};}
 }
 return null;
}
function footerHeight(p,h){return p.showRate&&p.displayMode==="Fixed — Stack"&&h>=130?26:0;}
// Three seconds of accepted outgoing damage, before grouping or eviction.
// Healing and incoming damage are distinct channels, never personal DPS.
// Time buckets bound work regardless of the number of incoming hits.
function rateDisplay(stage){
 let label,timer=0;
 const buckets=new Map();
 function clear(){clearTimeout(timer);timer=0;buckets.clear();label?.remove();label=null;}
 function tick(){
  timer=0;const t=Math.floor(Date.now()/200);let sum=0;
  for(const [stamp,n] of buckets){if(t-stamp>=15)buckets.delete(stamp);else sum+=n;}
  if(!sum){clear();return;}
  label.textContent=amountText(sum/3,{format:"Compact",separator:true})+" DMG/s";
  timer=setTimeout(tick,200);
 }
 function add(h,p){
  if(!p.showRate||p.displayMode!=="Fixed — Stack"||h.party||h.total||(h.kind||"damage")!=="damage"||!accepted(h,p))return;
  const t=Math.floor(Date.now()/200);buckets.set(t,(buckets.get(t)||0)+h.amount);
  if(!label){label=document.createElement("span");label.className="pulse-rate";stage.append(label);}
  label.style.left=clamp(p.anchorX,25,75)+"%";label.style.opacity=String(p.opacity/100);
  if(!timer)tick();
 }
 return {add,clear};
}
// One short-lived burst per major hit. Clip decorative motion to the
// reserved art envelope so adjacent labels retain their own reading space.
const accents={
 Divine:{color:"#ffe8a4",shape:"star",path:[.55,-.92],turn:45},
 Fire:{color:"#ff9852",shape:"ember",path:[.34,-1],turn:25},
 Water:{color:"#87eaff",shape:"drop",path:[.92,.48],turn:-35},
 Crystal:{color:"#d7baff",shape:"shard",path:[.8,-.68],turn:135},
 Lightning:{color:"#bdefff",shape:"bolt",path:[1,-.2],turn:0},
 Wing:{color:"#ffefd9",shape:"plume",path:[.94,-.62],turn:60}
};
function burst(item,art,p,tier){
 const spec=accents[p.effect],layer=document.createElement("span");
 layer.className="pulse-burst";layer.setAttribute("aria-hidden","true");
 layer.style.cssText="width:"+art.width+"px;height:"+art.height+"px;color:"+spec.color;
 item.nodes.cluster.prepend(layer);
 const count=p.style==="Ascendant"?(tier===4?10:6):4;
 for(let i=0;i<count;i++){
  const part=document.createElement("i"),side=i%2?1:-1,spread=(i%5)/5;
  part.className=spec.shape;layer.append(part);
  const x=side*art.width*.42*(.5+spread*.5),y=art.height*(spread-.5)*.6;
  const dx=x*spec.path[0]*.55,dy=art.height*.46*spec.path[1];
  const transform=(a,b,r)=>"translate("+a+"px,"+b+"px) rotate("+r*side+"deg)";
  const mid=spec.shape==="bolt"?-dy:spec.shape==="drop"?-art.height*.24:dy*.42;
  item.anims.push(part.animate([
   {opacity:0,transform:transform(x*.56,y,0)},
   {offset:.24,opacity:1,transform:transform(x*.82,y+mid,spec.turn*.4)},
   {opacity:0,transform:transform(x+dx,y+dy,spec.turn)}
  ],{duration:(spec.shape==="bolt"?245:510)+i*19,delay:i*17,easing:"ease-out",fill:"both"}));
 }
}
function renderer(stage,resolveIcon){
 const active=[],pool=[],measureCache=new Map(),imageCache=new Map(),failedImages=new Set();let memoryPressure=false,limits=visualCacheLimits(false);let seq=0,minorSeq=0,shown=0,suppressed=0,evicted=0;let learning=null;
 const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d");
 // Warm only the selected face. Until it loads, measure and render the same
 // system fallback, so a first hit cannot jump or reuse stale canvas metrics.
 const readyFonts=new Set(),requestedFonts=new Set();
 function prepareFont(p){
  const name=p.font,face=fontFaces[name];if(!face||requestedFonts.has(name)||!document.fonts)return;
  requestedFonts.add(name);
  document.fonts.load(face[1]+" 24px "+face[0],"0123456789,.KMB×").then(loaded=>{if(loaded.length)readyFonts.add(name);}).catch(()=>{});
 }
 let dimensions={w:stage.clientWidth,h:stage.clientHeight};const observer=typeof ResizeObserver==="function"?new ResizeObserver(()=>{const next={w:stage.clientWidth,h:stage.clientHeight};if(next.w!==dimensions.w||next.h!==dimensions.h){
  dimensions=next;
  if(active.length&&active.every(a=>a.stack)&&next.w&&next.h)reflow(next.w,next.h);
  else clear();
 }}):null;observer?.observe(stage);
 const dim=()=>dimensions.w&&dimensions.h?dimensions:(dimensions={w:stage.clientWidth,h:stage.clientHeight});
 // Keep the running lifetime, animations and DOM nodes during a resize.
 function reflow(w,h){
  const p=active.at(-1).stack,anchor=fixedAnchor(p,w,h),gap=stackGap(p);
  let bottom=h-footerHeight(p,h)-6,first=true;
  for(const a of [...active].reverse()){
   const limit=(bottom-5)/(a.height*a.peak);
   const k=Math.min(1,(2*Math.min(anchor.x,w-anchor.x)-10)/(a.width*a.peak),first?limit:1);
   if(k<=0||k>limit){remove(a);continue;}
   const half=a.height*a.peak*k/2;
   a.slide?.cancel();a.slide=null;
   a.x=anchor.x;a.y=bottom-half;
   a.extent=k;a.el.style.left=a.x+"px";a.el.style.top=a.y+"px";a.el.style.scale=String(k);
   bottom=a.y-half-gap;first=false;
   a.rect=sweptRect(a.x,a.y,a.width*k,a.height*k,[[0,0]],a.peak);
  }
 }
 function failedImage(url){if(!url)return;if(failedImages.size>=128)failedImages.delete(failedImages.values().next().value);failedImages.add(url);imageCache.delete(url);}
 function warmImage(url){if(!url||failedImages.has(url))return null;let img=imageCache.get(url);if(img)return img;img=new Image();img.onerror=()=>failedImage(url);img.src=url;img.decode?.().catch(()=>{});if(imageCache.size>=limits.images)imageCache.delete(imageCache.keys().next().value);imageCache.set(url,img);return img;}
 for(const name of Object.values(effectAssets))warmImage("assets/impact/"+name);
 function prewarm(hits){if(memoryPressure)return;for(const h of hits.slice(0,24))warmImage(resolveIcon?.(h.skill,h.name,h.job));}
 function setMemoryPressure(value){
  const next=value===true;if(next===memoryPressure)return;
  memoryPressure=next;limits=visualCacheLimits(next);
  while(imageCache.size>limits.images)imageCache.delete(imageCache.keys().next().value);
  while(measureCache.size>limits.measurements)measureCache.delete(measureCache.keys().next().value);
  if(pool.length>limits.pool)pool.length=limits.pool;
 }
 function imageFor(url){const img=warmImage(url);return img?img.cloneNode(false):null;}
 function take(){return pool.pop()||{el:document.createElement("div"),icon:document.createElement("span"),num:document.createElement("span"),suffix:document.createElement("span"),counter:document.createElement("span"),cluster:document.createElement("span")};}
 function destroy(){clear();observer?.disconnect();pool.length=0;measureCache.clear();imageCache.clear();failedImages.clear();}
 const EASE_IN="cubic-bezier(.16,1,.3,1)",EASE_OUT="cubic-bezier(.4,0,.75,1)";
 function clear(){for(const h of [...active])remove(h);}
 function reset(){clear();learning=null;seq=minorSeq=shown=suppressed=evicted=0;}
 function remove(entry){const i=active.indexOf(entry);if(i<0)return;active.splice(i,1);for(const a of [...(entry.anims||[]),entry.slide,entry.pulse].filter(Boolean)){a.onfinish=null;a.oncancel=null;a.cancel();}entry.el.remove();entry.el.replaceChildren();entry.nodes.icon.replaceChildren();entry.nodes.cluster.replaceChildren();if(pool.length<limits.pool)pool.push(entry.nodes);}
 // Retire in place only when a new label has independent space. Otherwise
 // remove synchronously; never crossfade overlapping collision envelopes.
 function retire(entry,p){
  if(entry.retiring||p.reducedMotion){remove(entry);return;}
  entry.retiring=true;
  const opacity=Number(getComputedStyle(entry.el).opacity);
  const fade=entry.el.animate([{opacity:Number.isFinite(opacity)?opacity:1},{opacity:0}],{duration:90,easing:EASE_OUT,fill:"both"});
  entry.anims.push(fade);fade.onfinish=()=>remove(entry);
 }
 function hit(h,p,pressure=0){
  if(!p.reducedMotion&&globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches)p={...p,reducedMotion:true};
  if(!accepted(h,p))return false;
  const stack=p.displayMode==="Fixed — Stack",group=groupMode(p),{w,h:hh}=dim();if(w<40||hh<35){suppressed++;return false;}
  const capacity=fixed(p)&&p.displayMode!=="Fixed — Stack"?p.maxVisible:visibleCapacity(p,w,hh);
  if(group!==p.group||p.overlapMode!==overlapModes[0]||capacity!==p.maxVisible)p={...p,group,overlapMode:overlapModes[0],maxVisible:capacity};
  const tier=learnedTier(h,p,learning);
  if(p.heavyOnly&&tier<3&&h.kind!=="heal"&&h.kind!=="incoming")return false;
  const now=Date.now(),kind=h.kind||"damage",accumulating=p.group==="Accumulating"&&h.accKey&&active.some(a=>a.accKey===h.accKey&&!a.retiring);
  if(!accumulating&&tier<2&&!fixed(p)&&skipMinor(tier,pressure,active.length,p.maxVisible,++minorSeq,!!h.crit)){suppressed++;return false;}
  if(!accumulating&&fixed(p)&&p.displayMode!=="Fixed — Stack"&&active.some(a=>a.tier>=3&&!canDisplace(tier,h.amount,a,now))){suppressed++;return false;}
  const number=(h.kind==="heal"?"+":h.kind==="incoming"?"−":"")+amountText(h.amount,p);
  const mark=h.crit?"CRIT":"",hits=h.total?(h.hitCount||h.count||1):Math.max(h.count||1,(h.multi||0)+1),count=hits>1?(p.group==="Largest hit"?"PEAK":"×"+hits):"";
  const details=hitDetails(h,p),detailSize=desiredDetailSize(p);
  const fontName=h.crit&&p.criticalFont!=="Same"?p.criticalFont:p.font;prepareFont({font:fontName});
  const weight=fontWeightFor(fontName),font=readyFonts.has(fontName)?fonts[fontName]:fallbackFont;
  function measure(s,size){if(!ctx)return s.length*size*.68;const f=(p.italic?"italic ":"")+weight+" "+size+"px "+font,key=f+"|"+s+"|"+p.spacing;if(measureCache.has(key))return measureCache.get(key);ctx.font=f;const width=ctx.measureText(s).width+Math.max(0,p.spacing)*s.length;if(measureCache.size>=limits.measurements)measureCache.delete(measureCache.keys().next().value);measureCache.set(key,width);return width;}
  const desiredSize=24*p.scale/100*p.tierScale[tier]/100*(h.crit?p.criticalScale/100:1),desiredIcon=iconSize(p,tier,!!h.crit);
  const reservedText=p.group==="Accumulating"?number+"88":number;
  const desiredWidth=Math.max(measure(reservedText,desiredSize)+Math.max(measure(mark||"CRIT",Math.max(10,desiredSize*.43)),measure(count||"×88",desiredSize*.38))*2+desiredSize*.24+desiredIcon+p.iconGap+16,details?measure(details,detailSize)+12:0);
  const anchor=fixed(p)?fixedAnchor(p,w,hh):null;
  const fitW=anchor?Math.max(1,2*Math.min(anchor.x,w-anchor.x)-24):w-22,fitH=stack?hh-footerHeight(p,hh)-12:anchor?Math.max(1,2*Math.min(anchor.y,hh-anchor.y)-24):hh-24;
  const fit=Math.min(1,fitW/Math.max(1,desiredWidth*1.35),fitH/(Math.max(desiredSize,desiredIcon)*1.35+(details?Math.max(14,desiredSize*.55):0)));
  if(fit<=0){suppressed++;return false;}
  let size=desiredSize*fit,ic=desiredIcon*fit;const peak=p.reducedMotion?1:p.style==="Precision"?1.018:[1,1.02,1.045,1.085,1.12][tier]+(h.crit?.035:0);
  let labelWidth=Math.min(w-16,desiredWidth*fit+5),labelHeight=Math.max(size*1.18,ic)+8+(details?Math.max(15,detailSize*1.3):0);
  let glow=glowGeometry(size,ic,tier,p.glow);
  const busy=pressure>=24||active.length>=Math.min(8,p.maxVisible),extreme=pressure>=64||active.length>=12;
  const artUrl=p.tierEffect[tier]&&!p.reducedMotion&&p.effectIntensity>0&&(!busy||tier>=3)&&(!extreme||tier>=4)&&(!memoryPressure||tier>=4)?effectUrl(p.effect):null;
  const offsetX=ic+p.iconGap,offsetY=stack?Math.max(13,size*.62):0;
  const art=artUrl?effectGeometry(labelWidth,labelHeight,tier,Math.max(0,(anchor?Math.max(0,2*Math.min(anchor.x,w-anchor.x)-12):w-14)/peak-offsetX),Math.max(0,(anchor?Math.max(0,2*Math.min(anchor.y,hh-anchor.y)-12):hh-14)/peak-offsetY)):null;
  const width=Math.max(labelWidth,art?art.width+offsetX:0),height=Math.max(labelHeight,art?art.height+offsetY:0);
  const existing=p.group==="Accumulating"&&h.accKey&&active.find(a=>a.accKey===h.accKey&&!a.retiring);
  if(existing){if(existing.font===font&&existing.tier===tier&&existing.crit===!!h.crit&&width<=existing.width&&height<=existing.height&&fit>=existing.fit*.96){existing.num.textContent=number;existing.mark.textContent=mark;existing.count.textContent=count;existing.el.dataset.total=String(!!h.total||h.multi>0);if(details){if(!existing.label){existing.label=document.createElement("small");existing.label.className="pulse-hit-details";if(p.detailPosition==="Above")existing.nodes.cluster.insertBefore(existing.label,existing.nodes.num);else existing.nodes.cluster.append(existing.label);}existing.label.textContent=details;existing.label.style.fontSize=detailSize+"px";existing.label.style.color=p.detailColor;existing.label.dataset.style=p.detailStyle;existing.label.dataset.position=p.detailPosition;}else if(existing.label){existing.label.remove();existing.label=null;}existing.amount=h.amount;const a=existing.main;if(a){const time=Number(a.currentTime)||0,duration=existing.life;if(fixed(p))a.currentTime=Math.min(time,duration*timing(p).enter);else if(time>duration*.25){const next=Math.min(5000,existing.baseLife*2,Math.max(duration,time+existing.baseLife*.55));if(next>duration){a.effect.updateTiming({duration:next});a.currentTime=time/duration*next;existing.life=next;}}}if(!p.reducedMotion&&!busy){existing.pulse?.cancel();existing.pulse=existing.nodes.cluster.animate([{scale:".97"},{scale:"1"}],{duration:130,easing:EASE_IN});}shown++;return true;}remove(existing);}
  const victims=new Set();
  const remaining=()=>active.filter(a=>!victims.has(a));
  // Reserve a slot for the next major hit in Dynamic mode. A smaller hit
  // cannot evict a stronger one merely because the display is full.
  const limit=!fixed(p)&&tier<3?Math.max(2,p.maxVisible-1):p.maxVisible;
  while(remaining().length>=limit){
   const victim=remaining().filter(a=>canDisplace(tier,h.amount,a,now)||
    stack&&(a.tier<3||now-a.born>=480)||h.crit&&!a.crit&&a.tier===tier&&tier<3)
    .sort((a,b)=>stack?a.born-b.born:victimOrder(a,b))[0];
   if(!victim){suppressed++;return false;}victims.add(victim);
  }
  // A new stronger major hit supersedes the current major hit of its kind.
  // Keep the old one until placement of the new hit has actually succeeded.
  let replacement=null;
  if(!fixed(p)&&tier>=3){
   const leader=remaining().filter(a=>!a.retiring&&a.kind===kind&&a.tier>=3).sort((a,b)=>b.tier-a.tier||b.amount-a.amount||b.born-a.born)[0];
   if(leader&&canDisplace(tier,h.amount,leader,now))replacement=leader;
  }
  const color=h.kind==="heal"?"#8ce0b6":h.kind==="incoming"?"#ff9292":h.crit?p.criticalColor:tier>=3?p.heavyColor:tier===2?p.strongColor:p.normalColor;
  const motion=p.reducedMotion||fixed(p)?"Still":tier>=3?p.heavyMotion:p.motion;
  const col=seq++%5,dir=col-2,side=p.layout==="Left Wing"?-1:p.layout==="Right Wing"?1:p.layout==="Dual Wing"?(h.kind==="heal"?1:col%2===0?-1:1):0;
  let x=w*(.5+side*.25)+dir*w*.075,y=hh*(.64+(col%3)*.065);
  if(p.layout==="Vertical Lane"){x=w*.74;y=hh*.76;}
  if(p.layout==="Wide Scatter")x=w*(.5+dir*.17);
  x=w*.5+(x-w*.5)*p.regionWidth/100;y=hh*.5+(y-hh*.5)*p.regionHeight/100;
  const travel=Math.min(hh*.31,86*p.distance/100),gap=stack?stackGap(p):Math.max(3,p.gap*.65);
  if(!fixed(p)&&(h.kind==="heal"||h.kind==="incoming")&&(p.healing||p.incoming)){x=w*(h.kind==="heal"?.78:.22);}
  const request={w,h:hh,width,height,x,y,motion,dir,travel,distance:p.distance,peak,gap,reduced:p.reducedMotion,overlapMode:p.overlapMode};
  let placement;
  if(fixed(p)){
   const points=[[0,0],[0,0],[0,0]],cx=anchor.x;
   const bottom=hh-footerHeight(p,hh)-5;
   const half=(height*peak+10<=bottom?height:labelHeight)*peak/2;
   const cy=stack?bottom-half:anchor.y;
   const fits=(ww,hhit)=>cx-ww*peak/2>=3&&cx+ww*peak/2<=w-3&&cy-hhit*peak/2>=3&&cy+hhit*peak/2<=hh-3;
   const noArt=!fits(width,height);if(noArt&&!fits(labelWidth,labelHeight)){suppressed++;return false;}
   const fixedWidth=noArt?labelWidth:width,fixedHeight=noArt?labelHeight:height;
   if(p.displayMode==="Fixed — Stack"){
    // Preflight stack overflow before moving anything. Low hits cannot
    // push a protected major hit off the visible region.
    let probe=cy-fixedHeight*peak/2-gap;
    for(const old of [...remaining()].reverse()){
     const oldH=old.height*old.peak*(old.extent||1);
     if(probe-oldH<5){if(old.tier>=3&&now-old.born<480&&!canDisplace(tier,h.amount,old,now)){suppressed++;return false;}
      victims.add(old);continue;}
     probe-=oldH+gap;
    }
    for(const old of victims){evicted++;remove(old);}victims.clear();
    let nextY=cy-fixedHeight*peak/2-gap;
    const rows=[...active].reverse();
    // Move as one column. A small starting offset keeps the new row clear
    // even when consecutive hits arrive during the last slide.
    const duration=p.transition==="Smooth"?185:105;
    for(const old of rows){
     const k=old.extent||1,oldH=old.height*old.peak*k,oldY=nextY-oldH/2;
     const delta=old.y-oldY;
     old.slide?.cancel();old.el.style.top=oldY+"px";old.y=oldY;
     if(!p.reducedMotion&&!extreme&&Math.abs(delta)>.5){
      const start=clamp(delta,-gap,Math.min(gap+14,32));
      old.slide=old.el.animate([{translate:"0 "+start+"px"},{translate:"0 0px"}],{duration,easing:"cubic-bezier(.22,.72,.2,1)"});
     }
     old.rect=sweptRect(old.x,oldY,old.width*k,old.height*k,points,old.peak);nextY=oldY-oldH/2-gap;
    }
   }else{clear();victims.clear();}
   placement={x:cx,y:cy,points,noArt,rect:sweptRect(cx,cy,fixedWidth,fixedHeight,points,peak)};
  }else{
   placement=choosePlacement(request,remaining().map(a=>a.rect));
   if(!placement&&art){placement=choosePlacement({...request,width:labelWidth,height:labelHeight},remaining().map(a=>a.rect));if(placement)placement.noArt=true;}
  }
  // Compact stationary fallback preserves the selected overlap policy.
  if(!placement&&!fixed(p)){
   const compactScale=tier>=3?.88:.80;
   const compact={...request,width:labelWidth*compactScale+16,height:labelHeight*compactScale+12,travel:0,distance:0,reduced:true,gap};
   const attempt=choosePlacement(compact,remaining().map(a=>a.rect));
   if(attempt)placement={...attempt,noArt:true,compactScale};
   if(!placement){
    const candidates=remaining().filter(a=>canDisplace(tier,h.amount,a,now)).sort(victimOrder);
    // Try a bounded set of weakest labels, cumulatively, so one large
    // hit can reclaim multiple small lanes without dropping them on failure.
    const trial=new Set();
    for(const victim of candidates.slice(0,4)){
     trial.add(victim);
     const attempt=choosePlacement(compact,remaining().filter(a=>!trial.has(a)).map(a=>a.rect));
     if(attempt){for(const old of trial)victims.add(old);placement={...attempt,noArt:true,compactScale};break;}
    }
   }
  }
  if(!placement){suppressed++;return false;}
  for(const old of victims){evicted++;remove(old);}
  if(replacement&&active.includes(replacement)){
   evicted++;
   if(active.length<p.maxVisible&&!collision(placement.rect,replacement.rect,gap,overlapModes[0]))retire(replacement,p);
   else remove(replacement);
  }
  if(placement.compactScale){const k=placement.compactScale;size*=k;ic*=k;labelWidth=labelWidth*k+16;labelHeight=labelHeight*k+12;glow=glowGeometry(size,ic,tier,p.glow);}
  const shake=shakeProfile(p,tier,h,pressure,active.length,memoryPressure||globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches===true);
  const room=shakeRoom(placement.rect,fixed(p)?[]:active.map(a=>a.rect),w,gap,p.overlapMode,placement.compactScale?0:shake.amplitude);
  placement.rect=room.rect;
  const nodes=take(),{el,icon,num,suffix,counter,cluster}=nodes;
  el.className="pulse-hit";el.dataset.stack=String(stack);el.dataset.style=p.style;el.dataset.critical=String(!!h.crit);el.dataset.tier=String(tier);el.dataset.total=String(!!h.total||h.multi>0);icon.className="pulse-icon";num.className="pulse-number";suffix.className="pulse-critical";counter.className="pulse-count";cluster.className="pulse-text";
  el.style.cssText="left:"+placement.x+"px;top:"+placement.y+"px;font-size:"+size+"px;color:"+color+";font-family:"+font+";font-weight:"+weight+";font-style:"+(p.italic?"italic":"normal")+";letter-spacing:"+p.spacing+"px;gap:"+p.iconGap+"px;--ic:"+ic+"px;--outline:"+p.outline+"px;--shadow:"+p.shadow+"px;--glow-text:"+(glow.text*(extreme&&tier<3?.5:1)).toFixed(2)+"px;--glow-icon:"+(glow.icon*(extreme&&tier<3?.5:1)).toFixed(2)+"px;--glow-alpha:"+glow.alpha.toFixed(3)+";--effect:"+p.effectIntensity/100+";z-index:"+(tier+1);
  icon.style.cssText="opacity:"+p.iconOpacity/100+";border-radius:"+(p.iconShape==="Circle"?"50%":p.iconShape==="Rounded"?"5px":"0")+";border:"+(p.iconBorder?"1px solid currentColor":"none");
  const url=resolveIcon?.(h.skill,h.name,h.job),img=imageFor(url);icon.title=url?.startsWith("assets/classes/")?"Class icon — skill artwork unavailable":"";if(img){img.alt="";img.onerror=()=>{failedImage(url);if(img.parentNode===icon){img.remove();icon.textContent="✦";icon.title="Skill artwork unavailable";}};icon.append(img);}else{icon.textContent="✦";icon.title="Skill artwork unavailable";}
  num.textContent=number;suffix.textContent=mark;counter.textContent=count;const badges=document.createElement("span");badges.className="pulse-badges";badges.append(counter,suffix);cluster.append(num,badges);
  let fx=null;
  if(artUrl&&art&&!placement.noArt&&(fx=imageFor(artUrl))){fx.className="pulse-fx";fx.alt="";fx.setAttribute("aria-hidden","true");fx.style.width=art.width+"px";fx.style.height=art.height+"px";fx.onerror=()=>{failedImage(artUrl);fx.remove();};cluster.prepend(fx);}
  el.append(...(p.iconSide==="Left"?[icon,cluster]:[cluster,icon]));let label=null;if(details){label=document.createElement("small");label.className="pulse-hit-details";label.textContent=details;label.style.fontSize=detailSize+"px";label.style.color=p.detailColor;label.dataset.style=p.detailStyle;label.dataset.position=p.detailPosition;if(p.detailPosition==="Above")cluster.insertBefore(label,num);else cluster.append(label);}
  if(label)label.style.maxWidth=Math.max(20,labelWidth-ic-p.iconGap)+"px";
  stage.append(el);
  const item={stack:stack?p:null,font,el,nodes,num,mark:suffix,count:counter,label,born:now,tier,amount:h.amount,kind,crit:!!h.crit,accKey:h.accKey,width:placement.noArt?labelWidth:width,height:placement.noArt?labelHeight:height,peak,x:placement.x,y:placement.y,fit,rect:placement.rect,anims:[]};active.push(item);
  const profile=animationProfile(stack?{...p,personalHeight:hh}:p,tier,!!h.crit,pressure,active.length),[,mid,last]=placement.points,life=profile.life,opacity=p.opacity/100,t=timing({...p,fadeIn:profile.enter*100});
  const pos=(v,s=1)=>"translate(calc(-50% + "+v[0]+"px),calc(-50% + "+v[1]+"px)) scale("+s+")";
  if(stack&&!p.reducedMotion&&!extreme&&active.length>1){
   item.slide=el.animate([{translate:"0 14px"},{translate:"0 0px"}],{duration:p.transition==="Smooth"?185:105,easing:"cubic-bezier(.22,.72,.2,1)"});
  }
  const totalLife=life;
  const frames=[{offset:0,opacity:opacity*profile.opacityStart,transform:pos([0,0],p.reducedMotion||p.style==="Precision"?1:h.crit?.76:[1,.96,.9,.84,.78][tier]),easing:EASE_IN},{offset:t.enter,opacity,transform:pos([0,0],peak),easing:EASE_IN},{offset:t.hold,opacity,transform:pos(mid),easing:"ease-in-out"},{offset:t.exit,opacity,transform:pos(mid),easing:EASE_OUT},{offset:1,opacity:0,transform:pos(last,p.reducedMotion?1:.98)}];
  const anim=el.animate(frames,{duration:totalLife,easing:"linear",fill:"both"});item.main=anim;item.life=totalLife;item.baseLife=totalLife;item.anims.push(anim);anim.onfinish=()=>remove(item);anim.oncancel=()=>remove(item);
  if(h.crit&&!p.reducedMotion&&!busy){
   item.anims.push(suffix.animate([{opacity:.55,scale:".88"},{offset:.36,opacity:1,scale:"1.14"},{opacity:1,scale:"1"}],{duration:210,easing:"ease-out"}));
  }
  if(room.amplitude>=.4){
   const amplitude=room.amplitude,frames=recoil(amplitude,tier,seq%2?1:-1);
   // Separate translate animations leave the parent float, stack slide and scale punch intact.
   const opts={duration:Math.min(shake.duration,life*.35),easing:"linear"};
   item.anims.push(icon.animate(frames,opts),cluster.animate(frames,opts));
  }
  shown++;
  if(fx&&!busy&&!memoryPressure&&p.style!=="Precision"&&active.filter(a=>a.el.querySelector(".pulse-burst")).length<2)burst(item,art,p,tier);
  if(fx){const strength=p.effectIntensity/100*(tier>=4?.94:tier===3?.62:.40)*(extreme?.55:busy?.75:1);item.anims.push(fx.animate([{opacity:0,transform:"translate(-50%,-50%) scale(.88)"},{offset:.14,opacity:strength,transform:"translate(-50%,-50%) scale(1)"},{offset:.50,opacity:strength*.72,transform:"translate(-50%,-50%) scale(1)"},{opacity:0,transform:"translate(-50%,-50%) scale(.99)"}],{duration:Math.min(life,tier>=4?1250:980),easing:"ease-out",fill:"both"}));}
  return true;
 }
 return {hit,setLearning:value=>{learning=value;},prepareFont,prewarm,setMemoryPressure,clear,reset,destroy,active:()=>active.length,stats:()=>({shown,suppressed,evicted,active:active.length,pooled:pool.length,measurements:measureCache.size,images:imageCache.size})};
}
// Independent, bounded teammate selection. Never shares personal impact samples or queues.
const partyColors={Gladiator:"#ff9a89",Templar:"#9fc4ff",Assassin:"#c4a6ff",Ranger:"#9de0a6",Sorcerer:"#ffa0a9",Spiritmaster:"#c0a6f5",Cleric:"#f5e6a5",Chanter:"#7ed9cc",Brawler:"#f4b480"};
class PartySamples{
 constructor(limit=48){this.limit=limit;this.samples=[];this.sorted=[];this.last=-Infinity;}
 quantile(q,now){
  if(this.samples.length<4)return Infinity;
  if(!this.sorted.length||this.sorted.length<8&&this.samples.length>=8||now-this.last>=1000){
   this.sorted=this.samples.slice().sort((a,b)=>a-b);this.last=now;
  }
  return this.sorted[Math.floor((this.sorted.length-1)*q)];
 }
 add(amount){this.samples.push(amount);if(this.samples.length>this.limit)this.samples.shift();}
}
// Rank relative to the player's own stream, but do not call an ordinary
// identical tick exceptional simply because every sample has the same value.
function partyTier(amount,stats,now,coldHeavy=350000,coldExceptional=1000000){
 if(stats.samples.length<8)return amount>=coldExceptional?4:amount>=coldHeavy?3:2;
 const median=stats.quantile(.5,now),heavy=Math.max(stats.quantile(.75,now),median*1.25),exceptional=Math.max(stats.quantile(.95,now),heavy*1.15,median*1.7);
 return amount>=exceptional?4:amount>=heavy?3:2;
}
class PartyHighlights{
 constructor(){this.clear();}
 clear(){this.players=new Map();this.active=[];this.lastAt=null;this.recent=[];this.totals=new SkillTotals();this.learningTotals=new SkillTotals();}
 clearDisplay(){this.active=[];this.totals.clear();this.recent=[];}
 offer(h,p,now=Date.now(),pressure=false){
  if(p.partyMode==="Off"||!h?.party||!valid(h)||!Number.isSafeInteger(h.actor)||!h.actorName||h.abyss||h.pvp||h.kind!=="damage"||!freshHit(h,now))return null;
  if(this.lastAt!==null&&now-this.lastAt>90000)this.clear();
  else if(this.lastAt!==null&&now-this.lastAt>12000){this.clearDisplay();this.learningTotals.clear();}this.lastAt=now;
  this.active=this.active.filter(x=>x.until>now);
  if(pressure&&this.active.length>1)this.active=this.active.sort((a,b)=>b.tier-a.tier||b.amount-a.amount).slice(0,1);
  this.recent=this.recent.filter(t=>now-t<1000);if(this.recent.length<64)this.recent.push(now);
  const key=h.actor+":"+h.actorName;let state=this.players.get(key);
  // Twelve bounded profiles cover a ten-player force with headroom. Refresh LRU on each eligible hit.
  if(!state){if(this.players.size>=12)this.players.delete(this.players.keys().next().value);const direct=new PartySamples();state={samples:direct.samples,lanes:new Map([["direct",direct]]),totals:new Map(),skills:new Map(),last:-Infinity};}else this.players.delete(key);
  this.players.set(key,state);
  const lane=damageLane(h);let stats=state.lanes.get(lane);if(!stats){stats=new PartySamples();state.lanes.set(lane,stats);}
  let totalStats=state.totals.get(lane);if(!totalStats){totalStats=new PartySamples();state.totals.set(lane,totalStats);}
  const skillKey=JSON.stringify([h.skill,lane]);let skill=state.skills.get(skillKey);
  if(!skill){if(state.skills.size>=24)state.skills.delete(state.skills.keys().next().value);skill=new PartySamples(16);state.skills.set(skillKey,skill);}
  const busy=pressure||this.recent.length>=18,rare=p.partyMode==="Rare",frequent=p.partyMode==="Frequent";
  const starved=!rare&&now-state.last>2000;
  const q=rare?(busy?.98:.96):starved?.35:frequent?(busy?.50:.40):(busy?.65:.55);
  const threshold=Math.min(stats.quantile(q,now),skill.quantile(q,now));
  const median=stats.quantile(.5,now),absolute=h.amount;
  const tier=partyTier(absolute,stats,now);
  const floor=stats.samples.length>=16&&Number.isFinite(median)?Math.max(1,median*(rare?1.2:frequent?.35:.5)):frequent?5000:rare?75000:12000;
  const coldFloor=frequent?12000:rare?500000:30000;
  const coldSkill=!rare&&skill.samples.length<4&&absolute>=coldFloor;
  const totalFloor=totalStats.samples.length>=4?
   Math.max(floor,totalStats.quantile(rare?.9:frequent?.4:.55,now)):
   Number.isFinite(threshold)?Math.max(floor,threshold*(rare?4:frequent?2:3)):rare?75000:frequent?20000:45000;
  // Sample every delivered eligible event before selection and independently
  // sample non-overlapping aggregate observations, even for a displayed hit.
  stats.add(absolute);skill.add(absolute);
  const learnedTotal=this.learningTotals.observe(h,now,0);
  // Classify against the preceding history, then learn this aggregate.
  const totalTierFor=amount=>partyTier(amount,totalStats,now,
   Number.isFinite(median)?Math.max(1,median*5):350000,
   Number.isFinite(median)?Math.max(1,median*9):1000000);
  const direct=(!h.dot||tier>=3)&&absolute>=floor&&(coldSkill||(Number.isFinite(threshold)?absolute>=threshold||tier>=3:absolute>=coldFloor))&&(!rare||tier>=3);
  let row=null;
  if(direct){row=this.show(h,key,state,p,now,pressure,busy,tier);if(row)this.totals.discard(h);}
  if(!row){
   // Continue a displayed same-skill aggregate in place without replaying
   // its previous damage or opening a new animation for each tick.
   const existing=this.active.find(x=>x.key===key&&x.total&&this.totals.key(x)===this.totals.key(h));
   const stamp=Number.isFinite(h.capturedAt)?h.capturedAt:now;
   const newer=Number.isSafeInteger(h.seq)&&Number.isSafeInteger(existing?.seq)?h.seq>existing.seq:h.at>existing?.at;
   if(existing&&newer&&stamp>=existing.totalEnd&&stamp-existing.totalStart<=(h.dot||h.summon?3200:1200)&&!pressure){
    const amount=existing.amount+h.amount,count=existing.count+1+Math.max(0,h.multi||0);
    const updated={...existing,amount,count,at:h.at,seq:h.seq,totalEnd:stamp,totalMs:stamp-existing.totalStart,crit:existing.crit||h.crit,tier:Math.max(existing.tier,totalTierFor(amount)),rank:amount,updated:true};
    this.active[this.active.indexOf(existing)]=updated;this.totals.discard(h);row=updated;
   }
  }
  if(!row){
   // A bounded bucket remains useful under load; the renderer, not learning,
   // is throttled. No previously emitted damage is added to later totals.
   const total=this.totals.observe(h,now,totalFloor);
   if(total){const totalTier=totalTierFor(total.amount);if(!rare||totalTier>=3){row=this.show(total,key,state,p,now,pressure,busy,totalTier);if(row)this.totals.discard(h);}}
  }
  if(learnedTotal){totalStats.add(learnedTotal.amount);this.learningTotals.discard(h);}
  return row;
 }
 show(h,key,state,p,now,pressure,busy,tier){
  if(pressure&&tier<3)return null;
  const absolute=h.amount,rare=p.partyMode==="Rare",frequent=p.partyMode==="Frequent";
  const strict=pressure||rare,cooldown=pressure?1800:rare?2200:frequent?(busy?300:250):(busy?400:350);
  const dwell=frequent?320:450;
  const existing=this.active.find(x=>x.key===key);
  const cap=strict?1:2;
  if(existing){
   const age=now-existing.shownAt;
   const rotate=!strict&&age>=dwell&&tier===existing.tier&&(tier===2||age>=existing.until-existing.shownAt-300);
   // Ordinary highlights rotate between successive skills, even when their
   // damage is smaller. Preserve major hits and avoid unreadable rapid churn.
   if(tier<existing.tier||(!rotate&&tier===existing.tier&&absolute<=existing.amount))return null;
   if(!rotate&&tier<=existing.tier&&now-state.last<cooldown&&absolute<=existing.amount*1.25)return null;
  }else if(now-state.last<cooldown)return null;
  let candidates=this.active.filter(x=>x!==existing);
  if(candidates.length>=cap){
   const ranked=candidates.slice().sort((a,b)=>a.tier-b.tier||a.amount-b.amount);
   let victim;
   // After the minimum reading time, rotate the oldest ordinary row. This
   // avoids locking both slots to the two highest-DPS teammates.
   if(!strict)victim=candidates.filter(x=>x.tier===tier&&now-x.shownAt>=(tier===2?dwell:1200)&&(tier===2||now-state.last>=1000)).sort((a,b)=>a.shownAt-b.shownAt)[0];
   if(!victim&&!strict&&now-state.last>2000&&ranked.length>1&&now-ranked[0].shownAt>=1000)victim=ranked[0];
   if(!victim){
    const weakest=ranked[0];
    if(tier<weakest.tier||tier===weakest.tier&&(absolute<=weakest.amount||!strict&&tier===2&&now-weakest.shownAt<(frequent?180:250)))return null;
    victim=weakest;
   }
   candidates=candidates.filter(x=>x!==victim);
  }
  this.active=candidates.sort((a,b)=>b.tier-a.tier||b.amount-a.amount).slice(0,cap-1);
  const row={...h,key,rank:absolute,tier,shownAt:now,until:now+(tier===4?2800:tier===3?2100:h.total?1700:1250)};
  state.last=now;this.active.push(row);return row;
 }
}
function partyRenderer(container,resolveIcon){
 const model=new PartyHighlights(),nodes=new Map();let timer=0;
 function remove(key){const node=nodes.get(key);node?.remove();nodes.delete(key);}
 function clear(){clearTimeout(timer);timer=0;for(const key of nodes.keys())remove(key);model.clear();}
 function schedule(){clearTimeout(timer);if(!model.active.length)return;timer=setTimeout(()=>{const now=Date.now();model.active=model.active.filter(x=>x.until>now);for(const key of nodes.keys())if(!model.active.some(x=>x.key===key))remove(key);schedule();},Math.max(1,Math.min(...model.active.map(x=>x.until))-Date.now()));}
 function clearDisplay(){clearTimeout(timer);timer=0;for(const key of nodes.keys())remove(key);model.clearDisplay();}
 function configure(p){container.hidden=p.partyMode==="Off";if(!container.classList.contains("party-independent"))container.parentElement.dataset.party=p.partyMode==="Off"?"off":"right";container.style.setProperty("--party-scale",p.partyScale/100);container.style.setProperty("--party-opacity",p.partyOpacity/100);}
 function hit(h,p,pressure=false){
  const row=model.offer(h,p,Date.now(),pressure);
  for(const key of nodes.keys())if(!model.active.some(x=>x.key===key))remove(key);
  if(!row)return false;
  const existing=nodes.get(row.key);
  if(row.updated&&existing){
   const number=existing.querySelector("strong"),count=existing.querySelector(".party-hit-count"),badges=existing.querySelector(".pulse-badges");
   if(number){number.textContent=amountText(row.amount,{...p,format:p.partyFormat});if(p.partyColorTheme==="Custom")number.style.color=row.crit?p.partyCriticalColor:p.partyNormalColor;}
   if(count)count.textContent="×"+row.count;
   if(row.crit&&badges&&!badges.querySelector(".party-crit")){const crit=document.createElement("small");crit.className="party-crit";crit.textContent="CRIT";badges.append(crit);}
   existing.dataset.tier=String(row.tier);schedule();return true;
  }
  if(existing)remove(row.key);
  const el=document.createElement("div"),data=document.createElement("div"),label=document.createElement("small"),number=document.createElement("strong");
  const className=CombatIcons.displayClass(row.job);
  el.className="party-pulse-hit";el.style.color=Object.hasOwn(partyColors,className)?partyColors[className]:"#d9e3f4";
  const url=resolveIcon?.(row.skill,row.name,row.job);const slot=document.createElement("span");slot.className="party-icon";slot.textContent="✦";slot.title="Skill artwork unavailable";if(url){const icon=document.createElement("img");icon.alt="";icon.onerror=()=>{slot.replaceChildren();slot.textContent="✦";slot.title="Skill artwork unavailable";};slot.replaceChildren(icon);slot.title=url.startsWith("assets/classes/")?"Class icon — skill artwork unavailable":"";icon.src=url;}el.append(slot);
  label.className="party-player";label.textContent=row.actorName;label.title=row.actorName+(className?" · "+className:"");number.textContent=amountText(row.amount,{...p,format:p.partyFormat});number.style.fontFamily=fonts[p.partyFont]||fonts["Google Sans"];number.style.fontWeight=String(fontWeightFor(p.partyFont));if(p.partyColorTheme==="Custom")number.style.color=row.crit?p.partyCriticalColor:p.partyNormalColor;
  const skill=document.createElement("small");skill.className="party-skill";skill.textContent=typeof row.name==="string"&&row.name.trim()?row.name:"Skill "+row.skill;skill.title=skill.textContent;const skillLine=document.createElement("div");skillLine.className="party-skill-line";skillLine.append(skill);const amountLine=document.createElement("div");amountLine.className="party-amount-line";const badges=document.createElement("span");badges.className="pulse-badges";amountLine.append(number,badges);data.append(label,amountLine,skillLine);el.dataset.tier=String(row.tier);
  if((row.total?row.count:(row.multi||0)+1)>1){
   const count=document.createElement("small");count.className="party-hit-count";
   count.textContent="×"+(row.total?row.count:row.multi+1);
   count.title="Combined observed damage, not a single hit";el.dataset.total="true";badges.append(count);
  }
  if(row.crit){const crit=document.createElement("small");crit.className="party-crit";crit.textContent="CRIT";badges.append(crit);}
  el.append(data);container.append(el);nodes.set(row.key,el);
  const reduced=p.reducedMotion||globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;const alpha=p.partyOpacity/100;
  if(!reduced&&typeof el.animate==="function"){
   const motion=pressure?"Fade":p.partyMotion, start=motion==="Rise"?"translateY(12px)":motion==="Impact"?"scale(.8)":motion==="Spotlight"?"scale(.92)":"none";
   const duration=row.until-Date.now();el.animate([{opacity:0,transform:start},{offset:.1,opacity:alpha,transform:"none"},{offset:.85,opacity:alpha,transform:"none"},{opacity:0,transform:"none"}],{duration:Math.max(200,duration),fill:"both",easing:"ease-out"});
   const impulse=shakeProfile({...p,impactShake:"Adaptive",shakeStrength:p.partyShake,scale:p.partyScale},row.tier,{crit:true,dot:row.dot&&!row.total});
   const strength=Math.min(10,impulse.amplitude*(row.total?.35:.68));
   if(strength&&!pressure)el.animate(recoil(strength,row.tier,-1),{duration:impulse.duration});
  }else el.style.opacity=String(alpha);
  schedule();return true;
 }
 return {hit,clear,clearDisplay,configure,model};
}

const api={setPartyEnabled,setPartyFrequency,selectPartyLook,anchorPercent,rateDisplay,combatFlow,stackGap,restorePreferences,colorThemes,hitFilters,setColorTheme,filterMode,setFilterMode,resetChannel,visibleCapacity,emphasisCriticalSize,fontWeightFor,fontFaces,SkillTotals,PartyHighlights,partyRenderer,visualCacheLimits,previewWakeDelay,canDisplace,skipMinor,shakeModes,shakeProfile,shakeRoom,featuredPresets,selectLook,simplifyLook,animationProfile,StreamQueue,freshHit,STREAM_MAX_AGE,STREAM_MAX_DELAY,base,presets,motions,effects,layouts,fonts,tiers,iconModes,iconSize,overlapModes,collision,durationModes,effectModes,glowGeometry,displayModes,fixed,groupMode,cleanCustom,fixedAnchor,normalize,preset,amountText,hitDetails,desiredDetailSize,Impact,PersonalLearning,learnedTier,learningEligible,HitBuffer,accepted,timing,effectAssets,effectUrl,effectGeometry,overlaps,trajectory,sweptRect,choosePlacement,renderer};
if(typeof module!=="undefined")module.exports=api;else root.CombatPulse=api;
})(globalThis);


