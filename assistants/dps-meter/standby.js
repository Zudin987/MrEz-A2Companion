const StandbyCard = (() => {
  const sample = "assets/standby.webp";
  // Leave room for JSON framing under the widget bridge's 64 KiB message cap.
  const maxWallpaperLength = 48000;
  const cards = new WeakMap();
  const el = MeterRender.el;
  const classes = {11:"Gladiator",12:"Templar",13:"Assassin",14:"Ranger",15:"Sorcerer",16:"Elementalist",17:"Cleric",18:"Chanter",19:"Brawler"};
  const localized = {검성:11,수호성:12,살성:13,궁성:14,마도성:15,정령성:16,치유성:17,호법성:18,권성:19};
  function classLabel(id, name) {
    if (classes[id]) return classes[id];
    if (classes[localized[name]]) return classes[localized[name]];
    const key = MeterLogic.job(name);
    return Object.values(classes).find(v => MeterLogic.job(v) === key) || "";
  }

  function put(node, value) {
    if (node.textContent !== value) node.textContent = value;
  }

  function stat(label, className = "") {
    const group = el("div", "standby-stat");
    const value = el("dd", className);
    group.append(el("dt", "", label), value);
    return { group, value };
  }

  function create(root) {
    const card = el("section", "standby-card");
    card.setAttribute("aria-label", "Character standby");
    const portrait = el("div", "standby-portrait");
    const wallpaper = el("img", "standby-wallpaper");
    wallpaper.alt = "";
    wallpaper.src = sample;
    wallpaper.addEventListener("error", () => {
      if (wallpaper.getAttribute("src") !== sample) wallpaper.src = sample;
    });
    const identity = el("div", "standby-identity");
    const job = el("p", "standby-job");
    const jobIcon = el("img", "standby-class-icon");
    jobIcon.alt = ""; jobIcon.hidden = true;
    jobIcon.addEventListener("error", () => { jobIcon.hidden = true; });
    const jobLabel = el("span", "");
    job.append(jobIcon, jobLabel);
    const name = el("h2", "standby-name");
    const power = el("strong", "");
    const powerLine = el("p", "standby-power", "Combat Power ");
    powerLine.append(power);
    identity.append(job, name, powerLine);
    portrait.append(wallpaper, identity);
    const settings = MeterRender.action("settings", "Open DPS Meter settings", () => cards.get(root)?.onSettings?.());
    settings.className = "standby-settings";
    settings.hidden = true;
    portrait.append(settings);
    const last=el("button","standby-last","Last encounter");last.type="button";last.title="Show last encounter";last.hidden=true;last.addEventListener("pointerdown",e=>e.stopPropagation());last.addEventListener("dblclick",e=>e.stopPropagation());last.onclick=()=>cards.get(root)?.onLast?.();portrait.append(last);

    const stats = el("dl", "standby-stats");
    const energy = stat("Odyle Energy", "standby-energy-value");
    const ping = stat("Ping", "standby-reading reading-now");
    const averagePing = stat("Average ping", "standby-reading reading-average");
    const fps=stat("FPS","standby-reading reading-fps"),averageFps=stat("Average FPS","standby-reading reading-average-fps"),jitter=stat("Jitter","standby-reading reading-jitter"),event=stat("Next event","standby-reading reading-event");
    const groups={energy:energy.group,ping:ping.group,average:averagePing.group,fps:fps.group,avgfps:averageFps.group,jitter:jitter.group,event:event.group};
    const basic = el("span", "");
    const cap = el("span", "standby-unit");
    const charged = el("span", "standby-unit standby-charge");
    const track = el("div", "standby-energy-track");
    const fill = el("span", "");
    track.setAttribute("aria-hidden", "true");
    track.append(fill);
    energy.value.append(basic, cap, charged, track);
    stats.append(...Object.values(groups));
    const readings=el("div","standby-readings"),livePve=MeterRender.createLivePveStats();readings.append(stats,livePve.root);
    const pvp=el("section","standby-pvp");pvp.hidden=true;pvp.setAttribute("aria-label","PvP session");const pvpHead=el("div","standby-pvp-head"),pvpLabel=el("strong","","PvP session"),pvpClose=MeterRender.action("hide","Collapse PvP counter",()=>{});pvpClose.className="standby-pvp-close";pvpClose.title="Collapse PvP counter (recording continues)";pvpClose.setAttribute("aria-label","Collapse PvP counter");pvpClose.onpointerdown=e=>e.stopPropagation();pvpClose.ondblclick=e=>e.stopPropagation();pvpClose.onclick=()=>cards.get(root)?.onPvpClose?.();pvpHead.append(pvpLabel,pvpClose);const kda=el("div","standby-pvp-grid");const pvpStats={};for(const [key,label] of [["kill","Kills"],["death","Deaths"],["assist","Est. assists"]]){const group=el("div","standby-pvp-stat "+key),count=el("strong","","0"),total=el("small","","0 total");group.append(el("span","",label),count,total);kda.append(group);pvpStats[key]={count,total};}pvp.append(pvpHead,kda);card.append(portrait,readings,pvp);
    root.append(card);
    const nodes = { readings,livePve,pvp,pvpLabel,pvpClose,pvpStats,card,portrait,identity,stats,energyGroup:energy.group,wallpaper, jobIcon, jobLabel, settings, last, name, power, basic, cap, charged, track, fill, ping:ping.value,averagePing:averagePing.value,averageLabel:averagePing.group.firstElementChild,groups,fps:fps.value,averageFps:averageFps.value,averageFpsLabel:averageFps.group.firstElementChild,jitter:jitter.value,event:event.value,eventLabel:event.group.firstElementChild };
    cards.set(root, nodes);
    return nodes;
  }

  function profile(character, telemetry, windowSeconds, now = Date.now()) {
    const name = typeof character?.name === "string" ? character.name.trim() : "";
    const energy = character?.odyleEnergy;
    const membership = character?.membershipEnds;
    const period=MeterLogic.performanceWindow(windowSeconds);
    const averages=MeterLogic.rollingPerformance(telemetry,period);
    const sample = value => Number.isFinite(value) && value >= 0 ? Math.round(value) : null;
    return {
      name, job:classLabel(character?.classId, character?.class), power:character?.combatPower ?? null,livePveStats:MeterLogic.livePveStats(character,telemetry),
      basic:energy?.basic ?? null, charged:energy?.charged ?? null,
      cap:Number.isFinite(membership) && membership >= 0 ? (membership > now ? 840 : 560) : null,
      transition:telemetry?.rollingPerformance?.transition===true,pingAt:sample(telemetry?.rollingPerformance?.pingAt),ping:sample(telemetry?.ping),averagePing:sample(averages.ping??(period===600?telemetry?.averagePing:null)),
      fps:sample(telemetry?.fps),averageFps:sample(averages.fps),jitter:sample(telemetry?.rollingPerformance?.jitter??telemetry?.jitter),
      nextEvent:telemetry?.nextEvent&&Number.isFinite(telemetry.nextEvent.at)&&telemetry.nextEvent.at>now&&now-telemetry.nextEvent.seen<6000?{name:telemetry.nextEvent.name,remaining:Math.max(0,telemetry.nextEvent.at-now)}:null,
      performanceWindow:period,
    };
  }

  function applyCard(root,nodes,prefs){
    const look={...MeterLogic.appearanceDefaults,...prefs};
    const opacity=look.standbyFollowOpacity?prefs.opacity:look.standbyOpacity;
    const scale=look.standbyFollowScale?prefs.scale:look.standbyScale;
    MeterRender.applyAppearance(root,{...prefs,scale,opacity,overall:look.standbyFollowOpacity?prefs.overall:100});
    root.classList.toggle("no-motion",prefs.motion===false||prefs.animation==="instant");
    const signature=[...Object.keys(MeterLogic.standbySpecs).map(k=>look[k]),prefs.standbyInfo].join("|");
    if(nodes.signature===signature)return;
    nodes.signature=signature;
    const vars={
      radius:look.standbyRadius+"px",accent:look.standbyAccent,panel:look.standbyPanel,
      brightness:look.standbyBrightness/100,tint:look.standbyTint,amount:look.standbyTintAmount+"%",
      photo:look.standbyImageOpacity/100,idle:look.standbyIdleOpacity/100,hover:look.standbyHoverOpacity/100,
      icon:look.standbyIcon+"px",name:look.standbyNameSize/100,power:look.standbyPowerSize/100,
      "name-font":look.standbyNameFont==="default"?"":MeterRender.fonts[look.standbyNameFont],
      "power-font":look.standbyPowerFont==="default"?"":MeterRender.fonts[look.standbyPowerFont]
    };
    for(const [key,value] of Object.entries(vars))nodes.card.style.setProperty("--card-"+key,String(value));
    nodes.card.classList.toggle("custom-panel",look.standbyPanel!=="#191f29");
    nodes.card.classList.toggle("custom-accent",look.standbyAccent!=="#e8cc9c");
    nodes.wallpaper.hidden=!look.standbyPhoto;
    nodes.identity.hidden=!look.standbyIdentity;
    const chosen=MeterLogic.standbySelection(prefs.standbyInfo,look);
    for(const [key,group] of Object.entries(nodes.groups)){group.hidden=!chosen.includes(key);group.classList.toggle("first-reading",key===chosen[0]);}
    nodes.stats.hidden=!chosen.length;
    nodes.readings.style.setProperty("--reading-min",Math.max(88,chosen.length*82)+"px");
    nodes.stats.classList.toggle("limited",chosen.length<3);
    nodes.stats.style.gridTemplateColumns=chosen.length?"repeat("+chosen.length+", minmax(0,1fr))":"";
    nodes.portrait.classList.toggle("no-photo",!look.standbyPhoto);
    nodes.portrait.classList.toggle("stats-only",!look.standbyPhoto&&!look.standbyIdentity&&!nodes.stats.hidden);
    root.style.setProperty("--standby-radius",vars.radius);
    root.style.setProperty("--standby-idle",String(vars.idle));
    root.style.setProperty("--standby-hover",String(vars.hover));
  }
  function render(root, data, prefs, onSettings,onLast,onPvpClose) {
    const nodes = cards.get(root) || create(root);
    applyCard(root,nodes,prefs);
    const statsVisible=MeterRender.updateLivePveStats(nodes.livePve,data.livePveStats,prefs,"standby");
    nodes.readings.classList.toggle("has-live-pve",statsVisible);
    nodes.readings.hidden=nodes.stats.hidden&&!statsVisible;
    nodes.pvp.hidden=!data.pvp;nodes.onPvpClose=onPvpClose;nodes.pvpClose.hidden=!onPvpClose||prefs.lock===true;if(data.pvp){put(nodes.pvpLabel,"PvP session · "+data.pvp.location);for(const [key,n] of Object.entries(nodes.pvpStats)){put(n.count,Number(data.pvp.counts[key]||0).toLocaleString());put(n.total,Number(data.pvp.total[key]||0).toLocaleString()+" total");}}
    put(nodes.name, data.name || "Your character");
    nodes.name.title = data.name || "";
    const label = classLabel(data.classId, data.job);
    put(nodes.jobLabel, label || "Class unavailable");
    const file = MeterRender.iconFiles[MeterLogic.job(label)];
    const src = file ? MeterRender.classImage(file,prefs.classArtwork) : "";
    if ((nodes.jobIcon.getAttribute("src") || "") !== src) {
      nodes.jobIcon.hidden = !file;
      if (file) nodes.jobIcon.src = src; else nodes.jobIcon.removeAttribute("src");
    }
    nodes.onSettings = onSettings;
    nodes.settings.hidden = !onSettings || prefs.lock === true;
    nodes.onLast=onLast;nodes.last.hidden=!onLast||prefs.lock===true;
    const power = data.power;
    put(nodes.power, Number.isFinite(power) && power > 0
      ? (power >= 1e6 ? (power / 1e6).toFixed(1) + "M" : (power / 1000).toFixed(1) + "K")
      : "—");
    const known = Number.isFinite(data.basic) && data.basic >= 0;
    const hasCap = known && Number.isFinite(data.cap) && data.cap > 0;
    put(nodes.basic, known ? String(data.basic) : "—");
    put(nodes.cap, hasCap ? " / " + data.cap : "");
    put(nodes.charged, Number.isFinite(data.charged) && data.charged > 0 ? " +" + data.charged : "");
    nodes.charged.title = data.charged > 0 ? data.charged + " charged Odyle Energy" : "";
    nodes.track.hidden = !hasCap;
    BarMotion.set(nodes.fill,hasCap?data.basic/data.cap:0,{key:String(data.name??"")+":"+String(data.cap??"")+":"+hasCap,enabled:hasCap&&prefs.motion!==false&&prefs.animation!=="instant",duration:240});
    put(nodes.averageLabel, MeterLogic.performanceLabel(data.performanceWindow)+" avg ping");
    MeterRender.updateTelemetry(nodes.ping,"ping",data.ping," ms");
    if(data.transition&&!Number.isFinite(data.ping))put(nodes.ping,"Loading…");
    if(Number.isFinite(data.ping)&&Number.isFinite(data.pingAt))nodes.ping.title+=" · Measured "+new Date(data.pingAt).toLocaleTimeString()+" · "+Math.max(0,Math.floor((Date.now()-data.pingAt)/1000))+"s ago";
    MeterRender.updateTelemetry(nodes.averagePing,"ping",data.averagePing," ms");
    put(nodes.averageFpsLabel,MeterLogic.performanceLabel(data.performanceWindow)+" avg FPS");
    MeterRender.updateTelemetry(nodes.fps,"fps",data.fps," FPS");
    MeterRender.updateTelemetry(nodes.averageFps,"fps",data.averageFps," FPS");
    MeterRender.updateTelemetry(nodes.jitter,"jitter",data.jitter," ms");
    if(data.transition){put(nodes.fps,"Loading…");if(!Number.isFinite(data.jitter))put(nodes.jitter,"Loading…");}
    put(nodes.eventLabel,data.nextEvent?.name||"Next event");
    nodes.eventLabel.title=data.nextEvent?.name||"Pin or resume an upcoming event in Event Timers";
    const remaining=data.nextEvent?.remaining;
    put(nodes.event,Number.isFinite(remaining)?(remaining>=3600000?Math.floor(remaining/3600000)+"h "+String(Math.floor(remaining/60000)%60).padStart(2,"0")+"m":MeterLogic.elapsed(remaining)):"—");
  }

  function validWallpaper(value) {
    return typeof value === "string" && value.length <= maxWallpaperLength && /^data:image\/(?:webp|jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/.test(value);
  }

  // A widget can be recreated during an update or receive its first state
  // before the settings frame can answer. Retry until a valid response arrives.
  function wallpaperDelivery(post, apply, schedule=setTimeout, cancel=clearTimeout) {
    let revision=0, value=null, timer=null, attempts=0, needed=false, disposed=false;
    const stop=()=>{if(timer!==null)cancel(timer);timer=null;};
    function request(){
      if(disposed||!needed||!revision||value||timer!==null||attempts>=6)return;
      const requested=revision;
      const delay=[750,1250,2000,4000,8000,12000][attempts++];
      timer=schedule(()=>{timer=null;request();},delay);
      try{Promise.resolve(post(requested)).catch(()=>{});}catch{}
    }
    return {
      sync(next,visible){
        if(disposed)return;
        next=Number.isSafeInteger(next)&&next>0?next:0;
        if(next!==revision){stop();revision=next;value=null;attempts=0;}
        needed=!!visible;
        if(!needed){stop();attempts=0;}else request();
        apply(value);
      },
      receive(next,photo){
        if(disposed||!revision||next!==revision||!validWallpaper(photo))return false;
        value=photo;stop();apply(value);return true;
      },
      dispose(){disposed=true;stop();value=null;}
    };
  }

  function setWallpaper(root, value, scene="auto") {
    // Share the same validated image with the combat portrait, even before
    // a Standby Card has been created in this root.
    const custom = scene==="auto" && validWallpaper(value);
    const builtIn = ["celestial","crimson","astral","jade"].includes(scene);
    const src = custom ? value : builtIn ? "assets/scenes/"+scene+".webp" : sample;
    const image = custom || builtIn ? 'url("' + src + '")' : "";
    if (root.style.getPropertyValue("--standby-header-image") !== image) {
      if (image) root.style.setProperty("--standby-header-image", image);
      else root.style.removeProperty("--standby-header-image");
    }
    const nodes = cards.get(root);
    if (nodes && nodes.wallpaper.getAttribute("src") !== src) nodes.wallpaper.src = src;
  }

  async function readWallpaper(file, width=398) {
    const supportedType=/^image\/(png|jpeg|webp)$/.test(file.type);
    if(file.size>12*1024*1024||!supportedType)throw new Error("Choose a PNG, JPG, or WebP image up to 12 MB.");
    // The packaged plugin permits data: images in its content security policy.
    const url=await new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(String(reader.result));
      reader.onerror=()=>reject(new Error("Could not read the selected image."));
      reader.onabort=()=>reject(new Error("Image selection was cancelled."));
      reader.readAsDataURL(file);
    });
    const image=new Image();
    try {
      image.src=url;
      await image.decode().catch(()=>{throw new Error("The image could not be decoded.");});
      if(!image.naturalWidth||!image.naturalHeight||image.naturalWidth*image.naturalHeight>40000000)throw new Error("Choose an image smaller than 40 megapixels.");
      const get=id=>document.getElementById(id);
      const panel=get("standby-crop"),canvas=get("crop-canvas"),ctx=canvas.getContext("2d"),zoom=get("crop-zoom"),x=get("crop-x"),y=get("crop-y"),rotate=get("crop-rotate"),reset=get("crop-reset"),cancel=get("crop-cancel"),apply=get("crop-apply"),error=get("crop-error");
      const ratio=(Math.max(320,Math.min(640,Number(width)||398))-2)/102;
      canvas.width=640;canvas.height=Math.round(canvas.width/ratio);
      let turn=0,drag=null;const fit=get("crop-fit");
      function geometry(w,h){
        const odd=turn%2===1,iw=odd?image.naturalHeight:image.naturalWidth,ih=odd?image.naturalWidth:image.naturalHeight;
        const scale=(fit.value==="fit"?Math.min(w/iw,h/ih):Math.max(w/iw,h/ih))*Number(zoom.value);
        const dx=Math.max(0,(iw*scale-w)/2),dy=Math.max(0,(ih*scale-h)/2);
        return {scale,dx,dy};
      }
      function draw(target,w,h){
        const {scale,dx,dy}=geometry(w,h);
        target.setTransform(1,0,0,1,0,0);target.clearRect(0,0,w,h);if(fit.value==="fit"){target.fillStyle="#17202a";target.fillRect(0,0,w,h);}target.save();
        target.translate(w/2+dx*Number(x.value)/100,h/2+dy*Number(y.value)/100);
        target.rotate(turn*Math.PI/2);target.scale(scale,scale);
        target.drawImage(image,-image.naturalWidth/2,-image.naturalHeight/2);target.restore();
      }
      function paint(){draw(ctx,canvas.width,canvas.height);}
      function resetValues(){fit.value="fill";zoom.value="1";x.value=y.value="0";turn=0;paint();}
      function encode(){
        const out=document.createElement("canvas"),c=out.getContext("2d");
        for(const size of [960,720,520,360,240]){
          out.width=size;out.height=Math.max(1,Math.round(size/ratio));draw(c,out.width,out.height);
          for(const quality of [.82,.63,.45]){const data=out.toDataURL("image/webp",quality);if(validWallpaper(data))return data;}
        }
        throw new Error("The cropped image could not fit the overlay.");
      }
      return await new Promise(resolve=>{
        const controller=new AbortController(),listen=(node,event,fn,options={})=>node.addEventListener(event,fn,{...options,signal:controller.signal});
        const finish=value=>{controller.abort();drag=null;panel.hidden=true;canvas.width=canvas.height=1;resolve(value);};
        for(const node of [zoom,x,y])listen(node,"input",paint);listen(fit,"change",()=>{zoom.value="1";x.value=y.value="0";paint();});
        listen(rotate,"click",()=>{turn=(turn+1)%4;x.value=y.value="0";paint();});
        listen(reset,"click",resetValues);listen(cancel,"click",()=>finish(null));
        listen(apply,"click",()=>{try{finish(encode());}catch(e){error.textContent=e.message;}});
        listen(panel,"keydown",e=>{if(e.key==="Escape"){e.preventDefault();finish(null);}if(e.key==="Tab"){const controls=[...panel.querySelectorAll("button:not([disabled]),input:not([disabled]),select:not([disabled])")];if(e.shiftKey&&document.activeElement===controls[0]){e.preventDefault();controls.at(-1).focus();}else if(!e.shiftKey&&document.activeElement===controls.at(-1)){e.preventDefault();controls[0].focus();}}});
        listen(canvas,"wheel",e=>{e.preventDefault();zoom.value=String(Math.max(1,Math.min(4,Number(zoom.value)-Math.sign(e.deltaY)*.1)));paint();},{passive:false});
        listen(canvas,"pointerdown",e=>{if(e.button!==0)return;const rect=canvas.getBoundingClientRect();drag={id:e.pointerId,x:e.clientX,y:e.clientY,sx:Number(x.value),sy:Number(y.value),factor:canvas.width/rect.width};canvas.setPointerCapture(e.pointerId);});
        listen(canvas,"pointermove",e=>{if(!drag||drag.id!==e.pointerId)return;const {dx,dy}=geometry(canvas.width,canvas.height);if(dx>0)x.value=String(Math.max(-100,Math.min(100,drag.sx+(e.clientX-drag.x)*drag.factor/dx*100)));if(dy>0)y.value=String(Math.max(-100,Math.min(100,drag.sy+(e.clientY-drag.y)*drag.factor/dy*100)));paint();});
        for(const event of ["pointerup","pointercancel","lostpointercapture"])listen(canvas,event,()=>{drag=null;});
        panel.hidden=false;error.textContent="";resetValues();zoom.focus({preventScroll:true});panel.scrollIntoView({block:"center",behavior:"instant"});panel.dispatchEvent(new Event("companion-reveal",{bubbles:true}));
      });
    }finally{image.removeAttribute("src");}
  }

  return { profile, render, validWallpaper, setWallpaper, readWallpaper, wallpaperDelivery };
})();
