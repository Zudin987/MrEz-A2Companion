//! Passive server skill-start and cooldown-update records.
//! Protocol layout references: RATmeter (GPL-3.0), Wingbeat SkillStartWire.
//! Only local identity is retained. No raw records, buff data or combat history.
use std::collections::BTreeMap;
use std::sync::{Mutex,OnceLock,atomic::{AtomicU8,Ordering}};
use crate::capture::abnormal::{self,Record,Applied};
use std::time::{Instant,Duration,SystemTime,UNIX_EPOCH};
const LIMIT:usize=128;
const MAX_MS:u32=86_400_000;
static MODES:AtomicU8=AtomicU8::new(0);
pub fn modes(cooldowns:bool,buffs:bool){
 let next=u8::from(cooldowns)|(u8::from(buffs)<<1);
 let old=MODES.swap(next,Ordering::AcqRel);
 if old!=next{let mut s=live().lock().unwrap_or_else(|p|p.into_inner());if next&1==0{s.rows.clear();}if next&2==0{s.buffs.clear();s.clock=None;}}
}
pub fn wanted(op:&[u8])->bool{
 let m=MODES.load(Ordering::Relaxed);
 (m&1!=0&&(op==[2,0x38]||op==[0x47,0x38]))||(m&2!=0&&(op==[0x2a,0x38]||op==[0x2b,0x38]||op==[0x2c,0x38]||op==[0x33,0x36]))
}
// Exact charge variants from the supplied A2 Tools 0.3.6 skill table.
// Capacity is known for these variants; time after the first report is estimated.
fn charge_rule(id:u32)->Option<(u8,u32)>{
 let group=id/10000*10000;
 let ids:&[u32]=match group{
 11110000=>&[11110010,11110020,11110030,11110040,11110050],
 12110000=>&[12110010,12110020,12110030,12110040,12110050],
 13050000=>&[13050040,13050140,13050240,13050340,13050450,13051240,13051340,13051450,13052340,13052450,13053450],
 13060000=>&[13060050,13060150,13060250,13060350,13060450,13061250,13061350,13061450,13062350,13062450,13063450],
 13080000=>&[13080010,13080020,13080030,13080040,13080050],
 13250000=>&[13250040,13250050],
 14090000=>&[14090040,14090140,14090240,14090340,14090450,14091240,14091340,14091450,14092340,14092450,14093450],
 14150000=>&[14150040,14150050],
 14170000=>&[14170050,14170150,14170250,14170350,14170450,14171250,14171350,14171450,14172350,14172450,14173450],
 17100000=>&[17100010,17100120,17100130,17100140,17100150,17101230,17101240,17101250,17101340,17101350,17101450],
 17120000=>&[17120020,17120120,17120230,17120240,17120250,17121230,17121240,17121250,17122340,17122350,17122450],
 18120000=>&[18120010,18120120,18120130,18120140,18120150,18121230,18121240,18121250,18121340,18121350,18121450],
 18140000=>&[18140010,18140020,18140030,18140040,18140050],
 19090000=>&[19090050,19090150,19090250,19090350,19090450,19091250,19091350,19091450,19092350,19092450,19093450],
 19100000=>&[19100050,19100150,19100250,19100350,19100450,19101250,19101350,19101450,19102350,19102450,19103450],
 19300000=>&[19300040,19300050],19350000=>&[19350010,19350020,19350030,19350040,19350050],_=>return None};
 if !ids.contains(&id){return None}
 let max=if group==13060000||group==17100000||id==12110050{3}else{2};
 let per=match group{13050000|13060000|14090000=>10000,13250000|14150000|19300000=>30000,17100000=>if id%100==50{4000}else{6000},17120000=>if [17120230,17121230,17122340,17122350].contains(&id){9000}else{12000},18120000=>if id%100==50{12000}else{15000},19090000|19100000=>15000,_=>20000};
 Some((max,per))
}
fn group(id:u32)->u32{if charge_rule(id).is_some(){if id/10000*10000==19100000{19090000}else{id/10000*10000}}else{id}}

struct Reader<'a>{bytes:&'a [u8],at:usize}
impl<'a> Reader<'a>{
 fn take(&mut self,n:usize)->Option<&'a [u8]>{let end=self.at.checked_add(n)?;let b=self.bytes.get(self.at..end)?;self.at=end;Some(b)}
 fn byte(&mut self)->Option<u8>{Some(self.take(1)?[0])}
 fn u32(&mut self)->Option<u32>{Some(u32::from_le_bytes(self.take(4)?.try_into().ok()?))}
 fn var(&mut self)->Option<u32>{let mut v=0;for shift in (0..=28).step_by(7){let b=self.byte()?;if shift==28&&b>7{return None}v|=u32::from(b&127)<<shift;if b<128{return Some(v)}}None}
 fn done(&self)->bool{self.at==self.bytes.len()}
}
#[derive(Debug,PartialEq)]
struct Cast{actor:u32,skill:u32,cooldown:u32,charges:Option<u8>,recharge:Option<u32>}
fn cast(body:&[u8],local:u32)->Option<Cast>{
 let mut r=Reader{bytes:body,at:0};
 let actor=r.var()?;if actor==0||actor!=local{return None}
 let flags=r.byte()?;let skill=r.u32()?;r.byte()?;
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
 Some(Cast{actor,skill,cooldown,charges,recharge})
}
fn updates(body:&[u8])->Option<Vec<(u32,u32)>>{
 let mut r=Reader{bytes:body,at:0};let n=r.byte()? as usize;let mut rows=Vec::with_capacity(n);
 for _ in 0..n{let skill=r.u32()?;let ms=r.var()?;if skill==0||skill>i32::MAX as u32||ms>MAX_MS||rows.iter().any(|&(id,_)|id==skill){return None}rows.push((skill,ms));}
 if !r.done(){return None}Some(rows)
}
#[derive(Clone)]
struct Skill{at:Instant,deadline:Instant,charge:Option<(u8,Instant)>,rule:Option<(u8,u32)>}
#[derive(Clone)]
struct Buff{abnormal:u32,deadline:Instant}

#[derive(Default)]
struct State{actor:Option<i64>,identity:String,rows:BTreeMap<u32,Skill>,buffs:BTreeMap<i32,Buff>,clock:Option<i64>}
static LIVE:OnceLock<Mutex<State>>=OnceLock::new();
fn live()->&'static Mutex<State>{LIVE.get_or_init(||Mutex::new(State::default()))}
fn reset_if(s:&mut State,actor:Option<i64>,identity:&str){
 if s.actor!=actor||s.identity!=identity||actor.is_none()||identity.is_empty(){
  s.rows.clear();s.buffs.clear();s.clock=None;s.actor=actor;s.identity=identity.to_owned();
 }
}
pub fn clear(){let mut s=live().lock().unwrap_or_else(|p|p.into_inner());*s=State::default();}
fn deadline(now:Instant,ms:u32)->Instant{now+Duration::from_millis(u64::from(ms))}
fn put(s:&mut State,id:u32,value:Skill){
 if !s.rows.contains_key(&id)&&s.rows.len()>=LIMIT{if let Some(old)=s.rows.iter().min_by_key(|(_,v)|v.at).map(|(&k,_)|k){s.rows.remove(&old);}}
 s.rows.insert(id,value);
}
pub fn observe(opcode:&[u8],body:&[u8],actor:i64,identity:&str){
 if actor<=0||actor>i32::MAX as i64||identity.is_empty(){return}
 let now=Instant::now();
 if opcode==[2,0x38]{
  let Some(c)=cast(body,actor as u32)else{return};
  if c.cooldown==0&&c.recharge.unwrap_or(0)==0{return}
  let mut s=live().lock().unwrap_or_else(|p|p.into_inner());reset_if(&mut s,Some(actor),identity);
  let charge=c.charges.zip(c.recharge).filter(|(_,ms)|*ms>0).map(|(count,ms)|(count,deadline(now,ms)));
  if MODES.load(Ordering::Relaxed)&1==0{return}
  let rule=charge_rule(c.skill);
  put(&mut s,group(c.skill),Skill{at:now,deadline:deadline(now,c.cooldown),charge,rule});
 }else if opcode==[0x47,0x38]{
  let Some(rows)=updates(body)else{return};
  let mut s=live().lock().unwrap_or_else(|p|p.into_inner());reset_if(&mut s,Some(actor),identity);
  if MODES.load(Ordering::Relaxed)&1==0{return}
  for (id,ms) in rows{
   let id=group(id);
   let old=s.rows.get(&id);
   // Update records carry no charge count. Preserve the last observed count;
   // a zero or changed timer is not proof of the full charge capacity.
   let rule=old.and_then(|v|v.rule);
   let charge=old.and_then(|v|v.charge).map(|(n,_)|(n,deadline(now,ms)));
   put(&mut s,id,Skill{at:now,deadline:deadline(now,ms),charge,rule});
  }
 }
}
#[derive(Debug)]
pub struct Row{pub id:u32,pub remaining:u64,pub charges:Option<u8>,pub max:Option<u8>,pub next:u64,pub estimated:bool}
pub fn snapshot(actor:Option<i64>,identity:&str)->Vec<Row>{
 if MODES.load(Ordering::Relaxed)&1==0{return Vec::new()}
 let mut s=live().lock().unwrap_or_else(|p|p.into_inner());reset_if(&mut s,actor,identity);
 let now=Instant::now();let remaining=|d:Instant|d.saturating_duration_since(now).as_millis() as u64;
 s.rows.iter().map(|(&id,v)|{
  let (charges,next,estimated)=match (v.charge,v.rule){
   (Some((count,d)),Some((max,per))) if count<=max=>{
    let elapsed=now.saturating_duration_since(d).as_millis() as u64;
    let recovered=if now>=d{(1+elapsed/u64::from(per)).min(u64::from(max-count)) as u8}else{0};
    let current=count+recovered;
    let next=if current==max{0}else{remaining(d+Duration::from_millis(u64::from(recovered)*u64::from(per)))};
    (Some(current),next,recovered>0)
   },
   (Some((count,d)),_)=>(Some(count),remaining(d),d<=now),_ =>(None,0,false)
  };
  Row{id,remaining:remaining(v.deadline),charges,max:v.rule.map(|r|r.0),next,estimated}
 }).collect()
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
 s.buffs.insert(a.instance,Buff{abnormal:a.abnormal,deadline:deadline(now,left as u32)});
}
pub fn observe_buff(packet:&[u8],actor:i64,identity:&str){
 if MODES.load(Ordering::Relaxed)&2==0||actor<=0||identity.is_empty(){return}
 let Some(record)=abnormal::parse(packet)else{return};
 let now=Instant::now();let wall=wall_ms();
 let mut s=live().lock().unwrap_or_else(|p|p.into_inner());reset_if(&mut s,Some(actor),identity);
 if MODES.load(Ordering::Relaxed)&2==0{return}
 match record{
 Record::Added(a) if i64::from(a.entity)==actor=>note_buff(&mut s,a,now,wall,true),
 Record::Changed(a) if i64::from(a.entity)==actor=>note_buff(&mut s,a,now,wall,false),
 Record::Removed{entity,list} if i64::from(entity)==actor=>{for r in list{s.buffs.remove(&r.instance);}},
 Record::Listed{entity,own:true,list} if i64::from(entity)==actor=>{s.buffs.clear();for a in list{note_buff(&mut s,a,now,wall,false);}},
 _=>{}
 }
}
static BUFF_NAMES:OnceLock<serde_json::Value>=OnceLock::new();
pub fn buff_snapshot(actor:Option<i64>,identity:&str)->Vec<serde_json::Value>{
 if MODES.load(Ordering::Relaxed)&2==0{return Vec::new()}
 let mut s=live().lock().unwrap_or_else(|p|p.into_inner());reset_if(&mut s,actor,identity);
 let now=Instant::now();s.buffs.retain(|_,b|b.deadline>now);
 if s.buffs.is_empty(){return Vec::new()}
 let names=BUFF_NAMES.get_or_init(||serde_json::from_str(include_str!("../../../src/data/i18n/abnormals/en.json")).unwrap_or_default());
 let mut rows:BTreeMap<u32,(u64,u32)>=BTreeMap::new();
 for b in s.buffs.values(){let left=b.deadline.saturating_duration_since(now).as_millis() as u64;let v=rows.entry(b.abnormal).or_insert((0,0));v.0=v.0.max(left);v.1+=1;}
 rows.into_iter().filter_map(|(id,(remaining,stacks))|{let name=names.get(id.to_string())?.as_str()?;Some(serde_json::json!({"id":id,"name":name,"remaining":remaining,"stacks":stacks}))}).collect()
}
#[cfg(test)]
mod tests{
 use super::*;
 #[test]fn exact_charge_rules(){assert_eq!(charge_rule(17100130),Some((3,6000)));assert_eq!(charge_rule(17100150),Some((3,4000)));assert_eq!(charge_rule(17120230),Some((2,9000)));assert_eq!(charge_rule(17100000),None);}
 fn var(mut n:u32,b:&mut Vec<u8>){loop{let low=(n&127) as u8;n>>=7;b.push(low|if n>0{128}else{0});if n==0{return}}}
 fn body(f:u8,t:u8)->Vec<u8>{let mut b=vec![1,f];b.extend(17010001u32.to_le_bytes());b.push(3);if f&1!=0{b.push(4)}b.extend([t,100]);if t&1!=0{b.extend([0;4])}b.extend([0;4]);if t&2!=0{b.extend([0;12])}var(1000,&mut b);b.push(0);if f&2!=0{b.push(8)}var(5000,&mut b);if f&4!=0{b.push(2)}if f&8!=0{var(2000,&mut b)}if f&16!=0{b.push(1)}if f&32!=0{b.extend([1,100]);b.extend([0;12])}b}
 #[test]fn all_layouts_and_reject_truncation(){for f in 0..64{for t in 0..4{let b=body(f,t);let c=cast(&b,1).unwrap();assert_eq!(c.cooldown,5000);assert_eq!(c.charges,if f&4!=0{Some(2)}else{None});assert_eq!(c.recharge,if f&8!=0{Some(2000)}else{None});assert!(cast(&b,2).is_none());for n in 0..b.len(){assert!(cast(&b[..n],1).is_none())}let mut extra=b;extra.push(0);assert!(cast(&extra,1).is_none());}}}
 #[test]fn strict_updates(){let mut b=vec![1];b.extend(17010001u32.to_le_bytes());var(2000,&mut b);assert_eq!(updates(&b),Some(vec![(17010001,2000)]));for n in 0..b.len(){assert!(updates(&b[..n]).is_none())}b.push(0);assert!(updates(&b).is_none());}
 #[test]fn bounded_and_identity(){let mut s=State::default();reset_if(&mut s,Some(1),"one");let now=Instant::now();for i in 1..=1000{put(&mut s,i,Skill{at:now,deadline:now,charge:None,rule:None});}assert_eq!(s.rows.len(),LIMIT);reset_if(&mut s,Some(2),"two");assert!(s.rows.is_empty());}
}
