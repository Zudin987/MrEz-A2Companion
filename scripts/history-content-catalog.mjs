// Build classification from explicit game catalog evidence, never name guesses.
export function buildHistoryContent(maps,npcs){
 const evidence=new Map(),families=new Map(),byNpc={},byName=new Map();
 const add=(table,key,category)=>{if(!key)return;let set=table.get(key);if(!set)table.set(key,set=new Set());set.add(category);};
 const one=set=>set?.size===1?[...set][0]:null;
 const normalize=value=>String(value??"").normalize("NFKC").trim().toLowerCase().replace(/\s+/g," ");
 const explicit=(row)=>row.category==="Nightmare"?"nightmare":row.category==="Ascension Trial"?"ascension":row.category==="Sanctuary"?"sanctuary":row.category==="Transcendence"?"transcendence":row.category==="Dungeon"?row.tier==="Exploration"?"exploration":/^Conquest(?:\s|$)/.test(row.tier||"")?"conquest":row.tier?"other":null:row.category?"other":null;
 for(const row of Object.values(npcs)){if(!row||typeof row!=="object"||!row.dungeonId)continue;const type=explicit(row);if(type){const id=String(row.dungeonId);add(evidence,id,type);add(families,Math.floor(Number(id)/10)*10,type);}}
 const byMap={};
 for(const [id,set] of evidence){const type=one(set);if(type)byMap[id]=type;}
 for(const [id,row] of Object.entries(maps)){
  if(byMap[id]||evidence.has(id))continue;
  const family=one(families.get(Math.floor(Number(id)/10)*10));
  if(row.difficulty==="exploration")byMap[id]="exploration";
  else if(["normal","hard"].includes(row.difficulty))byMap[id]="conquest";
  else if(family==="transcendence")byMap[id]=family;
 }
 for(const [id,row] of Object.entries(npcs)){
  if(!row||typeof row!=="object"||row.isBoss!==true||!row.category)continue;
  const type=explicit(row)||byMap[row.dungeonId]||"other";
  byNpc[id]=type;add(byName,normalize(row.name),type);
 }
 // Name-only fallback is safe only when every categorized version agrees.
 const names=Object.fromEntries([...byName].filter(([,set])=>set.size===1).map(([name,set])=>[name,one(set)]));
 return {maps:byMap,npcs:byNpc,names};
}
