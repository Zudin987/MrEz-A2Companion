//! Approximate process-tree private commit and working set. Never trims working sets
//! or alters capture. A failed/partial sample cannot be treated as zero memory.
use std::sync::{Mutex,OnceLock,atomic::{AtomicBool,Ordering}};
use std::time::{Duration,Instant};
use serde_json::{json,Value};
#[derive(Clone,Copy,Default)]
struct Sample { private:u64, working:u64, processes:usize, missing:usize }
#[derive(Default)]
struct State { sample:Option<Sample>, at:Option<Instant>, pressure:bool, low_samples:u8, peak:u64 }
static STATE:OnceLock<Mutex<State>>=OnceLock::new();
static RUNNING:AtomicBool=AtomicBool::new(false);
const MIB:u64=1024*1024;
fn state()->&'static Mutex<State>{STATE.get_or_init(||Mutex::new(State::default()))}
fn update(s:&mut State, sample:Option<Sample>){
 s.at=Some(Instant::now());s.sample=sample;
 if let Some(m)=sample{
  s.peak=s.peak.max(m.private);
  if m.private>=450*MIB{s.pressure=true;s.low_samples=0;}
  else if m.missing==0&&m.private<420*MIB{s.low_samples=s.low_samples.saturating_add(1);if s.low_samples>=2{s.pressure=false;}}
  else{s.low_samples=0;}
 }else{s.low_samples=0;}
}
pub(super) fn tick(){
 #[cfg(windows)] {
  {let s=state().lock().unwrap_or_else(|p|p.into_inner());let seconds=if s.pressure{3}else{10};if s.at.is_some_and(|at|at.elapsed()<Duration::from_secs(seconds)){return}}
  if RUNNING.swap(true,Ordering::AcqRel){return}
  tauri::async_runtime::spawn_blocking(||{
   struct Reset;impl Drop for Reset{fn drop(&mut self){RUNNING.store(false,Ordering::Release);}}
   let _reset=Reset;
   let sample=sample_tree();
   update(&mut state().lock().unwrap_or_else(|p|p.into_inner()),sample);
  });
 }
}
pub(super) fn pressured()->bool{
 let s=state().lock().unwrap_or_else(|p|p.into_inner());
 s.pressure&&s.at.is_some_and(|at|at.elapsed()<Duration::from_secs(40))
}
pub(super) fn snapshot()->Value{
 let s=state().lock().unwrap_or_else(|p|p.into_inner());
 let Some(m)=s.sample.filter(|_|s.at.is_some_and(|at|at.elapsed()<Duration::from_secs(40))) else{return Value::Null};
 json!({"privateMiB":m.private/MIB,"workingSetMiB":m.working/MIB,"processes":m.processes,"missing":m.missing,"peakPrivateMiB":s.peak/MIB,"budgetMiB":500,"pressure":s.pressure})
}
#[cfg(windows)]
fn sample_tree()->Option<Sample>{
 use windows::Win32::Foundation::{CloseHandle,HANDLE};
 use windows::Win32::System::Diagnostics::ToolHelp::{CreateToolhelp32Snapshot,Process32FirstW,Process32NextW,PROCESSENTRY32W,TH32CS_SNAPPROCESS};
 use windows::Win32::System::Threading::{OpenProcess,PROCESS_QUERY_LIMITED_INFORMATION};
 use windows::Win32::System::ProcessStatus::{K32GetProcessMemoryInfo,PROCESS_MEMORY_COUNTERS,PROCESS_MEMORY_COUNTERS_EX};
 use std::collections::BTreeSet;
 struct Owned(HANDLE);impl Drop for Owned{fn drop(&mut self){unsafe{let _=CloseHandle(self.0);}}}
 let snap=Owned(unsafe{CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS,0).ok()?});
 let mut entry=PROCESSENTRY32W::default();entry.dwSize=std::mem::size_of::<PROCESSENTRY32W>() as u32;
 unsafe{Process32FirstW(snap.0,&mut entry).ok()?;}
 let mut pairs=Vec::new();
 loop{pairs.push((entry.th32ProcessID,entry.th32ParentProcessID));if unsafe{Process32NextW(snap.0,&mut entry)}.is_err(){break}}
 drop(snap);
 let root=std::process::id();let mut ids=BTreeSet::from([root]);
 loop{let before=ids.len();for &(pid,parent) in &pairs{if pid!=0&&ids.contains(&parent){ids.insert(pid);}}if ids.len()==before{break}}
 let mut sample=Sample{processes:ids.len(),..Default::default()};
 for pid in ids{
  let Ok(handle)=(unsafe{OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION,false,pid)}) else{sample.missing+=1;continue};
  let handle=Owned(handle);let mut counters=PROCESS_MEMORY_COUNTERS_EX::default();let cb=std::mem::size_of::<PROCESS_MEMORY_COUNTERS_EX>() as u32;counters.cb=cb;
  if unsafe{K32GetProcessMemoryInfo(handle.0,(&mut counters as *mut PROCESS_MEMORY_COUNTERS_EX).cast::<PROCESS_MEMORY_COUNTERS>(),cb)}.as_bool(){sample.private=sample.private.saturating_add(counters.PrivateUsage as u64);sample.working=sample.working.saturating_add(counters.WorkingSetSize as u64);}else{sample.missing+=1;}
 }
 (sample.missing<sample.processes).then_some(sample)
}
#[cfg(test)]
mod tests{
 use super::*;
 #[test]fn pressure_is_hysteretic_and_incomplete_samples_do_not_clear_it(){
  let mut s=State::default();let sample=|m,missing|Some(Sample{private:m*MIB,missing,processes:3,working:0});
  update(&mut s,sample(471,0));assert!(s.pressure);
  update(&mut s,sample(300,1));assert!(s.pressure);
  update(&mut s,sample(419,0));assert!(s.pressure);
  update(&mut s,None);assert!(s.pressure);
  update(&mut s,sample(419,0));assert!(s.pressure);
  update(&mut s,sample(419,0));assert!(!s.pressure);
  assert_eq!(s.peak,471*MIB);
 }
}
