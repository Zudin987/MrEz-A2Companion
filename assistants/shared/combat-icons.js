// Presentation only. Never performs external requests or alters combat data.
const CombatIcons=(()=>{
 const data=globalThis.CompanionCombatIcons||{},skills=data.skills||{},effects=data.effects||{};
 const valid=/^[A-Za-z0-9_]+\.(?:png|webp)$/;
 const local=globalThis.CompanionSkillIndex;
 const normalized=name=>typeof name==="string"?name.normalize("NFKC").toLowerCase().trim().replace(/\s+/g," "):"";
 function resolve(id,kind="skill",name=""){
  if(kind==="skill"&&local){
   const code=String(id??"");
   const exact=/^\d{1,10}$/.test(code)&&Object.hasOwn(local.byId,code)?local.byId[code]:null;
   // No speculative family truncation; only the supplied exact IDs and names.
   const key=exact?"":normalized(name);
   const file=exact||(key&&Object.hasOwn(local.byName,key)?local.byName[key]:null);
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
 const states=new WeakMap();
 function paint(el,id,kind="skill",fallback="",name=""){
  const url=resolve(id,kind,name),previous=states.get(el);
  if(previous&&previous.url===url&&previous.fallback===fallback)return;
  const state={url,fallback};states.set(el,state);
  delete el.dataset.combatIcon;el.textContent=fallback;
  if(!url)return;
  const img=document.createElement("img");
  img.alt="";img.className="combat-icon-img";img.loading="lazy";img.decoding="async";
  img.onload=()=>{if(states.get(el)!==state)return;el.dataset.combatIcon="true";};
  img.onerror=()=>{if(states.get(el)!==state)return;delete el.dataset.combatIcon;el.textContent=fallback;};
  // Reserve a visible box before lazy loading; a display:none ancestor may never load.
  el.dataset.combatIcon="true";el.replaceChildren(img);img.src=url;
 }
 return {resolve,paint};
})();
