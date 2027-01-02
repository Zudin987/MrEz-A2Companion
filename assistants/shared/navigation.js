/* Shared optional navigation. Coordinates in metres, world north = negative Y. */
(function(root){
"use strict";
const NAV_WIDTH=232, NAV_HEIGHT=132;
const MARKER_WIDTH=144, MARKER_HEIGHT=116;
const AGE=6000, HEADING_AGE=2000, bits=new DataView(new ArrayBuffer(4));
const finite=Number.isFinite, norm=a=>((a%360)+360)%360, delta=(a,b)=>norm(b-a+180)-180;
function guidance(target,heading,now=Date.now()){
 if(!target||!finite(target.east)||!finite(target.north)||!finite(target.until)||target.until<=now)return null;
 if(target.v4)return cubeGuidance(target,heading,now);
 const bearing=norm(Math.atan2(target.east,target.north)*180/Math.PI);
 const stale=Boolean(target.uncertain || target.positionOld || (finite(target.freshUntil)&&target.freshUntil<=now));
 const camera=heading?.camera,character=stale?null:heading?.character,travel=stale?null:heading?.travel;
 const valid=h=>h&&finite(h.degrees)&&finite(h.until)&&h.until>now;
 const h=valid(camera)?camera:valid(character)?character:valid(travel)?travel:null;
 const distance=Math.hypot(target.east,target.north);
 const close=!stale&&distance<=Math.max(3,finite(target.error)?target.error+1:0);
 if(!close&&(target.requireCamera&&!valid(camera)||target.requireHeading&&!valid(camera)&&!valid(character)))return null;
 const height=stale||target.heightUnknown||!finite(target.height)?null:target.height;
 return {close,angle:close?(height!==null&&height<=-3?180:0):norm(bearing-(h?.degrees??0)),mode:valid(camera)?"Camera relative":valid(character)?"Character relative":h?"Travel relative":"North up",distance,height,estimated:target.estimated,stale};
}
// V4 separates world displacement, verified camera yaw and proximity. A missing
// yaw never changes the coordinate reference; stale fixes never point anywhere.
function cubeGuidance(target,heading,now){
 const distance=Math.hypot(target.east,target.north);
 const stale=Boolean(target.uncertain||target.positionOld||(finite(target.freshUntil)&&target.freshUntil<=now));
 const height=stale||target.heightUnknown||(finite(target.heightUntil)&&target.heightUntil<=now)||!finite(target.height)?null:target.height;
 const camera=heading?.camera,valid=camera&&finite(camera.degrees)&&camera.until>now;
 const error=finite(target.error)?Math.max(0,target.error):0;
 const close=!stale&&distance+error<=(target.closeRange?7:5);
 // Keep the horizontal bearing until within the confirmed horizontal close
 // radius. A cube behind and below must not prematurely become a vertical cue.
 const verticalOnly=close&&height!==null&&Math.abs(height)>=3;
 const paused=stale||(close&&height===null)||(!close&&!verticalOnly&&(!valid||error>=distance*.35));
 const angle=paused?0:verticalOnly?(height<0?180:0):close?0:norm(Math.atan2(target.east,target.north)*180/Math.PI-camera.degrees);
 return {close,verticalOnly,paused,angle,mode:paused?"Direction paused":"Camera relative",distance,height,estimated:target.estimated,stale,v4:true};
}
// Retain target identity across uncertain observations, and require a second
// independent position observation before switching to a closer cube.
function cubeTargetTracker(){
 let id=null,pending=null,close=false;
 const key=t=>t.id??t.key??null;
 const reset=()=>{id=pending=null;close=false;};
 return {reset,choose(targets,at,heightTrusted=false){
  const all=(targets||[]).filter(t=>!t.opened&&!t.removed&&t.accessible!==false);
  const available=all.filter(t=>[t.east,t.north,t.distance].every(finite)&&t.distance>=0);
  const confirmed=available.filter(t=>!t.uncertain);
  const candidates=confirmed.some(t=>t.accessible===true)?confirmed.filter(t=>t.accessible===true):confirmed;
  const current=id===null?null:all.find(t=>key(t)===id);
  const use3d=heightTrusted&&candidates.every(t=>finite(t.height))&&(!current||finite(current.height));
  const range=t=>use3d?Math.hypot(t.distance,t.height):t.distance;
  const nearest=candidates.reduce((a,b)=>!a||range(b)<range(a)?b:a,null);
  let selected=null;
  if(!current){reset();selected=nearest??available[0]??null;id=selected?key(selected):null;}
  else if(!available.includes(current)){return null;}
  else {
   selected=current;
   if(nearest&&key(nearest)!==id&&(current.uncertain||current.accessible!==true&&nearest.accessible===true||range(current)>range(nearest)+Math.max(10,range(nearest)*.12))){
    if(pending?.id===key(nearest)&&finite(at)&&at>pending.at&&at-pending.at<=1500){selected=nearest;id=key(nearest);pending=null;close=false;}
    else if(finite(at)&&(pending?.id!==key(nearest)||at-pending.at>1500))pending={id:key(nearest),at};
   }else pending=null;
  }
  if(!selected)return null;
  close=selected.distance<=(close?7:5);
  return {...selected,closeRange:close};
 }};
}
// Keep the current cube unless another is meaningfully closer. Use stable target identity across refreshed objects.
// Bounded event-only fallback. Learn a local planar visibility radius from
// fresh self fixes; do not assume that every spawn is a visibility boundary.
function cubeRingTracker(){
 const learned=new Map(),seen=new Map();let events=[],sceneAt=null,lastFixAt=null;
 function reset(){learned.clear();seen.clear();events=[];sceneAt=lastFixAt=null;}
 function observe(targets,fix,now){
  if(!finite(now))return null;
  if(sceneAt===null)sceneAt=now;
  if(fix&&finite(fix.at))lastFixAt=fix.at;
  events=events.filter(e=>now-e.at<=2000);
  for(const [k,at] of seen)if(now-at>15000)seen.delete(k);
  for(const t of targets||[]){
   const p=t.spot,at=t.observedAt;
   if(t.uncertain||!p||![p.x,p.y,at].every(finite)||now-at>350||at<sceneAt+6000)continue;
   const key=[p.map,p.cubeType,Math.round(p.x/200),Math.round(p.y/200),at].join(":");
   if(seen.has(key))continue;
   if(seen.size>=64)seen.delete(seen.keys().next().value);seen.set(key,now);
   const type=String(p.map)+":"+String(p.cubeType),x=p.x/100,y=p.y/100;
   // After a verified fix, only boundary-like measurements contribute.
   if(fix&&Math.abs(at-fix.at)<=250&&finite(fix.x)&&finite(fix.y)){
    const radius=Math.hypot(x-fix.x/100,y-fix.y/100);
    if(radius>=85&&radius<=115){
     let a=learned.get(type)||[];if(!a.some(q=>Math.hypot(q.x-x,q.y-y)<5)){
      a=[...a,{x,y,radius}].slice(-8);if(learned.size<8||learned.has(type))learned.set(type,a);
     }
    }
    continue;
   }
   const a=learned.get(type);if(!a||a.length<3)continue;
   const radii=a.map(q=>q.radius).sort((a,b)=>a-b),radius=radii[Math.floor(radii.length/2)];
   if(radii.at(-1)-radii[0]>6)continue;
   if(events.some(e=>Math.hypot(e.x-x,e.y-y)<5))continue;
   events.push({x,y,radius,at});if(events.length>8)events.shift();
  }
  // Only a short, bounded bridge after an authoritative fix. An estimate
  // cannot renew its own freshness, and it has no z component.
  if(!fix||!finite(lastFixAt)||now-lastFixAt<1500||now-lastFixAt>6000||events.length<3)return null;
  const a=events[0];let xx=0,xy=0,yy=0,xb=0,yb=0;
  for(const e of events.slice(1)){
   const x=2*(e.x-a.x),y=2*(e.y-a.y),b=e.x*e.x+e.y*e.y-a.x*a.x-a.y*a.y+a.radius*a.radius-e.radius*e.radius;
   xx+=x*x;xy+=x*y;yy+=y*y;xb+=x*b;yb+=y*b;
  }
  const det=xx*yy-xy*xy;if(det<=0||det/(xx*yy)<.18)return null;
  const x=(xb*yy-yb*xy)/det,y=(yb*xx-xb*xy)/det;
  const residual=Math.sqrt(events.reduce((sum,e)=>sum+(Math.hypot(x-e.x,y-e.y)-e.radius)**2,0)/events.length);
  const spread=Math.min(5,(Math.max(...events.map(e=>e.at))-Math.min(...events.map(e=>e.at)))*.015);
  const error=Math.max(4,residual*2+spread);
  const at=Math.max(...events.map(e=>e.at));
  if(![x,y,residual].every(finite)||residual>3||error>8||now-at>600||Math.hypot(x-fix.x/100,y-fix.y/100)>Math.min(100,(now-fix.at)*.025+10))return null;
  return {x:x*100,y:y*100,at,until:Math.min(at+600,fix.at+6000),error};
 }
 return {observe,reset};
}
function proximityCue(target,heading,now=Date.now()){
 if(!target||target.uncertain||target.positionOld||!finite(target.until)||target.until<=now||!finite(target.distance)||!finite(target.height))return null;
 const range=Math.hypot(target.distance,target.height),milestone=[10,25,50,80].find(n=>range<=n);
 if(milestone===undefined)return null;
 const g=guidance(target,{camera:heading},now);
 const direction=g?.mode==="Camera relative"&&!g.close?(g.angle<45||g.angle>=315?", ahead":g.angle<135?", right":g.angle<225?", behind":", left"):"";
 const vertical=Math.abs(target.height)>=3?", "+Math.round(Math.abs(target.height))+" metres "+(target.height>0?"above":"below"):"";
 return {milestone,text:"within "+milestone+" metres"+direction+vertical};
}
function captureDelay(distance,elapsed,hasRegion,reacquiring=false){
 const period=!hasRegion?250:finite(distance)&&distance<=25?90:reacquiring?125:200;
 return Math.max(10,period-Math.max(0,elapsed));
}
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
// Independent geometric detector: two long bright ridges of the expected cone
// width. Local contrast, not gold hue, also works on desaturated terrain.
// Bounded work per cropped frame; reject competing directions and short icons.
function edgeConeHeading(colors,w=192,h=192,aspect=1,weak=false){
 if(!colors||colors.length!==w*h||w<64||h<64||!finite(aspect)||aspect<.4||aspect>2.5)return null;
 const cx=(w-1)/2,cy=(h-1)/2,r=Math.min(cx*aspect,cy),step=Math.max(1,r/24);
 const side=Math.max(1,r*.035),scores=new Float32Array(360);
 const luma=(x,y)=>{
  const ix=Math.round(x),iy=Math.round(y);if(ix<0||ix>=w||iy<0||iy>=h)return NaN;
  const c=colors[iy*w+ix];return ((c>>16&255)*.2126+(c>>8&255)*.7152+(c&255)*.0722);
 };
 for(let a=0;a<360;a++){
  const t=a*Math.PI/180,dx=Math.sin(t),dy=-Math.cos(t);
  let sum=0,valid=0,support=0;
  for(let d=r*.42;d<r*.88;d+=step){
   const x=cx+dx*d/aspect,y=cy+dy*d;
   const c=luma(x,y),l=luma(x-dy*side/aspect,y+dx*side),rr=luma(x+dy*side/aspect,y-dx*side);
   if(!finite(c+l+rr))continue;
   // Both flanks must be dimmer, unlike a broad filled sector or terrain edge.
   const v=c-Math.max(l,rr);sum+=Math.max(0,Math.min(90,v));valid++;if(v>(weak?4:8))support++;
  }
  if(valid>=8&&support/valid>=(weak?.85:.65))scores[a]=sum/valid*support/valid;
 }
 const smooth=new Float32Array(360);
 for(let i=0;i<360;i++)smooth[i]=(scores[(i+359)%360]+2*scores[i]+scores[(i+1)%360])/4;
 const paired=new Float32Array(360), widths=new Uint8Array(360);
 for(let center=0;center<360;center++)for(let half=50;half<=61;half++){
  const a=smooth[(center-half+360)%360],b=smooth[(center+half)%360];
  const score=Math.min(a,b);
  if(score>paired[center]){paired[center]=score;widths[center]=half*2;}
 }
 let best=0;for(let i=1;i<360;i++)if(paired[i]>paired[best])best=i;
 const peak=paired[best];if(peak<(weak?4:9))return null;
 let rival=0;for(let i=0;i<360;i++)if(Math.abs(delta(best,i))>30)rival=Math.max(rival,paired[i]);
 if(rival>peak*(weak?.6:.72))return null;
 return {degrees:best,confidence:Math.min(.95,.35+peak/100)*(1-rival/(peak*2)),method:"edges",width:widths[best],score:peak};
}
// A translucent filled cone can have no bright ridge at all. Compare its
// warm tint against adjacent terrain across three radial bands; require two
// agreeing boundaries and a unique sector, never an isolated gold icon.
function filledConeHeading(colors,w=192,h=192,aspect=1){
 if(!colors||colors.length!==w*h||w<64||h<64||!finite(aspect)||aspect<.4||aspect>2.5)return null;
 const cx=(w-1)/2,cy=(h-1)/2,r=Math.min(cx*aspect,cy),bands=[];
 for(const f of [.26,.42,.58]){
  const profile=[];
  for(let i=0;i<72;i++){
   const a=i*Math.PI/36;let sum=0;
   for(const offset of [-.035,0,.035]){
    const d=r*(f+offset),x=Math.round(cx+Math.sin(a)*d/aspect),y=Math.round(cy-Math.cos(a)*d);
    const c=colors[y*w+x],red=c>>16&255,g=c>>8&255,b=c&255;
    sum+=Math.min(red-b,g-b);
   }
   profile.push(sum/3);
  }
  bands.push(profile);
 }
 const mean=(p,i)=> (p[(i+71)%72]+p[i%72]+p[(i+1)%72])/3;
 const scores=Array(72).fill(0);
 for(let i=0;i<72;i++)for(let half=7;half<=13;half++){
  let score=0,support=0;
  for(const p of bands){
   const left=mean(p,i+72-half+2)-mean(p,i+72-half-2);
   const right=mean(p,i+half-2+72)-mean(p,i+half+2);
   const v=Math.min(left,right);
   if(v>=9){score+=v;support++;}
  }
  if(support>=2)scores[i]=Math.max(scores[i],score/3);
 }
 const best=scores.indexOf(Math.max(...scores)),peak=scores[best];
 const rival=Math.max(...scores.filter((_,i)=>Math.abs(delta(best*5,i*5))>30));
 if(peak<12||rival>peak*.65)return null;
 return {degrees:best*5,confidence:Math.min(.85,.45+peak/100)*(1-rival/(peak*2)),method:"filled"};
}
// A translucent cone can have a sharp brightness step instead of a
// bright ridge. Find the paired inward-facing edges over a long radial span.
function stepConeHeading(colors,w=192,h=192,aspect=1){
 if(!colors||colors.length!==w*h||w<64||h<64||!finite(aspect)||aspect<.4||aspect>2.5)return null;
 const cx=(w-1)/2,cy=(h-1)/2,r=Math.min(cx*aspect,cy),side=Math.max(1,r*.021);
 const scoreAt=(x,y)=>{
  const ix=Math.round(x),iy=Math.round(y);if(ix<0||ix>=w||iy<0||iy>=h)return NaN;
  return colors[iy*w+ix];
 };
 const warm=c=>Math.min((c>>16&255)-(c&255),(c>>8&255)-(c&255));
 const luma=c=>(c>>16&255)*.2126+(c>>8&255)*.7152+(c&255)*.0722;
 const left=new Float32Array(360),right=new Float32Array(360);
 for(let a=0;a<360;a++){
  const t=a*Math.PI/180,dx=Math.sin(t),dy=-Math.cos(t);
  let pos=0,neg=0,pc=0,nc=0,pw=0,nw=0,n=0;
  for(let d=r*.23;d<r*.9;d+=Math.max(1,r*.032)){
   const x=cx+dx*d/aspect,y=cy+dy*d;
   const c=scoreAt(x-dy*side/aspect,y+dx*side),b=scoreAt(x+dy*side/aspect,y-dx*side);
   if(!finite(c+b))continue;
   const tint=warm(c)-warm(b),v=luma(c)-luma(b)+.6*tint;
   if(tint>4)pw++;if(tint< -4)nw++;
   pos+=Math.min(50,Math.max(0,v));neg+=Math.min(50,Math.max(0,-v));if(v>5)pc++;if(v< -5)nc++;n++;
  }
  if(n>=10){if(pc/n>=.6&&pw/n>=.5)left[a]=pos*pc/(n*n);if(nc/n>=.6&&nw/n>=.5)right[a]=neg*nc/(n*n);}
 }
 const scores=new Float32Array(360);
 for(let a=0;a<360;a++)for(let half=50;half<=61;half++)
  scores[a]=Math.max(scores[a],Math.min(left[(a-half+360)%360],right[(a+half)%360]));
 let best=0;for(let a=1;a<360;a++)if(scores[a]>scores[best])best=a;
 const peak=scores[best],rival=Math.max(...scores.filter((_,a)=>Math.abs(delta(best,a))>30));
 if(peak<14||rival>peak*.65)return null;
 return {degrees:best,confidence:Math.min(.92,.55+peak/100)*(1-rival/(2*peak)),method:"step"};
}
function hybridConeHeading(colors,w=192,h=192,aspect=1){
 const edge=edgeConeHeading(colors,w,h,aspect);
 if(edge?.confidence>=.65)return edge;
 // Signed, paired boundary evidence is less sensitive to yellow terrain
 // than the color of the interior. Do not pull a verified bearing toward it.
 const step=stepConeHeading(colors,w,h,aspect);
 if(step?.confidence>=.55)return step;
 const color=coneHeading(colors,w,h,aspect);
 if(edge&&(!color||Math.abs(delta(edge.degrees,color.degrees))<=25))return edge;
 if(edge)return null;
 return filledConeHeading(colors,w,h,aspect)||color;
}
function unpackMinimap(sample){
 if(!sample)return null;
 if(sample.colors)return sample;
 const rgb=sample.rgb;
 if(typeof rgb!=="string"||![192*192*4,1152*648*4].includes(rgb.length))return null;
 try{
  const bytes=atob(rgb),colors=new Uint32Array(bytes.length/3);
  for(let i=0,j=0;i<colors.length;i++,j+=3)colors[i]=(bytes.charCodeAt(j)<<16)|(bytes.charCodeAt(j+1)<<8)|bytes.charCodeAt(j+2);
  return {rect:sample.rect,colors};
 }catch{return null;}
}
// Sparse rotational optical flow on the two verified cone ridges only.
// Three radial bands carry 360 luminance samples each (4.3 KiB total).
// Never track terrain or the whole minimap; never integrate drift over a chain.
const FLOW_AGE=160, FLOW_MAX_TURN=35;
function coneMotionProfile(colors,w,h,aspect){
 if(!colors||colors.length!==w*h||w<64||h<64||!finite(aspect)||aspect<.4||aspect>2.5)return null;
 const cx=(w-1)/2,cy=(h-1)/2,r=Math.min(cx*aspect,cy),out=new Float32Array(1080);
 for(let a=0;a<360;a++){
  const angle=a*Math.PI/180,dx=Math.sin(angle)/aspect,dy=-Math.cos(angle);
  for(let b=0;b<3;b++){
   let sum=0;
   for(const f of [-.035,0,.035]){
    const d=r*(.49+b*.145+f),x=Math.round(cx+dx*d),y=Math.round(cy+dy*d),c=colors[y*w+x]||0;
    sum+=(c>>16&255)*.2126+(c>>8&255)*.7152+(c&255)*.0722;
   }
   out[b*360+a]=sum/3;
  }
 }
 return out;
}
function ridgePatch(profile,band,angle){
 const data=new Float32Array(13);let mean=0,min=Infinity,max=-Infinity;
 for(let j=0;j<13;j++){const v=profile[band*360+norm(angle+j-6)];data[j]=v;mean+=v;min=Math.min(min,v);max=Math.max(max,v);}
 mean/=13;let energy=0;
 for(let j=0;j<13;j++){data[j]-=mean;energy+=data[j]**2;}
 // The central feature must be a real local bright ridge, not a monotonic terrain edge.
 const prominence=Math.max(data[5],data[6],data[7])-Math.max((data[0]+data[1]+data[2])/3,(data[10]+data[11]+data[12])/3);
 return {data,energy,range:max-min,prominence};
}
function ridgeMotion(before,after,angle){
 const reference=[0,1,2].map(b=>ridgePatch(before,b,angle));
 const scores=new Float32Array(FLOW_MAX_TURN*2+1);scores.fill(-1);
 for(let shift=-FLOW_MAX_TURN;shift<=FLOW_MAX_TURN;shift++){
  let sum=0,support=0;
  for(let b=0;b<3;b++){
   const a=reference[b];if(a.range<18||a.prominence<12||a.energy<1)continue;
   const q=ridgePatch(after,b,angle+shift);if(q.range<Math.max(10,a.range*.3)||q.prominence<8||q.energy<1)continue;
   let dot=0;for(let j=0;j<13;j++)dot+=a.data[j]*q.data[j];
   const correlation=dot/Math.sqrt(a.energy*q.energy);
   if(correlation>=.72){sum+=correlation;support++;}
  }
  if(support>=2)scores[shift+FLOW_MAX_TURN]=sum/support;
 }
 let best=0;for(let i=1;i<scores.length;i++)if(scores[i]>scores[best])best=i;
 let rival=-1;for(let i=0;i<scores.length;i++)if(Math.abs(i-best)>3)rival=Math.max(rival,scores[i]);
 if(scores[best]<.82||rival>scores[best]-.07||best===0||best===scores.length-1)return null;
 return {shift:best-FLOW_MAX_TURN,score:scores[best]};
}
// Bounded, texture-based translation registration for a fixed north-up minimap.
// Work on 96x96 samples at <=8 Hz, compare independent high-contrast patches,
// reject ambiguous matches and scene changes. No input automation or map assets.
function terrainFrame(colors){
 if(!colors||colors.length!==192*192)return null;
 const out=new Float32Array(96*96);
 for(let y=0;y<96;y++)for(let x=0;x<96;x++){
  let sum=0;for(let j=0;j<2;j++)for(let i=0;i<2;i++){
   const c=colors[(y*2+j)*192+x*2+i];sum+=((c>>16&255)*.2126+(c>>8&255)*.7152+(c&255)*.0722);
  }out[y*96+x]=sum/4;
 }
 return out;
}
function terrainTranslation(before,after){
 if(!before||!after||before.length!==9216||after.length!==9216)return null;
 const votes=[];
 // Avoid the player marker, perimeter, and four cardinal labels.
 for(const [x,y] of [[27,27],[48,23],[69,27],[23,48],[73,48],[27,69],[48,73],[69,69]]){
  const ref=[];let mean=0;
  for(let j=-4;j<=4;j++)for(let i=-4;i<=4;i++){const v=before[(y+j)*96+x+i];ref.push(v);mean+=v;}
  mean/=81;let energy=0;for(let i=0;i<81;i++){ref[i]-=mean;energy+=ref[i]**2;}
  if(energy<81*64)continue;
  const candidates=[],scores=new Float32Array(289).fill(-1);
  for(let dy=-8;dy<=8;dy++)for(let dx=-8;dx<=8;dx++){
   let s=0,sq=0,dot=0,k=0;
   for(let j=-4;j<=4;j++)for(let i=-4;i<=4;i++){const v=after[(y+j+dy)*96+x+i+dx];s+=v;sq+=v*v;dot+=ref[k++]*v;}
   const e=sq-s*s/81;if(e>81*36){const score=dot/Math.sqrt(energy*e);candidates.push({dx,dy,score});scores[(dy+8)*17+dx+8]=score;}
  }
  candidates.sort((a,b)=>b.score-a.score);const best=candidates[0];if(!best||best.score<.84||Math.abs(best.dx)===8||Math.abs(best.dy)===8)continue;
  const rival=candidates.find(c=>Math.hypot(c.dx-best.dx,c.dy-best.dy)>1.5);
  if(rival&&rival.score>best.score-.07)continue;
  const center=(best.dy+8)*17+best.dx+8;
  function refine(l,c,r){const denom=l-2*c+r;return denom<-.01?Math.max(-.5,Math.min(.5,.5*(l-r)/denom)):0;}
  votes.push({...best,dx:best.dx+refine(scores[center-1],best.score,scores[center+1]),dy:best.dy+refine(scores[center-17],best.score,scores[center+17])});
 }
 let group=[];
 for(const v of votes){const agreeing=votes.filter(w=>Math.hypot(v.dx-w.dx,v.dy-w.dy)<=1);if(agreeing.length>group.length)group=agreeing;}
 if(group.length<4||group.length<votes.length*.67)return null;
 // Subpixel averages prevent a single patch from driving the motion.
 return {dx:group.reduce((s,v)=>s+v.dx,0)/group.length,dy:group.reduce((s,v)=>s+v.dy,0)/group.length,confidence:group.length/8};
}
function terrainPosition(){
 let key=null,frame=null,frameAt=0,totalX=0,totalY=0,pathPixels=0,anchor=null,scale=null,learning=null,baseline=null,seenFix=null;
 let stationaryRef=null,result=null,diagnostics={samples:0,rejected:0,corrections:0,calibrations:0},lastShift=null;
 function reset(){key=frame=anchor=scale=learning=baseline=seenFix=stationaryRef=result=lastShift=null;frameAt=totalX=totalY=pathPixels=0;}
 function sample(colors,aspect,at,context,fix){
  if(!finite(at)||!finite(aspect)||aspect<.5||aspect>2)return null;
  if(context!==key){reset();key=context;}
  if(frame&&at-frameAt<90)return current(at);
  const priorAt=frameAt,priorX=totalX,priorY=totalY,priorPath=pathPixels;
  const image=terrainFrame(colors);if(!image){reset();return null;}
  if(frame){
   // Match a stationary candidate to its fixed image, not a rolling chain
   // of near-zero shifts. This avoids accumulated subpixel noise and allows
   // a genuinely stationary horizontal fix to survive long packet silence.
   let stationaryMatch=null;
   if(stationaryRef&&fix?.at===stationaryRef.fixAt&&at-frameAt<=800){
    const match=terrainTranslation(stationaryRef.image,image);
    if(match&&match.confidence>=.5&&Math.hypot(match.dx,match.dy)<=.5){stationaryMatch={dx:0,dy:0,confidence:match.confidence};stationaryRef.confirmed=true;}
   }
   if(!stationaryMatch)stationaryRef=null;
   const shift=stationaryMatch||(at-frameAt<=450?terrainTranslation(frame,image):null);
   if(!shift){
    diagnostics.rejected++;anchor=scale=learning=baseline=stationaryRef=result=lastShift=null;totalX=totalY=pathPixels=0;
    // A new server observation is required after an interruption or zoom.
    seenFix=fix?.at??seenFix;
   }else{
    totalX-=shift.dx*aspect;totalY-=shift.dy;pathPixels+=Math.hypot(shift.dx*aspect,shift.dy);lastShift=shift;diagnostics.samples++;
   }
  }
  frame=image;frameAt=at;
  if(fix&&[fix.x,fix.y,fix.z,fix.at].every(finite)&&fix.at!==seenFix&&(Math.abs(at-fix.at)<=180||(lastShift&&priorAt<=fix.at&&fix.at<=at))){
   seenFix=fix.at;
   // Register the packet at its actual time instead of the latest frame.
   // Only interpolate when both surrounding frames matched.
   const f=lastShift&&priorAt<=fix.at&&fix.at<=at&&at>priorAt?(fix.at-priorAt)/(at-priorAt):1;
   const pxAt=priorX+(totalX-priorX)*f,pyAt=priorY+(totalY-priorY)*f,pathAt=priorPath+(pathPixels-priorPath)*f;
   if(anchor&&scale){
    const dx=pxAt-anchor.px,dy=pyAt-anchor.py;
    if(Math.hypot(anchor.x+scale.a*dx-scale.b*dy-fix.x,anchor.y+scale.b*dx+scale.a*dy-fix.y)>350){
     scale=learning=baseline=null;diagnostics.corrections++;
    }
   }
   if(baseline){
    const px=pxAt-baseline.px,py=pyAt-baseline.py,wx=fix.x-baseline.x,wy=fix.y-baseline.y,dist=Math.hypot(px,py);
    // Fit a similarity transform (world cm / minimap pixel plus orientation).
    // Require two consistent independent baselines, not a guessed zoom.
    if(dist>=5&&Math.hypot(wx,wy)>=300&&fix.at-baseline.at<=10000){
     const a=(wx*px+wy*py)/(dist*dist),b=(wy*px-wx*py)/(dist*dist),s=Math.hypot(a,b);
     if(s>=5&&s<=350){
      const agrees=t=>t&&Math.hypot(a-t.a,b-t.b)<=.22*Math.hypot(t.a,t.b);
      if(agrees(scale)||agrees(learning)){
       const t=scale||learning;scale={a:(a+t.a)/2,b:(b+t.b)/2};diagnostics.calibrations++;
      }else{scale=null;learning={a,b};}
     }else{scale=learning=null;}
     baseline=null;
    }
   }
   anchor={...fix,px:pxAt,py:pyAt,path:pathAt};
   // Only register a fixed reference when the observation is close to this
   // frame or matched bracket has negligible movement. Never renew after
   // a blind gap or after movement without a fresh position packet.
   const quiet=lastShift&&Math.hypot(lastShift.dx,lastShift.dy)<=.5;
   if(Math.abs(at-fix.at)<=30||!priorAt&&Math.abs(at-fix.at)<=180||quiet)
    stationaryRef={image,fixAt:fix.at,confirmed:Boolean(quiet)};
   if(!baseline||fix.at-baseline.at>10000)baseline=anchor;result=null;
  }
  if(stationaryRef&&anchor&&lastShift&&stationaryRef.fixAt===anchor.at&&stationaryRef.confirmed&&at-anchor.at>=180){
   result={x:anchor.x,y:anchor.y,z:anchor.z,fixAt:anchor.at,at,until:at+750,error:2,stationary:true};
   return result;
  }
  if(!anchor||!lastShift||at-anchor.at>12000){result=null;return null;}
  const dx=totalX-anchor.px,dy=totalY-anchor.py;
  if(!scale){
   result=null;return null;
  }
  const x=anchor.x+scale.a*dx-scale.b*dy,y=anchor.y+scale.b*dx+scale.a*dy;
  const distance=Math.hypot(x-anchor.x,y-anchor.y)/100;
  // Conservative error budget, not a measured accuracy guarantee.
  const travel=Math.max(distance,(pathPixels-anchor.path)*Math.hypot(scale.a,scale.b)/100);
  const error=1+travel*.12+(at-anchor.at)/12000;
  if(error>3||travel>25){result=null;return null;}
  result={x,y,z:anchor.z,fixAt:anchor.at,at,until:Math.min(at+350,anchor.at+12000),error,
   northOffset:norm(Math.atan2(scale.b,scale.a)*180/Math.PI)};
  return result;
 }
 function current(at){return result&&result.until>at?result:null;}
 return {reset,sample,current,orientation:()=>scale?norm(Math.atan2(scale.b,scale.a)*180/Math.PI):null,diagnostics:()=>({...diagnostics,calibrated:!!scale})};
}

function cameraFrameTracker({detect=hybridConeHeading,weakDetect=detect===hybridConeHeading?(c,w,h,a)=>edgeConeHeading(c,w,h,a,true):null}={}){
 let anchor=null,context=null,lastAt=-Infinity,strong=null,weakRun=null;
 function reset(){anchor=null;context=null;lastAt=-Infinity;strong=weakRun=null;}
 function sample(colors,w=192,h=192,aspect=1,at=Date.now(),key=0){
  if(!finite(at))return null;
  if(key!==context){reset();context=key;}
  if(at<=lastAt)return null;lastAt=at;
  const direct=detect(colors,w,h,aspect);
  if(direct&&finite(direct.degrees)&&direct.confidence>=.25){
   // Every usable absolute observation takes precedence. Only a strong
   // geometric pair can establish the short-lived flow reference.
   const profile=direct.confidence>=.5&&finite(direct.width)&&direct.width>=100&&direct.width<=122?
    coneMotionProfile(colors,w,h,aspect):null;
   anchor=profile?{at,degrees:direct.degrees,width:direct.width,aspect,w,h,profile}:null;
   if(profile){strong={at,degrees:direct.degrees,w,h,aspect};weakRun=null;}
   return direct;
  }
  if(anchor&&at-anchor.at<=FLOW_AGE&&anchor.aspect===aspect&&anchor.w===w&&anchor.h===h){
   const profile=coneMotionProfile(colors,w,h,aspect);
   if(profile){
    const left=ridgeMotion(anchor.profile,profile,Math.round(anchor.degrees-anchor.width/2));
    const right=ridgeMotion(anchor.profile,profile,Math.round(anchor.degrees+anchor.width/2));
    if(left&&right&&Math.abs(left.shift-right.shift)<=3)return {degrees:norm(anchor.degrees+(left.shift+right.shift)/2),confidence:Math.min(left.score,right.score)*.65,
     method:"flow",anchorAt:anchor.at,anchorDegrees:anchor.degrees};
   }
  }
  anchor=null;
  // A dim but unambiguous pair can bridge a verified heading for 1.5 s.
  // Cold recovery requires four independent, tightly agreeing stronger pairs.
  // Weak samples never renew the strong anchor or seed optical flow.
  const weak=weakDetect?.(colors,w,h,aspect);
  if(weak&&finite(weak.degrees)&&weak.width>=100&&weak.width<=122&&weak.score>=4&&weak.score<=12){
   const nearStrong=strong&&strong.w===w&&strong.h===h&&strong.aspect===aspect&&at-strong.at<=1500&&Math.abs(delta(strong.degrees,weak.degrees))<=30;
   if(weak.score>=8){
    weakRun=weakRun&&at-weakRun.started<=1000&&at-weakRun.at<=350&&Math.abs(delta(weakRun.degrees,weak.degrees))<=6?
     {...weakRun,at,count:weakRun.count+1}:{at,started:at,degrees:weak.degrees,count:1};
   }else weakRun=null;
   if(nearStrong||weakRun?.count>=4)return {...weak,method:"weak-edges",confidence:.48};
  }else weakRun=null;
  return null;
 }
 return {sample,reset};
}
// A single-slot processor. No stale frame queue, no retry loop inside the
// worker; if the host blocks workers the existing bounded local detector stays available.
function cameraProcessor({create=()=>new Worker("camera-worker.js"),schedule=setTimeout,cancel=clearTimeout}={}){
 let worker=null,disabled=false,pending=null,sequence=0;
 const tracker=cameraFrameTracker();
 const local=(kind,colors,aspect,at,key)=>{if(kind==="locate"){tracker.reset();return locateMinimap(colors,aspect);}return tracker.sample(colors,192,192,aspect,at,key);};
 function stop(){if(worker){worker.onmessage=worker.onerror=null;worker.terminate();worker=null;}}
 function finish(value){if(!pending)return;const p=pending;pending=null;cancel(p.timer);p.resolve(value);}
 function fail(){disabled=true;stop();if(pending){const p=pending;tracker.reset();finish(local(p.kind,p.colors,p.aspect,p.at,p.key));}}
 function process(kind,colors,aspect,at=Date.now(),key=0){
  if(pending)return Promise.resolve(null);
  if(disabled)return Promise.resolve(local(kind,colors,aspect,at,key));
  if(!worker)try{
   worker=create();worker.onmessage=e=>{if(pending&&e.data?.id===pending.id)finish(e.data.result??null);};worker.onerror=fail;
  }catch{disabled=true;return Promise.resolve(local(kind,colors,aspect,at,key));}
  return new Promise(resolve=>{
   const id=++sequence;
   pending={id,kind,colors,aspect,at,key,resolve,timer:schedule(fail,kind==="locate"?3000:250)};
   try{worker.postMessage({id,kind,colors,aspect,at,key});}catch{fail();}
  });
 }
 return {process,close(){stop();finish(null);tracker.reset();}};
}
function cameraTracker(){
 let heading=null,missSince=null,count=0,accepted=0,rejected=0,lastAt=-Infinity,lastCandidate=null,jump=null,verifiedAt=null,verifiedDegrees=null;
 return {reset(){heading=null;missSince=null;count=0;lastAt=-Infinity;lastCandidate=null;jump=null;verifiedAt=verifiedDegrees=null;},sample(h,at,manual=false){
 if(!finite(at)||at<=lastAt)return heading&&heading.until>lastAt?heading:null;
 const elapsed=at-lastAt;if(elapsed>750){count=0;lastCandidate=null;jump=null;}lastAt=at;
 if(h?.method==="flow"){
  // Flow cannot initialize or renew the absolute-heading deadline. Accept it
  // only if its source is the directly verified sample from this same tracker.
  if(heading&&heading.until>at&&verifiedAt===h.anchorAt&&finite(verifiedDegrees)&&finite(h.anchorDegrees)&&
   Math.abs(delta(verifiedDegrees,h.anchorDegrees))<=2&&at-verifiedAt<=FLOW_AGE&&finite(h.degrees)&&h.confidence>=.5&&
   Math.abs(delta(verifiedDegrees,h.degrees))<=FLOW_MAX_TURN){
   heading={degrees:norm(h.degrees),until:heading.until};missSince??=at;return heading;
  }
  h=null;
 }
 if(h&&finite(h.degrees)&&h.confidence>=.25){missSince=null;count=lastCandidate!==null&&Math.abs(delta(lastCandidate,h.degrees))<=45?count+1:1;lastCandidate=h.degrees;accepted++;
 if(manual||count>=3||(heading&&heading.until>at)){
   const valid=heading&&heading.until>at,d=valid?delta(heading.degrees,h.degrees):0;
   // A one-frame icon or effect must not turn the compass backwards. Confirm
   // very large changes on the following sample, while accepting smaller fast pans.
   if(valid&&Math.abs(d)>100&&(!jump||at-jump.at>250||Math.abs(delta(jump.degrees,h.degrees))>40)){jump={degrees:h.degrees,at};return heading;}
   jump=null;verifiedAt=at;verifiedDegrees=h.degrees;
   const alpha=1-Math.exp(-Math.min(150,Math.max(16,elapsed))/(Math.abs(d)>20?8:18));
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
  if(!validMinimapRegion(roi)){candidate=null;return null;}
  // Centers and size must agree in normalized client units across separate frames.
  if(candidate&&roi.every((v,i)=>Math.abs(v-candidate[i])<=Math.max(5,candidate[i<2?i+2:i]*.12))){region=roi.slice();candidate=null;return region;}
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
// Discovery frames are intentionally bounded; dimensions are independent of
// physical client aspect. Legacy 480×270 replay frames remain supported.
function discoveryDimensions(colors){
 if(colors?.length===1152*648)return [1152,648];
 if(colors?.length===768*432)return [768,432];
 if(colors?.length===480*270)return [480,270];
 return null;
}
// A previously discovered center must still contain a compact light marker.
 // This is intentionally only required for automatically discovered regions.
function centerMarkerPresent(colors){
 if(colors?.length!==192*192)return false;
 let hits=0,near=0;
 for(let y=87;y<=104;y++)for(let x=87;x<=104;x++){
  const c=colors[y*192+x],r=c>>16&255,g=c>>8&255,b=c&255;
  if(Math.min(r,g,b)>170&&Math.max(r,g,b)-Math.min(r,g,b)<65){hits++;if(Math.hypot(x-95.5,y-95.5)<=7)near++;}
 }
 return near>=2&&hits<300;
}
function validMinimapRegion(roi){
 return Array.isArray(roi)&&roi.length===4&&roi.every(Number.isInteger)&&roi[0]>=0&&roi[1]>=0&&roi[2]>=12&&roi[3]>=12&&roi[2]<=800&&roi[3]<=800&&roi[0]+roi[2]<=1000&&roi[1]+roi[3]<=1000;
}
// Drag from the actual player marker to the minimap rim. Use physical aspect,
// not the stretched preview's CSS dimensions, to create a centered square.
function regionFromCenter(center,edge,aspect){
 if(!Array.isArray(center)||!Array.isArray(edge)||center.length!==2||edge.length!==2||![...center,...edge,aspect].every(finite)||aspect<=0||[...center,...edge].some(v=>v<0||v>1000))return null;
 const [x,y]=center;
 const r=Math.min(Math.hypot((edge[0]-x)*aspect,edge[1]-y),x*aspect,(1000-x)*aspect,y,1000-y,400,400*aspect);
 const rx=r/aspect;
 const roi=[Math.round(x-rx),Math.round(y-r),Math.round(2*rx),Math.round(2*r)];
 return validMinimapRegion(roi)?roi:null;
}
// Sparse contrast masks measured from the user's HUD references. No artwork,
// names, terrain or screenshots are retained. All coordinates scale together.
const HUD_MASKS={
 star:[27,32,["---------","-+++++++-","-+++.+++-","-+.---.+-","-++---++-","-++.+.++-","-+++++++-","-+.---.+-","---------"]],
 filter:[27,25,["-----...-","-.......-","--+++++--","--.+++.--","---.+.---","----+----","----.----","----.----","---------"]],
 map:[30,35,["------.--","-----+.+-","-++-..-+.", ".++.-+++-","-+....+.-","-.-++-.--","-...+.---","-+++-+++-","-...-...-"]],
 swap:[27,25,["---------","--.------","-.+....--","--+.....-","---------","-.....+--","--.++++.-","------.--","---------"]]
};
function locateHudAnchors(colors,w,h,aspect){
 const ratio=w/(h*aspect),gray=new Uint8Array(w*h);
 for(let i=0;i<gray.length;i++){const c=colors[i];gray[i]=(77*(c>>16&255)+150*(c>>8&255)+29*(c&255))>>8;}
 const scales=[.20,.25,.31,.39,.49,.61,.76,.95,1.19,1.49,1.86].filter(s=>s*35<=h*.18);
 const matches=[];
 for(const s of scales){
  const patterns={};
  for(const [key,[mw,mh,rows]] of Object.entries(HUD_MASKS)){
   const pos=[],neg=[];
   for(let j=0;j<9;j++)for(let i=0;i<9;i++){
    const off=Math.round((j-4)*mh*s/9)*w+Math.round((i-4)*mw*s*ratio/9);
    if(rows[j][i]==="+")pos.push(off);else if(rows[j][i]==="-")neg.push(off);
   }
   patterns[key]={pos,neg};
  }
  const score=(k,x,y,threshold=35)=>{
   const p=patterns[k],at=y*w+x;
   if(x<Math.ceil(s*18*ratio)||x>=w-Math.ceil(s*18*ratio)||y<Math.ceil(s*19)||y>=h-Math.ceil(s*19))return -1;
   // Reject most terrain cheaply before scoring the complete contrast mask.
   if(gray[at+p.pos[0]]<95||gray[at+p.pos[p.pos.length-1]]<95)return -1;
   let a=0,b=0;for(const d of p.pos)a+=gray[at+d];a/=p.pos.length;
   if(a<120)return -1;
   for(const d of p.neg)b+=gray[at+d];b/=p.neg.length;
   return a-b>=threshold?a-b:-1;
  };
  const bestNear=(k,x,y,rx,ry,t)=>{
   let best=null;
   for(let py=Math.max(0,Math.round(y-ry));py<=Math.min(h-1,y+ry);py++)
   for(let px=Math.max(0,Math.round(x-rx));px<=Math.min(w-1,x+rx);px++){
    const v=score(k,px,py,t);if(v>=0&&(!best||v>best.v))best={x:px,y:py,v};
   }return best;
  };
  const step=Math.max(1,Math.floor(s*2)),edge=Math.ceil(s*20),stars=[];
  for(let y=edge;y<h-edge-48*s;y+=step)for(let x=edge;x<w-edge-90*s*ratio;x+=step){
   const v=score("star",x,y,45);if(v<0)continue;
   const filter=bestNear("filter",x,y+54*s,4*s*ratio+1,6*s+1,32);if(!filter)continue;
   if(Math.abs(filter.x-x)>5*s*ratio+1)continue;
   const quality=v+filter.v;
   if(stars.some(p=>Math.hypot(p.x-x,p.y-y)<s*10&&p.quality>=quality))continue;
   stars.push({x,y,quality});
   stars.sort((a,b)=>b.quality-a.quality);if(stars.length>12)stars.length=12;
  }
  for(const star of stars){
   const mapY=star.y-53*s;
   const left=Math.max(0,Math.round(star.x+25*s*ratio)),maps=[];
   for(let y=Math.max(edge,Math.round(mapY-8*s-1));y<=Math.min(h-edge,mapY+8*s+1);y++)
   for(let x=Math.round(left+90*s*ratio);x<Math.min(w-edge,left+800*s*ratio);x+=step){
    const v=score("map",x,y,40);if(v<0)continue;
    if(maps.some(p=>Math.hypot(p.x-x,p.y-y)<s*12&&p.v>=v))continue;
    maps.push({x,y,v});maps.sort((a,b)=>b.v-a.v);if(maps.length>8)maps.length=8;
   }
   for(const map of maps){
    const right=map.x+20*s*ratio,top=map.y+21*s;
    if(right>=w||top<0)continue;
    let swap=null;
    for(let y=Math.round(top+95*s);y<Math.min(h-edge,top+850*s);y++){
     const p=bestNear("swap",map.x,y,4*s*ratio+1,0,25);
     if(p&&(!swap||p.v>swap.v))swap=p;
    }
    if(!swap)continue;
    const bottom=swap.y+16*s,ww=right-left,hh=bottom-top;
    if(bottom>h||ww<40||hh<35||ww/(hh*ratio)<.45||ww/(hh*ratio)>2.4)continue;
    const roi=[Math.round(left*1000/w),Math.round(top*1000/h),Math.round(ww*1000/w),Math.round(hh*1000/h)];
    if(!validMinimapRegion(roi))continue;
    // The player marker is centered in the map terrain, independent of cone colour.
    const cx=Math.round((left+right)/2),cy=Math.round((top+bottom)/2);
    let pale=0;
    for(let y=Math.max(0,cy-Math.ceil(hh*.045));y<=Math.min(h-1,cy+Math.ceil(hh*.045));y++)
    for(let x=Math.max(0,cx-Math.ceil(ww*.045));x<=Math.min(w-1,cx+Math.ceil(ww*.045));x++){const c=colors[y*w+x],r=c>>16&255,g=c>>8&255,b=c&255;if(Math.min(r,g,b)>146&&Math.max(r,g,b)-Math.min(r,g,b)<65)pale++;}
    if(pale<2)continue;
    matches.push({roi,quality:star.quality+map.v+swap.v+Math.min(20,pale)});
   }
  }
 }
 matches.sort((a,b)=>b.quality-a.quality);
 const best=matches[0];
 if(!best||matches.some(m=>m.quality>best.quality-18&&Math.hypot(m.roi[0]+m.roi[2]/2-best.roi[0]-best.roi[2]/2,m.roi[1]+m.roi[3]/2-best.roi[1]-best.roi[3]/2)>25))return null;
 return best.roi;
}

function locateMinimap(colors,aspect,center=null,skipAnchors=false){
 const dims=discoveryDimensions(colors);if(!dims||!finite(aspect)||aspect<.5||aspect>4)return null;
 const [w,h]=dims,scale=h/270, ratio=w/(h*aspect), pixel=(x,y)=>colors[y*w+x]||0;
 if(!center&&!skipAnchors){const anchored=locateHudAnchors(colors,w,h,aspect);if(anchored)return anchored;}
 // Full-resolution anchors are only searched on discovery. Keep the legacy
 // cone fallback at its former capture size to bound work on nonmatching HUDs.
 if(w===1152&&!center){const reduced=new Uint32Array(768*432);for(let y=0;y<432;y++)for(let x=0;x<768;x++)reduced[y*768+x]=colors[Math.floor(y*1.5)*w+Math.floor(x*1.5)];return locateMinimap(reduced,aspect,null,true);}
 if(center&&(!Array.isArray(center)||center.length!==2||!center.every(v=>finite(v)&&v>=0&&v<=1000)))return null;
 const anchors=new Map(),candidates=[],patch=new Uint32Array(48*48),image=new Uint32Array(96*96);
 const pale=c=>{const r=c>>16&255,g=c>>8&255,b=c&255;return Math.min(r,g,b)>185&&Math.max(r,g,b)-Math.min(r,g,b)<55;};
 // Compact isolated pale marker candidates, not a fixed screen corner. The
 // local cursor hint narrows the search but may be several pixels off.
 const hint=center&&[center[0]*w/1000,center[1]*h/1000], reach=Math.ceil(12*scale);
 const step=Math.max(1,Math.round(scale)), half=Math.max(2,Math.round(2*scale));
 for(let y=Math.max(half,hint?Math.floor(hint[1]-reach):half);y<Math.min(h-half,hint?hint[1]+reach+1:h-half);y+=step)
 for(let x=Math.max(half,hint?Math.floor(hint[0]-reach):half);x<Math.min(w-half,hint?hint[0]+reach+1:w-half);x+=step){
  if(!pale(pixel(x,y)))continue;
  let n=0,sx=0,sy=0;
  for(let dy=-half;dy<=half;dy++)for(let dx=-half;dx<=half;dx++)if(pale(pixel(x+dx,y+dy))){n++;sx+=x+dx;sy+=y+dy;}
  if(n<2||n>(2*half+1)**2*.86)continue;
  const cx=Math.round(sx/n),cy=Math.round(sy/n);
  const rank=hint?Math.hypot((cx-hint[0])/ratio,cy-hint[1]):Math.abs(n/(scale*scale)-9);
  const key=Math.floor(cx/(4*scale))+":"+Math.floor(cy/(4*scale));
  if(!anchors.has(key)||rank<anchors.get(key).rank)anchors.set(key,{x:cx,y:cy,rank});
 }
 const ranked=[...anchors.values()].sort((a,b)=>a.rank-b.rank);
 const shortlist=[];
 for(const a of ranked){if(shortlist.some(b=>Math.hypot((a.x-b.x)/ratio,a.y-b.y)<5*scale))continue;shortlist.push(a);if(shortlist.length>=48)break;}
 // If the user pointed at the marker, accept the explicit center as a
 // candidate even when the marker itself is dim or partially obscured.
 if(hint&&!shortlist.some(a=>Math.hypot(a.x-hint[0],a.y-hint[1])<2))shortlist.unshift({x:Math.round(hint[0]),y:Math.round(hint[1]),rank:0});
 const radii=[8,11,15,20,26,34,44,57,73,94,115].map(r=>Math.round(r*scale));
 function scan(list,geometric){
  const n=geometric?96:48,buffer=geometric?image:patch;
  for(const {x,y} of list)for(const radius of radii){
   const rx=Math.round(radius*ratio);if(rx<3||x-rx<0||x+rx>=w||y-radius<0||y+radius>=h)continue;
   const roi=[Math.round((x-rx)*1000/w),Math.round((y-radius)*1000/h),Math.round(rx*2000/w),Math.round(radius*2000/h)];
   if(!validMinimapRegion(roi))continue;
   for(let j=0;j<n;j++)for(let i=0;i<n;i++)buffer[j*n+i]=pixel(Math.round(x+(i/(n-1)*2-1)*rx),Math.round(y+(j/(n-1)*2-1)*radius));
   const heading=geometric?(edgeConeHeading(buffer,n,n)||filledConeHeading(buffer,n,n)):coneHeading(buffer,n,n);
   if(!heading||heading.confidence<(geometric?.5:.55))continue;
   // Give preference to candidates whose visible cone extends over multiple
   // radial bands, rather than a small gold icon close to the player marker.
   let bands=0;
   if(!geometric){
    for(const f of [.22,.38,.56,.72]){
     let hits=0;for(const off of [-20,-10,0,10,20]){const a=(heading.degrees+off)*Math.PI/180,c=pixel(Math.round(x+Math.sin(a)*rx*f),Math.round(y-Math.cos(a)*radius*f)),r=c>>16&255,g=c>>8&255,b=c&255;if(r>150&&g>125&&r-b>22&&g-b>12)hits++;}
     if(hits>=3)bands++;
    }
    if(bands<2)continue;
   }
   const score=heading.confidence+(geometric?0:bands*.055)+(hint?Math.max(0,.12-Math.hypot(x-hint[0],y-hint[1])/(reach*8)):0);
   candidates.push({x,y,radius,roi,score});
  }
 }
 scan(shortlist,false);
 if(!candidates.length)scan(shortlist.slice(0,16),true);
 candidates.sort((a,b)=>b.score-a.score||b.radius-a.radius);
 const best=candidates[0];if(!best)return null;
 // Reject competing locations, but not different scale hypotheses around
 // the same marker. Require the caller to confirm on a second fresh frame.
 if(candidates.some(c=>Math.hypot((c.x-best.x)/ratio,c.y-best.y)>Math.max(7*scale,best.radius*.25)&&c.score>best.score-.12))return null;
 return best.roi;
}
function locateMinimapAt(colors,aspect,center){return locateMinimap(colors,aspect,center);}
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
 let opened=false,ready=false,latest=null,last="",busy=false,queued=false;
 let retryTimer=null,expiryTimer=null,readyTimer=null,delay=250,recreate=false;
 function clearRetry(){if(retryTimer!==null){cancel(retryTimer);retryTimer=null;}}
 function clearReady(){if(readyTimer!==null){cancel(readyTimer);readyTimer=null;}}
 function watchReady(){if(opened&&!ready&&readyTimer===null)readyTimer=schedule(()=>{readyTimer=null;if(opened&&!ready){recreate=true;void flush();}},7000);}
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
    if(recreate&&opened&&!ready){
     // Native close only hides a cached WebView; it does not reload its page.
     if(a2.widgets.recover)await a2.widgets.recover(name);else await a2.widgets.close(name);
     opened=false;last="";recreate=false;
    }
    if(!opened){await a2.widgets.open(name,{width:NAV_WIDTH,height:NAV_HEIGHT});opened=true;last="";}
    // Opening may overlap teleport, collection, expiry or game shutdown.
    if(latest!==p||p.until<=clock()){queued=true;continue;}
    // The native host caches the last payload for widget hello. Sending must
    // never depend on an initial ready event (cached windows do not emit it again).
    const signature=JSON.stringify(p);if(signature!==last){await a2.widgets.send(name,{navigation:p,navigationProbe:!ready});last=signature;}
   }while(queued);
   delay=250;
  }catch{last="";failed=true;}finally{
   busy=false;
   if(failed)retry();
   else{expiry();watchReady();}
  }
 }
 return {update(p){latest=p;if(!p||p.until<=clock()){clearRetry();clearExpiry();}void flush();},ready(){if(ready)return;ready=true;recreate=false;clearReady();clearRetry();void flush();},active:()=>opened};
}
// Bearing-guided screen-space navigation, not a reconstructed 3D world point.
function floatingPosition(angle,distance,width,height,cardWidth,cardHeight){
 const cx=width/2,cy=height/2,rx=Math.max(0,(width-cardWidth)/2-5),ry=Math.max(0,(height-cardHeight)/2-5);
 const a=norm(angle)*Math.PI/180,dx=Math.sin(a),dy=-Math.cos(a);
 const limit=Math.min(Math.abs(dx)>1e-6?rx/Math.abs(dx):Infinity,Math.abs(dy)>1e-6?ry/Math.abs(dy):Infinity);
 // Keep a small clearance around the center, then travel progressively
 // toward the edge as horizontal distance rises. No viewport-dependent 25% floor.
 const clearance=Math.min(limit,Math.max(24,Math.min(cardWidth,cardHeight)*.5));
 const reach=clearance+(limit-clearance)*(1-Math.exp(-Math.max(0,distance)/45));
 return {x:cx-cardWidth/2+dx*reach,y:cy-cardHeight/2+dy*reach};
}
// Keep visual state separate from positioning and heading confidence.
function presentation(g,preview=false){
 const vertical=finite(g.height)&&Math.abs(g.height)>=3;
 const nearby=(g.close||g.distance<2)&&finite(g.height)&&!vertical;
 return {
  state:g.paused?"paused":g.stale?"stale":(g.close||g.verticalOnly)?(vertical?(g.height>0?"above":"below"):nearby?"nearby":"paused"):nearby?"nearby":"tracking",
  status:g.stale?"LAST KNOWN":nearby?"NEARBY":"",
  distance:String(Math.round(g.distance)),
  elevation:!finite(g.height)?"Elevation unknown":vertical?(g.height>0?"↑ ":"↓ ")+Math.round(Math.abs(g.height))+" m "+(g.height>0?"above":"below"):"Same level",
  elevationKind:!finite(g.height)?"unknown":vertical?(g.height>0?"above":"below"):"level",
  mode:(preview?"TEST · ":"")+(g.mode==="North up"?"North up · N ↑":g.mode)
 };
}
// Keep ordinary camera-relative navigation completely frameless and uncluttered.
function markerNotice(g,preview=false){
 const reference=g.paused?"Direction paused":g.mode==="North up"?"North up · N ↑":g.mode==="Character relative"?"Character relative":g.mode==="Travel relative"?"Travel relative":g.stale&&g.mode==="Camera relative"?"camera":"";
 const fallback=[g.stale?"Last known":g.estimated?"Estimated position":"",reference].filter(Boolean).join(" · ");
 return preview?["Test",fallback].filter(Boolean).join(" · "):fallback;
}
function mount(a2){
 document.body.replaceChildren();document.documentElement.style.background="transparent";document.body.style.cssText="margin:0;background:transparent;overflow:hidden;pointer-events:none;";
 const style=document.createElement("style");style.textContent=`
 .cube-nav,.cube-nav *{box-sizing:border-box}
 .cube-nav{position:absolute;left:0;top:0;width:min(${MARKER_WIDTH}px,calc(100vw - 10px));height:min(${MARKER_HEIGHT}px,calc(100vh - 10px));will-change:transform;display:grid;grid-template-rows:66px 20px 16px;justify-items:center;align-items:center;gap:0;padding:5px 4px;color:#fff;font-family:"Segoe UI",sans-serif;pointer-events:none;background:transparent;border:0}
 .cube-nav__arrow{width:min(64px,100%);height:min(64px,100%);transform-origin:50% 50%;will-change:transform;--sticker:#ff8cae;--shadow:#d34d80;--ink:#4a243c}
 .cube-nav__arrow svg{display:block;width:100%;height:100%;overflow:visible;filter:drop-shadow(0 2px 2px #190e20a0)}
 .cube-nav__shadow{fill:var(--shadow);stroke:var(--shadow);stroke-width:5;stroke-linejoin:round}
 .cube-nav__outline{fill:var(--sticker);stroke:var(--ink);stroke-width:7;stroke-linejoin:round}
 .cube-nav__rim{fill:var(--sticker);stroke:#fff8f3;stroke-width:3;stroke-linejoin:round}
 .cube-nav__stripe{fill:url(#cube-sticker-stripe)}
 .cube-nav__stitch{fill:none;stroke:#fff8f3;stroke-width:1.3;stroke-linejoin:round;stroke-linecap:round;stroke-dasharray:2.6 2.6;opacity:.9}
 .cube-nav__shadow,.cube-nav__outline,.cube-nav__rim{transition:fill .16s ease,stroke .16s ease}
 .cube-nav__symbol{display:none}
 .cube-nav[data-state=above] .cube-nav__arrow,.cube-nav[data-state=below] .cube-nav__arrow{--sticker:#c4acf5;--shadow:#896ac9;--ink:#443268}
 .cube-nav[data-state=nearby] .cube-nav__arrow{--sticker:#9aebcf;--shadow:#46a98a;--ink:#204d42}
 .cube-nav[data-state=nearby] .cube-nav__direction,.cube-nav[data-state=paused] .cube-nav__direction{display:none}
 .cube-nav[data-state=nearby] .cube-nav__nearby,.cube-nav[data-state=paused] .cube-nav__paused{display:inline}
 .cube-nav[data-state=paused] .cube-nav__arrow,.cube-nav[data-state=stale] .cube-nav__arrow{--sticker:#ffd6a1;--shadow:#d09069;--ink:#61402f}
 .cube-nav__elevation,.cube-nav__notice{text-align:center;white-space:nowrap;font-variant-numeric:tabular-nums;-webkit-text-stroke:2px #24182b;paint-order:stroke fill;text-shadow:0 1px 3px #070b18,0 0 1px #fff4;transition:color .16s ease}
 .cube-nav__elevation{font-size:14px;line-height:20px;font-weight:750;color:#fff7ec}
 .cube-nav__elevation[data-kind=above]{color:#b3ffdf}
 .cube-nav__elevation[data-kind=below]{color:#c4e3ff}
 .cube-nav__elevation[data-kind=unknown]{color:#ffe0b7;font-size:11px}
 .cube-nav__notice{font-size:10px;font-weight:700;line-height:15px;color:#fff7ec;max-width:100%;overflow:hidden;text-overflow:ellipsis}
 .cube-nav__notice:empty{visibility:hidden}
 .cube-nav[data-state=nearby] .cube-nav__notice{color:#b8f7df}
 .cube-nav[data-state=paused] .cube-nav__notice{color:#ffe0c6}
 @media(prefers-reduced-motion:reduce){.cube-nav__shadow,.cube-nav__outline,.cube-nav__rim,.cube-nav__elevation,.cube-nav__notice{transition:none}}
 @media(max-width:160px),(max-height:110px){.cube-nav{grid-template-rows:54px 20px 15px;padding:4px 4px}.cube-nav__arrow{width:52px;height:52px}.cube-nav__elevation{font-size:12px;line-height:16px}.cube-nav__notice{font-size:9px;line-height:13px}}
 `;
 document.head.append(style);
 const make=(tag,cls,parent)=>{const el=document.createElement(tag);el.className="cube-nav"+(cls?"__"+cls:"");parent.append(el);return el;};
 const card=make("div","",document.body),arrow=make("div","arrow",card);
 // A self-contained sticker, pointing north at zero rotation. No card, image
 // fetch, animation timer or additional detection work.
 arrow.innerHTML=`<svg viewBox="0 0 64 64" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
 <defs>
  <path id="cube-sticker-arrow" d="M32 7 L55 29 Q56 31 53 31 H43 V53 Q43 55 41 55 H23 Q21 55 21 53 V31 H11 Q8 31 9 29 Z"/>
  <path id="cube-sticker-diamond" d="M32 10 L53 31 Q54 32 53 33 L32 54 L11 33 Q10 32 11 31 Z"/>
  <pattern id="cube-sticker-stripe" patternUnits="userSpaceOnUse" width="11" height="11" patternTransform="rotate(40)"><path d="M0 0 V11" stroke="#fff5ed" stroke-opacity=".34" stroke-width="5"/></pattern>
 </defs>
 <g class="cube-nav__direction">
  <use href="#cube-sticker-arrow" class="cube-nav__shadow" transform="translate(0 3)"/>
  <use href="#cube-sticker-arrow" class="cube-nav__outline"/>
  <use href="#cube-sticker-arrow" class="cube-nav__rim"/>
  <use href="#cube-sticker-arrow" class="cube-nav__stripe"/>
  <path class="cube-nav__stitch" d="M32 14 L46 26 H38 V49 H26 V26 H18 Z"/>
 </g>
 <g class="cube-nav__symbol cube-nav__nearby">
  <use href="#cube-sticker-diamond" class="cube-nav__shadow" transform="translate(0 3)"/>
  <use href="#cube-sticker-diamond" class="cube-nav__outline"/>
  <use href="#cube-sticker-diamond" class="cube-nav__rim"/>
  <use href="#cube-sticker-diamond" class="cube-nav__stripe"/>
  <path d="M23 32 L29 38 L41 25" fill="none" stroke="#204d42" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
 </g>
 <g class="cube-nav__symbol cube-nav__paused">
  <use href="#cube-sticker-diamond" class="cube-nav__shadow" transform="translate(0 3)"/>
  <use href="#cube-sticker-diamond" class="cube-nav__outline"/>
  <use href="#cube-sticker-diamond" class="cube-nav__rim"/>
  <use href="#cube-sticker-diamond" class="cube-nav__stripe"/>
  <path d="M26 25 Q26 19 33 19 Q40 19 40 25 Q40 28 35 31 Q32 33 32 36 M32 43 H32.1" fill="none" stroke="#61402f" stroke-width="4" stroke-linecap="round"/>
 </g>
 </svg>`;
 const height=make("div","elevation",card),notice=make("div","notice",card);
 card.hidden=true;card.style.display="none";
 let p=null,frame=0,angle=null,orbitDistance=null,previous=0,mode=null;
 let viewport={width:window.innerWidth,height:window.innerHeight};
 let fitTimer=0,fitPending=false;
 function clearFit(){clearTimeout(fitTimer);fitTimer=0;}
 function fit(){
  if(disposed||fitPending||fitTimer||!p||p.until<=Date.now())return;
  fitPending=true;
  // Native side reads only the foreground game client bounds, never captures pixels.
  void a2.widget.post({action:"cube-navigation-fit"}).catch(()=>{}).finally(()=>{
   fitPending=false;
   if(!disposed&&p&&p.until>Date.now())fitTimer=setTimeout(()=>{fitTimer=0;fit();},750);
  });
 }
 let close=false,verticalOnly=false,renderPosition=null;
 function locate(elapsed=0,snap=false){
  const w=viewport.width,h=viewport.height,cw=Math.min(MARKER_WIDTH,Math.max(0,w-10)),ch=Math.min(MARKER_HEIGHT,Math.max(0,h-10));
  const pos=(close||verticalOnly)?{x:(w-cw)/2,y:Math.max(0,h*.58-ch/2)}:mode!=="Camera relative"||p?.positionOld||p?.uncertain||(finite(p?.freshUntil)&&p.freshUntil<=Date.now())?{x:(w-cw)/2,y:Math.max(0,h*.78-ch/2)}:floatingPosition(angle,orbitDistance,w,h,cw,ch);
  pos.x=Math.max(5,Math.min(w-cw-5,pos.x));pos.y=Math.max(5,Math.min(h-ch-5,pos.y));
  const rate=1-Math.exp(-elapsed/65);
  if(!renderPosition||snap)renderPosition={...pos};else{
   renderPosition.x+=(pos.x-renderPosition.x)*rate;renderPosition.y+=(pos.y-renderPosition.y)*rate;
  }
  // Clamp after a viewport resize, even while easing between guidance modes.
  renderPosition.x=Math.max(5,Math.min(w-cw-5,renderPosition.x));
  renderPosition.y=Math.max(5,Math.min(h-ch-5,renderPosition.y));
  card.style.transform="translate3d("+renderPosition.x.toFixed(2)+"px,"+renderPosition.y.toFixed(2)+"px,0)";
  return Math.hypot(renderPosition.x-pos.x,renderPosition.y-pos.y);
 }
 function stop(){cancelAnimationFrame(frame);frame=0;angle=orbitDistance=renderPosition=null;clearFit();card.style.display="none";}
 function paint(t){frame=0;if(!p){stop();return;}const now=Date.now(),q=!p.positionOld&&(!finite(p.freshUntil)||p.freshUntil>now)?p.projection:null,dt=q?Math.max(0,Math.min(now,q.until)-q.at):0;
 const g=guidance({...p,east:p.east+(q?.east||0)*dt,north:p.north+(q?.north||0)*dt,height:finite(p.height)?p.height+(q?.height||0)*dt:null},p.heading,now);
 if(!g){stop();return;}if(mode!==g.mode||close!==g.close||verticalOnly!==Boolean(g.verticalOnly)){mode=g.mode;close=g.close;verticalOnly=Boolean(g.verticalOnly);angle=orbitDistance=null;}card.style.display="grid";card.hidden=false;
 const elapsed=Math.min(50,Math.max(0,t-previous));previous=t;
 const turn=angle===null?0:Math.abs(delta(norm(angle),g.angle));
 angle=angle===null?g.angle:angle+delta(norm(angle),g.angle)*(1-Math.exp(-elapsed/(turn>25?8:18)));arrow.style.transform="rotate("+(g.paused||(g.close&&(!finite(g.height)||Math.abs(g.height)<3))?0:angle)+"deg)";
 orbitDistance=orbitDistance===null?g.distance:orbitDistance+(g.distance-orbitDistance)*(1-Math.exp(-elapsed/45));
 const positionError=locate(elapsed,document.hidden);
 const ui=presentation(g,p.preview);
 if(card.dataset.state!==ui.state)card.dataset.state=ui.state;
 const note=g.v4&&g.paused?(g.stale?"Last known · ":"Finding path · ")+ui.distance+" m":g.v4&&(g.close||g.verticalOnly)?(finite(g.height)&&Math.abs(g.height)>=3?"Check level · ":"Almost there · ")+ui.distance+" m":g.v4?ui.distance+" m"+(finite(g.height)&&Math.abs(g.height)>=3?" horizontal":"")+(g.estimated?" · est.":""):g.close?(finite(g.height)&&Math.abs(g.height)>=3?"A little "+(g.height>0?"higher":"lower"):finite(g.height)?"Nearby":"Same area"):markerNotice(g,p.preview);
 if(notice.textContent!==note)notice.textContent=note;
 if(height.textContent!==ui.elevation)height.textContent=ui.elevation;
 if(height.dataset.kind!==ui.elevationKind)height.dataset.kind=ui.elevationKind;
 // No redraw loop once interpolation settles; wake for expiry or heading changes.
 if(!document.hidden&&(Math.abs(delta(norm(angle),g.angle))>.2||Math.abs(orbitDistance-g.distance)>.15||positionError>.5||(q&&now<q.until)))frame=requestAnimationFrame(paint);
 else{angle=g.angle;orbitDistance=g.distance;arrow.style.transform="rotate("+(g.paused||(g.close&&(!finite(g.height)||Math.abs(g.height)<3))?0:angle)+"deg)";locate(0,true);const expiry=Math.min(p.until,p.freshUntil>now?p.freshUntil:Infinity,p.heightUntil>now?p.heightUntil:Infinity,p.heading?.camera?.until>now?p.heading.camera.until:Infinity,p.heading?.character?.until>now?p.heading.character.until:Infinity,p.heading?.travel?.until>now?p.heading.travel.until:Infinity);timer=setTimeout(wake,Math.max(20,expiry-now+5));}
 }
 let timer=0,disposed=false;function wake(){clearTimeout(timer);if(!disposed&&!frame){paint(performance.now());}}
 a2.on("widget",d=>{if(disposed)return;if(d?.navigationProbe)void a2.widget.post({ready:true}).catch(()=>{});p=d?.navigation||null;if(!p){clearTimeout(timer);stop();}else{fit();wake();}});
 window.addEventListener("resize",()=>{viewport={width:window.innerWidth,height:window.innerHeight};if(p)wake();});
 document.addEventListener("visibilitychange",()=>{if(document.hidden){cancelAnimationFrame(frame);frame=0;if(p)wake();}else if(p){fit();wake();}});
 window.addEventListener("pagehide",()=>{disposed=true;p=null;clearTimeout(timer);stop();},{once:true});
 void a2.ready().then(async()=>{if(a2.widget.areas)await a2.widget.areas([]).catch(()=>{});else if(a2.widget.area)await a2.widget.area({x:0,y:0,width:1,height:1}).catch(()=>{});await a2.widget.post({ready:true});}).catch(()=>{});
}
root.DirectionNavigation={cubeRingTracker,cubeTargetTracker,captureDelay,unpackMinimap,terrainPosition,terrainTranslation,terrainFrame,guidance,presentation,markerNotice,floatingPosition,pose,controller,mount,norm,delta,proximityCue,targetSelector,coneHeading,edgeConeHeading,filledConeHeading,stepConeHeading,hybridConeHeading,cameraFrameTracker,cameraProcessor,locateHudAnchors,locateMinimap,locateMinimapAt,discoveryDimensions,centerMarkerPresent,validMinimapRegion,regionFromCenter,cameraTracker,minimapCalibration,radarZoom,mergeDiscoveries};if(typeof module!=="undefined")module.exports=root.DirectionNavigation;
})(globalThis);





