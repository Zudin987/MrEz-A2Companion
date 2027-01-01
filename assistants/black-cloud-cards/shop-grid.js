// Pure shop overlay geometry and discount policy. Timer anchor is in the
// normalized 400x90 capture; game rect and widget positions are physical pixels.
window.CompanionShopGrid=(()=>{
 const reference={x:118,y:35,w:182,h:16};
 const validRect=r=>r&&[r.x,r.y,r.width,r.height].every(Number.isFinite)&&r.width>=600&&r.height>=340;
 function calibration(rect,anchor,positions,dpi){
  if(!validRect(rect)||!anchor||![anchor.x,anchor.y,anchor.w,anchor.h,dpi].every(Number.isFinite)||dpi<=0||dpi>8||anchor.w<82||anchor.w>344||anchor.h<7)return null;
  const scale=Math.min(rect.width/2560,rect.height/1440);
  const x=rect.x+(rect.width-2560*scale)/2,y=rect.y+(rect.height-1440*scale)/2;
  const ratio=anchor.w/reference.w;
  // The timer's width supplies UI scale; its center supplies translation.
  // Do not extrapolate very small/large or strongly distorted signatures.
  if(ratio<.5||ratio>1.8||Math.abs(anchor.h/reference.h-ratio)>.4)return null;
  const refX=640+(reference.x+reference.w/2)*3.2,refY=86.4+(reference.y+reference.h/2)*3.2;
  const cx=640+(anchor.x+anchor.w/2)*3.2,cy=86.4+(anchor.y+anchor.h/2)*3.2;
  const point=([px,py])=>({x:Math.round(x+scale*(cx+(px-refX)*ratio)),y:Math.round(y+scale*(cy+(py-refY)*ratio))});
  const left=point(positions[0]),right=point(positions[positions.length-1]);
  const requiresAnchors=left.x<rect.x||left.y<rect.y||right.x>=rect.x+rect.width||right.y>=rect.y+rect.height;
  return {left,right,dpi,requiresAnchors};
 }
 const referenceCards=[[145,104],[247,127],[349,136],[451,136],[553,127],[655,104],[164,232],[267,251],[533,251],[636,232]];
 function predictedAnchors(anchor){
  if(!anchor||![anchor.x,anchor.y,anchor.w,anchor.h].every(Number.isFinite))return null;
  const timerRatio=anchor.w/reference.w;
  if(timerRatio<.5||timerRatio>1.8||Math.abs(anchor.h/reference.h-timerRatio)>.4)return null;
  // The card grid does not expand as quickly as the refresh timer at the
  // largest UI settings. Keep sampling predictions inside the viewport, then
  // fit independent X/Y scale and translation from the actual decorative pins.
  const r=Math.min(timerRatio,1.2);
  const ox=200+reference.x+reference.w/2,oy=27+reference.y+reference.h/2;
  const cx=200+anchor.x+anchor.w/2,cy=27+anchor.y+anchor.h/2;
  const p=referenceCards.map(([x,y])=>[Math.round(cx+(x-ox)*r),Math.round(cy+(y-oy)*r)]);
  return p.every(([x,y])=>x>=8&&x<=792&&y>=8&&y<=442)?p:null;
 }
 function findAnchor(sample,expected,r){
  if(!sample||![sample.x,sample.y,sample.width,sample.height].every(Number.isInteger)||sample.x<0||sample.y<0||
     sample.width<1||sample.width>131||sample.height<1||sample.height>49||sample.x+sample.width>800||sample.y+sample.height>450||
     typeof sample.luma!=='string'||sample.luma.length!==sample.width*sample.height*2||!/^[0-9a-f]+$/i.test(sample.luma))return null;
  const data=new Uint8Array(sample.width*sample.height);
  for(let i=0;i<data.length;i++)data[i]=parseInt(sample.luma.slice(i*2,i*2+2),16);
  const read=(x,y)=>{x-=sample.x;y-=sample.y;return x>=0&&y>=0&&x<sample.width&&y<sample.height?data[y*sample.width+x]:0;};
  const offsets=xs=>xs.map(n=>Math.round(n*r));
  const glowX=offsets([-.5,0,.5]),glowY=offsets([-6,-5,-4]),aroundX=offsets([-4,-3,3,4]);
  const leftX=offsets([-12,-17,-22,-27,-32]),rightX=offsets([12,17,22,27,32]);
  const borderY=offsets([-1,0,1]),aboveY=offsets([-3,-4]);
  const midX=offsets([-2,0,2]),midY=offsets([3,5]),wallY=offsets([2,4,6]);
  const leftWall=offsets([-5,-6,-7]),rightWall=offsets([5,6,7]);
  const avg=(x,y,xs,ys)=>{let s=0;for(const dx of xs)for(const dy of ys)s+=read(x+dx,y+dy);return s/(xs.length*ys.length);};
  const maxRow=(x,y,xs,ys)=>{let best=0;for(const dy of ys){let s=0;for(const dx of xs)s+=read(x+dx,y+dy);best=Math.max(best,s/xs.length);}return best;};
  const maxColumn=(x,y,xs,ys)=>{let best=0;for(const dx of xs){let s=0;for(const dy of ys)s+=read(x+dx,y+dy);best=Math.max(best,s/ys.length);}return best;};
  const [cx,cy]=expected;let best=null;
  for(let y=cy-24;y<=cy+24;y++)for(let x=cx-24;x<=cx+24;x++){
   let glow=0;for(const dx of glowX)for(const dy of glowY)glow=Math.max(glow,read(x+dx,y+dy));
   if(glow<30)continue;
   const contrast=glow-avg(x,y,aroundX,glowY);if(contrast<16)continue;
   const l=maxRow(x,y,leftX,borderY)-avg(x,y,leftX,aboveY),rr=maxRow(x,y,rightX,borderY)-avg(x,y,rightX,aboveY);
   if(Math.min(l,rr)<5)continue;
   const mid=avg(x,y,midX,midY),wl=maxColumn(x,y,leftWall,wallY)-mid,wr=maxColumn(x,y,rightWall,wallY)-mid;
   if(Math.min(wl,wr)<3)continue;
   const score=Math.min(contrast,90)*.3+Math.min(l,rr)*1.4+Math.min(wl,wr)*.9+Math.min(l+rr,100)*.16-.12*(Math.abs(x-cx)+Math.abs(y-cy));
   if(score>=35&&(!best||score>best.score))best={x,y,score};
  }
  return best;
 }
 function detectAnchors(samples,anchor){
  const expected=predictedAnchors(anchor);
  if(!expected||!Array.isArray(samples)||samples.length!==10)return null;
  const r=anchor.w/reference.w,found=expected.map((p,i)=>findAnchor(samples[i],p,r));
  const offsets=found.flatMap((v,i)=>v?[{i,dx:v.x-expected[i][0],dy:v.y-expected[i][1]}]:[]);
  if(offsets.length<6)return null;
  const median=ns=>{const a=ns.slice().sort((a,b)=>a-b),m=Math.floor(a.length/2);return a.length%2?a[m]:(a[m-1]+a[m])/2;};
  // Card spacing can scale independently of the refresh timer. Fit each
  // axis from measured pins rather than requiring a uniform translation.
  function fit(axis,rows){
   const pairs=rows.map(({i})=>[expected[i][axis],axis===0?found[i].x:found[i].y]);
   const slopes=[];
   for(let i=0;i<pairs.length;i++)for(let j=i+1;j<pairs.length;j++){
    const d=pairs[j][0]-pairs[i][0];if(Math.abs(d)>=30)slopes.push((pairs[j][1]-pairs[i][1])/d);
   }
   const scale=slopes.length?median(slopes):1;
   if(scale<.5||scale>1.8)return null;
   const shift=median(pairs.map(([x,y])=>y-x*scale));
   return x=>x*scale+shift;
  }
  let fx=fit(0,offsets),fy=fit(1,offsets);
  if(!fx||!fy)return null;
  const consistent=offsets.filter(({i})=>Math.abs(found[i].x-fx(expected[i][0]))<=5&&Math.abs(found[i].y-fy(expected[i][1]))<=5);
  if(consistent.length<6)return null;
  fx=fit(0,consistent);fy=fit(1,consistent);if(!fx||!fy)return null;
  const matched=new Set(consistent.map(o=>o.i));
  return {count:matched.size,points:expected.map(([x,y],i)=>matched.has(i)?{x:found[i].x,y:found[i].y}:{x:Math.round(fx(x)),y:Math.round(fy(y))})};
 }
 function refine(layout,rect,detected){
  if(!layout||!validRect(rect)||!detected||detected.count<6||detected.points?.length!==layout.points.length)return layout;
  const s=Math.min(rect.width/800,rect.height/450),ox=rect.x+(rect.width-800*s)/2,oy=rect.y+(rect.height-450*s)/2;
  const o=layout.ownedFrame,width=o.shade.width*layout.dpi;
  return {...layout,points:detected.points.map(({x,y})=>({x:Math.round(ox+x*s-width/2+o.offsetX),y:Math.round(oy+y*s+o.offsetY)}))};
 }
 function discount(card){
  const value=card?.discount;
  return !card?.soldOut&&Number.isFinite(value)&&value>0&&value<=100?{value,featured:value>=50}:null;
 }
 // Item families have independent eligibility rules.
 function isTheostone(card){
  return !!card&&(card.stoneFiltered===true||Boolean(card.stoneEffect)||/^(?:theostone|godstone)\b/i.test(card.name||'')||/^(?:theostone|godstone)$/i.test(card.kind||card.type||card.category||''));
 }
 function recommended(card){
  if(!card||card.soldOut)return false;
  const top=[card.pveTier,card.pvpTier,card.tier].some(t=>t==='S'||t==='S+');
  if(isTheostone(card))return top;
  const status=[card.status,card.note].filter(v=>typeof v==='string').join(' ');
  // Normalize the family before applying ownership/progression rules.
  const family=[card.kind,card.type,card.category].filter(v=>typeof v==='string').join(' ');
  const pet=/\bpet\b/i.test(family)||/^pet\s*:/i.test(card.name||'')||Array.isArray(card.petTags)&&card.petTags.length>0;
  const skin=/\bskin\b/i.test(family)||/\(skin\b/i.test(card.name||'');
  if(card.owned===true&&!pet)return false;
  const progressionStatus=status.replace(/\b(?:not[\s-]+maxed|non[\s-]*maxed)\b/gi,'');
  if(card.maxed===true||/\b(?:sold out|collection not synced|not synced|unverified)\b/i.test(status)||card.status==='unknown'||/\bmaxed\b/i.test(progressionStatus))return false;
  if(pet)return true;
  if(skin||/\bnot owned\b/i.test(status))return card.owned===false||/\bnot owned\b/i.test(status)||card.status==='not-owned'||card.status==='unowned';
  if(/\bowned\b/i.test(status)||/\bchest only\b/i.test(status))return false;
  return top;
 }
 function presentation(card){
  const eligible=recommended(card),stone=isTheostone(card);
  const hideLabel=stone&&!eligible;
  const offer=hideLabel?null:discount(card);
  // Collection fields must never leak into a Theostone badge.
  const display=stone?{...card,note:undefined,status:undefined,owned:undefined,maxed:undefined,stoneFiltered:undefined}:card;
  return {card:display,dim:!eligible,hideLabel,sale:offer?{...offer,featured:eligible&&offer.featured}:null};
 }
 // A malformed or truncated snapshot must not turn unknown into "not owned".
 function stoneSnapshot(data,limit=20000){
  const rows=data?.stones;
  if(!Array.isArray(rows)||rows.length>limit)return null;
  const ids=new Set();
  for(const row of rows){
   if(!Number.isSafeInteger(row?.stone)||row.stone<=0||!Number.isSafeInteger(row?.count)||row.count<0)return null;
   if(row.count>0)ids.add(row.stone);
  }
  return ids;
 }
 function compose(layout,entries){
  if(!layout||!Array.isArray(entries)||!entries.length)return null;
  const {dpi,ownedFrame:o}=layout;
  if(!o||!Number.isFinite(dpi)||dpi<=0)return null;
  const cards=entries.map(({slot,card,shadeOnly})=>{
   if(!card)return null;
   const display=presentation(card);
   const p=layout.points[slot];if(!p)return null;
   return {x:p.x-o.offsetX,y:p.y-o.offsetY,w:o.shade.width,h:o.shade.height,
    badgeX:(o.shade.width-o.shade.badgeWidth)/2,badgeY:o.shade.badgeY,badgeWidth:o.shade.badgeWidth,
    ...display,shadeOnly:!!shadeOnly};
  }).filter(Boolean);
  if(!cards.length)return null;
  const x=Math.floor(Math.min(...cards.map(c=>c.x)))-4,y=Math.floor(Math.min(...cards.map(c=>c.y)))-4;
  const right=Math.ceil(Math.max(...cards.map(c=>c.x+c.w*dpi)))+4,bottom=Math.ceil(Math.max(...cards.map(c=>c.y+c.h*dpi)))+4;
  const width=Math.ceil((right-x)/dpi),height=Math.ceil((bottom-y)/dpi);
  if(width>4096||height>4096)return null;
  return {frame:{x,y,width,height},cards:cards.map(c=>({...c,x:(c.x-x)/dpi,y:(c.y-y)/dpi}))};
 }
 return {calibration,discount,recommended,isTheostone,presentation,stoneSnapshot,compose,predictedAnchors,detectAnchors,refine};
})();
