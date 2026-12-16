// Build the runtime index from the user-provided screenshots and the pinned
// upstream English skill catalogue. Never infer an unlisted combat variant.
export const normalizeSkillName=value=>typeof value==="string"?value.normalize("NFKC").toLowerCase().trim().replace(/[‘’]/g,"'").replace(/\s+/g," "):"";
const classes={"11":"gladiator","12":"templar","13":"assassin","14":"ranger","15":"sorcerer","16":"spiritmaster","17":"cleric","18":"chanter","19":"brawler"};
const classSet=new Set(Object.values(classes));
const catalogClass=id=>/^\d{8}$/.test(id)?classes[id.slice(0,2)]:undefined;
const validFile=file=>typeof file==="string"&&/^[a-zA-Z0-9_]+\.webp$/.test(file);
export function mergeSkillIcons(legacy,screenshots,catalog){
 if(legacy?.schemaVersion!==1||!legacy.byId||!legacy.byName||screenshots?.schemaVersion!==1||!screenshots.byClassName||!catalog)throw Error("Invalid skill icon inputs");
 const byId={...legacy.byId},byName={...legacy.byName},byClassName={},groups=new Map(),oldMatches=new Map();
 // Level/MAX labels are separate exact catalogue entries. Only inherit art
 // when the plain skill name is independently present in the same family.
 const familyNames=new Set();
 for(const [id,raw] of Object.entries(catalog)){
  if(catalogClass(id))familyNames.add(id.slice(0,4)+"|"+normalizeSkillName(raw));
 }
 for(const [id,file] of Object.entries(legacy.byId)){
  const c=catalogClass(id),name=normalizeSkillName(catalog[id]);if(!c||!name)continue;
  const key=c+"|"+name;if(!oldMatches.has(key))oldMatches.set(key,new Set());oldMatches.get(key).add(file);
 }
 for(const [c,entries] of Object.entries(screenshots.byClassName)){
  if(!classSet.has(c)||!entries||typeof entries!=="object")throw Error("Unknown screenshot class "+c);
  byClassName[c]={};
  for(const [raw,file] of Object.entries(entries)){
   const name=normalizeSkillName(raw);
   if(!name||!validFile(file)||!file.startsWith(c+"_"))throw Error("Invalid screenshot skill "+c+" / "+raw);
   if(!groups.has(name))groups.set(name,[]);
   if(groups.get(name).some(([job])=>job===c))throw Error("Duplicate screenshot name "+c+" / "+name);
   groups.get(name).push([c,file]);
  }
 }
 const ambiguousNames=[];
 for(const [name,entries] of groups){
  if(entries.length>1){ambiguousNames.push(name);for(const key of Object.keys(byName))if(normalizeSkillName(key)===name)delete byName[key];}
  for(const [c,file] of entries){
   // Preserve the original higher-resolution icon only when an existing exact
   // ID in this class and the pinned catalogue agree on its skill name.
   const known=oldMatches.get(c+"|"+name);
   const preferred=known?.size===1?[...known][0]:file;
   byClassName[c][name]=preferred;
   byName[entries.length===1?name:name+" ("+c+")"]=preferred;
  }
 }
 for(const [id,raw] of Object.entries(catalog)){
  const c=catalogClass(id);if(!c||Object.hasOwn(byId,id))continue;
  const name=normalizeSkillName(raw),map=byClassName[c];
  if(map&&Object.hasOwn(map,name)){byId[id]=map[name];continue;}
  const base=name.replace(/ (?:level [12]|max)$/,"");
  if(base!==name&&map&&Object.hasOwn(map,base)&&familyNames.has(id.slice(0,4)+"|"+base))byId[id]=map[base];
 }
 return {byId,byName,byClassName,ambiguousNames:ambiguousNames.sort()};
}
