const PvpSessions=(()=>{
 const kinds=["kill","death","assist"],zero=()=>({kill:0,death:0,assist:0});
 const timeout=v=>[1,3,5,10,15,30].includes(Number(v))?Number(v):5;
 const identity=c=>{const n=typeof c?.name==="string"?c.name.trim().slice(0,100):"",s=c?.serverId;return n&&(typeof s==="number"&&Number.isFinite(s)&&s>0||typeof s==="string"&&s.trim()&&s!=="0")?JSON.stringify([String(s),n]):null;};
 const location=x=>x===190?"Abyss Outland":x>=20&&x<=23?"Abyss":x?"Map "+x:"Unknown location";
 function create(saved=null){
  if(saved!==null&&(!saved||saved.version!==1||!Array.isArray(saved.profiles)||!Array.isArray(saved.sessions)||!Array.isArray(saved.seen)))throw Error("Invalid PvP history; existing data was not overwritten.");
  const data=saved||{version:1,profiles:[],sessions:[],seen:[]};
  const validKey=k=>{try{const a=JSON.parse(k);return typeof k==="string"&&Array.isArray(a)&&a.length===2&&a.every(x=>typeof x==="string"&&x.length>0&&x.length<=100);}catch{return false;}};
  const validCounts=c=>c&&kinds.every(k=>Number.isSafeInteger(c[k])&&c[k]>=0);
  if(data.profiles.length>500||data.sessions.length>500||data.seen.length>128||!data.profiles.every(p=>p&&validKey(p.key)&&validCounts(p.total))||!data.sessions.every(s=>s&&validKey(s.key)&&Number.isSafeInteger(s.start)&&Number.isSafeInteger(s.last)&&s.last>=s.start&&validCounts(s.counts))||!data.seen.every(s=>typeof s==="string"))throw Error("Invalid PvP history; existing data was not overwritten.");
  let key=null,map=null,active=null,abyssObserved=zero();
  const profile=()=>data.profiles.find(p=>p.key===key);
  function end(){const had=!!active;active=null;return had;}
  function character(c){const next=identity(c);if(next===key)return false;const changed=end();if(key!==null)map=null;abyssObserved=zero();key=next;return changed;}
  function area(next){if(!Number.isSafeInteger(next)||next<=0||next===map)return false;let changed=false;if(active){if(active.map===null&&active.legacyMap===true){active.map=next;changed=true;}else changed=end();}map=next;return changed;}
  function disconnect(){const changed=end();key=null;map=null;abyssObserved=zero();return changed;}
  function expire(now,minutes){return !!active&&now-active.last>=timeout(minutes)*60000&&end();}
  function add(e,now,minutes){
   if(!key||!kinds.includes(e?.kind)||!Number.isSafeInteger(e?.at)||e.at<=0||!Number.isSafeInteger(e?.seq)||e.seq<1)return false;
   // A queued native event may arrive after character switch. An explicitly
   // unknown or different owner is not attributed to the current profile.
   if(Object.hasOwn(e,"owner")&&(!Array.isArray(e.owner)||e.owner.length!==2||identity({serverId:e.owner[0],name:e.owner[1]})!==key))return false;
   const stamp=key+"|"+e.seq+"|"+e.at+"|"+e.kind;
   if(data.seen.includes(stamp)||e.at<now-120000||e.at>now+30000||active&&e.at<active.last)return false;
   // Current versions explicitly send mapId (including null); accept older snake case.
   // Only legacy events with neither field may use current telemetry.
   const explicit=Object.hasOwn(e,"mapId")||Object.hasOwn(e,"map_id"),raw=Object.hasOwn(e,"mapId")?e.mapId:e.map_id;
   const eventMap=explicit?(Number.isSafeInteger(raw)&&raw>0?raw:null):map;
   if(eventMap===190&&e.kind==="assist")return false;
   expire(e.at,minutes);
   if(active&&active.map!==eventMap)end();
   let p=profile();
   if(!p){if(data.profiles.length>=500)throw Error("PvP character storage limit reached.");p={key,total:zero()};data.profiles.push(p);}
   if(!active){active={key,start:e.at,last:e.at,map:eventMap,legacyMap:!explicit,counts:zero()};data.sessions.unshift(active);if(data.sessions.length>500)data.sessions.length=500;}
   active.last=e.at;active.counts[e.kind]++;p.total[e.kind]++;
   // Only native, event-time map evidence qualifies for official Abyss comparisons.
   if(explicit&&eventMap>=20&&eventMap<=23)abyssObserved[e.kind]++;
   data.seen.push(stamp);if(data.seen.length>128)data.seen.shift();
   return true;
  }
  const view=()=>active?{start:active.start,last:active.last,location:location(active.map),counts:{...active.counts},total:{...profile().total}}:null;
  return {character,area,disconnect,expire,add,end,view,key:()=>key,data:()=>data,abyssObserved:()=>({...abyssObserved})};
 }
 return {create,timeout,identity,location,kinds};
})();
