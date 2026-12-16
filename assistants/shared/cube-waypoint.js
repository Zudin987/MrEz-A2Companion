/* Camera-relative waypoint projection and reusable, click-through marker renderer.
 * Camera samples are trusted host data only; do not substitute travel heading.
 * All target and camera offsets are metres in east/north/up coordinates.
 */
(function(root){
"use strict";
function project(target,camera,viewport,now=Date.now()){
 const f=Number.isFinite;
 if(!target||!camera||!viewport||!f(now)||!f(target.until)||target.until<=now||!f(camera.at)||camera.at>now+50||now-camera.at>250||camera.verified!==true)return null;
 const {east,north,height}=target,{yaw,pitch,verticalFov,offsetEast,offsetNorth,offsetUp}=camera,{width:w,height:h}=viewport;
 if(![east,north,height,yaw,pitch,verticalFov,offsetEast,offsetNorth,offsetUp,w,h].every(f)||Math.abs(pitch)>90||verticalFov<10||verticalFov>150||w<240||h<160||w>16384||h>16384)return null;
 const r=Math.PI/180,a=yaw*r,b=pitch*r,sa=Math.sin(a),ca=Math.cos(a),sb=Math.sin(b),cb=Math.cos(b);
 const e=east-offsetEast,n=north-offsetNorth,u=height-offsetUp;
 const x=e*ca-n*sa,y=-e*sa*sb-n*ca*sb+u*cb,z=e*sa*cb+n*ca*cb+u*sb;
 const cx=w/2,cy=h/2,focal=cy/Math.tan(verticalFov*r/2),mx=Math.min(62,w*.23),my=Math.min(58,h*.28),bx=cx-mx,by=cy-my;
 const sx=z>.001?x*focal/z:Infinity,sy=z>.001?-y*focal/z:Infinity;
 let px,py,mode,angle=0;
 if(z>.001&&Math.abs(sx)<=bx&&Math.abs(sy)<=by){px=cx+sx;py=cy+sy;mode="marker";}
 else{
  let dx=x,dy=-y;
  if(Math.hypot(dx,dy)<.001){dx=0;dy=1;}
  const scale=1/Math.max(Math.abs(dx)/bx,Math.abs(dy)/by);
  px=cx+dx*scale;py=cy+dy*scale;angle=Math.atan2(dy,dx)*180/Math.PI;mode="edge";
 }
 return {x:px,y:py,angle,mode,distance:Math.hypot(east,north,height),height,glow:Math.max(.15,Math.min(.75,1-Math.hypot(east,north,height)/65))};
}
function renderer(container){
 const doc=container.ownerDocument;
 const node=doc.createElement("div");
 node.style.cssText="position:absolute;left:0;top:0;width:0;height:0;pointer-events:none;color:#d9fff7;font:600 12px Segoe UI,sans-serif;text-shadow:0 1px 4px #001c19;will-change:transform;display:none;z-index:2";
 node.innerHTML='<div data-glyph style="position:absolute;left:-20px;top:-20px;width:40px;height:40px"><svg viewBox="0 0 40 40" width="40" height="40" aria-hidden="true"><path data-marker d="M20 4 36 20 20 36 4 20Z M14 17 20 14 26 17 26 24 20 27 14 24Z M14 17 20 20 26 17 M20 20V27" fill="none" stroke="#99f6e4" stroke-width="1.7" stroke-linejoin="round"/><path data-arrow d="M8 7 34 20 8 33 15 20Z" fill="#99f6e4" style="display:none"/></svg></div><div data-label style="position:absolute;top:-38px;left:-65px;width:130px;text-align:center;white-space:nowrap;font-size:11px">Hidden Cube</div><div data-distance style="position:absolute;top:23px;left:-65px;width:130px;text-align:center;white-space:nowrap"></div><div data-height style="position:absolute;top:39px;left:-65px;width:130px;text-align:center;white-space:nowrap;font-size:10px;color:#b6d9d2"></div>';
 container.append(node);
 const q=s=>node.querySelector(s),glyph=q("[data-glyph]"),marker=q("[data-marker]"),arrow=q("[data-arrow]"),label=q("[data-label]"),distance=q("[data-distance]"),height=q("[data-height]");
 let next=null,shown=null,frame=0,previous=0,opts={};
 const angleDelta=(a,b)=>(((b-a+180)%360+360)%360)-180;
 const put=(el,value)=>{if(el.textContent!==value)el.textContent=value;};
 function paint(t){
  frame=0;if(!next)return;
  const dt=Math.min(50,Math.max(0,t-previous));previous=t;
  const k=1-Math.exp(-dt/45);
  if(!shown)shown={...next};
  else{shown.x+=(next.x-shown.x)*k;shown.y+=(next.y-shown.y)*k;const da=angleDelta(shown.angle,next.angle);shown.angle+=da*k;}
  node.style.display="block";node.style.transform="translate3d("+shown.x.toFixed(2)+"px,"+shown.y.toFixed(2)+"px,0)";
  const edge=next.mode==="edge";marker.style.display=edge?"none":"";arrow.style.display=edge?"":"none";
  glyph.style.transform="rotate("+(edge?shown.angle:0)+"deg)";
  glyph.style.filter="drop-shadow(0 0 "+(3+next.glow*7).toFixed(1)+"px rgba(94,234,212,"+next.glow.toFixed(2)+"))";
  label.style.display=edge?"none":"";
  put(distance,opts.distance===false?"":Math.round(next.distance)+" m");
  put(height,opts.elevation===false||Math.abs(next.height)<3?"":(next.height>0?"↑ ":"↓ ")+Math.round(Math.abs(next.height))+" m");
  if(Math.abs(next.x-shown.x)+Math.abs(next.y-shown.y)>.3||Math.abs(angleDelta(shown.angle,next.angle))>.3)frame=requestAnimationFrame(paint);
 }
 function hide(){next=shown=null;cancelAnimationFrame(frame);frame=0;node.style.display="none";}
 return {update(value,options={}){if(!value){hide();return;}next=value;opts=options;if(!frame){previous=performance.now();frame=requestAnimationFrame(paint);}},hide,destroy(){hide();node.remove();}};
}
function mountPreview(root){
 if(!root)return;
 const viewport=root.querySelector("[data-viewport]"),yaw=root.querySelector("[data-yaw]"),pitch=root.querySelector("[data-pitch]"),distance=root.querySelector("[data-distance-toggle]"),elevation=root.querySelector("[data-elevation-toggle]"),status=root.querySelector("[data-status]");
 const view=renderer(viewport);
 function refresh(){
  if(!root.open){view.hide();return;}
  const w=viewport.clientWidth,h=viewport.clientHeight,now=Date.now();
  const camera={verified:true,at:now,yaw:Number(yaw.value),pitch:Number(pitch.value),verticalFov:60,offsetEast:0,offsetNorth:0,offsetUp:0};
  const value=project({east:10,north:40,height:6,until:now+1000},camera,{width:w,height:h},now);
  status.textContent=value?(value.mode==="edge"?"Off-screen arrow":"In-view waypoint")+" · Simulated camera":"Expand panel to preview";
  view.update(value,{distance:distance.checked,elevation:elevation.checked});
 }
 // The host auto-resizes its iframe. Avoid writing layout from ResizeObserver
 // callbacks, which can form an observer feedback loop in the SDK.
 let pending=0;
 function schedule(){if(!root.open){cancelAnimationFrame(pending);pending=0;view.hide();return;}if(!pending)pending=requestAnimationFrame(()=>{pending=0;refresh();});}
 for(const el of [yaw,pitch,distance,elevation])el.addEventListener("input",schedule);
 root.addEventListener("toggle",schedule);
 window.addEventListener("resize",schedule,{passive:true});
 window.addEventListener("pagehide",()=>{cancelAnimationFrame(pending);pending=0;view.destroy();window.removeEventListener("resize",schedule);},{once:true});
 schedule();
}
root.CubeWaypoint={project,renderer,mountPreview};if(typeof module!=="undefined")module.exports=root.CubeWaypoint;
})(globalThis);
