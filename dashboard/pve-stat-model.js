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
  const addA=(["light10"].includes(aura)?100:0)+(food==="accuracy"?(o.foodValue??100):0)+(o.deltaA||0)+(o.accord?100:0);
  const addC=(["mantra5","mantra10"].includes(aura)?100:0)+(food==="crit"?(o.foodValue??100):0)+(o.deltaC||0)+(o.ranger?300:0)+(o.bow?200:0);
  const pos=o.pos==="front"?base.front:o.pos==="back"?base.back:0;
  return {accuracy:round(Math.max(0,base.weapon+base.bonus+addA)*base.af+base.pve),accuracyRaw:round(Math.max(0,base.weapon+base.bonus+addA)+base.pve),critical:round(Math.max(0,base.crit+addC)*base.cf+pos+(o.doom?200:0))};
 }
 function displayClass(value){
  const key=typeof value==="string"?value.trim().toLowerCase():"";
  const names={guardian:"Templar",elementalist:"Spiritmaster",fighter:"Brawler",gladiator:"Gladiator",templar:"Templar",assassin:"Assassin",ranger:"Ranger",sorcerer:"Sorcerer",spiritmaster:"Spiritmaster",cleric:"Cleric",chanter:"Chanter",brawler:"Brawler"};
  return Object.hasOwn(names,key)?names[key]:value;
 }
 function mapTarget(map){return ({600081:"ludra-easy",600082:"ludra-nm",600083:"ludra-hm",600093:"horn"})[map]||null;}
 function compareAccuracy(s,b){return b?.accBasis==="raw"?s?.accuracyRaw:s?.accuracy;}
 function assessment(n,r){
  if(!valid(n)||!r)return {label:"Unknown",kind:"neutral",gap:null};
  if(n>=r[1])return {label:"Conservative reference met",kind:"good",gap:0};
  if(n>=r[0])return {label:"Within estimate",kind:"warn",gap:round(r[1]-n)};
  return {label:"Below estimate",kind:"warn",gap:round(r[0]-n)};
 }

 // Limited, versioned Global equipped-effect reference. Match exact item ID AND name.
 // Source: https://aion2data.com/best/wings and
 // https://timesaver.gg/blog/aion-2-wings-guide (Global client data, Oct/Nov 2026).
 // Owned/enhancement effects are deliberately NOT included. Unknown IDs are never zero.
 const wingReference=[
  {ids:[30100500,40100500],name:"Nightmare Wings",lines:["Accuracy Bonus +35","Critical Hit +35","Attack Bonus +60","Boss Damage Boost +3.5%"]},
  {ids:[30101100,40101100],name:"Talisra Wings",lines:["Accuracy Bonus +35","Attack Bonus +60","Defense Bonus +400","Cooldown Reduction +4%"]},
  {ids:[30201400,40201400],name:"Kromede Wings",lines:["Critical Hit +35","Attack Bonus +60","HP +500","Natural HP Regen +250"]},
  {ids:[30101200,40101200],name:"Black Fragment Wings",lines:["Critical Hit +35","Critical Attack +95","HP +500","Natural HP Regen +250"]},
  {ids:[30400500,40400500],name:"Springflower Butterfly Wings",lines:["Accuracy Bonus +35","Attack Bonus +60","Penetration +500","Block Penetration +60"]},
  {ids:[30101000,40101000],name:"Forest Spirit Wings",lines:["Boss Damage Boost +3.5%","Boss Attack +95","Defense Bonus +400","Damage Tolerance +2.5%"]},
  {ids:[30201900,40201900],name:"Dark Veil Wings",lines:["Attack Bonus +60","Damage Boost +2.5%","Boss Defense +500","Boss Damage Tolerance +3.5%"]},
  {ids:[30100300,40100300],name:"Brawler Wings",lines:["HP +500","Defense Bonus +400","Status Effect Chance +3%","Status Effect Resist +3%"]},
  {ids:[30202100,40202100],name:"Abyssal Waves Wings",lines:["Attack Bonus +60","PvE Damage Boost +3.5%","PvE Damage Tolerance +3.5%","Cooldown Reduction +4%"]}
 ];
 function wingEffects(wing){
  if(!wing||!Number.isInteger(wing.id)||typeof wing.name!=="string")return null;
  if(Array.isArray(wing.equipped)&&wing.equipped.length)return {lines:wing.equipped,source:"Official profile"};
  const ref=wingReference.find(w=>w.ids.includes(wing.id)&&w.name===wing.name);
  return ref?{lines:ref.lines,source:"Global reference · Oct/Nov 2026"}:null;
 }
 function effectRatings(lines){
  const result={acc:0,crit:0,pve:0};
  if(!Array.isArray(lines))return result;
  for(const line of lines.slice(0,128)){
   if(typeof line!=="string")continue;
   const m=line.trim().match(/^(Critical Hit|PvE Accuracy|Accuracy Bonus|Weapon Accuracy|Accuracy)\s*(?:[:]\s*)?\+?\s*(\d{1,6}(?:\.\d{1,2})?)$/i);
   if(!m)continue;
   const n=Number(m[2]);if(n>10000)continue;
   const key=m[1].toLowerCase();result[key==="critical hit"?"crit":key==="pve accuracy"?"pve":"acc"]+=n;
  }
  return result;
 }
 function equippedTitles(snapshot){
  const titles=snapshot?.collections?.titles;
  if(!Array.isArray(titles))return [];
  const eligible=titles.filter(t=>typeof t?.category==="string"&&t.category.trim()&&Number.isInteger(t.id)&&Array.isArray(t.equipped)&&t.equipped.length);
  // Ambiguous duplicate category or title: don't attribute either entry.
  return eligible.filter(t=>eligible.filter(other=>other.category.toLowerCase()===t.category.toLowerCase()||other.id===t.id).length===1);
 }
 const manualKeys=["wingOwned","petOwned","titleOwned"];
 function validateManual(input){
  const out={};
  for(const key of manualKeys){
   const source=input?.[key];if(!source)continue;
   const values={};for(const stat of ["acc","crit","pve"]){
    const n=source[stat];if(valid(n)&&n>=0&&n<=10000)values[stat]=round(n);
   }
   if(Object.keys(values).length)out[key]=values;
  }
  return out;
 }
 function manualSources(input,stat){
  const data=validateManual(input);
  const labels={wingOwned:"Wings · owned effects (manual)",petOwned:"Pets / mounts · owned effects (manual)",titleOwned:"Titles · owned effects (manual)"};
  return manualKeys.filter(k=>data[k]).map(k=>({name:labels[k],direct:data[k][stat]||0,pve:stat==="acc"?data[k].pve||0:0})).filter(x=>x.direct||x.pve);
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
  function addEffects(name,lines){
   const ratings=effectRatings(lines);
   const direct=ratings[stat]||0,pve=stat==="acc"?ratings.pve:0;
   if(direct||pve){const bucket=buckets.get(name)||{name,direct:0,pve:0};bucket.direct+=direct;bucket.pve+=pve;buckets.set(name,bucket);}
  }
  for(const title of equippedTitles(snapshot))addEffects("Titles · equipped effects",title.equipped);
  const wing=snapshot.collections?.wing,wingData=wingEffects(wing);
  // An item returned in the ordinary gear slots already owns its rating lines.
  if(wingData&&!snapshot.items.some(item=>item.id===wing.id))addEffects("Wing · equipped effects",wingData.lines);
  return [...buckets.values()];
 }
 const petGroups=[["cogni",41,"crit",2],["fera",65,"acc",2],["natura",48,"precision",1],["varian",46,"evasion",2]];
 function petGroupRows(pets){
  if(!Array.isArray(pets?.groups)||pets.groups.length!==4)return null;
  const groups=[];
  for(const [genus,max,key,mult] of petGroups){
   const g=pets.groups.find(x=>x?.genus===genus);
   if(!g||g.valid!==true||g.max!==max||![g.owned,g.maxed,g.bonus].every(Number.isSafeInteger)||g.owned<0||g.owned>max||g.maxed<0||g.maxed>g.owned||g.bonus<g.maxed*mult||g.bonus>g.owned*mult||(mult===1&&g.bonus!==g.maxed))return null;
   groups.push({...g,key,complete:g.complete===true});
  }
  return groups;
 }
 function resolvePets(pets,confirmed=false){
  const observed=petRatings(pets);
  if(!confirmed||observed&&(!observed.groups||observed.groups.every(g=>g.complete)))return observed;
  // Never override known contradictory levels with an explicit maxed assumption.
  if(observed?.groups?.some(g=>g.complete&&g.maxed!==g.max||g.owned>g.maxed))return observed;
  const groups=petGroups.map(([genus,max,key,mult])=>({genus,max,key,owned:max,maxed:max,bonus:max*mult,complete:true,valid:true}));
  return {acc:130,crit:82,precision:48,count:200,groups,confirmed:true,unknown:observed?.unknown||0};
 }
 function petComplete(pet,stat){
  if(!pet)return false;
  if(!pet.groups)return true; // prior native schema
  return pet.groups.find(g=>g.key===stat)?.complete===true;
 }
 function armoryCacheKey(s){return typeof s?.name==="string"&&s.name.trim()&&Number.isInteger(s.server)&&s.server>0?"mrez.pve.armory.v1:"+JSON.stringify([s.server,s.name]):"";}
 function validArmoryCache(entry,s){
  const a=entry?.snapshot;
  if(!armoryCacheKey(s)||!a||a.name!==s.name||a.server!==s.server||!Number.isFinite(entry.at)||entry.at<=0||entry.at>Date.now()+60000||!Array.isArray(a.items)||a.items.length>40||!Array.isArray(a.boards)||a.boards.length>12||!Number.isInteger(a.slotCount)||a.slotCount<0||a.slotCount>100)return null;
  if(a.items.some(x=>!x||typeof x!=="object")||a.boards.some(x=>!x||typeof x!=="object"||!Array.isArray(x.lines)))return null;
  return entry;
 }
 function petRatings(pets){
  if(!pets||!["acc","crit","precision","count"].every(k=>Number.isSafeInteger(pets[k])&&pets[k]>=0&&pets[k]<=4096))return null;
  if(pets.acc>pets.count*2||pets.crit>pets.count*2||pets.precision>pets.count)return null;
  if(pets.groups){const groups=petGroupRows(pets);if(!groups)return null;if(groups.find(g=>g.key==="acc").bonus!==pets.acc||groups.find(g=>g.key==="crit").bonus!==pets.crit||groups.find(g=>g.key==="precision").bonus!==pets.precision)return null;return {...pets,groups};}
  return pets;
 }
 function distribution(base,genus,stat,armory,manual,pets){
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
  let remainingDirect=raw-g-(armoryConflict?0:ex),remainingPve=pve-gp-(armoryConflict?0:ep);
  const pet=petRatings(pets),complete=petComplete(pet,stat),fallback=manual?.petOwned;
  const usePet=!!pet&&(complete||!Number.isFinite(fallback?.[stat]));
  const petDirect=usePet?pet[stat]||0:0,petConflict=usePet&&petDirect>remainingDirect;
  if(usePet&&!petConflict){rows.push({name:pet.confirmed?"Pets / mounts · owned effects (confirmed maxed)":complete?"Pets / mounts · owned effects (automatic)":"Pets / mounts · detected owned effects (partial)",value:petDirect});remainingDirect-=petDirect;}
  // Independently reconcile each genus. Never add a manual total to a detected subtotal.
  const effectiveManual=usePet?{...manual,petOwned:stat==="acc"&&pet?.groups&&Number.isFinite(fallback?.pve)?{pve:fallback.pve}:undefined}:manual;
  const manualRows=manualSources(effectiveManual,stat),mx=manualRows.reduce((s,x)=>s+x.direct,0),mp=manualRows.reduce((s,x)=>s+x.pve,0);
  const manualConflict=mx>remainingDirect+0.0001||mp>remainingPve+0.0001;
  // Reject the set instead of silently clipping or modifying the live total.
  if(!manualConflict&&!armoryConflict)for(const e of manualRows)rows.push({name:e.name,value:e.direct+e.pve});
  rows.push({name:"Unattributed raw ratings",value:round(remainingDirect+remainingPve-(!manualConflict&&!armoryConflict?mx+mp:0))});
  rows.push({name:stat==="crit"?"Critical Hit increase contribution":"Accuracy increase contribution",value:round(raw*(factor-1))});
  return {rows,boards,total:round(raw*factor+pve),genusKnown:!!genus,armoryConflict,manualConflict,petConflict,raw,pve,genusDirect:g,genusPve:gp};
 }
 return {catalog,decode,scenario,displayClass,assessment,distribution,armorySources,mapTarget,compareAccuracy,wingReference,wingEffects,effectRatings,equippedTitles,validateManual,petRatings,resolvePets,petComplete,armoryCacheKey,validArmoryCache};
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
    "note": "Pre-2026-12-16 community estimate, not a verified Season 2 cap. Hard/Normal equivalence is inferred; front-facing phases matter."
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
    "note": "Pre-2026-12-16 community estimate, not a verified Season 2 cap. Community measurements differ; 1,200 is a conservative accuracy reference."
  },
  {
    "id": "ludra-mid",
    "name": "Ludra · Hard mid-bosses",
    "acc": null,
    "crit": [
      1615,
      1650
    ],
    "note": "Pre-2026-12-16 community estimate, not a verified Season 2 cap. No reliable accuracy target."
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
    "name": "Transcendence T4 · Deus (S1 historical)",
    "acc": [
      800,
      1000
    ],
    "crit": [
      1420,
      1420
    ],
    "note": "Season 1 historical estimate only (before 2026-12-16); not a current stage recommendation. Current Global stage ratings remain unverified."
  },
  {
    "id": "trans-arkanis",
    "accBasis": "raw",
    "name": "Transcendence T4 · Arkanis (S1 historical)",
    "acc": [
      800,
      1075
    ],
    "crit": [
      1420,
      1420
    ],
    "note": "Season 1 historical estimate only (before 2026-12-16); not a current stage recommendation. Current Global stage ratings remain unverified."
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
