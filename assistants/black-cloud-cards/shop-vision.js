window.CompanionShopVision = (() => {
 const cols=40,rows=24,frameSize=cols*rows;
 const color=n=>Number.isSafeInteger(n)&&n>=0&&n<=0xffffff;
 const distance=(a,b)=>Math.max(Math.abs((a&255)-(b&255)),Math.abs(((a>>8)&255)-((b>>8)&255)),Math.abs((a>>16)-(b>>16)));
 const validFrame=frame=>Array.isArray(frame?.colors)&&frame.colors.length===frameSize&&frame.colors.every(color)
  &&["x","y","width","height"].every(k=>Number.isSafeInteger(frame.rect?.[k]))
  &&frame.rect.width>=600&&frame.rect.height>=340&&frame.colors.some(n=>distance(n,frame.colors[0])>55);
 const sameRect=(a,b)=>!!a&&!!b&&a.x===b.x&&a.y===b.y&&a.width===b.width&&a.height===b.height;
 function validProfile(profile){
  const valid=(list,min,max)=>Array.isArray(list)&&list.length>=min&&list.length<=max
   &&list.every(point=>Array.isArray(point)&&point.length===3
    &&Number.isSafeInteger(point[0])&&point[0]>=0&&point[0]<frameSize&&color(point[1])&&color(point[2]));
  return profile?.version===1&&valid(profile.differences,12,40)&&valid(profile.shared,0,24);
 }
 function learn(grid,purchase,blocked){
  if(grid.length!==2||purchase.length!==2||![...grid,...purchase].every(validFrame))return null;
  if(![grid[1],...purchase].every(frame=>sameRect(grid[0].rect,frame.rect)))return null;
  const differences=[],shared=[];
  for(let y=2;y<rows-2;y++)for(let x=2;x<cols-2;x++){
   const i=y*cols+x;
   if(blocked.has(i))continue;
   const a=grid[0].colors[i],b=purchase[0].colors[i];
   if(distance(a,grid[1].colors[i])>18||distance(b,purchase[1].colors[i])>18)continue;
   const delta=distance(a,b),tile=Math.floor(x/5)+Math.floor(y/4)*8;
   if(delta>=48)differences.push({tile,quality:delta,point:[i,a,b]});
   else if(delta<=16){
    const edge=Math.max(distance(a,grid[0].colors[i-1]),distance(a,grid[0].colors[i-cols]));
    if(edge>=50&&b!==0)shared.push({tile,quality:edge,point:[i,a,b]});
   }
  }
  function distribute(anchors,limit,perTile){
   const counts=new Map();
   return anchors.sort((a,b)=>b.quality-a.quality).filter(({tile})=>{
    const count=counts.get(tile)||0;
    if(count>=perTile)return false;
    counts.set(tile,count+1);
    return true;
   }).slice(0,limit).map(({point})=>point);
  }
  const profile={version:1,differences:distribute(differences,40,3),shared:distribute(shared,24,2)};
  return validProfile(profile)?profile:null;
 }
 function classify(frame,profile){
  if(!validFrame(frame)||!validProfile(profile))return "unknown";
  const {colors}=frame;
  if(profile.shared.length>=8&&profile.shared.filter(([i,a,b])=>Math.min(distance(colors[i],a),distance(colors[i],b))<=43).length<profile.shared.length*.5)
   return "unknown";
  let grid=0,buy=0;
  for(const [i,a,b] of profile.differences){
   const d1=distance(colors[i],a),d2=distance(colors[i],b);
   if(d1<=40&&d1+10<d2)grid++;
   if(d2<=40&&d2+10<d1)buy++;
  }
  const needed=profile.differences.length*.68,margin=profile.differences.length*.2;
  if(grid>=needed&&grid-buy>=margin)return "grid";
  if(buy>=needed&&buy-grid>=margin)return "purchase";
  return "unknown";
 }
 function blockedPoints(rect,regions){
  const blocked=new Set();
  const width=Math.min(rect.width,rect.height*16/9),height=Math.min(rect.height,rect.width*9/16);
  const left=rect.x+(rect.width-width)/2,top=rect.y+(rect.height-height)/2;
  for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
   const sx=left+(x+.5)*width/cols,sy=top+(y+.5)*height/rows;
   if(regions.some(r=>sx>=r.x-width/(2*cols)&&sx<=r.x+r.width+width/(2*cols)
    &&sy>=r.y-height/(2*rows)&&sy<=r.y+r.height+height/(2*rows)))blocked.add(y*cols+x);
  }
  return blocked;
 }
 return {validFrame,sameRect,validProfile,learn,classify,blockedPoints};
})();
