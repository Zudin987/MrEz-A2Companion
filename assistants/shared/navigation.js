/* Shared optional navigation. Coordinates in metres, world north = negative Y. */
(function(root){
"use strict";
const NAV_WIDTH=232, NAV_HEIGHT=132;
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
    if(!opened){await a2.widgets.open(name,{width:NAV_WIDTH,height:NAV_HEIGHT});opened=true;last="";}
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
// Bearing-guided screen-space navigation, not a reconstructed 3D world point.
function floatingPosition(angle,distance,width,height,cardWidth,cardHeight){
 const cx=width/2,cy=height/2,rx=Math.max(0,(width-cardWidth)/2-5),ry=Math.max(0,(height-cardHeight)/2-5);
 const a=norm(angle)*Math.PI/180,dx=Math.sin(a),dy=-Math.cos(a);
 const limit=Math.min(Math.abs(dx)>1e-6?rx/Math.abs(dx):Infinity,Math.abs(dy)>1e-6?ry/Math.abs(dy):Infinity);
 const clearance=Math.min(limit,Math.max(cardWidth,cardHeight)/2+18);
 const reach=Math.max(clearance,limit*(.25+.75*(1-Math.exp(-Math.max(0,distance)/35))));
 return {x:cx-cardWidth/2+dx*reach,y:cy-cardHeight/2+dy*reach};
}
// Keep visual state separate from positioning and heading confidence.
function presentation(g,preview=false){
 const vertical=finite(g.height)&&Math.abs(g.height)>=3;
 const nearby=g.distance<2&&!vertical;
 return {
  state:g.stale?"stale":nearby?"nearby":"tracking",
  status:g.stale?"LAST KNOWN":nearby?"NEARBY":"",
  distance:String(Math.round(g.distance)),
  elevation:!finite(g.height)?"Elevation unknown":vertical?(g.height>0?"↑ ":"↓ ")+Math.round(Math.abs(g.height))+" m "+(g.height>0?"above":"below"):"Same level",
  elevationKind:!finite(g.height)?"unknown":vertical?(g.height>0?"above":"below"):"level",
  mode:(preview?"TEST · ":"")+(g.mode==="North up"?"North up · N ↑":g.mode)
 };
}
function mount(a2){
 document.body.replaceChildren();document.body.style.cssText="margin:0;background:transparent;overflow:hidden;pointer-events:none;";
 const style=document.createElement("style");style.textContent=`
 .cube-nav,.cube-nav *{box-sizing:border-box}
 .cube-nav{position:absolute;left:0;top:0;width:min(222px,calc(100vw - 10px));height:min(122px,calc(100vh - 10px));will-change:transform;display:grid;grid-template-rows:auto 1fr auto;gap:3px;padding:8px 10px 7px;border:1px solid #9c8252;border-radius:14px;background:linear-gradient(145deg,#171e27f7,#080d14f5);box-shadow:0 2px 7px #000b,inset 0 1px 0 #ffffff18;color:#fff;font-family:"Segoe UI",sans-serif;pointer-events:none;overflow:hidden}
 .cube-nav[data-state=nearby]{border-color:#91f4d0;box-shadow:0 2px 7px #000b,inset 0 0 9px #67f3b51c}
 .cube-nav[data-state=stale]{border-color:#e5a253}
 .cube-nav__header{display:flex;justify-content:space-between;align-items:center;gap:4px;min-width:0}
 .cube-nav__name{font-size:10px;line-height:13px;font-weight:750;letter-spacing:.08em;color:#ffe4a5;white-space:nowrap}
 .cube-nav__status{font-size:9px;font-weight:800;line-height:12px;white-space:nowrap;color:#a9f8d7}
 .cube-nav[data-state=stale] .cube-nav__status{color:#ffd19b}
 .cube-nav__main{display:grid;grid-template-columns:minmax(58px,76px) minmax(0,1fr);align-items:center;gap:10px;min-height:0}
 .cube-nav__dial{position:relative;width:min(100%,72px);aspect-ratio:1;display:grid;place-items:center;border-radius:50%;border:2px solid #edc275;background:radial-gradient(circle,#32332b 0%,#111823 66%);box-shadow:0 0 9px #f4ba4e38,inset 0 0 0 3px #0c1019}
 .cube-nav__dial::before{content:"";position:absolute;top:3px;left:calc(50% - 2px);width:4px;height:5px;background:#fff2c9;border-radius:2px}
 .cube-nav__arrow{width:46px;height:46px;display:grid;place-items:center;transform-origin:center;will-change:transform;filter:drop-shadow(0 1px 2px #000) drop-shadow(0 0 3px #ffd77d88)}
 .cube-nav__arrow::before{content:"";width:100%;height:100%;background:linear-gradient(180deg,#fff4cc 0%,#ffdc78 58%,#f7aa31 100%);clip-path:polygon(50% 2%,96% 86%,50% 66%,4% 86%)}
 .cube-nav[data-state=nearby] .cube-nav__dial{border-color:#a3f9d7;box-shadow:0 0 10px #72f1b944,inset 0 0 0 3px #0c1019}
 .cube-nav[data-state=nearby] .cube-nav__arrow::before{background:linear-gradient(180deg,#f1fff6,#8df4c6 65%,#36cb98)}
 .cube-nav[data-state=stale] .cube-nav__arrow::before{background:#ffc27b}
 .cube-nav__readout{min-width:0;display:grid;align-content:center;gap:3px}
 .cube-nav__distance{font-size:clamp(24px,22vmin,30px);line-height:1;font-weight:800;letter-spacing:-.045em;color:#fff8e7;white-space:nowrap;font-variant-numeric:tabular-nums;text-shadow:0 2px 2px #000}
 .cube-nav__distance[data-long=true]{font-size:20px}
 .cube-nav__unit{font-size:14px;font-weight:650;color:#dfdfdf;letter-spacing:0}
 .cube-nav__elevation{font-size:12px;line-height:15px;font-weight:700;color:#e5edf6;overflow-wrap:anywhere}
 .cube-nav__elevation[data-kind=above]{color:#9ff6d0}
 .cube-nav__elevation[data-kind=below]{color:#badaff}
 .cube-nav__elevation[data-kind=unknown]{color:#ffd19b;font-size:11px}
 .cube-nav__mode{border-top:1px solid #ffffff24;padding-top:3px;font-size:10px;line-height:12px;color:#d5deec;font-weight:650;text-align:center;white-space:nowrap}
 @media(max-width:205px){.cube-nav{padding-inline:7px}.cube-nav__main{grid-template-columns:60px minmax(0,1fr);gap:8px}.cube-nav__arrow{width:39px;height:39px}.cube-nav__distance{font-size:24px}.cube-nav__elevation{font-size:11px}.cube-nav__name{letter-spacing:.035em}}
 `;
 document.head.append(style);
 const make=(tag,cls,parent,text)=>{const el=document.createElement(tag);el.className="cube-nav"+(cls?"__"+cls:"");if(text)el.textContent=text;if(parent)parent.append(el);return el;};
 const card=make("div","",document.body),header=make("div","header",card);
 make("span","name",header,"HIDDEN CUBE");const status=make("span","status",header);
 const main=make("div","main",card),dial=make("div","dial",main),arrow=make("div","arrow",dial);
 const readout=make("div","readout",main),distance=make("strong","distance",readout),value=document.createElement("span");
 distance.append(value,make("span","unit",null," m"));const height=make("div","elevation",readout);
 const mode=make("div","mode",card);card.hidden=true;card.style.display="none";
 let p=null,frame=0,angle=null,orbitDistance=null,previous=0;
 let viewport={width:window.innerWidth,height:window.innerHeight};
 let fitTimer=0,fitPending=false;
 function clearFit(){clearTimeout(fitTimer);fitTimer=0;}
 function fit(){
  if(disposed||fitPending||fitTimer||document.hidden||!p||p.until<=Date.now())return;
  fitPending=true;
  // Native side reads only the foreground game client bounds, never captures pixels.
  void a2.widget.post({action:"cube-navigation-fit"}).catch(()=>{}).finally(()=>{
   fitPending=false;
   if(!disposed&&!document.hidden&&p&&p.until>Date.now())fitTimer=setTimeout(()=>{fitTimer=0;fit();},750);
  });
 }
 function locate(){
  const w=viewport.width,h=viewport.height,cw=Math.min(222,Math.max(0,w-10)),ch=Math.min(122,Math.max(0,h-10));
  const pos=floatingPosition(angle,orbitDistance,w,h,cw,ch);
  card.style.transform="translate3d("+pos.x.toFixed(2)+"px,"+pos.y.toFixed(2)+"px,0)";
 }
 function stop(){cancelAnimationFrame(frame);frame=0;angle=orbitDistance=null;clearFit();card.style.display="none";}
 function paint(t){frame=0;if(document.hidden||!p){stop();return;}const now=Date.now(),q=!p.positionOld&&(!finite(p.freshUntil)||p.freshUntil>now)?p.projection:null,dt=q?Math.max(0,Math.min(now,q.until)-q.at):0;
 const g=guidance({...p,east:p.east+(q?.east||0)*dt,north:p.north+(q?.north||0)*dt,height:finite(p.height)?p.height+(q?.height||0)*dt:null},p.heading,now);
 if(!g){stop();return;}card.style.display="grid";card.hidden=false;
 const elapsed=Math.min(50,Math.max(0,t-previous));previous=t;
 const turn=angle===null?0:Math.abs(delta(norm(angle),g.angle));
 angle=angle===null?g.angle:angle+delta(norm(angle),g.angle)*(1-Math.exp(-elapsed/(turn>45?22:55)));arrow.style.transform="rotate("+angle+"deg)";
 orbitDistance=orbitDistance===null?g.distance:orbitDistance+(g.distance-orbitDistance)*(1-Math.exp(-elapsed/90));
 locate();
 const ui=presentation(g,p.preview);
 if(card.dataset.state!==ui.state)card.dataset.state=ui.state;
 if(status.textContent!==ui.status)status.textContent=ui.status;
 if(value.textContent!==ui.distance){value.textContent=ui.distance;distance.dataset.long=String(ui.distance.length>3);}
 if(mode.textContent!==ui.mode)mode.textContent=ui.mode;
 if(height.textContent!==ui.elevation)height.textContent=ui.elevation;
 if(height.dataset.kind!==ui.elevationKind)height.dataset.kind=ui.elevationKind;
 // No redraw loop once interpolation settles; wake for expiry or heading changes.
 if(Math.abs(delta(norm(angle),g.angle))>.2||Math.abs(orbitDistance-g.distance)>.15||(q&&now<q.until))frame=requestAnimationFrame(paint);
 else{angle=g.angle;orbitDistance=g.distance;arrow.style.transform="rotate("+angle+"deg)";locate();const expiry=Math.min(p.until,p.freshUntil>now?p.freshUntil:Infinity,p.heading?.camera?.until>now?p.heading.camera.until:Infinity,p.heading?.travel?.until>now?p.heading.travel.until:Infinity);timer=setTimeout(wake,Math.max(20,expiry-now+5));}
 }
 let timer=0,disposed=false;function wake(){clearTimeout(timer);if(!disposed&&!frame&&!document.hidden){previous=performance.now();frame=requestAnimationFrame(paint);}}
 a2.on("widget",d=>{if(disposed)return;p=d?.navigation||null;if(!p){clearTimeout(timer);stop();}else{fit();wake();}});
 window.addEventListener("resize",()=>{viewport={width:window.innerWidth,height:window.innerHeight};if(p)wake();});
 document.addEventListener("visibilitychange",()=>{if(document.hidden){clearTimeout(timer);stop();}else if(p){fit();wake();}});
 window.addEventListener("pagehide",()=>{disposed=true;p=null;clearTimeout(timer);stop();},{once:true});
 void a2.ready().then(async()=>{if(a2.widget.areas)await a2.widget.areas([]).catch(()=>{});else if(a2.widget.area)await a2.widget.area({x:0,y:0,width:1,height:1}).catch(()=>{});await a2.widget.post({ready:true});}).catch(()=>{});
}
root.DirectionNavigation={guidance,presentation,floatingPosition,pose,controller,mount,norm,delta,targetSelector,coneHeading,locateMinimap,cameraTracker,minimapCalibration,radarZoom,mergeDiscoveries};if(typeof module!=="undefined")module.exports=root.DirectionNavigation;
})(globalThis);



