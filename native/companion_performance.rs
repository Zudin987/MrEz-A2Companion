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
const PING_FRESH_MS: i64 = 30_000;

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
}

static JOURNAL: OnceLock<Mutex<Journal>> = OnceLock::new();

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
    let path = state.app_data_dir.join(FILE);
    if !enabled && !super::plugin_on(app,"dps-meter") {
        if let Some(lock)=JOURNAL.get(){let mut j=lock.lock().unwrap_or_else(|p|p.into_inner());j.rolling_ping=Rolling::default();j.rolling_fps=Rolling::default();j.rolling_ping_at=None;j.live=Value::Null;}
        return;
    }
    let today = Local::now().date_naive();
    let now = crate::clock::now_ms();
    let ping = game.then(|| {
        let (at, value) = state.ping_tracker.latest_companion_ping()?;
        let value = u32::try_from(value).ok()?;
        (value > 0 && (0..=PING_FRESH_MS).contains(&(now.saturating_sub(at)))).then_some((value, at))
    }).flatten();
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
    if let Some((value,at))=ping {
        if journal.rolling_ping_at.is_none_or(|previous|at>previous){journal.rolling_ping.record(at,value,now);journal.rolling_ping_at=Some(at);}
    }
    if !capture_fps {journal.rolling_fps=Rolling::default();}
    if let Some(value)=fps {journal.rolling_fps.record(now,value,now);}
    let mut extra = None;
    if enabled && record_daily {
        if let Some((value, at)) = ping {
            if journal.record_ping(value, at, today) {
                extra = local_day(at).and_then(|day| journal.history.get(&day).map(|data| view(day, data)));
            }
        }
        if let Some(value) = fps {
            journal.record_fps(value, today);
        }
    }
    if enabled {
        journal.save(&path, false);
    }
    let jitter = ping.and_then(|_| state.ping_tracker.current_jitter_ms());
    let data = json!({
        "game": game, "day": today, "ping": ping.map(|(value, _)| value), "jitter": jitter,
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
pub(super) fn meter_reading()->Option<(Value,Value,Value)> {
 let lock=JOURNAL.get()?;
 let j=lock.lock().unwrap_or_else(|p|p.into_inner());
 let now=crate::clock::now_ms();
 let ping=j.rolling_ping.short_averages(now);
 let fps=j.rolling_fps.short_averages(now);
 let windows=SHORT_WINDOWS.into_iter().enumerate().map(|(i,seconds)| {
     (seconds.to_string(),json!({"ping":ping[i],"fps":fps[i]}))
 }).collect::<serde_json::Map<String,Value>>();
 Some((j.live["ping"].clone(),j.live["fps"].clone(),json!({"ping":j.rolling_ping.average(),"fps":j.rolling_fps.average(),"windows":windows})))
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
