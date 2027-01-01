// Build the runtime index from the user-provided screenshots and the pinned
// upstream English skill catalogue. Never infer an unlisted combat variant.
export const normalizeSkillName=value=>typeof value==="string"?value.normalize("NFKC").toLowerCase().trim().replace(/[‘’]/g,"'").replace(/\s+/g," "):"";
// The pinned English catalogue uses several spellings for the same rank suffix.
export const skillVariantBase=value=>normalizeSkillName(value).replace(/\s+(?:-\s*)?(?:level\s*[12]|lv\.?\s*[12]|max)$/,"");
const stanceBase=value=>skillVariantBase(value).replace(/\s+\[(?:rampage|normal)\]$/,"");
const classes={"11":"gladiator","12":"templar","13":"assassin","14":"ranger","15":"sorcerer","16":"spiritmaster","17":"cleric","18":"chanter","19":"brawler"};
const classSet=new Set(Object.values(classes));
const catalogClass=id=>/^\d{8}$/.test(id)?classes[id.slice(0,2)]:undefined;
const validFile=file=>typeof file==="string"&&/^[a-zA-Z0-9_]+\.webp$/.test(file);
export function mergeSkillIcons(legacy,screenshots,catalog,upstreamIcons={},availableFiles=[]){
 if(legacy?.schemaVersion!==1||!legacy.byId||!legacy.byName||screenshots?.schemaVersion!==1||!screenshots.byClassName||!catalog)throw Error("Invalid skill icon inputs");
 const byId={...legacy.byId},byName={...legacy.byName},byClassName={},groups=new Map(),oldMatches=new Map();
 // Exact, named variants inherit only from a matching catalogue identity.
 const familyNames=new Set(),available=new Set(availableFiles);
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
 // Some live English names differ from the screenshots. Existing exact
 // mappings establish trustworthy class/name and family/name aliases.
 const families=new Map(),classAliases=new Map();
 const add=(map,key,file)=>{if(!validFile(file))return;if(!map.has(key))map.set(key,new Set());map.get(key).add(file);};
 const unique=set=>set?.size===1?[...set][0]:null;
 for(const [id,file] of Object.entries(byId)){
  const c=catalogClass(id),name=normalizeSkillName(catalog[id]);if(!c||!name)continue;
  add(families,id.slice(0,4)+"|"+name,file);
  add(classAliases,c+"|"+name,file);
 }
 for(const [id,raw] of Object.entries(catalog)){
  // Theostone procs are non-class catalogue IDs; use one shared artwork.
  if(/^(?:theostone|godstone)\b/.test(normalizeSkillName(raw))&&available.has("theostone.webp")){byId[id]="theostone.webp";continue;}
  const c=catalogClass(id);if(!c||Object.hasOwn(byId,id))continue;
  const name=normalizeSkillName(raw),base=skillVariantBase(name),family=id.slice(0,4),map=byClassName[c]||{};
  // A rank suffix is not a distinct skill; require the plain name in the same family.
  const plain=base!==name&&familyNames.has(family+"|"+base)?base:name;
  const stance=stanceBase(plain);
  let file=map[name]||unique(families.get(family+"|"+name))||map[plain]||unique(families.get(family+"|"+plain))||unique(classAliases.get(c+"|"+plain));
  // Brawler's catalogue labels normal/rampage variants differently from the
  // supplied skill list. Prefer exact art, then the verified same class name.
  if(!file&&stance!==plain)file=map[stance]||unique(classAliases.get(c+"|"+stance));
  // The upstream icon table explicitly maps families, including their procs.
  // Only use it for exact catalogue IDs, never arbitrary runtime IDs or the
  // mixed equipment/basic-attack/summon bucket (xx00).
  if(!file&&family.slice(2)!=="00"){
   const icon=upstreamIcons[family],candidate=typeof icon==="string"?icon.toLowerCase()+".webp":null;
   if(validFile(candidate)&&available.has(candidate))file=candidate;
  }
  if(validFile(file))byId[id]=file;
 }
 return {byId,byName,byClassName,ambiguousNames:ambiguousNames.sort()};
}

// Runtime consumers resolve through these three maps, plus the named
// Theostone/Godstone fallback in shared/combat-icons.js. Source manifests
// are validated separately; unselected source artwork stays in the repository.
export function runtimeSkillFiles(index){
 return new Set(['theostone.webp',...Object.values(index.byId),...Object.values(index.byName),...Object.values(index.byClassName).flatMap(Object.values)]);
}
