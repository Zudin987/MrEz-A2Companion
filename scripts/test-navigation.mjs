import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const N=vm.runInNewContext(fs.readFileSync(new URL('../assistants/shared/navigation.js',import.meta.url),'utf8')+'\nDirectionNavigation',{setTimeout,clearTimeout,atob});
// Compact native RGB transport: exact colors, malformed payload rejection.
{
 const rgb='AAAA////EjRW'.repeat(12288);
 const decoded=N.unpackMinimap({rect:{width:2560,height:1440},rgb});
 assert.equal(decoded.colors.length,192*192);
 assert.deepEqual(Array.from(decoded.colors.slice(0,6)),[0,0xffffff,0x123456,0,0xffffff,0x123456]);
 assert.equal(N.unpackMinimap({rgb:'bad'}),null);
 assert.equal(N.unpackMinimap({rgb:'!'.repeat(192*192*4)}),null);
}
const now=10000,target={east:10,north:0,height:3,until:now+100};
assert.equal(N.guidance(target,{},now).angle,90);
assert.equal(N.guidance(target,{travel:{degrees:90,until:now+10}},now).angle,0);
assert.equal(N.guidance(target,{camera:{degrees:180,until:now+10}},now).angle,270);
assert.equal(N.guidance(target,{travel:{degrees:90,until:now-1}},now).mode,'North up');
const character={degrees:90,until:now+50};
assert.equal(N.guidance({...target,requireHeading:true},{character},now).angle,0);
assert.equal(N.guidance({...target,requireHeading:true},{character},now).mode,'Character relative');
assert.equal(N.guidance({...target,requireHeading:true},{character},now+51),null);
assert.equal(N.guidance({...target,requireHeading:true},{character,camera:{degrees:180,until:now+50}},now).mode,'Camera relative');
assert.match(N.markerNotice(N.guidance(target,{character},now)),/Character/);
assert.equal(N.guidance(target,{},now+101),null);assert.equal(N.delta(359,1),2);
const bits=new DataView(new ArrayBuffer(4));const word=n=>{bits.setFloat32(0,n,true);return bits.getUint32(0,true);};
const pose=N.pose(),d={map:7,x:word(10000),y:word(10000),z:word(0)};
pose.record('map-position',d,now);const p={x:11000,y:10000,z:0};assert.equal(pose.target(p,7,now).east,10);assert.equal(pose.target(p,8,now),null);assert.equal(pose.target(p,7,now+6001),null);pose.setMap(8);assert.equal(pose.target(p,8,now),null);
console.log('Companion navigation model tests passed');

const W=vm.runInNewContext(fs.readFileSync(new URL('../assistants/shared/cube-waypoint.js',import.meta.url),'utf8')+'\nCubeWaypoint');
const camera={verified:true,at:now,yaw:0,pitch:0,verticalFov:60,offsetEast:0,offsetNorth:0,offsetUp:0};
const view={width:800,height:450},cube={east:0,north:40,height:0,until:now+1000};
// Perspective projection uses floating-point trigonometry; subpixel error is expected.
const near=(actual,expected)=>assert.ok(Number.isFinite(actual)&&Math.abs(actual-expected)<1e-6,`Expected ${actual} within 1e-6 px of ${expected}`);
assert.equal(W.project(cube,camera,view,now).mode,'marker');
near(W.project(cube,camera,view,now).x,400);
near(W.project(cube,camera,view,now).y,225);
assert.equal(W.project(cube,{...camera,yaw:90},view,now).mode,'edge');
near(W.project(cube,{...camera,yaw:90},view,now).x,62);
assert.equal(W.project(cube,{...camera,yaw:180},view,now).mode,'edge');
near(W.project({...cube,east:500},camera,view,now).x,738);
assert.ok(W.project({...cube,height:10},camera,view,now).y<225);
assert.ok(W.project(cube,{...camera,offsetEast:5},view,now).x<400);
assert.equal(W.project(cube,{...camera,verified:false},view,now),null);
assert.equal(W.project(cube,{...camera,pitch:100},view,now),null);
assert.equal(W.project(cube,camera,view,now+251),null);
assert.equal(W.project({...cube,until:now},camera,view,now),null);
assert.equal(W.project(cube,camera,{width:0,height:0},now),null);
console.log('Camera-relative waypoint projection tests passed');

assert.equal(N.delta(1081,-719),0);assert.equal(N.delta(-1081,719),0);assert.equal(N.delta(1,359),-2);console.log("PASS navigation angle wrap across repeated rotations");

{
 let finishOpen,opening=0;const calls=[];
 const a2={widgets:{open:()=>{opening++;return new Promise(resolve=>finishOpen=resolve);},send:async(_name,data)=>calls.push(data),close:async()=>calls.push("close")}};
 const controller=N.controller(a2),target={east:10,north:20,height:0,until:Date.now()+60000};
 controller.ready();controller.update(target);assert.equal(opening,1);
 controller.update(null);finishOpen();
 for(let i=0;i<20;i++)await Promise.resolve();
 assert.equal(calls.length,2);assert.equal(calls[0].navigation,null);assert.equal(calls[1],"close");
 assert.equal(controller.active(),false);
}
console.log("PASS navigation: collection during asynchronous opening never sends stale waypoint");

{
 let now=1000,seq=0;const timers=new Map(),calls=[];
 const schedule=(fn,ms)=>{const id=++seq;timers.set(id,{fn,at:now+ms});return id;};
 const cancel=id=>timers.delete(id);
 const settle=async()=>{for(let i=0;i<30;i++)await Promise.resolve();};
 async function advance(ms){now+=ms;const due=[...timers].filter(([,t])=>t.at<=now);for(const [id,t] of due){if(timers.delete(id))t.fn();}await settle();}
 let opens=0,sends=0,closes=0;
 const a2={widgets:{open:async()=>{if(++opens===1)throw Error("open transient");},send:async(_n,d)=>{if(d.navigation&&++sends===1)throw Error("send transient");calls.push(d.navigation);},close:async()=>{if(++closes===1)throw Error("close transient");}}};
 const c=N.controller(a2,"navigation",{clock:()=>now,schedule,cancel});
 c.ready();const target={east:10,north:20,height:0,until:now+3000};
 c.update(target);await settle();assert.equal(opens,1);
 await advance(250);assert.equal(opens,2);assert.equal(sends,1);
 await advance(500);assert.equal(sends,2);assert.equal(calls.at(-1),target);
 await advance(2501);assert.equal(closes,1);
 await advance(250);assert.equal(closes,2);assert.equal(c.active(),false);assert.equal(timers.size,0);
 // A failed open must not resurrect a target collected during backoff.
 opens=0;const fresh={...target,until:now+1000};c.update(fresh);await settle();c.update(null);await settle();await advance(1000);assert.equal(opens,1);assert.equal(c.active(),false);assert.equal(timers.size,0);
}
console.log("PASS navigation: transient open/send/close recovery, automatic expiry and no resurrection");

{
 const select=N.targetSelector(),cube=(id,distance)=>({id,distance,east:distance,north:0,height:0});
 assert.equal(select.choose([cube('a',10),cube('b',12)]).id,'a');
 assert.equal(select.choose([cube('a',11),cube('b',10)]).id,'a');
 assert.equal(select.choose([cube('a',20),cube('b',10)]).id,'a'); // exact threshold retains current target
 assert.equal(select.choose([cube('a',18),cube('b',10)]).id,'a'); // 10 m minimum hysteresis
 assert.equal(select.choose([cube('a',22),cube('b',10)]).id,'b');
 assert.equal(select.choose([cube('a',20)]).id,'a');
 assert.equal(select.choose([]),null);
 assert.equal(select.choose([cube('a',NaN)]),null);
 assert.equal(select.choose([{...cube('opened',3),opened:true},cube('active',9)]).id,'active');
 assert.equal(select.choose([{...cube('removed',2),removed:true},cube('active',9)]).id,'active');
 select.reset();assert.equal(select.choose([cube('a',11),cube('b',10)]).id,'b');
}
console.log('PASS cube target hysteresis and collection fallback');

{
 const c=N.cameraTracker();const h={degrees:359,confidence:.8};
 assert.equal(c.sample(h,1000),null);assert.equal(c.sample(h,1034),null);
 assert.equal(c.sample(h,1068).degrees,359);
 assert.equal(c.sample(null,1100).degrees,359);
 assert.ok(Math.abs(N.delta(359,c.sample({...h,degrees:1},1200).degrees))<2);
 assert.equal(c.sample(null,2800),null);assert.equal(c.rediscover(3000),false);assert.equal(c.rediscover(5300),true);
 c.reset();assert.equal(c.sample(h,5400),null);assert.equal(c.sample(h,5434,true).degrees,359);
}
console.log('PASS camera dropout retention, wrap smoothing and rediscovery hysteresis');


// Age is independent of target existence; stale position must not invent height or heading.
{
 const stale=N.guidance({...target,freshUntil:now-1},{camera:{degrees:90,until:now+50}},now);
 assert.equal(stale.stale,true);assert.equal(stale.height,null);assert.equal(stale.mode,'Camera relative');assert.equal(stale.angle,0);
 assert.equal(N.guidance({...target,height:undefined},{},now).height,null);
 const select=N.targetSelector(),t=(id,distance,extra={})=>({id,distance,east:distance,north:0,...extra});
 assert.equal(select.choose([t('blocked',1,{accessible:false}),t('usable',20,{accessible:true})]).id,'usable');
 assert.equal(select.choose([t('usable',1,{uncertain:true}),t('confirmed',20)]).id,'confirmed');
 select.reset();assert.equal(select.choose([t('a',10),t('b',30)]).id,'a');
 assert.equal(select.choose([{id:'a'}]),null);
 assert.equal(select.choose([t('a',20),t('b',10)]).id,'a','temporary position loss preserves primary identity');
}
{
 const c=N.cameraTracker();
 for(const [at,degrees] of [[1000,0],[1034,120],[1068,240]])assert.equal(c.sample({degrees,confidence:.9},at),null);
 assert.equal(c.sample({degrees:240,confidence:.9},1068),null,'duplicate sample cannot confirm a heading');
 assert.equal(c.sample({degrees:240,confidence:.9},1102),null);
 assert.equal(c.sample({degrees:240,confidence:.9},1136).degrees,240);
}
{
 let at=1000,seq=0;const timers=new Map();let opens=0,closes=0,sends=0,recoveries=0;
 const schedule=(fn,ms)=>{const id=++seq;timers.set(id,{fn,at:at+ms});return id;};
 const cancel=id=>timers.delete(id);
 const settle=async()=>{for(let i=0;i<30;i++)await Promise.resolve();};
 const advance=async ms=>{at+=ms;for(const [id,t] of [...timers])if(t.at<=at&&timers.delete(id))t.fn();await settle();};
 const c=N.controller({widgets:{open:async()=>{opens++;},close:async()=>{closes++;},recover:async()=>{recoveries++;},send:async()=>{sends++;}}},'navigation',{clock:()=>at,schedule,cancel});
 c.update({east:10,north:4,until:10000});await settle();assert.equal(opens,1);assert.equal(sends,1,'send before ready via native cached delivery');
 await advance(7000);assert.equal(recoveries,1);assert.equal(closes,0);assert.equal(opens,2);assert.equal(sends,2);
 c.ready();await settle();assert.equal(sends,2);
 c.update(null);await settle();assert.equal(c.active(),false);assert.equal(timers.size,0);
 // Native close retains its renderer. Reopen must publish without another startup ready.
 c.update({east:24,north:36,height:8,until:at+30000,preview:true});await settle();assert.equal(opens,3);assert.equal(sends,4);
 c.ready();await settle();c.update(null);await settle();assert.equal(timers.size,0);
}
console.log('PASS stale confidence, accessible target selection, heading coherence and missing-ready recovery');

{
 const c=N.cameraTracker(),h=degrees=>({degrees,confidence:.9});
 c.sample(h(0),1000,true);
 assert.equal(c.sample(h(170),1034,true).degrees,0,'isolated large jump must not reverse arrow');
 assert.ok(Math.abs(N.delta(0,c.sample(h(175),1068,true).degrees))>100,'coherent rapid turn accepted');
}
{
 const c=N.minimapCalibration(),first=[770,20,180,260],moved=[30,30,170,260];
 assert.equal(c.observe({width:2560,height:1440}),false);
 assert.equal(c.propose(first),null);assert.deepEqual(Array.from(c.propose([771,21,181,259])),[771,21,181,259]);
 assert.equal(c.observe({width:1920,height:1080}),true);assert.equal(c.region(),null);
 assert.equal(c.propose(moved),null);assert.equal(c.propose(first),null,'disagreeing positions cannot confirm');
 assert.deepEqual(Array.from(c.propose(first)),first);c.invalidate();assert.equal(c.region(),null);
}
{
 const z=N.radarZoom();assert.equal(z.step(10,false,1000).range,115);
 const moving=z.step(10,false,1034);assert.ok(moving.moving&&moving.range<115&&moving.range>35);
 for(let i=2;i<30;i++)z.step(10,false,1000+i*34);
 assert.equal(z.step(10,false,2020).range,35);
 assert.equal(z.step(22,false,2054).range,35,'hysteresis prevents zoom oscillation');
 assert.equal(z.step(100,true,2088).range,35,'stale coordinates cannot change zoom');
 z.reset();assert.equal(z.step(75,false,2200).range,115);
}
{
 const prev=[{type:'large',at:100,character:'not persisted'},{type:'regular',at:200}];
 const next=N.mergeDiscoveries(prev,[{type:'regular',at:200},{type:'bad',at:300},{type:'large',at:400,coordinates:[1,2]}]);
 assert.equal(JSON.stringify(next),JSON.stringify([{type:'large',at:400},{type:'regular',at:200},{type:'large',at:100}]));
 const many=Array.from({length:100},(_,i)=>({type:'regular',at:100-i}));
 assert.equal(N.mergeDiscoveries(many,[]).length,32,'bounded local history');
}
console.log('PASS camera jump rejection, calibration recovery, radar zoom and sanitized discovery retention');
{
 const wedge=(heading,secondary=null)=>{
   const pixels=new Uint32Array(192*192);
   for(let y=0;y<192;y++)for(let x=0;x<192;x++){
     const dx=x-95.5,dy=95.5-y,r=Math.hypot(dx,dy),a=N.norm(Math.atan2(dx,dy)*180/Math.PI);
     if(r>=18&&r<=75&&(Math.abs(N.delta(heading,a))<=23||(secondary!==null&&Math.abs(N.delta(secondary,a))<=23)))pixels[y*192+x]=0xf8d44c;
   }
   return pixels;
 };
 for(const angle of [0,45,90,180,270,355]){
   const h=N.coneHeading(wedge(angle));assert.ok(h&&Math.abs(N.delta(angle,h.degrees))<5,'synthetic compass direction '+angle);
 }
 assert.equal(N.coneHeading(wedge(0,180)),null,'ambiguous opposite bright sectors must not provide direction');
 assert.equal(N.coneHeading(new Uint32Array(192*192)),null,'blank minimap cannot produce heading');
}
console.log('PASS synthetic cone orientation and ambiguity rejection');
{
 const frame=(cx,cy)=>{
  const pixels=new Uint32Array(480*270);
  for(let y=0;y<270;y++)for(let x=0;x<480;x++){
    const dx=x-cx,dy=cy-y,r=Math.hypot(dx,dy),a=N.norm(Math.atan2(dx,dy)*180/Math.PI);
    if(r>=6&&r<=23&&Math.abs(N.delta(30,a))<=25)pixels[y*480+x]=0xf8d44c;
    if(r<=1.8)pixels[y*480+x]=0xefefef;
  }return pixels;
 };
 for(const [x,y] of [[420,50],[70,190]]){
  const roi=N.locateMinimap(frame(x,y),16/9);
  assert.ok(N.locateMinimapAt(frame(x,y),16/9,[x/480*1000,y/270*1000]),'cursor calibration verifies cone');
  assert.ok(roi&&Math.abs((roi[0]+roi[2]/2)*.48-x)<5&&Math.abs((roi[1]+roi[3]/2)*.27-y)<5,'relocated synthetic minimap');
 }
 assert.equal(N.locateMinimap(new Uint32Array(480*270),16/9),null);
 assert.equal(N.locateMinimapAt(new Uint32Array(480*270),16/9,[875,185]),null);
}
console.log('PASS synthetic minimap relocation and blank-frame rejection');

{
 const fresh={angle:35,mode:'North up',distance:1,height:0,stale:false};
 assert.equal(N.presentation(fresh).state,'nearby');
 assert.equal(N.presentation(fresh).distance,'1');
 assert.equal(N.presentation(fresh).elevation,'Same level');
 assert.equal(N.presentation({...fresh,height:8}).state,'tracking','horizontal proximity must not claim arrival on another level');
 assert.equal(N.presentation({...fresh,height:8}).elevation,'↑ 8 m above');
 assert.equal(N.presentation({...fresh,height:-8}).elevation,'↓ 8 m below');
 assert.equal(N.presentation({...fresh,height:null,stale:true}).status,'LAST KNOWN');
 assert.equal(N.presentation({...fresh,height:null,stale:true}).elevation,'Elevation unknown');
 assert.equal(N.presentation({...fresh,mode:'Camera relative'},true).mode,'TEST · Camera relative');
}
console.log('PASS high-contrast navigation presentation and vertical/stale status');
{
 const W=1792,H=1008,CW=222,CH=122;
 const position=(angle,distance=80,w=W,h=H,cw=CW,ch=CH)=>N.floatingPosition(angle,distance,w,h,cw,ch);
 const center={x:(W-CW)/2,y:(H-CH)/2};
 assert.ok(position(0).y<center.y);
 assert.ok(position(90).x>center.x);
 assert.ok(position(180).y>center.y);
 assert.ok(position(270).x<center.x);
 assert.ok(position(90,80).x>position(90,1).x,'marker moves inward as the cube approaches');
 for(const bearing of [0,45,90,135,180,225,270,315]){
  const radius=d=>{const p=position(bearing,d);return Math.hypot(p.x-center.x,p.y-center.y);};
  assert.ok(radius(5)<radius(20)&&radius(20)<radius(50)&&radius(50)<radius(100),'distance moves marker monotonically along bearing');
  assert.ok(radius(5)<radius(100)*.30,'near marker gets substantially closer to center');
 }
 for(const [w,h,cw,ch] of [[1792,1008,222,122],[1344,756,222,122],[896,504,222,122],[190,142,180,122]]){
  for(let a=0;a<360;a++)for(const d of [0,1,8,30,100,1000]){
   const p=position(a,d,w,h,cw,ch);
   assert.ok(p.x>=5-1e-6&&p.x+cw<=w-5+1e-6&&p.y>=5-1e-6&&p.y+ch<=h-5+1e-6,'marker always fits viewport '+a);
  }
 }
 const p=position(359.9),q=position(.1);
 assert.ok(Math.hypot(p.x-q.x,p.y-q.y)<5,'marker wraps bearing smoothly');
}
console.log('PASS floating marker direction, proximity, bounds and heading wrap');

{
 const camera={angle:35,mode:'Camera relative',distance:50,height:12,stale:false};
 assert.equal(N.markerNotice(camera),'','camera-relative marker shows only arrow and elevation');
 assert.equal(N.markerNotice({...camera,mode:'North up'}),'North up · N ↑');
 assert.equal(N.markerNotice({...camera,mode:'Travel relative'}),'Travel relative');
 assert.equal(N.markerNotice({...camera,stale:true}),'Last known · camera');
 assert.equal(N.markerNotice(camera,true),'Test');
 for(const [w,h] of [[1792,1008],[1344,756],[232,132],[140,100]]){
  const cw=Math.min(144,w-10),ch=Math.min(116,h-10);
  for(let a=0;a<360;a+=5)for(const d of [0,10,100,1000]){
   const p=N.floatingPosition(a,d,w,h,cw,ch);
   assert.ok(p.x>=5-1e-6&&p.x+cw<=w-5+1e-6&&p.y>=5-1e-6&&p.y+ch<=h-5+1e-6);
  }
 }
}
{
 const source=fs.readFileSync(new URL("../assistants/shared/navigation.js",import.meta.url),"utf8");
 assert.match(source,/\.cube-nav\{[^\n]*background:transparent;border:0\}/,"navigation has no card background");
 assert.doesNotMatch(source,/\.cube-nav::(?:before|after)|backdrop-filter/,"navigation must remain frameless");
 assert.match(source,/cube-sticker-arrow[\s\S]*cube-nav__stitch/,"arrow uses rounded sticker art and dashed stitching");
 assert.match(source,/cube-nav__symbol cube-nav__nearby/,"nearby has a distinct non-directional symbol");
 assert.match(source,/cube-nav__symbol cube-nav__paused/,"paused has a distinct non-directional symbol");
 assert.match(source,/Finding path|Almost there/,"navigation status copy is friendly and concise");
 assert.match(source,/data-state=above[^\n]*data-state=below[^\n]*#c4acf5/,"vertical guidance uses lavender");
 assert.match(source,/transform-origin:50% 50%/,"sticker rotates around a fixed pivot");
 assert.match(source,/document\.documentElement\.style\.background="transparent"/,"root remains transparent");
 assert.match(source,/prefers-reduced-motion:reduce/,"color transitions respect reduced motion");
}
console.log('PASS frameless sticker navigation styling and friendly status copy');


// Geometric camera-cone fixtures: colored terrain, desaturated edges,
// wrap-around, a competing cone and absence of any usable ridges.
{
 const frame=(heading, rival=null)=>{
  const pixels=new Uint32Array(192*192);
  for(let y=0;y<192;y++)for(let x=0;x<192;x++){
   const dx=x-95.5,dy=95.5-y,r=Math.hypot(dx,dy),angle=N.norm(Math.atan2(dx,dy)*180/Math.PI);
   const terrain=65+(x*13+y*7)%18;let v=terrain;
   if(r>=36&&r<=86&&[heading,rival].filter(Number.isFinite).some(h=>[h-55,h+55].some(a=>Math.abs(N.delta(a,angle))*r*Math.PI/180<1.5)))v=222;
   pixels[y*192+x]=(v<<16)|(v<<8)|v;
  }
  return pixels;
 };
 for(const angle of [0,32,90,179,270,358]){
  const h=N.hybridConeHeading(frame(angle));assert.ok(h&&Math.abs(N.delta(angle,h.degrees))<=5,'edge heading '+angle+' '+JSON.stringify(h));
 }
 assert.equal(N.edgeConeHeading(frame(0,180)),null);
 assert.equal(N.hybridConeHeading(new Uint32Array(192*192)),null);
 const last={east:10,north:0,height:20,until:now+200,positionOld:true};
 assert.equal(N.guidance(last,{camera:{degrees:90,until:now+50}},now).height,null);
 assert.equal(N.guidance(last,{camera:{degrees:90,until:now+50}},now).angle,0);
 assert.equal(N.guidance(last,{camera:{degrees:90,until:now-1}},now).mode,'North up');
}
console.log('PASS hybrid geometry, ambiguous edges, stationary camera rotation and safe fallback');
{
 const frame=(heading,rival=null)=>{
  const colors=new Uint32Array(192*192);
  for(let y=0;y<192;y++)for(let x=0;x<192;x++){
   const dx=x-95.5,dy=95.5-y,r=Math.hypot(dx,dy),angle=N.norm(Math.atan2(dx,dy)*180/Math.PI);
   const terrain=85+(x*13+y*7)%20;
   const inside=r>=10&&r<=74&&[heading,rival].filter(Number.isFinite).some(h=>Math.abs(N.delta(h,angle))<=52);
   colors[y*192+x]=((terrain+(inside?36:0))<<16)|((terrain+(inside?27:0))<<8)|(terrain+(inside?4:0));
  }
  return colors;
 };
 for(const angle of [0,45,90,180,270,355]){
  const pixels=frame(angle);
  assert.equal(N.coneHeading(pixels),null,'Dim filled cone is below the bright-gold threshold');
  const h=N.hybridConeHeading(pixels);
  assert.ok(h&&h.confidence>=.4&&Math.abs(N.delta(h.degrees,angle))<=5,'Translucent cone '+angle);
 }
 assert.equal(N.filledConeHeading(frame(0,180)),null,'Competing sectors rejected');
 assert.equal(N.filledConeHeading(frame(null)),null,'Terrain alone cannot create a heading');
 assert.equal(N.stepConeHeading(frame(0,180)),null,'Competing step edges rejected');
 assert.equal(N.stepConeHeading(frame(null)),null,'Terrain cannot create a step heading');
 assert.ok(Math.abs(N.delta(N.stepConeHeading(frame(270)).degrees,270))<=5);
 console.log('PASS translucent filled cone detection and ambiguity rejection');
}


{
 let worker,terminated=0,posts=0;
 const processor=N.cameraProcessor({create:()=>worker={postMessage(){posts++;},terminate(){terminated++;}}});
 const frame=new Uint32Array(192*192),p=processor.process("heading",frame,1);
 assert.equal(await processor.process("heading",frame,1),null,'one in-flight frame');
 worker.onmessage({data:{id:1,result:{degrees:42,confidence:.9}}});
 assert.equal((await p).degrees,42);
 const p2=processor.process("heading",frame,1);processor.close();assert.equal(await p2,null);assert.equal(terminated,1);
 const p3=processor.process("heading",frame,1);worker.onerror();assert.equal(await p3,null);assert.equal(terminated,2);
 assert.equal(await processor.process("heading",frame,1),null);assert.equal(posts,3,'worker failure permanently uses bounded local fallback');
}
console.log('PASS camera worker single-slot, disposal and unsupported-worker fallback');

{
 for(const [cx,cy] of [[420,50],[70,190]]){
  const p=new Uint32Array(480*270);
  for(let y=0;y<270;y++)for(let x=0;x<480;x++){
   const dx=x-cx,dy=cy-y,r=Math.hypot(dx,dy),a=N.norm(Math.atan2(dx,dy)*180/Math.PI);
   let v=55;if(r<2)v=240;else if(r>=12&&r<=35&&[-25,85].some(t=>Math.abs(N.delta(t,a))*r*Math.PI/180<.8))v=225;
   p[y*480+x]=v*0x010101;
  }
  const roi=N.locateMinimap(p,16/9);
  assert.ok(roi&&Math.abs((roi[0]+roi[2]/2)*.48-cx)<5&&Math.abs((roi[1]+roi[3]/2)*.27-cy)<5,'desaturated relocated minimap');
 }
 const cue=N.proximityCue({east:1,north:1,distance:1.4,height:12,until:now+100},{degrees:45,until:now+100},now);
 assert.equal(cue.milestone,25);assert.match(cue.text,/12 metres above/);
 assert.equal(N.proximityCue({distance:1,height:10,positionOld:true},null,now),null);
}
console.log('PASS desaturated minimap relocation and 3D proximity voice');

// Real detector integration: partial and dimmer cone ridges no longer satisfy
// the absolute detector, but their common angular displacement is measurable.
{
 const frame=(heading,{low=36,high=86,bright=222,oneSide=false,otherShift=0,rival=null,aspect=1,terrain=0}={})=>{
  const pixels=new Uint32Array(192*192),radius=Math.min(95.5*aspect,95.5);
  for(let y=0;y<192;y++)for(let x=0;x<192;x++){
   const dx=(x-95.5)*aspect,dy=95.5-y,r=Math.hypot(dx,dy),angle=N.norm(Math.atan2(dx,dy)*180/Math.PI);
   let v=65+(x*13+y*7+terrain)%18;
   const edges=oneSide?[heading-55]:[heading-55,heading+55+otherShift];
   if(rival!==null)edges.push(rival-55,rival+55);
   if(r>=low*radius/95.5&&r<=high*radius/95.5&&edges.some(a=>Math.abs(N.delta(a,angle))*r*Math.PI/180<1.5))v=bright;
   pixels[y*192+x]=v*0x010101;
  }
  return pixels;
 };
 const faded={low:39,high:65,bright:140};
 const verify=(start,turn)=>{
  const t=N.cameraFrameTracker(),camera=N.cameraTracker();
  const first=t.sample(frame(start),192,192,1,1000,'roi');
  assert.equal(first.method,'edges');const verified=camera.sample(first,1000,true);
  const partial=frame(N.norm(start+turn),faded);
  assert.equal(N.hybridConeHeading(partial),null,'absolute detector misses partial ridges');
  const flow=t.sample(partial,192,192,1,1034,'roi');
  assert.ok(flow&&flow.method==='flow'&&Math.abs(N.delta(start+turn,flow.degrees))<=3,JSON.stringify(flow));
  const result=camera.sample(flow,1034,true);
  assert.ok(Math.abs(N.delta(start+turn,result.degrees))<=3);
  assert.equal(result.until,verified.until,'motion must not renew absolute heading expiry');
  // Repeated motion is always compared with the fixed absolute anchor,
  // never chained to a predicted heading. It expires after 160 ms.
  const next=t.sample(partial,192,192,1,1068,'roi');assert.equal(next.anchorAt,1000);
  assert.equal(t.sample(partial,192,192,1,1161,'roi'),null);
  assert.equal(camera.sample({...flow,degrees:90},1161,true).degrees,result.degrees,'stale motion cannot turn arrow');
  assert.equal(camera.sample({...flow},2501,true),null,'motion cannot resurrect expired heading');
 };
 for(const [start,turn] of [[0,7],[0,-12],[358,25],[180,-12]])verify(start,turn);
 const anchored=()=>{const t=N.cameraFrameTracker();t.sample(frame(0),192,192,1,1000,'roi');return t;};
 assert.equal(anchored().sample(frame(7,{...faded,oneSide:true}),192,192,1,1034,'roi'),null,'one ridge insufficient');
 assert.equal(anchored().sample(frame(7,{...faded,otherShift:13}),192,192,1,1034,'roi'),null,'incoherent edge motion rejected');
 assert.equal(anchored().sample(new Uint32Array(192*192),192,192,1,1034,'roi'),null,'blank frame rejected');
 assert.equal(anchored().sample(frame(7,faded),192,192,1,1034,'different-roi'),null,'ROI invalidates motion');
 const resized=anchored();assert.equal(resized.sample(frame(7,{...faded,aspect:1.1}),192,192,1.1,1034,'roi'),null,'aspect invalidates motion');
 const recovered=anchored();const direct=recovered.sample(frame(120),192,192,1,1034,'roi');
 assert.ok(direct&&direct.method==='edges'&&Math.abs(N.delta(120,direct.degrees))<=3,'absolute detector always takes precedence');
 const unknown=N.cameraTracker();assert.equal(unknown.sample({method:'flow',degrees:7,confidence:.6,anchorAt:1000,anchorDegrees:0},1034,true),null,'motion cannot initialize heading');
 const rejected=N.cameraTracker();rejected.sample({degrees:0,confidence:.9},1000,true);
 assert.equal(rejected.sample({method:'flow',degrees:170,confidence:.6,anchorAt:1000,anchorDegrees:170},1034,true).degrees,0,'mismatched anchor rejected');
 // Exercise actual local fallback and reset, not just the standalone detector.
 const processor=N.cameraProcessor({create:()=>{throw Error('workers unsupported');}});
 assert.equal((await processor.process('heading',frame(0),1,1000,'roi')).method,'edges');
 assert.equal((await processor.process('heading',frame(7,faded),1,1034,'roi')).method,'flow');
 processor.close();
 assert.equal(await processor.process('heading',frame(7,faded),1,1068,'roi'),null,'disposal clears flow anchor');
 // Execute the actual worker entrypoint with a fake worker transport.
 const messages=[],workerContext=vm.createContext({self:{postMessage:m=>messages.push(m)}});
 vm.runInContext(fs.readFileSync(new URL('../assistants/shared/navigation.js',import.meta.url),'utf8'),workerContext);
 workerContext.importScripts=()=>{};
 vm.runInContext(fs.readFileSync(new URL('../assistants/shared/camera-worker.js',import.meta.url),'utf8'),workerContext);
 workerContext.self.onmessage({data:{id:1,kind:'heading',colors:frame(0),aspect:1,at:1000,key:'roi'}});
 workerContext.self.onmessage({data:{id:2,kind:'heading',colors:frame(7,faded),aspect:1,at:1034,key:'roi'}});
 workerContext.self.onmessage({data:{id:3,kind:'heading',colors:frame(7,faded),aspect:1,at:1068,key:'changed'}});
 assert.equal(messages[0].result.method,'edges');assert.equal(messages[1].result.method,'flow');assert.equal(messages[2].result,null);
}
console.log('PASS bounded cone optical flow, direct precedence, incoherent motion rejection, expiry and worker/local parity');

// Ground texture tests intentionally separate camera heading from player translation.
{
 const texture=(x,y,seed=0)=>{let n=Math.imul(x+101,374761393)^Math.imul(y+137,668265263)^seed;n=Math.imul(n^(n>>>13),1274126177);return 30+((n^(n>>>16))>>>0)%195;};
 const frame=(x,y,seed=0)=>{const a=new Uint32Array(192*192);for(let j=0;j<192;j++)for(let i=0;i<192;i++){const v=texture((i>>1)+x,(j>>1)+y,seed);a[j*192+i]=v*0x010101;}return a;};
 const translation=N.terrainTranslation(N.terrainFrame(frame(0,0)),N.terrainFrame(frame(5,-3)));
 assert.ok(translation&&Math.abs(translation.dx+5)<.2&&Math.abs(translation.dy-3)<.2);
 assert.equal(N.terrainTranslation(N.terrainFrame(frame(0,0)),N.terrainFrame(frame(0,0,123456))),null);
 assert.equal(N.terrainTranslation(new Float32Array(9216),new Float32Array(9216)),null);
 const t=N.terrainPosition(),fix=(x,y,at)=>({x,y,z:5,at});
 assert.equal(t.sample(frame(0,0),1,1000,'roi',fix(10000,10000,1000)),null);
 assert.equal(t.sample(frame(6,0),1,1150,'roi',fix(10300,10000,1150)),null,'one baseline cannot establish scale');
 const calibrated=t.sample(frame(6,6),1,1300,'roi',fix(10300,10300,1300));
 assert.ok(calibrated&&t.diagnostics().calibrated);
 const estimated=t.sample(frame(9,6),1,1450,'roi',fix(10300,10300,1300));
 assert.ok(estimated&&Math.abs(estimated.x-10450)<15&&Math.abs(estimated.y-10300)<15);
 assert.equal(estimated.z,5,'screen translation never estimates height');
 assert.equal(t.current(estimated.until),null);
 const stationary=N.terrainPosition(),stableFix=fix(10000,10000,1000);
 assert.equal(stationary.sample(frame(0,0),1,1000,'roi',stableFix),null);
 assert.equal(stationary.sample(frame(0,0),1,1100,'roi',stableFix),null);
 const stable=stationary.sample(frame(0,0),1,1200,'roi',stableFix);
 assert.ok(stable?.stationary&&!stationary.diagnostics().calibrated);
 assert.equal(stable.x,stableFix.x);
 const longIdle=N.terrainPosition(),idleFrame=frame(0,0);
 longIdle.sample(idleFrame,1,1000,'roi',stableFix);
 for(let at=1500;at<=67500;at+=500){
  const e=longIdle.sample(idleFrame,1,at,'roi',stableFix);
  assert.ok(e?.stationary&&e.until>at,'verified stationary radar stays live across 60s of packet silence');
 }
 assert.equal(longIdle.sample(frame(3,0),1,68000,'roi',stableFix),null,'movement immediately invalidates old stationary anchor');
 assert.equal(longIdle.sample(frame(3,0),1,68500,'roi',stableFix),null,'new resting place needs a new packet');
 const stalled=N.terrainPosition();stalled.sample(idleFrame,1,1000,'roi',stableFix);
 assert.ok(stalled.sample(idleFrame,1,1200,'roi',stableFix)?.stationary);
 assert.equal(stalled.sample(idleFrame,1,2200,'roi',stableFix),null,'capture interruption cannot renew stationary evidence');
 const slow=N.terrainPosition();slow.sample(frame(0,0),1,1000,"roi",stableFix);
 const verticalFix={...stableFix,z:1200,at:1050};
 const slowEstimate=slow.sample(frame(0,0),1,1280,"roi",verticalFix);
 assert.equal(slowEstimate?.z,1200,"interpolate a packet between slower matched captures, including its latest height");
 assert.equal(stationary.sample(frame(3,0),1,1300,'roi',stableFix),null,'movement without calibrated scale invalidates stationary estimate');
 assert.equal(stationary.sample(frame(3,0),1,1400,'roi',stableFix),null,'stopping elsewhere does not renew the old fix');
 assert.equal(t.sample(frame(0,0,12345),1,1600,'roi',fix(10300,10300,1300)),null,'scene change drops scale and position');
 assert.equal(t.sample(frame(9,6),1,1750,'resized',fix(10300,10300,1300)),null,'ROI changes require new anchor');
 assert.equal(N.guidance({...target,requireCamera:true},{},now),null);
 assert.equal(N.guidance({...target,requireCamera:true,estimated:true,heightUnknown:true},{camera:{degrees:0,until:now+100}},now).height,null);
 console.log('PASS terrain registration, two-baseline calibration, corrected position, rejection, expiry and strict camera mode');
}


// Physical client aspect, arbitrary HUD anchors and separate manual center/rim
// selection. The discovery sample itself remains a fixed-size IPC payload.
{
 const make=(aspect,cx,cy,r,other=null)=>{
  const w=768,h=432,p=new Uint32Array(w*h),ratio=w/(h*aspect);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   let value=0x34393e;
   for(const [px,py] of [[cx,cy],...(other?[other]:[])]){
    const dx=(x-px)/ratio,dy=py-y,d=Math.hypot(dx,dy),angle=N.norm(Math.atan2(dx,dy)*180/Math.PI);
    if(d>=r*.22&&d<=r*.75&&Math.abs(N.delta(30,angle))<=25)value=0xf8d44c;
    if(d<=2.5)value=0xefefef;
   }
   p[y*w+x]=value;
  }
  return p;
 };
 for(const [aspect,x,y,r] of [[16/9,63,51,17],[16/9,670,350,57],[4/3,180,290,32],[21/9,380,100,40],[32/9,120,300,75]]){
  const p=make(aspect,x,y,r),roi=N.locateMinimap(p,aspect);
  assert.ok(roi,'discover at '+[aspect,x,y,r]);
  assert.ok(N.validMinimapRegion(roi));
  assert.ok(Math.abs((roi[0]+roi[2]/2)*.768-x)<6);
  assert.ok(Math.abs((roi[1]+roi[3]/2)*.432-y)<6);
  const guided=N.locateMinimapAt(p,aspect,[x/.768+4,y/.432-4]);
  assert.ok(guided,'offset cursor calibration');
 }
 assert.equal(N.locateMinimap(make(16/9,150,100,35,[600,300]),16/9),null,'ambiguous competing centers');
 assert.equal(N.locateMinimap(new Uint32Array(768*432),16/9),null);
 assert.equal(N.regionFromCenter([500,500],[500,500],16/9),null);
 for(const aspect of [4/3,16/9,21/9,32/9]){
  const r=N.regionFromCenter([250,700],[250,760],aspect);
  assert.ok(N.validMinimapRegion(r));
  assert.ok(Math.abs(r[2]*aspect-r[3])<4);
  assert.ok(Math.abs(r[0]+r[2]/2-250)<1);
 }
 const pixels=new Uint32Array(192*192);
 assert.equal(N.centerMarkerPresent(pixels),false);
 pixels[96*192+96]=pixels[96*192+95]=0xffffff;
 assert.equal(N.centerMarkerPresent(pixels),true);
 const c=N.minimapCalibration();assert.equal(c.propose([900,900,200,200]),null);
 assert.equal(c.propose([70,80,40,60]),null);
 assert.equal(c.propose([85,80,40,60]),null,'small maps cannot confirm widely displaced centers');
}
console.log('PASS multiscale discovery, ultrawide/4:3, offset center, ambiguous frames, manual region and center confidence');

// Independently positioned visual anchors with no camera cone. The fixture
// paints only abstract contrast points and a center marker, not game artwork.
{
 const masks=[
  [27,32,["---------","-+++++++-","-+++.+++-","-+.---.+-","-++---++-","-++.+.++-","-+++++++-","-+.---.+-","---------"]],
  [27,25,["-----...-","-.......-","--+++++--","--.+++.--","---.+.---","----+----","----.----","----.----","---------"]],
  [30,35,["------.--","-----+.+-","-++-..-+. ", ".++.-+++-","-+....+.-","-.-++-.--","-...+.---","-+++-+++-","-...-...-"]],
  [27,25,["---------","--.------","-.+....--","--+.....-","---------","-.....+--","--.++++.-","------.--","---------"]]
 ];
 for(const [sx,sy,scale,width,height] of [[100,160,.76,220,155],[560,200,.95,320,265]]){
  const w=1152,h=648,p=new Uint32Array(w*h).fill(0x222222);
  const star=[sx,sy],filter=[sx,sy+54*scale],map=[sx+width,sy-53*scale],swap=[sx+width,sy-53*scale+height];
  const points=[star,filter,map,swap];
  function draw(i){const [mw,mh,rows]=masks[i], [cx,cy]=points[i];for(let y=0;y<9;y++)for(let x=0;x<9;x++)if(rows[y][x]==="+"){
   const px=Math.round(cx+(x-4)*mw*scale/9),py=Math.round(cy+(y-4)*mh*scale/9);
   for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)p[(py+dy)*w+px+dx]=0xeeeeee;
  }}
  const left=sx+25*scale,right=sx+width+20*scale,top=map[1]+21*scale,bottom=swap[1]+16*scale;
  const cx=Math.round((left+right)/2),cy=Math.round((top+bottom)/2);p[cy*w+cx]=p[cy*w+cx+1]=0xffffff;
  draw(0);draw(1);draw(2);
  assert.equal(N.locateHudAnchors(p,w,h,16/9),null,'missing fourth anchor must not verify');
  draw(3);
  const roi=N.locateHudAnchors(p,w,h,16/9);
  assert(roi,'four independent anchors locate a shifted HUD without a camera cone');
  assert(Math.abs(roi[0]-left/w*1000)<18&&Math.abs(roi[1]-top/h*1000)<18);
 }
 console.log('PASS multiscale minimap anchors, independent placement and incomplete geometry rejection');
}

{
 const t={east:.1,north:-.2,height:12,until:now+1000,error:3};
 const a=N.guidance(t,{},now),b=N.guidance({...t,east:-.1,north:.2}, {},now);
 assert.equal(a.angle,b.angle);assert.equal(N.presentation(a).state,"above");
 const below=N.guidance({...t,height:-12,requireCamera:true},{},now);
 assert.equal(below.angle,180);assert.equal(N.presentation(below).state,"below");
 assert.equal(N.presentation(N.guidance({...t,height:0},{},now)).state,"nearby");
 assert.equal(N.guidance({...t,heightUnknown:true},{},now).height,null);
 assert.equal(N.captureDelay(10,20,true),70);assert.equal(N.captureDelay(50,20,true),180);
 assert.equal(N.captureDelay(10,400,true),10);
}

 // V4 regression: 46-second recording showed alternating live/last-known
 // during camera pans, close approach and vertical terrain traversal.
 {
  const base={v4:true,east:25,north:0,height:8,until:now+1000,freshUntil:now+500};
  const cam=degrees=>({camera:{degrees,until:now+400}});
  assert.equal(N.guidance(base,cam(90),now).angle,0);
  assert.equal(N.captureDelay(50,20,true,true),105);
  assert.equal(N.guidance(base,cam(270),now).angle,180);
  assert.equal(N.guidance(base,{character:{degrees:270,until:now+400}},now).paused,true);
  assert.equal(N.guidance(base,cam(90),now+401).paused,true);
  assert.equal(N.guidance(base,cam(90),now+501).height,null);
  assert.equal(N.presentation(N.guidance({...base,uncertain:true},cam(90),now)).state,'paused');
  assert.equal(N.guidance({...base,east:4}, {},now).close,true);
  assert.equal(N.presentation(N.guidance({...base,east:4,height:-8},{},now)).state,'below');
  assert.equal(N.guidance({...base,east:6,closeRange:true},{},now).close,true);
  assert.equal(N.guidance({...base,east:8,closeRange:true},{},now).paused,true);
  assert.equal(N.guidance({...base,east:20,error:8},cam(90),now).paused,true);
  const track=N.cubeTargetTracker(),cube=(id,distance,extra={})=>({id,distance,east:distance,north:0,...extra});
  assert.equal(track.choose([cube('a',20),cube('b',30)],100).id,'a');
  const changed=[cube('a',35),cube('b',10)];
  assert.equal(track.choose(changed,200).id,'a');
  assert.equal(track.choose(changed,200).id,'a','duplicate renders never confirm a switch');
  assert.equal(track.choose(changed,300).id,'b');
  assert.equal(track.choose([cube('a',12),cube('b',11,{uncertain:true})],400).id,'b');
  assert.equal(track.choose([cube('a',12),cube('b',11,{removed:true})],500).id,'a');
  track.reset();assert.equal(track.choose([],600),null);
 }
 console.log('PASS V4 camera-only guidance, neutral loss, close/elevation and multi-frame target lock');

 // Vertical priority is a world-height cue, never inferred from camera pitch.
 {
  const base={v4:true,east:0,north:4,height:-20,until:now+5000,freshUntil:now+4000,heightUntil:now+1000};
  for(const yaw of [0,45,90,180,270,359]){
   const camera={camera:{degrees:yaw,until:now+3000}};
   const low=N.guidance(base,camera,now),high=N.guidance({...base,height:20},camera,now);
   assert.equal(low.angle,180);assert.equal(low.verticalOnly,true);assert.equal(N.presentation(low).state,'below');
   assert.equal(high.angle,0);assert.equal(high.verticalOnly,true);assert.equal(N.presentation(high).state,'above');
  }
  assert.equal(N.guidance(base,{},now).angle,180,'trusted vertical direction does not require camera yaw');
  const behind=N.guidance({...base,north:-10},{camera:{degrees:0,until:now+3000}},now);
  assert.equal(behind.verticalOnly,false,'behind and below remains horizontal until near');assert.equal(behind.angle,180);assert.equal(N.presentation(behind).state,'tracking');
  const far=N.guidance({...base,north:40}, {camera:{degrees:0,until:now+3000}},now);
  assert.equal(far.verticalOnly,false);assert.equal(far.angle,0,'far cube still uses horizontal bearing');
  assert.equal(N.presentation(far).elevation,'↓ 20 m below');
  const expired=N.guidance({...base,north:10},{camera:{degrees:90,until:now+3000}},now+1001);
  assert.equal(expired.height,null);assert.equal(expired.verticalOnly,false);assert.equal(expired.angle,270);
  const uncertain=N.guidance({...base,error:8}, {},now);
  assert.equal(uncertain.paused,true);assert.equal(uncertain.verticalOnly,false);
  const noZ=N.guidance({...base,north:1,heightUnknown:true}, {},now);
  assert.equal(N.presentation(noZ).state,'paused','unknown height must never claim nearby arrival');
  const track=N.cubeTargetTracker(),choices=[{id:'below',east:0,north:4,distance:4,height:-30},{id:'level',east:0,north:10,distance:10,height:0}];
  assert.equal(track.choose(choices,1,true).id,'level','rank by 3D distance when height is fresh');
  track.reset();assert.equal(track.choose(choices,1,false).id,'below','fall back to horizontal distance without fresh altitude');
  console.log('PASS vertical priority, independent height expiry, uncertain arrival and 3D target selection');
 }

{
 // Weak cone evidence cannot initialize from a single frame, revive a stale
 // weak anchor, or jump to an unrelated bearing.
 const weak=(degrees,score=5)=>({degrees,score,width:110});
 const tracker=N.cameraFrameTracker({detect:c=>c.strong||null,weakDetect:c=>c.weak||null});
 const sample=(c,at,key='roi')=>tracker.sample(Object.assign(new Uint32Array(192*192),c),192,192,1,at,key);
 assert.equal(sample({weak:weak(10)},1000),null);
 sample({strong:{degrees:10,confidence:.8,width:110}},1100);
 assert.equal(sample({weak:weak(20)},1200).method,'weak-edges');
 assert.equal(sample({weak:weak(160)},1300),null);
 assert.equal(sample({weak:weak(20)},2700),null);
 assert.equal(sample({weak:weak(10)},2800,'other'),null);
 const stable=N.cameraFrameTracker({detect:()=>null,weakDetect:c=>c});
 for(let i=0;i<3;i++)assert.equal(stable.sample(weak(35+i,9),192,192,1,1000+i*100,'roi'),null);
 assert.equal(stable.sample(weak(36,9),192,192,1,1300,'roi').method,'weak-edges');
 // A full-width dim cone must be measured by the real detector, not only mocks.
 const image=(heading,brightness)=>{
  const pixels=new Uint32Array(192*192).fill(80*0x010101);
  for(let y=0;y<192;y++)for(let x=0;x<192;x++){
   const dx=x-95.5,dy=95.5-y,r=Math.hypot(dx,dy),a=N.norm(Math.atan2(dx,dy)*180/Math.PI);
   if(r>=36&&r<=90&&[-55,55].some(k=>Math.abs(N.delta(heading+k,a))*r*Math.PI/180<1.5))pixels[y*192+x]=brightness*0x010101;
  }return pixels;
 };
 const real=N.cameraFrameTracker();assert.equal(real.sample(image(10,220),192,192,1,1000,'roi').method,'edges');
 assert.equal(N.hybridConeHeading(image(10,90)),null);
 const faint=real.sample(image(10,90),192,192,1,1300,'roi');
 assert.equal(faint?.method,'weak-edges');assert.ok(Math.abs(N.delta(10,faint.degrees))<4);
 console.log('PASS weak cone anchored recovery and multi-frame cold confirmation');
}
{
 const ring=N.cubeRingTracker(),center={x:100000,y:100000};
 function spot(angle,at,r=100){const a=angle*Math.PI/180;return {spot:{map:7,cubeType:'regular',x:center.x+100*r*Math.cos(a),y:center.y+100*r*Math.sin(a)},observedAt:at};}
 ring.observe([],null,0);
 for(const [i,a] of [0,120,240].entries()){const at=6100+i*400;assert.equal(ring.observe([spot(a,at)],{...center,at},at),null);}
 const fix={...center,at:7400},now=9500,targets=[0,120,240].map(a=>spot(a,now));
 const estimate=ring.observe(targets,fix,now);
 assert.ok(estimate&&Math.hypot(estimate.x-center.x,estimate.y-center.y)<1);
 assert.equal(estimate.z,undefined,'ring has no altitude');
 assert.equal(ring.observe(targets,fix,now+601),null,'ring cannot renew on repeated observations');
 ring.reset();assert.equal(ring.observe(targets,fix,now),null,'scene reset removes calibration');
 console.log('PASS bounded ring fallback, independent expiry and no synthetic altitude');
}
