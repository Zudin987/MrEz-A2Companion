// Client-relative geometry; no screen capture or cached names in the renderer.
const ClericAlignment=(()=>{
 const finite=n=>typeof n==='number'&&Number.isFinite(n);
 const key=rows=>JSON.stringify(rows.map(r=>r.name));
 function manualRects(config,rows){
  if(!config||config.roster!==key(rows)||!Array.isArray(config.order)||config.order.length!==rows.length||new Set(config.order).size!==rows.length)return null;
  const {x,y,pitch,height,width}=config;
  if(![x,y,pitch,height,width].every(finite)||x<0||y<0||pitch<height||height<=0||width<=0||x+width>1||y+(rows.length-1)*pitch+height>1)return null;
  return rows.map(r=>{const at=config.order.indexOf(r.name);return at<0?null:[x,y+at*pitch,width,height];}).every(Boolean)?rows.map(r=>[x,y+config.order.indexOf(r.name)*pitch,width,height]):null;
 }
 function payload(sample,rows,opacity){
  const r=sample?.rect,points=sample?.positions;
  if(!rows.length||!r||![r.x,r.y,r.width,r.height].every(finite)||r.width<600||r.height<340||!Array.isArray(points)||points.length!==rows.length||new Set(points.map(p=>p.name)).size!==rows.length)return null;
  const mapped=[];
  for(const row of rows){const p=points.find(p=>p.name===row.name),a=p?.iconRect;
   if(!Array.isArray(a)||a.length!==4||!a.every(finite)||a[0]<0||a[1]<0||a[2]<=0||a[3]<=0||a[0]+a[2]>1||a[1]+a[3]>1)return null;
   const [x,y,w,h]=[a[0]*r.width,a[1]*r.height,a[2]*r.width,a[3]*r.height];
   // Only occupy the icon diamond, never the name or health bars.
   if(Math.abs(w-h)>Math.max(w,h)*.15||Math.min(w,h)<12)return null;
   mapped.push({...row,x,y,w,h});
  }
  const left=Math.max(0,Math.floor(Math.min(...mapped.map(p=>p.x))-2));
  const top=Math.max(0,Math.floor(Math.min(...mapped.map(p=>p.y))-2));
  const right=Math.min(r.width,Math.max(left+24,Math.ceil(Math.max(...mapped.map(p=>p.x+p.w))+4)));
  const bottom=Math.min(r.height,Math.max(top+24,Math.ceil(Math.max(...mapped.map(p=>p.y+p.h))+4)));
  const width=right-left,height=bottom-top;
  if(width<24||height<24||width>1600||height>1600)return null;
  return {mode:'native',opacity,bounds:[Math.round(r.x+left),Math.round(r.y+top),Math.round(width),Math.round(height)],rows:mapped.map(({x,y,w,h,...row})=>({...row,anchor:[(x-left)/width,(y-top)/height,w/width,h/height]}))};
 }
 // Geometry-only results are never joined to live names. Simulated states
 // rotate so even a two-row party sees all three examples during the test.
 function testPayload(sample,opacity,simulated,phase=0){
  if(sample?.preview!==true||!Array.isArray(sample.positions)||sample.positions.length<2||sample.positions.length>5)return null;
  const states=[{dead:false,position:false,distance:54},{dead:true,position:false,eligible:false,distance:48},{dead:true,position:true,eligible:true,distance:22}];
  const rows=sample.positions.map((p,i)=>({name:p.name,...(simulated?states[(i+phase)%states.length]:{})}));
  const view=payload(sample,rows,opacity);
  return view?{...view,test:true,simulated}:null;
 }
 // Both overlay writers are individually coalesced. Serialize their handoff
 // so no new window opens before the previous close request has completed.
 function exclusiveOverlay(writers){
  let active=null,pending=null,running=false;
  return async (kind,view)=>{
   pending={kind:view?kind:null,view};
   if(running)return;
   running=true;
   try{
    while(pending){
     const next=pending;pending=null;
     if(active&&active!==next.kind){
      const writer=writers[active];
      const closed=writer.closeConfirmed?await writer.closeConfirmed():await writer(null);
      if(closed===false){if(pending)continue;return;}
      active=null;if(pending)continue;
     }
     if(next.kind){active=next.kind;await writers[active](next.view);}
    }
   }finally{running=false;}
  };
 }
 return {key,manualRects,payload,testPayload,exclusiveOverlay};
})();
