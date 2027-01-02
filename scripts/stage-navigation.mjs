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
// Additional documented own-position keyframes; the native decoder validates
// exact record lengths and the host requires the confirmed local entity ID.
const manifest=JSON.parse(read(cube,'manifest.json'));
const keyframes=[['own-stop-even','1A 37',1],['own-stop-odd','1A 37',2],
 ['own-correction-3e','3E 37',1],['own-correction-3f','3F 37',1],['own-correction-40','40 37',1],['own-relocation','3C 37',0]];
for(const [name,opcode,skip] of keyframes){
 manifest.permissions.push('decoder:'+name);
 manifest.decoders.push({name,opcode,self:'entity',immediate:true,fields:[{name:'entity',type:'varint'},{name:'flags',type:'u8'},...(skip?[{type:'skip:'+skip}]:[]),...['x','y','z'].map(name=>({name,type:'u32'})),...(name==='own-relocation'?[{name:'yaw',type:'u32'}]:[])]});
}
// Identical already-supported cast layout, but native identity gate binds the target, not the caster.
const cast=manifest.decoders.find(d=>d.name==='own-cast-position');
if(!cast||!['actor','target','kind','x','y','z'].every(name=>cast.fields?.some(f=>f.name===name)))throw Error('Missing validated cast position layout');
const targetCast={...cast,name:'own-target-cast-position',self:'target',immediate:true};
manifest.permissions.push('decoder:'+targetCast.name);manifest.decoders.push(targetCast);
const headings=[
 {name:'own-heading-turn',opcode:'4E 36',self:'entity',immediate:true,fields:[{name:'entity',type:'varint'},{name:'yaw',type:'u32'},{type:'skip:5'}]},
 {name:'own-heading-dodge',opcode:'02 38',self:'entity',immediate:true,fields:[{name:'entity',type:'varint'},{name:'castFlags',type:'u8'},{name:'skill',type:'u32'},{type:'skip:1'},{name:'targetFlags',type:'u8'},{name:'target',type:'varint'},{name:'yaw',type:'u32'}]},
 {name:'map-heading',opcode:'21 36',fields:[{type:'skip:4'},{name:'map',type:'u32'},{type:'skip:20'},{name:'yaw',type:'u32'}]}
];
for(const d of headings){manifest.permissions.push('decoder:'+d.name);manifest.decoders.push(d);}
write(cube,'manifest.json',JSON.stringify(manifest,null,2)+'\n');

write(cube,'camera-worker.js',fs.readFileSync(new URL('../assistants/shared/camera-worker.js',import.meta.url),'utf8'));
write(cube,'waypoint.js',fs.readFileSync(new URL('../assistants/shared/cube-waypoint.js',import.meta.url),'utf8'));
for(const id of [cube]){
 write(id,'navigation.js',engine);
 // The panel and widget each execute the engine in their own WebView. Bundle
 // it with its consumer so an interrupted external script load cannot leave
 // DirectionNavigation undefined during rapid iframe disposal/recreation.
 // Keep navigation.js separately for the camera worker's importScripts.
 edit(id,'widget.js',s=>engine+'\n;\n'+'if(window.a2?.widget?.name==="navigation" || new URLSearchParams(location.search).get("name")==="navigation"){DirectionNavigation.mount(window.a2);}else{\n'+s+'\n}\n');
}
edit(cube,'index.html',s=>{s=once(s,'<script src="panel.js"></script>','<script src="waypoint.js"></script><script src="panel.js"></script>');const re=/<span hidden style="display:none"><input id="radar-enabled" type="checkbox" checked disabled><input id="radar" type="checkbox" checked disabled><\/span>/;if(!re.test(s))throw Error('Missing radar setting'); s=s.replace(re,m=>m+checkbox('directional-navigation','Floating direction guide','Camera-relative guide with distance and elevation cues when direction is unavailable.')+'<button type="button" id="cube-test-navigation" aria-pressed="false">Test navigation arrow</button><p id="cube-navigation-test-status" role="status"></p><details><summary>Advanced navigation diagnostics</summary><button type="button" id="cube-calibrate-center">Calibrate minimap center (5s)</button><button type="button" id="cube-select-region">Select minimap region (5s)</button><button type="button" id="cube-cancel-region" hidden>Cancel selection</button><canvas id="cube-region-picker" hidden width="1" height="1" style="width:100%;height:auto;touch-action:none;cursor:crosshair"></canvas><p id="cube-calibration-note" role="status">Automatic detection is enabled. Calibrate only if needed.</p><label class="field"><span><b>Direction reference</b><small>V4 always uses verified camera direction.</small></span><select id="cube-reference"><option value="auto">Automatic camera tracking</option><option value="camera">Camera only</option></select></label><label class="field" style="display:grid;gap:8px;border-top:0;padding:4px 0 10px"><span><b>Minimap region</b><small>Optional advanced override (0–1000 client units). Clear to restore automatic detection.</small></span><input id="cube-minimap-region" type="text" placeholder="800,70,190,260" style="box-sizing:border-box;width:100%"></label><button id="cube-rediscover" type="button">Re-detect minimap automatically</button><label class="field"><span><b>North correction</b><small>Leave Auto unless the arrow is consistently rotated.</small></span><select id="cube-north-correction"><option value="auto">Auto</option><option value="0">0°</option><option value="90">90°</option><option value="180">180°</option><option value="270">270°</option></select></label><canvas id="cube-minimap-preview" width="192" height="192" style="display:block;width:144px;height:144px;max-width:100%;border-radius:8px;background:#181a1c"></canvas><p id="cube-detection-status" role="status"></p><p id="cube-camera-status" role="status">Waiting for camera detection</p><p id="cube-position-debug" style="font-size:11px"></p><pre id="cube-position-sources" style="font-size:11px;white-space:pre-wrap;margin:4px 0"></pre><p style="font-size:11px">Movement scale and minimap location are learned automatically while playing. Preview shows the last captured minimap.</p><button type="button" id="cube-record-debug">Record 6-second minimap sample</button><button type="button" id="cube-export-debug" disabled>Save local sample</button><p id="cube-record-status" role="status">Optional. Cropped minimap and coordinate observations only; never uploaded automatically.</p></details>'+checkbox('cube-proximity-voice','Proximity voice','Announce the selected cube at distance milestones.')+'<details><summary>Recent discoveries</summary><p id="cube-discoveries">No confirmed discoveries yet.</p><button type="button" id="cube-clear-history" disabled>Clear history</button></details>');
 // Keep the independent overlay switch visible; group the two cosmetic sliders.
 const appearance=/<label class="field"><span><b>Background opacity<\/b>[\s\S]*?<\/label><label class="field"><span><b>Radar size<\/b>[\s\S]*?<\/label>/;
 if(!appearance.test(s))throw Error('Missing radar appearance fields');
 return s.replace(appearance,m=>'<details id="radar-display-fine-tuning"><summary>Size &amp; opacity</summary>'+m+"<details id=\"cube-waypoint-preview\" hidden><summary>Modern waypoint preview (not live)</summary><p>Simulated camera only. Live waypoint navigation requires a verified camera pose and game viewport. Your radar and legacy compass are unchanged.</p><div data-viewport style=\"position:relative;height:210px;min-width:0;overflow:hidden;border-radius:10px;background:linear-gradient(160deg,#35535d,#182b28);pointer-events:none\"><div style=\"position:absolute;inset:50% 0 0;background:linear-gradient(145deg,#31473e,#172a23);clip-path:polygon(0 36%,23% 2%,42% 41%,70% 10%,100% 35%,100% 100%,0 100%)\"></div><div style=\"position:absolute;left:50%;top:70%;width:2px;height:10px;background:#c2d9d4;opacity:.6\"></div></div><label>Camera rotation <input data-yaw type=\"range\" min=\"-180\" max=\"180\" value=\"60\" style=\"width:100%\"></label><label>Camera pitch <input data-pitch type=\"range\" min=\"-65\" max=\"65\" value=\"0\" style=\"width:100%\"></label><label><input data-distance-toggle type=\"checkbox\" checked> Distance</label> <label><input data-elevation-toggle type=\"checkbox\" checked> Elevation</label><p data-status aria-live=\"polite\"></p></details>"+'</details>');});
edit(cube,'panel.js',s=>{
 // Retain the isolated cube_panel model above this startup boundary.
 // The host's self:target gate has already verified the local entity. Reuse
 // exactly the existing self-cast coordinate validation; reject duplicate self casts.
 s=once(s,'    function record(type, data, meta) {','    function record(type, data, meta) {\n      if(type==="own-target-cast-position"){if(data?.kind!==2||!Number.isSafeInteger(data.actor)||!Number.isSafeInteger(data.target)||data.actor<=0||data.target<=0||data.actor===data.target)return false;type="own-cast-position";data={...data,actor:data.target};}');
 s=once(s,'const real=window.a2;','const real=window.a2;\n'+engine+'\n;\n');
 const ownFixes=keyframes.map(([name])=>JSON.stringify(name)).join(', ');
 s=once(s,'"map-position", "teleport-position"\n  ]);','"map-position", "teleport-position", '+ownFixes+'\n  ]);');
 s=once(s,'"own-cast-position", "own-buff-position", "own-buff-position-b"])','"own-cast-position", "own-target-cast-position", "own-buff-position", "own-buff-position-b", '+ownFixes+', '+headings.map(d=>JSON.stringify(d.name)).join(', ')+'])');
 // Leave localPosition to assistant-lifecycle.mjs, which applies the canonical
 // stale-position guard after this stage. Rewriting it here breaks that strict anchor.
 s=once(s,'return { running, paused, targets, travelHeading, projection, keys, blocked,','return { running, paused, targets, travelHeading, projection, keys, blocked, positionUntil:localPosition?position.at+POSITION_AGE:null, headingUntil:travelHeading!==null?position.at+TRAVEL_HEADING_AGE:null,');
 s=once(s,'const widgetName = "radar";',`const widgetName = "radar";
  const navigation=DirectionNavigation.controller(a2);
  const navSelector=DirectionNavigation.cubeTargetTracker(),ringTracker=DirectionNavigation.cubeRingTracker();
  let arrowTestUntil=0,arrowTestTimer=null,discoveryUntil=0;
  const arrowTest=document.getElementById("cube-test-navigation");
  function stopArrowTest(){arrowTestUntil=0;clearTimeout(arrowTestTimer);arrowTestTimer=null;arrowTest.textContent="Test navigation arrow";arrowTest.setAttribute("aria-pressed","false");setText("cube-navigation-test-status","");}
  arrowTest.addEventListener("click",()=>{
    if(calibrating||navDisposed)return;
    if(arrowTestUntil>Date.now()){stopArrowTest();refreshNavigation();return;}
    arrowTestUntil=Date.now()+30000;
    arrowTest.textContent="Stop navigation test";arrowTest.setAttribute("aria-pressed","true");
    setText("cube-navigation-test-status","Simulated arrow · 43 m · 8 m above · ends in 30 seconds.");
    arrowTestTimer=setTimeout(()=>{stopArrowTest();refreshNavigation();},30000);refreshNavigation();
  });
  let navEnabled=false, camera=null, navSampling=false, navTimer=null, navEpoch=0, navDisposed=false, cameraWanted=false;
  const regionInput=document.getElementById("cube-minimap-region");
  let region=null, autoRegion=null, manualRejected=false, nextSearch=0, configEdited=false, cameraStarted=0, regionMissSince=null, regionVerified=false;
  const calibration=DirectionNavigation.minimapCalibration();
  const cameraTracker=DirectionNavigation.cameraTracker();
  const cameraProcessor=DirectionNavigation.cameraProcessor();
  const terrain=DirectionNavigation.terrainPosition();
  const sampleMinimap=async (roi,delay=0)=>DirectionNavigation.unpackMinimap(await a2.sampleCubeMinimap(roi,delay));
  const CAMERA_FRESH_MS=850;
  let lastRadarUpdate=0,lastCaptureAt=0,captureInterval=0,captureLatency=0,headingMethod="none";
  let cameraEvidenceAt=0, northCorrection="auto", previewAt=0, calibrating=false, centerTimer=null, reference="auto", referenceEdited=false;
  const referenceInput=document.getElementById("cube-reference"), centerButton=document.getElementById("cube-calibrate-center");
  referenceInput.value=reference;
  referenceInput.addEventListener("change",()=>{referenceEdited=true;reference=referenceInput.value==="camera"?"camera":"auto";void a2.storage.set("cube-reference",reference).catch(()=>{});refreshNavigation();});
  void a2.storage.get("cube-reference").then(v=>{if(!referenceEdited&&v==="camera"){reference="camera";referenceInput.value=v;}}).catch(()=>{});
  const picker=document.getElementById("cube-region-picker"), selectButton=document.getElementById("cube-select-region"), cancelButton=document.getElementById("cube-cancel-region");
  let pickerAspect=0, pickerStart=null, pickerTimeout=null;
  function clearPicker(){clearTimeout(pickerTimeout);pickerTimeout=null;pickerAspect=0;pickerStart=null;picker.hidden=true;picker.width=picker.height=1;cancelButton.hidden=true;}
  function beginCalibration(){stopArrowTest();discoveryUntil=0;calibrating=true;centerButton.disabled=selectButton.disabled=true;camera=null;cameraTracker.reset();resetTerrain();cameraProcessor.close();navEpoch++;clearTimeout(navTimer);navTimer=null;navigation.update(null);}
  function endCalibration(){clearPicker();calibrating=false;centerButton.disabled=selectButton.disabled=false;update();}
  cancelButton.addEventListener("click",()=>{clearTimeout(centerTimer);centerTimer=null;navEpoch++;endCalibration();setText("cube-calibration-note","Selection cancelled; previous region retained.");});
  selectButton.addEventListener("click",()=>{
   if(calibrating||navDisposed||!preferences.enabled)return;
   beginCalibration();cancelButton.hidden=false;setText("cube-calibration-note","Return to Aion 2 now. Capturing the game client in 5 seconds.");
   const epoch=navEpoch;
   centerTimer=setTimeout(async()=>{
    centerTimer=null;
    try{
     if(!preferences.enabled){endCalibration();return;}
     const frame=await sampleMinimap([0,0,1000,1000]);
     if(navDisposed||epoch!==navEpoch)return;
     const dims=DirectionNavigation.discoveryDimensions(frame?.colors);if(!dims||!frame.rect?.width||!frame.rect?.height)throw Error("No game frame");
     pickerAspect=frame.rect.width/frame.rect.height;
     const [w,h]=dims;picker.width=w;picker.height=h;picker.style.aspectRatio=String(pickerAspect);
     const ctx=picker.getContext("2d"),img=ctx.createImageData(w,h);
     for(let i=0;i<frame.colors.length;i++){const c=frame.colors[i];img.data[i*4]=c>>16&255;img.data[i*4+1]=c>>8&255;img.data[i*4+2]=c&255;img.data[i*4+3]=255;}
     ctx.putImageData(img,0,0);picker.hidden=false;
     setText("cube-calibration-note","Return to settings. Drag from your player marker to the minimap rim, then release. The centered region will be saved.");
     pickerTimeout=setTimeout(()=>{endCalibration();setText("cube-calibration-note","Selection expired; previous region retained.");},60000);
    }catch{if(epoch===navEpoch&&!navDisposed){endCalibration();setText("cube-calibration-note","No game frame captured. Keep Aion 2 in front during the countdown.");}}
   },5000);
  });
  function pickerPoint(e){const r=picker.getBoundingClientRect();return [(e.clientX-r.left)*1000/r.width,(e.clientY-r.top)*1000/r.height];}
  picker.addEventListener("pointerdown",e=>{if(!pickerAspect||e.button!==0)return;pickerStart=pickerPoint(e);picker.setPointerCapture(e.pointerId);});
  picker.addEventListener("pointercancel",()=>{pickerStart=null;});
  picker.addEventListener("pointerup",e=>{
   if(!pickerStart||!pickerAspect)return;
   const roi=DirectionNavigation.regionFromCenter(pickerStart,pickerPoint(e),pickerAspect);pickerStart=null;
   if(!roi){setText("cube-calibration-note","Drag from the player marker to the minimap rim inside the preview.");return;}
   regionInput.value=roi.join(",");configEdited=true;configure();endCalibration();setText("cube-calibration-note","Manual hint saved. Navigation will verify it automatically.");
  });
  centerButton.addEventListener("click",()=>{
   if(calibrating||navDisposed||!preferences.enabled)return;
   if(typeof a2.cubeMinimapCenter!=="function"){setText("cube-calibration-note","Center calibration unavailable; use automatic detection.");return;}
   beginCalibration();setText("cube-calibration-note","Return to Aion 2, free the cursor and point directly at your player marker. Sampling in 5 seconds.");
   const epoch=navEpoch;
   centerTimer=setTimeout(async()=>{
    centerTimer=null;
    if(navDisposed)return;
    try{
     if(!preferences.enabled)return;
     const center=await a2.cubeMinimapCenter();
     const sample=center&&preferences.enabled&&epoch===navEpoch&&await sampleMinimap([0,0,1000,1000]);
     const roi=sample&&DirectionNavigation.locateMinimapAt(sample.colors,sample.rect.width/sample.rect.height,center);
     if(navDisposed||epoch!==navEpoch)return;
     if(!roi)throw Error("Minimap cone not confirmed");
     regionInput.value=roi.join(",");configEdited=true;configure();setText("cube-calibration-note","Minimap center saved and cone verified.");
    }catch{setText("cube-calibration-note","Center could not be verified. Use Select minimap region instead; previous calibration retained.");}
    finally{if(!navDisposed)endCalibration();}
   },5000);
  });
  const northInput=document.getElementById("cube-north-correction"), minimapPreview=document.getElementById("cube-minimap-preview");
  northInput.value=northCorrection;
  northInput.addEventListener("change",()=>{northCorrection=["0","90","180","270"].includes(northInput.value)?northInput.value:"auto";void a2.storage.set("cube-north-correction",northCorrection).catch(()=>{});refreshNavigation();});
  void a2.storage.get("cube-north-correction").then(v=>{if(northCorrection==="auto"&&["0","90","180","270"].includes(v)){northCorrection=v;northInput.value=v;}}).catch(()=>{});
  // Explicitly opt-in, fixed-size capture; in-memory only until the user saves.
  const recordButton=document.getElementById("cube-record-debug"), exportButton=document.getElementById("cube-export-debug");
  let recording=null, recordAt=0;
  recordButton.addEventListener("click",()=>{recording={version:1,started:Date.now(),origin:null,samples:[]};recordAt=0;exportButton.disabled=true;setText("cube-record-status","Recording when a cube is detected and the game is in focus. Return to the game.");});
  exportButton.addEventListener("click",()=>{
   if(!recording?.samples.length)return;
   try{const link=document.createElement("a"),url=window.URL.createObjectURL(new Blob([JSON.stringify({version:recording.version,samples:recording.samples})],{type:"application/json"}));link.href=url;link.download="hidden-cube-minimap-replay.json";document.body.append(link);link.click();link.remove();setTimeout(()=>window.URL.revokeObjectURL(url),1000);setText("cube-record-status","Replay download requested. Check the save dialog or Downloads folder.");}catch{setText("cube-record-status","Export unavailable in this window.");}
  });
  function captureDebug(sample,aspect,at,h,fix,estimate){
   if(!recording||recording.samples.length>=24||at-recordAt<250||sample?.colors?.length!==192*192)return;
   if(at-recording.started>60000){setText("cube-record-status","Recording expired. Start a new sample.");return;}
   recordAt=at;let pixels="";for(const c of sample.colors)pixels+=String.fromCharCode(c>>16&255,c>>8&255,c&255);
   if(fix&&!recording.origin)recording.origin={x:fix.x,y:fix.y,z:fix.z};
   const origin=recording.origin;
   const relative=p=>p&&origin?{x:p.x-origin.x,y:p.y-origin.y,z:p.z-origin.z,at:p.at-recording.started}:null;
   recording.samples.push({at:at-recording.started,aspect,frame:btoa(pixels),heading:h?.degrees??null,fix:relative(fix),estimate:relative(estimate)});
   exportButton.disabled=false;setText("cube-record-status",recording.samples.length+"/24 samples captured. Save locally when ready.");
  }
  function resetTerrain(){terrain.reset();model.setVisual(null);cameraEvidenceAt=0;}
  function previewSample(sample,at){
   if(!panelVisible||at-previewAt<500||!minimapPreview?.getContext||sample?.colors?.length!==192*192)return;
   previewAt=at;const ctx=minimapPreview.getContext("2d");if(!ctx)return;
   const img=ctx.createImageData(192,192);for(let i=0;i<sample.colors.length;i++){const c=sample.colors[i];img.data[i*4]=c>>16&255;img.data[i*4+1]=c>>8&255;img.data[i*4+2]=c&255;img.data[i*4+3]=255;}ctx.putImageData(img,0,0);
  }
  function resetRegionEvidence(){regionMissSince=null;regionVerified=false;}
  function configure(persist=true){const p=regionInput.value.split(",").map(Number);region=DirectionNavigation.validMinimapRegion(p)?p:null;manualRejected=false;resetRegionEvidence();camera=null;cameraTracker.reset();resetTerrain();autoRegion=null;nextSearch=0;calibration.reset();cameraProcessor.close();navEpoch++;if(persist)void a2.storage.set("cube-minimap-config",{region:regionInput.value,north:true}).catch(()=>{});}
  function editCalibration(){if(calibrating){clearTimeout(centerTimer);centerTimer=null;endCalibration();}configEdited=true;configure();update();}
  regionInput.addEventListener("change",editCalibration);
  document.getElementById("cube-rediscover").onclick=()=>{if(calibrating||!preferences.enabled)return;stopArrowTest();regionInput.value="";configEdited=true;configure();discoveryUntil=Date.now()+12000;update();};
  void a2.storage.get("cube-minimap-config").then(v=>{if(v&&!configEdited){regionInput.value=typeof v.region==="string"?v.region:"";configure(false);update();}}).catch(()=>{});
  function sampleCamera(active,distance){
   if(calibrating)return;
   if(navDisposed||!active){if(cameraWanted){cameraWanted=false;resetRegionEvidence();camera=null;cameraTracker.reset();resetTerrain();cameraProcessor.close();navEpoch++;clearTimeout(navTimer);navTimer=null;}return;}
   cameraWanted=true;
   if(navSampling||navTimer!==null)return;
   const roiNow=(!manualRejected&&region)||autoRegion;
   const delay=DirectionNavigation.captureDelay(distance,Date.now()-cameraStarted,Boolean(roiNow),!camera||Date.now()-cameraEvidenceAt>CAMERA_FRESH_MS);
   const nativePace=Boolean(roiNow&&regionMissSince===null);
   const run=async()=>{navTimer=null;if(calibrating)return;const live=model.snapshot();if(!preferences.enabled||!live.running||live.paused||(!(navEnabled&&live.targets.length)&&discoveryUntil<=Date.now())){refreshNavigation(live);return;}navSampling=true;cameraStarted=Date.now();const epoch=navEpoch;
    try{
     const roi=(!manualRejected&&region)||autoRegion;
     // A heading dropout is not a displaced minimap. Search only after
     // independent geometry evidence is lost, retaining the last crop until
     // a replacement is confirmed on two frames.
     const lost=regionMissSince!==null&&Date.now()-regionMissSince>=2500;
     if((!roi||lost)&&Date.now()>=nextSearch){
      nextSearch=Date.now()+1500;
      const full=await sampleMinimap([0,0,1000,1000]);
      if(epoch!==navEpoch)return;
      if(full){
       if(calibration.observe(full.rect)){autoRegion=null;manualRejected=!!region;resetRegionEvidence();camera=null;cameraTracker.reset();resetTerrain();}
       const located=await cameraProcessor.process("locate",full.colors,full.rect.width/full.rect.height);
       if(epoch!==navEpoch)return;
       const confirmed=calibration.propose(located);
       if(confirmed){autoRegion=confirmed;manualRejected=!!region;regionVerified=true;regionMissSince=null;camera=null;cameraTracker.reset();resetTerrain();}
       else if(calibration.pending())nextSearch=Date.now()+500;
      }
     }else if(roi){
      const wait=nativePace?delay:0,captureStart=Date.now()+wait;cameraStarted=captureStart;const sample=await sampleMinimap(roi,wait);
      if(epoch===navEpoch){if(sample&&calibration.observe(sample.rect)){camera=null;cameraTracker.reset();resetTerrain();cameraProcessor.close();autoRegion=null;manualRejected=!!region;resetRegionEvidence();nextSearch=Date.now();return;}const aspect=sample?sample.rect.width*roi[2]/(sample.rect.height*roi[3]):1;const received=Date.now(),captured=captureStart+Math.round((received-captureStart)/2);const h=sample&&await cameraProcessor.process("heading",sample.colors,aspect,captured,epoch+":"+roi.join(","));
       if(epoch!==navEpoch)return;
       const timely=Date.now()-captured<=CAMERA_FRESH_MS&&received-captureStart<=450;
       if(sample){if(lastCaptureAt&&captured>lastCaptureAt&&captured-lastCaptureAt<1000)captureInterval=captureInterval?captureInterval*.75+(captured-lastCaptureAt)*.25:captured-lastCaptureAt;else captureInterval=0;lastCaptureAt=captured;captureLatency=Date.now()-captured;headingMethod=timely&&h?h.method:"none";}
       // The marker and the cone are independent evidence of a centered map.
       // Flow alone cannot verify geometry. A missing capture (e.g. focus
       // loss) is not evidence of a HUD move.
       const direct=h&&h.method!=="flow"&&h.confidence>=(regionVerified ? .4 : .55);
       const centered=DirectionNavigation.centerMarkerPresent(sample?.colors)||direct;
       if(sample?.colors?.length===192*192&&timely){
        if(centered){regionVerified=true;regionMissSince=null;}
        else {regionMissSince??=captured;if(captured-regionMissSince>=2500)regionVerified=false;}
       }
       camera=cameraTracker.sample(timely&&centered&&h?.confidence>=.4?h:null,captured,false);
       if(timely&&centered&&h&&h.confidence>=.4&&camera){const disagreement=Math.abs(DirectionNavigation.delta(camera.degrees,h.degrees));if(disagreement<=25)cameraEvidenceAt=captured;else if(h.method!=="flow"&&disagreement>65)cameraEvidenceAt=0;}
       // Fixed north-up terrain registration needs geometry, not the
       // current cone angle. Its own matching/error checks bound estimates.
       if(sample&&timely&&regionVerified){
        const estimate=terrain.sample(sample.colors,aspect,captured,epoch+":"+roi.join(","),model.snapshot().positionFix);
        model.setVisual(estimate);
        // A matched stationary terrain reference independently confirms the
        // existing crop even during a brief player-marker/cone dropout.
        if(estimate?.stationary)regionMissSince=null;
       }else if(!regionVerified){terrain.reset();model.setVisual(null);}
       if(sample){previewSample(sample,captured);if(recording&&recording.samples.length<24&&captured-recordAt>=250&&captured-recording.started<=60000){const snapshot=model.snapshot();captureDebug(sample,aspect,captured,h,snapshot.positionFix,snapshot.visualEstimate);}}
       if(Date.now()-lastRadarUpdate>=125){lastRadarUpdate=Date.now();update();}
      }
     }
    }
    catch{if(epoch===navEpoch){regionMissSince??=Date.now();resetTerrain();cameraProcessor.close();camera=cameraTracker.sample(null,Date.now(),false);}}
    finally{navSampling=false;if(!navDisposed)refreshNavigation();}
   };
   if(nativePace)void run();else navTimer=setTimeout(run,delay);
  }
  function refreshNavigation(state=model.snapshot()){
    if(navDisposed)return;
    const navActive=preferences.enabled&&state.running&&!state.paused;
    if(!navActive){navSelector.reset();ringTracker.reset();if(!preferences.enabled&&calibrating){clearTimeout(centerTimer);centerTimer=null;navEpoch++;clearPicker();calibrating=false;centerButton.disabled=selectButton.disabled=false;}}
    const now=Date.now(),rawAge=state.positionFix?now-state.positionFix.at:Infinity;
    const visual=state.visualEstimate;
    const ringCandidate=navActive&&navEnabled&&!calibrating?ringTracker.observe(state.targets,state.positionFix,now):null;
    const ring=!visual&&rawAge>=1500&&ringCandidate?.until>now?ringCandidate:null;
    const target=navActive?navSelector.choose(state.targets,state.visualEstimate?.at??state.positionFix?.at,Boolean(state.positionFix&&rawAge<1500)):null;
    announceProximity(target,state);
    const guided=ring&&target?.spot&&!target.uncertain?{...target,east:(target.spot.x-ring.x)/100,north:(ring.y-target.spot.y)/100}:target;
    const cameraFresh=camera?.until>now&&now-cameraEvidenceAt<=CAMERA_FRESH_MS;
    const offset=northCorrection==="auto"?(terrain.orientation()??0):Number(northCorrection);
    const worldCamera=cameraFresh?{degrees:DirectionNavigation.norm(camera.degrees+offset),until:Math.min(camera.until,cameraEvidenceAt+CAMERA_FRESH_MS)}:null;
    const positioned=!calibrating&&navActive&&navEnabled&&guided&&(ring?.until??state.positionUntil)>now;
    // Retain a neutral guide during bounded position or camera loss; no reference switching.

    // Camera orientation belongs to the camera, not the position stream.
    // Keep sampling during stationary or missing fixes; stop when no cube or
    // when game/assistant is inactive. One in-flight capture, no frame backlog.
    sampleCamera(!!(navActive&&((navEnabled&&state.targets.length)||discoveryUntil>now)),target?.distance);
    if(panelVisible){
      const status=!navEnabled?"Direction compass disabled":regionInput.value.trim()&&!region?"Invalid override · searching automatically":manualRejected&&!autoRegion?"Manual region unverified · searching automatically":!state.targets.length?"Watching for cubes":!target?"Waiting for reliable cube coordinates":ring?"Estimated horizontal position · visibility boundaries":target.uncertain||!visual&&rawAge>1500?"Last known position · direction paused":!worldCamera?"Reacquiring camera · distance only":visual&&target.distance<=visual.error?"Inside estimated cube area · close-range cue":visual?"Estimated player position · terrain tracking":"Confirmed player position · camera tracking";
      const d=terrain.diagnostics();setText("cube-position-debug","Position age: "+(Number.isFinite(rawAge)?Math.max(0,Math.round(rawAge))+" ms":"unknown")+" · terrain "+(d.calibrated?"calibrated":"learning")+" · matches "+d.samples+" / rejected "+d.rejected+" · corrections "+d.corrections+" · capture "+(captureInterval&&now-lastCaptureAt<1000?(1000/captureInterval).toFixed(1)+" Hz / "+captureLatency+" ms":"waiting")+" · heading "+headingMethod);
      const roi=(!manualRejected&&region)||autoRegion;
      setText("cube-detection-status",roi?((!manualRejected&&region)?"Manual hint":"Automatic region")+" · "+roi.join(", ")+" · "+(regionVerified?"minimap verified":"verifying minimap")+" · "+(cameraFresh?"camera verified":"waiting for camera evidence"):calibration.pending()?"HUD anchors found · confirming geometry":discoveryUntil>now?"Searching entire game client (12-second test)":"No verified minimap region");
      setText("cube-camera-status",status);
      setText("cube-position-sources",state.positionSources.map(s=>s.source+": "+s.count+" fixes · "+Math.max(0,Math.round(now-s.at))+" ms ago").join("\\n")||"Waiting for position events");
    }
    if(arrowTestUntil>now){navigation.update({east:24,north:36,height:8,until:arrowTestUntil,freshUntil:arrowTestUntil,heading:{camera:{degrees:0,until:arrowTestUntil}},preview:true});return;}
    navigation.update(positioned?{v4:true,closeRange:target.closeRange,east:guided.east,north:guided.north,height:ring?null:guided.height,until:ring?.until??state.positionUntil,freshUntil:ring?.until??state.positionFreshUntil,positionOld:!ring&&state.positionOld,estimated:Boolean(visual||ring),heightUnknown:Boolean(ring)||rawAge>=1500,heightUntil:state.positionFix?state.positionFix.at+1500:null,error:ring?.error??visual?.error,uncertain:guided.uncertain,requireCamera:true,projection:null,heading:{camera:worldCamera}}:null);
  }
  window.addEventListener("pagehide",()=>{navDisposed=true;stopArrowTest();navigation.update(null);discoveryUntil=0;navEpoch++;resetTerrain();cameraProcessor.close();clearTimeout(navTimer);clearTimeout(centerTimer);clearPicker();},{once:true});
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
    if(!preferences.enabled||!preferences.sound||!preferences.volume||!proximityVoice||window.companionQuiet||state.positionOld||state.visualEstimate||target?.uncertain||!Number.isFinite(target?.distance)||state.inventoryOld)return;
    const synth=window.speechSynthesis,Speech=window.SpeechSynthesisUtterance;
    if(!synth||!Speech||synth.speaking||synth.pending||Date.now()-voiceAt<2000)return;
    const cue=DirectionNavigation.proximityCue({...target,until:state.positionUntil},null,Date.now());const milestone=cue?.milestone;
    const spot=target.spot, key=spot?JSON.stringify([spot.map,spot.cubeType,Math.round(spot.x/200),Math.round(spot.y/200),Math.round(spot.z/200)]):target.id;
    if(milestone===undefined||key==null||milestone>=(spoken.get(key)??Infinity))return;
    try{const utterance=new Speech((spot?.cubeType==="large"?"Large hidden cube":"Hidden cube")+", "+cue.text);utterance.volume=preferences.volume/100*(window.companionVolume??1);utterance.rate=1.1;synth.speak(utterance);spoken.set(key,milestone);voiceAt=Date.now();if(spoken.size>64)spoken.delete(spoken.keys().next().value);}catch{}
  }
  const navToggle=document.getElementById("directional-navigation");
  navToggle.disabled=true;
  CubeWaypoint.mountPreview(document.getElementById("cube-waypoint-preview"));
  navToggle.addEventListener("change",()=>{navEnabled=navToggle.checked;void a2.storage.set("directional-navigation",navEnabled).catch(()=>{});update();});
  void a2.storage.get("directional-navigation").catch(()=>null).then(v=>{navEnabled=v!==false;navToggle.checked=navEnabled;navToggle.disabled=false;update();});`);
 s=once(s,'      const markers = state.targets.filter(target => Number.isFinite(target.distance)).slice(0, 8);',`      const primary=preferences.enabled&&state.running&&!state.paused?navSelector.choose(state.targets,state.visualEstimate?.at??state.positionFix?.at,Boolean(state.positionFix&&Date.now()-state.positionFix.at<1500)):null;
      const markers = state.targets.filter(target => Number.isFinite(target.distance)).sort((a,b)=>Number(b.id===primary?.id)-Number(a.id===primary?.id)).slice(0,8);`);
 s=once(s,'markers.map(({ spot, east, north, height }) => ({ cubeType: spot.cubeType, east, north, height }))','markers.map(({ id, spot, east, north, height, uncertain }) => ({ cubeType: spot.cubeType, east, north, height, uncertain, primary:id===primary?.id }))');
 s=once(s,'const [saved, dismissed, previouslyLocked] = await Promise.all([','const [saved, dismissed, previouslyLocked, storedHistory] = await Promise.all([');
 s=once(s,'a2.widgets.locked().catch(() => false)\n    ]);','a2.widgets.locked().catch(() => false),\n      a2.storage.get("discovery-history").catch(()=>undefined)\n    ]);\n    discoveryLog=DirectionNavigation.mergeDiscoveries(storedHistory,[]);historyLoaded=storedHistory!==undefined;');
 s=once(s,'      render(state);\n      try {',`      syncDiscoveryHistory(state);
      render(state);
      refreshNavigation(state);
      try {`);
 s=once(s,'    if (name !== widgetName) return;','    if(name==="navigation"){if(data?.ready)navigation.ready();return;}\n    if (name !== widgetName) return;');
 s=once(s,'viewRevision++;\n        if ([20, 21, 22, 23].includes(model.currentMap())) {','viewRevision++; camera=null;cameraTracker.reset();resetTerrain();cameraProcessor.close();navSelector.reset();ringTracker.reset();spoken.clear();navEpoch++;\n        if ([20, 21, 22, 23].includes(model.currentMap())) {');
 s=once(s,'viewRevision++; previewUntil=0; clearTimeout(previewTimer); releaseAudio(); update();','viewRevision++; camera=null;cameraTracker.reset();resetTerrain();cameraProcessor.close();navSelector.reset();ringTracker.reset();spoken.clear();navEpoch++; previewUntil=0; clearTimeout(previewTimer); releaseAudio(); update();');
 s=once(s,'if (changed === "save-dismissals") save("dismissed-spots", model.dismissedSpots());','if(name==="teleport-position"&&changed){viewRevision++;camera=null;cameraTracker.reset();resetTerrain();cameraProcessor.close();navSelector.reset();ringTracker.reset();navEpoch++;}\n      if (changed === "save-dismissals") save("dismissed-spots", model.dismissedSpots());');
 s=once(s,'if (identity !== lastIdentity) { viewRevision++; lastIdentity = identity; }','if (identity !== lastIdentity) { viewRevision++; lastIdentity = identity; camera=null;cameraTracker.reset();resetTerrain();cameraProcessor.close();navSelector.reset();ringTracker.reset();spoken.clear();navEpoch++; }');
 s=once(s,'if ((widgetOpen && widgetErrors < 3)','if (navigation.active() || (widgetOpen && widgetErrors < 3)');
 return s;
});
assert.equal(raidSnapshot(),raidBefore,'Navigation must not modify any Boss Telegraph asset or decoder');
console.log('Staged Hidden Cube navigation; Boss Telegraph bundle unchanged');
