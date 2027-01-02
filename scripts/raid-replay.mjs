// Self-contained recording model: no timers, raw packets, network or audio.
export function createRaidReplay(){
 const LIMIT=96;
 let entries=[],origin=null,high=-1,truncated=false,sessionId=null,serial=0;
 function note(items,at){
  if(!Number.isSafeInteger(at)||at<0)return false;
  let changed=false;
  for(const item of [...items].filter(x=>x&&!x.preview&&Number.isSafeInteger(x.id)&&x.id>=0&&typeof x.text==="string"&&x.text.trim()).sort((a,b)=>a.id-b.id)){
   if(entries.some(e=>e.id===item.id)||item.id<=high-LIMIT)continue;
   if(origin===null){origin=at;sessionId=String(at)+":"+String(++serial);}high=Math.max(high,item.id);
   entries.push({id:item.id,ms:Math.max(entries.at(-1)?.ms||0,at-origin),text:item.text.slice(0,90),rating:"unchecked"});
   if(entries.length>LIMIT){entries.shift();truncated=true;}
   changed=true;
  }
  return changed;
 }
 function snapshot(){return {version:1,sessionId,truncated,entries:entries.map(e=>({...e}))};}
 function reset(){const old=snapshot();entries=[];origin=null;high=-1;truncated=false;sessionId=null;return old;}
 function validate(value){
  if(value?.version!==1||(value.sessionId!=null&&(typeof value.sessionId!=="string"||!/^\d+:\d+$/.test(value.sessionId)||value.sessionId.length>40))||typeof value.truncated!=="boolean"||!Array.isArray(value.entries)||value.entries.length>LIMIT)return null;
  const ids=new Set();let prev=0;
  for(const e of value.entries){
   if(!e||!Number.isSafeInteger(e.id)||e.id<0||ids.has(e.id)||!Number.isSafeInteger(e.ms)||e.ms<prev||typeof e.text!=="string"||!e.text.trim()||e.text.length>90||!["unchecked","correct","incorrect"].includes(e.rating))return null;
   ids.add(e.id);prev=e.ms;
  }
  return {version:1,sessionId:value.sessionId??null,truncated:value.truncated,entries:value.entries.map(({id,ms,text,rating})=>({id,ms,text,rating}))};
 }
 // One serialized local slot. Ratings update the live capture and the newest
 // saved copy, never a shorter or older review snapshot.
 function store(read,write){
  let latest=null,queue=Promise.resolve(),revision=0;
  function save(value){
   const data=validate(value);if(!data?.entries.length)return Promise.resolve(false);
   latest=data;revision++;
   queue=queue.catch(()=>{}).then(()=>write(data)).then(()=>true,()=>false);
   return queue;
  }
  function isLatest(review){return !!latest&&!!review&&latest.sessionId===review.sessionId;}
  function rate(review,id,rating){
   if(!isLatest(review)||!["unchecked","correct","incorrect"].includes(rating))return Promise.resolve(false);
   const current=latest.entries.find(e=>e.id===id);if(!current)return Promise.resolve(false);
   const next=validate(latest);next.entries.find(e=>e.id===id).rating=rating;
   if(sessionId===review.sessionId){const live=entries.find(e=>e.id===id);if(live)live.rating=rating;}
   return save(next);
  }
  async function load(){
   const rev=revision;await queue;
   const data=validate(await Promise.resolve().then(read).catch(()=>null));
   if(rev===revision)latest=data;
   return validate(latest);
  }
  return {save,rate,load,isLatest};
 }
 return {note,snapshot,reset,validate,store};
}
