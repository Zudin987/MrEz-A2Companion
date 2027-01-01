import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
// Synthetic timer rendering used for regression tests, not a captured user screenshot.
const template=[[1,60,67,45,43,46,48,52,54,51,49,48,47,45,44,45,42,41,42,43,41,41,42,43,44,44,57,70,31,1,1,0],[26,75,60,7,7,7,7,7,7,7,6,7,7,7,6,6,6,6,6,7,6,6,7,7,7,7,7,31,79,1,9,22],[52,52,58,1,60,43,61,39,38,62,43,60,43,44,63,45,45,58,1,1,1,76,80,104,77,80,0,0,59,29,52,84],[45,72,64,1,37,55,79,76,34,82,38,87,50,68,52,84,45,73,1,1,0,66,76,88,87,59,0,0,55,25,48,85],[26,58,78,8,8,8,8,8,8,8,8,8,9,8,8,8,8,7,8,7,8,8,8,7,8,8,10,46,83,1,13,27],[3,80,69,44,39,39,38,38,38,39,39,39,39,40,39,39,40,39,39,39,40,42,44,45,43,44,60,59,25,1,1,2]];
function shopFrame(mode="grid",rect={x:0,y:0,width:2560,height:1440},anchor={x:118,y:35,w:182,h:16}){
 const colors=Array(400*90).fill(0x070809);
 const {x,y,w,h}=anchor;
 if(mode==="unfocused")return null;
 if(mode==="closed"||mode==="generic"){
  for(let j=0;j<90;j++)for(let i=0;i<400;i++)colors[j*400+i]=(i%17===0||j%19===0)?0x66645f:0x141419;
  return {rect,colors};
 }
 for(let j=0;j<6;j++)for(let i=0;i<32;i++){
  const value=template[j][i],digit=j>=2&&j<=3&&i>=20&&i<=25;
  let v=digit?(i%2?140:20):value;
  if(mode==="purchase")v=Math.round(v*.22+7);
  if(mode==="blank")v=8;
  const warm=j>=2&&j<=3&&i>=4&&i<18&&mode==="grid"?7:0;
  const cool=j>=2&&j<=3&&i>=30&&mode==="grid"?9:0;
  const color=((Math.min(255,v+warm))<<16)|(v<<8)|Math.min(255,v+cool);
  for(let yy=y+Math.round(j*h/6);yy<y+Math.round((j+1)*h/6);yy++)for(let xx=x+Math.round(i*w/32);xx<x+Math.round((i+1)*w/32);xx++)colors[yy*400+xx]=color;
 }
 return {rect,colors};
}

const root={window:{}};
vm.runInNewContext(fs.readFileSync(new URL("../assistants/black-cloud-cards/shop-vision.js",import.meta.url),"utf8"),root);
const vision=root.window.CompanionShopVision;
for(const rect of [{x:0,y:0,width:1280,height:720},{x:0,y:0,width:1920,height:1080},{x:130,y:80,width:2560,height:1440},{x:0,y:0,width:3840,height:2160},{x:0,y:0,width:3440,height:1440}]){
 for(const anchor of [{x:118,y:35,w:182,h:16},{x:146,y:34,w:126,h:11},{x:84,y:28,w:246,h:22}]){
  assert.equal(vision.classify(shopFrame("grid",rect,anchor)),"grid",JSON.stringify({rect,anchor}));
  assert.equal(vision.classify(shopFrame("purchase",rect,anchor)),"purchase");
 }
}
for(const mode of ["closed","generic","blank","unfocused"])assert.equal(vision.classify(shopFrame(mode)),"unknown");
assert.equal(vision.classify({rect:{x:0,y:0,width:1920,height:1080},colors:Array(960).fill(0)}),"unknown");
// Actual timer crops averaged to 32 x 6 and quantized to 16 colors.
const captures={
 grid:["6c696358544e47443c423e373c393438373036332d34312a2c2b27090909050405040404030404010101000101000000",["c1045432223344445655666544202fff","836d9dadd9da9daebbedd999a9db4998","453d34267163432452ddd10011dd7780","722d72018080314031ddf10040ff8880","842bbaabbbcbbbaabbcccbbbbbb92996","b0047777777777776777655455204fdd"]],
 purchase:["111a1a0e15150f13130c13120c11110b10100b0f1008100f080d0e050a0b05090c05090a04090a04090904080b040809",["f2256644444333333345666666426fff","834bdbbaa99998789999cabbbbb92db8","554f26466241310111cbe11001ff6660","624f62116050100011cbe11040ff8880","842bbffecb987313789baacddfb82db8","f1256666654310001144466555328fff"]]
};
function realTimer(mode,rect,anchor){
 const colors=Array(400*90).fill(0x070809),{x,y,w,h}=anchor,[palette,rows]=captures[mode];
 const pal=palette.match(/.{6}/g).map(x=>parseInt(x,16));
 if(rows.some(r=>r.length!==32)||pal.length!==16)throw Error("Invalid screenshot fixture");
 for(let j=0;j<6;j++)for(let i=0;i<32;i++){
  const c=pal[parseInt(rows[j][i],16)];
  for(let yy=y+Math.round(j*h/6);yy<y+Math.round((j+1)*h/6);yy++)
   for(let xx=x+Math.round(i*w/32);xx<x+Math.round((i+1)*w/32);xx++)colors[yy*400+xx]=c;
 }
 return {rect,colors};
}
for(const proportion of [.7,.75,.85,1,1.2,1.4,1.6,1.8]){
 const w=182*proportion,h=16*proportion;
 const anchor={x:Math.round(200-w/2),y:Math.round(27-h/2),w:Math.round(w),h:Math.max(6,Math.round(h))};
 const rect={x:0,y:0,width:2560,height:1440};
 assert.equal(vision.classify(realTimer("grid",rect,anchor)),"grid","real timer crop "+JSON.stringify(anchor));
 assert.notEqual(vision.classify(realTimer("purchase",rect,anchor)),"grid","dimmed real timer crop");
}
const nodes=new Map(),timers=new Map();let nextId=0,reads=0,mode="grid",area={x:0,y:0,width:1920,height:1080},clock=10000,expirations=0;
const get=id=>{if(!nodes.has(id))nodes.set(id,{dataset:{},textContent:"",hidden:false});return nodes.get(id);};
const win={CompanionShopVision:vision};
new Function("window","setTimeout","clearTimeout","Date",fs.readFileSync(new URL("../assistants/black-cloud-cards/shop-visibility.js",import.meta.url),"utf8"))(win,(fn,ms)=>{const id=++nextId;timers.set(id,{fn,ms});return id;},id=>timers.delete(id),{now:()=>clock});
let changes=0;
const c=win.createShopVisibility({get,sample:async()=>{reads++;return shopFrame(mode,area);},eligible:()=>true,change:()=>changes++,expired:()=>expirations++});
await c.load();assert(c.enabled());assert.equal(reads,0);
const tick=async()=>{const [id,t]=[...timers][0];timers.delete(id);await t.fn();};
c.watch(true);assert.equal([...timers.values()][0].ms,0);await tick();assert(!c.allowed());assert.equal([...timers.values()][0].ms,85);await tick();assert(c.allowed());
const fast=vision.detect(shopFrame('grid',area));assert.equal(fast.state,'grid');assert.equal(vision.detect(shopFrame('closed',area),fast.anchor,true).state,'unknown');
const beforeInvalidate=changes;c.invalidate();assert(!c.allowed());assert(changes>beforeInvalidate);assert.equal([...timers.values()][0].ms,0);await tick();assert(!c.allowed());await tick();assert(c.allowed());
mode="purchase";await tick();assert(!c.allowed());mode="grid";await tick();assert(!c.allowed());await tick();assert(c.allowed());
area={x:130,y:80,width:2560,height:1440};await tick();assert(!c.allowed());await tick();assert(c.allowed());
mode="generic";await tick();assert(!c.allowed());assert.equal([...timers.values()][0].ms,85);clock+=6500;await tick();assert.equal(expirations,0);mode="grid";await tick();await tick();assert(c.allowed());mode="generic";await tick();clock+=13000;await tick();assert.equal(expirations,1);c.watch(false);assert.equal(timers.size,0);
// A long temporary capture interruption must recover without another stock event.
mode="grid";c.watch(true);await tick();await tick();assert(c.allowed());
mode="unfocused";await tick();assert(!c.allowed());
clock+=21000;await tick();assert.equal(expirations,1);assert.equal([...timers.values()][0].ms,1000);
mode="grid";await tick();assert(!c.allowed());await tick();assert(c.allowed());
mode="unfocused";await tick();clock+=61000;await tick();assert.equal(expirations,2);c.watch(false);assert.equal(timers.size,0);
const idleReads=reads;assert.equal(c.invalidate(),false);assert.equal(reads,idleReads);assert.equal(timers.size,0);
mode="grid";c.watch(true);await tick();await tick();assert(c.allowed());c.watch(false);assert.equal(timers.size,0);
// An in-flight capture from a previous session must not confirm a reopened shop.
let finishOld;
const race=win.createShopVisibility({get,sample:()=>new Promise(resolve=>{finishOld=resolve;}),eligible:()=>true,change:()=>{},expired:()=>{}});
race.watch(true);
const [oldId,oldTimer]=[...timers][0];timers.delete(oldId);const oldPoll=oldTimer.fn();await Promise.resolve();
race.invalidate();const [newId,newTimer]=[...timers][0];timers.delete(newId);const newPoll=newTimer.fn();
finishOld(shopFrame("grid",area));await oldPoll;await newPoll;
assert(!race.allowed());assert.equal([...timers.values()][0].ms,85);
race.watch(false);assert.equal(timers.size,0);
// A shop session may begin while the game is unfocused, or lose focus during
// capture. Recheck eligibility cheaply without reading any pixels until eligible.
let eligible=false,pausedReads=0;
const paused=win.createShopVisibility({get,sample:async()=>{pausedReads++;return shopFrame("grid",area)},eligible:()=>eligible,change:()=>{},expired:()=>{}});
paused.watch(true);await tick();assert.equal(pausedReads,0);assert(!paused.allowed());assert.equal([...timers.values()][0].ms,400);
eligible=true;await tick();await tick();assert(paused.allowed());assert.equal(pausedReads,2);
eligible=false;await tick();assert(!paused.allowed());assert.equal(pausedReads,2);assert.equal([...timers.values()][0].ms,400);
eligible=true;await tick();await tick();assert(paused.allowed());paused.watch(false);assert.equal(timers.size,0);
console.log("PASS automatic timer signature, resolution/UI scale, modal, unknown screen, stale capture, eligibility recovery and controller regression");

const gridRoot={window:{}};
vm.runInNewContext(fs.readFileSync(new URL("../assistants/black-cloud-cards/shop-grid.js",import.meta.url),"utf8"),gridRoot);
const grid=gridRoot.window.CompanionShopGrid;
const points=[[362,504],[689,578],[1018,605],[1345,605],[1672,578],[1998,504],[423,915],[752,973],[1608,973],[1932,915]];
const base=grid.calibration({x:0,y:0,width:2560,height:1440},{x:118,y:35,w:182,h:16},points,1);
assert.equal(base.left.x,362);assert.equal(base.right.y,915);
const half=grid.calibration({x:80,y:100,width:1280,height:720},{x:118,y:35,w:182,h:16},points,1.25);
assert.equal(half.left.x,261);assert.equal(half.left.y,352);assert.equal(half.dpi,1.25);
// Five in-game UI Proportion settings plus intermediate values. Both the
// timer signature and card anchors scale together; calibration must not
// mistake a valid HUD proportion for a DPI mismatch.
// UI proportions are centered around the timer, not scaled from the
// capture's top-left corner. Include the previously failing extremes.
for(const proportion of [.7,.75,.85,1,1.2,1.4,1.6,1.8]){
 const w=182*proportion,h=16*proportion;
 const anchor={x:Math.round(200-w/2),y:Math.round(27-h/2),w,h};
 const calibrated=grid.calibration({x:0,y:0,width:2560,height:1440},anchor,points,1);
 assert(calibrated, 'Black Cloud calibration at UI proportion '+proportion);
 const predicted=grid.predictedAnchors(anchor);
 assert(predicted&&predicted.length===10,'card anchors at UI proportion '+proportion);
 if(proportion>=1.4)assert.equal(calibrated.requiresAnchors,true,'large proportions must use measured card pins');
 assert(predicted.every(([x,y])=>Number.isFinite(x)&&Number.isFinite(y)&&x>=8&&x<=792&&y>=8&&y<=442),'card geometry at UI proportion '+proportion);
}
assert.equal(grid.predictedAnchors({x:200-182*1.9/2,y:27-16*1.9/2,w:182*1.9,h:16*1.9}),null,'reject geometry beyond the bounded capture');
for(const d of [10,20,30,49,50,70]){assert.equal(grid.discount({discount:d}).value,d);assert.equal(grid.discount({discount:d}).featured,d>=50);}
for(const card of [{discount:0},{discount:50,soldOut:true},{discount:101},{discount:"50"},{}])assert.equal(grid.discount(card),null);
const model={dpi:1,points:points.map(([x,y])=>({x,y})),ownedFrame:{offsetX:24,offsetY:171,shade:{width:228,height:350,badgeX:24,badgeY:171,badgeWidth:195}}};
const combined=grid.compose(model,[{slot:0,card:{discount:50,status:"maxed",note:"Maxed"},dim:true,shadeOnly:true,skip:true},{slot:1,card:{discount:50,status:"owned",note:"Owned",pveTier:"S+"},dim:true,skip:true},{slot:2,card:{discount:50,pveTier:"S"},skip:true},{slot:3,card:{discount:20,pveTier:"A"},skip:true},{slot:4,card:{discount:0},skip:true}]);
assert.equal(combined.cards.length,5);
assert.equal(combined.cards.map(c=>c.dim).join(","),"true,true,false,true,true");
assert.equal(combined.cards.map(c=>Boolean(c.sale?.featured)).join(","),"false,false,true,false,false");
assert.equal(combined.frame.x+combined.cards[0].x,338);assert.equal(combined.frame.y+combined.cards[0].y,333);
const categories=grid.compose(model,[{slot:0,card:{note:"Chest Only"},dim:true,shadeOnly:true,skip:true},{slot:1,card:{pvpTier:"S",pveTier:"S+"},skip:true},{slot:2,card:{discount:50,pvpTier:"S",note:"Collection not synced"},dim:true,skip:true},{slot:3,card:{soldOut:true,pvpTier:"S"},skip:true},{slot:4,card:{},skip:true}]);
assert.equal(categories.cards.length,5);
assert.equal(categories.cards.map(c=>c.dim).join(","),"true,false,true,true,true");
assert.equal(categories.cards[0].card.note,"Chest Only");
assert.equal(categories.cards[1].card.pvpTier,"S");
assert.equal(categories.cards[2].sale.featured,false);
assert.equal(categories.cards[3].sale,null);
assert.equal(grid.recommended({pveTier:"S",note:"Not owned"}),true);
assert.equal(grid.recommended({pvpTier:"S+",maxed:true}),false);
assert.equal(grid.recommended({pveTier:"S",owned:true}),false);
assert.equal(grid.recommended({pveTier:"A",pvpTier:"B",discount:50}),false);
assert.equal(grid.recommended({pvpTier:"S",status:"unknown"}),false);
for(const tier of ["S","S+"])for(const note of ["Owned","Not owned","Collection not synced"]){
 const item=grid.presentation({kind:"Theostone",name:"Theostone: Test",pveTier:tier,note,owned:true,stoneFiltered:true,discount:50});
 assert.equal(item.dim,false);assert.equal(item.hideLabel,false);assert.equal(item.card.note,undefined);assert.equal(item.card.owned,undefined);assert.equal(item.sale.featured,true);
}
for(const tier of ["A","B",undefined]){
 const item=grid.presentation({name:"Theostone: Test",pvpTier:tier,note:"Not owned",discount:50});
 assert.equal(item.dim,true);assert.equal(item.hideLabel,true);assert.equal(item.sale,null);
}
assert.equal(grid.presentation({kind:"Theostone",pveTier:"S",soldOut:true}).dim,true);
assert.equal(grid.recommended({kind:"Skin",name:"Shadow Whisper",note:"Not owned"}),true);
assert.equal(grid.recommended({kind:"Skin",note:"Owned"}),false);
assert.equal(grid.recommended({kind:"Skin",status:"unknown"}),false);
assert.equal(grid.recommended({kind:"Pet",name:"Pet: Test",owned:true,note:"1/3"}),true);
assert.equal(grid.recommended({kind:"Pet",note:"Maxed"}),false);
for(const family of [{kind:"Pet"},{type:"pet"},{category:"Pet"},{petTags:["PvE"]},{name:"Pet: Test"}]){
 assert.equal(grid.recommended({...family,owned:true,maxed:false}),true,"owned non-maxed pet family");
 assert.equal(grid.recommended({...family,owned:true,maxed:true}),false,"maxed pet family");
 assert.equal(grid.recommended({...family,owned:true,maxed:false,soldOut:true}),false,"sold-out pet family");
 assert.equal(grid.recommended({...family,owned:true,maxed:false,status:"unknown"}),false,"unknown pet family");
}
assert.equal(grid.recommended({kind:"Pet",owned:true,note:"Not maxed"}),true);
assert.equal(grid.recommended({kind:"Pet",owned:true,note:"Non-maxed"}),true);
assert.equal(grid.recommended({kind:"Pet",owned:true,maxed:true,note:"Not maxed"}),false);
assert.equal(grid.recommended({kind:"Pet",owned:true,note:"Not maxed; collection not synced"}),false);
assert.equal(grid.recommended({category:"Skin",owned:false}),true);
assert.equal(grid.recommended({category:"Skin",owned:true}),false);
const regression=grid.compose(model,[{slot:0,card:{kind:"Theostone",pveTier:"S",note:"Collection not synced"}},{slot:1,card:{kind:"Skin",note:"Not owned"}},{slot:2,card:{kind:"Theostone",pveTier:"A",discount:50}}]);
assert.equal(regression.cards.map(c=>c.dim).join(","),"false,false,true");
assert.equal(regression.cards[0].card.note,undefined);
assert.equal(regression.cards[2].hideLabel,true);
assert.equal(regression.cards[2].sale,null);
assert.equal(grid.stoneSnapshot({stones:[{stone:19940001,count:1},{stone:19940002,count:0}]}).has(19940001),true);
assert.equal(grid.stoneSnapshot({stones:[{stone:19940001,count:1},{stone:19940002,count:0}]}).size,1);
assert.equal(grid.stoneSnapshot({stones:[]}).size,0);
assert.equal(grid.stoneSnapshot({stones:[{stone:19940001,count:1},{stone:0,count:1}]}),null);
assert.equal(grid.stoneSnapshot({stones:[{stone:19940001,count:1}]},0),null);
console.log("PASS unified market geometry, strict tier priority and validated Theostone snapshots");


const anchorModel={x:118,y:35,w:182,h:16};
const expectedPoints=grid.predictedAnchors(anchorModel);
function anchorPatch([cx,cy],visible=true){
 const x=cx-65,y=cy-24,width=131,height=49,data=new Uint8Array(width*height).fill(2);
 const put=(xx,yy,v)=>{if(xx>=x&&yy>=y&&xx<x+width&&yy<y+height)data[(yy-y)*width+xx-x]=v;};
 if(visible){const ax=cx+5,ay=cy-4;for(let dx=-35;dx<=35;dx++)if(Math.abs(dx)>8){put(ax+dx,ay,70);put(ax+dx,ay+1,55);}
 for(let dy=1;dy<=8;dy++)for(const dx of [-6,6])put(ax+dx,ay+dy,60);
 for(let dy=-6;dy<=-4;dy++)for(const dx of [-1,0,1])put(ax+dx,ay+dy,160);
 }
 return {x,y,width,height,luma:Array.from(data,v=>v.toString(16).padStart(2,"0")).join("")};
}
const matched=grid.detectAnchors(expectedPoints.map(p=>anchorPatch(p)),anchorModel);
assert.equal(matched.count,10);
for(let i=0;i<10;i++){assert(Math.abs(matched.points[i].x-expectedPoints[i][0]-5)<=2);assert(Math.abs(matched.points[i].y-expectedPoints[i][1]+4)<=2);}
assert.equal(grid.detectAnchors(expectedPoints.map((p,i)=>anchorPatch(p,i<5)),anchorModel),null);
assert.equal(grid.detectAnchors(expectedPoints.map((p,i)=>anchorPatch(p,i<8)),anchorModel).count,8);
console.log("PASS decorative card anchor consensus and fallback");
const cachedWindow={CompanionShopVision:vision,CompanionShopGrid:grid};
new Function("window","setTimeout","clearTimeout","Date",fs.readFileSync(new URL("../assistants/black-cloud-cards/shop-visibility.js",import.meta.url),"utf8"))(cachedWindow,(fn,ms)=>{const id=++nextId;timers.set(id,{fn,ms});return id;},id=>timers.delete(id),{now:()=>clock});
let detailed=0;
const cachedController=cachedWindow.createShopVisibility({get,sample:async anchors=>{
 const frame=shopFrame("grid",area);
 if(anchors){detailed++;frame.card_samples=anchors.map(p=>anchorPatch(p));}
 return frame;
},eligible:()=>true,change:()=>{},expired:()=>{}});
cachedController.watch(true);await tick();await tick();
assert(cachedController.allowed());assert(cachedController.cardLayout());assert.equal(detailed,1);
cachedController.invalidate();await tick();assert(!cachedController.allowed());await tick();
assert(cachedController.allowed());assert(cachedController.cardLayout());assert.equal(detailed,1);
cachedController.watch(false);cachedController.watch(true);await tick();await tick();assert.equal(detailed,2);
cachedController.watch(false);
console.log("PASS cached alignment reuses verified geometry only within the active shop session");

