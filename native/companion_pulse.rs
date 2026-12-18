//! Bounded display-only stream from already decoded, confirmed personal and opt-in party hits.
use serde_json::Value;
use std::{collections::VecDeque,sync::{Condvar,Mutex,OnceLock,atomic::{AtomicBool,AtomicU64,Ordering}}};
const LIMIT:usize=128;
const PARTY_LIMIT:usize=32;
static GENERATION:AtomicU64=AtomicU64::new(1);
pub(crate) fn generation()->u64{GENERATION.load(Ordering::Acquire)}
static PARTY:AtomicBool=AtomicBool::new(false);
pub(crate) fn set_party_prefs(v:&Value){set_party(matches!(v["partyMode"].as_str(),Some("Rare"|"Balanced"|"Frequent"|"Smart highlights"|"Encounter records"|"Detailed")));}
pub(crate) fn party_enabled()->bool{enabled()&&PARTY.load(Ordering::Relaxed)}
pub(crate) fn set_party(on:bool){PARTY.store(on,Ordering::Release);if !on{if let Some(q)=QUEUE.get(){q.lock().unwrap_or_else(|p|p.into_inner()).retain(|v|!is_party(v));}}}
fn is_party(v:&Value)->bool{v["party"].as_bool()==Some(true)}
static ENABLED:AtomicBool=AtomicBool::new(false);
static QUEUE:OnceLock<Mutex<VecDeque<Value>>>=OnceLock::new();
static READY:Condvar=Condvar::new();
fn queue()->&'static Mutex<VecDeque<Value>>{QUEUE.get_or_init(||Mutex::new(VecDeque::new()))}
pub(crate) fn enabled()->bool{ENABLED.load(Ordering::Relaxed)}
pub(crate) fn set_enabled(on:bool){let before=ENABLED.swap(on,Ordering::AcqRel);if before&&!on{clear();}}
pub(crate) fn clear(){if let Some(q)=QUEUE.get(){let mut q=q.lock().unwrap_or_else(|p|p.into_inner());q.clear();GENERATION.fetch_add(1,Ordering::AcqRel);}else{GENERATION.fetch_add(1,Ordering::AcqRel);}}
pub(crate) fn push(mut value:Value){
 if !enabled(){return;}
 let mut q=queue().lock().unwrap_or_else(|p|p.into_inner());
 if !enabled()||(is_party(&value)&&!party_enabled()){return;}
 // The stream is display-only: on overflow keep the strongest observations.
 // Never reorder retained hits or change the authoritative DPS aggregates.
 let party=is_party(&value);
 if party&&q.iter().filter(|v|is_party(v)).count()>=PARTY_LIMIT{
  let amount=|v:&Value|v["amount"].as_i64().unwrap_or(0);
  if let Some((index,weakest))=q.iter().enumerate().filter(|(_,v)|is_party(v)).min_by_key(|(_,v)|amount(v)){
   if amount(&value)<=amount(weakest){return;}q.remove(index);
  }
 }
 if q.len()>=LIMIT{
  if party{return;}
  else if let Some(index)=q.iter().position(is_party){q.remove(index);}
  else{
  let amount=|v:&Value|v["amount"].as_i64().unwrap_or(0);
  if let Some((index,weakest))=q.iter().enumerate().min_by_key(|(_,v)|amount(v)){
   if amount(&value)<=amount(weakest){return;}
   q.remove(index);
  }
  }
 }
 if let Some(object)=value.as_object_mut(){object.insert("capturedAt".into(),serde_json::json!(std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_millis() as u64));}
 q.push_back(value);
 drop(q);
 READY.notify_one();
}
pub(crate) fn drain()->(u64,Vec<Value>){
 let mut q=queue().lock().unwrap_or_else(|p|p.into_inner());let generation=generation();
 (generation,if enabled(){q.drain(..).collect()}else{Vec::new()})
}
// A dedicated sleeping consumer avoids the unrelated plugin batching/idle timeout.
// Never emit or resolve names while holding the capture queue lock.
pub(crate) fn start(mut deliver:impl FnMut(u64,Vec<Value>)+Send+'static)->std::io::Result<()> {
 std::thread::Builder::new().name("companion-pulse".into()).spawn(move||loop {
  let (generation,hits)={
   let q=queue().lock().unwrap_or_else(|p|p.into_inner());
   let mut q=READY.wait_while(q,|q|q.is_empty()).unwrap_or_else(|p|p.into_inner());
   (generation(),q.drain(..).collect::<Vec<_>>())
  };
  if enabled()&&generation==self::generation(){deliver(generation,hits);}
 }).map(|_|())
}
#[cfg(test)]
#[test]
fn pulse_queue_is_bounded_and_disable_clears(){
 set_enabled(true);for i in 0..1000{push(serde_json::json!({"amount":i}));}
 let (_,hits)=drain();assert_eq!(hits.len(),LIMIT);assert_eq!(hits[0]["amount"],872);assert_eq!(hits.last().unwrap()["amount"],999);
 for i in 0..LIMIT{push(serde_json::json!({"amount":if i==0{100000}else{100}}));}
 push(serde_json::json!({"amount":50}));push(serde_json::json!({"amount":200}));
 let (_,hits)=drain();assert_eq!(hits.len(),LIMIT);assert_eq!(hits[0]["amount"],100000);assert_eq!(hits.last().unwrap()["amount"],200);
 set_party(true);for i in 0..100{push(serde_json::json!({"amount":i,"party":true}));}
 assert_eq!(drain().1.len(),PARTY_LIMIT);
 for i in 0..LIMIT{push(serde_json::json!({"amount":1}));}
 push(serde_json::json!({"amount":999999,"party":true}));
 assert!(drain().1.iter().all(|v|!is_party(v)));
 set_party(false);push(serde_json::json!({"amount":1,"party":true}));assert!(drain().1.is_empty());
 push(serde_json::json!({"amount":1}));set_enabled(false);
 assert!(drain().1.is_empty());set_enabled(true);assert!(drain().1.is_empty());set_enabled(false);
}


