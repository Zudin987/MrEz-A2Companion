import fs from "node:fs";
import path from "node:path";
import {catalog,cachedFile,imageExtension} from "./combat-icon-pack.mjs";
const [upstream,cache]=process.argv.slice(2);
if(!upstream||!cache)throw Error("Usage: node scripts/import-combat-icons.mjs UPSTREAM PRIVATE_CACHE");
fs.mkdirSync(cache,{recursive:true});
const {names}=catalog(upstream);
let next=0,existing=0,downloaded=0;
const failures=[];
async function get(name){
 if(cachedFile(cache,name)){existing++;return;}
 const url="https://assets.playnccdn.com/static-aion2-gamedata/resources/"+encodeURIComponent(name)+".png";
 try{
  const response=await fetch(url,{signal:AbortSignal.timeout(15000),redirect:"error"});
  if(!response.ok)throw Error("HTTP "+response.status);
  if(Number(response.headers.get("content-length"))>512*1024)throw Error("oversized icon");
  const reader=response.body.getReader();let size=0;const chunks=[];
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>512*1024)throw Error("oversized icon");chunks.push(Buffer.from(value));}}
  finally{await reader.cancel().catch(()=>{});}
  const bytes=Buffer.concat(chunks),ext=imageExtension(bytes);if(!ext)throw Error("invalid image");
  const target=path.join(cache,name+"."+ext),temp=target+".tmp";
  fs.writeFileSync(temp,bytes);fs.renameSync(temp,target);downloaded++;
 }catch(e){failures.push({name,reason:String(e.message||e)});}
}
await Promise.all(Array.from({length:4},async()=>{while(next<names.length)await get(names[next++]);}));
fs.writeFileSync(path.join(cache,"import-report.json"),JSON.stringify({total:names.length,existing,downloaded,failures},null,2));
console.log("Private combat icons: "+(existing+downloaded)+"/"+names.length+" available, "+failures.length+" unavailable. Unavailable icons use generic fallbacks.");
if(!existing&&!downloaded)throw Error("No combat icons could be imported; check internet access and retry.");
