// Personal ranking diagnostics only; never mutate PvP history or synthesize KDA events.
// 57 8D layout follows the A2Tools PvP Tracker own-ranking decoder (GPL-3.0).
const PvpAccuracy=(()=>{
 const kinds=["kill","death","assist"];
 const valid=n=>Number.isSafeInteger(n)&&n>=0;
 const counts=v=>v&&kinds.every(k=>valid(v[k]))?Object.fromEntries(kinds.map(k=>[k,v[k]])):null;
 const delta=(a,b)=>Object.fromEntries(kinds.map(k=>[k,a[k]-b[k]]));
 const key=c=>typeof c?.name==="string"&&c.name.trim()&&c.serverId!=null&&String(c.serverId)!=="0"?JSON.stringify([String(c.serverId),c.name.trim()]):null;
 function bytes(rows,max){
  if(!Array.isArray(rows)||!rows.length||rows.length>max||!rows.every(r=>valid(r?.byte)&&r.byte<=255))return null;
  try{return new TextDecoder("utf-8",{fatal:true}).decode(Uint8Array.from(rows,r=>r.byte));}catch{return null;}
 }
 function decode(row){
  if(row?.status!==0||row.type!==1||!valid(row.place)||row.place===0||!valid(row.character)||row.character===0)return null;
  const name=bytes(row.nameBytes,256),json=bytes(row.recordBytes,4096);
  if(!name||!json)return null;
  try{const r=JSON.parse(json),official=counts({kill:r.kill_count,death:r.death_count,assist:r.assist_count});return official?{name,character:row.character,official}:null;}catch{return null;}
 }
 function create(){
  let baseline=null,last=null,samples=0,rejected=0,status="Open the in-game Abyss Ranking to capture a baseline.";
  function reset(){baseline=null;last=null;samples=0;rejected=0;status="Open the in-game Abyss Ranking to capture a baseline.";}
  function observe(row,meta,character,total,now){
   if(row?.type!==1)return false;
   const reject=reason=>{rejected++;status=reason;return true;};
   const who=key(character),at=meta?.at;
   if(!who||who!==key(meta?.character))return reject("Ignored a row without matching current character context.");
   if(!Number.isSafeInteger(at)||at<now-15000||at>now+5000||last&&at<last.at)return reject("Ignored a stale or replayed ranking row.");
   const decoded=decode(row),local=counts(total);
   if(!decoded||decoded.name.trim()!==character.name.trim()||!local)return reject("Personal Abyss row has no verified KDA fields or matching name.");
   const next={key:who,id:decoded.character,at,official:decoded.official,local};
   if(last&&last.key===who&&last.id===next.id&&last.at===at)return false;
   samples++;
   const changedIdentity=baseline&&(baseline.key!==who||baseline.id!==next.id);
   const regressed=baseline&&last&&kinds.some(k=>next.official[k]<last.official[k]||next.local[k]<last.local[k]);
   if(!baseline||changedIdentity||regressed){baseline=next;status=regressed?"Counters decreased; comparison baseline restarted.": "Baseline captured. Play in the Abyss, then reopen Abyss Ranking to compare.";}
   else status="Comparison updated. Ranking snapshots may lag the actual fight.";
   last=next;return true;
  }
  function view(){const official=baseline&&last?delta(last.official,baseline.official):null,local=baseline&&last?delta(last.local,baseline.local):null;
   return {status,samples,rejected,baselineAt:baseline?.at??null,lastAt:last?.at??null,server:last?.official??null,official,local,difference:official&&local?delta(local,official):null};}
  function officialFor(character){return last&&last.key===key(character)?{...last.official}:null;}
  return {reset,observe,view,officialFor};
 }
 return {create,decode};
})();
