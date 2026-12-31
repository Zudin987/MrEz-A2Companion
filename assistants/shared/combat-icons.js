// Presentation only. Never performs external requests or alters combat data.
const CombatIcons=(()=>{
 const data=globalThis.CompanionCombatIcons||{},skills=data.skills||{},effects=data.effects||{};
 const valid=/^[A-Za-z0-9_]+\.(?:png|webp)$/;
 const local=globalThis.CompanionSkillIndex;
 const normalized=name=>typeof name==="string"?name.normalize("NFKC").toLowerCase().trim().replace(/\s+/g," "):"";
 const canonical=name=>normalized(name).replace(/[‘’]/g,"'");
 const aliases={fighter:"brawler",elementalist:"spiritmaster",guardian:"templar",warrior:"gladiator",swordman:"gladiator",swordsman:"gladiator",mage:"sorcerer",healer:"cleric",scout:"assassin"};
 const classFromCode={11:"gladiator",12:"templar",13:"assassin",14:"ranger",15:"sorcerer",16:"spiritmaster",17:"cleric",18:"chanter",19:"brawler"};
 const knownJobs=new Set(Object.values(classFromCode));
 const classKey=job=>{const key=String(job||"").toLowerCase().replace(/[^a-z]/g,"");return Object.hasOwn(aliases,key)?aliases[key]:key;};
 const displayClass=job=>{const key=classKey(job);return knownJobs.has(key)?key[0].toUpperCase()+key.slice(1):"";};
 const byClass=local?.byClassName||{};
 const ambiguous=new Set(local?.ambiguousNames||[]);
 const knownClassNames=new Set(Object.values(byClass).flatMap(map=>Object.keys(map)));
 function lookup(id,kind="skill",name="",job=""){
  if(kind==="skill"&&local){
   if(/^(?:theostone|godstone)\b/.test(normalized(name)))return "assets/skills/theostone.webp";
   const code=String(id??"");
   const exact=/^\d{1,10}$/.test(code)&&Object.hasOwn(local.byId,code)?local.byId[code]:null;
   // No speculative family truncation: exact IDs come from the pinned catalogue.
   if(exact)return typeof exact==="string"&&/^[A-Za-z0-9_]+\.webp$/.test(exact)?"assets/skills/"+exact:null;
   const raw=normalized(name),key=canonical(raw),reported=classKey(job),c=Object.hasOwn(byClass,reported)?reported:(/^\d{8}$/.test(code)?classFromCode[code.slice(0,2)]||reported:reported);
   const classMap=Object.hasOwn(byClass,c)?byClass[c]:null;
   const classFile=classMap&&Object.hasOwn(classMap,key)?classMap[key]:null;
   const blocked=ambiguous.has(key)||(classMap&&knownClassNames.has(key)&&!classFile);
   const file=classFile||(!blocked&&key?(Object.hasOwn(local.byName,key)?local.byName[key]:Object.hasOwn(local.byName,raw)?local.byName[raw]:null):null);
   return typeof file==="string"&&/^[A-Za-z0-9_]+\.webp$/.test(file)?"assets/skills/"+file:null;
  }
  const code=String(id??"");
  if(!/^\d{1,10}$/.test(code))return null;
  // Skill families use the first four digits; abnormalities use their exact ID.
  const key=kind==="effect"?code:code.length===4?code:code.length===8?code.slice(0,4):null;
  const map=kind==="effect"?effects:skills;
  const file=key!==null&&Object.hasOwn(map,key)?map[key]:null;
  return typeof file==="string"&&valid.test(file)?"assets/combat-icons/"+file:null;
 }
 // The catalog is immutable for this renderer. Cache successful AND absent
 // mappings by full identity, not guessed skill families.
 const resolved=new Map(),failed=new Set(),states=new WeakMap();
 function resolve(id,kind="skill",name="",job=""){
  const key=JSON.stringify([id,kind,name,job]);if(resolved.has(key))return resolved.get(key);
  const url=lookup(id,kind,name,job);if(resolved.size>=1024)resolved.delete(resolved.keys().next().value);resolved.set(key,url);return url;
 }
 // Pulse must never leave an empty skill slot. A class emblem is not a
 // skill image; callers expose that distinction via the slot tooltip.
 function resolvePulse(id,name="",job=""){
  const url=resolve(id,"skill",name,job);
  if(url)return url;
  const code=String(id??""),reported=classKey(job),c=/^\d{8}$/.test(code)?classFromCode[code.slice(0,2)]||reported:reported;
  return knownJobs.has(c)?"assets/classes/"+c+".png":null;
 }
 function paint(el,id,kind="skill",fallback="",name="",job=""){
  const previous=states.get(el);
  if(previous&&previous.id===id&&previous.kind===kind&&previous.name===name&&previous.job===job&&previous.fallback===fallback)return;
  const mapped=resolve(id,kind,name,job),url=mapped&&!failed.has(mapped)?mapped:null;
  if(previous&&previous.url===url&&previous.fallback===fallback){Object.assign(previous,{id,kind,name,job});return;}
  const state={id,kind,name,job,url,fallback};states.set(el,state);
  delete el.dataset.combatIcon;el.textContent=fallback;
  if(!url)return;
  const img=document.createElement("img");
  img.alt="";img.className="combat-icon-img";img.loading=el.classList?.contains("skill-symbol")?"eager":"lazy";img.decoding="async";
  img.onload=()=>{if(states.get(el)!==state)return;el.dataset.combatIcon="true";};
  img.onerror=()=>{if(failed.size>=256)failed.delete(failed.values().next().value);failed.add(url);if(states.get(el)!==state)return;delete el.dataset.combatIcon;el.textContent=fallback;};
  // Reserve a visible box before lazy loading; a display:none ancestor may never load.
  el.dataset.combatIcon="true";el.replaceChildren(img);img.src=url;
 }
 return {resolve,resolvePulse,paint,displayClass};
})();
