/* Shared optional navigation. Coordinates in metres, world north = negative Y. */
(function(root){
"use strict";
const AGE=6000, HEADING_AGE=2000, bits=new DataView(new ArrayBuffer(4));
const finite=Number.isFinite, norm=a=>((a%360)+360)%360, delta=(a,b)=>norm(b-a+180)-180;
function guidance(target,heading,now=Date.now()){
 if(!target||!finite(target.east)||!finite(target.north)||!finite(target.until)||target.until<=now)return null;
 const bearing=norm(Math.atan2(target.east,target.north)*180/Math.PI);
 const stale=Boolean(target.positionOld || (finite(target.freshUntil)&&target.freshUntil<=now));
 const camera=stale?null:heading?.camera,travel=stale?null:heading?.travel;
 const valid=h=>h&&finite(h.degrees)&&finite(h.until)&&h.until>now;
 const h=valid(camera)?camera:valid(travel)?travel:null;
 return {angle:norm(bearing-(h?.degrees??0)),mode:valid(camera)?"Camera relative":h?"Travel relative":"North up",distance:Math.hypot(target.east,target.north),height:stale||!finite(target.height)?null:target.height,stale};
}
// Keep the current cube unless another is meaningfully closer. Use stable target identity across refreshed objects.
function targetSelector(){
 let previous=null;
 return {reset(){previous=null;},choose(targets){
  const available=(targets||[]).filter(t=>[t.east,t.north,t.distance].every(finite)&&t.distance>=0&&!t.opened&&!t.removed&&t.accessible!==false);
  const accessible=available.some(t=>t.accessible===true)?available.filter(t=>t.accessible===true):available;
  const candidates=accessible.some(t=>!t.uncertain)?accessible.filter(t=>!t.uncertain):accessible;
  if(!candidates.length){if(!(targets||[]).some(t=>!t.opened&&!t.removed&&(t.id??t.key??null)===previous))previous=null;return null;}
  const nearest=candidates.reduce((a,b)=>a.distance<=b.distance?a:b);
  // A stable explicit identity is required; never infer identity from distance.
  const key=t=>t.id??t.key??null;
  // Without a stable identity, never retain a target across frames.
  if(previous!==null&&!candidates.some(t=>key(t)===previous))previous=null;
  const retained=previous===null?null:candidates.find(t=>key(t)===previous);
  const selected=retained&&retained.distance<=nearest.distance+Math.max(10,nearest.distance*.12)?retained:nearest;
  previous=key(selected);return selected;
 }};
}
// Estimate the bisector of a bright gold sector around the calibrated map center.
// Reject weak or ambiguous sectors instead of publishing a guessed heading.
function coneHeading(colors,w=192,h=192,aspect=1){
 if(!colors||colors.length!==w*h||!finite(aspect)||aspect<=0)return null;
 const bins=Array(72).fill(0),cx=(w-1)/2,cy=(h-1)/2;
 const gold=(x,y)=>{const c=colors[Math.round(y)*w+Math.round(x)]||0,r=c>>16&255,g=c>>8&255,b=c&255;return Math.max(0,Math.min(r-150,g-125,r-b-22,g-b-12));};
 for(let i=0;i<72;i++){const a=i*Math.PI/36;for(let k=18*Math.min(w,h)/192;k<=76*Math.min(w,h)/192;k+=Math.max(1,3*Math.min(w,h)/192)){const x=cx+Math.sin(a)*k/aspect,y=cy-Math.cos(a)*k;if(x>=1&&x<w-2&&y>=1&&y<h-2)bins[i]+=gold(x,y);}}
 const scores=bins.map((_,i)=>{let v=0;for(let j=-9;j<=9;j++)v+=bins[(i+j+72)%72];return v;});
 const best=scores.indexOf(Math.max(...scores)),peak=scores[best],other=Math.max(...scores.filter((_,i)=>Math.abs(delta(best*5,i*5))>=70));
 if(peak<350*Math.min(1,Math.min(w,h)/192)||peak<other*1.35)return null;
 // Circular centroid of the actual sector, not the first maximum of a sliding window.
 let sin=0,cos=0,total=0;for(let i=0;i<72;i++){if(Math.abs(delta(best*5,i*5))>55)continue;const weight=bins[i];sin+=weight*Math.sin(i*Math.PI/36);cos+=weight*Math.cos(i*Math.PI/36);total+=weight;}
 if(!total||Math.hypot(sin,cos)/total<.75)return null;
 return {degrees:norm(Math.atan2(sin,cos)*180/Math.PI),confidence:1-other/peak};
}
// Search a downscaled client frame for a compact gold sector with a pale
// center marker. Return no candidate when competing regions score similarly.
function cameraTracker(){
 let heading=null,missSince=null,count=0,accepted=0,rejected=0,lastAt=-Infinity,lastCandidate=null,jump=null;
 return {reset(){heading=null;missSince=null;count=0;lastAt=-Infinity;lastCandidate=null;jump=null;},sample(h,at,manual=false){
 if(!finite(at)||at<=lastAt)return heading&&heading.until>lastAt?heading:null;
 const elapsed=at-lastAt;if(elapsed>750){count=0;lastCandidate=null;jump=null;}lastAt=at;
 if(h&&finite(h.degrees)&&h.confidence>=.25){missSince=null;count=lastCandidate!==null&&Math.abs(delta(lastCandidate,h.degrees))<=45?count+1:1;lastCandidate=h.degrees;accepted++;
 if(manual||count>=3||(heading&&heading.until>at)){
   const valid=heading&&heading.until>at,d=valid?delta(heading.degrees,h.degrees):0;
   // A one-frame icon or effect must not turn the compass backwards. Confirm
   // very large changes on the following sample, while accepting smaller fast pans.
   if(valid&&Math.abs(d)>100&&(!jump||at-jump.at>250||Math.abs(delta(jump.degrees,h.degrees))>40)){jump={degrees:h.degrees,at};return heading;}
   jump=null;
   const alpha=1-Math.exp(-Math.min(150,Math.max(16,elapsed))/(Math.abs(d)>35?18:55));
   heading={degrees:valid?norm(heading.degrees+d*alpha):norm(h.degrees),until:at+1500};
 }
 }else{rejected++;count=0;lastCandidate=null;jump=null;missSince??=at;}
 return heading&&heading.until>at?heading:null;
 },rediscover(at){return missSince!==null&&at-missSince>=2500;},diagnostics(){return {accepted,rejected,missSince};}};
}
function minimapCalibration(){
 let size=null,candidate=null,region=null;
 const validRect=r=>r&&finite(r.width)&&finite(r.height)&&r.width>0&&r.height>0;
 return {reset(){size=candidate=region=null;},observe(rect){
  if(!validRect(rect))return false;
  const changed=!!size&&(size.width!==rect.width||size.height!==rect.height);
  if(changed){candidate=region=null;}
  size={width:rect.width,height:rect.height};return changed;
 },propose(roi){
  if(!Array.isArray(roi)||roi.length!==4||!roi.every(finite)){candidate=null;return null;}
  // Centers and size must agree in normalized client units across separate frames.
  if(candidate&&roi.every((v,i)=>Math.abs(v-candidate[i])<=30)){region=roi.slice();candidate=null;return region;}
  candidate=roi.slice();return null;
 },invalidate(){candidate=region=null;},region:()=>region,pending:()=>candidate!==null};
}
function radarZoom(){
 let level=115,value=115,at=null;
 return {reset(){level=value=115;at=null;},step(distance,stale,now){
  if(stale||!finite(distance)){at=null;return {range:value,moving:false};}
  if(distance<=18)level=35;else if(distance>53)level=115;else if((level===35&&distance>27)||(level===115&&distance<=42))level=65;
  const elapsed=at===null?0:Math.max(0,Math.min(100,now-at));at=now;
  value+= (level-value)*(1-Math.exp(-elapsed/95));
  if(Math.abs(level-value)<.6)value=level;
  return {range:value,moving:value!==level};
 }};
}
function mergeDiscoveries(previous,observed){
 const out=[],seen=new Set();
 for(const item of [...(Array.isArray(observed)?observed.slice(0,32):[]),...(Array.isArray(previous)?previous.slice(0,32):[])]){
  if(!item||!['regular','large'].includes(item.type)||!Number.isSafeInteger(item.at)||item.at<=0)continue;
  const key=item.type+':'+item.at;if(seen.has(key))continue;seen.add(key);out.push({type:item.type,at:item.at});
 }
 return out.sort((a,b)=>b.at-a.at).slice(0,32);
}
function locateMinimap(colors,aspect){
 const w=480,h=270;if(!colors||colors.length!==w*h||!finite(aspect)||aspect<=0)return null;
 const candidates=[],patch=new Uint32Array(48*48),pixel=(x,y)=>colors[y*w+x]||0;
 for(let y=20;y<h-20;y+=3)for(let x=20;x<w-20;x+=3){
  let white=0;for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){const c=pixel(x+dx,y+dy),r=c>>16&255,g=c>>8&255,b=c&255;if(Math.min(r,g,b)>185&&Math.max(r,g,b)-Math.min(r,g,b)<55)white++;}
  if(white<3||white>20)continue;
  for(const radius of [20,28,38,50,65]){
   const rx=Math.round(radius*w/(h*aspect));if(x-rx<0||x+rx>=w||y-radius<0||y+radius>=h)continue;
   const n=48;
   for(let j=0;j<n;j++)for(let i=0;i<n;i++)patch[j*n+i]=pixel(Math.round(x+(i/(n-1)*2-1)*rx),Math.round(y+(j/(n-1)*2-1)*radius));
   const scaled=patch;
   const heading=coneHeading(scaled,48,48);if(heading&&heading.confidence>.42)candidates.push({x,y,rx,radius,score:heading.confidence});
  }
 }
 candidates.sort((a,b)=>b.score-a.score);const best=candidates[0];if(!best)return null;
 if(candidates.some(c=>Math.hypot(c.x-best.x,c.y-best.y)>20&&c.score>best.score-.12))return null;
 return [Math.round((best.x-best.rx)*1000/w),Math.round((best.y-best.radius)*1000/h),Math.round(best.rx*2000/w),Math.round(best.radius*2000/h)];
}
function coordinate(word){if(!Number.isInteger(word)||word<0||word>0xffffffff)return NaN;bits.setUint32(0,word,true);return bits.getFloat32(0,true);}
function pose(){
 let current=null,map=null,anchor=null,heading=null,lastAt=-Infinity;
 function reset(){current=anchor=heading=null;map=null;lastAt=-Infinity;}
 function record(type,d,at){
  if(!d||!finite(at)||at<lastAt)return false;
  const warp=type==="map-position"||type==="teleport-position";
  if(type==="map-position"&&(!Number.isSafeInteger(d.map)||d.map<=0))return false;
  if(type==="own-cast-position"&&(d.kind!==2||d.actor!==d.target))return false;
  if(type==="own-buff-position"&&(d.flags!==0x11||d.marker!==1||d.caster!==d.entity))return false;
  if(type==="own-buff-position-b"&&(d.flags!==0x13||d.marker!==2))return false;
  if(type==="teleport-position"&&(d.marker!==0||d.markerTail!==0))return false;
  if(!["map-position","teleport-position","own-cast-position","own-buff-position","own-buff-position-b"].includes(type))return false;
  if(warp){current=anchor=heading=null;if(type==="map-position")map=d.map;lastAt=at;}
  const x=coordinate(d.x),y=coordinate(d.y),z=coordinate(d.z);
  if(![x,y,z].every(finite)||Math.abs(x)>=420000||Math.abs(y)>=420000||Math.abs(z)>=120000||Math.hypot(x,y)<=2000)return warp;
  if(!map)return false;
  const p={x,y,z,at};
  if(anchor&&at-anchor.at>=120){const dx=x-anchor.x,dy=y-anchor.y,dt=at-anchor.at,dist=Math.hypot(dx,dy);
   if(dist>=150&&dist/dt<=2.8&&dt<=1600)heading={degrees:norm(Math.atan2(dx,-dy)*180/Math.PI),until:at+HEADING_AGE};
   else if(dist/dt>2.8||dist<15)heading=null;
   if(dist>=150||dt>1600)anchor=p;
  }else if(!anchor)anchor=p;
  current=p;lastAt=at;return true;
 }
 function target(point,expectedMap,now=Date.now()){
  if(!current||!point||map!==expectedMap||now-current.at>AGE||now<current.at-1000||![point.x,point.y,point.z].every(finite))return null;
  return {east:(point.x-current.x)/100,north:(current.y-point.y)/100,height:(point.z-current.z)/100,until:current.at+AGE,heading:{travel:heading}};
 }
 function setMap(id){if(map===id)return;reset();if(Number.isSafeInteger(id)&&id>0)map=id;}
 return {record,target,reset,setMap,map:()=>map};
}
function controller(a2,name="navigation",{clock=Date.now,schedule=setTimeout,cancel=clearTimeout}={}){
 let opened=false,ready=false,latest=null,last="",busy=false,queued=false,revision=0;
 let retryTimer=null,expiryTimer=null,readyTimer=null,delay=250,recreate=false;
 function clearRetry(){if(retryTimer!==null){cancel(retryTimer);retryTimer=null;}}
 function clearReady(){if(readyTimer!==null){cancel(readyTimer);readyTimer=null;}}
 function watchReady(){if(opened&&!ready&&readyTimer===null)readyTimer=schedule(()=>{readyTimer=null;if(opened&&!ready){recreate=true;void flush();}},2500);}
 function clearExpiry(){if(expiryTimer!==null){cancel(expiryTimer);expiryTimer=null;}}
 function retry(){
  if(retryTimer!==null||(!opened&&(!latest||latest.until<=clock())))return;
  retryTimer=schedule(()=>{retryTimer=null;void flush();},delay);delay=Math.min(4000,delay*2);
 }
 function expiry(){
  clearExpiry();
  if(opened&&latest&&latest.until>clock())expiryTimer=schedule(()=>{expiryTimer=null;clearRetry();void flush();},Math.max(1,latest.until-clock()+1));
 }
 async function flush(){
  if(busy){queued=true;return;}if(retryTimer!==null)return;
  busy=true;let failed=false;
  try{
   do{queued=false;const p=latest&&latest.until>clock()?latest:null;
    if(!p){clearReady();recreate=false;if(opened){await a2.widgets.send(name,{navigation:null}).catch(()=>{});await a2.widgets.close(name);opened=ready=false;last="";}continue;}
    if(recreate&&opened&&!ready){await a2.widgets.close(name);opened=false;last="";recreate=false;}
    if(!opened){await a2.widgets.open(name,{width:190,height:142});opened=true;last="";}
    // Opening may overlap teleport, collection, expiry or game shutdown.
    if(latest!==p||p.until<=clock()){queued=true;continue;}
    const signature=JSON.stringify(p);if(ready&&signature!==last){const token=revision;await a2.widgets.send(name,{navigation:p});if(token===revision)last=signature;}
   }while(queued);
   delay=250;
  }catch{last="";failed=true;}finally{
   busy=false;
   if(failed)retry();
   else{expiry();watchReady();}
  }
 }
 return {update(p){latest=p;if(!p||p.until<=clock()){clearRetry();clearExpiry();}void flush();},ready(){ready=true;recreate=false;revision++;last="";clearReady();clearRetry();void flush();},active:()=>opened};
}
function mount(a2){
 document.body.replaceChildren();document.body.style.cssText="margin:0;background:transparent;overflow:hidden;pointer-events:none;";
 const card=document.createElement("div");card.style.cssText="position:absolute;inset:5px;display:grid;justify-items:center;align-content:center;gap:3px;color:#f6e7bd;font:600 13px Segoe UI,sans-serif;text-shadow:0 1px 4px #000;pointer-events:none";
 const mode=document.createElement("div"),dial=document.createElement("div"),arrow=document.createElement("div"),label=document.createElement("strong"),height=document.createElement("div");
 dial.style.cssText="width:64px;height:64px;border:1px solid #d8c38b88;border-radius:50%;display:grid;place-items:center;background:#11192366;box-shadow:0 0 12px #0005";
 arrow.textContent="↑";arrow.style.cssText="font-size:48px;line-height:1;will-change:transform;transform-origin:center;color:#ffe1a0";mode.style.cssText="font-size:11px;color:#dbe2ec";height.style.cssText="font-size:11px;color:#dbe2ec";
 dial.append(arrow);card.append(mode,dial,label,height);document.body.append(card);card.hidden=true;
 let p=null,frame=0,angle=null,previous=0;
 function stop(){cancelAnimationFrame(frame);frame=0;angle=null;card.style.display="none";}
 function paint(t){frame=0;if(document.hidden||!p){stop();return;}const now=Date.now(),q=!p.positionOld&&(!finite(p.freshUntil)||p.freshUntil>now)?p.projection:null,dt=q?Math.max(0,Math.min(now,q.until)-q.at):0;
 const g=guidance({...p,east:p.east+(q?.east||0)*dt,north:p.north+(q?.north||0)*dt,height:finite(p.height)?p.height+(q?.height||0)*dt:null},p.heading,now);
 if(!g){stop();return;}card.style.display="grid";card.hidden=false;
 const elapsed=Math.min(50,Math.max(0,t-previous));previous=t;
 const turn=angle===null?0:Math.abs(delta(norm(angle),g.angle));
 angle=angle===null?g.angle:angle+delta(norm(angle),g.angle)*(1-Math.exp(-elapsed/(turn>45?22:55)));arrow.style.transform="rotate("+angle+"deg)";
 const here=g.distance<2;arrow.style.opacity=here||g.stale?".35":"1";
 const m=(p.preview?"TEST · ":"")+g.mode+(g.mode==="North up"?" · N ↑":"");if(mode.textContent!==m)mode.textContent=m;
 const l=(g.stale?"Last known · ":here?"Nearby · ":"")+Math.round(g.distance)+" m";if(label.textContent!==l)label.textContent=l;
 const z=!finite(g.height)?"":Math.abs(g.height)>=3?(g.height>0?"Above ":"Below ")+Math.round(Math.abs(g.height))+" m":"Level";if(height.textContent!==z)height.textContent=z;
 // No redraw loop once interpolation settles; wake for expiry or heading changes.
 if(Math.abs(delta(norm(angle),g.angle))>.2||(q&&now<q.until))frame=requestAnimationFrame(paint);
 else{angle=g.angle;arrow.style.transform="rotate("+angle+"deg)";const expiry=Math.min(p.until,p.freshUntil>now?p.freshUntil:Infinity,p.heading?.camera?.until>now?p.heading.camera.until:Infinity,p.heading?.travel?.until>now?p.heading.travel.until:Infinity);timer=setTimeout(wake,Math.max(20,expiry-now+5));}
 }
 let timer=0,disposed=false;function wake(){clearTimeout(timer);if(!disposed&&!frame&&!document.hidden){previous=performance.now();frame=requestAnimationFrame(paint);}}
 a2.on("widget",d=>{if(disposed)return;p=d?.navigation||null;if(!p){clearTimeout(timer);stop();}else wake();});
 document.addEventListener("visibilitychange",()=>{if(document.hidden){clearTimeout(timer);stop();}else if(p)wake();});
 window.addEventListener("pagehide",()=>{disposed=true;p=null;clearTimeout(timer);stop();},{once:true});
 void a2.ready().then(async()=>{if(a2.widget.areas)await a2.widget.areas([]).catch(()=>{});else if(a2.widget.area)await a2.widget.area({x:0,y:0,width:1,height:1}).catch(()=>{});await a2.widget.post({ready:true});}).catch(()=>{});
}
root.DirectionNavigation={guidance,pose,controller,mount,norm,delta,targetSelector,coneHeading,locateMinimap,cameraTracker,minimapCalibration,radarZoom,mergeDiscoveries};if(typeof module!=="undefined")module.exports=root.DirectionNavigation;
})(globalThis);


