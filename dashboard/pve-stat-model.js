const PveStatModel = (function buildModel(catalog){
 const ids={weapon:318,bonus:104,pve:110,crit:128,front:591,back:100,accRatio:427,critRatio:429,precision:5,freedom:8,death:14};
 const valid=n=>typeof n==="number"&&Number.isFinite(n);
 const round=n=>Math.round(n*100)/100;
 function decode(s){
  if(!s?.whole||!s?.stats)return null;
  const r=s.stats, has=id=>Object.hasOwn(r,id)&&valid(r[id]),get=id=>has(id)?r[id]:0;
  if(!(has(ids.weapon)||has(ids.bonus))||!has(ids.crit))return null;
  const weapon=get(ids.weapon),bonus=get(ids.bonus),pve=get(ids.pve),crit=get(ids.crit),front=get(ids.front),back=get(ids.back),af=1+get(ids.accRatio)/10000,cf=1+get(ids.critRatio)/10000;
  if(af<=0||cf<=0||[weapon,bonus,pve,crit,front,back].some(x=>x<0))return null;
  return {weapon,bonus,pve,crit,front,back,af,cf,accuracy:round((weapon+bonus)*af+pve),critical:round(crit*cf),precision:get(ids.precision),freedom:get(ids.freedom),death:get(ids.death)};
 }
 function scenario(base,o={}){
  if(!base)return null;
  const aura=o.aura||"none", food=o.food||"none";
  const addA=(["mantra10","light10"].includes(aura)?100:0)+(food==="accuracy"?(o.foodValue??100):0)+(o.deltaA||0)+(o.accord?100:0);
  const addC=(["mantra5","mantra10"].includes(aura)?100:0)+(food==="crit"?(o.foodValue??100):0)+(o.deltaC||0)+(o.ranger?300:0)+(o.bow?200:0);
  const pos=o.pos==="front"?base.front:o.pos==="back"?base.back:0;
  return {accuracy:round(Math.max(0,base.weapon+base.bonus+addA)*base.af+base.pve),accuracyRaw:round(Math.max(0,base.weapon+base.bonus+addA)+base.pve),critical:round(Math.max(0,base.crit+addC)*base.cf+pos+(o.doom?200:0))};
 }
 function mapTarget(map){return ({600081:"ludra-easy",600082:"ludra-nm",600083:"ludra-hm",600093:"horn"})[map]||null;}
 function compareAccuracy(s,b){return b?.accBasis==="raw"?s?.accuracyRaw:s?.accuracy;}
 function assessment(n,r){
  if(!valid(n)||!r)return {label:"Unknown",kind:"neutral",gap:null};
  if(n>=r[1])return {label:"Conservative reference met",kind:"good",gap:0};
  if(n>=r[0])return {label:"Within estimate",kind:"warn",gap:round(r[1]-n)};
  return {label:"Below estimate",kind:"warn",gap:round(r[0]-n)};
 }

 function armorySources(snapshot,stat){
  if(!snapshot||!Array.isArray(snapshot.items))return [];
  const buckets=new Map(), ids=stat==="crit"?["Critical"]:["Accuracy","WeaponAccuracy","PvEAccuracy"];
  const add=(name,id,v)=>{
   if(!ids.includes(id)||typeof v!=="string"||!(/^\+?\d{1,6}(?:\.\d{1,2})?$/.test(v)))return;
   const n=Number(v);if(!Number.isFinite(n)||n<0||n>10000)return;
   const b=buckets.get(name)||{name,direct:0,pve:0};b[id==="PvEAccuracy"?"pve":"direct"]+=n;buckets.set(name,b);
  };
  for(const item of snapshot.items){
   for(const [name,lines] of [[item.arcana?"Arcana · listed main ratings":"Equipment · listed main ratings",item.main],[item.arcana?"Arcana · rolled ratings":"Soul Bind · listed rolls",item.soul],[item.arcana?"Arcana · socket ratings":"Manastones / socket ratings",item.stones]]){
    if(Array.isArray(lines))for(const l of lines)add(name,l.id,l.value);
   }
  }
  const keys={"Critical Hit":"Critical","Accuracy":"Accuracy","Accuracy Bonus":"Accuracy","PvE Accuracy":"PvEAccuracy"};
  for(const b of snapshot.boards||[])for(const line of b.lines||[]){
   if(typeof line!=="string")continue;const m=line.trim().match(/^(Critical Hit|PvE Accuracy|Accuracy Bonus|Accuracy)\s*(?:[:]\s*)?\+?\s*(\d{1,6}(?:\.\d{1,2})?)$/);
   if(m)add("Daevanion · listed aggregate effects",keys[m[1]],m[2]);
  }
  return [...buckets.values()];
 }
 function distribution(base,genus,stat,armory){
  if(!base)return null;
  const isCrit=stat==="crit", raw=isCrit?base.crit:base.weapon+base.bonus, factor=isCrit?base.cf:base.af, pve=isCrit?0:base.pve;
  const rows=[];const allowed=isCrit?[128]:[104,318];
  let g=0,gp=0;const boards=[];
  if(genus&&Array.isArray(genus.insights)){
   for(const board of genus.insights){
    const selected=board.presets?.find(p=>p.id===genus.preset);if(!selected)return null;
    let direct=0,pv=0;
    for(const l of selected.lines||[]){if(!valid(l.value))continue;if(allowed.includes(l.stat))direct+=l.value;if(!isCrit&&l.stat===110)pv+=l.value;}
    g+=direct;gp+=pv;boards.push({id:board.genus,direct,pve:pv});
   }
  }
  if(g<0||gp<0||g>raw||gp>pve)return {invalid:true,boards};
  if(genus)rows.push({name:"Genus Insight",value:g+gp});
  const ext=armorySources(armory,stat);const ex=ext.reduce((s,x)=>s+x.direct,0),ep=ext.reduce((s,x)=>s+x.pve,0);
  const armoryConflict=ex>raw-g||ep>pve-gp;
  if(!armoryConflict)for(const e of ext)rows.push({name:e.name,value:e.direct+e.pve});
  rows.push({name:"Unattributed raw ratings",value:raw-g+pve-gp-(armoryConflict?0:ex+ep)});
  rows.push({name:"Rating multiplier",value:round(raw*(factor-1))});
  return {rows,boards,total:round(raw*factor+pve),genusKnown:!!genus,armoryConflict,raw,pve,genusDirect:g,genusPve:gp};
 }
 return {catalog,decode,scenario,assessment,distribution,armorySources,mapTarget,compareAccuracy};
})([
  {
    "id": "ludra-hm",
    "name": "Eternal Ludra · Hard",
    "acc": [
      1100,
      1200
    ],
    "crit": [
      1700,
      1850
    ],
    "note": "Hard/Normal equivalence is inferred; front-facing phases matter."
  },
  {
    "id": "ludra-nm",
    "name": "Eternal Ludra · Normal",
    "acc": [
      1100,
      1200
    ],
    "crit": [
      1700,
      1850
    ],
    "note": "Community measurements differ; 1,200 is a conservative accuracy reference."
  },
  {
    "id": "ludra-mid",
    "name": "Ludra · Hard mid-bosses",
    "acc": null,
    "crit": [
      1615,
      1650
    ],
    "note": "Parries are rare; no reliable accuracy target."
  },
  {
    "id": "ludra-easy",
    "name": "Ludra · Easy",
    "acc": null,
    "crit": null,
    "note": "No sufficiently verified Global benchmark."
  },
  {
    "id": "trans-deus",
    "accBasis": "raw",
    "name": "Transcendence T4 · Deus",
    "acc": [
      800,
      1000
    ],
    "crit": [
      1420,
      1420
    ],
    "note": "Grouped estimates; published accuracy references exclude Accuracy increase and may be noncomparable."
  },
  {
    "id": "trans-arkanis",
    "accBasis": "raw",
    "name": "Transcendence T4 · Arkanis",
    "acc": [
      800,
      1075
    ],
    "crit": [
      1420,
      1420
    ],
    "note": "Grouped estimates; published accuracy references exclude Accuracy increase and may be noncomparable."
  },
  {
    "id": "conquest-mid",
    "accBasis": "raw",
    "name": "Conquest Hard · Mid-bosses",
    "acc": [
      800,
      1000
    ],
    "crit": [
      1405,
      1425
    ],
    "note": "Grouped estimates; accuracy references are approximate and may exclude rating multipliers."
  },
  {
    "id": "conquest-final",
    "accBasis": "raw",
    "name": "Conquest Hard · Final bosses",
    "acc": [
      800,
      1075
    ],
    "crit": [
      1525,
      1555
    ],
    "note": "Grouped estimates; Bakarma is at the higher accuracy end."
  },
  {
    "id": "fire",
    "accBasis": "raw",
    "name": "Fire Temple · Hard",
    "acc": [
      800,
      1050
    ],
    "crit": [
      1590,
      1610
    ],
    "note": "Grouped estimates; accuracy references are approximate and may exclude rating multipliers."
  },
  {
    "id": "horn",
    "accBasis": "raw",
    "name": "Ferocious Horn Den · Hard",
    "acc": [
      800,
      1125
    ],
    "crit": [
      1590,
      1610
    ],
    "note": "Grouped estimates; accuracy references are approximate and may exclude rating multipliers."
  },
  {
    "id": "unknown",
    "name": "Other / new content",
    "acc": null,
    "crit": null,
    "note": "No benchmark. Live stats and simulations still work."
  }
]);
