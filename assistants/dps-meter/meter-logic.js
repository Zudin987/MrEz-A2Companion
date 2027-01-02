const MeterLogic=(()=>{
 const jobs={templar:"#58b8f5",gladiator:"#e9a34d",assassin:"#6acb75",ranger:"#32c7a6",sorcerer:"#ac72f4",elementalist:"#d56bcb",cleric:"#e4ca68",chanter:"#57c8df",fighter:"#e66b79"};
 const aliases={swordman:"gladiator",swordsman:"gladiator",guardian:"templar",spiritmaster:"elementalist",brawler:"fighter",mage:"sorcerer",healer:"cleric",warrior:"gladiator",scout:"assassin"};
 function job(v){const key=String(v||"").toLowerCase().replace(/[^a-z]/g,"");return aliases[key]||key;}
 const iconPalette=/* ICON_PALETTE */ null;
 function displayJob(v){const key=job(v);return key==="fighter"?"Brawler":key==="elementalist"?"Spiritmaster":key&&Object.hasOwn(jobs,key)?key[0].toUpperCase()+key.slice(1):"";}
 function color(v){return iconPalette?.[job(v)]||jobs[job(v)]||"#a5afbf";}
 function fmt(n){if(!Number.isFinite(n))return "—";return n>=1e15?(n/1e15).toFixed(2)+"Q":n>=1e12?(n/1e12).toFixed(2)+"T":n>=1e9?(n/1e9).toFixed(2)+"B":n>=1e6?(n/1e6).toFixed(2)+"M":n>=1e3?(n/1e3).toFixed(n>=1e5?0:1)+"K":String(Math.round(n));}
 const visualSpecs={"meterStyle":["standard","standard combat vivid obsidian arcane crystal broadcast"],"barShape":["original","original soft rounded bevel angle capsule"],"barFill":["original","original solid gradient outline gloss metal glass stripe segment energy minimal pulse satin ink light-glass brush-stroke cut-crystal deep-gem velvet frosted liquid holographic carbon"],"ownHighlight":["original","original border bright name off glow edge tint number class badge underline spotlight card"],"gradientDirection":["horizontal","horizontal reverse vertical diagonal"],"barColorMode":["class","class muted vivid dark contrast single custom"],"barBrightness":[100,50,180],"barSaturation":[100,0,200],"barContrast":[100,50,180],"barIntensity":[100,20,150],"barTexture":[40,0,100],"barSheen":[30,0,100],"barBorder":[0,0,3],"barRadius":[-1,-1,16],"barEdge":["off","off line glow fire water light precision fade crystal lightning divine frost shadow aether spark"],"customGradient":[false],"gradientStart":["#171d26"],"gradientEnd":["#6ca7d4"],"singleColor":["#76a9df"],"fontFamily":["default","default inter manrope segoe arial bahnschrift trebuchet georgia verdana tahoma consolas"],"numberFont":["default","default inter manrope segoe arial bahnschrift trebuchet georgia verdana tahoma consolas"],"fontWeight":["original","original normal medium semibold bold"],"numberWeight":["original","original normal medium semibold bold"],"nameSize":[100,80,125],"numberSize":[100,80,125],"smallSize":[100,80,125],"headerSize":[100,80,125],"letterSpacing":[0,-5,15],"textShadow":["off","off soft strong outline"],"textContrast":[100,80,125],"iconStyle":["original","original mono clean hidden"],"iconSize":[100,70,125],"highlightColor":["#e5c48e"],"highlightStrength":[65,0,100],"highlightAnimation":["off","off pulse rank"],"rowStyle":["original","original flat card layered strip outline edge split relay"],"rowOpacity":[100,0,100],"rowGap":[-1,-1,12],"rowRadius":[-1,-1,16],"rowBorder":[0,0,3],"hoverBrightness":[100,80,140],"deadStyle":["original","original red muted strike badge"],"panelColor":["#1a222d"],"panelTint":[0,0,100],"panelRadius":[-1,-1,18],"panelBorder":[-1,-1,3],"panelBorderColor":["#68778a"],"panelShadow":["original","original off subtle strong"],"accentColor":["#dcc896"],"accentStrength":[100,0,100],"backgroundDarkness":[100,50,150],"lowOpacityProtection":[true],"headerStyle":["original","original minimal framed strong transparent boss fantasy portrait silk relay ledger frost split eclipse forge tide"],"footerStyle":["original","original minimal boxed pills hover"],"color_templar":["#58b8f5"],"color_gladiator":["#e9a34d"],"color_assassin":["#6acb75"],"color_ranger":["#32c7a6"],"color_sorcerer":["#ac72f4"],"color_elementalist":["#d56bcb"],"color_cleric":["#e4ca68"],"color_chanter":["#57c8df"],"color_fighter":["#e66b79"]};
 // Keep the saved Relay color/height keys shared between all inline HP strips.
 const headerSizes=Object.freeze({
  ledger:"medium",frost:"small",fantasy:"large",minimal:"small",relay:"small",
  split:"large",portrait:"medium",silk:"medium",eclipse:"large",forge:"medium",tide:"small"
 });
 function themedHeader(style){return Object.hasOwn(headerSizes,style);}
 function headerPresentation({headerStyle,hpLayout="auto",groupDpsSize="auto"}){
  const themed=themedHeader(headerStyle);
  return {
   strip:hpLayout==="strip"||(hpLayout==="auto"&&themed),
   size:groupDpsSize==="auto"&&themed?headerSizes[headerStyle]:groupDpsSize
  };
 }
 Object.assign(visualSpecs,{groupDpsSize:["auto","auto small medium large"],hpLayout:["auto","auto strip separate"]});
 Object.assign(visualSpecs,{"panelSurfaceOpacity":[-1,-1,100],"relayHeaderOpacity":[-1,-1,100],"relayHpHeight":[18,16,28],"relayHpOpacity":[70,0,100],"relayHpColor":["#a94e56"],"columnSpacing":[-1,-1,10],"cpPresentation":["plain","plain badge labeled marker"],"rateSuffix":[false],"edgeIntensity":[55,0,100],"edgeOpacity":[80,0,100],"gaugeFade":[100,30,100],"customTrack":[false],"trackColor":["#201e1c"],"trackOpacity":[55,0,100],"customTextColors":[false],"nameColor":["#95d0ff"],"ownNameColor":["#f3a5ff"],"dpsColor":["#ffffff"],"cpColor":["#66e9ff"],"shareColor":["#ffe566"],"clockColor":["#aafaff"],"totalColor":["#ffe566"]});
 Object.assign(visualSpecs,{
  classArtwork:["original","original jewel"],
  standbyScene:["auto","auto original celestial crimson astral jade"]
 });
 const standbySpecs={
  standbyFollowOpacity:[true],standbyOpacity:[64,10,100],standbyFollowScale:[true],standbyScale:[100,65,140],
  standbyPhoto:[true],standbyBrightness:[100,25,175],standbyTint:["#24344b"],standbyTintAmount:[0,0,100],
  standbyImageOpacity:[100,0,100],standbyPanel:["#191f29"],standbyRadius:[9,0,24],
  standbyNameFont:visualSpecs.fontFamily,standbyNameSize:[100,75,130],standbyPowerFont:visualSpecs.fontFamily,
  standbyPowerSize:[100,75,130],standbyIcon:[18,12,32],standbyAccent:["#e8cc9c"],
  standbyIdleOpacity:[45,10,100],standbyHoverOpacity:[100,10,100],
  standbyIdentity:[true],standbyEnergy:[true],standbyPerformance:[true]
 };
 const motionSpecs={motionBar:["smooth","off smooth flow shock trail neon segment"],motionRank:["slide","off slide spring fade"],motionNumbers:["instant","instant smooth rolling impact color"],motionEntry:["fade","off fade slide scale"],motionSpeed:[100,25,200],motionIntensity:[30,0,100],motionRankFlash:[true],motionBurst:[false],motionFirst:[false],motionLife:[true],motionBoss:[true],motionBest:[false],motionProtect:[true]};
 Object.assign(visualSpecs,standbySpecs,motionSpecs);
 const motionPresets={
  classic:{animation:"instant",motionBar:"off",motionRank:"off",motionNumbers:"instant",motionEntry:"off",motionIntensity:0,motionRankFlash:false,motionLife:false,motionBoss:false},
  premium:{animation:"smooth"},
  competitive:{animation:"smooth",motionBar:"trail",motionRank:"spring",motionNumbers:"color",motionEntry:"slide",motionSpeed:125,motionIntensity:45,motionBurst:true,motionFirst:true,motionBest:true},
  ether:{animation:"smooth",motionBar:"flow",motionRank:"slide",motionNumbers:"smooth",motionEntry:"fade",motionIntensity:60,motionBurst:true},
  neon:{animation:"smooth",motionBar:"neon",motionNumbers:"color",motionEntry:"scale",motionIntensity:70,motionFirst:true},
  overdrive:{animation:"smooth",motionBar:"shock",motionRank:"spring",motionNumbers:"rolling",motionEntry:"slide",motionSpeed:150,motionIntensity:90,motionBurst:true,motionFirst:true,motionBest:true}
 };
 function motionPreset(key){if(!Object.hasOwn(motionPresets,key))return null;const out={...Object.fromEntries(Object.entries(motionSpecs).map(([k,[v]])=>[k,v])),...motionPresets[key]};return {...out,motion:out.animation!=="instant"};}
 function motionAllowed(p,v,hidden=false){return !hidden&&v?.memoryPressure!==true&&p.animation!=="instant"&&p.motion!==false&&(!p.motionProtect||(!(Number.isFinite(v?.fps)&&v.fps>0&&v.fps<30)&&v?.captureScope!=="nearby"&&Number(v?.mapId)!==20));}
 // Basic fill interpolation is cheap; nearby capture and the FPS guard still disable heavier effects.
 function basicMotionAllowed(p,v,hidden=false){return !hidden&&!!v&&!v.retained&&!v.idle&&!v.ended&&!v.outcome&&v.memoryPressure!==true&&p.animation!=="instant"&&p.motion!==false;}
 function fillMotionAllowed(p,v,hidden=false){return basicMotionAllowed(p,v,hidden)&&p.motionBar!=="off";}
 function rankMotionAllowed(p,v,hidden=false){return basicMotionAllowed(p,v,hidden)&&p.motionRank!=="off";}
 function motionDuration(base,p){return Math.round(base*100/Math.max(25,Math.min(200,Number(p.motionSpeed)||100)));}
 Object.assign(visualSpecs,{
  materialDepth:[55,0,100],edgeWidth:[-1,-1,48],edgeSpeed:[100,0,200],
  edgeTint:["auto","auto material class custom"],edgeColor:["#ffe0a6"],
  edgeParticles:[60,0,100],effectBalance:[true],effectSync:[true],
  auraTheme:["off","off dragon divine thunder void frost astral phoenix jade tide sakura slipstream"],
  auraIntensity:[82,0,100],auraSpeed:[100,0,200],
  auraPlateStyle:["silk","silk signature precision edge frost"],
  auraPlateOpacity:[50,0,100],auraPlateMotion:["subtle","off subtle enhanced"],
  auraPlateTint:["theme","theme neutral custom"],auraPlateColor:["#e8cc9c"],
  auraPlate:[true],auraTexture:[true],auraFrame:[true],auraParticles:[true]
 });
 const appearanceDefaults={...Object.fromEntries(Object.entries(visualSpecs).map(([key,[value]])=>[key,value])),
 meterStyle:"standard",barShape:"original",barBasis:"share",percentBasis:"share",barDirection:"left",barOpacity:-1,rowHeight:0,barFill:"original",numberFormat:"original",ownHighlight:"original",animation:"smooth",showHeader:true,showColumnLabels:true,showPerformance:true,compact:true,motion:true};
 const appearanceKeys=[...Object.keys(appearanceDefaults),"opacity","overall","scale"];
 const enums={meterStyle:["standard","combat"],barShape:["original","soft","rounded"],barBasis:["share","leader"],percentBasis:["share","leader"],barDirection:["left","right"],barFill:["original","solid","gradient","outline"],numberFormat:["original","full","compact","millions"],ownHighlight:["original","border","bright","name","off"],animation:["legacy","instant","smooth","slow","gentle"]};
 function appearance(input={}){const out={};for(const k of appearanceKeys){const v=input[k],spec=visualSpecs[k];if(spec){const d=spec[0];if(typeof d==="number"){if(Number.isFinite(v))out[k]=Math.round(Math.max(spec[1],Math.min(spec[2],v)));}else if(typeof d==="boolean"){if(typeof v==="boolean")out[k]=v;}else if(d.startsWith("#")){if(typeof v==="string"&&/^#[0-9a-f]{6}$/i.test(v))out[k]=v.toLowerCase();}else if(spec[1].split(" ").includes(v))out[k]=v;continue;}if(enums[k]){if(enums[k].includes(v))out[k]=k==="animation"?(v==="legacy"?(input.motion===false?"instant":"smooth"):v==="slow"?"smooth":v):k==="numberFormat"&&v==="compact"?"original":v;}else if(["showHeader","showColumnLabels","showPerformance","compact","motion"].includes(k)){if(typeof v==="boolean")out[k]=v;}else if(Number.isFinite(v)){const ranges={barOpacity:[-1,100],rowHeight:[20,36],opacity:[10,100],overall:[20,100],scale:[65,140]};const [min,max]=ranges[k];out[k]=k==="rowHeight"&&v===0?0:Math.round(Math.max(min,Math.min(max,v)));}}return out;}
 function completeLook(input){
  const safe=appearance(input);
  if(!Object.keys(safe).length)return null;
  if(safe.showHeader===false)safe.showColumnLabels??=false;
  safe.animation??=safe.motion===false?"instant":"smooth";
  safe.motion=safe.animation!=="instant";
  return {...appearanceDefaults,opacity:64,overall:100,scale:110,...safe};
 }
 // Explicit opt-in list: new keys never become cosmetic just by being added to defaults.
 const cosmeticKeys=Object.freeze("meterStyle barShape barFill ownHighlight auraTheme auraIntensity auraSpeed auraPlate auraPlateStyle auraPlateOpacity auraPlateMotion auraPlateTint auraPlateColor auraTexture auraFrame auraParticles gradientDirection barColorMode barBrightness barSaturation barContrast barIntensity barTexture barSheen barBorder barRadius barEdge edgeIntensity edgeOpacity materialDepth edgeWidth edgeSpeed edgeTint edgeColor edgeParticles effectBalance effectSync customGradient gradientStart gradientEnd singleColor fontFamily numberFont fontWeight numberWeight nameSize numberSize smallSize headerSize letterSpacing textShadow textContrast iconSize highlightColor highlightStrength highlightAnimation rowStyle rowOpacity rowGap rowRadius rowBorder hoverBrightness deadStyle panelColor panelTint panelRadius panelBorder panelBorderColor panelShadow accentColor accentStrength backgroundDarkness lowOpacityProtection headerStyle groupDpsSize hpLayout footerStyle color_templar color_gladiator color_assassin color_ranger color_sorcerer color_elementalist color_cleric color_chanter color_fighter barDirection barOpacity rowHeight numberFormat animation compact motion motionBar motionRank motionNumbers motionEntry motionSpeed motionIntensity motionRankFlash motionBurst motionFirst motionLife motionBoss motionBest motionProtect panelSurfaceOpacity relayHeaderOpacity relayHpHeight relayHpOpacity relayHpColor columnSpacing cpPresentation rateSuffix gaugeFade customTrack trackColor trackOpacity customTextColors nameColor ownNameColor dpsColor cpColor shareColor clockColor totalColor".split(" "));
 function cosmeticPatch(input){const clean=appearance(input);return Object.fromEntries(cosmeticKeys.filter(k=>Object.hasOwn(clean,k)).map(k=>[k,clean[k]]));}
 const standbyCosmeticKeys=Object.freeze("standbyBrightness standbyTint standbyTintAmount standbyImageOpacity standbyPanel standbyRadius standbyNameFont standbyNameSize standbyPowerFont standbyPowerSize standbyIcon standbyAccent".split(" "));
 function activityPatch(input,scope,full=false){const clean=appearance(input||{});if(full)return clean;const keys=scope==="standby"?standbyCosmeticKeys:cosmeticKeys;return Object.fromEntries(keys.filter(k=>Object.hasOwn(clean,k)).map(k=>[k,clean[k]]));}
 // Built-in looks own only the bar-length convention, not the share label or capture policy.
 function builtinPatch(input,scope,full=false){const clean=activityPatch(input,scope,full);return input&&scope!=="standby"?{...clean,barBasis:"leader",...(input.headerStyle==="relay"&&input.rowStyle==="relay"?{showColumnLabels:input.showColumnLabels!==false,iconStyle:appearance(input).iconStyle||"clean"}: {})}:clean;}
 function activityLook(base,input,scope,full=false){return input?{...base,...activityPatch(input,scope,full)}:base;}
 function legacyActivityFull(saved,scope){return !!saved?.contentThemes?.[scope]&&(saved?.contentThemeFull==null||saved.contentThemeFull[scope]===true);}
 function visualColor(j,s,endpoint){const mode=endpoint?"class":s.barColorMode;let hex=endpoint??(mode==="single"?s.singleColor:mode==="custom"?s["color_"+job(j)]||color(j):color(j));if(!/^#[0-9a-f]{6}$/i.test(hex))hex="#a5afbf";const [b,a,c]=({muted:[.85,.6,1],vivid:[1.12,1.2,1.1],dark:[.72,1.05,1],contrast:[1.18,1.12,1.22]})[mode]||[1,1,1];const br=s.barBrightness*b/100,sat=s.barSaturation*a/100,ct=s.barContrast*c/100;if(br===1&&sat===1&&ct===1)return hex;const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)),g=.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];return "#"+rgb.map(n=>Math.round(Math.max(0,Math.min(255,((g+(n-g)*sat)*br-128)*ct+128))).toString(16).padStart(2,"0")).join("");}
 function ratio(row,metric,leader,basis){if(basis==="leader")return leader>0&&Number.isFinite(row[metric])?Math.max(0,Math.min(1,row[metric]/leader)):0;return Number.isFinite(row.share)?Math.max(0,Math.min(1,row.share/100)):0;}
 function percentage(row,metric,leader,basis){return basis==="leader"?(leader>0&&Number.isFinite(row[metric])?(ratio(row,metric,leader,basis)*100).toFixed(1)+"%":"—"):Number.isFinite(row.share)?row.share.toFixed(1)+"%":"—";}
 function format(n,mode){if(!Number.isFinite(n))return "—";if(mode==="full")return Math.round(n).toLocaleString("en-US");if(mode==="millions"&&n>=1e3&&n<1e9)return (n/1e6).toFixed(2)+"M";if(mode==="compact"&&n>=1e3&&n<1e6)return (n/1e3).toFixed(1)+"K";return fmt(n);}
 function numberLabel(n,mode,rate=false){const value=format(n,mode);return Number.isFinite(n)&&rate?value+"/s":value;}
 function compactPower(n){return Number.isFinite(n)&&n>0?(n>=1e6?(n/1e6).toFixed(1)+"M":(n/1000).toFixed(1)+"K"):"";}
 function elapsed(ms){const sec=Math.floor(Math.max(0,ms||0)/1000);return String(Math.floor(sec/60)).padStart(2,"0")+":"+String(sec%60).padStart(2,"0");}
 function rows(view){return Array.isArray(view?.rows)?view.rows.slice(0,view.captureScope==="nearby"?32:20).filter(r=>Number.isFinite(r.damage)&&r.damage>=0):[];}
 function archive(history,view){if(!view?.id||!rows(view).length)return history;const next=[view,...history.filter(x=>x.id!==view.id)].slice(0,30);while(next.length>1&&JSON.stringify(next).length>225000)next.pop();return next;}
 const performanceWindows={30:"30 s",60:"1 min",300:"5 min",600:"10 min"};
 function performanceWindow(value){const seconds=Number(value);return Object.hasOwn(performanceWindows,seconds)?seconds:600;}
 function performanceLabel(value){return performanceWindows[performanceWindow(value)];}
 function rollingPerformance(view,value){
  const seconds=performanceWindow(value);
  const rolling=view?.rollingPerformance;
  return seconds===600?(rolling??{}):(rolling?.windows?.[seconds]??{});
 }
 function visibleColumns(width,prefs){
  return {
   damage:prefs.showDamage===true&&width>=470&&prefs.metric!=="damage",
  };
 }
 function demo(alternate=false){
  const names=["Krynel","Sielva","Ravien","Elyth","Calion","Nephra","Vareth","Luniel"];
  const classes=["templar","sorcerer","gladiator","cleric","assassin","ranger","elementalist","chanter"];
  const average=alternate?[8.91,9.53,7.16,5.76,3.69,3.27,1.77,1.65]:[9.58,8.68,6.14,5.23,3.98,2.50,1.99,1.49];
  const elapsed=alternate?286000:272000;
  const sum=average.reduce((a,b)=>a+b,0);
  const rows=names.map((name,i)=>{
   const dps=average[i]*1e6,currentDps=Math.round(dps*(1.25-i*.06));
   return {id:i+1,name,job:classes[i],cp:(323-i*3)*1000,dps,currentDps,damage:Math.round(dps*elapsed/1000),share:average[i]/sum*100,own:i===3,deaths:i===5?1:0,skills:[]};
  });
  return {id:"appearance-preview",targetName:"Sample encounter",duration:elapsed,partySize:8,total:Math.round(sum*elapsed*1000),
   partyCurrentDps:rows.reduce((total,row)=>total+row.currentDps,0),partyAverageDps:sum*1e6,
   hpPercent:alternate?41.8:47.5,hpCurrent:alternate?418e6:475e6,hpMax:1e9,killEta:alternate?91000:104000,attempt:2,npc:42,mapId:1,
   fps:144,ping:38,rollingPerformance:{fps:132,ping:42,windows:{30:{fps:140,ping:39},60:{fps:138,ping:40},300:{fps:135,ping:41}}},rows};
 }
 // Deterministic, synthetic fight snapshots for the appearance editor only.
 function motionDemo(tick=0,count=8,scene="normal",steadyOwner=false){
  tick=Math.max(0,Math.floor(Number(tick)||0));count=[3,8,16].includes(count)?count:8;
  const cycle=Math.floor(tick/20),phase=tick%20,step=Math.min(phase,17),base=demo();
  const seeds=count===3?[base.rows[0],base.rows[1],base.rows.find(r=>r.own)]:base.rows.slice();
  for(let i=seeds.length;i<count;i++){const row=base.rows[i%base.rows.length];seeds.push({...row,id:100+i,name:"Sample "+(i+1),own:false,dps:row.dps*.48,cp:Math.round(row.cp*.85)});}
  const deadAt=(r,k)=>scene==="dead"&&r.own||!steadyOwner&&r.own&&k>=6&&k<=7||r.id===2&&k>=10&&k<=11;
  const rate=(r,i,k)=>{if(deadAt(r,k))return 0;const swing=1+.32*Math.sin(k*1.65+i*1.7)+.19*Math.cos(k*.71-i*2);const burst=(k+i*3)%5===2?1.42:1;return Math.max(0,Math.round(r.dps*swing*burst));};
  const seconds=6+step*2;
  const rows=seeds.map((r,i)=>{let damage=Math.round(r.dps*4);for(let k=0;k<=step;k++)damage+=2*rate(r,i,k);const dead=deadAt(r,step);
   return {...r,damage,dps:Math.round(damage/seconds),currentDps:rate(r,i,step),dead,deaths:(r.own&&step>=6?1:0)+(r.id===2&&step>=10?1:0)};});
  const total=rows.reduce((n,r)=>n+r.damage,0);for(const r of rows)r.share=total?100*r.damage/total:0;
  const ended=phase>=17,wipe=cycle%2===1,percent=ended?(wipe?16:0):Math.max(4,86-step*5.2);
  return {...base,id:"appearance-preview-"+cycle,attempt:cycle+1,targetName:"Sample encounter",duration:seconds*1000,elapsed:seconds*1000,partySize:count,total,rows,partyCurrentDps:rows.reduce((n,r)=>n+r.currentDps,0),partyAverageDps:rows.reduce((n,r)=>n+r.dps,0),hpPercent:percent,hpCurrent:Math.round(percent*1e7),hpMax:1e9,killEta:ended?null:Math.round(percent/5.2*2000),ended,outcome:ended?(wipe?"wipe":"kill"):undefined,personalBest:ended&&!wipe};
 }
 function rates(r){
  const count=n=>Number.isSafeInteger(n)&&n>=0;
  const skills=Array.isArray(r.skills)?r.skills:[],complete=skills.length>0&&!r.partialSkills&&!r.reuseSkills&&r.skillDetailsIncluded!==false&&!(r.omitted>0)&&
   Number.isFinite(r.damage)&&skills.every(s=>Number.isSafeInteger(s.damage)&&s.damage>=0)&&skills.reduce((n,s)=>n+s.damage,0)===r.damage;
  const get=k=>count(r[k])?r[k]:r[k]==null&&complete&&skills.every(s=>count(s[k]))?skills.reduce((n,s)=>n+s[k],0):null;
  const hits=get("hits"),crits=get("crits"),misses=get("misses"),resists=get("resists");
  return {hits,crits,misses,resists,crit:count(hits)&&count(crits)&&hits>0&&crits<=hits?100*crits/hits:null,hit:[hits,misses,resists].every(count)&&hits+misses+resists>0?100*hits/(hits+misses+resists):null};
 }
 function retentionStart(mode,now=Date.now()){const d=new Date(now);d.setHours(0,0,0,0);if(mode==="week")d.setDate(d.getDate()-(d.getDay()+6)%7);return mode==="day"||mode==="week"?+d:0;}
 function sample(acc,v){if(!acc||acc.id!==v.id)acc={id:v.id,last:null,samples:{}};const tick=v.sampleAt??v.last;if(v.idle||acc.last===tick)return acc;acc.last=tick;for(const k of ["ping","fps","pveAccuracyStat","effectiveCriticalStat","accuracyStat","criticalStat"]){if(v.rollingPerformance?.transition===true&&(k==="ping"||k==="fps"))continue;const x=v[k];if(!Number.isFinite(x)||x<0||(k==="fps"&&x===0))continue;const s=acc.samples[k]??={sum:0,n:0};s.sum+=x;s.n++;}return acc;}
 function averages(acc){return Object.fromEntries(Object.entries(acc?.samples||{}).map(([k,s])=>[k,s.sum/s.n]));}
 function telemetryTone(metric,value){if(!Number.isFinite(value)||value<0)return "unknown";if(metric==="ping")return value>150?"bad":value>=100?"warn":"good";if(metric==="fps")return value<30?"bad":value<=60?"warn":"good";if(metric==="jitter")return value>25?"bad":value>=10?"warn":"good";return "unknown";}
 function filtered(ranked,filter){if(filter==="mine")return ranked.filter(r=>r.own);const limit=filter==="top5"?5:filter==="top8"?8:32;const out=ranked.slice(0,limit),own=ranked.find(r=>r.own);if(own&&!out.includes(own))out[out.length-1]=own;return out;}
 function trialRemaining(v){
  if(!v?.dummy||v.idle||v.ended||v.retained||![30,60,120,180,300].includes(v.dummySeconds)||!Number.isFinite(v.elapsed))return null;
  return Math.max(0,v.dummySeconds-Math.floor(Math.max(0,v.elapsed)/1000));
 }
 function lateStart(v){return !v.dummy&&Number.isFinite(v.initialHpPercent)&&v.initialHpPercent<95;}
 function groupGap(v){
  if(!v||v.captureScope!=="party"||v.retained||v.idle||v.ended||!v.rows?.length||!v.rows.some(r=>r.own))return "";
  if(v.rows.length===1&&v.rosterConfirmed===false&&(v.partySize>1||lateStart(v)||/ludra/i.test(v.targetName||"")))return "roster";
  if(v.partySize>v.rows.length)return "hits";
  return "";
 }
 function coverage(v){
  if(!v)return "Unknown";
  if(v.truncated||v.skillDetailsComplete===false||v.detailsLimited||rows(v).some(r=>r.omitted>0||r.partialSkills))return "Limited";
  if(groupGap(v)||lateStart(v)||v.captureIncomplete||v.unresolvedActors>0||v.groupCoverage===false||v.observedOnly||v.captureScope==="nearby"||v.captureScope==="party"&&v.rosterConfirmed===false)return "Partial";
  if(!Number.isSafeInteger(v.serverId)||v.serverId<=0||!v.captureScope||!v.mapId||!v.npc)return "Unknown";
  if(!v.dummy&&!openingKnown(v))return "Unknown";
  if(v.captureScope==="party"&&(v.rosterConfirmed!==true||v.groupCoverage!==true))return "Unknown";
  if(!["self","party"].includes(v.captureScope))return "Unknown";
  return "Good";
 }
 function eligibleRecord(v){
  return v.ended!==false&&coverage(v)==="Good"&&(v.dummy?v.outcome==="timed"&&[30,60,120,180,300].includes(v.dummySeconds)&&v.duration===v.dummySeconds*1000:v.outcome==="kill"||v.outcome==="wipe");
 }
 function openingKnown(v){return Number.isFinite(v?.initialHpPercent)&&v.initialHpPercent>=95&&v.initialHpPercent<=100;}
 function predictionReady(v){
  const elapsed=v?.elapsed??v?.duration;
  return !!v&&!v.dummy&&!v.ended&&!v.idle&&!v.retained&&!v.truncated&&!v.captureIncomplete&&openingKnown(v)&&
   (v.captureScope==="self"||v.captureScope==="party"&&v.rosterConfirmed===true&&v.groupCoverage===true)&&
   !(v.unresolvedActors>0)&&v.hpStale===false&&Number.isFinite(v.hpAgeMs)&&v.hpAgeMs>=0&&v.hpAgeMs<=5000&&v.boss===true&&Number.isFinite(elapsed)&&elapsed>=0;
 }
 // Season 2 renumbered only these Global Transcendence instances.
 const stageRemap={600055:[2,1],610052:[4,2],600065:[2,1],610062:[4,2],610011:[2,1],610012:[3,2],610013:[4,3],610021:[2,1],610022:[3,2],610023:[4,3]};
 // Global Dramata map IDs from PartyDungeonLevel, A2Tools 4bbdae0a.
 const dramataStages={600043:1,600044:2,600045:3,600046:4,600047:5,600048:6,600049:7,610041:8,610042:9,610043:10};
 function season2Stage(v){const server=Number(v?.serverId),at=Number(v?.start);if(!Number.isSafeInteger(server)||server<=0||!Number.isFinite(at)||at<=0)return null;const globalS2=Math.floor(server/100)%10!==0&&at>=Date.UTC(2026,11,16,6,30);if(globalS2&&Object.hasOwn(dramataStages,v?.mapId))return dramataStages[v.mapId];const pair=stageRemap[v?.mapId];return pair?pair[globalS2?1:0]:null;}
 function encounterLabel(v,fallback="Encounter"){const name=String(v?.targetName||fallback),stage=season2Stage(v);return stage==null?name:/\bStage \d+\b/i.test(name)?name.replace(/\bStage \d+\b/i,"Stage "+stage):name+" · Stage "+stage;}
 function sameStage(a,b){return season2Stage(a)===season2Stage(b);}
 // Global Season 2 encounter durations; custom exact-map entries win.
 // Eternal Ludra Normal/Hard 600 s: metabot.gg/en/aion-2/dungeons/abyssal-forge-ludra.
 const season2Enrage={"600082:2301014":600,"600083:2300290":600,"610011:2300000":300,"610012:2300015":300,"610013:2300030":300,"600122:2311301":300,"600123:2321301":240};
 function enrageSeconds(view,durations){if(Number(view?.mapId)===600081)return null;const key=String(view?.mapId??"")+":"+String(view?.npc??""),server=Number(view?.serverId),at=Number(view?.start);if(durations&&Object.prototype.hasOwnProperty.call(durations,key))return durations[key];return Number.isSafeInteger(server)&&server>0&&Math.floor(server/100)%10!==0&&at>=Date.UTC(2026,11,16,6,30)?season2Enrage[key]:null;}
 function enrage(view,durations){const seconds=enrageSeconds(view,durations);if(!predictionReady(view)||!Number.isFinite(seconds)||seconds<=0)return null;const remaining=Math.max(0,seconds*1000-(view.elapsed??view.duration??0));return {remaining,margin:Number.isFinite(view.killEta)?remaining-view.killEta:null};}
 // Linear full-health benchmark, not a forecast of the boss's mechanics.
 function bossIndicators(v,durations,showPace=true){
  const live=v?.boss===true&&!v.dummy&&!v.ended&&!v.idle&&!v.retained&&!v.outcome;
  const fresh=live&&v.hpStale!==true&&!(v.hpAgeMs>5000)&&Number.isFinite(v.hpPercent)&&v.hpPercent>0&&v.hpPercent<=100;
  const stagger=fresh&&Number.isFinite(v.staggerPercent)&&v.staggerPercent>=0&&v.staggerPercent<=100?v.staggerPercent:null;
  const seconds=enrageSeconds(v,durations),elapsed=v?.elapsed??v?.duration;
  const pace=showPace&&fresh&&predictionReady(v)&&Number.isFinite(v.initialHpPercent)&&v.initialHpPercent>=95&&v.initialHpPercent<=100&&Number.isFinite(seconds)&&seconds>0&&Number.isFinite(elapsed)&&elapsed>=0?Math.max(0,100*(1-elapsed/(seconds*1000))):null;
  return {pace,stagger};
 }
 function visibilityMode(value,legacy=false){return ["always","30","60","180","300","immediate"].includes(value)?value:legacy===true?"immediate":"30";}
 function freezeEncounter(v){return v?{...v,idle:true,retained:true,elapsed:v.duration,killEta:null,partyCurrentDps:0,groupCurrentDps:null,targets:[],targetLocked:false,rows:rows(v).map(r=>({...r,currentDps:0}))}:null;}
 // The saved index is newest first. Recall only local encounters inside
 // the configured retention window, and read the full record only on demand.
 function savedLastEntry(history,cutoff=0){
  return Array.isArray(history)?history.find(e=>e?.id&&typeof e.key==="string"&&!e.importOrigin&&e.observedCount!==0&&Number.isFinite(e.last||e.start)&&(e.last||e.start)>=cutoff)||null:null;
 }
 function restoreLastEncounter(entry,record){
  return entry&&record?.id===entry.id&&!record.importOrigin&&Array.isArray(record.rows)&&rows(record).length>0&&Number.isFinite(record.duration)&&record.duration>0?freezeEncounter(record):null;
 }
 function visibleEncounter(live,last,prefs,idleSince,now=Date.now(),telemetry=null){
  const v=live||last;if(!v)return null;if(live&&!live.idle)return live;
  if(!live&&prefs.preserveEncounter===false)return null;
  // A real pending vote or a protected death/clear menu takes priority over
  // the idle timeout. Never resurrect a dummy or a result from another map.
  const context=telemetry?.combatVisibility;
  if(!v.dummy&&Number.isInteger(v.mapId)&&v.mapId===telemetry?.mapId&&
    (context?.lootVoting===true||typeof v.id==="string"&&context?.protectedEncounter===v.id))return v;
  const mode=visibilityMode(prefs.visibilityMode,prefs.idle);
  if(mode==="always")return v;if(mode==="immediate")return null;
  return Number.isFinite(idleSince)&&now-idleSince<Number(mode)*1000?v:null;
 }
 // The same decision drives the widget and the explanation of its effective state.
 // Only accept readings belonging to the currently connected character.
 function livePveStats(character,telemetry){
  if(!character?.name||!character.serverId||character.name.trim()!==telemetry?.livePveName||String(character.serverId)!==String(telemetry.livePveServer))return null;
  const sample=telemetry.livePveStats,valid=n=>Number.isSafeInteger(n)&&n>=0;
  if(!sample||(!valid(sample.accuracy)&&!valid(sample.critical)))return null;
  return {accuracy:valid(sample.accuracy)?sample.accuracy:null,critical:valid(sample.critical)?sample.critical:null};
 }
 function livePvePlacement(value){return ["both","standby","meter","off"].includes(value)?value:"both";}
 function livePveSelection(prefs,mode){
  const placement=prefs.livePvePlacement===undefined?"off":livePvePlacement(prefs.livePvePlacement);
  return (placement==="both"||placement===mode)?[prefs.livePveAccuracy!==false,prefs.livePveCritical!==false]:[false,false];
 }
 function standbyAllowed(){return true;}
 const standbyMetrics=Object.freeze(["energy","ping","average","fps","avgfps","jitter","event"]);
 const standbyLegacy=Object.freeze({full:["energy","ping","average"],energy:["energy"],"energy-ping":["energy","ping"],"energy-average":["energy","average"],ping:["ping"],average:["average"],both:["ping","average"],identity:[]});
 function standbySelection(value,legacy={}){
  if(typeof value==="string"&&Object.hasOwn(standbyLegacy,value))return [...standbyLegacy[value]];
  if(typeof value==="string"&&value.startsWith("metrics:")){const requested=value.slice(8).split(",");return standbyMetrics.filter(k=>requested.includes(k)).slice(0,3);}
  return [...standbyLegacy[legacy.standbyEnergy===false?(legacy.standbyPerformance===false?"identity":"both"):legacy.standbyPerformance===false?"energy":"full"]];
 }
 function standbyMode(value,legacy={}){
  const chosen=standbySelection(value,legacy);
  return Object.keys(standbyLegacy).find(k=>standbyLegacy[k].join(",")===chosen.join(","))??"metrics:"+chosen.join(",");
 }
 function standbyLook(prefs){
  const mode=standbyMode(prefs.standbyInfo,prefs);
  const fixed=Object.fromEntries(Object.entries(standbySpecs).map(([k,[v]])=>[k,v]));
  return {...prefs,...fixed,standbyInfo:mode,standbyEnergy:standbySelection(mode).includes("energy"),standbyPerformance:standbySelection(mode).some(k=>["ping","average","fps","avgfps","jitter"].includes(k))};
 }
 function meterOutput({prefs,gameRunning,quickFight,shown,live,telemetry,hasIdentity,standbyForIdle}){
  if(!prefs.overlay)return {kind:"hidden",reason:"Show overlay is off."};
  if(quickFight)return {kind:"fight",reason:"Viewing a saved fight."};
  if(shown&&!shown.idle)return {kind:"fight",reason:"Combat is active."};
  const eligible=gameRunning&&(!live||live.idle);
  if(eligible&&hasIdentity&&(!shown||standbyForIdle))return {kind:"standby",reason:"Standby is eligible. Workspace visibility rules may still hide it."};
  const reason=!gameRunning?"Waiting for AION 2.":!eligible?"Combat is active.":!hasIdentity?"Waiting for character information.":"Keeping the last combat results for the selected duration.";
  return {kind:shown?"fight":"hidden",reason};
 }
 function groupPace(v,durations){
  if(!v||!Number.isInteger(v.mapId)||v.mapId<600000||v.mapId>=700000||v.dummy||v.retained||!Number.isInteger(v.groupSize)||v.groupSize<2||v.captureScope==="self"||!Number.isFinite(v.groupAverageDps))return null;
  const label=v.groupSize>4?"Force DPS":"Party DPS",active=!v.idle&&!v.ended;
  const current=active?(Number.isFinite(v.groupCurrentDps)&&v.groupCurrentDps>=0?v.groupCurrentDps:null):v.groupAverageDps;
  const paceRate=active&&Number.isFinite(v.smoothedDps)&&v.smoothedDps>=0?v.smoothedDps:current;
  const result={label,current,paceRate,average:v.groupAverageDps,required:null,ratio:null,tone:"unknown",active,reason:active?"Enrage time or fresh boss HP unavailable":"Final average DPS"};
  if(v.truncated||v.captureIncomplete||v.unresolvedActors>0||v.groupCoverage!==true||v.rosterConfirmed!==true){
   result.partial=true;
   result.coverage=Number.isInteger(v.groupObserved)&&v.groupObserved>=0&&v.groupObserved<=v.groupSize?v.groupObserved+"/"+v.groupSize:"Partial";
   result.reason="Incomplete group capture · only observed damage is included";
   return result;
  }
  if(!active)return result;
  const e=enrage(v,durations);
  if(lateStart(v)){result.status="Late start";result.reason="First observed HP below 95% · enrage start uncertain";return result;}
  result.status=v.hpStale||v.hpAgeMs>5000?"HP stale":!v.boss?"No boss":!e?"No timer":v.elapsed<10000?"Sampling":"Pace unavailable";
  if(!e||v.boss!==true||v.hpStale!==false||v.hpAgeMs>5000||!Number.isFinite(v.hpCurrent)||v.hpCurrent<=0||!Number.isFinite(v.hpMax)||v.hpMax<v.hpCurrent||!Number.isFinite(v.elapsed)||v.elapsed<10000||!Number.isFinite(v.groupCurrentDps)||v.groupCurrentDps<0)return result;
  if(e.remaining<=0){result.tone="bad";result.reason="Enrage time reached";return result;}
  const required=v.hpCurrent*1000/e.remaining,ratio=paceRate/required;
  if(!Number.isFinite(required)||required<=0||!Number.isFinite(ratio))return result;
  result.required=required;result.ratio=ratio;result.tone=ratio<.9?"bad":ratio<=1.1?"warn":"good";result.reason="Recent observed group pace versus required remaining DPS; live DPS is shown separately";return result;
 }
 // Delay color/status transitions only, never the displayed live DPS. Invalid data resets immediately.
 function stablePace(previous,group,key,elapsed){
  const tone=group?.tone||"unknown";
  if(tone==="unknown"||!group?.active||!Number.isFinite(elapsed)||!Number.isFinite(group?.required))return {key,tone,pending:null,since:elapsed};
  if(!previous||previous.key!==key||elapsed<previous.last||previous.tone==="unknown")return {key,tone,pending:null,since:elapsed,last:elapsed};
  if(previous.tone===tone)return {key,tone,pending:null,since:elapsed,last:elapsed};
  const since=previous.pending===tone?previous.since:elapsed;
  return elapsed-since>=3000?{key,tone,pending:null,since:elapsed,last:elapsed}:{key,tone:previous.tone,pending:tone,since,last:elapsed};
 }
 function historyMetadata(v){const rs=rows(v),own=rs.find(r=>r.own);return {ownClass:own?.job?job(own.job):null,players:rs.map(r=>r.name).filter(n=>typeof n==="string").slice(0,32),partySize:Number.isFinite(v.partySize)?v.partySize:null,dummy:typeof v.dummy==="boolean"?v.dummy:null};}
// Same explicit solo instance IDs as the native tracking policy; do not classify unknown maps by name.
const ascensionTrialMaps=new Set([910011,910012,910013,910014,910015,910016,910021,910022,910023,910024,910025,910026,910031,910032,910033,910034,910035,910036,910041,910042,910043,910044,910045,910046,910051,910052,910053,910054,910055,910056,910057,910061,910062,910063,910064,910065,910066,910067]);
function dungeonMap(id){return Number.isInteger(id)&&((id>=600000&&id<700000)||id===200003||ascensionTrialMaps.has(id));}
function historyContent(x){
 if(x?.dummy===true)return "dummy";
 const data=globalThis.MeterHistoryContent||{},id=Number(x?.mapId),npc=Number(x?.npc);
 const get=(table,key)=>table&&Object.hasOwn(table,key)?table[key]:null;
 if(id===200003)return "nightmare";
 if(ascensionTrialMaps.has(id))return "ascension";
 if(Object.hasOwn(dramataStages,id)&&season2Stage(x)!=null)return "transcendence";
 if([600081,600082,600083,620011,620021,620022,620025,620026,620027].includes(id))return "sanctuary";
 const map=get(data.maps,id);if(map)return map;
 const exact=get(data.npcs,npc);if(exact)return exact;
 const name=String(x?.targetName??"").normalize("NFKC").trim().toLowerCase().replace(/\s+/g," ");
 if(["eternal ludra","isolation specialist rahu"].includes(name))return "sanctuary";
 return get(data.names,name)||"other";
}
function historyFilter(items,f,now=Date.now()){
 const day=new Date(now);day.setHours(0,0,0,0);let from=null,to=null;
 if(f.period==="today")from=+day;
 else if(f.period==="7"||f.period==="30"){day.setDate(day.getDate()-Number(f.period)+1);from=+day;}
 else if(f.period==="custom"){if(f.from)from=Date.parse(f.from+"T00:00:00");if(f.to){const end=new Date(f.to+"T00:00:00");end.setDate(end.getDate()+1);to=+end;}}
 const q=String(f.search||"").trim().toLowerCase(),player=String(f.player||"").trim().toLowerCase();
 const result=items.filter(x=>{
 const at=x.last??x.start,target=String(x.targetName||"Encounter");if(f.content&&f.content!=="all"&&historyContent(x)!==f.content)return false;
 if(q&&!target.toLowerCase().includes(q)&&!String(x.id||"").toLowerCase().includes(q))return false;
 if(f.boss&&target!==f.boss)return false;
 if(f.outcome&&f.outcome!=="all"&&(f.outcome==="other"?["kill","wipe"].includes(x.outcome):x.outcome!==f.outcome))return false;
 if(from!==null&&(!Number.isFinite(at)||at<from)||to!==null&&(!Number.isFinite(at)||at>=to))return false;
 if(player&&!x.players?.some(n=>String(n).toLowerCase().includes(player)))return false;
 if(f.job&&x.ownClass!==f.job)return false;
 if(Number(f.minDps)>0&&(!Number.isFinite(x.ownDps)||x.ownDps<Number(f.minDps)))return false;
 if(Number(f.maxDuration)>0&&(!Number.isFinite(x.duration)||x.duration>Number(f.maxDuration)*60000))return false;
 if(f.type&&(f.type==="dummy"?x.dummy!==true:x.dummy!==false))return false;
 if(f.party&&(!Number.isFinite(x.partySize)||(f.party==="solo"?x.partySize!==1:x.partySize<2)))return false;
 return true;});
 const recent=(a,b)=>(b.last||0)-(a.last||0);const fields={dps:"ownDps",damage:"ownDamage",party:"total",shortest:"duration",longest:"duration",ping:"ping"};
 return result.sort((a,b)=>{if(f.sort==="oldest")return -recent(a,b);const field=fields[f.sort];if(!field)return recent(a,b);const get=x=>field==="ping"?x.performance?.ping:x[field],av=get(a),bv=get(b);if(!Number.isFinite(av)||!Number.isFinite(bv))return Number.isFinite(av)?-1:Number.isFinite(bv)?1:recent(a,b);return ((f.sort==="shortest"||f.sort==="ping")?av-bv:bv-av)||recent(a,b);});}
// effectsV1 is deliberately compact on the wire. Never interpret missing
// legacy data or a partial decoded sample as a measured zero rate.
function effectiveness(r){
 const e=r?.effectsV1;if(!Array.isArray(e)||e.length!==17||!e.every(x=>Number.isSafeInteger(x)&&x>=0)||e[0]!==r.hits||e[0]===0||e[1]>e[0]||e.slice(2,11).some(x=>x>e[1])||e[16]>e[1])return null;
 const [events,direct,crit,double,perfect,multi,front,back,shield,parry,perfectBlock,primary,extra,dot,critPrimary,noncritPrimary,invalid]=e;
 const rate=x=>direct?100*x/direct:null;
 const composition=!invalid&&Number.isSafeInteger(r.damage)&&primary+extra+dot===r.damage&&critPrimary+noncritPrimary===primary?{primary,extra,dot}:null;
 return {events,direct,crit:rate(crit),double:rate(double),perfect:rate(perfect),multi:rate(multi),front:rate(front),back:rate(back),shield:rate(shield),parry:rate(parry),perfectBlock:rate(perfectBlock),composition,criticalAverage:composition&&crit?critPrimary/crit:null,noncriticalAverage:composition&&direct>crit?noncritPrimary/(direct-crit):null};
}
function compareFights(a,b){const own=x=>rows(x).find(r=>r.own),ar=own(a),br=own(b);if(!ar||!br)return null;const comparable=eligibleRecord(a)&&eligibleRecord(b)&&a.outcome===b.outcome&&ar.name!=="You"&&!!a.targetName&&a.targetName===b.targetName&&!!ar.job&&job(ar.job)===job(br.job)&&!!ar.name&&ar.name===br.name&&a.mapId===b.mapId&&sameStage(a,b)&&a.npc===b.npc&&a.captureScope===b.captureScope&&!a.truncated&&!b.truncated&&a.skillDetailsComplete!==false&&b.skillDetailsComplete!==false&&a.serverId===b.serverId&&a.serverId!==0&&!!a.dummy===!!b.dummy&&(!a.dummy||(a.duration===b.duration&&a.dummySeconds===b.dummySeconds&&a.outcome===b.outcome));const ae=effectiveness(ar),be=effectiveness(br),changes={};for(const k of ['crit','double','perfect','multi','front','back','shield','parry','perfectBlock'])if(Number.isFinite(ae?.[k])&&Number.isFinite(be?.[k]))changes[k]=be[k]-ae[k];const training=a.dummy===true&&b.dummy===true;const sameDuration=Number.isFinite(a.duration)&&a.duration===b.duration;return {comparable,changes,training,sameDuration,dps:Number.isFinite(ar.dps)&&Number.isFinite(br.dps)?br.dps-ar.dps:null,damage:Number.isFinite(ar.damage)&&Number.isFinite(br.damage)?br.damage-ar.damage:null,duration:Number.isFinite(a.duration)&&Number.isFinite(b.duration)?b.duration-a.duration:null};}
function trainingStats(history,v){
 const own=rows(v).find(r=>r.own);
 if(!v?.dummy||v.outcome!=="timed"||!eligibleRecord(v)||!own?.name||own.name==="You"||!own.job||!Number.isFinite(own.dps)||!v.serverId)return null;
 const match=x=>eligibleRecord(x)&&sameStage(x,v)&&x.dummy===true&&x.outcome==="timed"&&x.dummySeconds===v.dummySeconds&&x.duration===v.duration&&x.serverId===v.serverId&&x.mapId===v.mapId&&x.npc===v.npc&&x.captureScope===v.captureScope&&x.ownName===own.name&&x.ownClass===job(own.job)&&!x.truncated&&!x.detailsLimited&&x.skillDetailsComplete!==false&&x.groupCoverage!==false&&!x.observedOnly&&!x.unresolvedActors&&Number.isFinite(x.ownDps)&&x.ownDps>0;
 const recent=history.filter(x=>x.id!==v.id&&match(x)).sort((a,b)=>(b.last||0)-(a.last||0));
 const values=[own.dps,...recent.slice(0,4).map(x=>x.ownDps)],mean=values.reduce((a,b)=>a+b,0)/values.length;
 const deviation=mean>0?Math.sqrt(values.reduce((a,b)=>a+(b-mean)**2,0)/values.length)/mean*100:null;
 return {best:Math.max(own.dps,...recent.map(x=>x.ownDps)),runs:values.length,spread:values.length>=3?deviation:null};
}
function personalBest(history,v){const own=rows(v).find(r=>r.own);if(!own?.name||own.name==="You"||!own.job||coverage(v)!=="Good"||v.dummy||v.npc==null||v.mapId==null||!v.captureScope)return null;return history.filter(x=>eligibleRecord(x)&&x.outcome==="kill"&&!x.truncated&&x.npc===v.npc&&x.mapId===v.mapId&&sameStage(x,v)&&x.ownName===own.name&&x.serverId===v.serverId&&x.serverId!==0&&x.ownClass===job(own.job)&&x.captureScope===v.captureScope&&Number.isFinite(x.ownDps)).sort((a,b)=>b.ownDps-a.ownDps)[0]||null;}
// Leave one skill out of the direct-hit pool. Weight by observed hits,
 // never by damage or by averaging the percentages of different skills.
 function breakdown(row){
  const flags=effectiveness(row),all=rates(row);
  const valid=(n,k)=>Number.isSafeInteger(n)&&Number.isSafeInteger(k)&&k>=0&&n>=k;
  const skills=Array.isArray(row.skills)?row.skills.slice(0,96):[];
  const direct=flags?flags.direct:all.hits;
  const crits=flags?row.effectsV1[2]:all.crits;
  const known=!!flags||Number.isFinite(row.crits)||skills.length>0&&skills.every(s=>Number.isFinite(s.crits));
  const crit=known&&direct>0&&valid(direct,crits)?100*crits/direct:null;
  const data=new Map();
  let accounted=0,critical=0;
  for(const s of skills){
   const e=effectiveness(s);
   const n=flags?(e?.direct??(s.dot?0:null)):s.hits;
   const k=flags?(e?s.effectsV1[2]:s.dot?0:null):s.crits;
   const ok=valid(n,k);
   if(ok){accounted+=n;critical+=k;}
   const observed=ok&&n>0?100*k/n:null;
   data.set(s,{s,n,k,rate:observed,without:null,impact:null,e});
  }
  const partial=row.partialSkills===true||row.skillDetailsIncluded===false||row.omitted>0||
   accounted!==direct||critical!==crits||skills.some(s=>s.hits>0&&!Number.isFinite(data.get(s).n));
  let up=null,down=null;
  if(crit!=null&&!partial){
   for(const item of data.values()){
    if(item.rate==null||item.n>=direct)continue;
    item.without=100*(crits-item.k)/(direct-item.n);
    item.impact=crit-item.without;
    if(item.impact>=.05&&(!up||item.impact>up.impact))up=item;
    if(item.impact<=-.05&&(!down||item.impact<down.impact))down=item;
   }
  }
  const attempts=flags&&Number.isSafeInteger(row.misses)&&Number.isSafeInteger(row.resists)&&row.misses>=0&&row.resists>=0?direct+all.misses+all.resists:null;
  const periodic=flags?all.hits-direct:0,periodicCrits=all.crits-crits;
  const periodicCrit=periodic>0&&Number.isFinite(row.crits)&&valid(periodic,periodicCrits)?100*periodicCrits/periodic:null;
  return {flags,all,crit,direct,crits,data,partial,up,down,attempts,periodic,periodicCrit,
   directHit:attempts?100*direct/attempts:null,missRate:attempts?100*all.misses/attempts:null,resistRate:attempts?100*all.resists/attempts:null};
 }
 // Follow one player. A missing sample must never switch to a different
 // person just because the game has recycled an entity ID.
 function playerWatch(){
  let player=null,last=null;
  const clear=()=>{player=null;last=null;};
  function select(view,row){
   clear();
   if(row)player={id:row.id,name:row.name,own:!!row.own,server:view.serverId,job:job(row.job),encounter:view.id,identity:row.playerKey??null};
  }
  function update(view,history=false){
   if(!player)return null;
   const matches=rows(view).filter(r=>{
    if(view.serverId&&player.server&&view.serverId!==player.server)return false;
    if(!!r.own!==player.own)return false;
    if(r.name!==player.name&&!(player.own&&[r.name,player.name].includes("You")))return false;
    if(!player.own&&player.job&&r.job&&job(r.job)!==player.job)return false;
    return player.own||(player.identity!=null?r.playerKey===player.identity:view.id===player.encounter&&r.id===player.id);
   });
   if(matches.length!==1){
    if(!last)return null;
    return {...last,status:"Waiting"};
   }
   const row=matches[0];
   if(!player.server&&view.serverId)player.server=view.serverId;
   if(player.own&&row.name!=="You")player.name=row.name;
   if(!player.job&&row.job)player.job=job(row.job);
   player.id=row.id;
   last={row,view,status:history?"History":view.idle||view.ended||view.retained?"Final":"Live"};
   return last;
  }
  return {select,clear,update,id:()=>player?.id??null};
 }
 // Range totals use complete native five-second buckets only. No per-player attribution.
 function reviewRange(v,from,to){
  const raw=Array.isArray(v?.timeline)?v.timeline.slice(-120):[];
  const buckets=raw.filter(b=>Array.isArray(b)&&Number.isSafeInteger(b[0])&&Number.isFinite(b[1])&&b[1]>=0).sort((a,b)=>a[0]-b[0]);
  if(!buckets.length||buckets.length!==raw.length||!Number.isFinite(from)||!Number.isFinite(to)||from>=to)return null;
  if(buckets.some((b,i)=>i>0&&b[0]-buckets[i-1][0]<5000))return null;
  const chosen=buckets.filter(b=>b[0]>=from&&b[0]+5000<=to);
  if(!chosen.length)return null;
  const damage=chosen.reduce((a,b)=>a+b[1],0),seconds=chosen.length*5;
  const span=(to-from)/1000;
  return {damage,seconds,span,coverage:100*seconds/span,dps:damage/seconds,from:chosen[0][0],to:chosen.at(-1)[0]+5000,partial:seconds!==span};
 }
 function timelineSeries(v,from,to,mode="group",metric="dps"){
 const group=reviewRange(v,from,to);if(!group)return null;
 const selected=v.timeline.slice(-120).filter(b=>Array.isArray(b)&&Number.isSafeInteger(b[0])&&b[0]>=group.from&&b[0]+5000<=group.to&&Number.isFinite(b[1])&&b[1]>=0).sort((a,b)=>a[0]-b[0]);
 const own=mode!=="group"?personalRange(v,from,to):null;if(mode==="self"&&!own)return null;
 const ownMap=new Map(own?v.ownTimeline.map(b=>[b[0],b[1]]):[]),factor=metric==="damage"?1:5;
 const points=selected.map(([at,damage])=>({at,group:damage/factor,self:own?(ownMap.get(at)||0)/factor:null}));
 const values=points.flatMap(x=>mode==="self"?[x.self]:mode==="both"&&own?[x.group,x.self]:[x.group]),max=Math.max(1,...values.filter(Number.isFinite)),scale=10**Math.floor(Math.log10(max)),axis=Math.ceil(max/scale*2)*scale/2;
 const focus=mode==="self"?points.map(x=>x.self):points.map(x=>x.group);
 const personal=own?points.map(x=>x.self):null;
 return {points,axis,selfAverage:personal?personal.reduce((a,b)=>a+b,0)/personal.length:null,selfPeak:personal?Math.max(...personal):null,from:group.from,to:group.to,average:focus.reduce((a,b)=>a+b,0)/focus.length,peak:Math.max(...focus),partial:group.partial||v.truncated===true||mode!=="group"&&!own,ownAvailable:!!own,seconds:group.seconds};
 }
 function personalRange(v,from,to){
  const group=reviewRange(v,from,to);if(!group||v.ownTimelinePartial||!Array.isArray(v.ownTimeline)||!rows(v).some(r=>r.own))return null;
  const valid=v.ownTimeline.slice(-120).filter(b=>Array.isArray(b)&&b.length===4&&b.every(Number.isSafeInteger)&&b[1]>=0&&b[2]>=0&&b[3]>=0&&b[3]<=b[2]);
  if(!valid.length||valid.length!==v.ownTimeline.length||new Set(valid.map(b=>b[0])).size!==valid.length)return null;
  const selected=new Set(v.timeline.filter(b=>Array.isArray(b)&&b[0]>=group.from&&b[0]+5000<=group.to).map(b=>b[0]));const x=valid.filter(b=>selected.has(b[0]));
  const damage=x.reduce((n,b)=>n+b[1],0),hits=x.reduce((n,b)=>n+b[2],0),crits=x.reduce((n,b)=>n+b[3],0);
  return {damage,dps:damage/group.seconds,hits,crit:hits?100*crits/hits:null,seconds:group.seconds,partial:group.partial||v.truncated===true};
 }
 function rotationComparable(a,b){
  const ar=rows(a).find(r=>r.own),br=rows(b).find(r=>r.own);
  return !!(eligibleRecord(a)&&eligibleRecord(b)&&a.outcome===b.outcome&&ar?.name&&ar.name!=="You"&&ar.name===br?.name&&ar.job&&job(ar.job)===job(br.job)&&a.serverId&&a.serverId===b.serverId&&a.mapId&&a.mapId===b.mapId&&sameStage(a,b)&&a.npc&&a.npc===b.npc&&a.captureScope&&a.captureScope===b.captureScope&&!a.truncated&&!b.truncated&&a.skillDetailsComplete!==false&&b.skillDetailsComplete!==false&&!!a.dummy===!!b.dummy&&(!a.dummy||a.duration===b.duration&&a.dummySeconds===b.dummySeconds&&a.outcome===b.outcome));
 }
 function rotation(v,seconds=Infinity){
  if(!Number.isFinite(v?.start)||!Array.isArray(v?.castOrder))return [];
  const names=new Map((Array.isArray(v.ownCasts)?v.ownCasts:[]).filter(c=>c&&typeof c==="object").map(c=>[c.code,c.name]));
  return v.castOrder.slice(-256).filter(x=>Array.isArray(x)&&Number.isSafeInteger(x[0])&&Number.isInteger(x[1])&&x[0]>=v.start&&x[0]-v.start<seconds*1000).sort((a,b)=>a[0]-b[0]).map(([at,code],i,a)=>({ms:at-v.start,code,name:names.get(code)||String(code),gap:i?at-a[i-1][0]:null}));
 }
 // Only an observed native map-load token may create an automatic group.
 // Older archives, imports and uncertain captures keep their existing behavior.
 function visitKey(x){
  if(!x||x.runLabel||x.autoRunExcluded||x.dummy||x.importOrigin||typeof x.visitId!=="string"||!/^\d+-\d+-\d+$/.test(x.visitId)||x.visitId.length>64||!Number.isInteger(x.serverId)||x.serverId<=0||!x.ownName||!x.ownClass||!Number.isInteger(x.mapId)||x.mapId<600000||x.mapId>=700000)return null;
  return JSON.stringify([x.visitId,x.serverId,x.ownName,x.ownClass,x.mapId]);
 }
 function automaticVisit(history,selected,liveId){
  const key=visitKey(selected);
  if(!key||selected.id===liveId)return null;
  const records=history.filter(x=>x.id!==liveId&&visitKey(x)===key);
  if(!records.some(x=>x.id===selected.id))return null;
  const group=runSummary(records.map(x=>({...x,runLabel:key})),{...selected,runLabel:key},true);
  return group&&{...group,automatic:true};
 }
 // A visit is a suggestion, never a persistent assignment or a confirmed run.
 // Stop on any intervening different area, import, manual assignment or long gap.
 function suggestedVisit(history,selected,liveId){
  if(selected?.visitId||selected?.autoRunExcluded||!selected?.ownClass||!selected.ownName||!(selected.serverId>0)||!(selected.mapId>=600000&&selected.mapId<700000))return null;
  const ordered=history.filter(x=>Number.isFinite(x.start)).sort((a,b)=>a.start-b.start);
  const index=ordered.findIndex(x=>x.id===selected.id);
  const valid=x=>x&&!x.visitId&&!x.autoRunExcluded&&!x.runLabel&&!x.dummy&&!x.importOrigin&&x.id!==liveId&&x.serverId===selected.serverId&&
   x.ownName===selected.ownName&&x.ownClass===selected.ownClass&&x.mapId===selected.mapId&&sameStage(x,selected)&&Number.isFinite(x.last)&&x.last>=x.start;
  if(!valid(ordered[index]))return null;
  const adjacent=(x,y)=>valid(x)&&valid(y)&&y.start>=x.last&&y.start-x.last<=600000;
  let first=index,last=index;
  while(adjacent(ordered[first-1],ordered[first]))first--;
  while(adjacent(ordered[last],ordered[last+1]))last++;
  if(first===last)return null;
  const candidates=ordered.slice(first,last+1).map(x=>({...x,runLabel:"suggested"}));
  return runSummary(candidates,candidates[0]);
 }
 function runSummary(history,selected,automatic=false){
  if(!selected?.runLabel||!selected.serverId||!selected.ownName||!selected.mapId||selected.dummy||selected.mapId<600000||selected.mapId>=700000)return null;
  const records=history.filter(x=>x.runLabel===selected.runLabel&&x.serverId===selected.serverId&&x.ownName===selected.ownName&&x.ownClass===selected.ownClass&&x.mapId===selected.mapId&&sameStage(x,selected)&&!x.dummy).sort((a,b)=>a.start-b.start);
  if(!records.length)return null;
  const seen=new Set(),included=[];let overlap=0,last=-Infinity;
  for(const x of records){if(!eligibleRecord(x)||seen.has(x.id)||!Number.isFinite(x.start)||!Number.isFinite(x.last)||x.last<x.start||!Number.isFinite(x.duration)||x.duration<=0||x.truncated||x.unresolvedActors>0||x.observedOnly||x.captureScope==="nearby"||x.groupCoverage===false||x.detailsLimited||x.skillDetailsComplete===false||lateStart(x)||x.start<last){overlap++;continue;}seen.add(x.id);included.push(x);last=x.last;}
  if(!included.length)return {records,included,overlap};
  const sum=key=>included.every(x=>Number.isFinite(x[key])&&x[key]>=0)?included.reduce((n,x)=>n+x[key],0):null;
  const active=sum("duration"),elapsed=included.at(-1).last-included[0].start,damage=sum("ownDamage");
  return {records,included,overlap,elapsed,active,downtime:Math.max(0,elapsed-active),damage,healing:sum("runHealing"),deaths:sum("runDeaths"),dps:damage!==null&&active>0?damage/(active/1000):null,clears:included.filter(x=>x.outcome==="kill").length,wipes:included.filter(x=>x.outcome==="wipe").length};
 }
 function publicReport(v){
  const value=x=>Number.isFinite(x)&&x>=0?x:null;
  return {coverage:coverage(v),duration:value(v?.duration),players:rows(v).slice(0,32).map((r,i)=>({label:r.own?"Self":"Player "+(i+1),damage:value(r.damage),dps:value(r.dps),hps:value(r.hps),deaths:value(r.deaths)}))};
 }
function objectiveCards(source,map,now=Date.now()){
  if(!source||!Number.isSafeInteger(map)||map<20||map>23||map!==source.map||!Number.isFinite(source.sentAt)||now<source.sentAt||now-source.sentAt>15000||!Array.isArray(source.rows))return [];
  const preferred=Number.isSafeInteger(source.preferred)?source.preferred:null;
  return source.rows.slice(0,4).flatMap(r=>{
   if(!r||typeof r.name!=="string"||!r.name.trim()||!Number.isFinite(r.percent)||r.percent<=0||r.percent>100||/preview|defeated|dead|waiting|unknown/i.test(String(r.status||"")))return [];
   const elapsed=now-source.sentAt;
   const age=Number.isFinite(r.age)&&r.age>=0?r.age+elapsed:null;
   // Without measured age do not claim a fresh HP reading.
   const stale=age===null||age>5000||/stale|last known|old/i.test(String(r.status||""));
   if(age!==null&&age>30000)return [];
   const entity=Number.isSafeInteger(r.entity)?r.entity:Number.isSafeInteger(r.key)?r.key:null;
   return [{name:r.name.trim().slice(0,100),percent:r.percent,entity,confirmed:entity!==null&&entity===preferred,age,stale,eta:!stale&&Number.isFinite(r.eta)&&r.eta>=0?r.eta:null}];
  }).sort((a,b)=>Number(b.confirmed)-Number(a.confirmed));
 }
 function abyssAccessories(map,view,source,pvp,now=Date.now()){
  const abyss=Number.isSafeInteger(map)&&map>=20&&map<=23;
  // Never show a live boss or KDA overlay on an archived fight.
  if(view?.history)return {bosses:[],pvp:null};
  return {bosses:abyss?objectiveCards(source,map,now):[],pvp:(!view||abyss)?pvp||null:null};
 }
return {livePveStats,livePvePlacement,livePveSelection,groupGap,season2Stage,sameStage,encounterLabel,objectiveCards,abyssAccessories,themedHeader,headerPresentation,bossIndicators,motionDemo,motionSpecs,motionPresets,motionPreset,motionAllowed,basicMotionAllowed,fillMotionAllowed,rankMotionAllowed,motionDuration,meterOutput,standbyAllowed,standbyMode,standbySelection,standbyMetrics,standbyLook,cosmeticKeys,cosmeticPatch,activityPatch,builtinPatch,activityLook,legacyActivityFull,trialRemaining,coverage,eligibleRecord,predictionReady,standbySpecs,completeLook,timelineSeries,visualSpecs,visualColor,reviewRange,personalRange,rotationComparable,rotation,publicReport,runSummary,suggestedVisit,visitKey,automaticVisit,breakdown,playerWatch,groupPace,stablePace,visibilityMode,freezeEncounter,savedLastEntry,restoreLastEncounter,visibleEncounter,effectiveness,trainingStats,personalBest,historyMetadata,dungeonMap,historyContent,historyFilter,compareFights,appearanceDefaults,appearanceKeys,appearance,ratio,percentage,format,numberLabel,compactPower,performanceWindow,performanceLabel,rollingPerformance,visibleColumns,job,displayJob,color,fmt,elapsed,rows,archive,demo,rates,retentionStart,sample,averages,telemetryTone,filtered,enrage};
})();


