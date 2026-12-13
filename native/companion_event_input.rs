//! Opt-in, session-only event input rules. No packet payloads are retained.
use serde::{Deserialize, Serialize};
use std::sync::{atomic::{AtomicBool, Ordering}, Condvar, Mutex};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tauri::Manager;

const MAX_RULES: usize = 5;
const INPUT_HOLD_MS: u64 = 60;
static ACTIVE: AtomicBool = AtomicBool::new(false);
static STATE: Mutex<State> = Mutex::new(State {
    generation: 0, armed: false, rules: Vec::new(), random: 1, sent: 0,
    skipped: 0, unconfirmed: 0, last: None, last_sent: None, outcome: "Not started",
});
static WAKE: Condvar = Condvar::new();

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
enum Delay { Fast, OneSecond, Random }
#[derive(Clone, Copy, Debug, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
enum Device { Keyboard, Mouse }
#[derive(Clone, Copy, Debug, Deserialize, Serialize)]
pub struct Rule { id: u32, kind: Kind, condition: Condition, device: Device, code: u16, delay: Delay, #[serde(default)] method: InputMethod }
#[derive(Clone, Copy, Debug, Default, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
enum InputMethod { VirtualKey, #[default] ScanCode, Legacy }
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum InputResult { Accepted, Unconfirmed }
#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
enum Kind { Skill, Buff }
#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case", tag = "type")]
enum Condition { Ended, Ready, Full, Charge { count: u8, max: u8 } }
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Observation { Buff(bool), Cooldown(bool), Charges(u8,u8), Unknown }
use super::companion_cooldowns as tracker;
pub(super) fn active()->bool { ACTIVE.load(Ordering::Acquire) }
fn observation(rule:Rule,s:&tracker::ExperimentalSample)->Observation{
 if rule.kind==Kind::Buff{return Observation::Buff(s.buffs.contains(&rule.id))}
 let Some(row)=s.rows.iter().find(|r|r.id==rule.id)else{return Observation::Unknown};
 if !row.charge_tracked{return Observation::Cooldown(row.remaining==0)}
 match (row.charges,row.max){(Some(n),Some(max)) if max>0&&n<=max=>Observation::Charges(n,max),_=>Observation::Unknown}
}
fn reached(condition:Condition,old:Observation,new:Observation,ended:bool)->bool{
 match (condition,old,new){
  (Condition::Ended,Observation::Buff(true),Observation::Buff(false))=>ended,
  (Condition::Ready,Observation::Cooldown(false),Observation::Cooldown(true))=>true,
  (Condition::Full,Observation::Charges(a,m),Observation::Charges(b,n))=>m==n&&a<b&&b==n,
  (Condition::Charge{count,max},Observation::Charges(a,m),Observation::Charges(b,n))=>m==max&&n==max&&a<count&&b==count,
  _=>false,
 }
}
fn still_ready(condition:Condition,new:Observation)->bool{
 match (condition,new){
  (Condition::Ended,Observation::Buff(false))|(Condition::Ready,Observation::Cooldown(true))=>true,
  (Condition::Full,Observation::Charges(a,m))=>a==m,
  (Condition::Charge{count,max},Observation::Charges(a,m))=>m==max&&a>=count,
  _=>false,
 }
}
struct Pending { due: Instant, hwnd: usize }
struct Entry { rule: Rule, pending: Option<Pending>, previous: Observation, accepted: u64, unconfirmed: u64, result: &'static str }
struct State {
    generation: u64, armed: bool, rules: Vec<Entry>, random: u64,
    sent: u64, skipped: u64, unconfirmed: u64, last: Option<u32>, last_sent: Option<Instant>, outcome: &'static str,
}
fn lock() -> std::sync::MutexGuard<'static, State> {
    STATE.lock().unwrap_or_else(|p| p.into_inner())
}
fn valid(r: &Rule) -> bool {
    if r.id==0 || !match (r.kind,r.condition) {
        (Kind::Buff,Condition::Ended)|(Kind::Skill,Condition::Ready)|(Kind::Skill,Condition::Full)=>true,
        (Kind::Skill,Condition::Charge{count,max})=>count>0&&count<max,
        _=>false,
    } { return false; }
    match r.device {
        Device::Keyboard => matches!(r.code, 0x08 | 0x09 | 0x0D | 0x1B | 0x20..=0x28 | 0x2D..=0x2E | 0x30..=0x39 | 0x41..=0x5A | 0x60..=0x69 | 0x70..=0x87),
        Device::Mouse => matches!(r.code, 1..=5),
    }
}
fn delay(mode: Delay, random: &mut u64) -> Duration {
    let ms = match mode {
        Delay::Fast => 10,
        Delay::OneSecond => 1000,
        Delay::Random => {
            *random ^= *random << 13;
            *random ^= *random >> 7;
            *random ^= *random << 17;
            10 + *random % 1991
        }
    };
    Duration::from_millis(ms)
}
fn stop(s: &mut State) {
    s.armed = false;
    s.generation = s.generation.wrapping_add(1);
    s.rules.clear();
    s.outcome = "Session stopped";
    ACTIVE.store(false, Ordering::Release);
    WAKE.notify_all();
}
fn character(app:&tauri::AppHandle)->Option<(i64,String)> {
    let s=app.try_state::<crate::app::AppState>()?;
    s.port_detector.current_port()?;
    let actor=s.data_storage.local_player_id()?;
    let name=s.data_storage.local_character_name()?;
    if name.is_empty()||s.data_storage.own_hp().is_some_and(|(hp,_)|hp==0){return None}
    Some((actor,format!("{}:{}",s.data_storage.own_server(),name)))
}
fn check_window(window: &tauri::WebviewWindow) -> Result<(), String> {
    if window.label() != "settings" { return Err("Open the Experimental tab in Companion.".into()); }
    Ok(())
}
#[tauri::command]
pub fn companion_input_arm(window: tauri::WebviewWindow, rules: Vec<Rule>) -> Result<(), String> {
    check_window(&window)?;
    if !cfg!(target_os = "windows") { return Err("Input rules require Windows.".into()); }
    if rules.is_empty() || rules.len() > MAX_RULES || !rules.iter().all(valid) {
        return Err("Choose 1–5 valid skill or buff rules.".into());
    }
    let Some(identity)=character(window.app_handle()) else {return Err("Connect to a living AION 2 character first.".into())};
    let mut s = lock();
    if s.armed { return Err("Stop the current session before changing rules.".into()); }
    s.generation = s.generation.wrapping_add(1);
    let generation = s.generation;
    s.rules = rules.into_iter().map(|rule| Entry { rule, pending: None, previous: Observation::Unknown, accepted: 0, unconfirmed: 0, result: "Waiting for event" }).collect();
    s.random = (SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_nanos() as u64).max(1);
    s.sent = 0; s.skipped = 0; s.unconfirmed = 0; s.last = None; s.last_sent = None; s.outcome = "Waiting for events";
    tracker::experimental_prepare_arm();
    s.armed = true;
    let app = window.app_handle().clone();
    if let Err(e) = std::thread::Builder::new().name("companion-event-input".into()).spawn(move || worker(app, generation, identity)) {
        stop(&mut s); return Err(e.to_string());
    }
    ACTIVE.store(true, Ordering::Release);
    Ok(())
}
#[tauri::command]
pub fn companion_input_stop(window: tauri::WebviewWindow) -> Result<(), String> {
    check_window(&window)?;
    stop(&mut lock());
    Ok(())
}
#[tauri::command]
pub fn companion_input_status(window: tauri::WebviewWindow) -> Result<serde_json::Value, String> {
    check_window(&window)?;
    let s = lock();
    Ok(serde_json::json!({
        "armed": s.armed, "sent": s.sent, "skipped": s.skipped, "unconfirmed": s.unconfirmed,
        "pending": s.rules.iter().filter(|r| r.pending.is_some()).count(),
        "last": s.last, "outcome": s.outcome,
        "rules": s.rules.iter().map(|entry| {
            let condition = match entry.previous {
                Observation::Buff(true) => "Buff active".to_owned(),
                Observation::Buff(false) => "Buff inactive".to_owned(),
                Observation::Cooldown(false) => "Cooling down".to_owned(),
                Observation::Cooldown(true) => "Ready".to_owned(),
                Observation::Charges(n,max) => format!("{n}/{max} charges"),
                Observation::Unknown => "Waiting for data".to_owned(),
            };
            serde_json::json!({"rule":entry.rule,"state":condition,"pending":entry.pending.is_some(),"accepted":entry.accepted,"unconfirmed":entry.unconfirmed,"result":entry.result})
        }).collect::<Vec<_>>()
    }))
}
#[tauri::command]
pub fn companion_input_discover(window:tauri::WebviewWindow)->Result<(),String>{
    check_window(&window)?;
    if character(window.app_handle()).is_none(){return Err("Connect to a character first.".into())}
    tracker::experimental_discover();Ok(())
}
#[tauri::command]
pub fn companion_input_catalog(window:tauri::WebviewWindow)->Result<serde_json::Value,String>{
    check_window(&window)?;
    let app=window.app_handle();
    let Some((actor,identity))=character(app)else{return Ok(serde_json::json!({"identity":"","skills":[],"buffs":[]}))};
    let sample=tracker::experimental_sample(actor,&identity,&[],false);
    let state=app.try_state::<crate::app::AppState>().ok_or("Engine unavailable")?;
    let skills:Vec<_>=sample.rows.iter().map(|r|serde_json::json!({"id":r.id,"name":state.skill_lookup.lookup_skill_name(r.id as i32),"charge":r.charge_tracked,"max":r.max,"charges":r.charges,"remaining":r.remaining,"estimated":r.estimated})).collect();
    let buffs:Vec<_>=sample.buffs.iter().map(|&id|serde_json::json!({"id":id,"name":tracker::experimental_buff_name(id)})).collect();
    Ok(serde_json::json!({"identity":identity,"skills":skills,"buffs":buffs}))
}
fn worker(app: tauri::AppHandle, generation: u64, identity:(i64,String)) {
    let mut s = lock();
    let ids:Vec<_>=s.rules.iter().map(|r|r.rule.id).collect();
    loop {
        if !s.armed || s.generation != generation { return; }
        if character(&app).as_ref()!=Some(&identity) { stop(&mut s); s.outcome="Character unavailable; session stopped"; return; }
        let now = Instant::now();
        let sample=tracker::experimental_sample(identity.0,&identity.1,&ids,true);
        for i in 0..s.rules.len(){
            let rule=s.rules[i].rule;
            let current=observation(rule,&sample);
            let trigger=reached(rule.condition,s.rules[i].previous,current,sample.ended.contains(&rule.id));
            s.rules[i].previous=current;
            if s.rules[i].pending.is_some()&&!still_ready(rule.condition,current){
                s.rules[i].pending=None;s.rules[i].result="Cancelled: event condition changed";s.outcome=s.rules[i].result;s.skipped=s.skipped.saturating_add(1);
            }
            if trigger&&s.rules[i].pending.is_none(){
                if let Some(hwnd)=foreground(){
                    let due=now+delay(rule.delay,&mut s.random);
                    s.rules[i].pending=Some(Pending{due,hwnd});s.last=Some(rule.id);s.rules[i].result="Input queued";
                }else{s.rules[i].result="Skipped: game not focused";s.outcome=s.rules[i].result;s.skipped=s.skipped.saturating_add(1);}
            }
        }
        let next = s.rules.iter().enumerate().filter_map(|(i, r)| r.pending.as_ref().map(|p| (i, p.due))).min_by_key(|(_, due)| *due);
        if let Some((i, due)) = next {
            if due <= now {
                // Keep all five pending events, serializing simultaneous inputs.
                // Preserve the original due time so stale actions cannot build up.
                if let Some(last)=s.last_sent.filter(|last|now.duration_since(*last)<Duration::from_millis(50)){
                    let wait=(last+Duration::from_millis(50)).saturating_duration_since(now).min(Duration::from_millis(10));
                    s=WAKE.wait_timeout(s,wait).unwrap_or_else(|p|p.into_inner()).0;
                    continue;
                }
                let p = s.rules[i].pending.take().unwrap();
                let rule = s.rules[i].rule;
                let result = if now.duration_since(due) > Duration::from_millis(250) {Err("Skipped: input expired")}
                    else if foreground()!=Some(p.hwnd) {Err("Skipped: game lost focus")}
                    else {send(rule,p.hwnd)};
                match result {
                    Ok(InputResult::Accepted) => {
                        s.sent=s.sent.saturating_add(1);
                        s.rules[i].accepted=s.rules[i].accepted.saturating_add(1);
                        s.last_sent=Some(Instant::now());
                        s.rules[i].result="Windows accepted input (game response unverified)";
                    }
                    Ok(InputResult::Unconfirmed)=>{
                        s.unconfirmed=s.unconfirmed.saturating_add(1);
                        s.rules[i].unconfirmed=s.rules[i].unconfirmed.saturating_add(1);
                        s.last_sent=Some(Instant::now());
                        s.rules[i].result="Legacy input issued (delivery unconfirmed)";
                    }
                    Err(reason)=>{s.rules[i].result=reason;s.skipped=s.skipped.saturating_add(1);}
                }
                s.outcome=s.rules[i].result;
                continue;
            }
        }
        // A focus change observed during a delay invalidates that action.
        if next.is_some() {
            let fg = foreground();
            let mut cancelled = 0;
            for r in &mut s.rules {
                if r.pending.as_ref().is_some_and(|p| Some(p.hwnd) != fg) {
                    r.pending = None; r.result="Cancelled: game lost focus"; cancelled += 1;
                }
            }
            s.skipped = s.skipped.saturating_add(cancelled);if cancelled>0{s.outcome="Cancelled: game lost focus";}
        }
        let wait = next.map(|(_, due)| due.saturating_duration_since(Instant::now()).min(Duration::from_millis(10)))
            .unwrap_or(Duration::from_millis(10));
        s = WAKE.wait_timeout(s, wait).unwrap_or_else(|p| p.into_inner()).0;
    }
}
#[cfg(target_os = "windows")]
fn foreground() -> Option<usize> {
    use windows::Win32::UI::WindowsAndMessaging::GetForegroundWindow;
    unsafe {
        let hwnd = GetForegroundWindow();
        (!hwnd.0.is_null() && crate::platform::window_detector::is_aion2_foreground()
            && hwnd == GetForegroundWindow()).then_some(hwnd.0 as usize)
    }
}
#[cfg(not(target_os = "windows"))]
fn foreground() -> Option<usize> { None }

// Convert the documented MAPVK_VK_TO_VSC_EX result into KEYBDINPUT fields.
#[cfg(any(target_os = "windows", test))]
fn mapped_scan(mapped:u32)->Option<(u16,u32)> {
    let scan=(mapped&0xff) as u16;
    if scan==0{return None}
    match mapped>>8 {
        0=>Some((scan,0x0008)),
        0xe0=>Some((scan,0x0008|0x0001)),
        _=>None,
    }
}
#[cfg(target_os = "windows")]
fn send(rule: Rule, hwnd: usize) -> Result<InputResult, &'static str> {
    // Native Win32 ABI. INPUT union uses pointer-sized dwExtraInfo on both architectures.
    #[repr(C)] #[derive(Clone, Copy)]
    struct Keyboard { vk: u16, scan: u16, flags: u32, time: u32, extra: usize }
    #[repr(C)] #[derive(Clone, Copy)]
    struct Mouse { dx: i32, dy: i32, data: u32, flags: u32, time: u32, extra: usize }
    #[repr(C)] #[derive(Clone, Copy)]
    union Payload { keyboard: Keyboard, mouse: Mouse }
    #[repr(C)] #[derive(Clone, Copy)]
    struct Input { kind: u32, payload: Payload }
    #[repr(C)] #[derive(Clone, Copy)]
    struct Point { x: i32, y: i32 }
    #[link(name = "user32")]
    unsafe extern "system" {
        fn SendInput(count: u32, inputs: *const Input, size: i32) -> u32;
        fn keybd_event(vk:u8,scan:u8,flags:u32,extra:usize);
        fn GetAsyncKeyState(vk: i32) -> i16;
        fn GetWindowThreadProcessId(hwnd:isize,pid:*mut u32)->u32;
        fn GetKeyboardLayout(thread:u32)->isize;
        fn MapVirtualKeyExW(code:u32,map_type:u32,layout:isize)->u32;
        fn GetCursorPos(point: *mut Point) -> i32;
        fn WindowFromPoint(point: Point) -> isize;
        fn GetAncestor(hwnd: isize, flags: u32) -> isize;
    }
    let (down, up, vk) = match rule.device {
        Device::Keyboard => {
            // Use the foreground thread's keyboard layout, not Companion's.
            // Still standard SendInput; Windows continues to identify it as synthetic.
            let mapped=unsafe{
                let thread=GetWindowThreadProcessId(hwnd as isize,std::ptr::null_mut());
                if thread==0{return Err("Cannot identify foreground keyboard layout")}
                let layout=GetKeyboardLayout(thread);
                if layout==0{return Err("Cannot read foreground keyboard layout")}
                MapVirtualKeyExW(u32::from(rule.code),4,layout)
            };
            let (scan,flags)=mapped_scan(mapped).ok_or("Key has no supported scan code")?;
            if rule.method==InputMethod::Legacy {
                unsafe {
                    if GetAsyncKeyState(i32::from(rule.code))<0 {return Err("Skipped: key already held")}
                    if foreground()!=Some(hwnd){return Err("Skipped: game lost focus")}
                    keybd_event(rule.code as u8,scan as u8,flags&1,0);
                    std::thread::sleep(Duration::from_millis(INPUT_HOLD_MS));
                    keybd_event(rule.code as u8,scan as u8,(flags&1)|2,0);
                }
                // keybd_event has no return value; never count this as accepted.
                return Ok(InputResult::Unconfirmed);
            }
            let (vk,scan,flags)=if rule.method==InputMethod::VirtualKey{(rule.code,0,flags&1)}else{(0,scan,flags)};
            let k=|flags| Input {kind:1,payload:Payload{keyboard:Keyboard{
                vk,scan,flags,time:0,extra:0
            }}};
            (k(flags),k(flags|2),rule.code as i32)
        }
        Device::Mouse => {
            let (d, u, data, vk) = match rule.code {
                1 => (2, 4, 0, 1), 2 => (8, 16, 0, 2), 3 => (32, 64, 0, 4),
                4 => (128, 256, 1, 5), 5 => (128, 256, 2, 6), _ => return Err("Invalid mouse button"),
            };
            let m = |flags| Input { kind: 0, payload: Payload { mouse: Mouse {
                dx: 0, dy: 0, data, flags, time: 0, extra: 0
            }}};
            unsafe {
                let mut point = Point { x: 0, y: 0 };
                if GetCursorPos(&mut point) == 0 || GetAncestor(WindowFromPoint(point), 2) as usize != hwnd { return Err("Skipped: cursor outside game"); }
            }
            (m(d), m(u), vk)
        }
    };
    unsafe {
        if GetAsyncKeyState(vk) < 0 { return Err("Skipped: key or button already held"); }
        if foreground()!=Some(hwnd) { return Err("Skipped: game lost focus"); }
        let size=std::mem::size_of::<Input>() as i32;
        if SendInput(1,&down,size)!=1 {return Err("Windows rejected input");}
        // A down/up pair submitted in one batch can be invisible to applications
        // sampling key state once per frame. Use an ordinary short press.
        // Always release our own key, even if focus changes during the press.
        std::thread::sleep(Duration::from_millis(INPUT_HOLD_MS));
        if SendInput(1,&up,size)!=1 {
            let _=SendInput(1,&up,size);
            return Err("Windows did not confirm key release");
        }
        Ok(InputResult::Accepted)
    }
}
#[cfg(not(target_os = "windows"))]
fn send(_: Rule, _: usize) -> Result<InputResult, &'static str> { Err("Windows input unavailable") }

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn old_rules_default_to_scan_code_and_methods_deserialize(){
        let mut value=serde_json::json!({"id":123,"kind":"skill","condition":{"type":"ready"},"device":"keyboard","code":65,"delay":"fast"});
        assert_eq!(serde_json::from_value::<Rule>(value.clone()).unwrap().method,InputMethod::ScanCode);
        for (name,method) in [("virtual_key",InputMethod::VirtualKey),("scan_code",InputMethod::ScanCode),("legacy",InputMethod::Legacy)]{
            value["method"]=serde_json::json!(name);
            assert_eq!(serde_json::from_value::<Rule>(value.clone()).unwrap().method,method);
        }
    }
    #[test]
    fn mapped_scan_preserves_standard_and_extended_keys() {
        assert_eq!(mapped_scan(0x09),Some((0x09,0x0008)));
        assert_eq!(mapped_scan(0xe048),Some((0x48,0x0009)));
        assert_eq!(mapped_scan(0x48),Some((0x48,0x0008)));
        assert_eq!(mapped_scan(0),None);
        assert_eq!(mapped_scan(0xe11d),None);
        assert_eq!(mapped_scan(0xe000),None);
    }
    #[test]
    fn delays_are_bounded_and_fixed_modes_exact() {
        let mut seed = 123;
        assert_eq!(delay(Delay::Fast, &mut seed).as_millis(), 10);
        assert_eq!(delay(Delay::OneSecond, &mut seed).as_millis(), 1000);
        let mut seen = std::collections::HashSet::new();
        for _ in 0..2000 {
            let ms = delay(Delay::Random, &mut seed).as_millis();
            assert!((10..=2000).contains(&ms)); seen.insert(ms);
        }
        assert!(seen.len() > 100);
    }
    #[test]
    fn five_rules_and_typed_conditions() {
        assert_eq!(MAX_RULES,5);
        let mut r=Rule{id:123,kind:Kind::Skill,condition:Condition::Charge{count:1,max:3},device:Device::Keyboard,code:0x41,delay:Delay::Fast,method:InputMethod::ScanCode};
        assert!(valid(&r));r.condition=Condition::Charge{count:3,max:3};assert!(!valid(&r));
        r.kind=Kind::Buff;r.condition=Condition::Ready;assert!(!valid(&r));
    }
    #[test]
    fn only_matching_transitions_fire() {
        use Observation::*;
        assert!(reached(Condition::Ended,Buff(true),Buff(false),true));
        assert!(!reached(Condition::Ended,Buff(true),Buff(false),false));
        assert!(reached(Condition::Ready,Cooldown(false),Cooldown(true),false));
        assert!(!reached(Condition::Ready,Unknown,Cooldown(true),false));
        assert!(!reached(Condition::Ready,Cooldown(true),Cooldown(true),false));
        for (count,max) in [(1,2),(1,3),(2,3)]{
            let c=Condition::Charge{count,max};
            assert!(reached(c,Charges(count-1,max),Charges(count,max),false));
            assert!(!reached(c,Charges(count,max),Charges(count,max),false));
            assert!(!reached(c,Charges(count+1,max),Charges(count,max),false));
        }
        assert!(reached(Condition::Full,Charges(2,3),Charges(3,3),false));
        assert!(!reached(Condition::Full,Charges(1,2),Charges(2,3),false));
    }
}
