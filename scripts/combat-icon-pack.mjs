import fs from "node:fs";
import path from "node:path";
const namePattern=/^[A-Za-z0-9_]+$/;
export function catalog(upstream){
 const root=path.join(upstream,"src","data");
 const raw=JSON.parse(fs.readFileSync(path.join(root,"skill_icons.json"),"utf8"));
 const ab=JSON.parse(fs.readFileSync(path.join(root,"abnormals.json"),"utf8")).abnormals;
 const filter=entries=>Object.fromEntries(entries.filter(([id,name])=>/^\d{1,10}$/.test(id)&&typeof name==="string"&&namePattern.test(name)));
 const skills=filter(Object.entries(raw)),effects=filter(Object.entries(ab).map(([id,row])=>[id,row?.icon]));
 return {skills,effects,names:[...new Set([...Object.values(skills),...Object.values(effects)])].sort()};
}
// Keep downloaded original image bytes; reject HTML, oversized and corrupt headers.
export function imageExtension(bytes){
 if(!Buffer.isBuffer(bytes)||bytes.length<24||bytes.length>512*1024)return null;
 if(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&bytes.toString("ascii",12,16)==="IHDR"){
  const w=bytes.readUInt32BE(16),h=bytes.readUInt32BE(20);return w>0&&h>0&&w<=512&&h<=512?"png":null;
 }
 if(bytes.toString("ascii",0,4)==="RIFF"&&bytes.toString("ascii",8,12)==="WEBP"&&bytes.readUInt32LE(4)+8===bytes.length&&["VP8 ","VP8L","VP8X"].includes(bytes.toString("ascii",12,16)))return "webp";
 return null;
}
export function cachedFile(dir,name){
 if(!namePattern.test(name))return null;
 for(const ext of ["png","webp"]){
  const file=path.join(dir,name+"."+ext);
  try{const st=fs.lstatSync(file);if(st.isFile()&&!st.isSymbolicLink()&&st.size<=512*1024&&imageExtension(fs.readFileSync(file))===ext)return name+"."+ext;}catch{}
 }
 return null;
}
export function stageCombatIcons(bundle,upstream,privateCache){
 const {skills,effects,names}=catalog(upstream);
 const available=new Map();
 if(privateCache)for(const name of names){const file=cachedFile(privateCache,name);if(file)available.set(name,file);}
 const project=map=>Object.fromEntries(Object.entries(map).filter(([,name])=>available.has(name)).map(([id,name])=>[id,available.get(name)]));
 const skillFiles=project(skills),effectFiles=project(effects);
 // Assistant sandboxes are separate; each ships only images used by that assistant.
 for(const [id,data] of [["dps-meter",{skills:skillFiles,effects:{}}],["heal-alert",{skills:skillFiles,effects:effectFiles}]]){
  const dest=path.join(bundle,id),assets=path.join(dest,"assets","combat-icons");
  fs.mkdirSync(assets,{recursive:true});
  for(const file of new Set([...Object.values(data.skills),...Object.values(data.effects)]))fs.copyFileSync(path.join(privateCache,file),path.join(assets,file));
  fs.writeFileSync(path.join(dest,"combat-icons-data.js"),"globalThis.CompanionCombatIcons="+JSON.stringify(data)+";\n");
 }
 console.log("Combat icon pack: "+available.size+"/"+names.length+" local images; "+Object.keys(skillFiles).length+" skills, "+Object.keys(effectFiles).length+" effects mapped.");
}
