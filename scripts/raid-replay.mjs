// Self-contained recording model: no timers, raw packets, network or audio.
export function createRaidReplay(){
 const LIMIT=96;
 let entries=[],origin=null,high=-1,truncated=false;
 function note(items,at){
  if(!Number.isSafeInteger(at)||at<0)return false;
  let changed=false;
  for(const item of [...items].filter(x=>x&&!x.preview&&Number.isSafeInteger(x.id)&&x.id>=0&&typeof x.text==="string"&&x.text.trim()).sort((a,b)=>a.id-b.id)){
   if(entries.some(e=>e.id===item.id)||item.id<=high-LIMIT)continue;
   origin??=at;high=Math.max(high,item.id);
   entries.push({id:item.id,ms:Math.max(entries.at(-1)?.ms||0,at-origin),text:item.text.slice(0,90),rating:"unchecked"});
   if(entries.length>LIMIT){entries.shift();truncated=true;}
   changed=true;
  }
  return changed;
 }
 function snapshot(){return {version:1,truncated,entries:entries.map(e=>({...e}))};}
 function reset(){const old=snapshot();entries=[];origin=null;high=-1;truncated=false;return old;}
 function validate(value){
  if(value?.version!==1||typeof value.truncated!=="boolean"||!Array.isArray(value.entries)||value.entries.length>LIMIT)return null;
  const ids=new Set();let prev=0;
  for(const e of value.entries){
   if(!e||!Number.isSafeInteger(e.id)||e.id<0||ids.has(e.id)||!Number.isSafeInteger(e.ms)||e.ms<prev||typeof e.text!=="string"||!e.text.trim()||e.text.length>90||!["unchecked","correct","incorrect"].includes(e.rating))return null;
   ids.add(e.id);prev=e.ms;
  }
  return {version:1,truncated:value.truncated,entries:value.entries.map(({id,ms,text,rating})=>({id,ms,text,rating}))};
 }
 return {note,snapshot,reset,validate};
}
