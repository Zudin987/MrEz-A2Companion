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
 let(mut acc,mut crit,mut precision,mut count)=(0u32,0u32,0u32,0u32);
 for (&id,&level) in levels{
  if level==0{continue}
  count+=1;
  match genus.get(&id)?.as_str(){
   "cogni"=>crit+=level.saturating_sub(1),
   "fera"=>acc+=level.saturating_sub(1),
   "natura"=>precision+=u32::from(level==3),
   "varian"|"special"=>{},
   _=>return None,
  }
 }
 Some(json!({"acc":acc,"crit":crit,"precision":precision,"count":count}))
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
 #[test] fn fixed_owned_rules_and_unknown_guard(){
  let g=BTreeMap::from([(1,"cogni".into()),(2,"fera".into()),(3,"natura".into()),(4,"special".into())]);
  let mut s=Collection{active:true,..Default::default()};
  apply(&mut s,"pet-list",&json!({"levels":[{"pet":1,"level":2},{"pet":2,"level":3},{"pet":3,"level":3},{"pet":4,"level":1}],"points":[]}));
  assert_eq!(totals(s.levels.as_ref().unwrap(),&g),Some(json!({"acc":2,"crit":1,"precision":1,"count":4})));
  apply(&mut s,"level-up",&json!({"pet":1,"level":3}));
  apply(&mut s,"level-up",&json!({"pet":1,"level":3}));
  assert_eq!(totals(s.levels.as_ref().unwrap(),&g).unwrap()["crit"],2);
  apply(&mut s,"pet-unlocked",&json!({"pet":99,"level":1}));
  assert!(totals(s.levels.as_ref().unwrap(),&g).is_none());
  apply(&mut s,"pet-list",&json!({"levels":[{"pet":1,"level":3},{"pet":1,"level":2}],"points":[]}));
  assert!(s.levels.is_none());
 }
}
