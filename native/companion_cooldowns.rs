//! Passive server skill-start and cooldown-update records.
//! Protocol layout references: RATmeter (GPL-3.0), Wingbeat SkillStartWire.
//! Only local identity is retained. No raw records, buff data or combat history.
use std::collections::BTreeMap;
use std::sync::{Mutex,OnceLock};
use std::time::{Instant,Duration};
const LIMIT:usize=128;
const MAX_MS:u32=86_400_000;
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
struct Skill{at:Instant,deadline:Instant,charge:Option<(u8,Instant)>}
#[derive(Default)]
struct State{actor:Option<i64>,identity:String,rows:BTreeMap<u32,Skill>}
static LIVE:OnceLock<Mutex<State>>=OnceLock::new();
fn live()->&'static Mutex<State>{LIVE.get_or_init(||Mutex::new(State::default()))}
fn reset_if(s:&mut State,actor:Option<i64>,identity:&str){
 if s.actor!=actor||s.identity!=identity||actor.is_none()||identity.is_empty(){
  s.rows.clear();s.actor=actor;s.identity=identity.to_owned();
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
  put(&mut s,c.skill,Skill{at:now,deadline:deadline(now,c.cooldown),charge});
 }else if opcode==[0x47,0x38]{
  let Some(rows)=updates(body)else{return};
  let mut s=live().lock().unwrap_or_else(|p|p.into_inner());reset_if(&mut s,Some(actor),identity);
  for (id,ms) in rows{
   let old=s.rows.get(&id);
   // Update records carry no charge count. Preserve the last observed count;
   // a zero or changed timer is not proof of the full charge capacity.
   let charge=old.and_then(|v|v.charge).map(|(n,_)|(n,deadline(now,ms)));
   put(&mut s,id,Skill{at:now,deadline:deadline(now,ms),charge});
  }
 }
}
#[derive(Debug)]
pub struct Row{pub id:u32,pub remaining:u64,pub charges:Option<u8>,pub next:u64,pub estimated:bool}
pub fn snapshot(actor:Option<i64>,identity:&str)->Vec<Row>{
 let mut s=live().lock().unwrap_or_else(|p|p.into_inner());reset_if(&mut s,actor,identity);
 let now=Instant::now();let remaining=|d:Instant|d.saturating_duration_since(now).as_millis() as u64;
 s.rows.iter().map(|(&id,v)|{
  let (charges,next,estimated)=match v.charge{Some((n,d))=>(Some(n),remaining(d),d<=now),None=>(None,0,false)};
  Row{id,remaining:remaining(v.deadline),charges,next,estimated}
 }).collect()
}
#[cfg(test)]
mod tests{
 use super::*;
 fn var(mut n:u32,b:&mut Vec<u8>){loop{let low=(n&127) as u8;n>>=7;b.push(low|if n>0{128}else{0});if n==0{return}}}
 fn body(f:u8,t:u8)->Vec<u8>{let mut b=vec![1,f];b.extend(17010001u32.to_le_bytes());b.push(3);if f&1!=0{b.push(4)}b.extend([t,100]);if t&1!=0{b.extend([0;4])}b.extend([0;4]);if t&2!=0{b.extend([0;12])}var(1000,&mut b);b.push(0);if f&2!=0{b.push(8)}var(5000,&mut b);if f&4!=0{b.push(2)}if f&8!=0{var(2000,&mut b)}if f&16!=0{b.push(1)}if f&32!=0{b.extend([1,100]);b.extend([0;12])}b}
 #[test]fn all_layouts_and_reject_truncation(){for f in 0..64{for t in 0..4{let b=body(f,t);let c=cast(&b,1).unwrap();assert_eq!(c.cooldown,5000);assert_eq!(c.charges,if f&4!=0{Some(2)}else{None});assert_eq!(c.recharge,if f&8!=0{Some(2000)}else{None});assert!(cast(&b,2).is_none());for n in 0..b.len(){assert!(cast(&b[..n],1).is_none())}let mut extra=b;extra.push(0);assert!(cast(&extra,1).is_none());}}}
 #[test]fn strict_updates(){let mut b=vec![1];b.extend(17010001u32.to_le_bytes());var(2000,&mut b);assert_eq!(updates(&b),Some(vec![(17010001,2000)]));for n in 0..b.len(){assert!(updates(&b[..n]).is_none())}b.push(0);assert!(updates(&b).is_none());}
 #[test]fn bounded_and_identity(){let mut s=State::default();reset_if(&mut s,Some(1),"one");let now=Instant::now();for i in 1..=1000{put(&mut s,i,Skill{at:now,deadline:now,charge:None});}assert_eq!(s.rows.len(),LIMIT);reset_if(&mut s,Some(2),"two");assert!(s.rows.is_empty());}
}
