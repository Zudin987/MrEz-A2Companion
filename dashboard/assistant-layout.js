// Desktop-only layout and accessibility. The assistant runtime stays active.
(() => {
 let previous=0,frame=null,visible=true,stopped=false,timer=null;
 const roots=()=>[document,...Array.from(document.querySelectorAll('[id^="host-"]')).map(e=>e.shadowRoot).filter(Boolean)];
 const shown=()=>!stopped&&visible&&!document.hidden&&document.documentElement.clientWidth>=30;
 let lastReport="",lastReportAt=0;
 // These reports describe local preferences, never proof of a visible native window.
 window.reportAssistant=value=>{
  const message=value?"State · "+String(value).slice(0,200):"";
  const now=Date.now();
  if(lastReport===message&&now-lastReportAt<5000)return;
  lastReport=message;lastReportAt=now;window.parent.postMessage({a2:1,companionStatus:message},"*");
 };
 window.a2?.on?.("companionQuiet",value=>{window.companionQuiet=value===true});
 // Page navigation changes visibility only; it never enables tracking or changes a preference.
 window.a2?.on?.("companionComfort",value=>{
  if(Number.isFinite(value?.volume))window.companionVolume=Math.min(100,Math.max(0,value.volume))/100;
 });
 // Transfer only presentational controls. Do not send game data, names,
 // tracking policy, calibration, file paths or notification permissions.
 const sizes=["scale","size","pulse-scale","pulse-partyScale","lock","locked","pulse-partyLock"];
 const presentation=[...sizes,"opacity","overall","pulse-opacity","pulse-partyOpacity","pulse-shakeStrength","pulse-partyShake",
  "cp","share","showNow","showDamage","showParty","showPrediction","showPerformance","playerFilter","metric",
  "visibilityMode","preserveEncounter","inkContrast","accessiblePace","meterKeys","performanceWindow",
  "standbyInfo",
  "auraPlate","auraPlateStyle","auraPlateOpacity","auraPlateMotion","auraTexture","auraFrame","auraParticles",
  "barOpacity","barIntensity","rowHeight","auraTheme","auraSpeed","auraIntensity","motion-preset","barFill","barBasis","percentBasis","ownHighlight",
  "pulse-format","pulse-font","pulse-partyFormat","pulse-partyFont","pulse-duration","pulse-reducedMotion","cooldown-layout","buff-layout","horizon","lead-minutes","volume"];
 window.a2?.on?.("companionDisplayProfile",request=>{
  if(!Number.isSafeInteger(request?.ticket)||stopped)return;
  const values={},keys=request.layout?sizes:presentation;
  const sources=roots();
  for(const key of keys){
   const field=sources.map(root=>root.getElementById(key)).find(Boolean);
   if(!field||field.disabled||!["checkbox","select-one","range"].includes(field.type))continue;
   const value=field.type==="checkbox"?field.checked:field.value;
   if(value===""||value==="custom")continue;
   values[key]=value;
   if(!request.patch||!Object.hasOwn(request.patch,key))continue;
   const next=request.patch[key];
   if(next===value||typeof next!==typeof value)continue;
   if(key==="standbyInfo"&&field.applyReadings){
    field.applyReadings(next);
    continue;
   }
   if(field.type==="checkbox")field.checked=next;
   else{
    if(next==="custom"||next===""||next.length>80)continue;
    if(field.type==="select-one"&&![...field.options].some(o=>!o.disabled&&o.value===next))continue;
    if(field.type==="range"&&(!Number.isFinite(Number(next))||Number(next)<Number(field.min)||Number(next)>Number(field.max)))continue;
    field.value=next;
    if(field.value!==next){field.value=value;continue;}
    if(field.type==="range")field.dispatchEvent(new Event("input",{bubbles:true}));
   }
   field.dispatchEvent(new Event("change",{bubbles:true}));
  }
  window.parent.postMessage({companionDisplayReply:request.ticket,values},"*");
 });
 const pageRoutes=new WeakMap();
 function organize(root){
  const q=sel=>root.querySelector(sel),get=id=>root.getElementById(id);
  const make=(tag,label)=>Object.assign(document.createElement(tag),{textContent:label});
  const field=id=>get(id)?.closest("label");
  function plain(box){
   if(!box)return;
   box.open=true;box.classList.add("ux-direct-section");
   const summary=box.querySelector(":scope > summary");
   if(summary&&!summary.hidden){const heading=make("h3",summary.textContent.trim());heading.className="ux-direct-title";summary.hidden=true;summary.after(heading);}
  }
  function pages(id,anchor,definitions){
   if(!anchor||definitions.some(([, ,nodes])=>nodes.some(node=>!node)))return;
   const nav=make("nav","");nav.id=id;nav.className="ux-page-tabs";nav.setAttribute("role","tablist");nav.setAttribute("aria-label","Assistant sections");
   const body=make("div","");body.className="ux-page-body";
   anchor.before(nav,body);
   const entries=new Map();let current;
   function select(key){
    if(!entries.has(key))return;
    current=key;
    for(const [name,{tab,pane}] of entries){const active=name===key;pane.hidden=!active;tab.setAttribute("aria-selected",String(active));tab.tabIndex=active?0:-1;}
   }
   for(const [key,label,nodes] of definitions){
    const tab=make("button",label);tab.type="button";tab.id=id+"-"+key+"-tab";tab.setAttribute("role","tab");tab.setAttribute("aria-controls",id+"-"+key);
    const pane=make("section","");pane.id=id+"-"+key;pane.className="ux-page";pane.setAttribute("role","tabpanel");pane.setAttribute("aria-labelledby",tab.id);pane.append(...nodes);
    nav.append(tab);body.append(pane);entries.set(key,{tab,pane});tab.onclick=()=>select(key);
   }
   nav.addEventListener("keydown",event=>{const keys=[...entries.keys()],i=keys.indexOf(current);const next=event.key==="ArrowRight"||event.key==="ArrowDown"?(i+1)%keys.length:event.key==="ArrowLeft"||event.key==="ArrowUp"?(i+keys.length-1)%keys.length:event.key==="Home"?0:event.key==="End"?keys.length-1:null;if(next===null)return;event.preventDefault();select(keys[next]);entries.get(keys[next]).tab.focus();});
   select(definitions[0][0]);pageRoutes.set(root,target=>{for(const [key,{pane}] of entries)if(pane.contains(target)){select(key);return;}});
  }
  function configureSummary(box,label,action="Configure"){
   const summary=box.querySelector(":scope > summary");
   if(!summary)return;
   let title=summary.querySelector(".ux-route-title"),cta=summary.querySelector(".ux-route-action");
   if(!title){title=make("span","");title.className="ux-route-title";cta=make("span","");cta.className="ux-route-action";summary.replaceChildren(title,cta);}
   title.textContent=label;cta.textContent=box.open?"Done":action;
   summary.setAttribute("aria-label",label+" — "+cta.textContent);
  }
  function fold(id,label,...nodes){
   const box=make("details","");box.id=id;box.className="surface ux-fold ux-config-route";
   nodes[0].before(box);box.append(make("summary",label),...nodes);
   box.addEventListener("toggle",()=>configureSummary(box,box.dataset.routeLabel||label,box.dataset.routeAction||"Configure"));
   configureSummary(box,label);
   return box;
  }
  if(get("pane-bosses")){
   const control=q(".callout-options");plain(control);
   // Native encounter tabs already switch the editor in place; no outer disclosure.
   const nav=q("nav.tabs"),quick=q(".raid-quick"),nativeTabs=[...nav.querySelectorAll('[role="tab"]')],panes=[...root.querySelectorAll(".pane")];nav.classList.add("ux-page-tabs");
   const overview=make("button","Overview");overview.id="tab-raid-overview";overview.type="button";overview.setAttribute("role","tab");overview.setAttribute("aria-controls","raid-overview");
   const overviewPane=make("section","");overviewPane.className="surface raid-overview-surface";overviewPane.id="raid-overview";overviewPane.setAttribute("role","tabpanel");overviewPane.setAttribute("aria-labelledby",overview.id);
   control.before(nav,overviewPane);overviewPane.append(control,quick);nav.prepend(overview);
   function showOverview(){overviewPane.hidden=false;overview.setAttribute("aria-selected","true");for(const b of nativeTabs)b.setAttribute("aria-selected","false");for(const pane of panes)pane.hidden=true;}
   overview.onclick=showOverview;
   for(const b of nativeTabs)b.addEventListener("click",()=>{overviewPane.hidden=true;overview.setAttribute("aria-selected","false");});
   pageRoutes.set(root,target=>{if(overviewPane.contains(target))overview.click();});
   showOverview();
  }else if(get("autoBoss")){
   field("mode").hidden=true;
   const live=get("rows").closest(".surface"),tracking=field("autoBoss").closest(".layout-grid"),appearance=field("mode").closest(".layout-grid");
   // Tracking scope and appearance belong to separate pages, but the live objective cards stay visible.
   pages("objective-pages",tracking,[["tracking","Tracking",[tracking]],["appearance","Appearance",[appearance]]]);
   const manual=get("manual-tracking");if(manual)plain(manual);
  }else if(get("tracker-preview-toggle")){
   const cooldown=field("cooldown-enabled").closest(".surface"),buff=field("buff-enabled").closest(".surface"),display=field("overlay").closest(".surface");
   // Both master switches remain on the overview so users can see and change each mode at once.
   const overview=make("section","");overview.className="surface";cooldown.before(overview);
   overview.append(field("cooldown-enabled"),field("buff-enabled"),field("overlay"),get("tracking-status"),get("feedback"),get("save-state"),get("buff-save-state"));
   const preview=get("tracker-preview-toggle");if(get("tracker-layout-preview").hidden)preview.click();preview.hidden=true;
   pages("tracker-pages",cooldown,[["cooldowns","Cooldowns",[cooldown]],["buffs","Buffs",[buff]],["combos","Combos",[get("combo-section")]],["appearance","Appearance",[display]]]);
  }else if(get("record-fps")){
   const recording=field("record-fps").closest(".surface"),history=get("days").closest(".surface");
   const note=make("p","The meter has its own performance footer. Use a separate panel only if you want a second readout.");note.className="muted";
   field("record-fps").before(field("overlay"),note);
   const fps=field("record-fps"),sampling=make("details","");sampling.className="ux-inline-route";sampling.append(make("summary","Advanced FPS sampling"));fps.before(sampling);sampling.append(fps);
   const link=make("button","Change meter averaging window");link.type="button";link.onclick=()=>window.parent.postMessage("companion:rolling-window","*");recording.append(link);
   // Keep live metrics above both pages, with recording switches directly available.
   pages("performance-pages",recording,[["recording","Recording & overlay",[recording]],["history","Daily history",[history]]]);
   plain(get("performance-preview"));plain(get("weekly-trend"));plain(get("history-actions"));
   plain(get("reset-display").closest("details"));
  }else if(get("radar-enabled")){
   const update=()=>{field("volume").hidden=!get("sound").checked};
   get("sound").addEventListener("change",update);update();
   // Keep the compact sample beside its appearance controls instead of behind a disclosure.
   const sample=get("radar-sample"),appearance=field("compact").closest(".surface");
   if(sample&&appearance){appearance.prepend(sample);plain(sample);}
   // Do not expose disabled maintenance actions while the dismissal state is loading.
   const maintenance=q(".maintenance"),undo=get("undo-dismissed"),clear=get("clear-dismissed");
   if(maintenance&&undo&&clear){
    undo.hidden=undo.disabled;clear.hidden=clear.disabled;
    maintenance.hidden=undo.hidden&&clear.hidden;
    plain(maintenance);
   }
  }else if(get("server-select")&&get("options")){
   const settings=get("settings"),list=get("timers").closest(".surface"),intro=get("options").closest(".surface");
   const display=make("section","");display.className="surface";
   display.append(...["show-overlay","size","horizon","lock","motion"].map(field).filter(Boolean),get("reset-display"),make("p","Restores size, time window and animation; pins, reminders and server stay unchanged."));
   const advanced=settings.querySelector("details.advanced");if(advanced)advanced.open=false;
   // Preserve the runtime's settings toggle for compatibility, but expose the real pages instead.
   get("options").hidden=true;settings.hidden=false;
   pages("timer-pages",intro,[["upcoming","Upcoming & pinned",[intro,list]],["notifications","Notifications & server",[settings]],["appearance","Appearance",[display]]]);
  }else if(get("shop-progress")){
   const section=get("align").closest(".surface");
   const box=fold("shop-adjust","Automatic shop detection",section);
   box.style.alignSelf="start";
   box.addEventListener("toggle",()=>{
    if(!box.open)delete box.dataset.focusedView;
    else box.dataset.focusedView="true";
   });
   let previous="";
   const sync=()=>{
    const step=get("shop-progress").textContent;
    const phase=get("shop-progress").dataset.phase||"loading",ready=phase==="ready",next=ready?"ready":phase==="loading"?"loading":"open";
    if(previous!==next&&next!=="loading"&&!section.contains(root.activeElement))box.open=!ready;
    previous=next;
    box.dataset.routeLabel=ready?"Automatic detection ready · no setup required":step;
    if(box.open)box.dataset.focusedView="true";
    box.dataset.routeAction=ready?"Troubleshoot":"Review";
    box.dataset.calibrationPhase=phase;
    configureSummary(box,box.dataset.routeLabel,box.dataset.routeAction);
   };
   new MutationObserver(sync).observe(get("shop-progress"),{childList:true,attributes:true,attributeFilter:["data-phase"]});sync();
  }
  // Explicit task links for optional preferences, not data/encounter disclosures.
  const optionalActions=new Map([
   ["Advanced timer settings","Configure"],["Reset standalone overlay","Review"],
   ["Preview readings","Preview"],["History actions","Manage"],
   ["Manual tracking","Configure"],["Advanced tracking & prediction","Configure"],
   ["Preview radar without a cube","Preview"],
   ["Live badge controls","Manage"],
   ["Repeat & do not disturb","Configure"],["Reset notification settings","Review"]
  ]);
  for(const detail of root.querySelectorAll("details:not(.ux-config-route):not(.ux-direct-section)")){
   const summary=detail.querySelector(":scope > summary");
   const title=summary?.textContent.trim(),action=optionalActions.get(title);
   if(!action)continue;
   detail.classList.add("ux-config-route","ux-inline-route");
   configureSummary(detail,title,action);
   detail.addEventListener("toggle",()=>configureSummary(detail,title,action));
  }
  const diagnostics=get("shop-diagnostics");
  if(diagnostics)diagnostics.hidden=true;
  const folders=[...root.querySelectorAll(".ux-fold")];
  if(folders.length>1){
   const collapse=make("button","Collapse all");collapse.type="button";collapse.hidden=true;
   const update=()=>{collapse.hidden=!folders.some(box=>box.open)};
   collapse.onclick=()=>{
    for(const box of folders){box.open=false;for(const child of box.querySelectorAll("details[open]"))child.open=false}
    folders[0].querySelector("summary").focus();update();
   };
   for(const box of folders)box.addEventListener("toggle",update);
   folders.at(-1).append(collapse);update();
  }
 }
 for(const root of roots())organize(root);
 function readouts(){
  if(!shown())return;
  const trees=roots();
  const find=sel=>trees.map(root=>root.querySelector(sel)).find(Boolean);
  const indicator=find("#shop-vision-status")||find("#tracking-status,.mapStatus,#session-status,#status,#fps-note,#source,#active-tracking-preset");
  const keys=find("#key-status");
  const voice=find("select.voiceName");
  if(voice){
   const shortcut=find(".voice-shortcut");
   if(shortcut)shortcut.hidden=!find(".tts").checked;
   window.reportAssistant(!find(".enabled").checked?"Detection paused · turn it on in Raid":
    !find(".tts").checked&&!find(".widget").checked?"Text and voice off · choose an output":indicator?.textContent||"Waiting for a mechanic");
  }else if(find("#radar-enabled")){
   const on=find("#radar-enabled").checked;
   find("#volume").closest("label").hidden=!find("#sound").checked;
   window.reportAssistant(!on?"Detection paused · enable detection":!find("#radar").checked?"Radar hidden · check sound":keys?.textContent||indicator?.textContent);
  }else if(find("#shop-progress"))window.reportAssistant(!find("#auto").checked?"Automatic badges off":find("#shop-progress").dataset.phase==="ready"?(find("#shop-live-status").textContent||"Automatic detection · waiting for the shop"):find("#shop-progress").textContent);
  else if(find("#record-fps"))window.reportAssistant((find("#overlay").checked?"Panel enabled":"Panel off")+" · FPS sampling "+(find("#record-fps").checked?"on":"off")+" · Daily recording "+(find("#record-daily").checked?"on":"off"));
  else if(find("#autoBoss"))window.reportAssistant(!find("#overlay").checked?"HP overlay off":indicator?.textContent||"Waiting for local HP");
  else if(find("#meter-general"))window.reportAssistant(!find("#overlay").checked?"Meter hidden · enable display":"");
  if(voice?.options.length)for(const row of document.querySelectorAll(".voice-list > div")){
   const name=row.querySelector("b")?.textContent.trim().toLowerCase();
   const option=[...voice.options].find(o=>name&&o.textContent.toLowerCase().includes(name));
   if(!option)continue;
   let button=row.querySelector("button");
   if(!button){
    button=document.createElement("button");button.type="button";button.textContent="Select & preview";
    button.setAttribute("aria-label","Select and preview "+name);
    button.onclick=()=>{
     voice.value=option.value;voice.dispatchEvent(new Event("change",{bubbles:true}));
     document.querySelector(".previewVoice")?.click();
    };
    row.append(button);
   }
   button.disabled=option.disabled;
  }
  const mode=find("#mode");
  if(mode)for(const b of document.querySelectorAll("[data-layout-mode]")){
   const selected=String(mode.value===b.dataset.layoutMode);
   if(b.getAttribute("aria-pressed")!==selected)b.setAttribute("aria-pressed",selected);
  }
  for(const root of trees)for(const out of root.querySelectorAll("output[data-readout]")){
   const key=out.dataset.readout;
   const input=out.dataset.readoutType==="id"?root.getElementById(key):root.querySelector("input."+key);
   if(input){const value=input.value+"%";if(out.textContent!==value)out.textContent=value}
  }
 }
 document.addEventListener("click",event=>{
  const b=event.target.closest("[data-layout-mode]"),mode=document.getElementById("mode");
  if(!mode||!b||mode.disabled)return;
  mode.value=b.dataset.layoutMode;
  mode.dispatchEvent(new Event("change",{bubbles:true}));
 });
 // Uses a small preference allowlist. Never read custom messages or user profiles.
 function inspectChanges(){
  for(const root of roots()){
   const get=id=>id.startsWith(".")?root.querySelector(id):root.getElementById(id);
   if(get("meter-general"))return;
   const standards=get("autoBoss")?{autoBoss:true,overlay:true,age:true,locked:false,avoidDuplicate:true,mode:"compact",visible:4,opacity:.95,scale:1,accent:"#dfc08a"}:
    get("radar-enabled")?{"radar-enabled":true,radar:true,sound:true,compact:false,lock:false,volume:50,opacity:100,size:100}:
    get("cooldown-enabled")?{"cooldown-enabled":false,"buff-enabled":false,overlay:false,lock:false,opacity:90,"cooldown-layout":"list","buff-layout":"list"}:
    get("shop-progress")?{auto:true,"badge-filter":"needed","hide-after":15}:
    get("record-fps")?{overlay:false,lock:false,"record-fps":true,"record-daily":false}:
    get("show-overlay")?{"show-overlay":true,lock:false,alerts:true,sound:false,motion:true,size:"normal",chime:"chime",volume:65,"lead-minutes":5,"server-select":0}:
    get("pane-bosses")?{".enabled":true,".widget":true,".tts":true,".bingoGrid":true,".size":44,".volume":65,".rate":1,".menuSize":1,".bgOpacity":85}:null;
   if(!standards)continue;
   get("changes-summary")?.remove();
   const box=Object.assign(document.createElement("section"),{id:"changes-summary",className:"surface"});
   const title=document.createElement("h3");title.textContent="Changed controls";box.append(title);
   const list=document.createElement("dl");list.className="ux-changed-list";box.append(list);
   const changes=[];
   for(const [id,value] of Object.entries(standards)){
    const control=get(id);
    if(!control||control.disabled||control.closest("[data-managed-setting]")||String(control.type==="checkbox"?control.checked:control.value)===String(value))continue;
    const label=document.createElement("dt"),reading=document.createElement("dd");
    label.textContent=control.closest("label")?.querySelector("b")?.textContent||control.getAttribute("aria-label")||id;
    reading.textContent=control.type==="checkbox"?(control.checked?"On":"Off"):control.selectedOptions?.[0]?.textContent||String(control.value);
    list.append(label,reading);
    if(["opacity","scale","size","mode","visible","compact","buff-layout","cooldown-layout","horizon",".size",".bgOpacity",".menuSize"].includes(id)
       &&["range","select-one","checkbox"].includes(control.type)){
     changes.push({control,value,prior:control.type==="checkbox"?control.checked:control.value,reading});
    }
   }
   const note=document.createElement("p");note.className="muted";
   note.textContent=(list.childElementCount?"":"No changes here. ")+"Compares main switches and display settings with new-install defaults. Excludes saved entries, calibration and custom alerts.";
   const close=document.createElement("button");close.textContent="Close";close.onclick=()=>box.remove();
   if(changes.length){
    const reset=document.createElement("button");
    reset.type="button";reset.textContent="Reset display settings";
    let restored=false;
    reset.onclick=()=>{
     for(const {control,value,prior,reading} of changes){
      if(control.disabled||!control.isConnected)continue;
      const next=restored?prior:value;
      if(control.type==="checkbox")control.checked=next;
      else{
       if(control.type==="select-one"&&![...control.options].some(o=>o.value===String(next)))continue;
       control.value=String(next);
       if(control.type==="range")control.dispatchEvent(new Event("input",{bubbles:true}));
      }
      control.dispatchEvent(new Event("change",{bubbles:true}));
      reading.textContent=control.type==="checkbox"?(control.checked?"On":"Off"):control.selectedOptions?.[0]?.textContent||control.value;
     }
     restored=!restored;
     reset.textContent=restored?"Undo display reset":"Reset display settings";
    };
    box.append(reset);
   }
   box.append(note,close);
   (root===document?document.body:root.querySelector(".module-body")).prepend(box);
   revealControl(close);return;
  }
 }
 const shortcuts={
  "raid-voice":"select.voiceName","raid-look":".size",cooldown:"#cooldown-enabled",buffs:"#buff-enabled",
  "boss-auto":"#rows","boss-layout":"#mode","shop-align":"#align","shop-filter":"#status",
  "cube-detect":"#sound","cube-look":"#size","timer-options":"#show-overlay","perf-record":"#record-daily"
 };
 // Search must never enable tracking, change a preset, start a capture or confirm an action.
 const requires={
  "sound-options":"sound","cooldown-options":"cooldown-enabled","buff-options":"buff-enabled",
  "history-export":"export-csv","standby-crop":"standby-image","history-delete-confirm":"history-delete",
  "clear-confirm":"clear","quick-text-size-field":"visual-quick",
  auraSpeed:"auraTheme",auraIntensity:"auraTheme",auraTexture:"auraTheme",auraParticles:"auraTheme",auraFrame:"auraTheme",
  barTexture:"barFill",barSheen:"barFill",customGradient:"barFill",gradientDirection:"barFill",
  gradientStart:"customGradient",gradientEnd:"customGradient",singleColor:"barColorMode",iconSize:"iconStyle",
  barRadius:"barShape",highlightAnimation:"ownHighlight",highlightColor:"ownHighlight",highlightStrength:"ownHighlight",
  headerStyle:"showHeader",footerStyle:"showPerformance",standbyScale:"standbyFollowScale",standbyOpacity:"standbyFollowOpacity",
  standbyBrightness:"standbyPhoto",standbyTint:"standbyPhoto",standbyTintAmount:"standbyPhoto",standbyImageOpacity:"standbyPhoto",
  standbyNameFont:"standbyIdentity",standbyNameSize:"standbyIdentity",standbyPowerFont:"standbyIdentity",standbyPowerSize:"standbyIdentity",standbyIcon:"standbyIdentity"
 };
 function revealControl(target){
  const root=target.getRootNode(),find=id=>root.getElementById(id);
  const shopView=find("shop-adjust");
  if(shopView?.dataset.focusedView==="true"&&!shopView.contains(target)){delete shopView.dataset.focusedView;shopView.open=false;}
  pageRoutes.get(root)?.(target);
  if(target.id==="mode"&&root.querySelector("[data-layout-mode]"))target=root.querySelector('[data-layout-mode][aria-pressed="true"]')||root.querySelector("[data-layout-mode]");
  if(target.matches('[role=tab][aria-selected=false]'))target.click();
  const meterPanel=target.closest('[id^="meter-panel-"][role="tabpanel"]');
  if(meterPanel?.hidden)find(meterPanel.getAttribute("aria-labelledby"))?.click();
  window.revealMeterEditor?.(target);
  // Pulse Advanced Custom has nested category tabs. Reveal the outer tab first.
  const pulsePanel=target.closest(".pulse-panel");
  if(pulsePanel?.hidden)find(pulsePanel.getAttribute("aria-labelledby"))?.click();
  const panel=target.closest("[role=tabpanel]");
  if(panel?.hidden){const tab=find(panel.getAttribute("aria-labelledby"));if(tab&&!tab.disabled)tab.click();else{window.reportAssistant?.("Settings unavailable · restart or recover your profile");return;}}
  if(target.closest("#settings")?.hidden)find("options")?.click();
  if(target.id==="appearance-preset"){target=find("appearance-pages-presets-tab")||find("all-looks");target.click();}
  if(target.closest("#quick-text-size-field"))find("visual-advanced")?.click();
  else if(target.closest(".appearance-options")&&!target.getClientRects().length)find("visual-advanced")?.click();
  let message="";
  function guide(id,why){
   const parent=find(id);
   if(parent){target=parent;message=why;}
  }
  if(target.closest(".pulse-panel")&&target.closest(".pulse-control")?.hidden){
   const dependency={"pulse-layout":"pulse-displayMode","pulse-stackSpacing":"pulse-displayMode","pulse-transition":"pulse-displayMode","pulse-showRate":"pulse-displayMode","pulse-effect":"pulse-reducedMotion","pulse-shakeStrength":"pulse-reducedMotion","pulse-partyShake":"pulse-reducedMotion","pulse-partyNormalColor":"pulse-partyColorTheme","pulse-partyCriticalColor":"pulse-partyColorTheme","pulse-normalColor":"pulse-colorTheme","pulse-criticalColor":"pulse-colorTheme","pulse-strongColor":"pulse-colorTheme","pulse-heavyColor":"pulse-colorTheme"};
   const key=dependency[target.id];
   if(key&&find(key))guide(key,"This control depends on the highlighted option. Your settings are unchanged.");
  }
  if(target.id==="pulse-displayMode"||target.id==="pulse-colorTheme"||target.id==="pulse-partyColorTheme"){
   const selector=target.id==="pulse-displayMode"?"[data-placement][aria-pressed=true]":target.id==="pulse-partyColorTheme"?"[data-party-palette][aria-pressed=true]":"[data-palette][aria-pressed=true]";
   target=root.querySelector(selector)||target;
  }
  if(target.closest(".pulse-color-details")&&!target.closest(".pulse-color-details").hidden)target.closest(".pulse-color-details").open=true;
  if(target.id==="view"&&!target.getClientRects().length){
   target=root.querySelector(".event-tabs:not([hidden]) [aria-pressed=true]")||root.querySelector("#event-browse")||target;
  }
  if(target.closest(".history-browser")&&find("history-back")?.getClientRects().length&&!target.closest(".history-browser").getClientRects().length){
   guide("history-back","Return to Encounters to use the history filters. Your selected fight is unchanged.");
  }else if(target.closest("#history-report")&&find("history-report").hidden){
   guide("history-search","Choose a saved fight first. Its details include comparisons, notes, reports and run labels.");
  }else if(target.closest("#history-custom")&&find("history-custom").hidden){
   guide("history-period","Choose Custom dates to set a start or end date.");
  }else if(target.closest("#manual-tracking")&&find("manual-tracking").hidden){
   guide("rows","Manual pinning is available in the Abyss. A pin still needs nearby HP updates.");
  }else if(target.id==="refresh-feed"&&target.hidden){
   guide("server-select","Community reports are enabled automatically. Select a server to refresh its reports.");
  }else if(target.disabled&&/^preset-(load|copy|delete|rename)$/.test(target.id)){
   guide("custom-preset","Choose a saved appearance first, or name and save the current look.");
  }else if(target.id==="preset-reapply"&&!target.getClientRects().length){
   guide("all-looks","Reapply becomes available after changing a preset.");
  }else if((target.id==="appearance-undo"||target.id==="appearance-before")&&(target.hidden||target.disabled)){
   guide("all-looks","Change the appearance first to compare or undo it.");
  }else if(["clear-all","resume-discovery"].includes(target.id)&&target.hidden){
   guide("autoBoss",target.id==="clear-all"?"There are no tracked bosses to dismiss.":"There are no dismissed bosses to show.");
  }else if(["undo-dismissed","clear-dismissed"].includes(target.id)&&target.hidden){
   guide("test-alert","There are no eligible dismissals to restore. Use × on the radar to dismiss a cube.");
  }else if(target.id==="history-index"&&target.hidden){
   guide("history-player","No older fights need indexing. Use the player filter to search saved encounters.");
  }else if(target.id==="volume"&&find("radar-enabled")&&!find("sound")?.checked){
   guide("sound","Turn on the alert sound to adjust its volume.");
  }else if(target.id==="retry-radar"&&target.hidden){
   guide("test-alert","Restart is available after a radar error.");
  }
  pageRoutes.get(root)?.(target);
  for(let depth=0;depth<4;depth++){
   for(let p=target.parentElement;p;p=p.parentElement)if(p.tagName==="DETAILS")p.open=true;
   if(target.getClientRects().length)break;
   const parent=target.closest("[hidden]"),key=requires[target.id]||requires[parent?.id];
   if(!key||!find(key))break;
   target=find(key);pageRoutes.get(root)?.(target);message="This setting depends on the highlighted option. Your settings are unchanged.";
  }
  if(!target.getClientRects().length){
   target=panel?.querySelector("h2,h3,summary")||root.querySelector("h2,summary");
   message="This control appears when the relevant data or options are available.";
  }
  if(!target)return;
  if(target.id==="barOpacity"&&target.disabled&&find("bar-opacity-auto")?.checked){
   target=find("bar-opacity-auto");
   message="Turn off Auto to choose a fixed bar opacity.";
  }
  if(target.disabled){
   message=target.title||"This option is currently unavailable. Check the settings above it.";
   target=target.closest("label,.toolbar,.appearance-buttons")||target.parentElement;
  }
  root.querySelector(".jump-note")?.remove();
  if(message){
   const note=document.createElement("p");note.className="jump-note";note.setAttribute("role","status");note.textContent=message;
   (target.closest("label,.toolbar")||target).after(note);
  }
  if(!target.matches("button,input,select,textarea,summary"))target.tabIndex=-1;
  target.focus({preventScroll:true});
  target.scrollIntoView({block:"center",behavior:"instant"});
  target.dispatchEvent(new Event("companion-reveal",{bubbles:true,composed:true}));
 }
 window.a2?.on?.("companionTask",task=>{
  if(typeof task!=="string")return;
  if(task==="changes"){inspectChanges();return;}
  const direct=task.match(/^control-(id|class):([A-Za-z][A-Za-z0-9_-]{0,79})$/);
  const selector=direct?(direct[1]==="id"?"#":".")+direct[2]:
   task==="preview"?".test,#preview,#test-alert,#tracker-preview-toggle,#performance-preview > summary":
   task.startsWith("focus:")?shortcuts[task.slice(6)]:"";
  if(!selector)return;
  let target=roots().map(root=>root.querySelector(selector)).find(Boolean);
  if(task==="preview"&&target?.id==="test-alert"&&target.disabled){
   const sample=target.getRootNode().getElementById("radar-sample");
   if(sample){sample.open=true;target=sample.querySelector(".ux-direct-title")||sample.querySelector("summary");}
  }
  if(!target)return;
  if(task==="preview"&&target.id==="tracker-preview-toggle"){if(target.getAttribute("aria-expanded")!=="true")target.click();target=target.getRootNode().getElementById("tracker-layout-preview")||target;}
  if(task==="preview"&&target.parentElement.id==="performance-preview"){target.parentElement.open=true;target=target.parentElement.querySelector(".ux-direct-title")||target;}
  revealControl(target);
 });
 let reveal=null;
 document.addEventListener("companion-reveal",e=>{
  reveal=e.composedPath()[0]||e.target;
  request();
 });
 function measure(){
  frame=null;
  if(!shown())return;
  readouts();
  const h=Math.ceil(document.body.getBoundingClientRect().height+4);
  const target=reveal;
  reveal=null;
  if(!Number.isFinite(h)||h<20||(!target&&Math.abs(previous-h)<3))return;
  previous=h;
  const message={a2:1,companionHeight:h};
  if(target?.isConnected&&target.getClientRects().length){
   window.scrollTo(0,0);
   message.sectionTop=target.getBoundingClientRect().top+window.scrollY;
  }
  window.parent.postMessage(message,"*");
 }
 function request(){if(shown()&&frame===null)frame=requestAnimationFrame(measure)}
 const observer=new ResizeObserver(request);observer.observe(document.body);
 const tabs=document.querySelector('[role="tablist"]');
 function tabStops(){for(const b of tabs?.querySelectorAll('[role="tab"]')||[])b.tabIndex=b.getAttribute("aria-selected")==="true"?0:-1}
 const tabObserver=new MutationObserver(tabStops);
 if(tabs){
  tabStops();tabObserver.observe(tabs,{subtree:true,attributes:true,attributeFilter:["aria-selected"]});
  if(!tabs.id.endsWith("-pages")||tabs.id==="raid-pages")tabs.addEventListener("keydown",e=>{
   if(e.defaultPrevented)return;
   const buttons=Array.from(tabs.querySelectorAll('[role="tab"]:not([disabled])'));
   const i=buttons.indexOf(e.target);if(i<0||!buttons.length)return;
   let n;
   if(e.key==="ArrowRight")n=(i+1)%buttons.length;
   else if(e.key==="ArrowLeft")n=(i+buttons.length-1)%buttons.length;
   else if(e.key==="Home")n=0;else if(e.key==="End")n=buttons.length-1;else return;
   e.preventDefault();buttons[n].click();buttons[n].focus();
  });
 }
 addEventListener("resize",request);addEventListener("load",request);addEventListener("input",request);addEventListener("change",request);
 document.addEventListener("visibilitychange",request);
 // The native host provides visibility separately from document.visibilityState.
 window.a2?.on?.("visible",value=>{visible=value!==false;if(visible){previous=0;request()}else if(frame!==null){cancelAnimationFrame(frame);frame=null}syncReadoutTimer()});
 // Programmatic preference restoration may not dispatch an input event.
 function syncReadoutTimer(){if(shown()&&!document.body.classList.contains("cleric-page")){if(timer===null)timer=setInterval(readouts,1000);readouts();}else if(timer!==null){clearInterval(timer);timer=null;}}
 document.addEventListener("visibilitychange",syncReadoutTimer);syncReadoutTimer();
 addEventListener("pagehide",()=>{stopped=true;clearInterval(timer);if(frame!==null)cancelAnimationFrame(frame);observer.disconnect();tabObserver.disconnect()},{once:true});
 request();
})();
// Keyboard events cannot bubble out of a sandboxed assistant.
document.addEventListener("keydown",event=>{
 if(!event.isTrusted||event.defaultPrevented||event.altKey||event.shiftKey||!(event.ctrlKey||event.metaKey)||event.key.toLowerCase()!=="k")return;
 event.preventDefault();
 window.parent.postMessage("companion:quick-navigation","*");
});


