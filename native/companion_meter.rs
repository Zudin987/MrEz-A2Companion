// Bounded, opt-in, local-only PvE meter. Fixed-size aggregate time buckets, no raw packets.
use std::collections::{BTreeMap,VecDeque};
use serde_json::{json,Value};
const TARGETS:usize=8;
const ACTORS:usize=20;
const SKILLS:usize=96;
const CAST_ORDER:usize=256;
const INCOMING_RECENT:usize=128;
const DEATH_RECAPS:usize=8;
const IDLE:i64=60_000;
const LIVE_BOSS_IDLE:i64=300_000;
const BOSS_FOCUS_HOLD:i64=2_000;
const BOSS_LOCAL_RECENT:i64=20_000;
const DUMMY_IDLE:i64=10_000;
const EXTENDED_ACTORS:usize=32;
const PENDING_MISSES:usize=256;
const PENDING_DAMAGE:usize=128;
const PENDING_MS:i64=3000;
const SUMMON_CANDIDATES:usize=64;
const PARTY_CAST_SKILLS:usize=48;
const STAGGER_WINDOWS:usize=6;
const STAGGER_SKILLS:usize=16;
#[derive(Default)]
struct StaggerActor{damage:i64,skills:BTreeMap<i32,i64>,omitted:i64}
struct StaggerWindow{start:i64,end:Option<i64>,complete:bool,rows:BTreeMap<i32,StaggerActor>}
impl StaggerWindow{
 fn add(&mut self,actor:i32,skill:i32,amount:i32,cap:usize){
  if !self.rows.contains_key(&actor)&&self.rows.len()>=cap{self.complete=false;return}
  let a=self.rows.entry(actor).or_default();
  a.damage=a.damage.saturating_add(i64::from(amount));
  if a.skills.contains_key(&skill)||a.skills.len()<STAGGER_SKILLS{let n=a.skills.entry(skill).or_default();*n=n.saturating_add(i64::from(amount));}
  else{a.omitted=a.omitted.saturating_add(i64::from(amount));}
 }
}

const BOSS_EVIDENCE_MS:i64=30_000;
// Global 2.0.17 NpcData ActiveSkillList, audited against A2Tools boss_skills.json.
// Only closed Ludra maps; the reactor has one listed skill, so cannot meet the
// distinct-skill threshold. Never infer a player or a boss outside these maps.
fn ludra_skill_owner(map:i32,skill:i32)->Option<(i32,u8)>{
 let codes=match map{600081=>[2301030,2301031,2301032,2301038],600082=>[2301006,2301007,2301008,2301014],600083=>[2300282,2300283,2300284,2300290],_=>return None};
 let lists:&[&[i32]]=&[&[1802690,1802700,1802710,1802720,1802730,1802740,1802750,1802760,1802800,1802810,1802820,1802840,1802860],&[1801800,1801810,1801820,1801830,1801840,1801850,1801860],&[1802510,1802515,1802520,1802530,1802540,1802550,1802555,1802570,1802580],&[1803000]];
 let exact=lists.iter().enumerate().find_map(|(i,l)|l.iter().position(|s|*s==skill).map(|j|(codes[i],l.iter().position(|s|*s-*s%10==l[j]-l[j]%10).unwrap_or(j) as u8)));
 exact.or_else(||lists.iter().enumerate().find_map(|(i,l)|l.iter().position(|s|*s==skill-skill%10).map(|j|(codes[i],l.iter().position(|s|*s-*s%10==l[j]-l[j]%10).unwrap_or(j) as u8))))
}
#[derive(Default)]
struct BossEvidence{attacked:Option<i64>,last:i64,npc:i32,skills:u16,conflict:bool}
#[derive(Clone,Copy,Debug,PartialEq,Eq)]
pub(super) struct Policy{pub dungeon:bool,pub dummy:bool,pub world:bool,pub abyss:bool,pub scope:u8,pub targets:u8,pub protect:bool,pub frames:bool,pub dummy_seconds:u32}
impl Default for Policy{fn default()->Self{Self{dungeon:true,dummy:true,world:false,abyss:false,scope:1,targets:0,protect:true,frames:false,dummy_seconds:0}}}
// Pinned client NPC catalog: Nightmare and Ascension Trial boss maps are outside
// the 600000-series expedition/raid range. Keep explicit IDs, not a broad 910000 wildcard.
// https://aion2.gaming.tools/maps/dungeon/bosschallenge
// https://aion2.gaming.tools/maps/dungeon/awaken
// Map-specific closed raid bosses, not adds or open-world NPCs.
pub(super) fn ludra_boss(map:i32,npc:i32)->bool{match map{
 600081=>matches!(npc,2301030|2301031|2301032|2301038),
 600082=>matches!(npc,2301006|2301007|2301008|2301014),
 600083=>matches!(npc,2300282|2300283|2300284|2300290),
 _=>false
}}
fn ludra_split_npc(npc:i32)->bool{matches!(npc,2301030|2301031|2301006|2301007|2300282|2300283)}
fn ludra_boss_npc(npc:i32)->bool{[600081,600082,600083].iter().any(|&map|ludra_boss(map,npc))}
pub(super) fn dungeon_map(map:i32)->bool{(600_000..700_000).contains(&map)||matches!(map,200003|910011|910012|910013|910014|910015|910016|910021|910022|910023|910024|910025|910026|910031|910032|910033|910034|910035|910036|910041|910042|910043|910044|910045|910046|910051|910052|910053|910054|910055|910056|910057|910061|910062|910063|910064|910065|910066|910067)}
impl Policy{
 pub fn parse(v:&Value)->Self{let d=Self::default();Self{dungeon:v["dungeon"].as_bool().unwrap_or(d.dungeon),dummy:v["dummy"].as_bool().unwrap_or(d.dummy),world:v["world"].as_bool().unwrap_or(false),abyss:v["abyss"].as_bool().unwrap_or(false),scope:match v["scope"].as_str(){Some("self")=>0,Some("nearby")=>2,_=>1},targets:match v["targets"].as_str(){Some("current")=>1,Some("all")=>2,_=>0},protect:true,frames:false,dummy_seconds:v["dummySeconds"].as_u64().filter(|n|matches!(*n,0|30|60|120|180|300)).unwrap_or(0) as u32}}
 pub fn area(self,map:Option<i32>,dummy:bool)->bool{match map{Some(190)=>false,Some(20..=23)=>self.abyss&&!dummy,Some(m) if m>0=>if dummy{self.dummy}else if dungeon_map(m){self.dungeon}else{self.world&&super::is_open_world_map(m)},_=>false}}
 pub fn eligible(self,map:Option<i32>,dummy:bool,boss:bool)->bool{self.area(map,dummy)&&(dummy||boss||self.targets!=0)}
 pub fn actor(self,own:bool,party:bool,known:bool,_dummy:bool)->bool{own||(self.scope>=1&&party)||(self.scope==2&&known)}
 pub fn label(self)->&'static str{match self.scope{0=>"self",2=>"nearby",_=>"party"}}
}
pub(super) fn allowed(map:Option<i32>,dummy:bool)->bool{map.is_some_and(|m| m>0 && m!=190 && !(20..=23).contains(&m) && (dungeon_map(m)||dummy))}
pub(super) fn eligible(map:Option<i32>,dummy:bool,boss:bool)->bool{allowed(map,dummy)&&(dummy||boss)}
// Bounded trailing window. At most 99 ms of boundary uncertainty.
struct Recent { buckets:[(i64,i64);50] }
impl Default for Recent {
 fn default()->Self { Self { buckets:[(0,0);50] } }
}
impl Recent {
 fn add(&mut self,at:i64,amount:i64) {
  let tick=at.div_euclid(100);
  let b=&mut self.buckets[tick.rem_euclid(50) as usize];
  if b.0>tick{return}
  if b.0!=tick{*b=(tick,0);}
  b.1=b.1.saturating_add(amount);
 }
 fn dps(&self,now:i64,start:i64)->f64 {
  let tick=now.div_euclid(100);
  let total=self.buckets.iter().filter(|(t,_)|*t<=tick&&tick-*t<50)
    .fold(0i64,|n,(_,v)|n.saturating_add(*v));
  total as f64*1000.0/now.saturating_sub(start).clamp(1000,5000) as f64
 }
}
// Compact versioned wire format: decoded events, direct events, critical,
// double, perfect, multi-proc, front, back, shield, parry, perfect block,
// direct primary damage, direct extra multi-hit damage, DoT total,
// critical primary damage, noncritical primary damage, invalid split count.
#[derive(Clone,Copy)]
pub(super) struct DecodedHit { flags:u8, extra:i32 }
impl DecodedHit{
 pub(super) fn from_packet(p:&crate::entity::damage_packet::ParsedDamagePacket)->Self{
  use crate::entity::special_damage::SpecialDamage::*;
  let mut flags=0u8;
  for (flag,bit) in [(Critical,0),(Double,1),(Perfect,2),(Frontal,3),(Back,4),(ShieldBlock,5),(Parry,6),(PerfectBlock,7)]{
   if p.specials().contains(&flag){flags|=1<<bit;}
  }
  Self{flags,extra:p.multi_hit_damage()}
 }
}
#[derive(Clone,Copy,Default)]
struct Effects([u64;17]);
impl Effects{
 fn add(&mut self,amount:i32,dot:bool,multi:u32,decoded:Option<DecodedHit>){
  let Some(d)=decoded else{return};
  let e=&mut self.0;e[0]=e[0].saturating_add(1);
  let total=amount as u64;
  if dot{e[13]=e[13].saturating_add(total);return;}
  e[1]=e[1].saturating_add(1);
  for (bit,index) in [(0,2),(1,3),(2,4),(3,6),(4,7),(5,8),(6,9),(7,10)]{
   if d.flags&(1<<bit)!=0{e[index]=e[index].saturating_add(1);}
  }
  if multi>0{e[5]=e[5].saturating_add(1);}
  if d.extra<0||d.extra>amount{e[16]=e[16].saturating_add(1);return;}
  let extra=d.extra as u64;let primary=total-extra;
  e[11]=e[11].saturating_add(primary);e[12]=e[12].saturating_add(extra);
  let i=if d.flags&1!=0{14}else{15};e[i]=e[i].saturating_add(primary);
 }
 fn wire(&self)->Option<&[u64;17]>{(self.0[0]>0).then_some(&self.0)}
}
#[derive(Clone,Copy,Default)]
struct Skill { effects:Effects, multi_hits:u64, damage:i64, hits:u64, crits:u64, misses:u64, resists:u64, max:i32 }
// Copy bounded primitive skill aggregates under the capture read guard; build
// the expensive JSON objects after that guard has been released.
pub(super) struct SnapshotDraft {
 pub(super) report:Value,
 skill_rows:Vec<(usize,Vec<((i32,bool),Skill)>)>,
}
impl SnapshotDraft {
 pub(super) fn finish(mut self)->Value{
  if let Some(rows)=self.report["rows"].as_array_mut(){
   for (index,skills) in self.skill_rows {
    rows[index]["skills"]=Value::Array(skills.into_iter().map(|((code,dot),s)|json!({"code":code,"dot":dot,"effectsV1":s.effects.wire(),"multiHits":s.multi_hits,"damage":s.damage,"hits":s.hits,"crits":s.crits,"misses":s.misses,"resists":s.resists,"max":s.max})).collect());
   }
  }
  self.report
 }
}
#[derive(Default)]
struct Activity {
 buckets:[(i64,i64);30], window_sums:[i64;3], peaks:[i64;3], active:u64, last:Option<i64>, gap:i64, sealed_last:Option<i64>, sealed_gap:i64, incomplete:bool
}
impl Activity {
 // One occupied second per damage bucket. No inference about boss immunity.
 fn record(&mut self,at:i64,amount:i64){
  if amount<=0{return;}
  let sec=at.div_euclid(1000);
  if self.last.is_some_and(|last|sec<last-29){self.incomplete=true;return}
  // Finalize only seconds outside the correction window. A late occupied
  // second may split any gap that is still in the ring.
  if let Some(last)=self.last.filter(|last|sec>*last){
   for t in last-29..=last.min(sec-30){
    let (time,value)=self.buckets[t.rem_euclid(30) as usize];
    if time==t&&value>0{
     if let Some(prev)=self.sealed_last{self.sealed_gap=self.sealed_gap.max(t-prev-1);}
     self.sealed_last=Some(t);
    }
   }
  }
  let slot=sec.rem_euclid(30) as usize;
  if self.buckets[slot].0!=sec||self.buckets[slot].1==0{
   self.active+=1;
   self.buckets[slot]=(sec,0);

  }
  let previous=self.last;
  let latest=previous.unwrap_or(sec).max(sec);
  self.last=Some(latest);
  let new_bucket=self.buckets[slot].1==0;
  let before=self.buckets[slot].1;
  self.buckets[slot].1=before.saturating_add(amount);
  if new_bucket {
   let mut prev=self.sealed_last;self.gap=self.sealed_gap;
   for t in latest-29..=latest{
    let (time,value)=self.buckets[t.rem_euclid(30) as usize];
    if time==t&&value>0{
     if let Some(p)=prev{self.gap=self.gap.max(t-p-1);}
     prev=Some(t);
    }
   }
  }
  // Damage is positive. While the window anchor has not moved, an accepted
  // hit can only add to the affected windows (including late observations).
  // Rebuild from the ring only on the first hit / a new second, rather than
  // scanning 30 buckets for every hit during a multi-hit burst.
  if previous==Some(latest){
   let delta=self.buckets[slot].1-before;
   let age=latest-sec;
   for (i,width) in [5,10,30].into_iter().enumerate(){
    if age<width{self.window_sums[i]=self.window_sums[i].saturating_add(delta);}
   }
  }else{
   let mut sum=0i64;
   for offset in 0..30 {
    let t=latest-offset;
    let (time,value)=self.buckets[t.rem_euclid(30) as usize];
    if time==t{sum=sum.saturating_add(value);}
    if let Some(k)=match offset{4=>Some(0),9=>Some(1),29=>Some(2),_=>None}{self.window_sums[k]=sum;}
   }
  }
  for i in 0..3{self.peaks[i]=self.peaks[i].max(self.window_sums[i]);}
 }
}
#[derive(Default)]
struct Actor { casts:BTreeMap<i32,(u32,u8,i64,i64)>, player_key:Option<(u16,u64)>, heals:BTreeMap<(i32,bool),i64>, recipients:BTreeMap<i32,i64>, dirty:std::sync::atomic::AtomicBool, activity:Option<Box<Activity>>, dead_at:Option<i64>, dead_ms:i64, first:Option<i64>, effects:Effects, healing:i64, damage_taken:i64, multi_hits:u64, priority:u8, name:String, job:String, cp:Option<i64>, own:bool, damage:i64, hits:u64, crits:u64, misses:u64, resists:u64, skills:BTreeMap<(i32,bool),Skill>, omitted:i64, dead:bool, deaths:u32, recent:Recent }
struct Fight { disappeared:bool, boss_casts:VecDeque<(i64,i32,u8)>, stagger_windows:VecDeque<StaggerWindow>, own_direct:Option<i64>, disengaged:bool, await_pull:bool, retry_probe:bool, reset_at:Option<i64>, roster:Option<(u64,usize,bool,bool)>, roster_changed:bool, capture_loss:bool, opened:i64, finished:Option<i64>, cap:usize, fallen:std::collections::BTreeSet<String>, initial_hp:Option<f64>, own_casts:BTreeMap<i32,(u32,u8,i64,i64)>, cast_order:VecDeque<(i64,i32)>, cast_order_partial:bool, incoming_recent:VecDeque<(i64,i32,i64,i32)>, incoming_partial:bool, death_recaps:VecDeque<(i64,bool,Vec<(i64,i32,i64,i32)>)>, own_timeline:BTreeMap<i64,(i64,u64,u64)>, own_timeline_partial:bool, boss:bool, observed_omitted:i64, timeline:VecDeque<(i64,i64)>, start:i64, last:i64, npc:i32, actors:BTreeMap<i32,Actor>, truncated:bool, dummy:bool, ended:bool, direct:i64, hp:Option<(f64,i64)>, hp_raw:Option<(i64,i64)>, hp_samples:VecDeque<(i64,i64)>, last_hp_loss:Option<i64>, attempt:u32, outcome:Option<&'static str> }
#[derive(Default)]
pub(super) struct Meter { summon_candidates:BTreeMap<i32,i64>, boss_evidence:BTreeMap<i32,BossEvidence>, inferred_bosses:BTreeMap<i32,i32>, roster:Option<(u64,usize,bool,bool)>, pending_loss:BTreeMap<(i32,i32),i64>, party_vitals:BTreeMap<i32,(String,i64,i64,i64)>, last_focus:std::sync::atomic::AtomicI32, last_idle:std::sync::atomic::AtomicBool, checkpoint:std::sync::atomic::AtomicI64, compact_only:bool, detail_ids:[Option<i32>;2], pending_damage:BTreeMap<i32,VecDeque<(Hit,u32,bool,bool,Option<DecodedHit>)>>, pending_misses:BTreeMap<(i32,i32,i32),(i64,u64,u64)>, policy:Policy, locked:Option<i32>, fights:BTreeMap<i32,Fight>, focus:Option<i32>, ludra_local_split:Option<(i32,i64)>, own_at:i64, attempts:BTreeMap<i32,u32> }
pub(super) struct Hit {pub target:i32,pub npc:i32,pub actor:i32,pub name:String,pub job:String,pub cp:Option<i64>,pub own:bool,pub at:i64,pub skill:i32,pub dot:bool,pub amount:i32,pub crit:bool,pub dummy:bool}
impl Fight {
 fn idle_limit(&self)->i64{if self.boss&&!self.dummy&&(!self.disengaged||self.disappeared)&&self.hp_raw.is_some_and(|(hp,max)|hp>0&&hp<max){LIVE_BOSS_IDLE}else{IDLE}}
 fn expired(&self,at:i64,seconds:u32)->bool {
  if !self.dummy {return at.saturating_sub(self.last)>=self.idle_limit()}
  if seconds>0 {return at.saturating_sub(self.start)>=i64::from(seconds)*1000}
  at.saturating_sub(self.direct)>=DUMMY_IDLE
 }
}
impl Meter {
 pub(super) fn party_context(&mut self,generation:u64,size:usize,confirmed:bool,solo:bool){
  self.roster=Some((generation,size,confirmed,solo));
 }
 pub(super) fn party_roster_changed(&mut self,now:i64){
  if self.policy.scope!=1{return;}
  let seconds=self.policy.dummy_seconds;
  for f in self.fights.values_mut(){if !f.ended&&!f.expired(now,seconds){f.roster_changed=true;}}
 }
 pub fn clear(&mut self){let policy=self.policy;let compact_only=self.compact_only;*self=Self{policy,compact_only,..Self::default()};}
 pub fn party_hp(&mut self,id:i32,name:&str,server:i64,hp:i64,at:i64){if !self.policy.frames||server<=0||hp<0{return}self.party_vitals.retain(|_,(_,_,_,seen)|at.saturating_sub(*seen)<=5000);if self.party_vitals.len()>=EXTENDED_ACTORS&&!self.party_vitals.contains_key(&id){return}self.party_vitals.insert(id,(name.to_owned(),server,hp,at));}
 pub(super) fn party_actor_key(&mut self,target:i32,id:i32,key:Option<(u16,u64)>){
  if let Some(f)=self.fights.get_mut(&target){
   if let Some(a)=f.actors.get_mut(&id){
    if let Some(key)=key{if a.player_key.is_some_and(|prior|prior!=key){f.capture_loss=true;a.player_key=None;}else if !f.capture_loss{a.player_key=Some(key);}}
   }
  }
 }
 pub fn party_vitals(&self)->&BTreeMap<i32,(String,i64,i64,i64)>{&self.party_vitals}
 pub fn resources(&self)->(usize,usize,usize){
  let actors=self.fights.values().flat_map(|f|f.actors.values());
  (actors.clone().count(),actors.map(|a|a.skills.len()).sum(),self.pending_damage.values().map(VecDeque::len).sum())
 }
 pub fn encounter(&self,target:i32)->Option<String>{
  self.fights.get(&target).filter(|f|!f.ended).map(|f|format!("{}:{}",target,f.opened))
 }
 pub fn set_record(&mut self,record:bool){if !record&&!self.compact_only{for f in self.fights.values_mut(){
  for a in f.actors.values_mut(){a.heals.clear();a.recipients.clear();a.casts.clear();}
  f.boss_casts.clear();f.stagger_windows.clear();f.own_timeline.clear();f.own_timeline_partial=true;f.cast_order.clear();f.cast_order_partial=true;f.incoming_recent.clear();f.incoming_partial=true;f.death_recaps.clear();}}self.compact_only=!record;}
 pub fn watch_details(&mut self,ids:[Option<i32>;2]){self.detail_ids=ids;}
 pub fn set_policy(&mut self,p:Policy){if p!=self.policy{self.policy=p;self.clear();}}
 pub fn has_active_fight(&self,now:i64)->bool{self.fights.values().any(|f|!f.ended&&!f.expired(now,self.policy.dummy_seconds))}
 pub fn select(&mut self,id:Option<i32>)->bool{if let Some(id)=id{if !self.fights.contains_key(&id){return false}self.focus=Some(id);}self.locked=id;true}
 pub fn note(&mut self,h:Hit){let priority=if h.own{2}else{1};self.note_scoped(h,priority,true,false);}
 pub fn note_scoped(&mut self,h:Hit,priority:u8,boss:bool,abyss:bool){self.note_scoped_multi(h,priority,boss,abyss,0);}
 // Only already-classified players awaiting identity/roster evidence enter this
 // bounded buffer. Never attribute their damage without a later in-scope hit.
 fn mark_capture_loss(&mut self,h:&Hit){self.mark_capture_loss_at(h.target,h.npc,h.at);}
 fn mark_capture_loss_at(&mut self,target:i32,npc:i32,at:i64){
  let seconds=self.policy.dummy_seconds;
  if let Some(f)=self.fights.get_mut(&target).filter(|f|!f.ended&&f.npc==npc&&at>=f.start.saturating_sub(if f.dummy{if seconds>0{0}else{DUMMY_IDLE}}else{IDLE})&&!f.expired(at,seconds)){f.capture_loss=true;return}
  let key=(target,npc);
  if !self.pending_loss.contains_key(&key)&&self.pending_loss.len()>=32{
   if let Some(old)=self.pending_loss.iter().min_by_key(|(_,at)|**at).map(|(k,_)|*k){self.pending_loss.remove(&old);}
  }
  let stored=self.pending_loss.entry(key).or_insert(at);*stored=(*stored).max(at);
 }
 pub fn note_unresolved(&mut self,h:Hit,multi:u32,boss:bool,abyss:bool){self.note_unresolved_decoded(h,multi,boss,abyss,None);}
 pub fn note_unresolved_decoded(&mut self,h:Hit,multi:u32,boss:bool,abyss:bool,decoded:Option<DecodedHit>){
  if h.amount<=0||self.policy.scope==0&&!self.summon_candidates.contains_key(&h.actor){return;}
  let mut count=0;
  let mut lost=Vec::new();
  self.pending_damage.retain(|_,q|{q.retain(|(p,_,_,_,_)|{let keep=h.at.saturating_sub(p.at)<=PENDING_MS;if !keep{lost.push((p.target,p.npc,p.at));}keep});count+=q.len();!q.is_empty()});
  for (target,npc,at) in lost{self.mark_capture_loss_at(target,npc,at);}
  if count>=PENDING_DAMAGE{
   if let Some((&id,_))=self.pending_damage.iter().min_by_key(|(_,q)|q.front().map(|p|p.0.at)){
    let dropped=self.pending_damage.get_mut(&id).and_then(VecDeque::pop_front);if self.pending_damage.get(&id).is_some_and(VecDeque::is_empty){self.pending_damage.remove(&id);}if let Some((p,_,_,_,_))=dropped{self.mark_capture_loss(&p);}
   }
  }
  self.pending_damage.entry(h.actor).or_default().push_back((h,multi,boss,abyss,decoded));
 }
 fn clear_pending_target(&mut self,id:i32){
  self.pending_damage.retain(|_,q|{q.retain(|(h,_,_,_,_)|h.target!=id);!q.is_empty()});
 }
 pub fn note_scoped_multi(&mut self,h:Hit,priority:u8,boss:bool,abyss:bool,multi:u32){self.note_scoped_decoded(h,priority,boss,abyss,multi,None);}
 pub fn note_scoped_decoded(&mut self,h:Hit,priority:u8,boss:bool,abyss:bool,multi:u32,decoded:Option<DecodedHit>) {
  if let Some(mut pending)=self.pending_damage.remove(&h.actor){
   let len=pending.len();
   for _ in 0..len{
    let Some((mut p,m,pboss,pabyss,d))=pending.pop_front()else{break};
    if h.at.saturating_sub(p.at)>PENDING_MS{self.mark_capture_loss(&p);continue;}
    if p.target==h.target&&p.npc==h.npc&&p.at<=h.at&&self.fights.get(&p.target).is_none_or(|f|!f.ended&&f.npc==p.npc&&!f.await_pull){
     p.name=h.name.clone();p.job=h.job.clone();p.cp=h.cp;p.own=h.own;self.note_scoped_inner(p,priority,pboss,pabyss,m,d);
    }else if p.target==h.target&&p.at<=h.at{self.mark_capture_loss(&p);}else{pending.push_back((p,m,pboss,pabyss,d));}
   }
   if !pending.is_empty(){self.pending_damage.insert(h.actor,pending);}
  }
  self.note_scoped_inner(h,priority,boss,abyss,multi,decoded);
 }
 fn note_scoped_inner(&mut self,h:Hit,priority:u8,boss:bool,abyss:bool,multi:u32,decoded:Option<DecodedHit>) {
  let cap=if self.policy.scope==2 && !(abyss&&self.policy.protect){EXTENDED_ACTORS}else{ACTORS};
  if self.policy.targets==1&&self.focus!=Some(h.target)&&(!h.own||h.dot)&&!(boss&&ludra_boss_npc(h.npc)){return;}
  // A timed run has a fixed opening even when older observations arrive late.
  if h.dummy&&self.policy.dummy_seconds>0&&self.fights.get(&h.target).is_some_and(|f|h.at<f.start){return;}
  if h.dummy&&self.policy.dummy_seconds>0&&self.fights.get(&h.target).is_some_and(|f|!f.ended&&h.at.saturating_sub(f.start)>=i64::from(self.policy.dummy_seconds)*1000){if let Some(f)=self.fights.get_mut(&h.target){f.ended=true;f.outcome=Some("timed");}return;}
  if h.dummy&&self.policy.dummy_seconds>0&&self.fights.get(&h.target).is_some_and(|f|f.outcome==Some("timed")){return;}

  if h.amount<=0 || (!h.own&&(self.policy.scope==0||self.policy.scope==1&&priority==0&&!(boss&&!h.dummy&&ludra_boss_npc(h.npc)))) || (h.dummy && h.dot && !self.fights.contains_key(&h.target)){return}
  if h.dummy && self.policy.dummy_seconds==0 && !h.dot && self.fights.get(&h.target).is_some_and(|f|h.at.saturating_sub(f.direct)>=DUMMY_IDLE){self.fights.remove(&h.target);}
  if h.dummy && self.policy.dummy_seconds==0 && h.dot && self.fights.get(&h.target).is_some_and(|f|h.at.saturating_sub(f.direct)>=DUMMY_IDLE){return}
  // Single-target combat never needs to scan the fight map for unrelated stale targets.
   if self.fights.len()>1||!self.fights.contains_key(&h.target){let focus=self.focus;let locked=self.locked;let seconds=self.policy.dummy_seconds;self.fights.retain(|id,f|Some(*id)==focus||Some(*id)==locked||*id==h.target||!f.expired(h.at,seconds));}
  if !self.fights.contains_key(&h.target)&&self.fights.len()>=TARGETS {
   if let Some(id)=self.fights.iter().filter(|(id,_)|Some(**id)!=self.focus).min_by_key(|(id,f)|(f.last,**id)).map(|(&id,_)|id){self.fights.remove(&id);}
  }
  if self.fights.get(&h.target).is_some_and(|f|f.reset_at.is_some_and(|at|h.at<=at)){return;}
  // Recover only after a confirmed reset; a remote or periodic hit cannot unlock it.
  if self.fights.get(&h.target).is_some_and(|f|f.await_pull&&h.own&&!h.dot&&f.npc==h.npc&&h.at.saturating_sub(f.reset_at.unwrap_or(f.last))>=10_000){
   if let Some(f)=self.fights.get_mut(&h.target){f.await_pull=false;}
  }
  if self.fights.get(&h.target).is_some_and(|f|f.await_pull||f.ended&&(h.dot||h.at.saturating_sub(f.last)<1000)){return}
  // Discard a lone remote post-reset poke only with observed near-full HP,
  // a quiet gap and a subsequent local direct hit. Normal long phases stay intact.
  let retry=self.fights.get(&h.target).is_some_and(|f|f.retry_probe&&!f.ended&&h.own&&!h.dot&&f.npc==h.npc&&h.at.saturating_sub(f.last)>=10_000&&f.actors.len()==1&&f.actors.values().all(|a|!a.own&&a.hits==1)&&f.hp_raw.is_some_and(|(hp,max)|i128::from(hp)*1000>=i128::from(max)*995)&&f.hp.is_some_and(|(_,at)|at>=f.last&&at<=h.at));
  let after_reset=self.fights.get(&h.target).is_some_and(|f|f.outcome==Some("reset")&&f.npc==h.npc);
  let new=retry||self.fights.get(&h.target).is_none_or(|f|f.ended||(!(h.dummy&&self.policy.dummy_seconds>0)&&f.expired(h.at,self.policy.dummy_seconds))||f.npc!=h.npc);
  if new && h.dummy && h.dot {return}
  if new {
   if !self.attempts.contains_key(&h.npc)&&self.attempts.len()>=64{self.attempts.clear();}
   let attempt=self.attempts.entry(h.npc).or_default();*attempt=attempt.saturating_add(1);
   let capture_loss=self.pending_loss.remove(&(h.target,h.npc)).is_some_and(|at|h.at.saturating_sub(at)<(if h.dummy{DUMMY_IDLE}else{IDLE})&&at<=h.at)||self.inferred_bosses.get(&h.target)==Some(&h.npc);
   self.fights.insert(h.target,Fight{disappeared:false,boss_casts:VecDeque::new(),stagger_windows:VecDeque::new(),own_direct:None,disengaged:false,await_pull:false,retry_probe:after_reset&&!h.own,reset_at:None,roster:self.roster,roster_changed:false,capture_loss,opened:h.at,finished:None,cap,fallen:Default::default(),initial_hp:None,own_casts:BTreeMap::new(),cast_order:VecDeque::new(),cast_order_partial:self.compact_only,incoming_recent:VecDeque::new(),incoming_partial:self.compact_only,death_recaps:VecDeque::new(),own_timeline:BTreeMap::new(),own_timeline_partial:self.compact_only,boss,observed_omitted:0,timeline:VecDeque::new(),start:h.at,last:h.at,npc:h.npc,actors:BTreeMap::new(),truncated:false,dummy:h.dummy,ended:false,direct:h.at,hp:None,hp_raw:None,hp_samples:VecDeque::new(),last_hp_loss:None,attempt:*attempt,outcome:None});
  }
  let Some(f)=self.fights.get_mut(&h.target) else{return};
  if self.policy.scope==1&&f.roster!=self.roster{f.roster_changed=true;}
  if !f.actors.contains_key(&h.actor)&&f.actors.len()>=cap{f.truncated=true;let evict=f.actors.iter().filter(|(_,a)|a.priority<priority).min_by_key(|(id,a)|(a.priority,a.damage,**id)).map(|(&id,_)|id);if let Some(id)=evict{if let Some(a)=f.actors.remove(&id){f.observed_omitted=f.observed_omitted.saturating_add(a.damage);}}else{f.observed_omitted=f.observed_omitted.saturating_add(i64::from(h.amount));return;}}
  if !h.dot{f.direct=f.direct.max(h.at);if h.own{f.own_direct=Some(f.own_direct.map_or(h.at,|at|at.max(h.at)));}}
  // Recover earlier damage without renaming a fight already sent to history.
  if !f.dummy || self.policy.dummy_seconds==0 { f.start=f.start.min(h.at); }
  f.last=f.last.max(h.at);f.disappeared=false;
  let a=f.actors.entry(h.actor).or_default();a.dirty.store(true,std::sync::atomic::Ordering::Relaxed);
  a.first=Some(a.first.unwrap_or(h.at).min(h.at));
  if h.own{a.activity.get_or_insert_with(Default::default).record(h.at,i64::from(h.amount));}
  a.effects.add(h.amount,h.dot,multi,decoded);
  a.priority=a.priority.max(priority);a.name=h.name;if !h.job.is_empty(){a.job=h.job;}if h.cp.is_some(){a.cp=h.cp;}a.own=h.own;
  a.damage=a.damage.saturating_add(i64::from(h.amount));a.recent.add(h.at,i64::from(h.amount));
  a.multi_hits=a.multi_hits.saturating_add(u64::from(multi));a.hits=a.hits.saturating_add(1);a.crits=a.crits.saturating_add(u64::from(h.crit));
  let key=(h.skill,h.dot);
  if a.skills.contains_key(&key)||a.skills.len()<(if priority==0{24}else{SKILLS}) {
   let s=a.skills.entry(key).or_default();s.effects.add(h.amount,h.dot,multi,decoded);s.damage=s.damage.saturating_add(i64::from(h.amount));s.multi_hits=s.multi_hits.saturating_add(u64::from(multi));s.hits=s.hits.saturating_add(1);s.crits=s.crits.saturating_add(u64::from(h.crit));s.max=s.max.max(h.amount);
  }else{a.omitted=a.omitted.saturating_add(i64::from(h.amount));}
  if self.pending_misses.range((h.target,h.actor,i32::MIN)..=(h.target,h.actor,i32::MAX)).next().is_some(){
  self.pending_misses.retain(|&(target,actor,skill), (at,miss,resist)|{if h.at.saturating_sub(*at)>PENDING_MS{return false;}if target==h.target&&actor==h.actor&&h.at>=*at{a.misses=a.misses.saturating_add(*miss);a.resists=a.resists.saturating_add(*resist);if a.skills.contains_key(&(skill,false))||a.skills.len()<(if priority==0{24}else{SKILLS}){let s=a.skills.entry((skill,false)).or_default();s.misses=s.misses.saturating_add(*miss);s.resists=s.resists.saturating_add(*resist);}return false;}true});}
  if !self.compact_only{
   if let Some(w)=f.stagger_windows.iter_mut().rev().find(|w|h.at>=w.start&&w.end.is_none_or(|end|h.at<end)){if priority>=1{w.add(h.actor,h.skill,h.amount,f.cap.min(12));}else{w.complete=false;}}
  }
  // Keep only observed buckets. A gap in capture is not a measured zero.
  let bucket=h.at.div_euclid(5000)*5000;
  let cutoff=f.last.div_euclid(5000)*5000-595000;
  while f.timeline.front().is_some_and(|(t,_)|*t<cutoff){f.timeline.pop_front();}
  if bucket>=cutoff {
   let amount=i64::from(h.amount);
   if f.timeline.back().is_none_or(|(t,_)|*t<bucket){
    f.timeline.push_back((bucket,amount));
   }else if let Some((_,d))=f.timeline.iter_mut().rev().find(|(t,_)|*t==bucket){
    *d=d.saturating_add(amount);
   }else{
    let i=f.timeline.partition_point(|(t,_)|*t<bucket);
    f.timeline.insert(i,(bucket,amount));
   }
  }
  if h.own&&!self.compact_only{while f.own_timeline.first_key_value().is_some_and(|(at,_)|*at<cutoff){f.own_timeline.pop_first();}if bucket>=cutoff{let v=f.own_timeline.entry(bucket).or_default();v.0=v.0.saturating_add(i64::from(h.amount));v.1=v.1.saturating_add(1);v.2=v.2.saturating_add(u64::from(h.crit));}}
  // A ten-member force may engage two bosses simultaneously. Keep the
  // player's arena, while retaining bounded opening hits for either target.
  if boss&&ludra_split_npc(h.npc){
   if h.own&&!h.dot{self.note_ludra_local_incoming(h.target,h.npc,h.at);}
   if self.locked.is_none()&&self.ludra_local_split.is_some_and(|(id,_)|id==h.target){self.focus=Some(h.target);}
   return;
  }
  if h.own&&boss&&!h.dot{self.ludra_local_split=None;}
  // Only Boss mode changes its automatic focus. Current target, All PvE,
  // training dummies and explicit user locks retain their existing behaviour.
  if self.policy.targets==0&&boss&&!h.dummy&&self.focus.is_none_or(|id|self.fights.get(&id).is_none_or(|f|f.boss&&!f.dummy)){
   if h.own{self.own_at=self.own_at.max(h.at);}
   if self.locked.is_none(){self.pick_boss_focus(h.target,h.at);}
   return;
  }
  let keep=self.focus.filter(|id|*id!=h.target).and_then(|id|self.fights.get(&id)).is_some_and(|old|old.boss&&!boss&&!old.ended&&!old.expired(h.at,self.policy.dummy_seconds));
  if h.own{self.own_at=h.at;if self.locked.is_none()&&((self.policy.targets==1&&!h.dot)||self.policy.targets!=1&&!keep||self.focus.is_none()){self.focus=Some(h.target);}}else if self.locked.is_none()&&(self.focus.is_none()||h.at.saturating_sub(self.own_at)>IDLE){self.focus=Some(h.target);}
 }
 // Select from bounded, already captured boss aggregates; no new events or polling.
 fn pick_boss_focus(&mut self,target:i32,at:i64){
  if self.focus==Some(target){return;}
  // A Ludra split target is only selected through its local arena evidence.
  // Remote simultaneous hits cannot steal a still-active local arena.
  if self.focus.is_some_and(|id|self.ludra_local_split.is_some_and(|(local,_)|local==id)&&self.fights.get(&id).is_some_and(|f|!f.ended&&!f.expired(at,self.policy.dummy_seconds))){return;}
  let now=self.fights.values().filter(|f|f.boss&&!f.dummy).map(|f|f.last).max().unwrap_or(at).max(at);
  let seconds=self.policy.dummy_seconds;let shown=self.focus;
  let eligible=|f:&Fight|f.boss&&!f.dummy&&!f.ended&&!f.expired(now,seconds)&&!ludra_split_npc(f.npc);
  let recent=|f:&Fight|f.own_direct.filter(|&t|now.saturating_sub(t)<=BOSS_LOCAL_RECENT);
  let latest=self.fights.values().filter(|f|eligible(f)).filter_map(recent).max();
  if let Some(old)=self.focus.and_then(|id|self.fights.get(&id)).filter(|f|eligible(f)){
   // Anchor to the latest direct local attack; simultaneous AoE and periodic
   // hits do not change the target. Without recent local attacks (e.g. healing),
   // keep the boss as long as it is still receiving observed damage.
   let held=match latest{
    Some(t)=>recent(old).is_some_and(|own|own>=t.saturating_sub(BOSS_FOCUS_HOLD)),
    None=>old.last>=now.saturating_sub(BOSS_FOCUS_HOLD),
   };
   if held{return;}
  }
  if let Some(id)=self.fights.iter().filter(|(_,f)|eligible(f)).max_by_key(|(id,f)|(
   recent(f).unwrap_or(i64::MIN),f.last,Some(**id)==shown,std::cmp::Reverse(**id)
  )).map(|(&id,_)|id){self.focus=Some(id);}
 }
 // Support is observed during the focused encounter, not attributed to a particular
 // buff or skill cast. Never create a new damage actor merely from healing.
 // Only a structurally decoded summon spawn qualifies, not an arbitrary NPC
 // or unknown player. A new entity invalidates prior evidence of that id.
 pub fn forget_actor_evidence(&mut self,actor:i32){
  if self.summon_candidates.remove(&actor).is_some(){self.discard_unresolved_actor(actor);}
  self.boss_evidence.remove(&actor);self.inferred_bosses.remove(&actor);
 }
 pub fn summon_candidate(&mut self,actor:i32,at:i64){
  if actor<=0{return}self.summon_candidates.retain(|_,seen|at.saturating_sub(*seen)<=BOSS_EVIDENCE_MS);
  if self.summon_candidates.len()<SUMMON_CANDIDATES{self.discard_unresolved_actor(actor);self.summon_candidates.insert(actor,at);}
 }
 pub fn is_summon_candidate(&self,actor:i32,at:i64)->bool{self.summon_candidates.get(&actor).is_some_and(|seen|at>=*seen&&at.saturating_sub(*seen)<=BOSS_EVIDENCE_MS)}
 pub fn confirm_summon_owner(&mut self,summon:i32,owner:i32,at:i64){
  if owner<=0||owner==summon||!self.summon_candidates.remove(&summon).is_some_and(|seen|at>=seen&&at.saturating_sub(seen)<=BOSS_EVIDENCE_MS){self.discard_unresolved_actor(summon);return}
  if let Some(mut hits)=self.pending_damage.remove(&summon){
   for (h,_,_,_,_) in &mut hits{h.actor=owner;}
   let q=self.pending_damage.entry(owner).or_default();q.append(&mut hits);
   q.make_contiguous().sort_by_key(|p|p.0.at);
  }
  self.pending_misses.retain(|(_,id,_),_|*id!=summon);
 }
 pub fn discard_unresolved_actor(&mut self,actor:i32){
  if let Some(hits)=self.pending_damage.remove(&actor){for (h,_,_,_,_) in hits{self.mark_capture_loss(&h);}}
  self.pending_misses.retain(|(_,id,_),_|*id!=actor);
 }
 fn boss_evidence(&mut self,id:i32,at:i64)->Option<&mut BossEvidence>{
  if id<=0{return None}
  self.boss_evidence.retain(|_,e|at.saturating_sub(e.last)<=BOSS_EVIDENCE_MS);
  if self.boss_evidence.len()>=16&&!self.boss_evidence.contains_key(&id){return None}
  let e=self.boss_evidence.entry(id).or_default();
  if at<e.last{return None}e.last=at;Some(e)
 }
 pub fn note_unknown_ludra_target(&mut self,map:i32,id:i32,at:i64){
  if matches!(map,600081..=600083){if let Some(e)=self.boss_evidence(id,at){e.attacked=Some(at);}}
 }
 pub fn infer_ludra_boss(&mut self,map:i32,id:i32,skill:i32,at:i64)->Option<i32>{
  let (npc,bit)=ludra_skill_owner(map,skill)?;
  let e=self.boss_evidence(id,at)?;
  if e.npc!=0&&e.npc!=npc{e.conflict=true;}
  e.npc=npc;e.skills|=1u16<<bit;
  if e.conflict||e.skills.count_ones()<3||!e.attacked.is_some_and(|t|at.saturating_sub(t)<=BOSS_EVIDENCE_MS){return None}
  self.boss_evidence.remove(&id);
  if self.inferred_bosses.len()>=16&&!self.inferred_bosses.contains_key(&id){return None}
  self.inferred_bosses.insert(id,npc);self.mark_capture_loss_at(id,npc,at);Some(npc)
 }
 pub fn inferred_boss(&self,id:i32)->Option<i32>{self.inferred_bosses.get(&id).copied()}
 pub fn wants_cast(&self,actor:i32)->bool{
  self.focus.and_then(|id|self.fights.get(&id).map(|f|(id,f))).is_some_and(|(id,f)|!f.ended&&(f.actors.get(&actor).is_some_and(|a|a.own||!self.compact_only&&a.priority>=1)||!self.compact_only&&f.boss&&id==actor))
 }
 pub fn boss_cast(&mut self,id:i32,skill:i32,seq:u8,at:i64){
  if self.compact_only{return}
  let Some(f)=self.fights.get_mut(&id).filter(|f|f.boss&&!f.ended&&at>=f.start&&!f.expired(at,self.policy.dummy_seconds))else{return};
  if f.boss_casts.back().is_some_and(|&(t,code,s)|at<t||code==skill&&s==seq&&at.saturating_sub(t)<1000){return}
  if f.boss_casts.len()>=96{f.boss_casts.pop_front();}
  f.boss_casts.push_back((at,skill,seq));
 }
 pub fn party_cast(&mut self,actor:i32,skill:i32,seq:u8,at:i64){
  if self.compact_only{return}
  let Some(f)=self.focus.and_then(|id|self.fights.get_mut(&id))else{return};
  if f.ended||at<f.start||f.expired(at,self.policy.dummy_seconds){return}
  let Some(a)=f.actors.get_mut(&actor).filter(|a|!a.own&&a.priority>=1)else{return};
  if !a.casts.contains_key(&skill)&&a.casts.len()>=PARTY_CAST_SKILLS{return}
  let row=a.casts.entry(skill).or_insert((0,seq,at,at));
  if row.0>0&&(at<row.2||row.1==seq&&at.saturating_sub(row.2)<1000){return}
  row.0=row.0.saturating_add(1);row.1=seq;row.2=at;
 }

 pub fn own_cast(&mut self,actor:i32,skill:i32,seq:u8,at:i64){
  let Some(f)=self.focus.and_then(|id|self.fights.get_mut(&id))else{return};
  if f.ended||at<f.start||f.expired(at,self.policy.dummy_seconds)||!f.actors.get(&actor).is_some_and(|a|a.own){return}
  if !f.own_casts.contains_key(&skill)&&f.own_casts.len()>=SKILLS{return}
  let row=f.own_casts.entry(skill).or_insert((0,seq,at,at));
  if row.0>0&&(at<row.2||row.1==seq&&at.saturating_sub(row.2)<100){return;}
  row.0=row.0.saturating_add(1);row.1=seq;row.2=at;
  if !self.compact_only { if f.cast_order.len()>=CAST_ORDER {f.cast_order.pop_front();f.cast_order_partial=true;} f.cast_order.push_back((at,skill)); }
 }
 // Per-skill and recipient totals are local and bounded. No per-heal log.
 pub fn heal_detail(&mut self,actor:i32,target:i32,skill:i32,hot:bool,amount:i64,at:i64){
  if self.compact_only||amount<=0{return}
  let Some(f)=self.focus.and_then(|id|self.fights.get_mut(&id))else{return};
  if f.dummy||f.ended||at<f.start||f.expired(at,self.policy.dummy_seconds){return}
  let Some(a)=f.actors.get_mut(&actor)else{return};
  if !a.own{return}
  if skill>0&&(a.heals.len()<32||a.heals.contains_key(&(skill,hot))){
   let total=a.heals.entry((skill,hot)).or_default();*total=total.saturating_add(amount);
  }
  if target>0&&(a.recipients.len()<16||a.recipients.contains_key(&target)){
   let total=a.recipients.entry(target).or_default();*total=total.saturating_add(amount);
  }
 }
 pub fn healing(&mut self,actor:i32,amount:i64,at:i64){
  if amount<=0{return}let Some(f)=self.focus.and_then(|id|self.fights.get_mut(&id))else{return};
  if f.dummy||f.ended||at<f.start||f.expired(at,self.policy.dummy_seconds){return}
  if let Some(a)=f.actors.get_mut(&actor){a.healing=a.healing.saturating_add(amount);}
 }
 #[cfg(test)]
 pub fn incoming(&mut self,source:i32,target:i32,amount:i64,at:i64){self.incoming_skill(source,target,amount,at,0);}
 // A local incoming hit can identify the split arena before the first own attack.
 pub fn note_ludra_local_incoming(&mut self,source:i32,npc:i32,at:i64){
  if !ludra_split_npc(npc){return;}
  let stable=self.ludra_local_split.is_some_and(|(id,last)|id!=source&&
   self.fights.get(&id).map_or(at.saturating_sub(last)<IDLE,|f|!f.ended&&!f.expired(at,self.policy.dummy_seconds)));
  if stable{return;}
  self.ludra_local_split=Some((source,at));
  self.own_at=at;
  if self.locked.is_none()&&self.fights.get(&source).is_some_and(|f|!f.ended){self.focus=Some(source);}
 }
 pub fn incoming_skill(&mut self,source:i32,target:i32,amount:i64,at:i64,skill:i32){
  if amount<=0||self.focus!=Some(source){return}let Some(f)=self.fights.get_mut(&source)else{return};
  if f.dummy||f.ended||at<f.start||f.expired(at,self.policy.dummy_seconds){return}
  if let Some(a)=f.actors.get_mut(&target){a.damage_taken=a.damage_taken.saturating_add(amount);if a.own&&!self.compact_only { while f.incoming_recent.front().is_some_and(|(t,_,_,_)|at.saturating_sub(*t)>15000){f.incoming_recent.pop_front();} if f.incoming_recent.len()>=INCOMING_RECENT{f.incoming_recent.pop_front();f.incoming_partial=true;} f.incoming_recent.push_back((at,source,amount,skill)); }}
 }
 // Add a confirmed party healer to an existing encounter without starting or extending it.
 pub fn support(&mut self,id:i32,name:&str,own:bool,amount:i64,at:i64){
  if amount<=0||(!own&&self.policy.scope==0)||name.is_empty(){return}
  let Some(f)=self.focus.and_then(|t|self.fights.get_mut(&t))else{return};
  if f.ended||f.dummy||at<f.start||f.expired(at,self.policy.dummy_seconds){return}
  if !f.actors.contains_key(&id)&&f.actors.len()>=f.cap{
   let priority=if own{2}else{1};
   let evict=f.actors.iter().filter(|(_,a)|a.priority<priority).min_by_key(|(_,a)|(a.priority,a.damage)).map(|(&key,_)|key);
   f.truncated=true;
   let Some(old)=evict.and_then(|key|f.actors.remove(&key))else{return};
   f.observed_omitted=f.observed_omitted.saturating_add(old.damage);
  }
  f.actors.entry(id).or_insert_with(||Actor{name:name.to_owned(),own,priority:if own{2}else{1},..Default::default()});
  self.healing(id,amount,at);
 }
 #[cfg(test)]
 pub fn health(&mut self,id:i32,dead:bool){self.health_at(id,dead,0,None,&[]);}
 pub fn health_at(&mut self,id:i32,dead:bool,at:i64,member:Option<&str>,roster:&[String]){
  for f in self.fights.values_mut(){
   if f.ended||at>0&&(at<f.start||f.expired(at,self.policy.dummy_seconds)){continue}
   if let Some(a)=f.actors.get_mut(&id){
    if dead&&!a.dead{a.deaths=a.deaths.saturating_add(1);a.dead_at=Some(at);if a.own&&at>0&&!self.compact_only { let mut events:Vec<_>=f.incoming_recent.iter().copied().filter(|(t,_,_,_)|*t<=at&&at.saturating_sub(*t)<=15000).collect();events.sort_by_key(|e|e.0);if f.death_recaps.len()>=DEATH_RECAPS{f.death_recaps.pop_front();}f.death_recaps.push_back((at,f.incoming_partial,events));f.incoming_recent.clear();f.incoming_partial=false; }}
    if !dead{if let Some(start)=a.dead_at.take(){a.dead_ms+=at.saturating_sub(start).max(0);}}
    a.dead=dead;
   }
   if f.dummy||self.policy.scope==0{continue}
   if let Some(name)=member{
    if !dead{f.fallen.remove(name);continue}
    if f.fallen.len()<EXTENDED_ACTORS{f.fallen.insert(name.to_owned());}
    if !roster.is_empty()&&roster.iter().all(|n|f.fallen.contains(n)){
     f.finished=Some(at.max(f.last));f.ended=true;f.outcome=Some("wipe");
    }
   }
  }
 }
 #[cfg(test)]
 pub fn confirm_wipe(&mut self,expected:usize){if expected==0||self.policy.scope!=1{return}for f in self.fights.values_mut(){if !f.ended&&!f.dummy&&f.actors.len()==expected&&f.actors.values().any(|a|a.own)&&f.actors.values().all(|a|a.dead){f.ended=true;f.outcome=Some("wipe");}}}
 pub fn note_no_damage(&mut self,target:i32,actor:i32,skill:i32,resist:bool,at:i64)->bool{
  if self.policy.targets==1&&self.focus.is_some()&&self.focus!=Some(target){return false;}
  if let Some(f)=self.fights.get(&target){
   if f.ended||f.dummy&&self.policy.dummy_seconds>0&&(at<f.start||f.expired(at,self.policy.dummy_seconds)){return false;}
   // An opening miss after idle belongs to the next pull, never to the saved one.
   if !f.expired(at,self.policy.dummy_seconds)&&self.no_damage(target,actor,skill,resist){return true}
  }
  self.pending_misses.retain(|_,(t,_,_)|at.saturating_sub(*t)<=PENDING_MS);
  let key=(target,actor,skill);
  if !self.pending_misses.contains_key(&key)&&self.pending_misses.len()>=PENDING_MISSES{return false;}
  let row=self.pending_misses.entry(key).or_insert((at,0,0));row.0=at;if resist{row.2=row.2.saturating_add(1)}else{row.1=row.1.saturating_add(1)}true
 }
 pub fn no_damage(&mut self,target:i32,actor:i32,skill:i32,resist:bool)->bool{let Some(f)=self.fights.get_mut(&target) else{return false};if f.ended{return false}let Some(a)=f.actors.get_mut(&actor) else{return false};a.dirty.store(true,std::sync::atomic::Ordering::Relaxed);if resist{a.resists=a.resists.saturating_add(1)}else{a.misses=a.misses.saturating_add(1)}let key=(skill,false);if a.skills.contains_key(&key)||a.skills.len()<(if a.priority==0{24}else{SKILLS}){let s=a.skills.entry(key).or_default();if resist{s.resists=s.resists.saturating_add(1)}else{s.misses=s.misses.saturating_add(1)}}true}
 pub fn stagger_break(&mut self,id:i32,at:i64){
  if self.compact_only{return}
  let Some(f)=self.fights.get_mut(&id).filter(|f|f.boss&&!f.ended&&at>=f.start&&!f.expired(at,self.policy.dummy_seconds))else{return};
  if f.stagger_windows.back().is_some_and(|w|w.end.is_none()||w.end.is_some_and(|end|at<end)){return}
  if f.stagger_windows.len()>=STAGGER_WINDOWS{f.stagger_windows.pop_front();}
  f.stagger_windows.push_back(StaggerWindow{start:at,end:None,complete:true,rows:BTreeMap::new()});
 }
 pub fn stagger_end(&mut self,id:i32,at:i64,complete:bool){
  if let Some(f)=self.fights.get_mut(&id){if let Some(w)=f.stagger_windows.back_mut().filter(|w|w.end.is_none()&&at>=w.start){w.end=Some(at);w.complete&=complete&&f.last<=at;}}
 }
 pub fn boss_disappeared(&mut self,id:i32,at:i64){
  self.stagger_end(id,at,false);
  if self.summon_candidates.remove(&id).is_some(){self.discard_unresolved_actor(id);}
  if let Some(f)=self.fights.get_mut(&id).filter(|f|f.boss&&!f.ended&&at>=f.last){
   // Visibility loss is not death. Preserve an active partial-HP encounter
   // for its existing five-minute mechanic grace, without extrapolating ETA.
   f.last_hp_loss=None;f.disappeared=true;
  }
 }
 pub fn boss_engagement(&mut self,id:i32,engaged:bool){if let Some(f)=self.fights.get_mut(&id){if f.boss&&!f.dummy{f.disengaged=!engaged;if engaged{f.await_pull=false;f.disappeared=false;}}}}
 pub fn capture_gap(&mut self,at:i64){let seconds=self.policy.dummy_seconds;for f in self.fights.values_mut(){if !f.ended&&!f.expired(at,seconds){f.capture_loss=true;}}}
 pub fn invalidate_target_hp(&mut self,id:i32){if let Some(f)=self.fights.get_mut(&id){f.hp=None;f.hp_raw=None;f.hp_samples.clear();f.last_hp_loss=None;f.initial_hp=None;}}
 pub fn target_hp(&mut self,id:i32,hp:i64,max:i64,at:i64){if max>0&&hp>=0&&hp<=max{
 if self.fights.get(&id).is_some_and(|f|!f.ended&&at>=f.start&&f.hp.is_none_or(|(_,t)|at>=t)&&f.boss&&!f.dummy&&f.disengaged&&hp==max&&f.hp_raw.is_some_and(|(old,m)|m==max&&old>0&&old<max)){
  self.pending_loss.retain(|(target,_),_|*target!=id);self.clear_pending_target(id);self.pending_misses.retain(|(target,_,_),_|*target!=id);
 }
 if let Some(f)=self.fights.get_mut(&id){if f.ended||at<f.start||f.hp.is_some_and(|(_,t)|at<t){return}if f.boss&&!f.dummy&&f.disengaged&&hp==max&&f.hp_raw.is_some_and(|(old,m)|m==max&&old>0&&old<max){f.ended=true;f.finished=Some(f.last);f.outcome=Some("reset");f.await_pull=true;f.reset_at=Some(at);return}if f.expired(at,self.policy.dummy_seconds){return}if at.saturating_sub(f.start)<=5000{f.initial_hp.get_or_insert(hp as f64*100.0/max as f64);}if f.hp_raw.is_some_and(|(old,m)|hp>old||m!=max){f.hp_samples.clear();f.last_hp_loss=None;}else if f.hp_raw.is_some_and(|(old,_)|hp<old){f.last_hp_loss=Some(at);}f.hp_raw=Some((hp,max));f.hp=Some((hp as f64*100.0/max as f64,at));while f.hp_samples.front().is_some_and(|(t,_)|at.saturating_sub(*t)>20_000){f.hp_samples.pop_front();}if f.hp_samples.back().is_none_or(|(t,_)|at.saturating_sub(*t)>=1000){if f.hp_samples.len()>=21{f.hp_samples.pop_front();}f.hp_samples.push_back((at,hp));}}}}
 pub fn target_spawned(&mut self,id:i32){self.boss_evidence.remove(&id);self.inferred_bosses.remove(&id);if self.ludra_local_split.is_some_and(|(target,_)|target==id)&&self.fights.get(&id).is_some_and(|f|f.ended){self.ludra_local_split=None;}self.pending_loss.retain(|(target,_),_|*target!=id);self.pending_damage.remove(&id);self.clear_pending_target(id);self.pending_misses.retain(|(target,_,_),_|*target!=id);if self.fights.get(&id).is_some_and(|f|f.ended){self.fights.remove(&id);if self.focus==Some(id){self.focus=None;}if self.locked==Some(id){self.locked=None;}}}
 pub fn target_dead(&mut self,id:i32){self.target_dead_at(id,0);}
 pub fn target_dead_at(&mut self,id:i32,at:i64){self.stagger_end(id,at,true);
  if let Some(f)=self.fights.get_mut(&id){if self.pending_damage.values().any(|q|q.iter().any(|(h,_,_,_,_)|h.target==id&&h.npc==f.npc&&h.at>=f.start.saturating_sub(IDLE))){f.capture_loss=true;}}
  self.pending_loss.retain(|(target,_),_|*target!=id);self.clear_pending_target(id);self.pending_misses.retain(|(target,_,_),_|*target!=id);if let Some(f)=self.fights.get_mut(&id){if !f.dummy&&!f.ended{
  if at>=f.last&&!f.expired(at,self.policy.dummy_seconds){f.finished=Some(at);}
  f.ended=true;f.outcome=Some("kill");f.hp=Some((0.0,f.last));if let Some((_,max))=f.hp_raw{f.hp_raw=Some((0,max));}}}}
 // Finish the focused practice trial at the capture boundary, before its policy
 // is restored and the meter is cleared. Never mark an early finish as timed.
 pub(super) fn finish_practice(&mut self,now:i64)->Option<SnapshotDraft>{
  let seconds=self.policy.dummy_seconds;
  let f=self.fights.get_mut(&self.focus?)?;
  if !f.dummy{return None;}
  if !f.ended{
   let timed=seconds>0&&now.saturating_sub(f.start)>=i64::from(seconds)*1000;
   let end=if f.expired(now,seconds){f.last}else{now.max(f.last)};
   f.ended=true;f.outcome=Some(if timed{"timed"}else{"practice"});
   if !timed{f.finished=Some(end);}
  }
  self.snapshot_draft(now,false)
 }
 pub fn snapshot(&self,now:i64)->Option<Value>{self.snapshot_draft(now,false).map(SnapshotDraft::finish)}
 pub fn stream_snapshot(&self,now:i64)->Option<Value>{self.snapshot_draft(now,true).map(SnapshotDraft::finish)}
 pub(super) fn snapshot_draft(&self,now:i64,stream:bool)->Option<SnapshotDraft>{
  use std::sync::atomic::Ordering::Relaxed;
  let id=self.focus?;let f=self.fights.get(&id)?;
  let timed=f.dummy&&self.policy.dummy_seconds>0&&now.saturating_sub(f.start)>=i64::from(self.policy.dummy_seconds)*1000;
  let idle=f.ended||f.expired(now,self.policy.dummy_seconds);
  // Use the displayed clock for every live rate. Idle timeout is not combat time.
  let end=if timed||f.outcome==Some("timed"){
   f.start.saturating_add(i64::from(self.policy.dummy_seconds)*1000)
  }else if idle{f.finished.unwrap_or(f.last)}else{now.max(f.last)};
  let duration=end.saturating_sub(f.start).max(1000);
  let previous=self.checkpoint.load(Relaxed);
  let was_idle=stream&&self.last_idle.swap(idle,Relaxed);
  let switched=stream&&self.last_focus.swap(id,Relaxed)!=id;
  let full=!stream||switched||(idle&&!was_idle)||previous==0||previous>now||now-previous>=15_000;
  if full&&stream{self.checkpoint.store(now,Relaxed);}
  let eta=if !idle&&!f.dummy&&f.last_hp_loss.is_some_and(|at|now.saturating_sub(at)<=5000)&&f.hp.is_some_and(|(_,at)|now.saturating_sub(at)<=5000){f.hp_samples.front().zip(f.hp_samples.back()).and_then(|(&(start,old),&(end,new))|{let dt=end-start;let lost=old-new;if dt>=5000&&lost>0&&now-end<=5000{Some((new as f64*dt as f64/lost as f64).clamp(0.0,3_600_000.0))}else{None}})}else{None};
  let total=f.actors.values().fold(0i64,|n,a|n.saturating_add(a.damage));
  let mut actors:Vec<_>=f.actors.iter().collect();actors.sort_by(|a,b|b.1.damage.cmp(&a.1.damage).then(a.0.cmp(b.0)));
  let mut skill_rows=Vec::new();
  let rows:Vec<_>=actors.into_iter().enumerate().map(|(index,(&id,a))|{
   // The detailed report sorts on demand; retain a deterministic native order without a temporary sort buffer.
   let changed=stream&&!self.compact_only&&a.dirty.swap(false,Relaxed);
   let include_skills=(!self.compact_only&&(full||changed))||self.detail_ids.contains(&Some(id));
   if include_skills&&!a.skills.is_empty(){skill_rows.push((index,a.skills.iter().map(|(&key,&skill)|(key,skill)).collect()));}
   let mut row=json!({"id":id,"name":a.name,"job":a.job,"cp":a.cp,"own":a.own,"dead":a.dead,"deaths":a.deaths,"healing":a.healing,"hps":a.healing as f64*1000.0/duration as f64,"damageTaken":a.damage_taken,"effectsV1":a.effects.wire(),"multiHits":a.multi_hits,"hits":a.hits,"crits":a.crits,"misses":a.misses,"resists":a.resists,"damage":a.damage,"dps":a.damage as f64*1000.0/duration as f64,"currentDps":if idle{0.0}else{a.recent.dps(now,f.start)},"share":if total>0{a.damage as f64*100.0/total as f64}else{0.0},"skills":[],"skillDetailsIncluded":include_skills,"omitted":a.omitted});
   if a.own&&!self.compact_only&&a.healing>0 {
    row["healSkills"]=json!(a.heals.iter().map(|(&(code,hot),&amount)|json!({"code":code,"hot":hot,"amount":amount})).collect::<Vec<_>>());
    row["healTargets"]=json!(a.recipients.iter().map(|(&id,&amount)|(id,amount)).collect::<Vec<_>>());
   }
   if !self.compact_only&&!a.casts.is_empty()&&full{
    row["observedCasts"]=json!(a.casts.iter().map(|(&code,&(count,_,last,first))|json!({"code":code,"count":count,"intervalMs":if count>1{Some((last-first)/i64::from(count-1))}else{None}})).collect::<Vec<_>>());
   }
   row["reuseSkills"]=json!(!self.compact_only&&!include_skills);
   row["playerKey"]=json!(a.player_key.map(|(server,dbid)|format!("{server}:{dbid}")));
   row["firstDamageAt"]=json!(a.first);
   row["deadMs"]=json!(a.dead_ms.saturating_add(a.dead_at.map_or(0,|at|end.saturating_sub(at).max(0))).clamp(0,duration));
   if let Some(act)=&a.activity{
    row["peakDamage"]=json!(act.peaks);
    row["activityIncomplete"]=json!(act.incomplete);
    if !act.incomplete{row["activeSeconds"]=json!(act.active);row["longestGap"]=json!(act.gap);}
   }
   row
  }).collect();
  let mut report=json!({"id":format!("{}:{}",id,f.opened),"npc":f.npc,"target":id,"start":f.start,"last":if idle{end}else{f.last},"duration":duration,"elapsed":duration,"total":total,"idle":idle,"ended":f.ended||timed,"outcome":if timed{Some("timed")}else{f.outcome},"attempt":f.attempt,"dummy":f.dummy,"hpCurrent":f.hp_raw.map(|(hp,_)|hp),"hpMax":f.hp_raw.map(|(_,max)|max),"killEta":eta,"partyCurrentDps":rows.iter().filter_map(|r|r["currentDps"].as_f64()).sum::<f64>(),"partyAverageDps":total as f64*1000.0/duration as f64,"truncated":f.truncated,"skillDetailsComplete":!self.compact_only,"captureScope":self.policy.label(),"observedOnly":self.policy.scope==2,"omittedDamage":f.observed_omitted,"targetLocked":self.locked.is_some(),"targets":self.fights.iter().map(|(&id,f)|json!({"id":id,"npc":f.npc})).collect::<Vec<_>>(),"timeline":f.timeline,"ownCasts":f.own_casts.iter().map(|(&code,&(count,_,last,first))|json!({"code":code,"count":count,"intervalMs":if count>1{Some((last-first)/i64::from(count-1))}else{None}})).collect::<Vec<_>>(),"hpPercent":f.hp.map(|(v,_)|v),"hpStale":f.hp.is_some_and(|(_,at)|!f.ended&&now.saturating_sub(at)>15_000),"rows":rows});
  report["targetSummary"]=json!(self.fights.iter().filter(|(_,x)|x.last>=f.start&&x.start<=end).map(|(&key,x)|{
   (key,x.npc,x.actors.values().filter(|a|a.own).fold(0i64,|n,a|n.saturating_add(a.damage)),x.truncated)
  }).collect::<Vec<_>>());
  if !self.compact_only&&full&&!f.stagger_windows.is_empty(){
   report["staggerWindows"]=json!(f.stagger_windows.iter().map(|w|json!({
    "start":w.start,"end":w.end,"complete":w.complete&&w.end.is_some()&&!f.capture_loss&&!f.truncated&&!f.roster_changed,
    "rows":w.rows.iter().filter(|(actor,_)|f.actors.contains_key(*actor)).map(|(&actor,a)|json!({"id":actor,"damage":a.damage,"omitted":a.omitted,"skills":a.skills.iter().map(|(&code,&damage)|json!({"code":code,"damage":damage})).collect::<Vec<_>>()})).collect::<Vec<_>>()
   })).collect::<Vec<_>>());
  }
  if !self.compact_only&&full&&!f.boss_casts.is_empty(){report["bossCasts"]=json!(f.boss_casts.iter().map(|&(at,skill,_)|(at,skill)).collect::<Vec<_>>());}
  report["castOrder"]=json!(f.cast_order);
  report["castOrderPartial"]=json!(f.cast_order_partial);
  report["deathRecaps"]=json!(f.death_recaps);
  report["ownTimeline"]=json!(f.own_timeline.iter().filter(|(at,_)|f.timeline.front().is_some_and(|(t,_)|**at>=*t)).map(|(&at,&(damage,hits,crits))|(at,damage,hits,crits)).collect::<Vec<_>>());
  report["ownTimelinePartial"]=json!(f.own_timeline_partial);
  let unresolved=self.pending_damage.values().filter(|events|events.iter().any(|(h,_,_,_,_)|h.target==id&&h.npc==f.npc&&h.at>=(if f.dummy&&self.policy.dummy_seconds>0{f.start}else{f.start.saturating_sub(if f.dummy{DUMMY_IDLE}else{IDLE})})&&h.at.saturating_sub(f.last)<f.idle_limit()&&(!f.dummy||self.policy.dummy_seconds==0||h.at<=end))).count();
  report["unresolvedActors"]=json!(unresolved);
  let observed_force=self.policy.scope==1&&f.boss&&ludra_boss_npc(f.npc)&&f.actors.values().any(|a|!a.own&&a.priority==0);
  if observed_force{report["observedOnly"]=json!(true);}
  report["captureIncomplete"]=json!(f.capture_loss||unresolved>0||f.roster_changed||observed_force);
  if self.policy.scope==1 {
   if let Some((generation,size,confirmed,solo))=f.roster{
    report["encounterRosterGeneration"]=json!(generation);
    report["encounterPartySize"]=json!(size);
    report["encounterRosterConfirmed"]=json!(confirmed);
    report["encounterRosterChanged"]=json!(f.roster_changed);
    // Capture membership from the encounter, not a later disbanded roster.
    let names:std::collections::BTreeSet<_>=f.actors.values().filter(|a|a.priority>=1&&!a.name.trim().is_empty()&&a.name!="You").map(|a|a.name.as_str()).collect();
    let coverage=confirmed&&!observed_force&&!f.roster_changed&&!f.capture_loss&&unresolved==0&&!f.truncated&&f.actors.len()==size&&names.len()==size&&f.actors.values().any(|a|a.own);
    report["encounterGroupCoverage"]=json!(coverage);
    report["encounterSolo"]=json!(solo&&coverage&&size==1);
   }
  }
  report["sampleAt"]=json!(now);
  report["initialHpPercent"]=json!(f.initial_hp);
  report["hpAgeMs"]=json!(f.hp.map(|(_,t)|now.saturating_sub(t).max(0)));
  report["dummySeconds"]=json!(if f.dummy{Some(self.policy.dummy_seconds)}else{None});
  Some(SnapshotDraft{report,skill_rows})
 }
}
#[cfg(test)]
mod tests{
 use super::*;
 // Compare the optimized path with the original full-ring scan for every
 // observation, not only the final peak. Include late hits, gaps, wraparound,
 // several seconds of burst hits and saturation of individual buckets/sums.
 #[test]
 fn companion_activity_windows_match_full_scan(){
  let mut activity=Activity::default();
  let (mut buckets,mut peaks,mut last,mut active)=([(0i64,0i64);30],[0i64;3],None::<i64>,0u64);
  let mut occupied=std::collections::BTreeSet::new();
  let mut rng=0x1234_5678u32;
  let mut now=100_000i64;
  for i in 0..20_000{
   rng=rng.wrapping_mul(1664525).wrapping_add(1013904223);
   if i%173==0{now+=35_000;}else{now+=i64::from(rng%90);}
   let at=if i%11==0{now-i64::from(rng%42_000)}else{now};
   let amount=if i%997==0{i64::MAX}else{i64::from(rng%100_000)+1};
   activity.record(at,amount);
   let sec=at.div_euclid(1000);
   if !last.is_some_and(|previous|sec<previous-29){
    let slot=sec.rem_euclid(30) as usize;
    if buckets[slot].0!=sec||buckets[slot].1==0{
     active+=1;buckets[slot]=(sec,0);
     occupied.insert(sec);
    }
    let latest=last.unwrap_or(sec).max(sec);last=Some(latest);
    buckets[slot].1=buckets[slot].1.saturating_add(amount);
    let mut sum=0i64;
    for offset in 0..30{
     let t=latest-offset;let (time,value)=buckets[t.rem_euclid(30) as usize];
     if time==t{sum=sum.saturating_add(value);}
     if let Some(k)=match offset{4=>Some(0),9=>Some(1),29=>Some(2),_=>None}{
      peaks[k]=peaks[k].max(sum);
      assert_eq!(activity.window_sums[k],sum,"window {k} after hit {i}");
     }
    }
   }
   assert_eq!(activity.peaks,peaks,"peaks after hit {i}");
   assert_eq!(activity.buckets,buckets);
   assert_eq!((activity.last,activity.active),(last,active));
   if i%100==0{let gap=occupied.iter().zip(occupied.iter().skip(1)).map(|(a,b)|b-a-1).max().unwrap_or(0);assert_eq!(activity.gap,gap);}

  }
 }
 #[test]
 fn companion_activity_late_hit_splits_gap(){
  let mut a=Activity::default();a.record(1000,100);a.record(11000,100);assert_eq!(a.gap,9);
  a.record(6000,100);assert_eq!(a.gap,4);assert_eq!(a.active,3);
  a.record(41000,100);assert_eq!(a.gap,29);
  a.record(26000,100);assert_eq!(a.gap,14);
  a.record(1000,100);assert!(a.incomplete);
 }
 #[test]
 fn completed_encounter_roster_does_not_change_after_disband(){
  let mut m=Meter::default();m.policy.scope=1;m.party_context(1,2,true,false);m.note(hit(1,10,1000));m.note(hit(2,10,2000));
  assert_eq!(m.snapshot(2000).unwrap()["encounterGroupCoverage"],true);
  m.target_dead_at(1,2100);m.party_roster_changed(2200);m.party_context(2,1,false,false);
  assert_eq!(m.snapshot(2200).unwrap()["encounterGroupCoverage"],true);
  let mut m=Meter::default();m.policy.scope=1;m.party_context(1,1,true,true);m.note(hit(1,10,1000));
  assert_eq!(m.snapshot(1000).unwrap()["encounterSolo"],true);
  m.party_roster_changed(1100);assert_eq!(m.snapshot(1100).unwrap()["encounterGroupCoverage"],false);
 }
 fn hit(i:i32,skill:i32,at:i64)->Hit{Hit{target:1,npc:7,actor:i,name:format!("P{i}"),job:"Cleric".into(),cp:Some(300000),own:i==1,at,skill,dot:false,amount:100,crit:true,dummy:false}}
 #[test]
 fn companion_meter_snapshot_draft_is_point_in_time(){
  let mut m=Meter::default();m.note(hit(1,1,1000));m.note(hit(2,2,1100));
  let draft=m.snapshot_draft(1200,false).unwrap();let expected=m.snapshot(1200).unwrap();
  m.note(hit(1,1,1300));m.note(hit(1,3,1400));
  assert_eq!(draft.finish(),expected);assert_eq!(expected["total"],200);
  assert_eq!(m.snapshot(1500).unwrap()["total"],400);
 }
 #[test]
 fn companion_meter_clock_and_identity(){
  let mut m=Meter::default();
  for i in 0..=60 { m.note(hit(1,1,1000+i*100)); }
  let v=m.snapshot(7000).unwrap();
  assert_eq!(v["rows"][0]["currentDps"],1000.0);
  let id=m.encounter(1);
  m.note(hit(2,1,800));
  assert_eq!(id,m.encounter(1));assert_eq!(v["id"],m.snapshot(7000).unwrap()["id"]);
  m.clear();let mut policy=Policy::default();policy.dummy_seconds=60;m.set_policy(policy);
  for at in [1000,11000] {m.note(Hit{dummy:true,amount:300000,..hit(1,1,at)});}
  assert_eq!(m.snapshot(31000).unwrap()["rows"][0]["dps"],20000.0);
  assert_eq!(m.snapshot(61000).unwrap()["rows"][0]["dps"],10000.0);
  assert!(!m.note_no_damage(1,1,1,false,61000));
  m.health_at(1,true,61001,None,&[]);
  let finished=m.snapshot(62000).unwrap();
  assert_eq!(finished["rows"][0]["misses"],0);
  assert_eq!(finished["rows"][0]["deaths"],0);
  m.clear();m.set_policy(Policy::default());
  for at in [1000,8000,2000]{m.note(Hit{dummy:true,..hit(1,1,at)});}
  assert_eq!(m.snapshot(13000).unwrap()["idle"],false);
  assert!(m.note_no_damage(1,1,1,false,18000));
  assert_eq!(m.snapshot(18000).unwrap()["rows"][0]["misses"],0);
  m.note(Hit{dummy:true,..hit(1,1,18100)});
  assert_eq!(m.snapshot(18100).unwrap()["rows"][0]["misses"],1);
 }
 #[test] fn companion_policy_meter_bounds_and_totals(){
  let mut m=Meter::default();for i in 0..100_000{m.note(hit(1,i%1000,1000+i as i64));}let v=m.snapshot(101000).unwrap();
  assert_eq!(v["total"],10_000_000);assert_eq!(v["rows"][0]["skills"].as_array().unwrap().len(),SKILLS);assert!(v["rows"][0]["omitted"].as_i64().unwrap()>0);
  for i in 2..1000{m.note(hit(i,1,101001));}assert_eq!(m.snapshot(101001).unwrap()["rows"].as_array().unwrap().len(),ACTORS);
  assert_eq!(m.snapshot(101001).unwrap()["truncated"],true);m.clear();assert!(m.snapshot(0).is_none());
 }
 #[test] fn companion_policy_meter_idle_and_new_fight(){let mut m=Meter::default();m.note(hit(1,1,1000));assert_eq!(m.snapshot(70000).unwrap()["idle"],true);m.note(hit(1,1,70000));assert_eq!(m.snapshot(70000).unwrap()["total"],100);}
}

#[cfg(test)] #[test] fn companion_policy_meter_lifecycle(){assert!(!allowed(Some(20),true));assert!(!allowed(Some(100001),false));assert!(allowed(Some(100001),true));assert!(allowed(Some(600002),false));assert!(allowed(Some(620021),false));assert!(!allowed(None,true));let mut m=Meter::default();let hit=|at|Hit{target:1,npc:7,actor:1,name:"Me".into(),job:"Cleric".into(),cp:None,own:true,at,skill:1,dot:false,amount:100,crit:false,dummy:false};m.note(hit(1000));m.note(Hit{actor:2,own:false,..hit(2000)});m.health(1,true);m.health(1,true);assert_eq!(m.snapshot(3000).unwrap()["rows"][0]["deaths"],1);m.health(1,false);assert_eq!(m.snapshot(3000).unwrap()["rows"][0]["dead"],false);m.target_dead(1);assert_eq!(m.snapshot(3000).unwrap()["idle"],true);m.note(hit(4000));assert_eq!(m.snapshot(4000).unwrap()["total"],100);}

#[cfg(test)] #[test] fn companion_policy_dummy_pause_and_revival(){let mut m=Meter::default();let h=|at,dot|Hit{target:1,npc:7,actor:1,name:"Me".into(),job:"Cleric".into(),cp:None,own:true,at,skill:1,dot,amount:100,crit:false,dummy:true};m.note(h(1,true));assert!(m.snapshot(1).is_none());m.note(h(1000,false));m.note(h(2000,true));m.health(1,true);m.health(1,false);assert_eq!(m.snapshot(3000).unwrap()["rows"][0]["dead"],false);assert_eq!(m.snapshot(3000).unwrap()["rows"][0]["deaths"],1);m.note(h(12000,true));assert_eq!(m.snapshot(12000).unwrap()["total"],200);m.note(h(12001,false));assert_eq!(m.snapshot(12001).unwrap()["total"],100);}

#[cfg(test)] #[test] fn companion_policy_record_observed_misses(){let mut m=Meter::default();let h=Hit{target:1,npc:7,actor:1,name:"Me".into(),job:"Cleric".into(),cp:None,own:true,at:1000,skill:1,dot:false,amount:100,crit:true,dummy:false};m.note(h);assert!(m.no_damage(1,1,1,false));assert!(m.no_damage(1,1,1,true));assert!(!m.no_damage(2,1,1,false));let v=m.snapshot(2000).unwrap();assert_eq!(v["rows"][0]["hits"],1);assert_eq!(v["rows"][0]["misses"],1);assert_eq!(v["rows"][0]["resists"],1);assert_eq!(v["total"],100);}

#[cfg(test)] #[test] fn companion_policy_boss_only(){assert!(!eligible(Some(600002),false,false));assert!(eligible(Some(600002),false,true));assert!(eligible(Some(100001),true,false));assert!(!eligible(Some(100001),false,true));assert!(!eligible(Some(20),false,true));assert!(!eligible(None,false,true));}

#[cfg(test)] #[test] fn companion_policy_meter_hp_freshness(){let mut m=Meter::default();m.note(Hit{target:1,npc:7,actor:1,name:"Me".into(),job:"Cleric".into(),cp:None,own:true,at:1000,skill:1,dot:false,amount:100,crit:false,dummy:false});assert!(m.snapshot(1000).unwrap()["hpPercent"].is_null());m.target_hp(1,642,1000,2000);assert_eq!(m.snapshot(2000).unwrap()["hpPercent"],64.2);assert_eq!(m.snapshot(18000).unwrap()["hpStale"],true);m.target_hp(1,0,1000,18001);assert_eq!(m.snapshot(18001).unwrap()["hpPercent"],0.0);assert_eq!(m.snapshot(18001).unwrap()["hpStale"],false);m.target_dead(1);m.target_spawned(1);assert!(m.snapshot(18002).is_none());}

#[cfg(test)] #[test] fn companion_policy_compact_combat(){let mut m=Meter::default();let hit=|at,actor|Hit{target:1,npc:7,actor,name:format!("P{actor}"),job:"Cleric".into(),cp:None,own:actor==1,at,skill:1,dot:false,amount:1000,crit:false,dummy:false};m.note(hit(1000,1));m.note(hit(2000,2));m.target_hp(1,10000,10000,2000);m.note(hit(7000,1));m.target_hp(1,5000,10000,7000);let v=m.snapshot(7000).unwrap();assert_eq!(v["attempt"],1);assert_eq!(v["hpCurrent"],5000);assert_eq!(v["hpMax"],10000);assert_eq!(v["killEta"],5000.0);assert_eq!(v["partyCurrentDps"],200.0);assert_eq!(m.snapshot(13000).unwrap()["partyCurrentDps"],0.0);assert!(m.snapshot(13000).unwrap()["killEta"].is_null());m.health(1,true);m.confirm_wipe(2);assert_eq!(m.snapshot(13000).unwrap()["ended"],false);m.health(2,true);m.confirm_wipe(2);assert_eq!(m.snapshot(13000).unwrap()["outcome"],"wipe");m.note(hit(15000,1));assert_eq!(m.snapshot(15000).unwrap()["attempt"],2);}

#[cfg(test)] #[test] fn companion_policy_eta_hides_when_damage_stalls(){let mut m=Meter::default();m.note(Hit{target:1,npc:7,actor:1,name:"Me".into(),job:"Cleric".into(),cp:None,own:true,at:1000,skill:1,dot:false,amount:100,crit:false,dummy:false});m.target_hp(1,1000,1000,1000);m.target_hp(1,800,1000,6000);assert!(m.snapshot(6000).unwrap()["killEta"].is_number());m.target_hp(1,800,1000,12000);assert!(m.snapshot(12000).unwrap()["killEta"].is_null());m.target_hp(1,1000,1000,13000);assert!(m.snapshot(13000).unwrap()["killEta"].is_null());}

#[cfg(test)] #[test] fn companion_extended_policy_bounds(){
 let mut p=Policy::default();assert!(!p.area(Some(22),false));assert!(!p.area(Some(20),false));assert!(!p.area(Some(100001),false));p.world=true;p.abyss=true;p.scope=2;p.targets=2;
 assert!(p.eligible(Some(20),false,true));assert!(p.eligible(Some(22),false,true));assert!(!p.area(Some(22),true));assert!(!p.area(Some(190),true));assert!(!p.eligible(Some(190),false,true));assert!(!allowed(Some(190),true));assert!(p.eligible(Some(100001),false,false));assert!(!p.eligible(None,false,true));assert!(!p.actor(false,false,false,false));assert!(p.actor(false,false,true,false));assert!(p.actor(false,true,true,true));assert!(p.actor(false,false,true,true));assert!(!p.actor(false,false,false,true));
 let mut m=Meter::default();m.set_policy(p);
 let hit=|actor,own,at|Hit{target:1,npc:7,actor,name:format!("P{actor}"),job:"Cleric".into(),cp:None,own,at,skill:1,dot:false,amount:100,crit:false,dummy:false};
 for i in 2..2000{m.note_scoped(hit(i,false,1000+i as i64),0,true,true);}
 m.note_scoped(hit(1,true,4000),2,true,true);
 let v=m.snapshot(4000).unwrap();assert_eq!(v["rows"].as_array().unwrap().len(),ACTORS);assert!(v["rows"].as_array().unwrap().iter().any(|r|r["own"]==true));assert!(v["omittedDamage"].as_i64().unwrap()>0);assert_eq!(v["observedOnly"],true);
 assert!(m.select(Some(1)));assert!(!m.select(Some(99)));m.clear();assert!(m.snapshot(4000).is_none());assert_eq!(m.policy,p);
}

#[cfg(test)] #[test] fn companion_extended_support_and_timed_dummy(){
 let mut m=Meter::default();let h=|at,dummy|Hit{target:8,npc:8,actor:1,name:"Me".into(),job:"Cleric".into(),cp:None,own:true,at,skill:1,dot:false,amount:100,crit:false,dummy};
 m.note_scoped_multi(h(1000,false),2,true,false,3);m.note(h(2000,false));m.healing(1,500,2100);m.incoming(9,1,100,2100);m.incoming(8,1,300,2100);
 let v=m.snapshot(2100).unwrap();assert_eq!(v["rows"][0]["multiHits"],3);assert_eq!(v["rows"][0]["healing"],500);assert_eq!(v["rows"][0]["damageTaken"],300);
 let mut p=Policy::default();p.dummy_seconds=60;m.set_policy(p);m.note(h(10000,true));m.note(h(30000,true));assert_eq!(m.snapshot(35000).unwrap()["total"],200);assert_eq!(m.snapshot(70000).unwrap()["duration"],60000);assert_eq!(m.snapshot(70000).unwrap()["outcome"],"timed");m.note(h(72000,true));assert_eq!(m.snapshot(72000).unwrap()["total"],200);
}

#[cfg(test)] #[test] fn companion_extended_first_misses_and_target_lock(){
 let mut m=Meter::default();assert!(m.note_no_damage(7,1,11,false,1000));assert!(m.note_no_damage(7,1,11,true,1100));
 let h=|target,at|Hit{target,npc:target,actor:1,name:"Me".into(),job:"Cleric".into(),cp:None,own:true,at,skill:11,dot:false,amount:100,crit:false,dummy:false};
 m.note_scoped(h(7,1200),2,true,false);let v=m.snapshot(1300).unwrap();assert_eq!(v["rows"][0]["misses"],1);assert_eq!(v["rows"][0]["resists"],1);assert_eq!(v["total"],100);
 m.note_scoped(h(8,1500),2,false,false);assert_eq!(m.snapshot(1500).unwrap()["target"],7);
 assert!(m.select(Some(8)));m.note_scoped(h(7,1600),2,true,false);assert_eq!(m.snapshot(1600).unwrap()["target"],8);
 for i in 100..1000{m.note_no_damage(99,i,11,false,2000);}assert!(m.pending_misses.len()<=PENDING_MISSES);m.clear();assert!(m.pending_misses.is_empty());
}

#[cfg(test)] #[test] fn companion_extended_cast_dedup(){
 let mut m=Meter::default();m.note(Hit{target:7,npc:7,actor:1,name:"Me".into(),job:"Cleric".into(),cp:None,own:true,at:1000,skill:11,dot:false,amount:100,crit:false,dummy:false});
 m.own_cast(1,123,2,1200);m.own_cast(1,123,2,1250);m.own_cast(1,123,3,1300);m.own_cast(2,123,4,1400);assert_eq!(m.snapshot(1400).unwrap()["ownCasts"][0]["count"],2);assert_eq!(m.snapshot(1400).unwrap()["castOrder"],json!([[1200,123],[1300,123]]));
}

#[cfg(test)] #[test] fn companion_roadmap_party_vitals_opt_in_and_bound(){
 let mut m=Meter::default();m.party_hp(1,"Me",2,100,1000);assert!(m.party_vitals().is_empty());
 let p=Policy{frames:true,..Policy::default()};m.set_policy(p);
 for id in 1..100{m.party_hp(id,"Member",2,100,1000);}
 assert_eq!(m.party_vitals().len(),EXTENDED_ACTORS);
 m.party_hp(99,"New",2,200,7000);assert_eq!(m.party_vitals().len(),1);
 m.clear();assert!(m.party_vitals().is_empty());
}
#[cfg(test)] #[test] fn companion_roadmap_death_buffer_is_bounded(){
 let mut m=Meter::default();
 m.note(Hit{target:7,npc:7,actor:1,name:"Me".into(),job:"Cleric".into(),cp:None,own:true,at:1000,skill:11,dot:false,amount:100,crit:false,dummy:false});
 for i in 0..200 {m.incoming_skill(7,1,10,1100+i,456);}
 m.health_at(1,true,1500,Some("Me"),&[]);
 m.health_at(1,true,1501,Some("Me"),&[]);
 let v=m.snapshot(1600).unwrap();
 assert_eq!(v["deathRecaps"].as_array().unwrap().len(),1);
 assert_eq!(v["deathRecaps"][0][1],true);
 assert_eq!(v["deathRecaps"][0][2].as_array().unwrap().len(),INCOMING_RECENT);assert_eq!(v["deathRecaps"][0][2][0][3],456);assert_eq!(v["ownTimeline"][0],json!([0,100,1,0]));
}
#[cfg(test)] #[test] fn companion_extended_pending_identity(){
 let mut m=Meter::default();let mut p=Policy::default();p.scope=2;m.set_policy(p);
 let h=|actor,at|Hit{target:7,npc:7,actor,name:"Player".into(),job:"Cleric".into(),cp:None,own:false,at,skill:11,dot:false,amount:100,crit:false,dummy:false};
 m.note_unresolved(h(2,1000),1,true,false);m.note_scoped(h(2,2000),0,true,false);assert_eq!(m.snapshot(2000).unwrap()["total"],200);
 m.note_unresolved(h(3,3000),0,true,false);m.note_scoped(h(3,7000),0,true,false);assert_eq!(m.snapshot(7000).unwrap()["total"],300);
 for i in 10..1000{m.note_unresolved(h(i,7500),0,true,false);}assert!(m.pending_damage.len()<=PENDING_DAMAGE);m.clear();assert!(m.pending_damage.is_empty());
}

#[cfg(test)] #[test] fn companion_extended_summary_only_when_not_recording(){
 let mut m=Meter::default();for id in 1..=2{m.note(Hit{target:7,npc:7,actor:id,name:format!("P{id}"),job:"Cleric".into(),cp:None,own:id==1,at:1000,skill:11,dot:false,amount:100,crit:false,dummy:false});}
 assert!(m.snapshot(1000).unwrap()["skillDetailsComplete"]==true);m.set_record(false);let v=m.snapshot(1000).unwrap();assert_eq!(v["rows"][0]["skills"].as_array().unwrap().len(),0);assert_eq!(v["total"],200);m.watch_details([Some(2),None]);let v=m.snapshot(1000).unwrap();assert_eq!(v["rows"][1]["skills"].as_array().unwrap().len(),1);assert_eq!(v["rows"][0]["skills"].as_array().unwrap().len(),0);m.set_record(true);assert_eq!(m.snapshot(1000).unwrap()["rows"][0]["skills"].as_array().unwrap().len(),1);
}

#[cfg(test)] #[test] fn companion_extended_current_target_and_nearby_miss_cap(){
 let mut m=Meter::default();let mut p=Policy::default();p.targets=1;p.scope=2;m.set_policy(p);
 let h=|target,actor,own,dot,at|Hit{target,npc:target,actor,name:format!("P{actor}"),job:"Cleric".into(),cp:None,own,at,skill:11,dot,amount:100,crit:false,dummy:false};
 m.note_scoped(h(7,1,true,false,1000),2,true,false);
 m.note_scoped(h(8,1,true,true,1100),2,true,false);assert_eq!(m.fights.len(),1);
 m.note_scoped(h(7,2,false,false,1200),0,true,false);
 for i in 100..400{assert!(m.note_no_damage(7,2,i,false,1300));}
 assert_eq!(m.fights[&7].actors[&2].skills.len(),24);
 m.note_scoped(h(8,1,true,false,2000),2,true,false);assert_eq!(m.snapshot(2000).unwrap()["target"],8);
 m.note_scoped(h(9,1,true,false,130000),2,true,false);assert!(!m.fights.contains_key(&7));
}

#[cfg(test)] #[test] fn companion_effectiveness_conserves_damage_and_flags(){
 let mut m=Meter::default();let h=|at,amount,dot,crit|Hit{target:1,npc:7,actor:1,name:"Me".into(),job:"Cleric".into(),cp:None,own:true,at,skill:11,dot,amount,crit,dummy:true};
 m.note_scoped_decoded(h(1000,150,false,true),2,true,false,2,Some(DecodedHit{flags:0b00010011,extra:50}));
 m.note_scoped_decoded(h(2000,80,false,false),2,true,false,0,Some(DecodedHit{flags:0b11101100,extra:0}));
 m.note_scoped_decoded(h(3000,25,true,false),2,true,false,0,Some(DecodedHit{flags:255,extra:0}));
 let v=m.snapshot(3000).unwrap();let row=&v["rows"][0];
 assert_eq!(v["total"],255);assert_eq!(row["effectsV1"],json!([3,2,1,1,1,1,1,1,1,1,1,180,50,25,100,80,0]));
 assert_eq!(row["skills"][0]["effectsV1"],json!([2,2,1,1,1,1,1,1,1,1,1,180,50,0,100,80,0]));
 m.note_scoped_decoded(h(4000,10,false,false),2,true,false,1,Some(DecodedHit{flags:0,extra:20}));assert_eq!(m.snapshot(4000).unwrap()["rows"][0]["effectsV1"][16],1);
 m.note(h(5000,40,false,false));let v=m.snapshot(5000).unwrap();assert_eq!(v["total"],305);assert_eq!(v["rows"][0]["effectsV1"][0],4);
}
#[cfg(test)]
mod companion_roadmap_replay {
 use super::*;
 fn event(actor:i32,at:i64)->Hit{
  Hit{target:9000,npc:7,actor,name:format!("P{actor}"),job:"Cleric".into(),cp:None,own:actor==1,at,skill:100,dot:false,amount:500,crit:false,dummy:false}
 }
 #[test]
 fn companion_replay_crowds_and_resets(){
  let mut m=Meter::default();
  let policy=Policy{scope:2,protect:true,..Policy::default()};
  m.set_policy(policy);
  for size in [100,500,1000,2000]{
   for cycle in 0..8{
    m.clear();
    for id in (1..=size).rev(){
     let t=i64::from(cycle)*60_000+i64::from(size-id)+1000;
     m.note_scoped(event(id,t),if id==1{2}else{0},true,true);
    }
    let view=m.snapshot(i64::from(cycle)*60_000+3500).unwrap();
    let rows=view["rows"].as_array().unwrap();
    assert_eq!(rows.len(),ACTORS);
    assert!(rows.iter().any(|r|r["own"]==true));
    assert_eq!(view["total"].as_i64().unwrap()+view["omittedDamage"].as_i64().unwrap(),i64::from(size)*500);
    assert_eq!(m.resources(),(ACTORS,ACTORS,0));
   }
  }
  m.clear();assert_eq!(m.resources(),(0,0,0));
 }
 #[test]
 fn companion_replay_healer_wipe_and_recovery(){
  let mut m=Meter::default();
  m.note(event(1,1000));m.support(2,"Healer",false,2000,1100);
  m.note(event(1,2000));m.note(event(1,2000));
  let view=m.stream_snapshot(2000).unwrap();
  assert_eq!(view["rows"][1]["healing"],2000);
  assert_eq!(view["rows"][0]["damage"],1500);
  assert_eq!(view["rows"][0]["activeSeconds"],2);
  assert_eq!(m.stream_snapshot(3000).unwrap()["rows"][0]["reuseSkills"],true);
  m.target_hp(9000,80,100,2000);m.target_hp(9000,90,100,1600);
  assert_eq!(m.snapshot(3000).unwrap()["hpCurrent"],80);
  let roster=vec!["P1".to_string(),"Healer".to_string(),"Support".to_string()];
  m.health_at(1,true,3000,Some("P1"),&roster);
  m.health_at(2,true,3500,Some("Healer"),&roster);
  assert_eq!(m.snapshot(4000).unwrap()["ended"],false);
  m.health_at(1,false,4500,Some("P1"),&[]);
  m.health_at(3,true,5000,Some("Support"),&roster);
  assert_eq!(m.snapshot(5000).unwrap()["ended"],false);
  m.health_at(1,true,6000,Some("P1"),&roster);
  let final_view=m.stream_snapshot(6100).unwrap();
  assert_eq!(final_view["outcome"],"wipe");
  assert_eq!(final_view["rows"][0]["skills"][0]["damage"],1500);
  m.note(event(1,8000));assert_eq!(m.snapshot(8000).unwrap()["attempt"],2);
 }
}

// Dummy policy follows actor scope, target identity and timed training limits.
#[cfg(test)] #[test] fn companion_dummy_multi_actor_scopes(){
 let h=|actor,at,dot,target|Hit{target,npc:7,actor,name:format!("P{actor}"),job:"Cleric".into(),cp:None,own:actor==1,at,skill:1,dot,amount:100,crit:false,dummy:true};
 let mut m=Meter::default();let mut p=Policy::default();p.targets=2;p.scope=0;m.set_policy(p);
 m.note_scoped(h(2,1000,false,1),1,false,false);assert!(m.snapshot(1000).is_none());
 m.note_scoped(h(1,1100,false,1),2,false,false);m.note_scoped(h(2,1200,false,1),1,false,false);assert_eq!(m.snapshot(1200).unwrap()["total"],100);
 p.scope=1;m.set_policy(p);assert!(p.actor(false,true,true,true));assert!(!p.actor(false,false,true,true));
 m.note_scoped(h(2,2000,true,1),1,false,false);assert!(m.snapshot(2000).is_none());
 m.note_scoped(h(2,2100,false,1),1,false,false);m.note_scoped(h(1,2200,false,1),2,false,false);m.note_scoped(h(3,2300,false,1),0,false,false);let v=m.snapshot(2300).unwrap();assert_eq!(v["total"],200);assert_eq!(v["rows"].as_array().unwrap().len(),2);
 p.scope=2;m.set_policy(p);m.note_scoped(h(2,3000,false,1),0,false,false);m.note_scoped(h(1,3100,false,1),2,false,false);m.note_scoped(h(3,3200,false,1),0,false,false);m.note_scoped(h(3,3300,false,2),0,false,false);
 let v=m.snapshot(3300).unwrap();assert_eq!(v["total"],300);assert_eq!(v["rows"].as_array().unwrap().len(),3);assert!(m.select(Some(2)));assert_eq!(m.snapshot(3300).unwrap()["total"],100);
 p.dummy_seconds=60;m.set_policy(p);m.note_scoped(h(2,10000,false,1),0,false,false);m.note_scoped(h(1,11000,false,1),2,false,false);m.note_scoped(h(2,70000,false,1),0,false,false);let v=m.snapshot(70000).unwrap();assert_eq!(v["total"],200);assert_eq!(v["outcome"],"timed");
}

#[cfg(test)]
#[test]
fn companion_timeline_keeps_gaps_and_accepts_late_buckets() {
 let mut meter=Meter::default();
 let mut p=Policy::default();
 p.dummy_seconds=60;
 meter.set_policy(p);
 let hit=|at|Hit{target:9,npc:7,actor:1,name:"Me".into(),job:"Cleric".into(),cp:None,own:true,at,skill:1,dot:false,amount:100,crit:false,dummy:true};
 meter.note(hit(1000));
 meter.note(hit(11000));
 assert_eq!(meter.snapshot(11000).unwrap()["timeline"],json!([[0,100],[10000,100]]));
 meter.note(hit(6100));
 assert_eq!(meter.snapshot(11000).unwrap()["timeline"],json!([[0,100],[5000,100],[10000,100]]));
}

#[cfg(test)] #[test] fn companion_solo_trial_maps_and_target_filters(){
 let mut p=Policy::default();
 for map in [200003,910011,910012,910013,910014,910015,910016,910021,910022,910023,910024,910025,910026,910031,910032,910033,910034,910035,910036,910041,910042,910043,910044,910045,910046,910051,910052,910053,910054,910055,910056,910057,910061,910062,910063,910064,910065,910066,910067]{assert!(p.area(Some(map),false));assert!(p.eligible(Some(map),false,true));assert!(!p.eligible(Some(map),false,false));assert!(p.actor(true,false,false,false));assert!(allowed(Some(map),false));}
 p.targets=2;for map in [200003,910011,910067]{assert!(p.eligible(Some(map),false,false));}
 p.targets=1;assert!(p.eligible(Some(200003),false,false));
 p.dungeon=false;assert!(!p.eligible(Some(200003),false,true));assert!(!p.eligible(Some(910011),false,true));
 assert!(!p.area(Some(20),false));assert!(!dungeon_map(910010));assert!(!dungeon_map(910018));assert!(!dungeon_map(910070));assert!(!dungeon_map(200004));assert!(p.eligible(Some(100001),true,false));
}

#[cfg(test)]
#[test]
fn companion_policy_smart_defaults_preserve_scope() {
    let p = Policy::parse(&serde_json::json!({"protect":false,"frames":true,"scope":"nearby","abyss":true,"world":true,"dummySeconds":180}));
    assert!(p.protect);
    assert!(!p.frames);
    assert_eq!(p.scope,2);
    assert!(p.abyss && p.world);
    assert_eq!(p.dummy_seconds,180);
}

#[cfg(test)]
#[test]
fn companion_training_lab_finish_preserves_totals_and_clock(){
 let mut m=Meter::default();let hit=|at|Hit{target:8,npc:8,actor:1,name:"Me".into(),job:"Cleric".into(),cp:None,own:true,at,skill:17010000,dot:false,amount:100,crit:false,dummy:true};
 for seconds in [30,120]{
  let mut p=Policy::default();p.dummy_seconds=seconds;m.set_policy(p);m.note(hit(1000));m.note(hit(5000));
  let early=m.finish_practice(9000).unwrap().finish();assert_eq!(early["outcome"],"practice");assert_eq!(early["duration"],8000);assert_eq!(early["total"],200);assert_eq!(early["ended"],true);
  m.clear();m.note(hit(1000));m.note(hit(5000));
  let timed=m.finish_practice(1000+i64::from(seconds)*1000).unwrap().finish();assert_eq!(timed["outcome"],"timed");assert_eq!(timed["duration"],i64::from(seconds)*1000);assert_eq!(timed["total"],200);
 }
}

#[cfg(test)] #[test] fn companion_invalidated_hp_drops_denominator_and_eta(){let mut m=Meter::default();m.note(Hit{target:1,npc:7,actor:1,name:"Me".into(),job:"Cleric".into(),cp:None,own:true,at:1000,skill:1,dot:false,amount:100,crit:false,dummy:false});m.target_hp(1,1000,1000,1000);m.target_hp(1,800,1000,6000);assert!(m.snapshot(6000).unwrap()["killEta"].is_number());m.invalidate_target_hp(1);let v=m.snapshot(6000).unwrap();assert!(v["hpPercent"].is_null());assert!(v["hpMax"].is_null());assert!(v["killEta"].is_null());}

#[cfg(test)] #[test] fn companion_validation_unresolved_damage_loss_survives_expiry_and_kill(){
 let mut m=Meter::default();
 let h=|actor,at|Hit{target:7,npc:7,actor,name:format!("P{actor}"),job:"Cleric".into(),cp:None,own:actor==1,at,skill:11,dot:false,amount:100,crit:false,dummy:false};
 m.note(h(1,1000));m.note_unresolved(h(2,1100),0,true,false);
 assert_eq!(m.snapshot(4200).unwrap()["unresolvedActors"],1);
 m.note_scoped(h(2,4500),1,true,false);
 let v=m.snapshot(4500).unwrap();assert_eq!(v["total"],200);assert_eq!(v["unresolvedActors"],0);assert_eq!(v["captureIncomplete"],true);
 m.target_dead_at(7,4600);assert_eq!(m.snapshot(4600).unwrap()["captureIncomplete"],true);
 m.target_spawned(7);m.note(h(1,5000));assert_eq!(m.snapshot(5000).unwrap()["captureIncomplete"],false);
 m.note_unresolved(h(2,5100),0,true,false);m.target_dead_at(7,5200);assert_eq!(m.snapshot(5200).unwrap()["captureIncomplete"],true);
}
#[cfg(test)] #[test] fn companion_validation_recovery_and_recent_damage_after_death(){
 let mut m=Meter::default();
 let h=|actor,at|Hit{target:7,npc:7,actor,name:format!("P{actor}"),job:"Cleric".into(),cp:None,own:actor==1,at,skill:11,dot:false,amount:100,crit:false,dummy:false};
 m.note(h(1,1000));m.note_unresolved(h(2,1100),0,true,false);m.note_scoped(h(2,1200),1,true,false);
 let v=m.snapshot(1200).unwrap();assert_eq!(v["total"],300);assert_eq!(v["captureIncomplete"],false);
 m.health_at(1,true,1300,Some("P1"),&[]);let v=m.snapshot(1400).unwrap();let own=v["rows"].as_array().unwrap().iter().find(|r|r["own"]==true).unwrap();assert!(own["currentDps"].as_f64().unwrap()>0.0);
 m.target_hp(7,990,1000,7000);assert!(m.snapshot(7000).unwrap()["initialHpPercent"].is_null());
}

#[cfg(test)]
#[test]
fn companion_dec31_boss_continuity_and_reset(){
 let mut m=Meter::default();let hit=|at|Hit{target:1,npc:7,actor:1,name:"Me".into(),job:"Cleric".into(),cp:None,own:true,at,skill:1,dot:false,amount:100,crit:false,dummy:false};
 m.note(hit(1000));m.target_hp(1,700,1000,2000);m.mark_capture_loss_at(1,7,70000);assert_eq!(m.snapshot(70000).unwrap()["captureIncomplete"],true);m.incoming(1,1,50,70001);m.healing(1,20,70002);assert_eq!(m.fights[&1].actors[&1].damage_taken,50);assert_eq!(m.fights[&1].actors[&1].healing,20);m.note(hit(71000));assert_eq!(m.snapshot(71000).unwrap()["total"],200);m.capture_gap(71100);
 m.boss_engagement(1,false);m.target_hp(1,1000,1000,72000);assert_eq!(m.snapshot(72000).unwrap()["outcome"],"reset");m.note(hit(74000));assert_eq!(m.snapshot(74000).unwrap()["total"],200);
 m.boss_engagement(1,true);m.note(hit(75000));assert_eq!(m.snapshot(75000).unwrap()["total"],100);m.target_hp(1,600,1000,76000);m.target_hp(1,1000,1000,77000);assert_eq!(m.snapshot(77000).unwrap()["outcome"],serde_json::Value::Null);
 // Actual map loads clear session-scoped entity IDs; long phase pauses without a load still continue.
 let old=m.snapshot(77000).unwrap()["id"].clone();m.clear();assert!(m.snapshot(78000).is_none());
 m.note(hit(79000));let fresh=m.snapshot(79000).unwrap();assert_ne!(fresh["id"],old);assert_eq!(fresh["total"],100);
}

#[cfg(test)]
#[test]
fn companion_ludra_observed_force_all_difficulties(){
 for (map,npcs) in [(600081,[2301030,2301031,2301032,2301038]),(600082,[2301006,2301007,2301008,2301014]),(600083,[2300282,2300283,2300284,2300290])]{
  for npc in npcs{
   assert!(ludra_boss(map,npc));assert!(!ludra_boss(600001,npc));
   for scope in [0,1,2]{for targets in [0,1,2]{
    let mut m=Meter::default();m.policy.scope=scope;m.policy.targets=targets;m.party_context(1,10,false,false);
    let hit=|actor,at|Hit{target:901,npc,actor,name:if actor==1{"Brawler".into()}else{format!("Observed player #{actor}")},job:"Fighter".into(),cp:None,own:actor==1,at,skill:19010000,dot:false,amount:100,crit:false,dummy:false};
    for actor in 2..=10{m.note_scoped(hit(actor,1000+i64::from(actor)),0,true,false);}
    m.note_scoped(hit(1,1100),2,true,false);
    let v=m.snapshot(1200).unwrap();assert_eq!(v["rows"].as_array().unwrap().len(),if scope==0{1}else{10});
    assert_eq!(v["total"],if scope==0{100}else{1000});
    if scope==1{assert_eq!(v["observedOnly"],true);assert_eq!(v["captureIncomplete"],true);assert_eq!(v["encounterGroupCoverage"],false);}
    m.target_dead_at(901,1300);m.target_spawned(901);m.note_scoped(hit(1,2400),2,true,false);
    m.note_scoped(hit(2,2500),0,true,false);
    assert_eq!(m.snapshot(2600).unwrap()["rows"].as_array().unwrap().len(),if scope==0{1}else{2});
   }}
  }
 }
 let mut m=Meter::default();m.note_scoped(Hit{target:1,npc:7,actor:2,name:"Other".into(),job:"Fighter".into(),cp:None,own:false,at:1000,skill:19010000,dot:false,amount:100,crit:false,dummy:false},0,true,false);
 assert!(m.snapshot(1100).is_none(),"party fallback must not affect other bosses");
}

#[cfg(test)]
#[test]
fn companion_ludra_split_follows_local_arena(){
 for (rahu,ketu,final_npc) in [(2301030,2301031,2301038),(2301006,2301007,2301014),(2300282,2300283,2300290)]{
  let mut m=Meter::default();
  let hit=|target,npc,actor,at|Hit{target,npc,actor,name:format!("P{actor}"),job:"Fighter".into(),cp:None,own:actor==1,at,skill:19010000,dot:false,amount:100,crit:false,dummy:false};
  m.note_scoped(hit(20,ketu,8,1000),1,true,false);
  m.note_scoped(hit(10,rahu,2,1100),1,true,false);
  assert!(m.snapshot(1150).is_none());
  m.note_ludra_local_incoming(10,rahu,1200);
  assert_eq!(m.snapshot(1250).unwrap()["target"],10);
  m.note_scoped(hit(10,rahu,1,1300),2,true,false);
  m.note_scoped(hit(20,ketu,1,1400),2,true,false);
  assert_eq!(m.snapshot(1500).unwrap()["target"],10);
  assert_eq!(m.snapshot(1500).unwrap()["total"],200);
  m.note_scoped(hit(30,final_npc,8,1501),1,true,false);
  assert_eq!(m.snapshot(1501).unwrap()["target"],10,"remote non-split boss must not steal the local Ludra arena");
  m.target_dead_at(10,1600);
  m.note_scoped(hit(30,final_npc,1,1700),2,true,false);
  assert_eq!(m.snapshot(1800).unwrap()["target"],30);
 }
}

#[cfg(test)]
#[test]
fn companion_confirmed_reset_recovers_missed_engage_and_ignores_straggler(){
 let hit=|actor,at|Hit{target:1,npc:7,actor,name:format!("P{actor}"),job:"Cleric".into(),cp:None,own:actor==1,at,skill:17010000,dot:false,amount:100,crit:false,dummy:false};
 let mut m=Meter::default();m.policy.targets=2;
 m.note(hit(1,1000));m.target_hp(1,700,1000,2000);m.boss_engagement(1,false);m.target_hp(1,1000,1000,3000);
 m.note(hit(2,4000));assert_eq!(m.snapshot(4000).unwrap()["outcome"],"reset");
 m.note(hit(1,14000));assert_eq!(m.snapshot(14000).unwrap()["total"],100);
 m.target_hp(1,700,1000,15000);m.boss_engagement(1,false);m.target_hp(1,1000,1000,16000);
 m.boss_engagement(1,true);m.note(hit(2,18000));m.target_hp(1,999,1000,19000);
 m.note(hit(1,30000));assert_eq!(m.snapshot(30000).unwrap()["total"],100);
 m.target_hp(1,900,1000,31000);m.note(hit(1,95000));assert_eq!(m.snapshot(95000).unwrap()["total"],200);
}

#[cfg(test)]
#[test]
fn companion_remote_retry_reconnect_and_final_cp_retention(){
 let hit=|actor,at|Hit{target:1,npc:7,actor,name:format!("P{actor}"),job:"Cleric".into(),cp:Some(if actor==1{300000}else{310000}),own:actor==1,at,skill:17010000,dot:false,amount:100,crit:false,dummy:false};
 let mut m=Meter::default();m.policy.targets=2;
 m.party_context(1,2,true,false);
 m.note(hit(1,1000));m.note(hit(2,1200));
 m.target_hp(1,700,1000,2000);m.boss_engagement(1,false);m.target_hp(1,1000,1000,3000);
 m.note(hit(2,4000));assert_eq!(m.snapshot(4000).unwrap()["outcome"],"reset");
 // Confirmed remote-led pull creates its own attempt and retains real damage.
 m.boss_engagement(1,true);m.note(hit(2,5000));m.target_hp(1,850,1000,6000);
 m.note(hit(1,17000));
 let v=m.snapshot(17000).unwrap();assert_eq!(v["attempt"],2);assert_eq!(v["total"],200);
 // A capture gap is not a new attempt without authoritative context evidence.
 m.capture_gap(18000);m.note(Hit{cp:None,..hit(2,19000)});
 let v=m.snapshot(19000).unwrap();assert_eq!(v["attempt"],2);assert_eq!(v["total"],300);assert_eq!(v["captureIncomplete"],true);
 assert_eq!(v["rows"].as_array().unwrap().iter().find(|r|r["name"]=="P2").unwrap()["cp"],310000);
 m.target_dead_at(1,20000);m.party_roster_changed(21000);m.party_context(2,1,true,true);
 let final_view=m.snapshot(22000).unwrap();assert_eq!(final_view["outcome"],"kill");
 assert_eq!(final_view["rows"].as_array().unwrap().iter().find(|r|r["name"]=="P2").unwrap()["cp"],310000);
 // A real context/map reload invalidates all old entity IDs and results.
 m.capture_gap(23000);m.clear();assert!(m.snapshot(24000).is_none());
 m.note(hit(1,25000));let fresh=m.snapshot(25000).unwrap();
 assert_ne!(fresh["id"],final_view["id"]);assert_eq!(fresh["total"],100);assert_eq!(fresh["rows"].as_array().unwrap().len(),1);
}

#[cfg(test)]
#[test]
fn companion_general_boss_focus_stable_across_parallel_hits(){
 let mut m=Meter::default();
 let hit=|target,actor,at,dot|Hit{target,npc:target,actor,name:format!("P{actor}"),job:"Cleric".into(),cp:None,own:actor==1,at,skill:11,dot,amount:100,crit:false,dummy:false};
 for i in 0..10{
  let at=1000+i*500;
  m.note(hit(10,1,at,false));m.note(hit(20,2,at+100,false));
  assert_eq!(m.snapshot(at+100).unwrap()["target"],10);
 }
 m.note(hit(20,1,6000,false));m.note(hit(10,1,6000,false));
 m.note(hit(20,1,7000,false));assert_eq!(m.snapshot(7000).unwrap()["target"],10);
 m.note(hit(20,1,8100,false));assert_eq!(m.snapshot(8100).unwrap()["target"],20);
 m.note(hit(10,1,8200,true));assert_eq!(m.snapshot(8200).unwrap()["target"],20,"periodic damage must not retarget");
 m.note(hit(10,1,8300,false));assert_eq!(m.snapshot(8300).unwrap()["target"],20);
 m.note(hit(10,1,10200,false));assert_eq!(m.snapshot(10200).unwrap()["target"],10);
 m.target_dead_at(10,10300);assert_eq!(m.snapshot(10300).unwrap()["outcome"],"kill");
 m.note(hit(20,2,10400,false));assert_eq!(m.snapshot(10400).unwrap()["target"],20);
 assert!(m.select(Some(20)));m.note(hit(30,1,14000,false));assert_eq!(m.snapshot(14000).unwrap()["target"],20);
 assert!(m.select(None));m.note(hit(30,1,14100,false));assert_eq!(m.snapshot(14100).unwrap()["target"],30);
 // Late observations cannot rewind a newer direct hit.
 m.note(hit(20,1,12000,false));assert_eq!(m.snapshot(14200).unwrap()["target"],30);
 assert_eq!(m.fights[&20].actors[&2].damage,1100);
}

#[cfg(test)]
#[test]
fn companion_general_boss_focus_healer_and_mode_isolation(){
 let hit=|target,actor,at|Hit{target,npc:target,actor,name:format!("P{actor}"),job:"Cleric".into(),cp:None,own:actor==1,at,skill:11,dot:false,amount:100,crit:false,dummy:false};
 let mut m=Meter::default();m.note(hit(10,2,1000));
 for i in 0..6{
  let at=1100+i*300;m.note(hit(20,3,at));m.note(hit(10,2,at+100));
  assert_eq!(m.snapshot(at+100).unwrap()["target"],10);
 }
 m.note(hit(20,3,4800));assert_eq!(m.snapshot(4800).unwrap()["target"],20);
 // After recent local evidence expires, retain a boss still fought by teammates.
 m.note(hit(10,1,5000));assert_eq!(m.snapshot(5000).unwrap()["target"],10);
 m.note(hit(10,2,26000));m.note(hit(20,3,26500));assert_eq!(m.snapshot(26500).unwrap()["target"],10);
 m.note(hit(20,3,28500));assert_eq!(m.snapshot(28500).unwrap()["target"],20);
 for targets in [1,2]{let mut m=Meter::default();m.set_policy(Policy{targets,..Policy::default()});
  m.note(hit(10,1,1000));m.note(hit(20,1,1100));assert_eq!(m.snapshot(1100).unwrap()["target"],20);
 }
}

#[cfg(test)]
mod companion_adaptation_tests {
 use super::*;
 fn hit(i:i32,skill:i32,at:i64)->Hit{Hit{target:1,npc:7,actor:i,name:format!("P{i}"),job:"Cleric".into(),cp:Some(300000),own:i==1,at,skill,dot:false,amount:100,crit:true,dummy:false}}
 #[test]
 fn companion_adaptation_boss_inference_is_conservative(){
  for (map,npc) in [(600081,2301032),(600082,2301008),(600083,2300284)]{
   let mut m=Meter::default();m.note_unknown_ludra_target(map,1,1000);
   assert_eq!(m.infer_ludra_boss(map,1,1802510,1100),None);
   assert_eq!(m.infer_ludra_boss(map,1,1802515,1200),None);
   assert_eq!(m.infer_ludra_boss(map,1,1802520,1300),None);
   assert_eq!(m.infer_ludra_boss(map,1,1802530,1400),Some(npc));
   m.note(Hit{npc,..hit(1,1,1500)});
   assert_eq!(m.snapshot(1500).unwrap()["captureIncomplete"],true);
   assert!(m.snapshot(1500).unwrap()["hpCurrent"].is_null());
   m.target_spawned(1);assert_eq!(m.inferred_boss(1),None);
  }
  let mut m=Meter::default();m.note_unknown_ludra_target(600081,1,1000);
  for (skill,t) in [(1802510,1100),(1801800,1200),(1802520,1300),(1802530,1400)]{assert_eq!(m.infer_ludra_boss(600081,1,skill,t),None);}
  assert_eq!(m.infer_ludra_boss(600080,1,1802510,1500),None);
  assert_eq!(m.infer_ludra_boss(600081,1,1802530,32000),None);
 }
 #[test]
 fn companion_adaptation_summon_pending_requires_confirmation(){
  let mut m=Meter::default();m.note(hit(1,1,1000));
  m.summon_candidate(3,1050);m.note_unresolved(hit(3,2,1100),0,true,false);
  assert_eq!(m.snapshot(1100).unwrap()["total"],100);
  m.confirm_summon_owner(3,1,1200);m.note(hit(1,1,1300));
  assert_eq!(m.snapshot(1300).unwrap()["total"],300);
  m.summon_candidate(4,1400);m.note_unresolved(hit(4,2,1500),0,true,false);
  m.forget_actor_evidence(4);m.confirm_summon_owner(4,1,1600);m.note(hit(1,1,1700));
  assert_eq!(m.snapshot(1700).unwrap()["total"],400);
 }
 #[test]
 fn companion_adaptation_stagger_and_observed_casts(){
  let mut m=Meter::default();m.set_record(true);m.note(hit(1,1,1000));m.note(hit(2,2,1050));
  m.stagger_break(1,1100);m.stagger_break(1,1110);
  m.note(hit(1,1,1200));m.note(hit(2,2,1500));m.stagger_end(1,1600,true);
  m.note(hit(1,1,1700));m.party_cast(2,2,6,1710);m.party_cast(2,2,6,1720);m.party_cast(2,2,7,1730);
  m.boss_cast(1,1802510,1,1740);m.boss_cast(1,1802510,1,1750);
  let v=m.snapshot(1800).unwrap();let w=&v["staggerWindows"][0];
  assert_eq!(w["start"],1100);assert_eq!(w["end"],1600);assert_eq!(w["complete"],true);
  assert_eq!(w["rows"][0]["damage"],100);assert_eq!(w["rows"][1]["damage"],100);
  assert_eq!(v["rows"].as_array().unwrap().iter().find(|r|r["id"]==2).unwrap()["observedCasts"][0]["count"],2);
  assert_eq!(v["bossCasts"].as_array().unwrap().len(),1);
  m.stagger_break(1,1900);m.boss_disappeared(1,2000);
  let v=m.snapshot(2000).unwrap();assert_eq!(v["ended"],false);assert_eq!(v["staggerWindows"][1]["complete"],false);
  m.set_record(false);let v=m.snapshot(2000).unwrap();assert!(v["staggerWindows"].is_null());assert!(v["bossCasts"].is_null());
 }

}
