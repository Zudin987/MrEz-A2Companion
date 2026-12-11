// Bounded, opt-in, local-only PvE meter. No packet, timestamp or event history.
use std::collections::BTreeMap;
use serde_json::{json,Value};
const TARGETS:usize=8;
const ACTORS:usize=16;
const SKILLS:usize=96;
const IDLE:i64=60_000;
const DUMMY_IDLE:i64=10_000;
pub(super) fn allowed(map:Option<i32>,dummy:bool)->bool{map.is_some_and(|m| m>0 && !(20..=23).contains(&m) && ((600_000..700_000).contains(&m)||dummy))}
pub(super) fn eligible(map:Option<i32>,dummy:bool,boss:bool)->bool{allowed(map,dummy)&&(dummy||boss)}
#[derive(Default)]
struct Skill { damage:i64, hits:u64, crits:u64, misses:u64, resists:u64, max:i32 }
#[derive(Default)]
struct Actor { name:String, job:String, cp:Option<i64>, own:bool, damage:i64, hits:u64, crits:u64, misses:u64, resists:u64, skills:BTreeMap<(i32,bool),Skill>, omitted:i64, dead:bool, deaths:u32 }
struct Fight { start:i64, last:i64, npc:i32, actors:BTreeMap<i32,Actor>, truncated:bool, dummy:bool, ended:bool, direct:i64, hp:Option<(f64,i64)> }
#[derive(Default)]
pub(super) struct Meter { fights:BTreeMap<i32,Fight>, focus:Option<i32>, own_at:i64 }
pub(super) struct Hit {pub target:i32,pub npc:i32,pub actor:i32,pub name:String,pub job:String,pub cp:Option<i64>,pub own:bool,pub at:i64,pub skill:i32,pub dot:bool,pub amount:i32,pub crit:bool,pub dummy:bool}
impl Meter {
 pub fn clear(&mut self){*self=Self::default();}
 pub fn note(&mut self,h:Hit) {
  if h.amount<=0 || (h.dummy && (!h.own || (h.dot && !self.fights.contains_key(&h.target)))){return}
  if h.dummy && !h.dot && self.fights.get(&h.target).is_some_and(|f|h.at.saturating_sub(f.direct)>=DUMMY_IDLE){self.fights.remove(&h.target);}
  if h.dummy && h.dot && self.fights.get(&h.target).is_some_and(|f|h.at.saturating_sub(f.direct)>=DUMMY_IDLE){return}
  if !self.fights.contains_key(&h.target)&&self.fights.len()>=TARGETS {
   if let Some(id)=self.fights.iter().filter(|(id,_)|Some(**id)!=self.focus).min_by_key(|(id,f)|(f.last,**id)).map(|(&id,_)|id){self.fights.remove(&id);}
  }
  let f=self.fights.entry(h.target).or_insert_with(||Fight{start:h.at,last:h.at,npc:h.npc,actors:BTreeMap::new(),truncated:false,dummy:h.dummy,ended:false,direct:h.at,hp:None});
  if f.ended&&h.at.saturating_sub(f.last)<1000{return}
  if f.ended||h.at.saturating_sub(f.last)>=IDLE||f.npc!=h.npc{*f=Fight{start:h.at,last:h.at,npc:h.npc,actors:BTreeMap::new(),truncated:false,dummy:h.dummy,ended:false,direct:h.at,hp:None};}
  if !f.actors.contains_key(&h.actor)&&f.actors.len()>=ACTORS{f.truncated=true;return}
  if !h.dot{f.direct=h.at;}
  f.start=f.start.min(h.at);f.last=f.last.max(h.at);
  let a=f.actors.entry(h.actor).or_default();
  a.name=h.name;if !h.job.is_empty(){a.job=h.job;}if h.cp.is_some(){a.cp=h.cp;}a.own=h.own;
  a.damage=a.damage.saturating_add(i64::from(h.amount));
  a.hits=a.hits.saturating_add(1);a.crits=a.crits.saturating_add(u64::from(h.crit));
  let key=(h.skill,h.dot);
  if a.skills.contains_key(&key)||a.skills.len()<SKILLS {
   let s=a.skills.entry(key).or_default();s.damage=s.damage.saturating_add(i64::from(h.amount));s.hits=s.hits.saturating_add(1);s.crits=s.crits.saturating_add(u64::from(h.crit));s.max=s.max.max(h.amount);
  }else{a.omitted=a.omitted.saturating_add(i64::from(h.amount));}
  if h.own{self.focus=Some(h.target);self.own_at=h.at;}else if self.focus.is_none()||h.at.saturating_sub(self.own_at)>IDLE{self.focus=Some(h.target);}
 }
 pub fn health(&mut self,id:i32,dead:bool){for f in self.fights.values_mut(){if let Some(a)=f.actors.get_mut(&id){if dead&&!a.dead&&!f.ended{a.deaths=a.deaths.saturating_add(1);}a.dead=dead;}}}
 pub fn no_damage(&mut self,target:i32,actor:i32,skill:i32,resist:bool)->bool{let Some(f)=self.fights.get_mut(&target) else{return false};if f.ended{return false}let Some(a)=f.actors.get_mut(&actor) else{return false};if resist{a.resists=a.resists.saturating_add(1)}else{a.misses=a.misses.saturating_add(1)}let key=(skill,false);if a.skills.contains_key(&key)||a.skills.len()<SKILLS{let s=a.skills.entry(key).or_default();if resist{s.resists=s.resists.saturating_add(1)}else{s.misses=s.misses.saturating_add(1)}}true}
 pub fn target_hp(&mut self,id:i32,hp:i64,max:i64,at:i64){if max>0&&hp>=0&&hp<=max{if let Some(f)=self.fights.get_mut(&id){f.hp=Some((hp as f64*100.0/max as f64,at));}}}
 pub fn target_spawned(&mut self,id:i32){if self.fights.get(&id).is_some_and(|f|f.ended){self.fights.remove(&id);if self.focus==Some(id){self.focus=None;}}}
 pub fn target_dead(&mut self,id:i32){if let Some(f)=self.fights.get_mut(&id){if !f.dummy{f.ended=true;f.hp=Some((0.0,f.last));}}}
 pub fn snapshot(&self,now:i64)->Option<Value>{
  let id=self.focus?;let f=self.fights.get(&id)?;
  let duration=f.last.saturating_sub(f.start).max(1000);
  let total=f.actors.values().fold(0i64,|n,a|n.saturating_add(a.damage));
  let mut actors:Vec<_>=f.actors.iter().collect();actors.sort_by(|a,b|b.1.damage.cmp(&a.1.damage).then(a.0.cmp(b.0)));
  let rows:Vec<_>=actors.into_iter().map(|(&id,a)|{
   let mut skills:Vec<_>=a.skills.iter().collect();skills.sort_by(|a,b|b.1.damage.cmp(&a.1.damage).then(a.0.cmp(b.0)));
   let skills:Vec<_>=skills.into_iter().map(|(&(code,dot),s)|json!({"code":code,"dot":dot,"damage":s.damage,"hits":s.hits,"crits":s.crits,"misses":s.misses,"resists":s.resists,"max":s.max})).collect();
   json!({"id":id,"name":a.name,"job":a.job,"cp":a.cp,"own":a.own,"dead":a.dead,"deaths":a.deaths,"hits":a.hits,"crits":a.crits,"misses":a.misses,"resists":a.resists,"damage":a.damage,"dps":a.damage as f64*1000.0/duration as f64,"share":if total>0{a.damage as f64*100.0/total as f64}else{0.0},"skills":skills,"omitted":a.omitted})
  }).collect();
  Some(json!({"id":format!("{}:{}",id,f.start),"npc":f.npc,"target":id,"start":f.start,"last":f.last,"duration":duration,"total":total,"idle":f.ended||now.saturating_sub(if f.dummy{f.direct}else{f.last})>=if f.dummy{DUMMY_IDLE}else{IDLE},"truncated":f.truncated,"hpPercent":f.hp.map(|(v,_)|v),"hpStale":f.hp.is_some_and(|(_,at)|!f.ended&&now.saturating_sub(at)>15_000),"rows":rows}))
 }
}
#[cfg(test)]
mod tests{
 use super::*;
 fn hit(i:i32,skill:i32,at:i64)->Hit{Hit{target:1,npc:7,actor:i,name:format!("P{i}"),job:"Cleric".into(),cp:Some(300000),own:i==1,at,skill,dot:false,amount:100,crit:true,dummy:false}}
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
