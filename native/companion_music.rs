//! Opt-in local GSMTC music only. No browser inspection, playback history,
//! global media keys, polling loop, or capture-thread work.
use serde_json::{json, Value};
use tauri::{Emitter, Manager};

const WIDGET: &str = "pw_dps-meter_meter";

fn approved(id: &str) -> bool {
    // Complete identities, never a substring of metadata or a browser name.
    let id = id.to_ascii_lowercase();
    // Chromium's published YTM web-app ID, not its generic browser session.
    // Requiring an exact app component also excludes the normal YouTube PWA.
    let mut parts = id.split('.');
    if matches!(parts.next(), Some("chrome"|"msedge"|"brave"|"chromium"))
        && parts.next() == Some("_crx_cinhimbnkkaeohfgghhklpknlkffjgod")
        && parts.count() <= 1 { return true; }
    matches!(id.as_str(),
        "spotify.exe" | "spotify" | "spotifyab.spotifymusic_zpdnekdrzrea0!spotify" |
        "com.github.th-ch.youtube-music" | "youtube music.exe" | "pear desktop.exe" |
        "com.pear-devs.pear-desktop" | "pear-desktop.exe")
}
fn publish(app: &tauri::AppHandle, data: Value) {
    let _ = app.emit_to(WIDGET, "plugin-event",
        json!({"plugin":"dps-meter","event":"companionMusic","data":data}));
}

#[tauri::command]
pub fn plugin_companion_music(window: tauri::WebviewWindow, plugin: String, enabled: bool) -> Result<(), String> {
    if window.label() != "settings" || plugin != "dps-meter" ||
        (enabled && !super::plugin_on(window.app_handle(), &plugin)) {
        return Err("Music is only available to DPS Meter settings.".into());
    }
    if !enabled { stop(window.app_handle()); return Ok(()); }
    #[cfg(windows)]
    return win::start(window.app_handle().clone());
    #[cfg(not(windows))]
    Err("Music integration requires Windows 10 or 11.".into())
}

pub(crate) fn stop(app: &tauri::AppHandle) {
    #[cfg(windows)]
    if win::stop() { publish(app, Value::Null); }
    #[cfg(not(windows))]
    let _ = app;
}

// Called only by the verified meter widget, not other overlays.
pub(crate) fn widget_request(app: &tauri::AppHandle, data: &Value, locked: bool) -> Result<(), String> {
    if !super::plugin_on(app, "dps-meter") { return Ok(()); }
    let action = data.get("action").and_then(Value::as_str).unwrap_or("");
    if action == "music-sync" {
        #[cfg(windows)]
        win::sync(app);
        return Ok(());
    }
    if locked || action != "music-control" { return Ok(()); }
    let command = data.get("command").and_then(Value::as_str).unwrap_or("");
    let token = data.get("token").and_then(Value::as_u64).unwrap_or(0);
    if !matches!(command, "previous" | "play" | "pause" | "next") || token == 0 {
        return Err("Invalid music control.".into());
    }
    #[cfg(windows)]
    win::control(token, command)?;
    Ok(())
}

#[cfg(windows)]
mod win {
    use super::*;
    use std::sync::{Arc, Mutex, atomic::{AtomicBool, AtomicU64, Ordering}, mpsc::{self, SyncSender}};
    use std::time::{Duration, Instant};
    use windows::{Foundation::{AsyncOperationCompletedHandler, IAsyncOperation, TypedEventHandler},
        Media::Control::{GlobalSystemMediaTransportControlsSession as Session,
            GlobalSystemMediaTransportControlsSessionManager as SessionManager,
            GlobalSystemMediaTransportControlsSessionPlaybackStatus as Status,
            GlobalSystemMediaTransportControlsSessionMediaProperties as Properties},
        Graphics::Imaging::{BitmapAlphaMode, BitmapDecoder, BitmapPixelFormat, BitmapTransform, ColorManagementMode, ExifOrientationMode},
        Win32::System::WinRT::{RoInitialize, RoUninitialize, RO_INIT_MULTITHREADED}};
    const PAUSED: Duration = Duration::from_secs(300);
    static NEXT_TOKEN: AtomicU64 = AtomicU64::new(1);
    enum Message { Refresh, Media, Control(u64, String), Stop }
    struct Worker {
        sender: SyncSender<Message>,
        stopped: Arc<AtomicBool>,
        snapshot: Arc<Mutex<Value>>,
        thread: std::thread::JoinHandle<()>,
    }
    static WORKER: Mutex<Option<Worker>> = Mutex::new(None);

    pub(super) fn start(app: tauri::AppHandle) -> Result<(), String> {
        let mut slot = WORKER.lock().unwrap_or_else(|p| p.into_inner());
        if slot.as_ref().is_some_and(|w| !w.stopped.load(Ordering::Acquire) && !w.thread.is_finished()) {
            return Ok(());
        }
        let prior = slot.take();
        let (sender, receiver) = mpsc::sync_channel(8);
        let stopped = Arc::new(AtomicBool::new(false));
        let snapshot = Arc::new(Mutex::new(Value::Null));
        let flag = stopped.clone();
        let state = snapshot.clone();
        let signal = sender.clone();
        let thread = std::thread::Builder::new().name("companion-music".into()).spawn(move || {
            // A quick off/on waits for the old service to release its handlers.
            if let Some(w) = prior { let _ = w.thread.join(); }
            if !flag.load(Ordering::Acquire) {
                if unsafe { RoInitialize(RO_INIT_MULTITHREADED) }.is_ok() {
                    run(&app, &flag, &state, &signal, receiver);
                    unsafe { RoUninitialize() };
                }
            }
            let interrupted = flag.swap(true, Ordering::AcqRel);
            *state.lock().unwrap_or_else(|p| p.into_inner()) = Value::Null;
            // Release channel/snapshot/handle when disabled or initialization
            // failed. Do not clear a newer generation after a rapid off/on.
            let mut current = WORKER.lock().unwrap_or_else(|p| p.into_inner());
            if current.as_ref().is_some_and(|w| Arc::ptr_eq(&w.stopped, &flag)) {
                if !interrupted { publish(&app, Value::Null); }
                *current = None;
            }
        }).map_err(|_| "Could not start music monitoring.")?;
        *slot = Some(Worker { sender, stopped, snapshot, thread });
        Ok(())
    }
    pub(super) fn stop() -> bool {
        let slot = WORKER.lock().unwrap_or_else(|p| p.into_inner());
        if let Some(w) = slot.as_ref() {
            w.stopped.store(true, Ordering::Release);
            *w.snapshot.lock().unwrap_or_else(|p| p.into_inner()) = Value::Null;
            let _ = w.sender.try_send(Message::Stop);
            true
        } else { false }
    }
    pub(super) fn sync(app: &tauri::AppHandle) {
        let slot = WORKER.lock().unwrap_or_else(|p| p.into_inner());
        if let Some(w) = slot.as_ref().filter(|w| !w.stopped.load(Ordering::Acquire)) {
            publish(app, w.snapshot.lock().unwrap_or_else(|p| p.into_inner()).clone());
        }
    }
    pub(super) fn control(token: u64, command: &str) -> Result<(), String> {
        let slot = WORKER.lock().unwrap_or_else(|p| p.into_inner());
        let Some(w) = slot.as_ref().filter(|w| !w.stopped.load(Ordering::Acquire)) else { return Ok(()); };
        w.sender.try_send(Message::Control(token, command.to_owned())).map_err(|_| "Music player is busy.".into())
    }
    // WinRT 0.59 completion handlers let us cap each potentially stalled
    // operation. All waits and image decoding happen on the opt-in MTA thread.
    fn wait<T: windows::core::RuntimeType + 'static>(op: IAsyncOperation<T>, stopped: &AtomicBool) -> Option<T> {
        if stopped.load(Ordering::Acquire) { let _ = op.Cancel(); return None; }
        let (tx, rx) = mpsc::sync_channel(1);
        op.SetCompleted(&AsyncOperationCompletedHandler::new(move |_, _| {
            let _ = tx.try_send(());
            Ok(())
        })).ok()?;
        if rx.recv_timeout(Duration::from_secs(2)).is_err() || stopped.load(Ordering::Acquire) {
            let _ = op.Cancel(); return None;
        }
        op.GetResults().ok()
    }
    struct Subscription {
        session: Session,
        // Keep the token type inferred from the installed Windows bindings.
        // Some WinRT projections expose it as a scalar rather than a named
        // Foundation struct. Both handlers are revoked on the owning thread.
        revoke: Option<Box<dyn FnOnce(&Session)>>,
    }
    impl Drop for Subscription {
        fn drop(&mut self) {
            if let Some(revoke) = self.revoke.take() { revoke(&self.session); }
        }
    }
    fn sessions(manager: &SessionManager) -> Vec<Session> {
        let Ok(list) = manager.GetSessions() else { return vec![]; };
        (0..list.Size().unwrap_or(0).min(64)).filter_map(|i| list.GetAt(i).ok())
            .filter(|s| s.SourceAppUserModelId().ok().is_some_and(|id| approved(&id.to_string_lossy())))
            .take(16).collect()
    }
    fn playback(s: &Session) -> Option<Status> { s.GetPlaybackInfo().ok()?.PlaybackStatus().ok() }
    fn subscriptions(known: &mut Vec<Subscription>, all: &[Session], signal: &SyncSender<Message>) {
        known.retain(|s| all.contains(&s.session));
        for session in all {
            if known.iter().any(|s| s.session == *session) { continue; }
            let p = signal.clone();
            let playback = session.PlaybackInfoChanged(&TypedEventHandler::new(move |_, _| { let _ = p.try_send(Message::Refresh); Ok(()) })).ok();
            let p = signal.clone();
            let media = session.MediaPropertiesChanged(&TypedEventHandler::new(move |_, _| { let _ = p.try_send(Message::Media); Ok(()) })).ok();
            let revoke = Box::new(move |s: &Session| {
                if let Some(t) = playback { let _ = s.RemovePlaybackInfoChanged(t); }
                if let Some(t) = media { let _ = s.RemoveMediaPropertiesChanged(t); }
            });
            known.push(Subscription { session: session.clone(), revoke: Some(revoke) });
        }
    }
    fn bounded(s: String) -> String { s.chars().take(256).collect::<String>().trim().to_owned() }

    // Bounded square-ish thumbnail, at most 64x64 pixels. Pass BMP bytes
    // as a local data URI; no original artwork or URL is retained.
    fn art(properties: &Properties, stopped: &AtomicBool) -> Option<String> {
        let thumb = properties.Thumbnail().ok()?;
        let stream = wait(thumb.OpenReadAsync().ok()?, stopped)?;
        if stream.Size().ok()? > 4 * 1024 * 1024 { return None; }
        let decoder = wait(BitmapDecoder::CreateAsync(&stream).ok()?, stopped)?;
        let (w, h) = (decoder.PixelWidth().ok()?, decoder.PixelHeight().ok()?);
        if w == 0 || h == 0 || w > 4096 || h > 4096 { return None; }
        let max = w.max(h);
        let sw = (w * 64 / max).max(1);
        let sh = (h * 64 / max).max(1);
        let transform = BitmapTransform::new().ok()?;
        transform.SetScaledWidth(sw).ok()?; transform.SetScaledHeight(sh).ok()?;
        let pixels = wait(decoder.GetPixelDataTransformedAsync(BitmapPixelFormat::Bgra8, BitmapAlphaMode::Ignore,
            &transform, ExifOrientationMode::IgnoreExifOrientation, ColorManagementMode::DoNotColorManage).ok()?, stopped)?.DetachPixelData().ok()?;
        if pixels.len() != (sw * sh * 4) as usize { return None; }
        let mut bmp = Vec::with_capacity(54 + pixels.len());
        bmp.extend_from_slice(b"BM"); bmp.extend_from_slice(&(54 + pixels.len() as u32).to_le_bytes());
        bmp.extend_from_slice(&[0;4]); bmp.extend_from_slice(&54u32.to_le_bytes());
        bmp.extend_from_slice(&40u32.to_le_bytes()); bmp.extend_from_slice(&(sw as i32).to_le_bytes());
        bmp.extend_from_slice(&(-(sh as i32)).to_le_bytes()); bmp.extend_from_slice(&1u16.to_le_bytes());
        bmp.extend_from_slice(&32u16.to_le_bytes()); bmp.extend_from_slice(&[0;24]);
        bmp.extend_from_slice(&pixels);
        const B64: &[u8;64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        let mut result = String::from("data:image/bmp;base64,");
        for c in bmp.chunks(3) {
            let n = (u32::from(c[0]) << 16) | (u32::from(*c.get(1).unwrap_or(&0)) << 8) | u32::from(*c.get(2).unwrap_or(&0));
            result.push(B64[(n >> 18) as usize] as char); result.push(B64[((n >> 12) & 63) as usize] as char);
            result.push(if c.len() > 1 { B64[((n >> 6) & 63) as usize] as char } else { '=' });
            result.push(if c.len() > 2 { B64[(n & 63) as usize] as char } else { '=' });
        }
        Some(result)
    }
    fn run(app: &tauri::AppHandle, stopped: &AtomicBool, snapshot: &Mutex<Value>,
           signal: &SyncSender<Message>, receiver: mpsc::Receiver<Message>) {
        let Some(manager) = SessionManager::RequestAsync().ok().and_then(|op| wait(op, stopped)) else { return; };
        let s = signal.clone();
        let Ok(manager_token) = manager.SessionsChanged(&TypedEventHandler::new(move |_, _| {
            let _ = s.try_send(Message::Refresh); Ok(())
        })) else { return; };
        let mut known = vec![];
        let mut selected: Option<Session> = None;
        let mut token = 0;
        let mut previous = Value::Null;
        let mut paused_since: Option<Instant> = None;
        let mut artwork_dirty = true;
        let mut retry_art: Option<Instant> = None;
        let mut retries = 0;
        let mut last_art=Value::Null;
        let mut last_art_album=String::new();
        let mut last_art_artist=String::new();
        loop {
            if stopped.load(Ordering::Acquire) { break; }
            let all = sessions(&manager);
            subscriptions(&mut known, &all, signal);
            // Keep the actual selected session while active; switch only to an
            // approved playing session, never Windows' unrelated global target.
            let active = selected.as_ref().filter(|s| all.contains(s) && playback(s)==Some(Status::Playing)).cloned()
                .or_else(|| all.iter().find(|s| playback(s)==Some(Status::Playing)).cloned());
            let next = active.or_else(|| selected.as_ref().filter(|s| all.contains(s) && playback(s)==Some(Status::Paused)).cloned())
                .or_else(|| all.iter().find(|s| playback(s)==Some(Status::Paused)).cloned());
            if next != selected {
                selected = next; token = NEXT_TOKEN.fetch_add(1, Ordering::Relaxed);
                paused_since = None; previous = Value::Null; artwork_dirty = true; retry_art = None; retries = 0;
                last_art=Value::Null;last_art_album.clear();last_art_artist.clear();
            }
            let mut value = Value::Null;
            if let Some(session) = selected.as_ref() {
                if let Ok(info) = session.GetPlaybackInfo() {
                    let playing = info.PlaybackStatus().ok()==Some(Status::Playing);
                    if playing { paused_since = None; }
                    else { paused_since.get_or_insert_with(Instant::now); }
                    if !paused_since.is_some_and(|t| t.elapsed()>=PAUSED) {
                        if let Some(props) = session.TryGetMediaPropertiesAsync().ok().and_then(|op| wait(op, stopped)) {
                            let title = bounded(props.Title().map(|s| s.to_string_lossy()).unwrap_or_default());
                            let artist = bounded(props.Artist().map(|s| s.to_string_lossy()).unwrap_or_default());
                            let album=bounded(props.AlbumTitle().map(|s|s.to_string_lossy()).unwrap_or_default());
                            if !title.is_empty() {
                                let changed = previous["title"]!=title || previous["artist"]!=artist || previous["album"]!=album;
                                let artwork = if changed {
                                    // Publish the new track without the previous track's potentially stale thumbnail.
                                    retries = 2; retry_art = Some(Instant::now() + Duration::from_millis(350));
                                    Value::Null
                                } else if artwork_dirty {
                                    let decoded = json!(art(&props, stopped));
                                    if retries > 0 {
                                        retries -= 1;
                                        retry_art = if retries > 0 { Some(Instant::now() + Duration::from_millis(700)) } else { None };
                                    }
                                    // A media provider can publish the new title before replacing
                                    // its old thumbnail. Never attach identical old art to an
                                    // unverified different album; shared known album art is valid.
                                    if decoded.is_null(){previous["artwork"].clone()}
                                    else if decoded==last_art&&previous["artwork"].is_null()
                                        &&(album.is_empty()||last_art_album!=album||last_art_artist!=artist){Value::Null}
                                    else{last_art=decoded.clone();last_art_album=album.clone();last_art_artist=artist.clone();decoded}
                                } else { previous["artwork"].clone() };
                                artwork_dirty = false;
                                let controls = info.Controls().ok();
                                value = json!({"token":token,"title":title,"artist":artist,"album":album,"playing":playing,
                                    "artwork":artwork,"previous":controls.as_ref().is_some_and(|c| c.IsPreviousEnabled().unwrap_or(false)),
                                    "next":controls.as_ref().is_some_and(|c| c.IsNextEnabled().unwrap_or(false)),
                                    "toggle":controls.as_ref().is_some_and(|c| if playing { c.IsPauseEnabled().unwrap_or(false)||c.IsPlayPauseToggleEnabled().unwrap_or(false) } else { c.IsPlayEnabled().unwrap_or(false)||c.IsPlayPauseToggleEnabled().unwrap_or(false) })});
                            }
                        }
                    }
                }
            }
            if stopped.load(Ordering::Acquire) { break; }
            // Compare with the published snapshot (not the track cache, which
            // is reset on source change). Serialize before dispatch.
            {
                let mut state = snapshot.lock().unwrap_or_else(|p| p.into_inner());
                if !stopped.load(Ordering::Acquire) && *state != value {
                    *state = value.clone(); publish(app, value.clone());
                }
            }
            previous = value;
            if previous.is_null() { retry_art = None; retries = 0; }
            let pause_wait = paused_since.and_then(|t| PAUSED.checked_sub(t.elapsed())).filter(|d| !d.is_zero());
            let art_wait = retry_art.map(|t| t.saturating_duration_since(Instant::now()));
            let timeout = match (pause_wait, art_wait) { (Some(a), Some(b)) => Some(a.min(b)), (a,b) => a.or(b) };
            let message = match timeout {
                Some(remaining) => match receiver.recv_timeout(remaining) {
                    Ok(msg) => Some(msg), Err(mpsc::RecvTimeoutError::Timeout) => Some(Message::Refresh), Err(_) => None
                },
                None => receiver.recv().ok(),
            };
            if retry_art.is_some_and(|t| Instant::now() >= t) { retry_art = None; artwork_dirty = true; }
            match message {
                Some(Message::Media) => { artwork_dirty = true; }
                Some(Message::Control(id, cmd)) if !stopped.load(Ordering::Acquire) && id == token && !previous.is_null() => {
                    if let Some(session) = selected.as_ref().filter(|s| sessions(&manager).contains(s)) {
                        let Ok(info) = session.GetPlaybackInfo() else {continue};
                        let Ok(c) = info.Controls() else {continue};
                        let status = info.PlaybackStatus().ok();
                        let op = match cmd.as_str() {
                            "previous" if c.IsPreviousEnabled().unwrap_or(false) => session.TrySkipPreviousAsync().ok(),
                            "next" if c.IsNextEnabled().unwrap_or(false) => session.TrySkipNextAsync().ok(),
                            "play" if status==Some(Status::Paused) && c.IsPlayEnabled().unwrap_or(false) => session.TryPlayAsync().ok(),
                            "pause" if status==Some(Status::Playing) && c.IsPauseEnabled().unwrap_or(false) => session.TryPauseAsync().ok(),
                            "play" if status==Some(Status::Paused) && c.IsPlayPauseToggleEnabled().unwrap_or(false) => session.TryTogglePlayPauseAsync().ok(),
                            "pause" if status==Some(Status::Playing) && c.IsPlayPauseToggleEnabled().unwrap_or(false) => session.TryTogglePlayPauseAsync().ok(),
                            _ => None,
                        };
                        if let Some(op) = op { let _ = wait(op, stopped); }
                    }
                }
                Some(Message::Stop) | None => break,
                _ => {}
            }
        }
        drop(known);
        let _ = manager.RemoveSessionsChanged(manager_token);
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn companion_music_only_exact_identities() {
        for id in ["Spotify.exe", "SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify", "com.github.th-ch.youtube-music", "Pear Desktop.exe", "Chrome._crx_cinhimbnkkaeohfgghhklpknlkffjgod", "MSEdge._crx_cinhimbnkkaeohfgghhklpknlkffjgod.Profile2"] { assert!(approved(id), "{id}"); }
        for id in ["AppleMusic.exe","cider.exe","tidal.exe","deezer.exe","amazonmusic.exe","soundcloud.exe","chrome.exe", "brave.exe", "msedge.exe", "youtube.com", "Netflix", "PotPlayerMini64.exe", "vlc.exe", "fake-spotify.exe", "Spotify.exe.movie", "Chrome._crx_agimnkijcaahngcdmfeangaknmldooml", "Chrome._crx_cinhimbnkkaeohfgghhklpknlkffjgodfake", ""] { assert!(!approved(id), "{id}"); }
    }
}
