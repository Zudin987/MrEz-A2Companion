// Bounded, opt-in, local-only PvE meter. No packet, timestamp or event history.
use std::collections::BTreeMap;
use serde_json::{json,Value};
const TARGETS:usize=8;
const ACTORS:usize=16;
const SKILLS:usize=96;
const IDLE:i64=30_000;
#[derive(Default)]
struct Skill { damage:i64, hits:u64, crits:u64, max:i32 }
#[derive(Default)]
struct Actor { name:String, job:String, cp:Option<i64>, own:bool, damage:i64, skills:BTreeMap<(i32,bool),Skill>, omitted:i64 }
struct Fight { start:i64, last:i64, npc:i32, actors:BTreeMap<i32,Actor>, truncated:bool }
#[derive(Default)]
pub(super) struct Meter { fights:BTreeMap<i32,Fight>, focus:Option<i32>, own_at:i64 }
pub(super) struct Hit {pub target:i32,pub npc:i32,pub actor:i32,pub name:String,pub job:String,pub cp:Option<i64>,pub own:bool,pub at:i64,pub skill:i32,pub dot:bool,pub amount:i32,pub crit:bool}
impl Meter {
 pub fn clear(&mut self){*self=Self::default();}
 pub fn note(&mut self,h:Hit) {
  if h.amount<=0{return}
  if !self.fights.contains_key(&h.target)&&self.fights.len()>=TARGETS {
   if let Some(id)=self.fights.iter().filter(|(id,_)|Some(**id)!=self.focus).min_by_key(|(id,f)|(f.last,**id)).map(|(&id,_)|id){self.fights.remove(&id);}
  }
  let f=self.fights.entry(h.target).or_insert_with(||Fight{start:h.at,last:h.at,npc:h.npc,actors:BTreeMap::new(),truncated:false});
  if h.at.saturating_sub(f.last)>IDLE||f.npc!=h.npc{*f=Fight{start:h.at,last:h.at,npc:h.npc,actors:BTreeMap::new(),truncated:false};}
  if !f.actors.contains_key(&h.actor)&&f.actors.len()>=ACTORS{f.truncated=true;return}
  f.start=f.start.min(h.at);f.last=f.last.max(h.at);
  let a=f.actors.entry(h.actor).or_default();
  a.name=h.name;if !h.job.is_empty(){a.job=h.job;}if h.cp.is_some(){a.cp=h.cp;}a.own=h.own;
  a.damage=a.damage.saturating_add(i64::from(h.amount));
  let key=(h.skill,h.dot);
  if a.skills.contains_key(&key)||a.skills.len()<SKILLS {
   let s=a.skills.entry(key).or_default();s.damage=s.damage.saturating_add(i64::from(h.amount));s.hits=s.hits.saturating_add(1);s.crits=s.crits.saturating_add(u64::from(h.crit));s.max=s.max.max(h.amount);
  }else{a.omitted=a.omitted.saturating_add(i64::from(h.amount));}
  if h.own{self.focus=Some(h.target);self.own_at=h.at;}else if self.focus.is_none()||h.at.saturating_sub(self.own_at)>IDLE{self.focus=Some(h.target);}
 }
 pub fn snapshot(&self,now:i64)->Option<Value>{
  let id=self.focus?;let f=self.fights.get(&id)?;
  let duration=f.last.saturating_sub(f.start).max(1000);
  let total=f.actors.values().fold(0i64,|n,a|n.saturating_add(a.damage));
  let mut actors:Vec<_>=f.actors.iter().collect();actors.sort_by(|a,b|b.1.damage.cmp(&a.1.damage).then(a.0.cmp(b.0)));
  let rows:Vec<_>=actors.into_iter().map(|(&id,a)|{
   let mut skills:Vec<_>=a.skills.iter().collect();skills.sort_by(|a,b|b.1.damage.cmp(&a.1.damage).then(a.0.cmp(b.0)));
   let skills:Vec<_>=skills.into_iter().map(|(&(code,dot),s)|json!({"code":code,"dot":dot,"damage":s.damage,"hits":s.hits,"crits":s.crits,"max":s.max})).collect();
   json!({"id":id,"name":a.name,"job":a.job,"cp":a.cp,"own":a.own,"damage":a.damage,"dps":a.damage as f64*1000.0/duration as f64,"share":if total>0{a.damage as f64*100.0/total as f64}else{0.0},"skills":skills,"omitted":a.omitted})
  }).collect();
  Some(json!({"id":format!("{}:{}",id,f.start),"npc":f.npc,"target":id,"start":f.start,"last":f.last,"duration":duration,"total":total,"idle":now.saturating_sub(f.last)>IDLE,"truncated":f.truncated,"rows":rows}))
 }
}
#[cfg(test)]
mod tests{
 use super::*;
 fn hit(i:i32,skill:i32,at:i64)->Hit{Hit{target:1,npc:7,actor:i,name:format!("P{i}"),job:"Cleric".into(),cp:Some(300000),own:i==1,at,skill,dot:false,amount:100,crit:true}}
 #[test] fn companion_policy_meter_bounds_and_totals(){
  let mut m=Meter::default();for i in 0..100_000{m.note(hit(1,i%1000,1000+i as i64));}let v=m.snapshot(101000).unwrap();
  assert_eq!(v["total"],10_000_000);assert_eq!(v["rows"][0]["skills"].as_array().unwrap().len(),SKILLS);assert!(v["rows"][0]["omitted"].as_i64().unwrap()>0);
  for i in 2..1000{m.note(hit(i,1,101001));}assert_eq!(m.snapshot(101001).unwrap()["rows"].as_array().unwrap().len(),ACTORS);
  assert_eq!(m.snapshot(101001).unwrap()["truncated"],true);m.clear();assert!(m.snapshot(0).is_none());
 }
 #[test] fn companion_policy_meter_idle_and_new_fight(){let mut m=Meter::default();m.note(hit(1,1,1000));assert_eq!(m.snapshot(40000).unwrap()["idle"],true);m.note(hit(1,1,40000));assert_eq!(m.snapshot(40000).unwrap()["total"],100);}
}
