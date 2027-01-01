// Built-in Black Cloud Special-tab refresh timer signature (luma averages).
// Capture contract: central half of the centered 16:9 viewport, from 6% to 26% height.
window.CompanionShopVision=(()=>{
 const cols=400,rows=90,frameSize=cols*rows,stride=cols+1;
 const ref=[[1,60,67,45,43,46,48,52,54,51,49,48,47,45,44,45,42,41,42,43,41,41,42,43,44,44,57,70,31,1,1,0],[26,75,60,7,7,7,7,7,7,7,6,7,7,7,6,6,6,6,6,7,6,6,7,7,7,7,7,31,79,1,9,22],[52,52,58,1,60,43,61,39,38,62,43,60,43,44,63,45,45,58,1,1,1,76,80,104,77,80,0,0,59,29,52,84],[45,72,64,1,37,55,79,76,34,82,38,87,50,68,52,84,45,73,1,1,0,66,76,88,87,59,0,0,55,25,48,85],[26,58,78,8,8,8,8,8,8,8,8,8,9,8,8,8,8,7,8,7,8,8,8,7,8,8,10,46,83,1,13,27],[3,80,69,44,39,39,38,38,38,39,39,39,39,40,39,39,40,39,39,39,40,42,44,45,43,44,60,59,25,1,1,2]];
 const latest=[[3,95,98,59,55,57,61,66,67,65,62,61,59,57,56,57,54,53,54,54,52,52,53,55,56,57,68,110,70,0,0,0],[30,63,51,1,12,1,5,2,1,8,1,5,8,1,6,1,4,4,1,2,1,8,9,12,7,12,1,4,60,11,9,44],[59,54,66,2,64,59,71,51,46,80,53,63,57,64,73,59,56,68,2,1,1,81,97,123,89,88,1,0,50,48,41,103],[49,69,67,1,46,67,98,96,40,107,43,107,64,95,58,106,61,87,1,1,0,78,94,104,59,97,0,0,45,42,39,105],[29,59,72,4,4,4,4,4,4,4,4,4,4,4,5,4,4,4,4,4,4,4,4,4,4,4,4,13,68,10,12,46],[4,116,104,56,49,49,48,48,48,49,49,49,49,49,50,49,51,49,50,50,51,52,55,56,53,54,71,101,60,0,1,2]];
 const sameRect=(a,b)=>!!a&&!!b&&["x","y","width","height"].every(k=>a[k]===b[k]);
 const validFrame=f=>Array.isArray(f?.colors)&&f.colors.length===frameSize&&f.colors.every(n=>Number.isSafeInteger(n)&&n>=0&&n<=0xffffff)&&["x","y","width","height"].every(k=>Number.isSafeInteger(f.rect?.[k]))&&f.rect.width>=600&&f.rect.height>=340;
 const points=[];let total=0,sumRef=0,sumRef2=0;
 for(let y=0;y<6;y++)for(let x=0;x<32;x++)if(!(y>=2&&y<=3&&x>=20&&x<=25)){const v=ref[y][x];points.push([x,y,v]);total++;sumRef+=v;sumRef2+=v*v;}
 const refVar=sumRef2-sumRef*sumRef/total;
 const alt=points.map(([x,y])=>latest[y][x]),altSum=alt.reduce((a,b)=>a+b,0),altVar=alt.reduce((a,b)=>a+b*b,0)-altSum*altSum/total;
 function detect(frame,hint=null,hintOnly=false){
  if(!validFrame(frame))return {state:"unknown",anchor:null};
  const sat=new Float64Array(stride*(rows+1)),warm=new Float64Array(sat.length);
  for(let y=0;y<rows;y++){let line=0,tint=0;for(let x=0;x<cols;x++){
   const n=frame.colors[y*cols+x],r=(n>>>16)&255,g=(n>>>8)&255,b=n&255;
   line+=.299*r+.587*g+.114*b;tint+=r-b;
   const i=(y+1)*stride+x+1;sat[i]=sat[i-stride]+line;warm[i]=warm[i-stride]+tint;
  }}
  const avg=(s,x0,y0,x1,y1)=>(s[y1*stride+x1]-s[y0*stride+x1]-s[y1*stride+x0]+s[y0*stride+x0])/((x1-x0)*(y1-y0));
  function evaluate(x,y,w,h){
   if(x<0||y<0||x+w>cols||y+h>rows||h<7)return null;
   const ax=i=>x+Math.round(i*w/32),ay=i=>y+Math.round(i*h/6);
   const area=(x0,y0,x1,y1,s=sat)=>avg(s,ax(x0),ay(y0),ax(x1),ay(y1));
   const top=area(4,0,18,1),bottom=area(4,5,18,6),dark=(area(4,1,18,2)+area(4,4,18,5))/2;
   const label=area(4,2,18,4),clock=area(1,1,3,5),info=area(30,2,32,4);
   const contrast=Math.min(top,bottom)-dark;
   if(contrast<1||label-dark<1||clock-dark<1||info-dark<1)return null;
   const bright=contrast>=8&&top>=20&&bottom>=20&&label-dark>=14&&clock-dark>=14&&info-dark>=14&&dark<=30&&area(4,2,18,4,warm)>=2&&area(30,2,32,4,warm)<=4;
   const dim=!bright&&Math.max(top,bottom,label,clock,info)<36&&dark<21&&contrast>=1.5;
   let s=0,ss=0,cross=0,crossAlt=0,k=0;
   for(const [i,j,v] of points){const a=area(i,j,i+1,j+1);s+=a;ss+=a*a;cross+=a*v;crossAlt+=a*alt[k++];}
   const variance=ss-s*s/total;if(variance<1)return null;
   const score=Math.max((cross-s*sumRef/total)/Math.sqrt(variance*refVar),(crossAlt-s*altSum/total)/Math.sqrt(variance*altVar));
   return {state:bright?"grid":dim?"purchase":"unknown",score,anchor:{x,y,w,h}};
  }
  const accept=v=>v&&((v.state==="grid"&&v.score>=(v.anchor.w<112?.30:.74))||(v.state==="purchase"&&v.score>=.54));
  if(hint){const v=evaluate(hint.x,hint.y,hint.w,hint.h);if(accept(v))return v;}
  if(hintOnly)return {state:"unknown",anchor:null};
  const best=[];let winner=null;
  const consider=v=>{if(accept(v)&&(!winner||v.state==="grid"&&winner.state!=="grid"||v.state===winner.state&&v.score>winner.score))winner=v;};
  const keep=v=>{if(!v||v.score<.40)return;consider(v);best.push(v);best.sort((a,b)=>b.score-a.score);if(best.length>8)best.pop();};
  // Search the full supported UI-proportion envelope. The timer remains
  // near the viewport center, but its width/height can change substantially.
  // Coarse search stays bounded; the winning candidates receive a fine local fit.
  for(let w=80;w<=344;w+=4)for(let cx=174;cx<=226;cx+=2)for(let cy=12;cy<=44;cy+=2)for(let dh=-1;dh<=1;dh++){
   const h=Math.max(7,Math.round(w*40/466)+dh);keep(evaluate(cx-Math.round(w/2),cy-Math.round(h/2),w,h));
  }
  if(winner?.state==="grid"&&winner.score>=.90)return winner;
  for(let w=80;w<=344;w+=8)for(let cx=150;cx<=250;cx+=4)for(let cy=8;cy<=80;cy+=4)for(let dh=-1;dh<=1;dh++){
   const h=Math.max(6,Math.round(w*40/466)+dh);keep(evaluate(cx-Math.round(w/2),cy-Math.round(h/2),w,h));
  }
  for(const v of best){const {x,y,w,h}=v.anchor;for(let dw=-3;dw<=3;dw++)for(let dx=-2;dx<=2;dx++)for(let dy=-2;dy<=2;dy++)for(let dh=-2;dh<=2;dh++)consider(evaluate(x+dx,y+dy,w+dw,h+dh));}
  return winner||{state:"unknown",anchor:null};
 }
 return {validFrame,sameRect,detect,classify:frame=>detect(frame).state};
})();
