// Each data file and its index is atomically replaced by the native store.
// The single intent key lets an interrupted pair finish on the next read.
const CompanionHistory = (() => {
  // Bounded on-disk archive; only summaries remain resident in the renderer.
  const capacity = 1000;
  const indexKey = "meter-history-index-v2";
  const intentKey = "meter-history-intent-v1";
  const fightKey = id => "fight-" + String(id).replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 55);
  const validKeys = keys => Array.isArray(keys) && keys.length <= capacity + 1
    && keys.every(key => typeof key === "string" && /^fight-[a-zA-Z0-9_-]{1,55}$/.test(key));
  const durableSave = intent => intent?.version === 2 && intent.action === "save"
    && typeof intent.id === "string" && intent.id.length > 0 && intent.key === fightKey(intent.id)
    && intent.record?.id === intent.id && Array.isArray(intent.record.rows)
    && (intent.removeKeys === undefined || validKeys(intent.removeKeys))
    && (intent.cancelSave === undefined || typeof intent.cancelSave === "boolean");

  function open(storage, summarize) {
    let index = [];
    let loaded = false;

    async function loadIndex() {
      const saved = await storage.get(indexKey);
      if (saved !== null && !Array.isArray(saved)) throw Error("Could not read the encounter index.");
      index = (saved || []).filter(entry => entry?.id && entry.key === fightKey(entry.id));
      loaded = true;
    }

    async function commitIndex(next) {
      await storage.set(indexKey, next);
      index = next;
    }

    async function publishRecord(record) {
      const entry = summarize(record);
      const current = index.find(item => item.id === entry.id);
      if (!current || JSON.stringify(current) !== JSON.stringify(entry)) {
        await commitIndex([entry, ...index.filter(item => item.id !== entry.id)]
          .sort((a,b) => (b.last || 0) - (a.last || 0)));
      }
    }

    async function deleteRecords(keys) {
      const remaining = index.filter(entry => !keys.has(entry.key));
      if (remaining.length !== index.length) await commitIndex(remaining);
      for (const key of keys) await storage.set(key, null);
    }

    async function recover() {
      if (!loaded) await loadIndex();
      const intent = await storage.get(intentKey);
      if (intent === null) return index;
      // A finalized snapshot is itself journaled before the record/index pair.
      // A successful journal write survives a renderer restart even when the
      // record write never started. Replay is idempotent.
      if (durableSave(intent)) {
        if (intent.removeKeys?.length) await deleteRecords(new Set(intent.removeKeys));
        if (!intent.cancelSave) {
          if (index.some(entry => entry.key === intent.key && entry.id !== intent.id))
            throw Object.assign(Error("An encounter already uses this archive key."),{code:"HISTORY_KEY_COLLISION"});
          await storage.set(intent.key, intent.record);
          await publishRecord(intent.record);
        }
        await storage.set(intentKey, null);
        return index;
      }
      if (intent.version !== 1) throw Error("Unknown encounter recovery format.");
      if (intent.action === "save" && intent.id && intent.key === fightKey(intent.id)) {
        const record = await storage.get(intent.key);
        if (record?.id === intent.id && Array.isArray(record.rows)) await publishRecord(record);
      } else if (intent.action === "remove" && Array.isArray(intent.keys) && intent.keys.length <= capacity
        && intent.keys.every(key => typeof key === "string" && /^fight-[a-zA-Z0-9_-]{1,55}$/.test(key))) {
        await deleteRecords(new Set(intent.keys));
      } else {
        throw Error("Could not read the pending encounter change.");
      }
      await storage.set(intentKey, null);
      return index;
    }

    return {
      fightKey,
      recover,
      async save(record, {durable=false}={}) {
        await recover();
        const key = fightKey(record.id);
        // Never replace a usable skill breakdown with a dropped delta.
        if(record.skillDetailsComplete===false&&index.some(h=>h.id===record.id)){
          const prior=await storage.get(key);
          if(prior?.id===record.id&&Array.isArray(prior.rows)){
            record={...record,rows:record.rows.map(row=>{
              if(row.skillDetailsIncluded)return row;
              const old=prior.rows.find(r=>r.id===row.id&&r.name===row.name);
              return old?.skills?.length?{...row,skills:old.skills,partialSkills:true}:row;
            })};
          }
        }
        if (!index.some(entry => entry.id === record.id) && index.length >= capacity) {
          throw Object.assign(Error(capacity+" saved fights reached. Clear history or choose a shorter retention period. Unsaved fights are held in a bounded queue."),{code:"HISTORY_CAPACITY"});
        }
        if (index.some(entry => entry.key === key && entry.id !== record.id)) {
          throw Object.assign(Error("An encounter already uses this archive key."),{code:"HISTORY_KEY_COLLISION"});
        }
        await storage.set(intentKey, durable
          ? {version:2, action:"save", id:record.id, key, record}
          : {version:1, action:"save", id:record.id, key});
        await storage.set(key, record);
        await publishRecord(record);
        await storage.set(intentKey, null);
        return index;
      },
      async remove(entries) {
        const selected = new Set(entries.map(entry => entry.id));
        if (!loaded) await loadIndex();
        const pendingIntent = await storage.get(intentKey);
        // A journaled final can be blocked by a full disk/byte quota. Let an
        // explicit user deletion free space before replaying it, without
        // discarding the journal or resurrecting an explicitly deleted fight.
        if (durableSave(pendingIntent)) {
          const keys = index.filter(entry => selected.has(entry.id)).map(entry => entry.key);
          const cancelSave = pendingIntent.cancelSave === true || selected.has(pendingIntent.id);
          if (cancelSave && !keys.includes(pendingIntent.key)) keys.push(pendingIntent.key);
          const removeKeys = [...new Set([...(pendingIntent.removeKeys || []), ...keys])];
          if (!validKeys(removeKeys)) throw Error("Too many pending encounter deletions.");
          await storage.set(intentKey, {...pendingIntent, removeKeys, cancelSave});
          return recover();
        }
        await recover();
        const keys = index.filter(entry => selected.has(entry.id)).map(entry => entry.key);
        if (keys.length) {
          await storage.set(intentKey, {version:1, action:"remove", keys});
          await deleteRecords(new Set(keys));
          await storage.set(intentKey, null);
        }
        return index;
      },
      current() { return index; },
    };
  }

  // Fixed, independently discoverable files: no manifest can become detached
  // from its record on a crash. Callers serialize operations with archive writes.
  // Keep only IDs/slots in memory; load one payload at a time for replay.
  function finalBacklog(storage) {
    const limit=32, key=slot=>"meter-final-"+slot;
    let slots=null;const quarantined=new Set(),duplicates=new Map();
    async function load(refresh=false){
      if(slots&&!refresh)return;
      const found=new Map(),invalid=new Set(),copies=new Map();
      for(let slot=0;slot<limit;slot++){
        let record;
        try{record=await storage.get(key(slot));}catch{invalid.add(slot);continue;}
        if(record===null)continue;
        if(!record||typeof record.id!=="string"||!record.id||!Array.isArray(record.rows)){
          invalid.add(slot);continue;
        }
        if(found.has(record.id)){invalid.add(slot);copies.set(slot,record.id);continue;}
        found.set(record.id,{slot,last:record.last||record.start||0});
      }
      slots=found;quarantined.clear();duplicates.clear();for(const slot of invalid)quarantined.add(slot);for(const [slot,id] of copies)duplicates.set(slot,id);
    }
    async function stage(record){
      await load();
      if(typeof record?.id!=="string"||!record.id||!Array.isArray(record.rows))throw Error("Invalid finalized encounter.");
      const prior=slots.get(record.id);
      let slot=prior?.slot;
      if(prior&&prior.last>(record.last||record.start||0))return;
      if(slot===undefined){
        const used=new Set([...quarantined,...[...slots.values()].map(x=>x.slot)]);
        for(let i=0;i<limit;i++)if(!used.has(i)){slot=i;break;}
        if(slot===undefined)throw Object.assign(Error("Pending encounter journal is full, including any isolated slots. Free history space or retry recovery."),{code:"HISTORY_BACKLOG_FULL"});
      }else if(record.skillDetailsComplete===false){
        const old=await storage.get(key(slot));
        if(old?.id===record.id)record={...record,rows:record.rows.map(row=>{
          if(row.skillDetailsIncluded)return row;
          const previous=old.rows.find(r=>r.id===row.id&&r.name===row.name);
          return previous?.skills?.length?{...row,skills:previous.skills,partialSkills:true}:row;
        })};
      }
      await storage.set(key(slot),record);
      slots.set(record.id,{slot,last:record.last||record.start||0});
    }
    async function forget(ids){
      await load();
      for(const id of ids){
        // Remove verified duplicate copies first, so a restart cannot resurrect an acknowledged encounter.
        for(const [slot,duplicateId] of duplicates){
          if(duplicateId!==id)continue;
          const record=await storage.get(key(slot));
          if(record?.id===id&&Array.isArray(record.rows)){await storage.set(key(slot),null);quarantined.delete(slot);}
          duplicates.delete(slot);
        }
        const item=slots.get(id);
        if(item){await storage.set(key(item.slot),null);slots.delete(id);}
      }
    }
    async function replayOne(save,cutoff=0){
      await load();
      const first=[...slots].sort((a,b)=>a[1].last-b[1].last)[0];
      if(!first)return false;
      const [id,item]=first;let record;
      try{record=await storage.get(key(item.slot));}catch{quarantined.add(item.slot);slots.delete(id);return true;}
      if(record?.id!==id||!Array.isArray(record.rows)){quarantined.add(item.slot);slots.delete(id);return true;}
      try{if(item.last>=cutoff)await save(record);}catch(error){
        if(error.code!=="HISTORY_KEY_COLLISION")throw error;
        quarantined.add(item.slot);slots.delete(id);return true;
      }
      // Acknowledged archive write (or explicit retention expiry) precedes cleanup.
      await forget([id]);
      return true;
    }
    return {load,stage,forget,replayOne,has:id=>slots?.has(id)===true,ids:()=>[...(slots?.keys()||[])],size:()=>slots?.size||0,isolated:()=>quarantined.size,limit};
  }

  // Keep at most one pending snapshot per fight. A failed final cannot hold
  // up an unrelated new pull. Retry only while the pending record is current.
  function writer(save,notify,clock=Date.now,schedule=setTimeout,cancel=clearTimeout){
    const pending=new Map();
    let timer=null,busy=false;
    function status(message=""){
      const blocked=[...pending.values()].filter(job=>job.blocked);
      notify({message:message||blocked[0]?.error||"",count:pending.size,failed:[...pending.values()].some(job=>job.tries),blocked:blocked.length});
    }
    async function drain(){
      if(busy)return;
      cancel(timer);timer=null;
      const jobs=[...pending.values()].sort((a,b)=>Number(b.final)-Number(a.final));
      const runnable=jobs.filter(item=>!item.blocked);
      const job=runnable.find(item=>item.after<=clock());
      if(!job){
        if(runnable.length)timer=schedule(drain,Math.max(10,Math.min(...runnable.map(item=>item.after))-clock()));
        return;
      }
      busy=true;
      try{
        await save(job.view,()=>pending.get(job.view.id)===job,job.final);
        if(pending.get(job.view.id)===job)pending.delete(job.view.id);
        status();
      }catch(error){
        if(pending.get(job.view.id)===job){
          job.tries++;
          job.error=String(error.message||error);
          job.blocked=["HISTORY_CAPACITY","HISTORY_KEY_COLLISION"].includes(error.code);
          job.after=job.blocked?0:clock()+Math.min(120000,2000*2**Math.min(6,job.tries-1));
          status(String(error.message||error));
        }
      }finally{busy=false;void drain();}
    }
    return {
      add(view,final){
        const old=pending.get(view.id);
        // A late live checkpoint must not replace a queued final encounter.
        if(old?.final&&!final)return true;
        if(!old&&pending.size>=12){
          const expendable=[...pending.values()].find(j=>!j.final&&!j.tries);
          if(!final||!expendable){status("Storage backlog full. This capture could not be queued.");return false;}
          pending.delete(expendable.view.id);
        }
        const retry=old?.tries&&(!final||old.final);
        // A final uses the independent disk backlog, not the live archive write.
        // Do not inherit a live checkpoint's permanent error or retry delay.
        pending.set(view.id,{view,final,after:retry?old.after:0,tries:retry?old.tries:0,blocked:retry?old.blocked:false,error:retry?old.error:undefined});
        void drain();return true;
      },
      retry(){for(const job of pending.values()){job.after=0;job.blocked=false;}void drain();},
      forget(ids){for(const id of ids)pending.delete(id);status();void drain();},
      ids:()=>[...pending.keys()],size:()=>pending.size
    };
  }
  // Import records under a stable local key when two observers used the same fight ID.
  // Match the source ID plus observer identity; never overwrite a saved or live capture.
  function importCandidate(record,existing,normalizeJob=x=>String(x??"").toLowerCase()){
    const observer=record.rows.find(r=>r.own),identity=JSON.stringify([record.serverId??null,observer?.name??null,observer?.job??null]);
    const origin=record.importOrigin||record.id;
    const original=existing.find(e=>e.id===record.id||fightKey(e.id)===fightKey(record.id));
    const same=e=>JSON.stringify([e.serverId??null,e.ownName??null,normalizeJob(e.ownClass)])===JSON.stringify([record.serverId??null,observer?.name??null,normalizeJob(observer?.job)]);
    if(existing.some(e=>(e.importOrigin||e.id)===origin&&same(e)))return null;
    if(!original)return record;
    let hash=2166136261;for(const ch of JSON.stringify([origin,identity]))hash=Math.imul(hash^ch.charCodeAt(0),16777619);
    const prefix="import-"+(hash>>>0).toString(16)+"-"+String(origin).replace(/[^a-zA-Z0-9_-]/g,"_").slice(0,26);
    for(let i=0;i<=capacity;i++){const id=prefix+(i?"-"+i:"");if(!existing.some(e=>fightKey(e.id)===fightKey(id)))return {...record,id,importOrigin:origin};}
    throw Error("Could not allocate a distinct encounter ID.");
  }
  function parseBackup(text){
    if(text.length>12*1024*1024)throw Error("Backup exceeds the batch limit.");
    const data=JSON.parse(text);
    const check=(ok)=>{if(!ok)throw Error("Invalid encounter backup.");};
    check(data?.version===1&&data.format==="mrez-encounters"&&Array.isArray(data.records)&&data.records.length>0&&data.records.length<=10);
    const ids=new Set();
    const count=n=>Number.isSafeInteger(n)&&n>=0;
    const nonnegative=n=>Number.isFinite(n)&&n>=0;
    const optional=(o,k,valid)=>o[k]==null||valid(o[k]);
    const close=(n,expected,tolerance=1)=>nonnegative(n)&&Math.abs(n-expected)<=Math.max(tolerance,Math.abs(expected)*1e-12);
    const counters=o=>["hits","crits","misses","resists","multiHits","deaths"].every(k=>optional(o,k,count))&&(o.crits==null||o.hits==null||o.crits<=o.hits);
    for(const v of data.records){
      check(typeof v?.id==="string"&&/^[a-zA-Z0-9:_-]{1,55}$/.test(v.id)&&!ids.has(fightKey(v.id)));
      ids.add(fightKey(v.id));
      check(Number.isSafeInteger(v.start)&&Number.isSafeInteger(v.last)&&v.last>=v.start&&v.last<=Date.now()+86400000);
      check(count(v.duration)&&v.duration>=1000&&count(v.total));
      // Active checkpoints can include time since the last hit, while native
      // finalized snapshots use their encounter end as last.
      check(v.duration>=Math.max(1000,v.last-v.start));
      if(v.ended===true||v.outcome==="timed")check(v.duration===Math.max(1000,v.last-v.start));
      check(v.dummy!==true||v.outcome!=="timed"||[30,60,120,180,300].includes(v.dummySeconds)&&v.duration===v.dummySeconds*1000);
      check(optional(v,"partyAverageDps",n=>close(n,v.total*1000/v.duration)));
      check(optional(v,"partyCurrentDps",nonnegative));
      check(Array.isArray(v.rows)&&v.rows.length>0&&v.rows.length<=32);
      check([v.timeline,v.ownCasts,v.review?.buffs,v.review?.events,v.review?.markers].every(list=>list==null||Array.isArray(list)&&list.length<=120&&list.every(x=>x&&typeof x==="object")));
      check(v.review?.buffMarkers==null||Array.isArray(v.review.buffMarkers)&&v.review.buffMarkers.length<=24&&v.review.buffMarkers.every(x=>x&&Number.isFinite(x.ms)&&x.ms>=0&&typeof x.label==="string"&&x.label.length<=90));
      check([v.notes,v.session,v.targetName,v.runLabel].every(x=>x==null||typeof x==="string"&&x.length<=500));
      check(v.importOrigin==null||typeof v.importOrigin==="string"&&/^[a-zA-Z0-9:_-]{1,55}$/.test(v.importOrigin));
      const rowIds=new Set();
      for(const row of v.rows){
        check(Number.isSafeInteger(row?.id)&&row.id>=-2147483648&&row.id<=2147483647&&!rowIds.has(row.id));rowIds.add(row.id);
        check(typeof row?.name==="string"&&row.name.length<=128&&count(row.damage)&&counters(row));
        check(optional(row,"dps",n=>close(n,row.damage*1000/v.duration))&&optional(row,"currentDps",nonnegative));
        check(optional(row,"share",n=>close(n,v.total?row.damage*100/v.total:0,0.1)&&n<=100));
        check(optional(row,"omitted",count)&&optional(row,"damageTaken",count)&&optional(row,"deadMs",n=>count(n)&&n<=v.duration));
        check(optional(row,"healing",count)&&optional(row,"hps",nonnegative));
        check(Array.isArray(row.skills)&&row.skills.length<=96&&row.skills.every(s=>s&&count(s.damage)&&Number.isInteger(s.code)&&counters(s)));
        check(row.skills.reduce((n,s)=>n+s.damage,0)+(row.omitted||0)<=row.damage);
      }
      check(v.rows.reduce((n,r)=>n+r.damage,0)===v.total&&v.rows.filter(r=>r.own===true).length<=1);
      check(v.ended!==false||!["kill","wipe","timed"].includes(v.outcome));
      const startBucket=Math.floor(v.start/5000)*5000,lastBucket=Math.floor(v.last/5000)*5000;
      const validTimeline=(list,width)=>Array.isArray(list)&&list.length<=120&&list.every((b,i)=>Array.isArray(b)&&b.length===width&&Number.isSafeInteger(b[0])&&b[0]%5000===0&&b[0]>=startBucket&&b[0]<=lastBucket&&(!i||b[0]>list[i-1][0])&&b.slice(1).every(count));
      check(optional(v,"omittedDamage",count));
      if(v.timeline!=null){
        check(validTimeline(v.timeline,2));
        const timelineDamage=v.timeline.reduce((n,b)=>n+b[1],0);
        check(Number.isSafeInteger(timelineDamage)&&timelineDamage-v.total<=(v.truncated===true?(v.omittedDamage||0):0));
      }
      check(v.bossCasts==null||Array.isArray(v.bossCasts)&&v.bossCasts.length<=96&&v.bossCasts.every(c=>Array.isArray(c)&&(c.length===2||c.length===3&&(c[2]==null||typeof c[2]==="string"&&c[2].length<=128))&&Number.isSafeInteger(c[0])&&c[0]>=v.start&&Number.isInteger(c[1])));
      check(v.staggerWindows==null||Array.isArray(v.staggerWindows)&&v.staggerWindows.length<=6&&v.staggerWindows.every(w=>w&&Number.isSafeInteger(w.start)&&w.start>=v.start&&(w.end==null||Number.isSafeInteger(w.end)&&w.end>=w.start)&&typeof w.complete==="boolean"&&Array.isArray(w.rows)&&w.rows.length<=32&&w.rows.every(r=>r&&rowIds.has(r.id)&&count(r.damage)&&count(r.omitted)&&Array.isArray(r.skills)&&r.skills.length<=16&&r.skills.every(s=>s&&Number.isInteger(s.code)&&count(s.damage))&&r.skills.reduce((sum,s)=>sum+s.damage,0)+r.omitted===r.damage)));
      for(const row of v.rows)check(row.observedCasts==null||Array.isArray(row.observedCasts)&&row.observedCasts.length<=48&&row.observedCasts.every(c=>c&&Number.isInteger(c.code)&&count(c.count)&&c.count>0&&(c.intervalMs==null||count(c.intervalMs))&&(c.name==null||typeof c.name==="string"&&c.name.length<=128)));
      check(v.castOrder==null||Array.isArray(v.castOrder)&&v.castOrder.length<=256&&v.castOrder.every(x=>Array.isArray(x)&&x.length===2&&Number.isSafeInteger(x[0])&&Number.isInteger(x[1])));
      check(v.deathRecaps==null||Array.isArray(v.deathRecaps)&&v.deathRecaps.length<=8&&v.deathRecaps.every(x=>Array.isArray(x)&&x.length===3&&Number.isSafeInteger(x[0])&&typeof x[1]==="boolean"&&Array.isArray(x[2])&&x[2].length<=128&&x[2].every(e=>Array.isArray(e)&&(e.length===3||e.length===4&&Number.isInteger(e[3]))&&Number.isSafeInteger(e[0])&&Number.isInteger(e[1])&&Number.isFinite(e[2])&&e[2]>=0)));
      check(v.ownTimeline==null||Array.isArray(v.ownTimeline)&&v.ownTimeline.length<=120&&v.ownTimeline.every(b=>Array.isArray(b)&&b.length===4&&b.every(Number.isSafeInteger)&&b[1]>=0&&b[2]>=0&&b[3]>=0&&b[3]<=b[2]));
      if(v.ownTimeline!=null){
        const own=v.rows.find(r=>r.own===true);
        check(validTimeline(v.ownTimeline,4)&&v.ownTimeline.reduce((n,b)=>n+b[1],0)<=(own?.damage||0));
        if(own?.hits!=null)check(v.ownTimeline.reduce((n,b)=>n+b[2],0)<=own.hits);
        if(own?.crits!=null)check(v.ownTimeline.reduce((n,b)=>n+b[3],0)<=own.crits);
        if(v.timeline!=null){const group=new Map(v.timeline);check(v.ownTimeline.every(b=>group.has(b[0])&&b[1]<=group.get(b[0])));}
      }
      check(v.deathSkillNames==null||typeof v.deathSkillNames==="object"&&!Array.isArray(v.deathSkillNames)&&Object.keys(v.deathSkillNames).length<=64&&Object.entries(v.deathSkillNames).every(([k,n])=>/^\d{1,10}$/.test(k)&&(n==null||typeof n==="string"&&n.length<=256)));
      check(JSON.stringify(v).length<=1048576);
    }
    return data.records;
  }
  return {open,fightKey,writer,finalBacklog,parseBackup,importCandidate,capacity};
})();
