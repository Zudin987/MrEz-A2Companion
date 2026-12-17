// Pure shop overlay geometry and discount policy. Timer anchor is in the
// normalized 400x90 capture; game rect and widget positions are physical pixels.
window.CompanionShopGrid=(()=>{
 const reference={x:118,y:35,w:182,h:16};
 const validRect=r=>r&&[r.x,r.y,r.width,r.height].every(Number.isFinite)&&r.width>=600&&r.height>=340;
 function calibration(rect,anchor,positions,dpi){
  if(!validRect(rect)||!anchor||![anchor.x,anchor.y,anchor.w,anchor.h,dpi].every(Number.isFinite)||dpi<=0||dpi>8||anchor.w<88||anchor.w>312||anchor.h<7)return null;
  const scale=Math.min(rect.width/2560,rect.height/1440);
  const x=rect.x+(rect.width-2560*scale)/2,y=rect.y+(rect.height-1440*scale)/2;
  const ratio=anchor.w/reference.w;
  // The timer's width supplies UI scale; its center supplies translation.
  // Do not extrapolate very small/large or strongly distorted signatures.
  if(ratio<.65||ratio>1.45||Math.abs(anchor.h/reference.h-ratio)>.35)return null;
  const refX=640+(reference.x+reference.w/2)*3.2,refY=86.4+(reference.y+reference.h/2)*3.2;
  const cx=640+(anchor.x+anchor.w/2)*3.2,cy=86.4+(anchor.y+anchor.h/2)*3.2;
  const point=([px,py])=>({x:Math.round(x+scale*(cx+(px-refX)*ratio)),y:Math.round(y+scale*(cy+(py-refY)*ratio))});
  const left=point(positions[0]),right=point(positions[positions.length-1]);
  if(left.x<rect.x||left.y<rect.y||right.x>=rect.x+rect.width||right.y>=rect.y+rect.height)return null;
  return {left,right,dpi};
 }
 function discount(card){
  const value=card?.discount;
  return !card?.soldOut&&Number.isFinite(value)&&value>0&&value<=100?{value,featured:value>=50}:null;
 }
 function compose(layout,entries){
  if(!layout||!Array.isArray(entries)||!entries.length)return null;
  const {dpi,ownedFrame:o}=layout;
  if(!o||!Number.isFinite(dpi)||dpi<=0)return null;
  const cards=entries.map(({slot,card,dim,shadeOnly,skip})=>{
   const sale=discount(card);
   if(!card||skip&&!sale)return null;
   const p=layout.points[slot];if(!p)return null;
   return {x:p.x-o.offsetX,y:p.y-o.offsetY,w:o.shade.width,h:o.shade.height,
    badgeX:o.shade.badgeX,badgeY:o.shade.badgeY,badgeWidth:o.shade.badgeWidth,
    card,dim:!!dim&&!sale?.featured,shadeOnly:!!shadeOnly,sale};
  }).filter(Boolean);
  if(!cards.length)return null;
  const x=Math.floor(Math.min(...cards.map(c=>c.x)))-4,y=Math.floor(Math.min(...cards.map(c=>c.y)))-4;
  const right=Math.ceil(Math.max(...cards.map(c=>c.x+c.w*dpi)))+4,bottom=Math.ceil(Math.max(...cards.map(c=>c.y+c.h*dpi)))+4;
  const width=Math.ceil((right-x)/dpi),height=Math.ceil((bottom-y)/dpi);
  if(width>4096||height>4096)return null;
  return {frame:{x,y,width,height},cards:cards.map(c=>({...c,x:(c.x-x)/dpi,y:(c.y-y)/dpi}))};
 }
 return {calibration,discount,compose};
})();
