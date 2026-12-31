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
    // A recent clear, wipe or own death also protects the result when the
    // cursor-derived menu signal cannot identify voting/resurrection directly.
    let recent = v["last"].as_i64().is_some_and(|last| now >= last && now-last < 120_000);
    recent && (dead || matches!(v["outcome"].as_str(), Some("kill" | "wipe")))
}
pub(crate) fn note_combat(view: Option<&serde_json::Value>) {
    let now=std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH)
        .map(|d|d.as_millis().min(i64::MAX as u128) as i64).unwrap_or(0);
    COMBAT_PROTECTED.store(protect_combat_context(view,now),Ordering::Relaxed);
}
// The existing validated Dice Roll decoder provides positive evidence of
// a pending vote. A generic cursor/menu event alone is not that evidence.
// Keep only bounded active roll IDs; no polling, item/player data or history.
#[derive(Default)]
struct LootVotes { pending: Vec<(String,i64)> }
impl LootVotes {
    fn active(&mut self,now:i64)->bool {
        self.pending.retain(|(_,until)|*until>now);
        !self.pending.is_empty()
    }
    fn note(&mut self,roll:&crate::capture::loot_rolls::LootRoll,now:i64){
        use crate::capture::loot_rolls::LootRoll;
        self.active(now);
        match roll {
            LootRoll::Open{roll_id,ends_at,..} if *ends_at>now && *ends_at<=now.saturating_add(60_000) => {
                if !self.pending.iter().any(|(id,_)|id==roll_id) && self.pending.len()<32 {
                    self.pending.push((roll_id.clone(),*ends_at));
                }
            }
            LootRoll::Mine{roll_id,..}|LootRoll::Won{roll_id,..} => self.pending.retain(|(id,_)|id!=roll_id),
            _=>{}
        }
    }
}
static LOOT_VOTES:std::sync::OnceLock<std::sync::Mutex<LootVotes>>=std::sync::OnceLock::new();
pub(crate) fn note_loot_vote(roll:&crate::capture::loot_rolls::LootRoll,now:i64){
    LOOT_VOTES.get_or_init(Default::default).lock().unwrap_or_else(|e|e.into_inner()).note(roll,now);
}
pub(crate) fn clear_loot_votes(){
    if let Some(v)=LOOT_VOTES.get(){v.lock().unwrap_or_else(|e|e.into_inner()).pending.clear();}
}
fn loot_voting_active()->bool{
    LOOT_VOTES.get().is_some_and(|v|v.lock().unwrap_or_else(|e|e.into_inner()).active(crate::clock::now_ms()))
}
// Combat context is an exception to ordinary menu hiding, not to manual hiding,
// focus/game visibility or the integrated boss card ownership rules.
fn combat_menu_hides(menu:bool, show_in_menus:bool, protected:bool, voting:bool)->bool {
    menu && !show_in_menus && !protected && !voting
}
// Share the exception with the display/standby policy on the existing meter
// heartbeat. Bind generic menu protection to this exact encounter.
pub(crate) fn combat_visibility(view:Option<&serde_json::Value>)->serde_json::Value {
    let protected=if menu_open() && COMBAT_PROTECTED.load(Ordering::Relaxed) {
        view.and_then(|v|v["id"].as_str())
    } else {None};
    serde_json::json!({"lootVoting":loot_voting_active(),"protectedEncounter":protected})
}
#[cfg(test)]
#[test]
fn companion_combat_menu_keeps_votes_and_death_visible(){
    assert!(combat_menu_hides(true,false,false,false));
    assert!(!combat_menu_hides(true,false,false,true));
    assert!(!combat_menu_hides(true,false,true,false));
    assert!(!combat_menu_hides(true,false,true,true));
    assert!(!combat_menu_hides(false,false,false,false));
    assert!(!combat_menu_hides(true,true,false,false));
}

#[cfg(test)]
#[test]
fn companion_loot_vote_is_bounded_and_resolves_by_id(){
    use crate::capture::loot_rolls::{LootRoll,Player};
    let mut v=LootVotes::default();
    let open=|id:&str|LootRoll::Open{roll_id:id.into(),item_id:1,count:1,ends_at:35_000};
    v.note(&open("one"),1000);v.note(&open("two"),1000);v.note(&open("one"),1000);
    assert_eq!(v.pending.len(),2);
    assert!(!combat_menu_hides(true,false,false,v.active(1000)));
    v.note(&LootRoll::Mine{roll_id:"one".into(),roll:10},2000);assert!(v.active(2000));
    v.note(&LootRoll::Won{roll_id:"two".into(),item_id:1,player:Player{server_id:1000,name:"Player".into()}},3000);
    assert!(!v.active(3000));
    assert!(combat_menu_hides(true,false,false,v.active(3000)));
    v.note(&open("three"),4000);assert!(!v.active(35_000));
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
            | ((combat_meter_visible(&handle) as u8)<<1)
            | ((loot_voting_active() as u8)<<2);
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
    assert!(protect_combat_context(Some(&json!({"idle":true,"rows":[{"own":true,"dead":true}],"last":now-1000})),now));
    assert!(!protect_combat_context(Some(&json!({"rows":[{"own":true,"dead":false}],"last":now-1000})),now));
    assert!(protect_combat_context(Some(&json!({"idle":true,"outcome":"wipe","last":now-1000})),now));
    assert!(!protect_combat_context(Some(&json!({"idle":true,"outcome":"kill","last":now-120000})),now));
    assert!(!protect_combat_context(Some(&json!({"dummy":true,"rows":[{"own":true,"dead":true}]})),now));
    assert!(!protect_combat_context(Some(&json!({"idle":true,"outcome":"kill","last":now+1})),now));
}
