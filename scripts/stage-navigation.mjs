import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
const root=path.resolve(process.argv[2]);
const engine=fs.readFileSync(new URL('../assistants/shared/navigation.js',import.meta.url),'utf8');
const read=(id,file)=>fs.readFileSync(path.join(root,id,file),'utf8');
const write=(id,file,value)=>fs.writeFileSync(path.join(root,id,file),value);
function edit(id,file,fn){const old=read(id,file),next=fn(old);if(next===old)throw Error('No navigation transformation: '+id+'/'+file);if(file.endsWith('.js'))new vm.Script(next);write(id,file,next);}
function once(s,from,to){if(s.split(from).length!==2)throw Error('Navigation anchor not unique: '+from);return s.replace(from,()=>to);}
function insertScript(s,filename){const re=new RegExp('<script\\b[^>]*src=["\\\'](?:\\.\\/)?'+filename.replace('.','\\.')+'["\\\'][^>]*><\\/script>');if(!re.test(s))throw Error('Missing script '+filename);return s.replace(re,m=>'<script src="navigation.js"></script>'+m);}
function checkbox(id,label,help){return '<label class="setting"><span><b>'+label+'</b><small>'+help+'</small></span><input id="'+id+'" type="checkbox" role="switch"></label>';}
const cube='hidden-cube-radar', raid='boss-telegraph';
write(cube,'waypoint.js',fs.readFileSync(new URL('../assistants/shared/cube-waypoint.js',import.meta.url),'utf8'));
for(const id of [cube,raid]){
 write(id,'navigation.js',engine);
 edit(id,'widget.html',s=>insertScript(s,'widget.js'));
 edit(id,'widget.js',s=>'if(window.a2?.widget?.name==="navigation" || new URLSearchParams(location.search).get("name")==="navigation"){DirectionNavigation.mount(window.a2);}else{\n'+s+'\n}\n');
}
edit(cube,'index.html',s=>{s=insertScript(s,'panel.js').replace('<script src="navigation.js"></script>','<script src="navigation.js"></script><script src="waypoint.js"></script>');const re=/<label class="setting"><span><b>Show radar<\/b>[\s\S]*?<\/label>/;if(!re.test(s))throw Error('Missing radar setting'); s=s.replace(re,m=>m+checkbox('directional-navigation','Legacy direction compass','Movement-relative or north-up; not camera-relative.'));
 // Keep the independent overlay switch visible; group the two cosmetic sliders.
 const appearance=/<label class="field"><span><b>Background opacity<\/b>[\s\S]*?<\/label><label class="field"><span><b>Radar size<\/b>[\s\S]*?<\/label>/;
 if(!appearance.test(s))throw Error('Missing radar appearance fields');
 return s.replace(appearance,m=>'<details id="radar-display-fine-tuning"><summary>Size, opacity &amp; waypoint preview</summary>'+m+"<details id=\"cube-waypoint-preview\"><summary>Modern waypoint preview (not live)</summary><p>Simulated camera only. Live waypoint navigation requires a verified camera pose and game viewport. Your radar and legacy compass are unchanged.</p><div data-viewport style=\"position:relative;height:210px;min-width:0;overflow:hidden;border-radius:10px;background:linear-gradient(160deg,#35535d,#182b28);pointer-events:none\"><div style=\"position:absolute;inset:50% 0 0;background:linear-gradient(145deg,#31473e,#172a23);clip-path:polygon(0 36%,23% 2%,42% 41%,70% 10%,100% 35%,100% 100%,0 100%)\"></div><div style=\"position:absolute;left:50%;top:70%;width:2px;height:10px;background:#c2d9d4;opacity:.6\"></div></div><label>Camera rotation <input data-yaw type=\"range\" min=\"-180\" max=\"180\" value=\"60\" style=\"width:100%\"></label><label>Camera pitch <input data-pitch type=\"range\" min=\"-65\" max=\"65\" value=\"0\" style=\"width:100%\"></label><label><input data-distance-toggle type=\"checkbox\" checked> Distance</label> <label><input data-elevation-toggle type=\"checkbox\" checked> Elevation</label><p data-status aria-live=\"polite\"></p></details>"+'</details>');});
edit(cube,'panel.js',s=>{
 // Leave localPosition to assistant-lifecycle.mjs, which applies the canonical
 // stale-position guard after this stage. Rewriting it here breaks that strict anchor.
 s=once(s,'return { running, paused, targets, travelHeading, projection, keys, blocked,','return { running, paused, targets, travelHeading, projection, keys, blocked, positionUntil:localPosition?position.at+POSITION_AGE:null, headingUntil:travelHeading!==null?position.at+TRAVEL_HEADING_AGE:null,');
 s=once(s,'const widgetName = "radar";',`const widgetName = "radar";
  const navigation=DirectionNavigation.controller(a2);
  let navEnabled=false;
  const navToggle=document.getElementById("directional-navigation");
  navToggle.disabled=true;
  CubeWaypoint.mountPreview(document.getElementById("cube-waypoint-preview"));
  navToggle.addEventListener("change",()=>{navEnabled=navToggle.checked;void a2.storage.set("directional-navigation",navEnabled).catch(()=>{});update();});
  void a2.storage.get("directional-navigation").catch(()=>false).then(v=>{navEnabled=v===true;navToggle.checked=navEnabled;navToggle.disabled=false;update();});`);
 s=once(s,'      render(state);\n      try {',`      render(state);
      const navTarget=state.targets.find(t=>Number.isFinite(t.distance));
      navigation.update(navEnabled&&preferences.enabled&&state.running&&!state.paused&&navTarget&&state.positionUntil?{east:navTarget.east,north:navTarget.north,height:navTarget.height,until:state.positionUntil,projection:state.projection,heading:{travel:state.travelHeading===null?null:{degrees:state.travelHeading,until:state.headingUntil}}}:null);
      try {`);
 s=once(s,'    if (name !== widgetName) return;','    if(name==="navigation"){if(data?.ready)navigation.ready();return;}\n    if (name !== widgetName) return;');
 s=once(s,'if ((widgetOpen && widgetErrors < 3)','if (navigation.active() || (widgetOpen && widgetErrors < 3)');
 return s;
});
edit(raid,'index.html',s=>{s=insertScript(s,'plugin.js');const re=/<label class="setting"><span><b>Lock overlay<\/b>[\s\S]*?<\/label>/;if(!re.test(s))throw Error('Missing raid overlay layout setting');return s.replace(re,m=>m+checkbox('safe-tile-navigation','Safe tile navigation','Optional arrow for the verified safe tile; north-up fallback.'));});
edit(raid,'bingo-board.js',s=>{
 s=once(s,'north: Math.round(-angle * 180 / Math.PI) || 0, count: tiles.length','north: Math.round(-angle * 180 / Math.PI) || 0, count: tiles.length, safePoint:(()=>{const t=tiles.find(t=>t.safe);return {x:t.x,y:t.y,z:t.z};})()');
 s=once(s,'display(now) {','display(now, navigation=false) {');
 return once(s,'return { safe, north, until: floor.until };','return { safe, north, until: floor.until, ...(navigation?{safePoint:floor.solution.safePoint}:{}) };');
});
edit(raid,'logic.js',s=>once(once(s,'bingoBoard() {','bingoBoard(navigation=false) {'),'const board = grid.display(t);','const board = grid.display(t,navigation);'));
edit(raid,'plugin.js',s=>{
 s=once(s,'let bingoOpen = false;',`const navigation=DirectionNavigation.controller(a2), navPose=DirectionNavigation.pose();
let navEnabled=false;
const navToggle=document.getElementById("safe-tile-navigation");
navToggle.disabled=true;
navToggle.addEventListener("change",()=>{navEnabled=navToggle.checked;if(navEnabled)navPose.setMap(engine.currentMap());else navPose.reset();void a2.storage.set("safe-tile-navigation",navEnabled).catch(()=>{});syncNavigation();});
void a2.storage.get("safe-tile-navigation").catch(()=>false).then(v=>{navEnabled=v===true;navToggle.checked=navEnabled;navToggle.disabled=false;if(navEnabled)navPose.setMap(engine.currentMap());syncNavigation();});
function syncNavigation(){
 const board=navEnabled&&prefs.enabled&&prefs.bingoGrid&&gameOpen?engine.bingoBoard(true):null;
 const target=board?.safePoint?navPose.target(board.safePoint,engine.currentMap()):null;
 navigation.update(target&&!(board.protectedUntil>Date.now())?{...target,until:Math.min(target.until,board.until)}:null);
}
let bingoOpen = false;`);
 s=once(s,'async function syncBingoWidget() {','async function syncBingoWidget() {\n  syncNavigation();');
 s=once(s,'a2.on("decoded:raid-map-loaded",',`for(const type of ["map-position","teleport-position","own-cast-position","own-buff-position","own-buff-position-b"]){
 a2.on("decoded:"+type,(d,meta)=>{if(!navEnabled||!prefs.enabled||!prefs.bingoGrid||!gameOpen)return;if(navPose.record(type,d,atOf(meta)))syncNavigation();});
}
a2.on("decoded:raid-map-loaded",`);
 s=once(s,'if (engine.mapLoaded(d, atOf(meta))) {','if (engine.mapLoaded(d, atOf(meta))) {\n    navPose.setMap(engine.currentMap());');
 s=once(s,'a2.on("widget-message", ({ name, data } = {}) => {','a2.on("widget-message", ({ name, data } = {}) => {\n  if(name==="navigation"){if(data?.ready)navigation.ready();return;}');
 // A game stop always clears guidance; the existing grid lifecycle remains unchanged.
 s=once(s,'  gameOpen = open;','  gameOpen = open;\n  if(!open){navPose.reset();navigation.update(null);}');
 return s;
});
const cm=JSON.parse(read(cube,'manifest.json')),rm=JSON.parse(read(raid,'manifest.json'));
const names=['map-position','teleport-position','own-cast-position','own-buff-position','own-buff-position-b'];
for(const name of names){const decoder=cm.decoders.find(d=>d.name===name);if(!decoder)throw Error('Missing verified coordinate decoder '+name);if(!rm.decoders.some(d=>d.name===name))rm.decoders.push(decoder);if(!rm.permissions.includes('decoder:'+name))rm.permissions.push('decoder:'+name);}
write(raid,'manifest.json',JSON.stringify(rm,null,2)+'\n');
console.log('Staged optional navigation overlays in Companion assistant bundle');
