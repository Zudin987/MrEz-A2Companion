import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const root=path.resolve(process.argv[2]);
const engine=fs.readFileSync(new URL('../assistants/shared/navigation.js',import.meta.url),'utf8');
const read=(id,file)=>fs.readFileSync(path.join(root,id,file),'utf8');
const write=(id,file,value)=>fs.writeFileSync(path.join(root,id,file),value);
function edit(id,file,fn){const old=read(id,file),next=fn(old);if(next===old)throw Error('No navigation transformation: '+id+'/'+file);if(file.endsWith('.js'))new vm.Script(next);write(id,file,next);}
function once(s,from,to){if(s.split(from).length!==2)throw Error('Navigation anchor not unique: '+from);return s.replace(from,()=>to);}
function insertScript(s,filename){const re=new RegExp('<script\\b[^>]*src=["\\\'](?:\\.\\/)?'+filename.replace('.','\\.')+'["\\\'][^>]*><\\/script>');if(!re.test(s))throw Error('Missing script '+filename);return s.replace(re,m=>'<script src="navigation.js"></script>'+m);}
function checkbox(id,label,help){return '<label class="setting"><span><b>'+label+'</b><small>'+help+'</small></span><input id="'+id+'" type="checkbox" role="switch"></label>';}
const cube='hidden-cube-radar';
// v1.10.21 is the user-confirmed working raid baseline. Keep experimental
// navigation completely outside the raid assistant (including its decoders).
// Existing Bingo grid and saved preferences must remain untouched.
function raidSnapshot(){
 const dir=path.join(root,'boss-telegraph'),hash=createHash('sha256');
 function walk(rel=''){
  for(const name of fs.readdirSync(path.join(dir,rel)).sort()){
   const child=path.join(rel,name),full=path.join(dir,child),stat=fs.statSync(full);
   if(stat.isDirectory())walk(child);
   else if(stat.isFile()){const bytes=fs.readFileSync(full);hash.update(JSON.stringify([child,bytes.length]));hash.update(bytes);}
   else throw Error('Unexpected raid asset '+child);
  }
 }
 walk();return hash.digest('hex');
}
const raidBefore=raidSnapshot();
write(cube,'camera-worker.js',fs.readFileSync(new URL('../assistants/shared/camera-worker.js',import.meta.url),'utf8'));
write(cube,'waypoint.js',fs.readFileSync(new URL('../assistants/shared/cube-waypoint.js',import.meta.url),'utf8'));
for(const id of [cube]){
 write(id,'navigation.js',engine);
 edit(id,'widget.html',s=>insertScript(s,'widget.js'));
 edit(id,'widget.js',s=>'if(window.a2?.widget?.name==="navigation" || new URLSearchParams(location.search).get("name")==="navigation"){DirectionNavigation.mount(window.a2);}else{\n'+s+'\n}\n');
}
edit(cube,'index.html',s=>{s=insertScript(s,'panel.js').replace('<script src="navigation.js"></script>','<script src="navigation.js"></script><script src="waypoint.js"></script>');const re=/<span hidden style="display:none"><input id="radar-enabled" type="checkbox" checked disabled><input id="radar" type="checkbox" checked disabled><\/span>/;if(!re.test(s))throw Error('Missing radar setting'); s=s.replace(re,m=>m+checkbox('directional-navigation','Floating direction guide','Moves within the central game area. Camera-relative when calibrated; otherwise movement-relative or north-up.')+'<details><summary>Camera calibration</summary><label><input type="checkbox" id="cube-north-up"> Confirm minimap is north-up</label><label>Minimap region (optional override; leave blank for automatic search)<input id="cube-minimap-region" placeholder="800,70,190,260"></label><p id="cube-camera-status" role="status">Waiting for calibration</p></details>'+checkbox('cube-proximity-voice','Proximity voice','Announce the selected cube at distance milestones.')+'<details><summary>Recent discoveries</summary><p id="cube-discoveries">No confirmed discoveries yet.</p><button type="button" id="cube-clear-history" disabled>Clear history</button></details>');
 // Keep the independent overlay switch visible; group the two cosmetic sliders.
 const appearance=/<label class="field"><span><b>Background opacity<\/b>[\s\S]*?<\/label><label class="field"><span><b>Radar size<\/b>[\s\S]*?<\/label>/;
 if(!appearance.test(s))throw Error('Missing radar appearance fields');
 return s.replace(appearance,m=>'<details id="radar-display-fine-tuning"><summary>Size &amp; opacity</summary>'+m+"<details id=\"cube-waypoint-preview\" hidden><summary>Modern waypoint preview (not live)</summary><p>Simulated camera only. Live waypoint navigation requires a verified camera pose and game viewport. Your radar and legacy compass are unchanged.</p><div data-viewport style=\"position:relative;height:210px;min-width:0;overflow:hidden;border-radius:10px;background:linear-gradient(160deg,#35535d,#182b28);pointer-events:none\"><div style=\"position:absolute;inset:50% 0 0;background:linear-gradient(145deg,#31473e,#172a23);clip-path:polygon(0 36%,23% 2%,42% 41%,70% 10%,100% 35%,100% 100%,0 100%)\"></div><div style=\"position:absolute;left:50%;top:70%;width:2px;height:10px;background:#c2d9d4;opacity:.6\"></div></div><label>Camera rotation <input data-yaw type=\"range\" min=\"-180\" max=\"180\" value=\"60\" style=\"width:100%\"></label><label>Camera pitch <input data-pitch type=\"range\" min=\"-65\" max=\"65\" value=\"0\" style=\"width:100%\"></label><label><input data-distance-toggle type=\"checkbox\" checked> Distance</label> <label><input data-elevation-toggle type=\"checkbox\" checked> Elevation</label><p data-status aria-live=\"polite\"></p></details>"+'</details>');});
edit(cube,'panel.js',s=>{
 // Leave localPosition to assistant-lifecycle.mjs, which applies the canonical
 // stale-position guard after this stage. Rewriting it here breaks that strict anchor.
 s=once(s,'return { running, paused, targets, travelHeading, projection, keys, blocked,','return { running, paused, targets, travelHeading, projection, keys, blocked, positionUntil:localPosition?position.at+POSITION_AGE:null, headingUntil:travelHeading!==null?position.at+TRAVEL_HEADING_AGE:null,');
 s=once(s,'const widgetName = "radar";',`const widgetName = "radar";
  const navigation=DirectionNavigation.controller(a2);
  const navSelector=DirectionNavigation.targetSelector();
  let navEnabled=false, camera=null, navSampling=false, navTimer=null, navEpoch=0, navDisposed=false, cameraWanted=false;
  const regionInput=document.getElementById("cube-minimap-region"),northInput=document.getElementById("cube-north-up");
  let region=null, autoRegion=null, nextSearch=0, configEdited=false, cameraStarted=0;
  const calibration=DirectionNavigation.minimapCalibration();
  const cameraTracker=DirectionNavigation.cameraTracker();
  const cameraProcessor=DirectionNavigation.cameraProcessor();
  function configure(persist=true){const p=regionInput.value.split(",").map(Number);region=p.length===4&&p.every(Number.isInteger)&&p[0]>=0&&p[1]>=0&&p[2]>=40&&p[3]>=40&&p[2]<=500&&p[3]<=500&&p[0]+p[2]<=1000&&p[1]+p[3]<=1000?p:null;camera=null;cameraTracker.reset();autoRegion=null;nextSearch=0;calibration.reset();cameraProcessor.close();navEpoch++;if(persist)void a2.storage.set("cube-minimap-config",{region:regionInput.value,north:northInput.checked}).catch(()=>{});}
  function editCalibration(){configEdited=true;configure();update();}
  regionInput.addEventListener("change",editCalibration);northInput.addEventListener("change",editCalibration);
  void a2.storage.get("cube-minimap-config").then(v=>{if(v&&!configEdited){regionInput.value=typeof v.region==="string"?v.region:"";northInput.checked=v.north===true;configure(false);update();}}).catch(()=>{});
  function sampleCamera(active){
   if(navDisposed||!active||!northInput.checked){if(cameraWanted){cameraWanted=false;camera=null;cameraTracker.reset();cameraProcessor.close();navEpoch++;clearTimeout(navTimer);navTimer=null;}return;}
   cameraWanted=true;
   if(navSampling||navTimer!==null)return;
   navTimer=setTimeout(async()=>{navTimer=null;const live=model.snapshot();if(!navEnabled||!preferences.enabled||!live.running||live.paused||!live.targets.length){refreshNavigation(live);return;}navSampling=true;cameraStarted=Date.now();const epoch=navEpoch;
    try{
     const roi=region||autoRegion;
     if(!roi){
      if(Date.now()>=nextSearch){nextSearch=Date.now()+1500;const full=await a2.sampleCubeMinimap([0,0,1000,1000]);if(epoch===navEpoch&&full){calibration.observe(full.rect);const located=await cameraProcessor.process("locate",full.colors,full.rect.width/full.rect.height);if(epoch!==navEpoch)return;autoRegion=calibration.propose(located);if(!autoRegion&&calibration.pending())nextSearch=Date.now()+500;}}
     }else{
      const sample=await a2.sampleCubeMinimap(roi);
      if(epoch===navEpoch){if(sample&&calibration.observe(sample.rect)){camera=null;cameraTracker.reset();cameraProcessor.close();if(!region){autoRegion=null;nextSearch=Date.now();return;}}const aspect=sample?sample.rect.width*roi[2]/(sample.rect.height*roi[3]):1;const captured=Date.now();if(!sample)cameraProcessor.close();const h=sample&&await cameraProcessor.process("heading",sample.colors,aspect,captured,epoch+":"+roi.join(","));
       if(epoch!==navEpoch)return;
       camera=cameraTracker.sample(Date.now()-captured<=250?h:null,captured,!!region);
       if(!region&&cameraTracker.rediscover(Date.now())){autoRegion=null;calibration.invalidate();cameraTracker.reset();cameraProcessor.close();nextSearch=Date.now()+500;}
      }
     }
    }
    catch{if(epoch===navEpoch){cameraProcessor.close();camera=cameraTracker.sample(null,Date.now(),!!region);if(!region&&cameraTracker.rediscover(Date.now())){autoRegion=null;calibration.invalidate();cameraTracker.reset();cameraProcessor.close();nextSearch=Date.now()+500;}}}
    finally{navSampling=false;if(!navDisposed)refreshNavigation();}
   },region||autoRegion?Math.max(4,34-(Date.now()-cameraStarted)):250);
  }
  function refreshNavigation(state=model.snapshot()){
    if(navDisposed)return;
    const navActive=preferences.enabled&&state.running&&!state.paused;
    if(!navActive)navSelector.reset();
    const target=navActive?navSelector.choose(state.targets):null;
    announceProximity(target,state);
    const positioned=navEnabled&&target&&state.positionUntil>Date.now();
    // Camera orientation belongs to the camera, not the position stream.
    // Keep sampling during stationary or missing fixes; stop when no cube or
    // when game/assistant is inactive. One in-flight capture, no frame backlog.
    sampleCamera(!!(navEnabled&&navActive&&state.targets.length));
    if(panelVisible){
      const status=!navEnabled?"Direction compass disabled":!northInput.checked?"North-up confirmation needed for camera tracking":regionInput.value.trim()&&!region?"Invalid override · searching automatically":!positioned?"Waiting for a positioned cube":state.positionOld?(camera?.until>Date.now()?"Camera tracking · last known position":"Position stale · north-up fallback"):camera?.until>Date.now()?"Camera tracking active":region||autoRegion?"Waiting for reliable camera direction":"Finding minimap · north-up fallback";
      setText("cube-camera-status",status);
    }
    navigation.update(positioned?{east:target.east,north:target.north,height:target.height,until:state.positionUntil,freshUntil:state.positionFreshUntil,positionOld:state.positionOld,uncertain:target.uncertain,projection:state.positionOld||target.uncertain?null:state.projection,heading:{camera,travel:northInput.checked||state.travelHeading===null?null:{degrees:state.travelHeading,until:state.headingUntil}}}:null);
  }
  window.addEventListener("pagehide",()=>{navDisposed=true;navEpoch++;cameraProcessor.close();clearTimeout(navTimer);},{once:true});
  const historyClear=document.getElementById("cube-clear-history");
  let discoveryLog=[],historyLoaded=false,historyCutoff=0,lastDiscoveries="";
  function syncDiscoveryHistory(state){
    const signature=JSON.stringify(state.discoveries);
    if(signature!==lastDiscoveries){
      lastDiscoveries=signature;
      const next=DirectionNavigation.mergeDiscoveries(discoveryLog,state.discoveries.filter(item=>item.at>historyCutoff));
      if(JSON.stringify(next)!==JSON.stringify(discoveryLog)){discoveryLog=next;if(historyLoaded)save("discovery-history",next);}
    }
    historyClear.disabled=!historyLoaded||!discoveryLog.length;
  }
  historyClear.addEventListener("click",()=>{if(!historyLoaded)return;historyCutoff=Date.now();discoveryLog=[];save("discovery-history",[]);update();});
  const proximityToggle=document.getElementById("cube-proximity-voice");
  let proximityVoice=false,proximityEdited=false,voiceAt=-Infinity;
  const spoken=new Map();
  proximityToggle.addEventListener("change",()=>{proximityEdited=true;proximityVoice=proximityToggle.checked;void a2.storage.set("proximity-voice",proximityVoice).catch(()=>{});});
  void a2.storage.get("proximity-voice").then(v=>{if(!proximityEdited){proximityVoice=v===true;proximityToggle.checked=proximityVoice;}}).catch(()=>{});
  function announceProximity(target,state){
    if(!preferences.enabled||!preferences.sound||!preferences.volume||!proximityVoice||window.companionQuiet||state.positionOld||target?.uncertain||!Number.isFinite(target?.distance)||state.inventoryOld)return;
    const synth=window.speechSynthesis,Speech=window.SpeechSynthesisUtterance;
    if(!synth||!Speech||synth.speaking||synth.pending||Date.now()-voiceAt<2000)return;
    const cue=DirectionNavigation.proximityCue({...target,until:state.positionUntil},camera,Date.now());const milestone=cue?.milestone;
    const spot=target.spot, key=spot?JSON.stringify([spot.map,spot.cubeType,Math.round(spot.x/200),Math.round(spot.y/200),Math.round(spot.z/200)]):target.id;
    if(milestone===undefined||key==null||milestone>=(spoken.get(key)??Infinity))return;
    try{const utterance=new Speech((spot?.cubeType==="large"?"Large hidden cube":"Hidden cube")+", "+cue.text);utterance.volume=preferences.volume/100;utterance.rate=1.1;synth.speak(utterance);spoken.set(key,milestone);voiceAt=Date.now();if(spoken.size>64)spoken.delete(spoken.keys().next().value);}catch{}
  }
  const navToggle=document.getElementById("directional-navigation");
  navToggle.disabled=true;
  CubeWaypoint.mountPreview(document.getElementById("cube-waypoint-preview"));
  navToggle.addEventListener("change",()=>{navEnabled=navToggle.checked;void a2.storage.set("directional-navigation",navEnabled).catch(()=>{});update();});
  void a2.storage.get("directional-navigation").catch(()=>false).then(v=>{navEnabled=v===true;navToggle.checked=navEnabled;navToggle.disabled=false;update();});`);
 s=once(s,'      const markers = state.targets.filter(target => Number.isFinite(target.distance)).slice(0, 8);',`      const primary=navSelector.choose(state.targets);
      const markers = state.targets.filter(target => Number.isFinite(target.distance)).sort((a,b)=>Number(b.id===primary?.id)-Number(a.id===primary?.id)).slice(0,8);`);
 s=once(s,'markers.map(({ spot, east, north, height }) => ({ cubeType: spot.cubeType, east, north, height }))','markers.map(({ id, spot, east, north, height, uncertain }) => ({ cubeType: spot.cubeType, east, north, height, uncertain, primary:id===primary?.id }))');
 s=once(s,'const [saved, dismissed, previouslyLocked] = await Promise.all([','const [saved, dismissed, previouslyLocked, storedHistory] = await Promise.all([');
 s=once(s,'a2.widgets.locked().catch(() => false)\n    ]);','a2.widgets.locked().catch(() => false),\n      a2.storage.get("discovery-history").catch(()=>undefined)\n    ]);\n    discoveryLog=DirectionNavigation.mergeDiscoveries(storedHistory,[]);historyLoaded=storedHistory!==undefined;');
 s=once(s,'      render(state);\n      try {',`      syncDiscoveryHistory(state);
      render(state);
      refreshNavigation(state);
      try {`);
 s=once(s,'    if (name !== widgetName) return;','    if(name==="navigation"){if(data?.ready)navigation.ready();return;}\n    if (name !== widgetName) return;');
 s=once(s,'viewRevision++;\n        if ([20, 21, 22, 23].includes(model.currentMap())) {','viewRevision++; camera=null;cameraTracker.reset();cameraProcessor.close();navSelector.reset();spoken.clear();navEpoch++;\n        if ([20, 21, 22, 23].includes(model.currentMap())) {');
 s=once(s,'viewRevision++; previewUntil=0; clearTimeout(previewTimer); releaseAudio(); update();','viewRevision++; camera=null;cameraTracker.reset();cameraProcessor.close();navSelector.reset();spoken.clear();navEpoch++; previewUntil=0; clearTimeout(previewTimer); releaseAudio(); update();');
 s=once(s,'if (changed === "save-dismissals") save("dismissed-spots", model.dismissedSpots());','if(name==="teleport-position"&&changed){viewRevision++;camera=null;cameraTracker.reset();cameraProcessor.close();navSelector.reset();navEpoch++;}\n      if (changed === "save-dismissals") save("dismissed-spots", model.dismissedSpots());');
 s=once(s,'if (identity !== lastIdentity) { viewRevision++; lastIdentity = identity; }','if (identity !== lastIdentity) { viewRevision++; lastIdentity = identity; camera=null;cameraTracker.reset();cameraProcessor.close();navSelector.reset();spoken.clear();navEpoch++; }');
 s=once(s,'if ((widgetOpen && widgetErrors < 3)','if (navigation.active() || (widgetOpen && widgetErrors < 3)');
 return s;
});
assert.equal(raidSnapshot(),raidBefore,'Navigation must not modify any Boss Telegraph asset or decoder');
console.log('Staged Hidden Cube navigation; Boss Telegraph bundle unchanged');



