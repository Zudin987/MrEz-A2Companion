//! Passive server skill-start and cooldown-update records.
//! Protocol layout references: RATmeter (GPL-3.0), Wingbeat SkillStartWire.
//! Retains the local character’s bounded cooldown and timed buff state.
use std::collections::{BTreeMap, BTreeSet};
use std::sync::{Mutex,OnceLock,atomic::{AtomicU8,Ordering}};
use crate::capture::abnormal::{self,Record,Applied};
use std::time::{Instant,Duration,SystemTime,UNIX_EPOCH};
const LIMIT:usize=128;
const MAX_MS:u32=86_400_000;
static MODES:AtomicU8=AtomicU8::new(0);
pub fn modes(cooldowns:bool,buffs:bool){
 let next=u8::from(cooldowns)|(u8::from(buffs)<<1);
 let old=MODES.swap(next,Ordering::AcqRel);
 if old!=next{let mut s=live().lock().unwrap_or_else(|p|p.into_inner());if next&1==0{s.rows.clear();s.cut_stamps.clear();s.event_stamps.clear();s.bar=None;s.presses.clear();s.cast_stamps.clear();s.hit_stamps.clear();}if next&2==0{s.ended_buffs.clear();s.buff_triggers.clear();}if next==0{s.buffs.clear();s.clock=None;}}
}
pub fn tracking_enabled()->bool{MODES.load(Ordering::Acquire)!=0}
pub fn wanted(op:&[u8])->bool{
 let m=MODES.load(Ordering::Relaxed);
 (m&1!=0&&(op==[2,0x38]||op==[0x47,0x38]||op==[0xb3,0x3d]||op==[1,0x38]||op==[0,0x56]||op==[5,0x56]||op==[0x93,0xe2]))||(m!=0&&(op==[0x2a,0x38]||op==[0x2b,0x38]||op==[0x2c,0x38]||op==[0x33,0x36]))
}
// Generated numeric metadata is staged beside this module.
include!("companion_cooldown_data.rs");
fn charge_rule(id:u32)->Option<(u8,u32)>{s2_charge(id).map(|(max,ms,_)|(max,ms))}
// Keep the existing exact non-charge IDs so saved combo rules still match.
fn group(id:u32)->u32{if charge_rule(id).is_some(){s2_group(id)}else{id}}
// Brawler stance variants share a cooldown; preserve exact combo timestamps.
fn row_group(id:u32)->u32{if (19_000_000..20_000_000).contains(&id){s2_group(id)}else{group(id)}}

struct Reader<'a>{bytes:&'a [u8],at:usize}
impl<'a> Reader<'a>{
 fn take(&mut self,n:usize)->Option<&'a [u8]>{let end=self.at.checked_add(n)?;let b=self.bytes.get(self.at..end)?;self.at=end;Some(b)}
 fn byte(&mut self)->Option<u8>{Some(self.take(1)?[0])}
 fn u32(&mut self)->Option<u32>{Some(u32::from_le_bytes(self.take(4)?.try_into().ok()?))}
 fn var(&mut self)->Option<u32>{let mut v=0;for shift in (0..=28).step_by(7){let b=self.byte()?;if shift==28&&b>7{return None}v|=u32::from(b&127)<<shift;if b<128{return Some(v)}}None}
 fn done(&self)->bool{self.at==self.bytes.len()}
}
#[derive(Debug,PartialEq)]
struct Cast{actor:u32,skill:u32,sequence:u8,cooldown:u32,charges:Option<u8>,recharge:Option<u32>}
fn cast(body:&[u8],local:u32)->Option<Cast>{
 let mut r=Reader{bytes:body,at:0};
 let actor=r.var()?;if actor==0||actor!=local{return None}
 let flags=r.byte()?;let skill=r.u32()?;let sequence=r.byte()?;
 if flags&!63!=0||skill==0||skill>i32::MAX as u32{return None}
 if flags&1!=0{r.byte()?;}
 let target=r.byte()?;if target&!3!=0{return None}r.var()?;
 if target&1!=0{r.take(4)?;}r.take(4)?;
 if target&2!=0{r.take(12)?;}r.var()?;r.byte()?;
 if flags&2!=0{r.var()?;}
 let cooldown=r.var()?;
 let charges=if flags&4!=0{Some(r.byte()?)}else{None};
 let recharge=if flags&8!=0{Some(r.var()?)}else{None};
 if flags&16!=0{r.byte()?;}
 if flags&32!=0{let n=r.var()?;if n>1024{return None}for _ in 0..n{r.var()?;r.take(12)?;}}
 if !r.done()||cooldown>MAX_MS||recharge.is_some_and(|ms|ms>MAX_MS){return None}
 Some(Cast{actor,skill,sequence,cooldown,charges,recharge})
}
pub(crate) fn meter_actor(body:&[u8])->Option<i32>{let mut r=Reader{bytes:body,at:0};i32::try_from(r.var()?).ok().filter(|id|*id>0)}
pub(crate) fn meter_cast(body:&[u8],actor:i64)->Option<(i32,u8)>{if actor<=0||actor>i32::MAX as i64{return None}cast(body,actor as u32).map(|c|(c.skill as i32,c.sequence))}
fn updates(body:&[u8])->Option<Vec<(u32,u32)>>{
 let mut r=Reader{bytes:body,at:0};let n=r.byte()? as usize;let mut rows=Vec::with_capacity(n);
 for _ in 0..n{let skill=r.u32()?;let ms=r.var()?;if skill==0||skill>i32::MAX as u32||ms>MAX_MS||rows.iter().any(|&(id,_)|id==skill){return None}rows.push((skill,ms));}
 if !r.done(){return None}Some(rows)
}
#[derive(Clone, Copy)]
struct Charges {
    available: Option<u8>,
    next: Option<Instant>,
    capacity: Option<u8>,
    interval: Option<u32>,
    estimated: bool,
}

impl Charges {
    fn projected(mut self, now: Instant) -> Self {
        let Some(next) = self.next.filter(|next| *next <= now) else {
            return self;
        };
        self.next = None;
        let Some(count) = self.available else {
            return self;
        };
        let missing = self.capacity.map_or(1, |max| max.saturating_sub(count));
        let recovered = self.interval.filter(|_| self.capacity.is_some()).map_or(1, |interval| {
            1 + now.duration_since(next).as_millis() / u128::from(interval)
        }).min(u128::from(missing)) as u8;
        self.available = Some(count.saturating_add(recovered));
        self.estimated |= recovered > 0;
        if recovered < missing {
            if let Some(interval) = self.interval {
                self.next = Some(deadline(next, u32::from(recovered) * interval));
            }
        }
        self
    }
}

#[derive(Clone)]
struct Skill {
    estimated: bool,
    at: Instant,
    deadline: Instant,
    charge: Option<Charges>,
    last_cast: Option<(u32, u8, Instant)>,
}

fn note_cast(s: &mut State, cast: &Cast) {
    let id = group(cast.skill);
    // Keep an independent bounded timestamp even when no cooldown is reported.
    let stamp=wall_ms();
    if s.cast_stamps.get(&id).is_none_or(|(at,seq)|*seq!=cast.sequence||stamp.saturating_sub(*at)>100){
        if !s.cast_stamps.contains_key(&id)&&s.cast_stamps.len()>=LIMIT {
            if let Some(old)=s.cast_stamps.iter().min_by_key(|(_,v)|v.0).map(|(&id,_)|id){s.cast_stamps.remove(&old);}
        }
        s.cast_stamps.insert(id,(stamp,cast.sequence));
    }
}

fn record_cast(s: &mut State, cast: Cast, now: Instant) {
    note_cast(s, &cast);
    s.presses.remove(&s2_group(cast.skill));
    let id=row_group(cast.skill);
    let prior = s.rows.get(&id);
    if prior.and_then(|skill| skill.last_cast).is_some_and(|(skill, sequence, at)| {
        skill == cast.skill && sequence == cast.sequence
            && now.saturating_duration_since(at) < Duration::from_millis(100)
    }) {
        return;
    }

    let rule = charge_rule(cast.skill);
    let old = prior.and_then(|skill| skill.charge).map(|charge| charge.projected(now));
    let reported_next = cast.recharge.filter(|ms| *ms > 0);
    let is_charge = rule.is_some() || old.is_some() || cast.charges.is_some() || reported_next.is_some();
    if !is_charge && cast.cooldown == 0 {
        s.rows.retain(|&old,_| s2_group(old)!=s2_group(cast.skill));
        return;
    }
    let charge = is_charge.then(|| {
        let same_variant = prior.and_then(|skill| skill.last_cast)
            .is_some_and(|(skill, _, _)| skill == cast.skill);
        let available = cast.charges.or_else(|| {
            old.and_then(|charge| charge.available).map(|count| count.saturating_sub(1))
        });
        let capacity = rule.map(|(max, _)| max).filter(|max| {
            available.is_none_or(|count| count <= *max && (count < *max || reported_next.is_none()))
        });
        let mut interval = old.filter(|_| same_variant).and_then(|charge| charge.interval)
            .or_else(|| rule.map(|(_, ms)| ms));
        if let (Some(max), Some(recharge), Some(before), Some(after)) =
            (capacity, reported_next, old, available)
        {
            if same_variant && before.available == Some(max) && after == max - 1 && before.next.is_none() {
                interval = Some(recharge);
            }
        }
        // A cast from a full charge bank reports one complete recharge interval.
        if rule.is_some() && old.is_none() && capacity.is_some_and(|max|available==Some(max-1)) {
            if let Some(ms)=reported_next { interval=Some(ms); }
        }
        let known_full = capacity.is_some_and(|max| available == Some(max));
        // Ruinous Blow's last charge locks the bank until the pending recharge
        // plus one interval. The game's reported next time already includes this
        // lock: never add the interval again to an authoritative report.
        let lock_last = s2_charge(cast.skill).is_some_and(|(_,_,lock)|lock)
            && available == Some(0) && old.is_some_and(|c|c.available==Some(1));
        let predicted_lock = if lock_last && reported_next.is_none() {
            old.and_then(|c|c.next).zip(interval).map(|(next,per)|deadline(next.max(now),per))
        } else { None };
        let next = if known_full {
            None
        } else {
            reported_next.map(|ms| deadline(now, ms))
                .or(predicted_lock)
                .or_else(|| old.and_then(|charge| charge.next))
                .or_else(|| (available == Some(0) && cast.cooldown > 0)
                    .then(|| deadline(now, cast.cooldown)))
        };
        Charges {
            available,
            next,
            capacity,
            interval,
            estimated: (cast.charges.is_none() && available.is_some()) || predicted_lock.is_some(),
        }
    });
    put(s, id, Skill {
        estimated: true,
        at: now,
        deadline: deadline(now, cast.cooldown),
        charge,
        last_cast: Some((cast.skill, cast.sequence, now)),
    });
}

fn record_update(s: &mut State, skill: u32, ms: u32, now: Instant) {
    // The server may report a group instead of the selected variant.
    let id = s.rows.iter().filter(|entry|s2_group(*entry.0)==s2_group(skill)).max_by_key(|(_,r)|r.at).map(|(&id,_)|id).unwrap_or_else(||row_group(skill));
    let old = s.rows.get(&id);
    let charge = old.and_then(|entry| entry.charge).or_else(|| {
        charge_rule(skill).map(|(max, interval)| Charges {
            available: None, next: None, capacity: Some(max), interval: Some(interval), estimated: false,
        })
    }).map(|charge| {
        // A zero generic cooldown does not confirm a recovered charge or cancel its timer.
        if ms == 0 {
            return charge;
        }
        let mut current = charge.projected(now);
        if !current.capacity.is_some_and(|max| current.available == Some(max)) {
            current.next = Some(deadline(now, ms));
        }
        current
    });
    put(s, id, Skill {
        estimated: false,
        at: now,
        deadline: deadline(now, ms),
        charge,
        last_cast: old.and_then(|entry| entry.last_cast),
    });
}

#[derive(Clone)]
struct Buff{abnormal:u32,deadline:Instant,caster:i32,observed:Instant}

#[derive(Default)]
struct State{actor:Option<i64>,identity:String,rows:BTreeMap<u32,Skill>,cast_stamps:BTreeMap<u32,(i64,u8)>,hit_stamps:BTreeMap<u32,i64>,buff_triggers:BTreeMap<(u32,Option<u32>),i64>,cut_stamps:BTreeMap<u32,(u8,Instant)>,event_stamps:BTreeMap<(bool,u32,usize),Instant>,bar:Option<BTreeMap<u8,Vec<u32>>>,presses:BTreeMap<u32,Instant>,buffs:BTreeMap<i32,Buff>,ended_buffs:BTreeSet<u32>,clock:Option<i64>}
static LIVE:OnceLock<Mutex<State>>=OnceLock::new();
fn live()->&'static Mutex<State>{LIVE.get_or_init(||Mutex::new(State::default()))}
fn reset_if(s:&mut State,actor:Option<i64>,identity:&str){
 if s.actor!=actor||s.identity!=identity||actor.is_none()||identity.is_empty(){
  s.rows.clear();s.cut_stamps.clear();s.event_stamps.clear();s.bar=None;s.presses.clear();s.cast_stamps.clear();s.hit_stamps.clear();s.buffs.clear();s.ended_buffs.clear();s.buff_triggers.clear();s.clock=None;s.actor=actor;s.identity=identity.to_owned();
 }
}
pub fn clear(){if let Some(lock)=LIVE.get(){let mut s=lock.lock().unwrap_or_else(|p|p.into_inner());*s=State::default();}}
fn deadline(now:Instant,ms:u32)->Instant{now+Duration::from_millis(u64::from(ms))}
fn put(s:&mut State,id:u32,value:Skill){
 if !s.rows.contains_key(&id)&&s.rows.len()>=LIMIT{if let Some(old)=s.rows.iter().min_by_key(|(_,v)|v.at).map(|(&k,_)|k){s.rows.remove(&old);}}
 s.rows.insert(id,value);
}
// Apply the exact triggered skill's table effect once per cast.  A later
// authoritative cooldown list always replaces this local prediction.
fn apply_cast_cuts(s:&mut State,id:u32,seq:u8,now:Instant){
 let cuts=s2_cuts(id); if cuts.is_empty(){return}
 if s.cut_stamps.get(&id).is_some_and(|(old,at)|*old==seq&&now.saturating_duration_since(*at)<Duration::from_millis(400)){return}
 if s.cut_stamps.len()>=LIMIT&&!s.cut_stamps.contains_key(&id){if let Some(old)=s.cut_stamps.iter().min_by_key(|(_,v)|v.1).map(|(&id,_)|id){s.cut_stamps.remove(&old);}}
 s.cut_stamps.insert(id,(seq,now));
 for &(delta,ratio,groups) in cuts {adjust_rows(s,delta,ratio,groups,now);}
}
fn adjust_rows(s:&mut State,delta:i32,ratio:bool,groups:&[u32],now:Instant){
 for (&skill,row) in &mut s.rows {
  if !groups.contains(&s2_group(skill)){continue}
  let adjust=|end:Instant|{let left=end.saturating_duration_since(now).as_millis().min(u128::from(MAX_MS)) as i64; if left==0{return end} let change=if ratio{left*i64::from(delta)/10_000}else{i64::from(delta)};deadline(now,(left+change).clamp(0,i64::from(MAX_MS))as u32)};
  row.deadline=adjust(row.deadline);row.estimated=true;
  if let Some(charge)=&mut row.charge{*charge=charge.projected(now);if let Some(next)=charge.next {charge.next=Some(adjust(next));charge.estimated=true;}}
 }
}
fn defense(s:&mut State,block:bool,now:Instant){
 let active:BTreeSet<u32>=s.buffs.values().filter(|b|b.deadline>now).map(|b|b.abnormal).collect();
 for id in active{
  for (i,&(delta,ratio,groups,gap)) in s2_event_cuts(block,id).iter().enumerate(){
   let key=(block,id,i);
   if gap>0 && s.event_stamps.get(&key).is_some_and(|at|now.saturating_duration_since(*at)<Duration::from_millis(u64::from(gap))){continue}
   if gap>0{s.event_stamps.insert(key,now);}
   adjust_rows(s,delta,ratio,groups,now);
  }
 }
}
pub(crate) fn observe_defense(actor:i64,block:bool){
 if !hit_enabled(){return}
 let mut s=live().lock().unwrap_or_else(|p|p.into_inner());
 if s.actor==Some(actor)&&hit_enabled(){defense(&mut s,block,Instant::now());}
}

// Full/changed quick slots and loadout switch frames. A partial or invalid
// frame never replaces the previous confirmed skill bar.
fn parse_bar(op:&[u8],body:&[u8])->Option<BTreeMap<u8,Vec<u32>>>{
 let mut r=Reader{bytes:body,at:0};let mut bar=BTreeMap::new();
 let loadout=op==[0x93,0xe2];
 let number=if loadout{r.byte()?}else{0};
 let n=if loadout{u32::from(r.byte()?)}else{r.var()?};
 if n>64{return None}
 for _ in 0..n{
  let (slot,kind,skill,stack)=if loadout{
   if r.byte()?!=3{if (0..8).all(|i|bar.contains_key(&i)){return Some(bar)}else{return None}}
   if r.byte()?!=number{return None}
   let slot=r.byte()?;let skill=r.u32()?;let count=u32::from(r.byte()?);
   (slot,0,skill,count)
  }else{
   let flags=r.byte()?;if flags>1{return None}
   let slot=r.byte()?;let kind=r.byte()?;r.take(12)?;let skill=r.u32()?;
   let count=if flags==1{r.var()?}else{0};(slot,kind,skill,count)
  };
  if stack>16{return None}
  let mut skills=Vec::new();
  if kind==0&&s2_use(skill){skills.push(s2_group(skill));}
  for _ in 0..stack{let id=r.u32()?;if kind==0&&s2_use(id){skills.push(s2_group(id));}}
  if !loadout{r.take(6)?;}
  if bar.insert(slot,skills).is_some(){return None}
 }
 if !r.done(){return None}
 if loadout&&!(0..8).all(|i|bar.contains_key(&i)){return None}
 Some(bar)
}
fn skill_press(body:&[u8])->Option<u32>{
 if body.len()!=7{return None}
 let id=u32::from_le_bytes(body[3..].try_into().ok()?);
 (s2_use(id)&&s2_base(id).is_some()).then_some(id)
}
pub fn observe(opcode:&[u8],body:&[u8],actor:i64,identity:&str){
 if actor<=0||actor>i32::MAX as i64||identity.is_empty(){return}
 let now=Instant::now();
 if opcode==[2,0x38]{
  let Some(mut c)=cast(body,actor as u32)else{return};
  let mut s=live().lock().unwrap_or_else(|p|p.into_inner());reset_if(&mut s,Some(actor),identity);
  if MODES.load(Ordering::Relaxed)&1!=0 {
   apply_cast_cuts(&mut s,c.skill,c.sequence,now);
   if s2_use(c.skill){
    // The wire field named cooldown by the old parser is cast duration.
    // Start with the table estimate; a 47 38 update will replace it.
    c.cooldown=s2_base(c.skill).unwrap_or(0);
    // Missing charge-count field is unknown, not a confirmed empty bank.
    // record_cast can estimate from a previously observed count.
    record_cast(&mut s,c,now);
   } else { note_cast(&mut s,&c); }
  }
 }else if opcode==[0xb3,0x3d]||opcode==[1,0x38]{
  let Some(id)=skill_press(body)else{return};
  let mut s=live().lock().unwrap_or_else(|p|p.into_inner());reset_if(&mut s,Some(actor),identity);
  if !hit_enabled(){return}
  // A press alone does not confirm a cast: never consume charges, emit a
  // hit/cast event, or overwrite a running server timer. A fresh non-charge
  // skill can display an estimated timer until the authoritative cast/update.
  s.presses.retain(|_,t|now.saturating_duration_since(*t)<Duration::from_secs(1));
  let key=row_group(id);
  if s.presses.contains_key(&s2_group(id)){return}
  if s.presses.len()<LIMIT{s.presses.insert(s2_group(id),now);}
  if charge_rule(id).is_none()&&s.rows.get(&key).is_none_or(|row|row.deadline<=now&&row.charge.is_none()){
   if let Some(ms)=s2_base(id).filter(|&ms|ms>0){
    put(&mut s,key,Skill{estimated:true,at:now,deadline:deadline(now,ms),charge:None,last_cast:None});
   }
  }
 }else if opcode==[0,0x56]||opcode==[5,0x56]||opcode==[0x93,0xe2]{
  let Some(bar)=parse_bar(opcode,body)else{return};
  let mut s=live().lock().unwrap_or_else(|p|p.into_inner());reset_if(&mut s,Some(actor),identity);
  if !hit_enabled(){return}
  if opcode==[5,0x56]{if let Some(old)=s.bar.as_mut(){old.extend(bar);}}
  else if bar.values().any(|ids|!ids.is_empty()){s.bar=Some(bar);}
 }else if opcode==[0x47,0x38]{
  let Some(rows)=updates(body)else{return};
  let mut s=live().lock().unwrap_or_else(|p|p.into_inner());reset_if(&mut s,Some(actor),identity);
  if MODES.load(Ordering::Relaxed)&1==0{return}
  for (id,ms) in rows{record_update(&mut s,id,ms,now);}
 }
}
#[derive(Debug)]
pub struct Row {
    pub id:u32,
    pub remaining:u64,
    pub charge_tracked:bool,
    pub charges:Option<u8>,
    pub max:Option<u8>,
    pub next:Option<u64>,
    pub estimated:bool,
}
fn rows_at(s:&State,now:Instant)->Vec<Row> {
    let remaining = |at: Instant| {
        let ns = at.saturating_duration_since(now).as_nanos();
        ns.div_ceil(1_000_000) as u64
    };
    s.rows.iter().filter(|(id,_)|s.bar.as_ref().is_none_or(|bar|bar.values().all(Vec::is_empty)||bar.values().flatten().any(|&active|active==s2_group(**id)))).map(|(&id,skill)| {
        let charge = skill.charge.map(|charge| charge.projected(now));
        Row {
            id,
            remaining: remaining(skill.deadline),
            charge_tracked: charge.is_some(),
            charges: charge.and_then(|c| c.available),
            max: charge.and_then(|c| c.capacity),
            next: charge.and_then(|c| c.next).map(remaining),
            estimated: charge.map_or(skill.estimated,|c| c.estimated),
        }
    }).collect()
}
pub fn snapshot(actor:Option<i64>,identity:&str)->Vec<Row>{
 if MODES.load(Ordering::Relaxed)&1==0{return Vec::new()}
 let mut s=live().lock().unwrap_or_else(|p|p.into_inner());reset_if(&mut s,actor,identity);
 rows_at(&s,Instant::now())
}
pub fn cast_snapshot(actor:Option<i64>,identity:&str)->Vec<serde_json::Value>{
 if MODES.load(Ordering::Relaxed)&1==0{return Vec::new()}
 let mut s=live().lock().unwrap_or_else(|p|p.into_inner());reset_if(&mut s,actor,identity);
 let now=wall_ms();s.cast_stamps.retain(|_,(at,_)|now.saturating_sub(*at)<=5000);
 s.cast_stamps.iter().map(|(&id,&(at,_))|serde_json::json!({"id":id,"at":at})).collect()
}
// The existing decoded damage stream supplies only direct local hits.
pub(crate) fn hit_enabled()->bool{MODES.load(Ordering::Relaxed)&1!=0}
fn note_hit(s:&mut State,actor:i64,skill:u32,stamp:i64){
 if s.actor!=Some(actor)||s.identity.is_empty()||skill==0||skill>i32::MAX as u32{return}
 let id=group(skill);
 if !s.hit_stamps.contains_key(&id)&&s.hit_stamps.len()>=LIMIT{
  if let Some(old)=s.hit_stamps.iter().min_by_key(|(_,at)|**at).map(|(&id,_)|id){s.hit_stamps.remove(&old);}
 }
 s.hit_stamps.insert(id,stamp);
}
pub(crate) fn observe_direct_hit(actor:i64,skill:u32){
 if !hit_enabled(){return}
 let mut s=live().lock().unwrap_or_else(|p|p.into_inner());
 if hit_enabled(){note_hit(&mut s,actor,skill,wall_ms());}
}
pub fn hit_snapshot(actor:Option<i64>,identity:&str)->Vec<serde_json::Value>{
 if !hit_enabled(){return Vec::new()}
 let mut s=live().lock().unwrap_or_else(|p|p.into_inner());reset_if(&mut s,actor,identity);
 let now=wall_ms();s.hit_stamps.retain(|_,at|now.saturating_sub(*at)<=5000);
 s.hit_stamps.iter().map(|(&id,&at)|serde_json::json!({"id":id,"at":at})).collect()
}
fn note_buff_trigger(s:&mut State,a:&Applied,wall:i64){
 if s.actor!=Some(i64::from(a.caster))||a.caster<=0||a.abnormal==0{return}
 let key=(a.abnormal,a.skill.map(group));
 if !s.buff_triggers.contains_key(&key)&&s.buff_triggers.len()>=LIMIT{
  if let Some(old)=s.buff_triggers.iter().min_by_key(|(_,at)|**at).map(|(&key,_)|key){s.buff_triggers.remove(&old);}
 }
 s.buff_triggers.insert(key,wall);
}
pub fn buff_trigger_snapshot(actor:Option<i64>,identity:&str)->Vec<serde_json::Value>{
 if MODES.load(Ordering::Relaxed)&2==0{return Vec::new()}
 let mut s=live().lock().unwrap_or_else(|p|p.into_inner());reset_if(&mut s,actor,identity);
 let now=wall_ms();s.buff_triggers.retain(|_,at|now.saturating_sub(*at)<=5000);
 s.buff_triggers.iter().map(|(&(id,skill),&at)|serde_json::json!({"id":id,"skill":skill,"at":at})).collect()
}
// Use the pinned parser's strict add/change/remove/list layouts. Keep only
// timed abnormalities on our own character, never the combat history.
fn wall_ms()->i64{SystemTime::now().duration_since(UNIX_EPOCH).map(|d|d.as_millis() as i64).unwrap_or_default()}
fn note_buff(s:&mut State,a:Applied,now:Instant,wall:i64,added:bool){
 let (Some(end),Some(length))=(a.end_ms,a.length_ms)else{return};
 if a.abnormal==0||length<=0||length>i64::from(MAX_MS){return}
 if added{s.clock=Some(end.saturating_sub(length).saturating_sub(wall));}
 let left=end.saturating_sub(s.clock.unwrap_or(0)).saturating_sub(wall);
 if left<=0||left>i64::from(MAX_MS){s.buffs.remove(&a.instance);return}
 if !s.buffs.contains_key(&a.instance)&&s.buffs.len()>=LIMIT{if let Some(key)=s.buffs.iter().min_by_key(|(_,v)|v.deadline).map(|(&id,_)|id){s.buffs.remove(&key);}}
 s.buffs.retain(|_,b|b.deadline>now);
 s.buffs.insert(a.instance,Buff{abnormal:a.abnormal,deadline:deadline(now,left as u32),caster:a.caster,observed:now});
 static STACK_LIMITS:OnceLock<std::collections::HashMap<u32,u32>>=OnceLock::new();
 let limits=STACK_LIMITS.get_or_init(||abnormal::stack_limits(include_str!("../../../src/data/abnormals.json")));
 if let Some(&limit)=limits.get(&a.abnormal).filter(|&&n|n>0){
  while s.buffs.values().filter(|b|b.abnormal==a.abnormal).count()>limit as usize {
   let Some(old)=s.buffs.iter().filter(|(id,b)|**id!=a.instance&&b.abnormal==a.abnormal)
    .min_by_key(|(_,b)|b.observed).map(|(&id,_)|id)else{break};
   s.buffs.remove(&old);
  }
 }
}
pub fn observe_buff(packet:&[u8],actor:i64,identity:&str){
 if !tracking_enabled()||actor<=0||identity.is_empty(){return}
 let Some(record)=abnormal::parse(packet)else{return};
 let now=Instant::now();let wall=wall_ms();
 let mut s=live().lock().unwrap_or_else(|p|p.into_inner());reset_if(&mut s,Some(actor),identity);
 if !tracking_enabled(){return}
 match record{
 Record::Added(a) if i64::from(a.entity)==actor=>{if a.length_ms.is_some_and(|n|n>0&&n<=i64::from(MAX_MS)){note_buff_trigger(&mut s,&a,wall);}note_buff(&mut s,a,now,wall,true);},
 Record::Changed(a) if i64::from(a.entity)==actor=>{if a.restarted&&a.length_ms.is_some_and(|n|n>0&&n<=i64::from(MAX_MS)){note_buff_trigger(&mut s,&a,wall);}note_buff(&mut s,a,now,wall,false);},
 Record::Removed{entity,list} if i64::from(entity)==actor=>{
  for r in list {
   if let Some(buff)=s.buffs.remove(&r.instance) {
    if s.ended_buffs.len()<LIMIT {s.ended_buffs.insert(buff.abnormal);}
   }
  }
 },
 Record::Listed{entity,own:true,list} if i64::from(entity)==actor=>{s.buffs.clear();s.ended_buffs.clear();for a in list{note_buff(&mut s,a,now,wall,false);}},
 _=>{}
 }
}
static BUFF_NAMES:OnceLock<serde_json::Value>=OnceLock::new();
pub fn buff_snapshot(actor:Option<i64>,identity:&str)->(Vec<serde_json::Value>,Vec<u32>){
 if MODES.load(Ordering::Relaxed)&2==0{return (Vec::new(),Vec::new())}
 let mut s=live().lock().unwrap_or_else(|p|p.into_inner());
 reset_if(&mut s,actor,identity);
 let now=Instant::now();
 let mut ended=std::mem::take(&mut s.ended_buffs);
 s.buffs.retain(|_,buff|{
  if buff.deadline>now {return true;}
  if ended.len()<LIMIT {ended.insert(buff.abnormal);}
  false
 });
 if s.buffs.is_empty(){return (Vec::new(),ended.into_iter().collect())}
 let names=BUFF_NAMES.get_or_init(||serde_json::from_str(include_str!("../../../src/data/i18n/abnormals/en.json")).unwrap_or_default());
 let mut rows:BTreeMap<u32,(u64,u32,u64,u64,u64)>=BTreeMap::new();
 for buff in s.buffs.values(){
  // A removed or expired instance does not end an effect with another active stack.
  ended.remove(&buff.abnormal);
  let left=buff.deadline.saturating_duration_since(now).as_millis() as u64;
  let row=rows.entry(buff.abnormal).or_insert((0,0,0,0,0));
  row.0=row.0.max(left);
  row.1+=1;
  if buff.caster<=0{row.4=row.4.max(left);}else if Some(i64::from(buff.caster))==actor{row.2=row.2.max(left);}else{row.3=row.3.max(left);}
 }
 let rows=rows.into_iter().filter_map(|(id,(remaining,stacks,own,other,unknown))|{
  let name=names.get(id.to_string())?.as_str()?;
  Some(serde_json::json!({"id":id,"name":name,"remaining":remaining,"stacks":stacks,"ownRemaining":own,"otherRemaining":other,"unknownRemaining":unknown}))
 }).collect();
 (rows,ended.into_iter().collect())
}
#[cfg(test)]
mod tests{
 use super::*;
 #[test]fn combo_sources_are_local_and_bounded(){
  let mut s=State{actor:Some(7),identity:"A:me".into(),..State::default()};
  note_hit(&mut s,8,17100010,1);assert!(s.hit_stamps.is_empty());
  note_hit(&mut s,7,17100010,2);assert_eq!(s.hit_stamps.get(&17100000),Some(&2));
  for n in 1..200{note_hit(&mut s,7,n,i64::from(n));}assert_eq!(s.hit_stamps.len(),LIMIT);
  let mut a=Applied{entity:7,instance:1,abnormal:42,length_ms:Some(1000),end_ms:Some(2000),caster:8,level:1,skill:Some(17100010),restarted:false};
  note_buff_trigger(&mut s,&a,5);assert!(s.buff_triggers.is_empty());
  a.caster=0;note_buff_trigger(&mut s,&a,5);assert!(s.buff_triggers.is_empty());
  a.caster=7;note_buff_trigger(&mut s,&a,6);assert_eq!(s.buff_triggers.get(&(42,Some(17100000))),Some(&6));
  reset_if(&mut s,Some(9),"A:other");assert!(s.hit_stamps.is_empty()&&s.buff_triggers.is_empty());
 }
 #[test]fn exact_charge_rules(){assert_eq!(charge_rule(17100130),Some((3,6000)));assert_eq!(charge_rule(17100150),Some((3,4000)));assert_eq!(charge_rule(17120230),Some((2,8000)));assert_eq!(charge_rule(17100000),None);}
 fn var(mut n:u32,b:&mut Vec<u8>){loop{let low=(n&127) as u8;n>>=7;b.push(low|if n>0{128}else{0});if n==0{return}}}
 fn body(f:u8,t:u8)->Vec<u8>{let mut b=vec![1,f];b.extend(17010001u32.to_le_bytes());b.push(3);if f&1!=0{b.push(4)}b.extend([t,100]);if t&1!=0{b.extend([0;4])}b.extend([0;4]);if t&2!=0{b.extend([0;12])}var(1000,&mut b);b.push(0);if f&2!=0{b.push(8)}var(5000,&mut b);if f&4!=0{b.push(2)}if f&8!=0{var(2000,&mut b)}if f&16!=0{b.push(1)}if f&32!=0{b.extend([1,100]);b.extend([0;12])}b}
 #[test]fn all_layouts_and_reject_truncation(){for f in 0..64{for t in 0..4{let b=body(f,t);let c=cast(&b,1).unwrap();assert_eq!(c.cooldown,5000);assert_eq!(c.charges,if f&4!=0{Some(2)}else{None});assert_eq!(c.recharge,if f&8!=0{Some(2000)}else{None});assert!(cast(&b,2).is_none());for n in 0..b.len(){assert!(cast(&b[..n],1).is_none())}let mut extra=b;extra.push(0);assert!(cast(&extra,1).is_none());}}}
 #[test]fn strict_updates(){let mut b=vec![1];b.extend(17010001u32.to_le_bytes());var(2000,&mut b);assert_eq!(updates(&b),Some(vec![(17010001,2000)]));for n in 0..b.len(){assert!(updates(&b[..n]).is_none())}b.push(0);assert!(updates(&b).is_none());}
 #[test]fn bounded_and_identity(){let mut s=State::default();reset_if(&mut s,Some(1),"one");let now=Instant::now();for i in 1..=1000{put(&mut s,i,Skill{estimated:false,at:now,deadline:now,charge:None,last_cast:None});}assert_eq!(s.rows.len(),LIMIT);reset_if(&mut s,Some(2),"two");assert!(s.rows.is_empty());}
    fn sample_cast(sequence:u8,cooldown:u32,charges:Option<u8>,recharge:Option<u32>)->Cast {
        Cast { actor:1,skill:17100130,sequence,cooldown,charges,recharge }
    }
    fn charge_row(s:&State, now:Instant)->(bool,Option<u8>,Option<u64>,bool) {
        let row=rows_at(s,now).remove(0);
        (row.charge_tracked,row.charges,row.next,row.estimated)
    }

    #[test]
    fn ruinous_blow_locked_bank_recovers_one_then_the_other() {
        let mut s=State::default();
        let t=Instant::now();
        let c=|sequence,charges,recharge|Cast{actor:1,skill:11100340,sequence,cooldown:20000,charges,recharge};
        record_cast(&mut s,c(1,Some(1),Some(20000)),t);
        record_cast(&mut s,c(2,Some(0),None),deadline(t,10000));
        assert_eq!(charge_row(&s,deadline(t,21500)).1,Some(0));
        assert_eq!(charge_row(&s,deadline(t,40000)).1,Some(1));
        assert_eq!(charge_row(&s,deadline(t,60000)).1,Some(2));
        record_cast(&mut s,c(3,Some(0),Some(38000)),deadline(t,42000));
        assert_eq!(charge_row(&s,deadline(t,79999)).1,Some(0));
        assert_eq!(charge_row(&s,deadline(t,80000)).1,Some(1));
    }

    #[test]
    fn zero_count_without_a_new_timer_preserves_running_recharge() {
        let mut s=State::default();
        let t=Instant::now();
        record_cast(&mut s,sample_cast(1,0,Some(2),Some(6000)),t);
        record_cast(&mut s,sample_cast(2,0,Some(1),None),deadline(t,1000));
        record_cast(&mut s,sample_cast(3,0,Some(0),Some(0)),deadline(t,2000));
        record_update(&mut s,17100130,0,deadline(t,2500));
        assert_eq!(charge_row(&s,deadline(t,5999)),(true,Some(0),Some(1),false));
        assert_eq!(charge_row(&s,deadline(t,6000)),(true,Some(1),Some(6000),true));
        assert_eq!(charge_row(&s,deadline(t,12000)),(true,Some(2),Some(6000),true));
        assert_eq!(charge_row(&s,deadline(t,18000)),(true,Some(3),None,true));
    }

    #[test]
    fn zero_with_no_timer_waits_for_the_server() {
        let mut s=State::default();
        let t=Instant::now();
        record_cast(&mut s,sample_cast(1,0,Some(0),None),t);
        assert_eq!(charge_row(&s,deadline(t,10000)),(true,Some(0),None,false));
        record_update(&mut s,17100130,3000,deadline(t,10000));
        assert_eq!(charge_row(&s,deadline(t,12000)),(true,Some(0),Some(1000),false));
        assert_eq!(charge_row(&s,deadline(t,13000)),(true,Some(1),Some(6000),true));
        record_update(&mut s,17100130,4000,deadline(t,13500));
        assert_eq!(charge_row(&s,deadline(t,13500)),(true,Some(1),Some(4000),true));
    }

    #[test]
    fn spends_projected_charges_then_accepts_authoritative_correction() {
        let mut s=State::default();
        let t=Instant::now();
        record_cast(&mut s,sample_cast(1,0,Some(0),Some(1000)),t);
        record_cast(&mut s,sample_cast(2,0,None,None),deadline(t,1250));
        assert_eq!(charge_row(&s,deadline(t,1251)),(true,Some(0),Some(5749),true));
        record_cast(&mut s,sample_cast(3,0,Some(2),Some(2000)),deadline(t,1350));
        record_cast(&mut s,sample_cast(4,0,None,None),deadline(t,1600));
        record_cast(&mut s,sample_cast(4,0,None,None),deadline(t,1610));
        assert_eq!(charge_row(&s,deadline(t,1610)),(true,Some(1),Some(1740),true));
    }

    #[test]
    fn unknown_capacity_does_not_fill_a_bank_from_one_timer() {
        let mut s=State::default();
        let t=Instant::now();
        record_cast(&mut s,Cast { skill:17010001,..sample_cast(1,0,Some(0),Some(1000)) },t);
        assert_eq!(charge_row(&s,deadline(t,10000)),(true,Some(1),None,true));
        assert_eq!(rows_at(&s,t)[0].max,None);
        let mut new_session=State::default();
        record_update(&mut new_session,17100130,1000,t);
        assert_eq!(charge_row(&new_session,deadline(t,2000)),(true,None,None,false));
    }

}
pub fn buffs_enabled()->bool{MODES.load(Ordering::Relaxed)&2!=0}
pub fn resources()->(usize,usize){
 let state=live().lock().unwrap_or_else(|e|e.into_inner());
 (state.rows.len(),state.buffs.len())
}


#[cfg(test)]
mod hardening_tests {
 use super::*;
 #[test] fn brawler_shared_row_preserves_exact_casts() {
  let mut s=State::default();let now=Instant::now();
  for (i,id) in [19150000,19160000].into_iter().enumerate(){
   record_cast(&mut s,Cast{actor:1,skill:id,sequence:i as u8,cooldown:10000,charges:None,recharge:None},now+Duration::from_secs(i as u64));
  }
  assert_eq!(s.rows.len(),1);assert_eq!(s.cast_stamps.len(),2);
 }
 #[test] fn block_cut_requires_active_buff() {
  let mut s=State::default();let now=Instant::now();
  record_update(&mut s,11110000,5000,now);
  defense(&mut s,true,now);assert_eq!(rows_at(&s,now)[0].remaining,5000);
  s.buffs.insert(1,Buff{abnormal:111100001,deadline:deadline(now,500),caster:1,observed:now});
  defense(&mut s,true,now);assert_eq!(rows_at(&s,now)[0].remaining,4900);
 }
 #[test] fn game_table_stack_caps(){
  let mut s=State::default();let now=Instant::now();
  for instance in 1..=6{
   note_buff(&mut s,Applied{entity:1,instance,abnormal:163000003,length_ms:Some(10000),end_ms:Some(20000),caster:1,level:1,skill:None,restarted:false},now+Duration::from_millis(instance as u64),10000,true);
  }
  assert_eq!(s.buffs.len(),4);assert!(!s.buffs.contains_key(&1));assert!(s.buffs.contains_key(&6));
 }
 #[test] fn press_and_partial_bar_validation(){
  let mut b=vec![0;3];b.extend(19150000u32.to_le_bytes());
  assert_eq!(skill_press(&b),Some(19150000));assert!(skill_press(&b[..6]).is_none());
  assert!(parse_bar(&[0x93,0xe2],&[1,1,2]).is_none());
 }
}

#[cfg(test)]
#[test]
fn companion_validation_unreported_charge_count_is_not_zero(){
 let mut s=State::default();let now=Instant::now();
 let c=|sequence,charges,recharge|Cast{actor:1,skill:17100130,sequence,cooldown:6000,charges,recharge};
 record_cast(&mut s,c(1,None,Some(6000)),now);
 let row=rows_at(&s,now).remove(0);assert!(row.charge_tracked);assert_eq!(row.charges,None);assert_eq!(row.next,Some(6000));
 record_cast(&mut s,c(2,Some(1),Some(6000)),deadline(now,1000));
 record_cast(&mut s,c(3,None,Some(5000)),deadline(now,2000));
 let row=rows_at(&s,deadline(now,2000)).remove(0);assert_eq!(row.charges,Some(0));assert!(row.estimated);
}
