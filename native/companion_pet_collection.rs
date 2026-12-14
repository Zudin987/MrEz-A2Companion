//! Shared, session-only pet collection from the bundled Black Cloud decoder
//! schema. No raw packets, soul predictions, network calls or disk cache.
use super::decoder::{Decoder, DecoderSpec};
use serde_json::{Value,json};
use std::collections::BTreeMap;
use std::sync::{Mutex,OnceLock};
const MAX_PETS:usize=2048;
struct Reference{decoders:Vec<Decoder>,genus:BTreeMap<u32,String>}
fn reference()->&'static Reference{
 static REF:OnceLock<Reference>=OnceLock::new();
 REF.get_or_init(||{
  let v:Value=serde_json::from_str(include_str!("companion_pet_reference.json")).unwrap_or(Value::Null);
  let specs:Vec<DecoderSpec>=serde_json::from_value(v["decoders"].clone()).unwrap_or_default();
  let decoders=specs.iter().filter_map(|s|Decoder::compile(s).ok()).collect();
  let genus=serde_json::from_value(v["genus"].clone()).unwrap_or_default();
  Reference{decoders,genus}
 })
}
#[derive(Default)]
struct Collection{active:bool,owner:Option<(u16,String)>,levels:Option<BTreeMap<u32,u32>>}
static STATE:Mutex<Collection>=Mutex::new(Collection{active:false,owner:None,levels:None});
pub(crate) fn begin_login(){*STATE.lock().unwrap_or_else(|e|e.into_inner())=Collection{active:true,..Default::default()};}
pub(crate) fn end_session(){*STATE.lock().unwrap_or_else(|e|e.into_inner())=Collection::default();}
fn uint(v:&Value)->Option<u32>{u32::try_from(v.as_u64()?).ok()}
fn full(data:&Value)->Option<BTreeMap<u32,u32>>{
 let rows=data["levels"].as_array()?;
 let points=data["points"].as_array()?;
 if rows.len()>MAX_PETS||points.len()>MAX_PETS{return None}
 let mut levels=BTreeMap::new();
 for row in rows{
  let (id,level)=(uint(&row["pet"])?,uint(&row["level"])?);
  if id==0||level>3||levels.insert(id,level).is_some(){return None}
 }
 Some(levels)
}
fn apply(state:&mut Collection,name:&str,data:&Value){
 if !state.active{return}
 match name{
  "pet-list"=>state.levels=full(data),
  "level-up"|"pet-unlocked"=>{
   let Some(levels)=state.levels.as_mut()else{return};
   let (Some(id),Some(level))=(uint(&data["pet"]),uint(&data["level"]))else{state.levels=None;return};
   if id==0||level>3||(!levels.contains_key(&id)&&levels.len()>=MAX_PETS){state.levels=None;return}
   let entry=levels.entry(id).or_default();*entry=(*entry).max(level);
  },
  _=>{}
 }
}
pub(crate) fn observe(opcode:&[u8],body:&[u8]){
 if !matches!(opcode,[0,0x90]|[0x09,0x90]|[0x14,0x90]){return}
 let Some(d)=reference().decoders.iter().find(|d|d.opcode.as_slice()==opcode)else{return};
 let mut state=STATE.lock().unwrap_or_else(|e|e.into_inner());
 if !state.active{return}
 if let Some(data)=d.decode(body){apply(&mut state,&d.name,&data)}
 else{state.levels=None;}
}
fn totals(levels:&BTreeMap<u32,u32>,genus:&BTreeMap<u32,String>)->Option<Value>{
 let names=["cogni","fera","natura","varian"];
 let caps=[41u32,65,48,46];
 let(mut owned,mut seen,mut maxed,mut bonus)=([0u32;4],[0u32;4],[0u32;4],[0u32;4]);
 let mut unknown=0u32;
 for (&id,&level) in levels{
  let kind=genus.get(&id).map(String::as_str).unwrap_or("unknown");
  if kind=="special"{continue}
  let Some(i)=names.iter().position(|n|*n==kind)else{if level>0{unknown+=1;}continue};
  seen[i]+=1;
  if level>0{owned[i]+=1;}
  if level==3{maxed[i]+=1;}
  bonus[i]+=if i==2{u32::from(level==3)}else{level.saturating_sub(1)};
 }
 let groups:Vec<Value>=(0..4).map(|i|{
  // An unknown owned ID might belong to any incomplete group. A group with
  // every expected ID known remains independently complete.
  let cap_ok=seen[i]<=caps[i];
  let complete=cap_ok&&(unknown==0||seen[i]==caps[i]);
  json!({"genus":names[i],"max":caps[i],"owned":owned[i],"maxed":maxed[i],"bonus":bonus[i],"complete":complete,"valid":cap_ok})
 }).collect();
 Some(json!({"acc":bonus[1],"crit":bonus[0],"precision":bonus[2],"count":owned.iter().sum::<u32>(),"unknown":unknown,"groups":groups}))
}
pub(crate) fn snapshot(server:u16,name:&str)->Option<Value>{
 if server==0||name.trim().is_empty(){return None}
 let mut state=STATE.lock().unwrap_or_else(|e|e.into_inner());
 if !state.active||reference().genus.is_empty()||state.levels.is_none(){return None}
 match &state.owner{
  Some((s,n)) if *s!=server||n!=name=>{state.levels=None;return None},
  None=>state.owner=Some((server,name.to_owned())),
  _=>{}
 }
 totals(state.levels.as_ref()?,&reference().genus)
}
#[cfg(test)]
mod tests{
 use super::*;
 #[test] fn maxed_normal_genus_ignores_special_and_unknown(){
  let mut g=BTreeMap::new();let mut levels=BTreeMap::new();let mut id=1;
  for (name,count) in [("cogni",41),("fera",65),("natura",48),("varian",46)]{
   for _ in 0..count{g.insert(id,name.into());levels.insert(id,3);id+=1;}
  }
  g.insert(id,"special".into());levels.insert(id,3);levels.insert(id+1,3);
  let t=totals(&levels,&g).unwrap();
  assert_eq!(t["crit"],82);assert_eq!(t["acc"],130);assert_eq!(t["precision"],48);assert_eq!(t["count"],200);assert_eq!(t["unknown"],1);
  assert!(t["groups"].as_array().unwrap().iter().all(|v|v["complete"]==true));
 }
 #[test] fn fixed_owned_rules_and_unknown_guard(){
  let g=BTreeMap::from([(1,"cogni".into()),(2,"fera".into()),(3,"natura".into()),(4,"special".into())]);
  let mut s=Collection{active:true,..Default::default()};
  apply(&mut s,"pet-list",&json!({"levels":[{"pet":1,"level":2},{"pet":2,"level":3},{"pet":3,"level":3},{"pet":4,"level":1}],"points":[]}));
  let t=totals(s.levels.as_ref().unwrap(),&g).unwrap();
  assert_eq!(t["acc"],2);assert_eq!(t["crit"],1);assert_eq!(t["precision"],1);assert_eq!(t["count"],3);
  assert_eq!(t["groups"][0]["complete"],true);
  apply(&mut s,"level-up",&json!({"pet":1,"level":3}));
  apply(&mut s,"level-up",&json!({"pet":1,"level":3}));
  assert_eq!(totals(s.levels.as_ref().unwrap(),&g).unwrap()["crit"],2);
  apply(&mut s,"pet-unlocked",&json!({"pet":99,"level":1}));
  let partial=totals(s.levels.as_ref().unwrap(),&g).unwrap();
  assert_eq!(partial["crit"],2);assert_eq!(partial["unknown"],1);
  assert_eq!(partial["groups"][0]["complete"],false);
  apply(&mut s,"pet-list",&json!({"levels":[{"pet":1,"level":3},{"pet":1,"level":2}],"points":[]}));
  assert!(s.levels.is_none());
 }
}
