//! A bounded daily journal of the game's measured ping and FPS.
use std::collections::{BTreeMap, VecDeque};
use std::io::Read;
use std::path::Path;
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

use chrono::{DateTime, Days, Local, NaiveDate};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::Manager;

use crate::app::AppState;
use crate::platform::FpsReading;

const ID: &str = "performance-monitor";
const FILE: &str = "companion-performance.json";
const FPS_KEY: &str = "companion.performance.fps";
const DAILY_KEY: &str = "companion.performance.daily";
const DAYS: u64 = 60;
const SAVE_EVERY: Duration = Duration::from_secs(20);
const PING_FRESH_MS: i64 = 15_000;
const PRE_TRANSITION_MS:i64=3_000;
const SETTLE_MS:i64=5_000;
static MAP_TRANSITION:std::sync::atomic::AtomicI64=std::sync::atomic::AtomicI64::new(0);
pub(crate) fn mark_map_transition(at:i64){MAP_TRANSITION.store(at,std::sync::atomic::Ordering::Relaxed);}
static CONNECTION_TRANSITION:std::sync::atomic::AtomicI64=std::sync::atomic::AtomicI64::new(0);
pub(crate) fn mark_connection_transition(at:i64){CONNECTION_TRANSITION.store(at,std::sync::atomic::Ordering::Release);}
fn connection_transition()->i64{CONNECTION_TRANSITION.load(std::sync::atomic::Ordering::Acquire)}
fn transition_at()->i64{MAP_TRANSITION.load(std::sync::atomic::Ordering::Relaxed).max(connection_transition())}
fn valid_live_ping(reading:Option<(i64,i32)>,now:i64,after:i64)->Option<(u32,i64)>{
 let (at,value)=reading?;
 let value=u32::try_from(value).ok()?;
 (value>0 && at>=after && (0..=PING_FRESH_MS).contains(&(now.saturating_sub(at)))).then_some((value,at))
}
/// Live display and diagnostics share the same freshness and connection gate.
pub(crate) fn fresh_game_ping(state:&AppState,now:i64)->Option<(u32,i64)>{
 if state.port_detector.current_port().is_none(){return None;}
 let after=transition_at();
 let reading=state.ping_tracker.latest_companion_ping();
 // Reject a reading raced by a connection/map transition.
 if after!=transition_at()||state.port_detector.current_port().is_none(){return None;}
 valid_live_ping(reading,now,after)
}
#[derive(Clone,Copy)]
struct PendingReading{at:i64,ping:Option<(u32,i64)>,fps:Option<u32>,daily:bool}
#[derive(Default)]
struct TransitionGate{last_transition:i64,settle_until:i64,game:bool,pending:VecDeque<PendingReading>,seen_ping:Option<i64>}
impl TransitionGate{
 fn observe(&mut self,now:i64,game:bool,map_at:i64){
  if !game||game!=self.game||map_at!=self.last_transition{
   self.pending.clear();self.settle_until=now.saturating_add(SETTLE_MS);self.last_transition=map_at;self.seen_ping=None;
  }
  self.game=game;
 }
 fn paused(&self,now:i64)->bool{!self.game||now<self.settle_until}
 fn queue(&mut self,mut sample:PendingReading){
  if self.paused(sample.at){return;}
  sample.ping=sample.ping.filter(|(_,at)|*at>=self.settle_until&&self.seen_ping.is_none_or(|last|*at>last));
  if let Some((_,at))=sample.ping{self.seen_ping=Some(at);}
  if sample.ping.is_none()&&sample.fps.is_none(){return;}
  if self.pending.len()>=16{self.pending.pop_front();}
  self.pending.push_back(sample);
 }
 fn take(&mut self,now:i64)->Option<PendingReading>{if !self.paused(now)&&self.pending.front().is_some_and(|s|now.saturating_sub(s.at)>=PRE_TRANSITION_MS){self.pending.pop_front()}else{None}}
}

#[derive(Clone, Default, Deserialize, Serialize)]
struct Summary {
    count: u64,
    sum: u64,
    min: u32,
    max: u32,
}

impl Summary {
    fn record(&mut self, value: u32) {
        if self.count == 0 {
            self.min = value;
            self.max = value;
        }
        self.count = self.count.saturating_add(1);
        self.sum = self.sum.saturating_add(u64::from(value));
        self.min = self.min.min(value);
        self.max = self.max.max(value);
    }

    fn view(&self) -> Option<Value> {
        (self.count > 0).then(|| {
            json!({
                "average": self.sum as f64 / self.count as f64,
                "min": self.min,
                "max": self.max,
                "count": self.count
            })
        })
    }
}

#[derive(Default, Deserialize, Serialize)]
struct Day {
    ping: Summary,
    fps: Summary,
}

type History = BTreeMap<NaiveDate, Day>;

// At most one observation per second per metric, with a fixed ten-minute horizon.
const WINDOW_MS:i64=600_000;
const WINDOW_CAP:usize=600;
const SHORT_WINDOWS:[i64;3]=[30,60,300];
#[derive(Default)]
struct Rolling { samples:VecDeque<(i64,u32)>,sum:u64 }
impl Rolling {
    fn expire(&mut self,now:i64){
        while self.samples.front().is_some_and(|(at,_)|now.saturating_sub(*at)>=WINDOW_MS||*at>now){
            if let Some((_,value))=self.samples.pop_front(){self.sum-=u64::from(value);}
        }
    }
    fn record(&mut self,at:i64,value:u32,now:i64){
        self.expire(now);
        if value==0||at>now||now.saturating_sub(at)>=WINDOW_MS||self.samples.back().is_some_and(|(last,_)|at<=*last){return;}
        if self.samples.len()>=WINDOW_CAP{if let Some((_,old))=self.samples.pop_front(){self.sum-=u64::from(old);}}
        self.samples.push_back((at,value));self.sum+=u64::from(value);
    }
    fn average(&self)->Option<f64>{(!self.samples.is_empty()).then(||self.sum as f64/self.samples.len() as f64)}

    fn short_averages(&self, now:i64)->[Option<f64>;3] {
        let mut samples=self.samples.iter().rev().copied().peekable();
        let (mut sum,mut count)=(0u64,0usize);
        SHORT_WINDOWS.map(|seconds| {
            while let Some((_,value))=samples.next_if(|(at,_)| now.saturating_sub(*at)<seconds*1000) {
                sum+=u64::from(value);
                count+=1;
            }
            (count>0).then(||sum as f64/count as f64)
        })
    }
}
#[derive(Default)]
struct Journal {
    history: History,
    loaded: bool,
    dirty: bool,
    last_write: Option<Instant>,
    last_ping_at: Option<i64>,
    live: Value,
    rolling_ping: Rolling,
    rolling_fps: Rolling,
    rolling_ping_at: Option<i64>,
    connection_at: i64,
    transition: TransitionGate,
}

static JOURNAL: OnceLock<Mutex<Journal>> = OnceLock::new();
// Only the host heartbeat calls tick; avoid resetting an already-idle journal.
static TICK_ACTIVE: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

fn journal() -> std::sync::MutexGuard<'static, Journal> {
    JOURNAL.get_or_init(|| Mutex::new(Journal::default()))
        .lock().unwrap_or_else(|poison| poison.into_inner())
}

fn cutoff(today: NaiveDate) -> NaiveDate {
    today.checked_sub_days(Days::new(DAYS - 1)).unwrap_or(today)
}

fn local_day(at: i64) -> Option<NaiveDate> {
    DateTime::from_timestamp_millis(at).map(|date| date.with_timezone(&Local).date_naive())
}

fn view(day: NaiveDate, data: &Day) -> Value {
    json!({"day": day, "ping": data.ping.view(), "fps": data.fps.view()})
}

impl Journal {
    fn load(&mut self, file: &Path, today: NaiveDate) {
        if self.loaded {
            return;
        }
        self.loaded = true;
        let mut bytes = Vec::new();
        if let Ok(file) = std::fs::File::open(file) {
            if file.take(64 * 1024).read_to_end(&mut bytes).is_ok() {
                self.history = serde_json::from_slice(&bytes).unwrap_or_default();
            }
        }
        self.prune(today);
    }

    fn prune(&mut self, today: NaiveDate) {
        let before = self.history.len();
        let first = cutoff(today);
        self.history.retain(|day, _| *day >= first && *day <= today);
        self.dirty |= self.history.len() != before;
    }

    fn record_ping(&mut self, value: u32, at: i64, today: NaiveDate) -> bool {
        if self.last_ping_at.is_some_and(|last| at <= last) {
            return false;
        }
        self.last_ping_at = Some(at);
        let Some(day) = local_day(at).filter(|day| *day >= cutoff(today) && *day <= today) else {
            return false;
        };
        self.history.entry(day).or_default().ping.record(value);
        self.dirty = true;
        day != today
    }

    fn record_fps(&mut self, value: u32, today: NaiveDate) {
        if value > 0 {
            self.history.entry(today).or_default().fps.record(value);
            self.dirty = true;
        }
    }

    fn save(&mut self, file: &Path, force: bool) {
        if !self.dirty || (!force && self.last_write.is_some_and(|at| at.elapsed() < SAVE_EVERY)) {
            return;
        }
        self.last_write = Some(Instant::now());
        let result = serde_json::to_vec(&self.history)
            .map_err(std::io::Error::other)
            .and_then(|bytes| crate::atomic_file::write(file, &bytes));
        if let Err(err) = result {
            tracing::warn!("Could not save Companion performance history: {err}");
        } else {
            self.dirty = false;
        }
    }
}

fn captures_fps(state: &AppState) -> bool {
    state.settings.get(FPS_KEY).as_deref() != Some("false")
}

fn records_daily(state: &AppState) -> bool {
    state.settings.get(DAILY_KEY).as_deref() != Some("false")
}

/// Read the inherited frame-rate sampler only when game FPS sampling is enabled.
pub(super) fn watch(app: &tauri::AppHandle, game: bool) -> bool {
    game && (super::plugin_on(app, ID) || super::plugin_on(app, "dps-meter"))
        && app.try_state::<AppState>().is_some_and(|state| captures_fps(&state))
}

pub(super) fn tick(app: &tauri::AppHandle, game: bool, reading: Option<FpsReading>) {
    let Some(state) = app.try_state::<AppState>() else { return; };
    let enabled = super::plugin_on(app, ID);
    if !enabled && !super::plugin_on(app,"dps-meter") {
        if TICK_ACTIVE.swap(false,std::sync::atomic::Ordering::Relaxed) {
            if let Some(lock)=JOURNAL.get(){let mut j=lock.lock().unwrap_or_else(|p|p.into_inner());j.rolling_ping=Rolling::default();j.rolling_fps=Rolling::default();j.rolling_ping_at=None;j.transition=TransitionGate::default();j.live=Value::Null;}
        }
        return;
    }
    TICK_ACTIVE.store(true,std::sync::atomic::Ordering::Relaxed);
    let path = state.app_data_dir.join(FILE);
    let today = Local::now().date_naive();
    let now = crate::clock::now_ms();
    let ping = game.then(||fresh_game_ping(&state,now)).flatten();
    let capture_fps = captures_fps(&state);
    let record_daily = records_daily(&state);
    let fps = match reading {
        Some(FpsReading::Fps(value)) if game && capture_fps && value > 0 => Some(value),
        _ => None,
    };
    let fps_state = match (game, capture_fps, reading) {
        (_, false, _) => "off",
        (false, _, _) | (_, _, Some(FpsReading::NoGame)) => "noGame",
        (_, _, Some(FpsReading::NeedsAdmin)) => "needsAdmin",
        (_, _, Some(FpsReading::Unsupported)) => "unsupported",
        _ if fps.is_some() => "ok",
        _ => "waiting",
    };
    let mut journal = journal();
    if enabled {journal.load(&path, today);journal.prune(today);}
    if !game {journal.rolling_ping=Rolling::default();journal.rolling_fps=Rolling::default();journal.rolling_ping_at=None;}
    journal.rolling_ping.expire(now);journal.rolling_fps.expire(now);
    let connection_at=connection_transition();
    if journal.connection_at!=connection_at {
        journal.connection_at=connection_at;
        journal.rolling_ping=Rolling::default();
        journal.rolling_ping_at=None;
        journal.transition.pending.clear();
    }
    let map_at=transition_at();
    journal.transition.observe(now,game,map_at);
    // A verified live response is visible immediately, even while history
    // waits for the transition settle and retrospective loading exclusion.
    let ping=ping.filter(|(_,at)|*at>=map_at);
    journal.transition.queue(PendingReading{at:now,ping,fps,daily:enabled&&record_daily});
    let paused=journal.transition.paused(now);
    let threshold=journal.transition.settle_until;
    if !capture_fps{journal.rolling_fps=Rolling::default();}
    let mut extra=None;
    while let Some(sample)=journal.transition.take(now){
        if let Some((value,at))=sample.ping{
            if journal.rolling_ping_at.is_none_or(|previous|at>previous){journal.rolling_ping.record(at,value,now);journal.rolling_ping_at=Some(at);}
            if enabled&&record_daily&&sample.daily&&journal.record_ping(value,at,today){extra=local_day(at).and_then(|day|journal.history.get(&day).map(|data|view(day,data)));}
        }
        if let Some(value)=sample.fps.filter(|_|capture_fps){
            journal.rolling_fps.record(sample.at,value,now);
            if enabled&&record_daily&&sample.daily{if let Some(day)=local_day(sample.at).filter(|day|*day>=cutoff(today)&&*day<=today){journal.record_fps(value,day);if day!=today{extra=journal.history.get(&day).map(|data|view(day,data));}}}
        }
    }
    // Current FPS uses the current reading, not the retrospective history queue.
    let fps=if !paused&&capture_fps{fps}else{None};
    let fps_state=if paused&&game&&capture_fps{"waiting"}else if fps_state=="ok"&&fps.is_none(){"waiting"}else{fps_state};
    if enabled {
        journal.save(&path, false);
    }
    // Jitter is calculated from accepted samples only.
    let jitter=if ping.is_some(){let mut it=journal.rolling_ping.samples.iter().rev().filter(|(at,_)|*at>=threshold).take(10);let mut previous=it.next().map(|(_,v)|*v);let(mut total,mut n)=(0u64,0u64);for (_,v) in it{if let Some(p)=previous{total+=u64::from(p.abs_diff(*v));n+=1;}previous=Some(*v);}if n>=2{Some(total as f64/n as f64)}else{None}}else{None};
    let data = json!({
        "game": game, "day": today, "transition":paused&&game, "ping": ping.map(|(value, _)| value), "pingAt":ping.map(|(_,at)|at), "jitter": jitter,
        "fps": fps, "fpsState": fps_state, "captureFps": capture_fps, "recordDaily": record_daily,
        "today": journal.history.get(&today).map(|data| view(today, data)), "extra": extra
    });
    if journal.live == data {
        return;
    }
    journal.live = data.clone();
    drop(journal);
    if enabled && app.get_webview_window("settings").is_some() {
        super::emit_plugin(app, ID, json!({"plugin": ID, "event":"companionPerformance", "data":data}));
    }
}

// Reuse the current reading without loading history or starting a sampler.
pub(super) fn meter_reading(state:&AppState,game:bool)->Option<(Value,Value,Value)> {
 let lock=JOURNAL.get()?;
 let now=crate::clock::now_ms();
 let live=game.then(||fresh_game_ping(state,now)).flatten();
 let mut j=lock.lock().unwrap_or_else(|p|p.into_inner());
 j.rolling_ping.expire(now);j.rolling_fps.expire(now);
 let same_connection=game&&j.connection_at==connection_transition();
 let ping=if same_connection{j.rolling_ping.short_averages(now)}else{[None;3]};
 let fps=j.rolling_fps.short_averages(now);
 let current_ping=json!(live.map(|(value,_)|value));
 let ping_at=json!(live.map(|(_,at)|at));
 let jitter=if live.is_some()&&same_connection&&j.live["pingAt"].as_i64().is_some_and(|at|at>=transition_at()){j.live["jitter"].clone()}else{Value::Null};
 let windows=SHORT_WINDOWS.into_iter().enumerate().map(|(i,seconds)| {
     (seconds.to_string(),json!({"ping":ping[i],"fps":fps[i]}))
 }).collect::<serde_json::Map<String,Value>>();
 Some((current_ping,j.live["fps"].clone(),json!({"ping":if same_connection{j.rolling_ping.average()}else{None},"fps":j.rolling_fps.average(),"windows":windows,"transition":j.live["transition"].clone(),"jitter":jitter,"pingAt":ping_at})))
}
pub(super) fn snapshot(app: &tauri::AppHandle) -> Option<Value> {
    let state = app.try_state::<AppState>()?;
    let today = Local::now().date_naive();
    let mut journal = journal();
    journal.load(&state.app_data_dir.join(FILE), today);
    journal.prune(today);
    Some(json!({
        "live": journal.live, "captureFps": captures_fps(&state), "recordDaily": records_daily(&state),
        "history": journal.history.iter().rev().map(|(&day, data)| view(day, data)).collect::<Vec<_>>()
    }))
}

pub(crate) fn flush(app: &tauri::AppHandle) {
    if let (Some(lock), Some(state)) = (JOURNAL.get(), app.try_state::<AppState>()) {
        lock.lock().unwrap_or_else(|poison| poison.into_inner())
            .save(&state.app_data_dir.join(FILE), true);
    }
}

#[tauri::command]
pub fn plugin_companion_performance_fps(
    app: tauri::AppHandle, window: tauri::WebviewWindow, plugin: Option<String>, enabled: bool
) -> Result<(), String> {
    if super::window_plugin(&window, plugin.as_deref())? != ID {
        return Err("Only Performance can change FPS recording".into());
    }
    let state = app.try_state::<AppState>().ok_or("Companion is starting")?;
    let previous = captures_fps(&state);
    state.settings.set(FPS_KEY, if enabled { "true" } else { "false" });
    if let Err(err) = state.settings.flush() {
        state.settings.set(FPS_KEY, if previous { "true" } else { "false" });
        return Err(err.to_string());
    }
    Ok(())
}

#[tauri::command]
pub async fn plugin_companion_performance_daily(
    app: tauri::AppHandle, window: tauri::WebviewWindow, plugin: Option<String>, enabled: bool
) -> Result<(), String> {
    if super::window_plugin(&window, plugin.as_deref())? != ID {
        return Err("Only Performance can change daily history collection".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.try_state::<AppState>().ok_or("Companion is starting")?;
        state.settings.set_batch_durable(&[(DAILY_KEY, enabled.to_string())]).map_err(|err| err.to_string())
    }).await.map_err(|err| err.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn companion_performance_counts_samples_and_skips_missing_frames() {
        let today = Local::now().date_naive();
        let mut journal = Journal::default();
        let at = Local::now().timestamp_millis() - 1;
        let day = local_day(at).unwrap();
        journal.record_ping(70, at, today);
        journal.record_ping(99, at, today);
        journal.record_ping(90, at + 1, today);
        journal.record_fps(0, today);
        journal.record_fps(60, today);
        journal.record_fps(60, today);
        let ping: u64 = journal.history.values().map(|data| data.ping.count).sum();
        assert_eq!(ping, 2);
        assert_eq!(journal.history[&today].fps.view().unwrap()["average"], 60.0);
        assert_eq!(journal.history[&today].fps.count, 2);
        assert_eq!(journal.history[&day].ping.min, 70);
    }

    #[test]
    fn companion_performance_retains_sixty_calendar_days() {
        let today = Local::now().date_naive();
        let mut journal = Journal::default();
        for age in 0..90 {
            journal.record_fps(60, today.checked_sub_days(Days::new(age)).unwrap());
        }
        journal.prune(today);
        assert_eq!(journal.history.len(), DAYS as usize);
        assert_eq!(journal.history.first_key_value().unwrap().0, &cutoff(today));
    }
}

#[cfg(test)] #[test] fn companion_performance_rolling_window(){let mut r=Rolling::default();r.record(1000,40,1000);r.record(1000,100,1000);r.record(2000,80,2000);assert_eq!(r.average(),Some(60.0));r.expire(601000);assert_eq!(r.average(),Some(80.0));r.expire(602000);assert_eq!(r.average(),None);for i in 0..2000{r.record(i*1000,60,i*1000);}assert_eq!(r.samples.len(),600);assert_eq!(r.average(),Some(60.0));}

#[cfg(test)]
#[test]
fn companion_performance_short_windows_share_the_same_samples() {
    let mut readings=Rolling::default();
    let now=600_000;
    for (age,value) in [(300_000,100),(60_000,90),(30_000,60),(1000,30)] {
        readings.record(now-age,value,now);
    }
    assert_eq!(readings.short_averages(now),[Some(30.0),Some(45.0),Some(60.0)]);
    assert_eq!(readings.short_averages(now+30_000),[None,Some(30.0),Some(60.0)]);
    assert_eq!(readings.average(),Some(70.0));
}

#[cfg(test)]
#[test]
fn companion_performance_transition_excludes_pending_and_keeps_real_spikes(){
 let mut g=TransitionGate::default();g.observe(0,true,0);
 let sample=|at,value|PendingReading{at,ping:Some((value,at)),fps:Some(60),daily:true};
 g.queue(sample(6000,40));assert!(g.take(8999).is_none());assert_eq!(g.take(9000).unwrap().ping,Some((40,6000)));
 g.queue(sample(10000,800));g.observe(11000,true,11000);assert!(g.take(14000).is_none());g.queue(sample(13000,900));assert!(g.take(17000).is_none());
 g.queue(sample(17000,300));assert_eq!(g.take(20000).unwrap().ping,Some((300,17000)));
 g.observe(21000,false,11000);assert!(g.take(30000).is_none());
}

#[cfg(test)]
#[test]
fn live_ping_freshness_is_independent_of_history_gate() {
 let mut g=TransitionGate::default();
 g.observe(10_000,true,10_000);
 assert!(g.paused(11_000));
 let raw=Some((11_000,82));
 assert_eq!(valid_live_ping(raw,11_000,10_000),Some((82,11_000)));
 g.queue(PendingReading{at:11_000,ping:Some((82,11_000)),fps:None,daily:true});
 assert!(g.take(20_000).is_none());
 assert_eq!(valid_live_ping(raw,26_000,10_000),Some((82,11_000)));
 assert_eq!(valid_live_ping(raw,26_001,10_000),None);
 assert_eq!(valid_live_ping(raw,12_000,12_000),None);
 assert_eq!(valid_live_ping(Some((12_000,82)),12_000,12_000),Some((82,12_000)));
 assert_eq!(valid_live_ping(Some((13_000,82)),12_000,10_000),None);
 assert_eq!(valid_live_ping(Some((12_000,0)),12_000,10_000),None);
 assert_eq!(valid_live_ping(None,12_000,10_000),None);
}
