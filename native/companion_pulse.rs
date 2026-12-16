//! Bounded display-only stream from already decoded, confirmed personal hits.
use serde_json::Value;
use std::{collections::VecDeque,sync::{Mutex,OnceLock,atomic::{AtomicBool,Ordering}}};
const LIMIT:usize=128;
static ENABLED:AtomicBool=AtomicBool::new(false);
static QUEUE:OnceLock<Mutex<VecDeque<Value>>>=OnceLock::new();
fn queue()->&'static Mutex<VecDeque<Value>>{QUEUE.get_or_init(||Mutex::new(VecDeque::new()))}
pub(crate) fn enabled()->bool{ENABLED.load(Ordering::Relaxed)}
pub(crate) fn set_enabled(on:bool){let before=ENABLED.swap(on,Ordering::AcqRel);if before&&!on{clear();}}
pub(crate) fn clear(){if let Some(q)=QUEUE.get(){q.lock().unwrap_or_else(|p|p.into_inner()).clear();}}
pub(crate) fn push(value:Value){
 if !enabled(){return;}
 let mut q=queue().lock().unwrap_or_else(|p|p.into_inner());
 if !enabled(){return;}
 if q.len()>=LIMIT{q.pop_front();}
 q.push_back(value);
}
pub(crate) fn drain()->Vec<Value>{
 if !enabled(){return Vec::new();}
 queue().lock().unwrap_or_else(|p|p.into_inner()).drain(..).collect()
}
#[cfg(test)]
#[test]
fn pulse_queue_is_bounded_and_disable_clears(){
 set_enabled(true);for i in 0..1000{push(serde_json::json!({"amount":i}));}
 assert_eq!(drain().len(),LIMIT);push(serde_json::json!({"amount":1}));set_enabled(false);
 assert!(drain().is_empty());set_enabled(true);assert!(drain().is_empty());set_enabled(false);
}
