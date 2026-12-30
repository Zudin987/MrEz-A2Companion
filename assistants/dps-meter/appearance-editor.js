// The editor uses the live meter's controls and preference handlers. Screens
// own navigation only. The gameplay widget never loads this file.
function mountAppearanceEditor({nav,body,workspace,groups,quickLook,appearance,motionSection,expandMotion}){
 const el=MeterRender.el;
 const button=(text,fn,cls="")=>{
  const node=el("button",cls,text);node.type="button";node.onclick=fn;return node;
 };
 const root=$("meter-appearance"),sample=$("appearance-live-preview");
 const home=$("appearance-pages-presets"),pick=$("appearance-pages-customize");
 const definitions=[
  ["bars","Bars & Materials","Fill, edge and surface", "M3 5h18v5H3zM3 14h13v5H3z"],
  ["aura","Dynamic Aura","Animated effects for your row","M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3z"],
  ["layout","Layout & Size","Width, row height and spacing","M3 4h18v16H3zM3 10h18M10 10v10"],
  ["header","Header & Footer","Boss HP, party DPS and ping","M3 4h18v16H3zM3 9h18M3 16h18"],
  ["colors","Colors & Transparency","Class colors and background","M12 2C10 6 4 11 4 15a8 8 0 0 0 16 0c0-4-6-9-8-13zM8 15q0 3 3 3"],
  ["text","Text & Icons","Names, numbers and class icons","M4 8V4h16v4M12 4v16M8 20h8"],
  ["motion","Motion & Effects","Ranking and bar transitions","M3 7h9M3 12h6M3 17h9M14 6l6 6-6 6"],
  ["self","My Character","Highlight color and animation","M16 7a4 4 0 1 0-8 0 4 4 0 1 0 8 0M4 21v-2a8 6 0 0 1 16 0v2z"]
 ];
 const categories=new Map(),settings=[],materialSections=new Map();
 const overview=el("section","look-overview"),recent=el("div","look-recent"),grid=el("div","look-grid");
 const toolbar=el("div","look-toolbar"),heading=el("h3",""),back=button("‹ All categories",()=>openCategory(null));
 const detail=el("div","look-detail"),reset=button("Reset category",()=>resetKeys(categories.get(current).keys));
 let current=null,recentKeys=[];
 const headingFor=id=>categories.get(id)?.title||"Customize";
 toolbar.append(back,heading,reset);detail.append(toolbar);detail.hidden=true;
 overview.append(recent,grid);workspace.append(overview,detail);
 pick.querySelector(".editor-page-title").hidden=true;
 home.querySelector(".editor-page-title").hidden=true;
 const icon=path=>{
  const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg"),p=document.createElementNS(ns,"path");
  svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("aria-hidden","true");p.setAttribute("d",path);svg.append(p);return svg;
 };
 for(const [id,title,description,path] of definitions){
  const card=button("",()=>openCategory(id),"look-card"),caption=el("small","look-caption");
  card.dataset.category=id;
  const art=el("span","look-art");art.append(icon(path));
  card.append(art,el("strong","",title),el("span","",description),caption);
  grid.append(card);
  const section=el("section","look-category");section.dataset.editor=id;section.hidden=true;
  detail.append(section);categories.set(id,{section,card,title,caption,keys:[]});
 }
 function group(id,label,keys,container=categories.get(id).section){
  const box=el("section","look-block");
  if(label)box.append(el("h4","",label));
  for(const k of keys.split(" ")){
   const input=$(k),row=input.closest(".setting");
   box.append(row);
  }
  container.append(box);return box;
 }
 const bars=categories.get("bars").section,materials=root.querySelector(".material-picker");
 const barNav=el("div","material-nav");barNav.setAttribute("role","group");barNav.setAttribute("aria-label","Bar settings");
 const barSummary=el("div","look-material-summary"),currentBar=el("strong","");
 barSummary.append(el("span","","Current"),currentBar);
 bars.append(barNav,barSummary,materials);
 const pairs=materials.querySelector(".material-pairs");
 pairs.prepend(el("p","muted","Hover to preview a fill and edge together. Click to apply both."));
 for(const {button:tile,patch} of swatches){
  if(!patch.barFill||!patch.barEdge)continue;
  const caption=Object.entries(patch).map(([id,value])=>[...$(id).options].find(o=>o.value===value).text).join(" · ");
  const note=el("small","",caption);note.setAttribute("aria-hidden","true");
  tile.title=caption;tile.append(note);
 }
 const tuning=el("section","");tuning.dataset.material="tune";materials.append(tuning);
 for(const [id,name] of [["pairs","Combinations"],["barFill","Bar fill"],["barEdge","Bar edge"],["tune","Fine-tuning"]]){
  const panel=materials.querySelector('[data-material="'+id+'"]'),tab=button(name,()=>setPart(id));
  tab.dataset.part=id;barNav.append(tab);materialSections.set(id,{tab,panel});
 }
 function setPart(id){
  for(const [key,{tab,panel}] of materialSections){tab.setAttribute("aria-pressed",String(key===id));panel.hidden=id!==key;}
  materialHover=null;body.scrollTop=0;
 }
 setPart("pairs");
 group("bars","Surface","barOpacity barBrightness barIntensity barTexture barSheen materialDepth barRadius barBorder",tuning);
 group("bars","Edge","edgeIntensity edgeOpacity edgeWidth edgeSpeed edgeParticles edgeTint edgeColor effectSync effectBalance",tuning);
 group("bars","Gradient","gradientDirection customGradient gradientStart gradientEnd gaugeFade",tuning);
 for(const k of ["barFill","barEdge"]){bars.append($(k).closest(".setting"));}
 const aura=categories.get("aura").section,choices=root.querySelector(".aura-choices");
 group("aura","","auraTheme");aura.append(choices);
 group("aura","Animation","auraIntensity auraSpeed auraTexture auraFrame auraParticles");
 group("aura","Nameplate","auraPlate auraPlateStyle auraPlateMotion auraPlateOpacity auraPlateTint auraPlateColor");
 const widthRow=el("label","setting"),width=el("input"),widthWrap=el("span","visual-range"),widthValue=el("output");
 Object.assign(width,{id:"look-width",type:"range",min:320,max:640,step:1});
 widthWrap.append(width,widthValue);widthRow.append(el("b","","Meter width"),widthWrap);
 const sizing=group("layout","Size","scale rowHeight rowGap columnSpacing");
 sizing.insertBefore(widthRow,$("rowHeight").closest(".setting"));
 width.oninput=()=>{widthValue.textContent=width.value+" px";schedulePreview("width",Number(width.value));};
 width.onchange=()=>{undoDisplay=null;changePreference("width",Number(width.value));};
 group("layout","Bar layout","barShape barBasis percentBasis barDirection");
 group("layout","Row layout","meterStyle rowStyle rowOpacity rowRadius rowBorder hoverBrightness deadStyle");
 group("header","Encounter","showHeader headerStyle groupDpsSize relayHeaderOpacity showColumnLabels");
 group("header","Boss health","hpLayout relayHpHeight relayHpOpacity relayHpColor");
 const foot=group("header","Performance","footerStyle");
 // The canonical checkbox stays in Settings → Display, including display presets.
 const performance=el("input");performance.type="checkbox";performance.id="look-performance";
 performance.onchange=()=>{const src=$("showPerformance");src.checked=performance.checked;src.dispatchEvent(new Event("change"));};
 const footRow=el("label","setting");footRow.append(el("b","","Show ping and FPS"),performance);
 foot.insertBefore(footRow,$("footerStyle").closest(".setting"));
 group("colors","Transparency","opacity overall panelSurfaceOpacity");
 group("colors","Bar colors","barColorMode singleColor barSaturation barContrast customTrack trackColor trackOpacity");
 const palette=group("colors","Class colors",[...groups[6].querySelectorAll('input[id^=color_]')].map(n=>n.id).join(" "));
 palette.querySelector("h4").after(el("p","muted","Changing a class color selects the custom palette."));
 group("colors","Background and accents","panelColor panelTint panelRadius panelBorder panelBorderColor panelShadow accentColor accentStrength backgroundDarkness");
 group("colors","Text colors","customTextColors nameColor ownNameColor dpsColor cpColor shareColor clockColor totalColor");
 group("text","Size","quick-text-size nameSize numberSize headerSize smallSize");
 group("text","Typography","fontFamily numberFont fontWeight numberWeight letterSpacing textShadow textContrast");
 group("text","Numbers and icons","numberFormat rateSuffix cpPresentation classArtwork iconStyle iconSize");
 categories.get("motion").section.append(motionSection);
 group("self","Personal highlight","ownHighlight highlightColor highlightStrength highlightAnimation");
 categories.get("self").section.append(button("Explore Dynamic Aura ›",()=>openCategory("aura"),"look-link"));
 for(const node of [...groups.slice(0,7),$("bar-options"),$("panel-options")]){
  // Keep managed controls mounted so loading an older profile still works.
  node.hidden=true;
 }
 function scrollToNode(node){
  if(!node)return;
  const box=node.closest(".setting")||node;
  const top=box.getBoundingClientRect().top-body.getBoundingClientRect().top;
  body.scrollTop+=top-65;
  box.classList.remove("look-locate");
  requestAnimationFrame(()=>box.classList.add("look-locate"));
  if(!node.disabled&&node.getClientRects().length)node.focus({preventScroll:true});
  if(body.getBoundingClientRect().top>innerHeight-150)body.scrollIntoView({block:"start"});
 }
 function openCategory(id,sub="pairs",focus=true){
  appearance.select("customize");materialHover=null;
  const last=current;current=id;
  body.scrollTop=0;overview.hidden=!!id;detail.hidden=!id;
  for(const [k,{section}] of categories)section.hidden=k!==id;
  heading.textContent=headingFor(id);
  if(id==="bars")setPart(sub);
  if(id){
   recentKeys=[id,...recentKeys.filter(k=>k!==id)].slice(0,3);
   recent.replaceChildren(el("span","","Recent"),...recentKeys.map(k=>button(headingFor(k),()=>openCategory(k))));
   if(focus)back.focus({preventScroll:true});
   if(body.getBoundingClientRect().top>innerHeight-150)body.scrollIntoView({block:"start"});
  }else if(focus)categories.get(last)?.card.focus({preventScroll:true});
 }
 $("appearance-pages-customize-tab").addEventListener("click",()=>openCategory(null,"pairs",false));
 function reveal(node){
  if(!node)return false;
  const section=node.closest(".look-category");
  if(!section)return false;
  const partId=node.id==="barFill"||node.id==="barEdge"?node.id:node.closest("[data-material]")?.dataset.material;
  openCategory(section.dataset.editor,partId||"pairs",false);
  if($("motion-controls").contains(node))expandMotion(true);
  return true;
 }

 // The first screen shows three starting points and the most useful controls.
 const featured=el("div","theme-gallery look-featured"),links=el("div","look-links");
 const picks=[["original","Recommended","Balanced for everyday play"],["minimal","Minimalist","Compact, low distraction"],["standby-silk","Premium","Silk bars and scenic header"]];
 for(const [key,badge,description] of picks){
  const tile=gallery.querySelector('[data-theme-key="'+key+'"]');
  tile.prepend(el("span","look-badge",badge));tile.querySelector("small").textContent=description;featured.append(tile);
 }
 const top=el("div","look-collection");
 top.append(el("h3","","Choose a look"),button("All presets",()=>scrollToNode(gallery),"look-link"));
 const discover=el("div","look-discover");
 for(const [key,label,sub] of [["aura","Dynamic Aura"],["bars","Bar fill","barFill"],["bars","Bar edge","barEdge"],["motion","Motion"]]){
  const tile=button("",()=>openCategory(key,sub),"look-discovery");
  tile.dataset.example=sub||key;
  const art=el("span","look-example");art.setAttribute("aria-hidden","true");
  if(sub){
   const from=swatches.find(x=>x.patch[sub]===(sub==="barFill"?"cut-crystal":"fire")&&Object.keys(x.patch).length===1);
   const example=from.sample.cloneNode(true);example.classList.add("no-motion");
   example.dataset.barFill=sub==="barFill"?"cut-crystal":"solid";example.dataset.barEdge=sub==="barEdge"?"fire":"off";
   example.style.cssText="--job:#5dace5;--v-sheen:.45;--v-texture:.85;--v-angle:90deg";
   MeterRender.materialStyle(example,builtins["ember-atelier"]);art.append(example);
  }else if(key==="aura"){
   const example=auraChoices.get("divine").querySelector(".aura-sample").cloneNode(true);
   art.dataset.aura="divine";art.classList.add("aura-choice");art.append(example);
  }else art.append(el("i"),el("i"));
  tile.append(art,el("span","",label));discover.append(tile);
 }
 const save=button("Save as preset",()=>go("preset-name")),manage=button("Saved looks",()=>go("custom-preset"));
 links.append(manage,button("Automatic switching",()=>go("theme-dungeon")),button("Improve readability",()=>openCategory("text")),button("Make meter more compact",()=>openCategory("layout")));
 const other=el("h3","","More presets");
 home.prepend(top,featured,quickLook,discover,links,other,gallery);
 gallery.tabIndex=-1;
 groups[7].querySelector(".editor-group-title").textContent="Automatic preset switching";
 const actions=$("appearance-reset").parentElement,undo=$("appearance-undo"),redo=button("Redo",()=>travel(true));
 undo.hidden=false;undo.textContent="Undo";redo.id="appearance-redo";undo.onclick=()=>travel(false);
 actions.prepend(undo,redo,save);
 const compare=$("appearance-before");compare.textContent="Hold to compare";
 const past=[],future=[];
 function snapshot(){
  return {values:{...MeterLogic.appearance(prefs),width:prefs.width,standbyInfo:prefs.standbyInfo},base:appearanceBase};
 }
 function updateHistory(){
  undo.disabled=!past.length;redo.disabled=!future.length;
  undoLook=past.at(-1)?.before||null;compare.disabled=!undoLook&&!lookDraft;
 }
 function record(before){
  if(!before)return;
  const after=snapshot(),keys=Object.keys(after.values).filter(k=>before.values[k]!==after.values[k]);
  if(!keys.length&&before.base===after.base)return;
  past.push({before,after,keys});if(past.length>30)past.shift();future.length=0;updateHistory();
 }
 function travel(forward){
  const step=(forward?future:past).pop();if(!step)return;
  (forward?past:future).push(step);
  const target=forward?step.after:step.before;
  if(step.keys.includes("width")||step.keys.includes("showPerformance"))undoDisplay=null;
  // Unrelated changes to display columns, tracking and activity overrides survive.
  const patch=Object.fromEntries(step.keys.map(k=>[k,target.values[k]]));
  discardDraft(false);materialHover=null;compare.setAttribute("aria-pressed","false");
  prefs=managed({...prefs,...patch});appearanceBase=target.base;updateHistory();
  syncControls();storePrefs();paint(true);appearanceFeedback(forward?"Change reapplied.":"Change undone.");
 }
 function comparing(on){
  if(compare.disabled)return;
  compare.setAttribute("aria-pressed",String(on));compare.textContent=on?"Previous look":"Hold to compare";
  paintAppearance();
 }
 compare.onpointerdown=e=>{if(e.button===0){compare.setPointerCapture(e.pointerId);comparing(true);}};
 compare.onlostpointercapture=compare.onblur=()=>comparing(false);
 compare.onkeydown=e=>{if([" ","Enter"].includes(e.key)){e.preventDefault();if(!e.repeat)comparing(true);}};
 compare.onkeyup=e=>{if([" ","Enter"].includes(e.key))comparing(false);};

 // Track the actual preference behind each control, including the two proxies.
 const labels={barBasis:"Bar length based on",percentBasis:"Percentage shown",barSheen:"Surface reflection",barBrightness:"Base brightness",barIntensity:"Bar intensity",gaugeFade:"Opacity at bar end",ownHighlight:"Highlight my character",opacity:"Background opacity",overall:"Whole meter opacity",auraPlate:"Show nameplate",cpPresentation:"Combat power (CP)",customTrack:"Customize empty bar area",barFill:"Bar fill",barEdge:"Bar edge"};
 const help={
  barBasis:"Compare each bar with the top player or the party total.",
  percentBasis:"Choose what the percentage means independently of bar length.",
  barOpacity:"Auto follows the background opacity. Turn it off to set the bars separately.",
  overall:"Fades the entire overlay including text.",opacity:"Fades the background behind the rows.",
  gaugeFade:"Lower values fade the bar towards its tip.",barSheen:"Controls the reflected light on glossy materials.",
  auraTheme:"An animated effect on your own row. Choose Off to remove it.",
  ownHighlight:"Marks your row independently of Dynamic Aura.",effectSync:"Links animated edge timing to the bar.",
  barFill:"The material inside each player's bar.",barEdge:"The effect at the leading end of each bar.",
  "look-width":"Sets the width before overall scaling.",scale:"Resizes the entire overlay, including text and icons."
 };
 function resetKeys(keys){
  const before=snapshot(),baseline={...defaults,...builtins[appearanceBase]};
  const patch=Object.fromEntries(keys.map(key=>[key,baseline[key]]));
  if(patch.animation&&patch.animation!=="legacy")patch.motion=patch.animation!=="instant";
  discardDraft(false);materialHover=null;
  if(keys.includes("width")||keys.includes("showPerformance"))undoDisplay=null;
  prefs=managed({...prefs,...patch});record(before);
  syncControls();storePrefs();paint(true);appearanceFeedback("Restored preset values. Undo brings your changes back.");
 }
 for(const input of workspace.querySelectorAll("input[id],select[id]")){
  const id=input.id,key=input===width?"width":input===performance?"showPerformance":id;
  const row=input.closest(".setting"),category=input.closest("[data-editor]")?.dataset.editor;
  if(!category||!row||Object.hasOwn(managedMeter,key)||!(key==="width"||MeterLogic.appearanceKeys.includes(key)))continue;
  const title=row.querySelector("b")||row.querySelector(":scope > span:first-child");
  if(labels[id]&&title&&!title.children.length)title.textContent=labels[id];
  const name=labels[id]||title?.textContent.trim()||key;
  if(help[id]){row.title=help[id];input.title=help[id];}
  const revert=button("↶",()=>resetKeys([key]),"look-revert");
  revert.title="Reset "+name.toLowerCase()+" to preset";revert.setAttribute("aria-label",revert.title);
  if(id==="barFill"||id==="barEdge"){
   const line=materialSections.get(id).panel.querySelector(".material-title");
   line.querySelector("button").textContent="Reset tuning";line.append(revert);
  }else{
   const field=el("div","look-field");row.before(field);field.append(row,revert);
  }
  categories.get(category).keys.push(key);
  settings.push({input,id,key,name,category,revert});
 }
 const labelOf=id=>$(id).selectedOptions?.[0]?.textContent||$(id).value;
 function refresh(){
  width.value=prefs.width;widthValue.textContent=prefs.width+" px";performance.checked=prefs.showPerformance;
  $("quick-auto-opacity").checked=prefs.barOpacity<0;
  const baseline={...defaults,...builtins[appearanceBase]};
  const captions={
   bars:labelOf("barFill")+" · "+labelOf("barEdge"),aura:labelOf("auraTheme"),
   layout:prefs.width+" px · "+prefs.scale+"%",header:prefs.showHeader?labelOf("headerStyle"):"Header hidden",
   colors:labelOf("barColorMode")+" · "+prefs.opacity+"%",text:labelOf("fontFamily")+" · "+prefs.nameSize+"%",
   motion:labelOf("motion-preset"),self:labelOf("ownHighlight")
  };
  currentBar.textContent=captions.bars;
  for(const [id,category] of categories){
   const modified=category.keys.some(k=>prefs[k]!==baseline[k]);
   category.caption.textContent=captions[id];
   category.card.dataset.modified=String(modified);
   category.card.title=modified?"Modified from the preset":"";
  }
  for(const {key,revert} of settings)revert.hidden=prefs[key]===baseline[key];
  updateHistory();
 }
 const prerequisite={
  headerStyle:"showHeader",relayHeaderOpacity:"showHeader",footerStyle:"look-performance",singleColor:"barColorMode",
  barRadius:"barShape",iconSize:"iconStyle",panelBorderColor:"panelBorder",gradientStart:"customGradient",gradientEnd:"customGradient",
  edgeColor:"edgeTint",auraPlateColor:"auraPlateTint"
 };
 function go(id){
  let node=$(id);
  if(!node)return;
  if(id==="barFill"||id==="barEdge"){
   openCategory("bars",id,false);
   node=materialSections.get(id).panel.querySelector('[aria-pressed="true"]')||materialSections.get(id).tab;
  }else if(reveal(node)){
   if(node.closest(".setting")?.hidden){
    const parent=id==="highlightAnimation"&&prefs.animation==="instant"?"animation":prerequisite[id]||(/^edge|^effect/.test(id)?"barEdge":/^aura/.test(id)?(prefs.auraTheme==="off"?"auraTheme":"auraPlate"):
     /^track/.test(id)?"customTrack":/^highlight/.test(id)?"ownHighlight":/^relayHp/.test(id)?"hpLayout":/Color$/.test(id)?"customTextColors":"barFill");
    go(parent);appearanceFeedback("This option depends on the highlighted setting.");return;
   }
   if(id==="barOpacity"&&node.disabled)node=$("bar-opacity-auto");
  }else appearance.reveal(node);
  scrollToNode(node);
 }
 // Search includes inactive controls. Jump to their prerequisite without
 // silently enabling an effect or changing the saved look.
 const search=el("div","look-search"),query=el("input"),results=el("div","look-results");
 query.type="search";query.id="appearance-search";query.placeholder="Find a setting, color or effect…";
 query.setAttribute("aria-label","Search appearance");query.autocomplete="off";
 results.hidden=true;search.append(query,results);nav.after(search);
 const index=[];
 const preferred={transparent:"opacity",transparency:"opacity",opacity:"opacity",glow:"auraTheme",name:"nameSize",font:"fontFamily",size:"scale",boss:"hpLayout"};
 function add(name,where,keywords,visit,id){index.push({name,where,id,terms:(name+" "+keywords).toLowerCase(),visit});}
 const aliases={opacity:"transparent transparency see through background darker",overall:"transparent transparency fade",barOpacity:"transparent transparency auto",scale:"bigger smaller size zoom enlarge",fontFamily:"font typeface letters",nameSize:"name font bigger readable",barEdge:"flame glow border",barFill:"texture material",auraTheme:"glow effects my character particles",ownHighlight:"my row self me",animation:"lag performance smooth",hpLayout:"health boss hp",groupDpsSize:"party dps", "look-performance":"lag fps ping footer", "look-width":"resize wider size"};
 for(const [id,title,desc] of definitions)add(title,"Customize",desc,()=>openCategory(id));
 for(const {id,name,category,input} of settings){
  const options=input.options?[...input.options].map(o=>o.text).join(" "):"";
  add(name,headingFor(category),[id,aliases[id]||"",options].join(" "),()=>go(id),id);
 }
 for(const [id,name,terms] of [["preset-name","Save a preset","save look theme"],["custom-preset","Saved looks","manage delete rename copy"],["theme-dungeon","Automatic switching","activity dungeon dummy abyss world"],["preset-json","Share presets","import export"],["quick-text-size","Text size","font larger smaller bigger"],["motion-preset","Motion presets","animations smooth"],["standby-image","Standby photo","wallpaper image background"],["standbyScene","Background","default scene built-in wallpaper"],["nowPlaying","Now Playing","music Spotify Spicetify YouTube Music YTM Pear Desktop Apple Music"],["standby-info-ping","Standby readings","fps odyle energy ping event jitter"]]){
  add(name,(id.startsWith("standby")||id==="nowPlaying")?"Standby Card":$(id).closest("[data-editor]")?"Customize":"Presets",terms,()=>go(id));
 }
 for(const {button,patch} of swatches){
  const id=Object.keys(patch).length===1?Object.keys(patch)[0]:"pairs";
  const ice=patch.barEdge==="frost"||patch.barFill==="frosted";
  add(button.querySelector(".material-label").textContent,materialSections.get(id).tab.textContent,id+(ice?" ice frozen":""),()=>{openCategory("bars",id,false);scrollToNode(button);});
 }
 for(const [key,tile] of auraChoices){
  const name=[...$("auraTheme").options].find(o=>o.value===key).text;
  add(name,"Dynamic Aura","aura "+key,()=>{openCategory("aura","pairs",false);scrollToNode(tile);});
 }
 for(const tile of home.querySelectorAll("[data-theme-key]")){
  add(presetLabels[tile.dataset.themeKey],"Presets","theme",()=>{appearance.select("presets");scrollToNode(tile);});
 }
 function closeSearch(){results.hidden=true;}
 function find(){
  const q=query.value.toLowerCase().trim();results.replaceChildren();results.hidden=!q;
  if(!q)return;
  const matches=index.filter(item=>q.split(/\s+/).every(term=>item.terms.includes(term)));
  const score=item=>Object.hasOwn(preferred,q)&&preferred[q]===item.id?4:item.name.toLowerCase()===q?3:item.name.toLowerCase().startsWith(q)?2:item.name.toLowerCase().includes(q)?1:0;
  matches.sort((a,b)=>score(b)-score(a));
  for(const {name,where,visit} of matches.slice(0,8)){
   const option=button(name,()=>{query.value="";closeSearch();visit();});
   option.append(el("small","",where));results.append(option);
  }
  if(matches.length>8)results.append(el("small","look-more","Showing 8 of "+matches.length+" matches. Type more to narrow the list."));
  if(!matches.length)results.append(el("p","muted","No matches. Try “font”, “glow” or “opacity”."));
 }
 query.oninput=query.onfocus=find;
 search.onfocusout=e=>{if(!search.contains(e.relatedTarget))closeSearch();};
 search.onkeydown=e=>{
  const items=[...results.querySelectorAll("button")],idx=items.indexOf(e.target);
  if(e.key==="Escape"){e.preventDefault();query.value="";query.focus();closeSearch();}
  if(results.hidden)return;
  if(e.key==="Enter"&&idx<0){e.preventDefault();items[0]?.click();}
  if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();(items[idx+(e.key==="ArrowDown"?1:-1)]||query).focus();}
 };

 const hint=el("div","look-hint"),tip=el("span","","Click the preview to edit a name, bar or header.");
 const hintKey="meter-appearance-hint-v1";
 const dismiss=button("×",()=>{hint.hidden=true;void a2.storage.set(hintKey,true).catch(()=>{});});
 dismiss.setAttribute("aria-label","Dismiss preview tip");hint.append(tip,dismiss);sample.after(hint);
 async function restoreHints(){if(await a2.storage.get(hintKey).catch(()=>false))hint.hidden=true;}
 const targets=[
  [".target-hp","hpLayout","Boss health"],[".stat-average,.pace-comparison","groupDpsSize","Party DPS"],
  [".encounter-stats,.meter-summary,.meter-header","headerStyle","Header"],[".meter-footer","look-performance","Ping and FPS"],
  [".class-icon","iconStyle","Class icons"],[".name","nameSize","Player names"],[".power","cpPresentation","Combat power"],
  [".metric,.damage-col","numberFont","Damage numbers"],[".share","percentBasis","Percentage"],[".rank","rowHeight","Row height"]
 ];
 function hit(e){
  for(const [selector,id,label] of targets){
   const node=e.target.closest(selector);if(node)return {node,id,label};
  }
  const row=e.target.closest(".meter-row");
  if(!row)return {node:sample,id:"opacity",label:"Background opacity"};
  const bar=row.querySelector(".meter-bar"),rect=bar.getBoundingClientRect();
  if(Math.abs(e.clientX-(prefs.barDirection==="right"?rect.left:rect.right))<9)return {node:bar,id:"barEdge",label:"Bar edge"};
  if(row.classList.contains("own"))return {node:row,id:"auraTheme",label:"Dynamic Aura"};
  return {node:row,id:"barFill",label:"Bar fill"};
 }
 let highlighted;
 const cue=el("small","look-cue");cue.hidden=true;cue.setAttribute("aria-hidden","true");sample.parentElement.querySelector("h4").append(cue);
 function clear(){highlighted?.classList.remove("look-target");highlighted=null;cue.hidden=true;}
 sample.onpointermove=e=>{
  const {node,label}=hit(e);if(node===highlighted)return;
  highlighted?.classList.remove("look-target");highlighted=node;node.classList.add("look-target");const next="Edit "+label.toLowerCase();if(cue.textContent!==next)cue.textContent=next;cue.hidden=false;
 };
 sample.onpointerleave=clear;
 sample.addEventListener("click",e=>{e.stopPropagation();e.preventDefault();const {id}=hit(e);clear();go(id);},true);
 return {snapshot,record,refresh,restoreHints,reveal};
}
