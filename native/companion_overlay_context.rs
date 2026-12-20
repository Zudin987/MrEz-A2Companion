// Included in the pinned native game_menus module. Do not treat cursor
// visibility as proof of a specific game panel. Use only observed fight state.
static COMBAT_PROTECTED: AtomicBool = AtomicBool::new(false);
static COMBAT_RECONCILE_PENDING: AtomicBool = AtomicBool::new(false);
static COMBAT_LAST_FLAGS: AtomicU8 = AtomicU8::new(0);
fn protect_combat_context(view: Option<&serde_json::Value>, now: i64) -> bool {
    let Some(v) = view else { return false; };
    if v["dummy"].as_bool() == Some(true) { return false; }
    let dead = v["rows"].as_array().is_some_and(|rows|
        rows.iter().any(|row| row["own"].as_bool() == Some(true) && row["dead"].as_bool() == Some(true)));
    let idle = v["idle"].as_bool() == Some(true) || v["ended"].as_bool() == Some(true);
    if dead && !idle { return true; }
    // A recent observed clear/wipe is a bounded fallback for the voting or
    // resurrection menu. It is not proof that a particular screen is open.
    let recent = v["last"].as_i64().is_some_and(|last| now >= last && now-last < 120_000);
    recent && (dead || matches!(v["outcome"].as_str(), Some("kill" | "wipe")))
}
pub(crate) fn note_combat(view: Option<&serde_json::Value>) {
    let now=std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH)
        .map(|d|d.as_millis().min(i64::MAX as u128) as i64).unwrap_or(0);
    COMBAT_PROTECTED.store(protect_combat_context(view,now),Ordering::Relaxed);
}
// The integrated window owns the boss card whenever it is open, including
// while temporarily hidden by focus/menu or resizing. A short lease covers
// close/open recovery and prevents the old native window flashing between views.
static COMBAT_OWNER_UNTIL: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
const COMBAT_OWNER_GRACE_MS:u64=3000;
fn combat_owner(open:bool,now:u64,until:&std::sync::atomic::AtomicU64)->bool{
    if open {until.store(now.saturating_add(COMBAT_OWNER_GRACE_MS),Ordering::Relaxed);true}
    else {now<until.load(Ordering::Relaxed)}
}
fn combat_owner_now()->u64{
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH)
        .map(|d|d.as_millis().min(u64::MAX as u128) as u64).unwrap_or(0)
}
pub(crate) fn combat_meter_visible(app: &tauri::AppHandle) -> bool {
    const LABEL: &str = "pw_dps-meter_meter";
    let open=!crate::plugins::widgets::is_closed(LABEL)&&app.get_webview_window(LABEL).is_some();
    combat_owner(open,combat_owner_now(),&COMBAT_OWNER_UNTIL)
}
pub(crate) fn begin_combat_meter_open(app:&tauri::AppHandle){
    combat_owner(true,combat_owner_now(),&COMBAT_OWNER_UNTIL);
    const LABEL:&str="pw_objective-tracker_tracked-objectives";
    if !crate::layout::editing()&&!crate::plugins::widgets::is_closed(LABEL){
        if let Some(w)=app.get_webview_window(LABEL){hold_for_menu(&w);}
    }
}
#[cfg(test)]
#[test]
fn companion_objective_owner_survives_transition(){
    let lease=std::sync::atomic::AtomicU64::new(0);
    assert!(!combat_owner(false,100,&lease));
    assert!(combat_owner(true,100,&lease));
    assert!(combat_owner(false,200,&lease));
    assert!(combat_owner(true,2000,&lease));
    assert!(combat_owner(false,4999,&lease));
    assert!(!combat_owner(false,5000,&lease));
}
// Coalesce on the existing clock and meter payload transitions. Window
// mutations must run on the native UI thread; no capture/poller is added.
pub(crate) fn reconcile_combat(app: &tauri::AppHandle) {
    if COMBAT_RECONCILE_PENDING.swap(true,Ordering::AcqRel){return;}
    let handle=app.clone();
    if app.run_on_main_thread(move || {
        let flags=(COMBAT_PROTECTED.load(Ordering::Relaxed) as u8)
            | ((combat_meter_visible(&handle) as u8)<<1);
        if COMBAT_LAST_FLAGS.swap(flags,Ordering::Relaxed)!=flags {apply(&handle);}
        COMBAT_RECONCILE_PENDING.store(false,Ordering::Release);
    }).is_err(){COMBAT_RECONCILE_PENDING.store(false,Ordering::Release);}
}
#[cfg(test)]
#[test]
fn companion_context_death_and_result_are_bounded() {
    use serde_json::json;
    let now=1_000_000;
    assert!(!protect_combat_context(None,now));
    assert!(!protect_combat_context(Some(&json!({"rows":[{"own":true,"dead":false}]})),now));
    assert!(protect_combat_context(Some(&json!({"rows":[{"own":true,"dead":true}]})),now));
    assert!(!protect_combat_context(Some(&json!({"rows":[{"own":false,"dead":true}]})),now));
    assert!(protect_combat_context(Some(&json!({"idle":true,"outcome":"kill","last":now-1000})),now));
    assert!(!protect_combat_context(Some(&json!({"idle":true,"outcome":"kill","last":now-120000})),now));
    assert!(!protect_combat_context(Some(&json!({"dummy":true,"rows":[{"own":true,"dead":true}]})),now));
    assert!(!protect_combat_context(Some(&json!({"idle":true,"outcome":"kill","last":now+1})),now));
}
