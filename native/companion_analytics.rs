//! Explicit opt-in; only a random ID, version and enabled-assistant bitmask leave the device.
use crate::app::AppState;
use std::{sync::atomic::{AtomicBool,AtomicI64,Ordering},sync::Mutex,time::Duration};
use tauri::Manager;

const CONSENT:&str="companion.analytics.optIn.v1";
const NOTICE:&str="companion.analytics.notice.v1";
const ID:&str="companion.analytics.installation.v1";
const URL:&str="https://mrez-analytics.zudinonline.workers.dev/v1/report";
// Append only: bit positions are part of the v1 wire protocol.
const ASSISTANTS:[&str;10]=["boss-telegraph","heal-alert","objective-tracker","black-cloud-cards","hidden-cube-radar","event-timers","performance-monitor","dps-meter","combat-pulse","cleric-helper"];
static ENABLED:AtomicBool=AtomicBool::new(false);
static LAST_COMBAT:AtomicI64=AtomicI64::new(0);
static TASK:Mutex<Option<tokio::task::JoinHandle<()>>>=Mutex::new(None);

fn valid_id(id:&str)->bool{id.len()==32&&id.bytes().all(|b|b.is_ascii_digit()||(b'a'..=b'f').contains(&b))&&id.bytes().any(|b|b!=b'0')}
fn new_id()->Result<String,String>{
    let mut bytes=[0u8;16];
    getrandom::fill(&mut bytes).map_err(|_|"Secure random ID unavailable.".to_owned())?;
    Ok(bytes.iter().map(|b|format!("{b:02x}")).collect())
}
fn opted_in(state:&AppState)->bool{
    state.settings.get(CONSENT).as_deref()==Some("true")
        &&state.settings.get("companion.settingsRecovery.v1").is_none()
        &&state.settings.get("companion.resetPending").is_none()
        &&state.settings.get("companion.resetFailed").is_none()
}
// No new capture, packet parsing, allocations or locks. The existing decoded
// damage path supplies only a local timestamp while opted in.
pub(crate) fn note_damage(){
    if ENABLED.load(Ordering::Relaxed){LAST_COMBAT.store(crate::clock::now_ms(),Ordering::Relaxed);}
}
fn safe_to_report(state:&AppState)->bool{
    if !crate::platform::window_detector::find_aion2_window(){return true;}
    // When game is open, require known capture, known identity and a recent
    // quiet interval. Entire Abyss/raid maps defer even during phase downtime.
    let Some(map)=state.data_storage.companion_map_id() else{return false};
    let now=crate::clock::now_ms();
    let last=LAST_COMBAT.load(Ordering::Relaxed);
    let parsed=state.port_detector.last_parsed_at_ms();
    map>0 && !(20..=23).contains(&map) && map!=190 && map<600000
        &&state.data_storage.local_player_id().is_some()
        &&!state.capture_suspended.load(Ordering::Relaxed)
        &&state.port_detector.locked_port_now().is_some()
        &&parsed>0&&now>=parsed&&now-parsed<=30_000
        &&last>0&&now>=last&&now-last>=90_000
}
#[derive(serde::Serialize)]
struct Report<'a>{id:&'a str,version:&'a str,assistants:u16}
fn sync_task(app:tauri::AppHandle){
    let mut slot=TASK.lock().unwrap_or_else(|e|e.into_inner());
    let Some(state)=app.try_state::<AppState>() else{return};
    let id=state.settings.get(ID).filter(|x|valid_id(x));
    if !opted_in(&state)||id.is_none(){
        ENABLED.store(false,Ordering::Release);
        if let Some(task)=slot.take(){task.abort();}
        return;
    }
    if slot.as_ref().is_some_and(|t|!t.is_finished()){return;}
    let id=id.unwrap();
    LAST_COMBAT.store(crate::clock::now_ms(),Ordering::Relaxed);
    ENABLED.store(true,Ordering::Release);
    let handle=app.clone();
    *slot=Some(tokio::spawn(async move{
        // Stagger startup bursts; keep initial startup/update path independent.
        tokio::time::sleep(Duration::from_secs(15+u64::from(id.as_bytes()[0])%30)).await;
        loop {
            let Some(state)=handle.try_state::<AppState>() else{break};
            if !ENABLED.load(Ordering::Acquire)||!opted_in(&state){break;}
            if !safe_to_report(&state){
                tokio::time::sleep(Duration::from_secs(60)).await;
                continue;
            }
            let version=handle.package_info().version.to_string();
            let assistants=ASSISTANTS.iter().enumerate().fold(0u16,|mask,(i,name)|
                if crate::plugins::plugin_on(&handle,name){mask|(1<<i)}else{mask});
            if ENABLED.load(Ordering::Acquire)&&opted_in(&state)&&safe_to_report(&state){
                if let Ok(body)=serde_json::to_vec(&Report{id:&id,version:&version,assistants}){
                    if let Ok(client)=reqwest::Client::builder().connect_timeout(Duration::from_secs(3))
                        .timeout(Duration::from_secs(5)).redirect(reqwest::redirect::Policy::none()).build(){
                        // A fresh short-lived client avoids a persistent analytics socket.
                        // Do not read response bodies, retry failures or log IDs.
                        let _=client.post(URL).header("Content-Type","application/json").body(body).send().await;
                    }
                }
            }
            tokio::time::sleep(Duration::from_secs(3600)).await;
        }
    }));
}
pub(crate) fn start(app:tauri::AppHandle){
    // Called from Tauri setup; the Tokio runtime is entered in this task.
    tauri::async_runtime::spawn(async move{sync_task(app);});
}
#[derive(serde::Serialize)]
#[serde(rename_all="camelCase")]
pub(crate) struct AnalyticsConsentStatus {
    enabled:bool,
    has_preference:bool,
    notice_pending:bool,
}
fn consent_status(state:&AppState)->AnalyticsConsentStatus{
    let has_preference=matches!(state.settings.get(CONSENT).as_deref(),Some("true")|Some("false"));
    let blocked=state.settings.get("companion.settingsRecovery.v1").is_some()||
        state.settings.get("companion.resetPending").is_some()||state.settings.get("companion.resetFailed").is_some();
    AnalyticsConsentStatus{enabled:opted_in(state),has_preference,notice_pending:!blocked&&state.settings.get(NOTICE).as_deref()!=Some("true")}
}
#[tauri::command]
pub(crate) async fn companion_analytics_consent(app:tauri::AppHandle,window:tauri::WebviewWindow,enabled:Option<bool>,notice_ack:Option<bool>)->Result<AnalyticsConsentStatus,String>{
    if window.label()!="settings"{return Err("Open Companion Settings first.".into());}
    let Some(state)=app.try_state::<AppState>() else{return Err("Engine unavailable.".into())};
    if notice_ack==Some(true)&&enabled.is_some(){return Err("Dismissal cannot change usage sharing.".into());}
    if enabled.is_some()||notice_ack==Some(true){
        // Serialize consent mutations, including durable write and task change.
        static CHANGE:tokio::sync::Mutex<()>=tokio::sync::Mutex::const_new(());
        let _guard=CHANGE.lock().await;
        if enabled==Some(true) && (state.settings.get("companion.settingsRecovery.v1").is_some()||state.settings.get("companion.resetPending").is_some()||state.settings.get("companion.resetFailed").is_some()){
            return Err("Resolve settings recovery or reset first.".into());
        }
        let handle=app.clone();
        tauri::async_runtime::spawn_blocking(move||{
            let state=handle.try_state::<AppState>().ok_or("Engine unavailable.".to_owned())?;
            let mut updates=Vec::new();
            if let Some(enable)=enabled{
                updates.push((CONSENT,enable.to_string()));
                if enable && !state.settings.get(ID).is_some_and(|x|valid_id(&x)){updates.push((ID,new_id()?));}
            }
            if notice_ack==Some(true){updates.push((NOTICE,"true".into()));}
            state.settings.set_batch_durable(&updates).map_err(|_|"Could not save analytics preference.".to_owned())
        }).await.map_err(|_|"Could not save analytics preference.".to_owned())??;
        if enabled.is_some(){sync_task(app.clone());}
    }
    Ok(consent_status(&state))
}
#[cfg(test)]
mod tests{
    use super::*;
    #[test]fn companion_analytics_payload_only_three_fields(){
        let id=new_id().unwrap();assert!(valid_id(&id));assert_ne!(id,new_id().unwrap());
        let v=serde_json::to_value(Report{id:&id,version:"1.16.0",assistants:513}).unwrap();
        assert_eq!(v.as_object().unwrap().len(),3);assert_eq!(v["id"],id);assert_eq!(v["assistants"],513);
    }
}
