import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';

export async function testCubeRadar(bundle) {
 const normalizeEol=text=>text.replace(/\r\n/g,'\n');
 const panel=normalizeEol(fs.readFileSync(path.join(bundle,'hidden-cube-radar/panel.js'),'utf8'));
 const html=fs.readFileSync(path.join(bundle,'hidden-cube-radar/index.html'),'utf8');
 assert.ok(!html.includes('cube-north-up'),'North-up is an automatic game default, not a user setting');
 assert.ok(html.includes('id="cube-minimap-region" type="text"'),'Manual override remains a styled text field');
 const widget=normalizeEol(fs.readFileSync(path.join(bundle,'hidden-cube-radar/widget.js'),'utf8'));
 new vm.Script(widget);
 // Navigation must initialize in the same script as each consumer. The
 // independent source remains available for worker importScripts.
 const engine=normalizeEol(fs.readFileSync(path.join(bundle,'hidden-cube-radar/navigation.js'),'utf8'));
 const widgetHtml=fs.readFileSync(path.join(bundle,'hidden-cube-radar/widget.html'),'utf8');
 assert(!html.includes('src="navigation.js"')&&!widgetHtml.includes('src="navigation.js"'),'Navigation must not depend on a separate page script request');
 const startup=panel.indexOf('const real=window.a2;');
 // Check the actual startup insertion point rather than assuming the upstream
 // bootstrap calls cube_panel with a particular argument spelling.
 const startupPrefix='const real=window.a2;\n';
 assert(startup>0,'Panel startup host binding must exist');
 assert.equal(panel.slice(startup,startup+startupPrefix.length+engine.length),startupPrefix+engine,'Panel startup must embed the exact navigation engine immediately after host binding');
 assert(widget.startsWith(engine),'Radar widget must include its navigation engine before startup');
 assert.match(fs.readFileSync(path.join(bundle,'hidden-cube-radar/camera-worker.js'),'utf8'),/importScripts\("navigation\.js"\)/);

 // Run the shipped navigation widget branch, not just the panel's preview
 // status. A simulation must render even with no game/minimap/position.
 {
  const el=()=>({style:{},dataset:{},children:[],append(child){this.children.push(child);},replaceChildren(){this.children=[];}});
  const body=el(),head=el(),handlers=new Map(),posts=[];
  let paint=null;
  const doc={body,head,documentElement:el(),hidden:true,createElement:el,addEventListener(){}};
  const sdk={on:(name,fn)=>handlers.set(name,fn),ready:async()=>{},widget:{name:"navigation",areas:async()=>{},post:async data=>posts.push(data)}};
  const win={a2:sdk,innerWidth:232,innerHeight:132,addEventListener(){}};
  vm.runInNewContext(widget,{window:win,document:doc,URLSearchParams,location:{search:""},performance:{now:()=>100},
   requestAnimationFrame:fn=>{paint=fn;return 1;},cancelAnimationFrame(){},setTimeout:()=>1,clearTimeout(){}});
  for(let i=0;i<20;i++)await Promise.resolve();
  assert.ok(posts.some(p=>p.ready===true),"Navigation widget sends actual ready handshake");
  const until=Date.now()+30000;
  handlers.get("widget")({navigationProbe:true,navigation:{east:24,north:36,height:8,until,freshUntil:until,heading:{camera:{degrees:0,until}},preview:true}});
  for(let i=0;i<10;i++)await Promise.resolve();assert.equal(posts.filter(p=>p.ready===true).length,2,"Cached renderer acknowledges delivery probe");
  // Even a hidden/retained native webview must paint the first frame synchronously.
  if(paint)paint(120);
  const card=body.children[0];assert.equal(card.style.display,"grid");assert.equal(card.children[1].textContent,"↑ 8 m above");assert.match(card.children[2].textContent,/Test/);
  handlers.get("widget")({navigation:null});assert.equal(card.style.display,"none");
 }

 const modelEnd=panel.indexOf('// hidden-cube-radar/panel.js');
 assert.ok(modelEnd>0);
 const create=vm.runInNewContext(panel.slice(0,modelEnd)+'return HiddenCubeRadar.create;}\ncube_panel(null,null)',{window:{}});
 let now=10000;
 const bits=new DataView(new ArrayBuffer(4));
 const word=v=>{bits.setFloat32(0,v,true);return bits.getUint32(0,true);};
 const point=(x=10000,y=10000,z=0)=>({x:word(x),y:word(y),z:word(z)});
 const bag={name:'Test',serverId:1,inventory:[{place:'bag',item:610900001,count:10}]};
 const spawn=(id=1,x=11000)=>({kind:4,template:1200039,object:id,...point(x)});
 const manifest=JSON.parse(fs.readFileSync(path.join(bundle,'hidden-cube-radar/manifest.json'),'utf8'));
 for(const name of ['own-stop-even','own-stop-odd','own-correction-3e','own-correction-3f','own-correction-40','own-relocation','own-heading-turn','own-heading-dodge']){
  const d=manifest.decoders.find(d=>d.name===name);assert.equal(d?.self,'entity');assert.ok(manifest.permissions.includes('decoder:'+name));
 }
 const cast=manifest.decoders.find(d=>d.name==='own-target-cast-position');
 assert.equal(cast?.self,'target');assert.deepEqual(cast.fields,manifest.decoders.find(d=>d.name==='own-cast-position').fields);
 assert.ok(manifest.permissions.includes('decoder:own-target-cast-position'));
 {
  let clock=now;const own=create(()=>clock,()=>clock);own.game(true);own.inventory(bag);
  own.record('map-position',{map:7,...point()},{at:clock});
  clock+=100;own.record('own-target-cast-position',{kind:2,actor:5,target:1,...point(10300)},{at:clock});
  assert.equal(own.snapshot().positionFix.x,10300);
  clock+=100;assert.equal(own.record('own-target-cast-position',{kind:2,actor:1,target:1,...point(10400)},{at:clock}),false);
  assert.equal(own.record('own-target-cast-position',{kind:1,actor:5,target:1,...point(10400)},{at:clock}),false);
 }
 const m=create(()=>now,()=>now);
 const record=(name,value,at=now)=>m.record(name,value,{at});
 m.game(true);m.inventory(bag);record('map-position',{map:7,...point()});
 record('cube-spawn',spawn());assert.equal(m.snapshot().targets[0].distance,10);
 assert.equal(m.snapshot().discoveries.length,1);
 m.acknowledge([1]);now+=100;
 record('cube-remove',{object:1,reason:1});
 assert.equal(m.snapshot().targets[0].uncertain,true,'short range loss retains a visibly uncertain target');
 now+=100;record('cube-spawn',spawn());
 assert.equal(m.snapshot().targets[0].announced,true,'rediscovery within grace does not repeat alert');
 assert.equal(m.snapshot().discoveries.length,1);
 now+=100;record('cube-remove',{object:1,reason:1});now+=7000;assert.equal(m.snapshot().targets[0].uncertain,true);record('cube-spawn',spawn());assert.equal(m.snapshot().discoveries.length,1);
 now+=100;record('cube-remove',{object:1,reason:1});now+=100;record('cube-spawn',spawn(2));
 assert.equal(m.snapshot().targets[0].announced,true,'different replacement id at same spot does not repeat alert');
 now+=100;record('cube-remove',{object:2,reason:1});now+=100;
 record('cube-remove',{object:2,reason:4});now+=100;
 record('cube-remove',{object:1,reason:4});
 assert.equal(m.snapshot().targets.length,0,'confirmed opening clears an uncertain target immediately');
 now+=100;record('cube-spawn',spawn());
 now+=100;record('cube-remove',{object:1,reason:1});now+=12001;
 assert.equal(m.snapshot().targets.length,0,'range-loss grace is bounded');
 record('cube-spawn',spawn());

 m.setVisual({x:10200,y:10000,z:0,fixAt:m.snapshot().positionFix.at,at:now,until:now+350,error:1.4});assert.equal(m.snapshot().targets[0].distance,8);assert.ok(m.snapshot().visualEstimate);
 m.setVisual({x:10200,y:10000,z:0,fixAt:m.snapshot().positionFix.at-1,at:now,until:now+350,error:1.4});assert.equal(m.snapshot().targets[0].distance,10,'visual estimate cannot overwrite a newer fix');
 now+=7000;assert.equal(m.snapshot().targets[0].distance,10);assert.equal(m.snapshot().positionOld,true);
 m.inventory({name:'Test',serverId:1});assert.equal(m.snapshot().targets.length,1);
 record('map-position',{map:7});assert.equal(m.snapshot().targets[0].distance,10);
 now+=54000;assert.equal(m.snapshot().targets.length,1);assert.equal(m.snapshot().targets[0].distance,10);assert.equal(m.snapshot().positionOld,true);assert.ok(m.snapshot().positionUntil>now,"stationary last-known radar never resets on packet silence");
 record('own-cast-position',{kind:2,actor:1,target:1,...point()});assert.equal(m.snapshot().targets[0].distance,10);
 now+=200;record('own-cast-position',{kind:2,actor:1,target:1,...point(10150)});
 now+=6001;assert.ok(Number.isFinite(m.snapshot().targets[0].distance));assert.equal(m.snapshot().positionOld,true,"moving fix expires for guidance but remains last known");
 record('cube-remove',{object:1,reason:4});assert.equal(m.snapshot().targets.length,0);
 record('cube-spawn',spawn(),now-1);assert.equal(m.snapshot().targets.length,0);
 now+=1;record('cube-spawn',spawn());assert.equal(m.snapshot().targets.length,1);
 record('map-position',{map:20,...point()});assert.equal(m.snapshot().targets.length,0);assert.equal(m.snapshot().paused,true);
 now+=1;record('map-position',{map:7,...point()});record('cube-spawn',spawn());assert.equal(m.snapshot().targets.length,1);
 m.inventory({...bag,inventory:[]});assert.equal(m.snapshot().targets.length,0);
 m.inventory(bag);assert.equal(m.snapshot().targets.length,1);
 m.inventory({...bag,name:'Other'});assert.equal(m.snapshot().targets.length,0);
 m.game(false);assert.equal(m.snapshot().positionUntil,null);
 {
  const n=create(()=>now,()=>now);n.game(true);n.inventory(bag);
  n.record('map-position',{map:7,...point()},{at:now});
  n.record('cube-spawn',spawn(),{at:now});
  now+=10;n.record('own-stop-even',{entity:1,...point(10050)},{at:now});
  assert.equal(n.snapshot().positionFix.x,10050,'self stop refresh accepted even inside old throttle');
  now+=100;n.record('cube-spawn',spawn(1,12500),{at:now});
  assert.ok(n.snapshot().targets[0].uncertain,'contradictory stationary cube coordinates pause the arrow');
  assert.equal(n.snapshot().targets[0].spot.x,11000);
  now+=100;n.record('cube-spawn',spawn(1,12500),{at:now});
  assert.equal(n.snapshot().targets[0].spot.x,12500);assert.equal(n.snapshot().targets[0].uncertain,false);
 }


 {
  const n=create(()=>now,()=>now);n.game(true);n.inventory(bag);
  const r=(name,data)=>n.record(name,data,{at:now});
  r('map-position',{map:7,...point()});r('cube-spawn',spawn(11,14000));
  now+=150;r('own-cast-position',{kind:2,actor:1,target:1,...point(10150)});
  now+=150;r('own-stop-even',{entity:1,...point(10400)});
  now+=150;assert.equal(n.snapshot().targets[0].distance,36,'explicit stop must not extrapolate movement');
  assert.equal(n.snapshot().projection,null);
  assert.equal(n.snapshot().positionSources.find(s=>s.source==='own-stop-even').count,1);
  assert.equal(r('own-heading-turn',{yaw:word(0)}),true);
  assert.equal(n.snapshot().characterHeading.degrees,90);
  assert.equal(r('map-heading',{map:8,yaw:word(90)}),false);
  assert.equal(r('own-heading-dodge',{skill:11000100,castFlags:0,targetFlags:0,yaw:word(-90)}),true);
  assert.equal(n.snapshot().characterHeading.degrees,0);
  now+=1201;assert.equal(n.snapshot().characterHeading,null);
 }
 // Drive the real staged panel with a bounded fake host and deterministic timer.
 now=10000;let seq=0;const timers=new Map(),listeners=new Map(),nodes=new Map();
 const schedule=(fn,ms,repeat=0)=>{const id=++seq;timers.set(id,{fn,at:now+ms,repeat});return id;};
 const cancel=id=>timers.delete(id);
 const settle=async()=>{for(let i=0;i<40;i++)await Promise.resolve();};
 async function advance(ms){
  const end=now+ms;
  while(true){
   const due=[...timers].filter(([,t])=>t.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];
   if(!due)break;
   const [id,t]=due;now=t.at;timers.delete(id);
   if(t.repeat)timers.set(id,{...t,at:now+t.repeat});
   t.fn();await settle();
  }
  now=end;await settle();
 }
 const node=()=>({handlers:new Map(),value:'',checked:false,valueAsNumber:100,textContent:'',style:{},classList:{toggle(){}},dataset:{},addEventListener(name,fn){this.handlers.set(name,fn);},setAttribute(){},closest(){return null;},setPointerCapture(){},getBoundingClientRect(){return {left:0,top:0,width:768,height:432};},getContext(){return {createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4)};},putImageData(){}};}});
 const document={getElementById(id){if(!nodes.has(id))nodes.set(id,node());return nodes.get(id);}};
 let opens=0,closes=0,sends=0,ack=false,failOpen=4,captures=0,cameraDegrees=0,cameraConfidence=.9,markerVisible=true,locatedRegion=[800,50,150,200],lastNavigation=null;const captureRegions=[];const stored=new Map([['discovery-history',[{type:'large',at:100}]],['cube-minimap-config',{region:'',north:false}]]);
 const event=(name,...args)=>{for(const fn of listeners.get(name)||[])fn(...args);};
 const sampleMarker=new Uint32Array(192*192);sampleMarker[95*192+95]=sampleMarker[95*192+96]=0xffffff;
 const a2={
  cubeMinimapCenter:async()=>[875,150],
  sampleCubeMinimap:async (roi,delay=0)=>{captures++;captureRegions.push(Array.from(roi));if(delay)await new Promise(resolve=>schedule(resolve,delay));return {rect:{width:2560,height:1440},colors:roi[2]===1000?new Uint32Array(1152*648):markerVisible?sampleMarker:new Uint32Array(192*192)};},
  on(name,fn){if(!listeners.has(name))listeners.set(name,[]);listeners.get(name).push(fn);},
  storage:{get:async key=>stored.get(key)??null,set:async(key,value)=>{stored.set(key,value);}},now:()=>now,ready:async()=>{},
  widgets:{locked:async()=>false,lock:async()=>{},open:async()=>{opens++;if(failOpen-->0)throw Error('transient open');},
   close:async()=>{closes++;},send:async(name,data)=>{sends++;if(ack)event('widget-message',{name,data:{ack:data.id}});}}
 };
 const win={addEventListener(){},companionQuiet:true};
 const nav=vm.runInNewContext(fs.readFileSync(path.join(bundle,'hidden-cube-radar/navigation.js'),'utf8')+'\nDirectionNavigation',{setTimeout,clearTimeout});
 const context={window:win,document,a2,Date:class extends Date{static now(){return now;}},setTimeout:schedule,clearTimeout:cancel,
  setInterval:(fn,ms)=>schedule(fn,ms,ms),clearInterval:cancel,
  DirectionNavigation:{...nav,locateMinimapAt:()=>[800,50,150,200],controller:()=>({update(value){lastNavigation=value;},active:()=>false,ready(){}}),cameraProcessor:()=>({process:async kind=>kind==="locate"?locatedRegion:({degrees:cameraDegrees,confidence:cameraConfidence}),close(){}})},
  CubeWaypoint:{mountPreview(){}},console};
 vm.runInNewContext(panel.slice(0,panel.indexOf('const real=window.a2;'))+'\ncube_panel(document,a2);',context);
 await settle();
 const testArrow=nodes.get('cube-test-navigation');
 const captureStart=captures;testArrow.handlers.get('click')();await settle();
 assert.equal(lastNavigation?.preview,true,'actual navigation controller receives simulated arrow without game or cube');
 assert.equal(lastNavigation.height,8);assert.equal(lastNavigation.east,24);
 await advance(1000);assert.equal(captures,captureStart,'preview must never capture');
 testArrow.handlers.get('click')();await settle();assert.equal(lastNavigation,null);
 testArrow.handlers.get('click')();await advance(30001);assert.equal(lastNavigation,null,'arrow preview expires');
 assert.equal(captures,captureStart);
 event('game',{running:true});event('visible',true);event('character',bag);
 event('decoded:map-position',{map:7,...point()},{at:now});
 event('decoded:cube-spawn',spawn(),{at:now});
 await advance(16000);assert.equal(stored.get('discovery-history').length,2);assert.deepEqual(Object.keys(stored.get('discovery-history')[0]).sort(),['at','type']);assert.ok(opens>=5,'repeated transient opens recover beyond former retry limit');
 await advance(4000);assert.ok(closes>=1,'lost acknowledgments recreate the widget');
 ack=true;await advance(10000);assert.ok(opens>=6,'automatic reopen without manual action');assert.ok(sends>=3);
 const before=opens;
 nodes.get('cube-clear-history').handlers.get('click')();await advance(200);assert.equal(stored.get('discovery-history').length,0,'clear removes stored records and does not replay the current session');
 event('decoded:cube-remove',{object:1,reason:4},{at:now});
 await advance(10000);assert.equal(opens,before,'collected cube must not reopen during retry');
 // The actual staged panel must continue capturing after stationary freshness
 // expires, and stop immediately on collection.
 event('decoded:map-position',{map:7,...point()},{at:now});
 event('decoded:cube-spawn',spawn(2),{at:now});
 const region=nodes.get('cube-minimap-region'),toggle=nodes.get('directional-navigation');
 assert.equal(region.value,'');assert.ok(!nodes.has('cube-north-up'),'No hidden confirmation control');
 assert.equal(toggle.checked,true,"Untouched installation automatically enables guidance");
 await advance(2000);
 assert.ok(captureRegions.some(r=>r.join(',')==='0,0,1000,1000'),'Saved false north preference cannot block automatic search');
 assert.ok(captureRegions.some(r=>r.join(',')==='800,50,150,200'),'Automatically detected region is sampled');
 assert.equal(lastNavigation?.positionOld,true,'bounded stationary position is explicitly last known');
 event('decoded:own-cast-position',{kind:2,actor:1,target:1,...point()},{at:now});await advance(200);
 assert.ok(lastNavigation?.heading.camera,'fresh position and camera work without a confirmation');
 region.value='790,60,150,200';region.handlers.get('change')();
 await advance(500);
 assert.equal(stored.get('cube-minimap-config').region,'790,60,150,200');
 assert.equal(stored.get('cube-minimap-config').north,true);
 assert.equal(captureRegions.at(-1).join(','),'790,60,150,200','Manual override takes precedence');
 region.value='';region.handlers.get('change')();
 await advance(2000);
 assert.equal(captureRegions.at(-1).join(','),'800,50,150,200','Clearing manual override restores automatic detection');
 await advance(5500);assert.equal(lastNavigation?.positionOld,true,'old position is clearly marked');const beforeTurn=captures;
 cameraDegrees=90;await advance(300);
 assert.ok(captures>beforeTurn,'camera continues sampling despite stale position');assert.equal(lastNavigation?.positionOld,true);event('decoded:own-cast-position',{kind:2,actor:1,target:1,...point()},{at:now});await advance(200);assert.ok(Math.abs(lastNavigation.heading.camera.degrees-90)<5,'fresh fix resumes arrow with current camera');
 event('decoded:cube-remove',{object:2,reason:4},{at:now});const stopAt=captures;await advance(1000);
 assert.equal(captures,stopAt);assert.equal(lastNavigation,null);
 const center=nodes.get('cube-calibrate-center');center.handlers.get('click')();
 await advance(4999);assert.equal(region.value,'');
 await advance(1);assert.equal(stored.get('cube-minimap-config').region,'800,50,150,200');assert.equal(center.disabled,false);
 const select=nodes.get('cube-select-region'),picker=nodes.get('cube-region-picker');
 select.handlers.get('click')();await advance(5000);assert.equal(picker.hidden,false);
 picker.handlers.get('pointerdown')({button:0,clientX:192,clientY:300,pointerId:1});
 picker.handlers.get('pointerup')({clientX:192,clientY:330});
 const manual=stored.get('cube-minimap-config').region.split(',').map(Number);
 assert.ok(nav.validMinimapRegion(manual));assert.equal(picker.hidden,true);assert.equal(picker.width,1,'full screenshot released');
 assert.ok(Math.abs(manual[0]+manual[2]/2-250)<1,'manual drag preserves player center');
 select.handlers.get('click')();await advance(5000);nodes.get('cube-cancel-region').handlers.get('click')();
 assert.equal(stored.get('cube-minimap-config').region,manual.join(','),'cancel preserves last region');
 cameraConfidence=.1;event('decoded:map-position',{map:7,...point()},{at:now});event('decoded:cube-spawn',spawn(3),{at:now});
 await advance(3600);assert.ok(lastNavigation?.positionOld,'weak cone retains only last-known guidance');assert.equal(nav.guidance(lastNavigation,lastNavigation.heading,now).mode,'Direction paused');
 assert.equal(captureRegions.at(-1).join(','),manual.join(','),'Missing heading alone must not discard a correctly centered manual region');
 assert.match(nodes.get('cube-detection-status').textContent,/minimap verified.*waiting for camera evidence/);
 event('decoded:own-cast-position',{kind:2,actor:1,target:1,...point()},{at:now});
 event('decoded:own-heading-turn',{entity:1,yaw:word(0)},{at:now});await advance(100);
 assert.ok(lastNavigation?.v4,'V4 retains neutral guidance without a camera heading');assert.equal(nav.guidance(lastNavigation,lastNavigation.heading,now).paused,true);
 assert.equal(lastNavigation.heading.camera,null);
 const beforeLiveTest=captures;testArrow.handlers.get('click')();await advance(300);
 assert.equal(lastNavigation?.preview,true);assert.ok(captures>beforeLiveTest,'Live capture continues during independent preview');
 testArrow.handlers.get('click')();await advance(100);
 assert.ok(lastNavigation?.v4&&!lastNavigation.preview,'Stopping preview resumes live guidance');
 // Actual geometry loss must automatically replace the invalid hint.
 markerVisible=false;locatedRegion=[50,80,100,180];await advance(3800);
 assert.ok(captureRegions.some(r=>r.join(',')==='0,0,1000,1000'),'Geometry loss restarts full discovery');
 markerVisible=true;cameraConfidence=.9;await advance(500);
 assert.equal(captureRegions.at(-1).join(','),locatedRegion.join(','),'Confirmed relocated map replaces the stale hint without setup');
 event('decoded:own-cast-position',{kind:2,actor:1,target:1,...point()},{at:now});await advance(200);
 assert.ok(lastNavigation?.heading.camera,'Camera resumes automatically after relocation');
 toggle.checked=false;toggle.handlers.get('change')();const disabledAt=captures;await advance(1000);
 assert.equal(stored.get('directional-navigation'),false,'Explicit disable is persisted');assert.equal(captures,disabledAt);assert.equal(lastNavigation,null);
 console.log('PASS staged Hidden Cube: pose expiry, partial bag, map/collection lifecycle and automatic overlay recovery');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)await testCubeRadar(process.argv[2]);
