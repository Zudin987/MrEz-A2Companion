//! A workspace restore commits one settings snapshot before changing live assistants.
use super::{
    DISABLED_KEY, HIDE_CLOSED_KEY, HIDE_UNFOCUSED_KEY, SHOW_IN_MENUS_KEY, AppState, PluginsView,
    disabled, host, listed, sync_game_hiding, view,
};
use serde::Deserialize;
use std::sync::{Mutex, MutexGuard};
use tauri::Manager;

const IDS: &[&str] = &[
    "boss-telegraph", "heal-alert", "objective-tracker", "black-cloud-cards",
    "hidden-cube-radar", "event-timers", "performance-monitor", "dps-meter", "combat-pulse", "cleric-helper",
];

pub(super) fn mutation() -> Result<MutexGuard<'static, ()>, String> {
    static LOCK: Mutex<()> = Mutex::new(());
    LOCK.try_lock().map_err(|_| "Another workspace change is running. Try again.".into())
}

pub(super) fn known(id: &str) -> bool {
    IDS.contains(&id)
}

#[derive(Clone, Copy, Deserialize, PartialEq, Eq, PartialOrd, Ord)]
#[serde(rename_all = "camelCase")]
enum Control {
    Enabled,
    HideClosed,
    HideUnfocused,
    HideMenus,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Change {
    id: String,
    key: Control,
    previous: bool,
    value: bool,
}

impl Control {
    fn slot(self) -> usize {
        match self {
            Self::Enabled => 0,
            Self::HideClosed => 1,
            Self::HideUnfocused => 2,
            Self::HideMenus => 3,
        }
    }

    fn inverted(self) -> bool {
        matches!(self, Self::Enabled | Self::HideMenus)
    }
}

fn plan(changes: &[Change], lists: &mut [Vec<String>; 4], installed: &[&str]) -> Result<(), String> {
    if changes.is_empty() || changes.len() > IDS.len() * 4 {
        return Err("Invalid number of workspace changes.".into());
    }
    let mut seen = std::collections::BTreeSet::new();
    for change in changes {
        if !known(&change.id) || !installed.contains(&change.id.as_str())
            || !seen.insert((change.id.as_str(), change.key))
            || (change.id == "black-cloud-cards" && change.key == Control::HideMenus)
            || change.value == change.previous
        {
            return Err("Invalid, unavailable or duplicate assistant setting.".into());
        }
        let list = &mut lists[change.key.slot()];
        let previous = list.contains(&change.id) != change.key.inverted();
        if previous != change.previous {
            return Err("Workspace settings changed. Review the restore again.".into());
        }
        if change.value != change.key.inverted() {
            list.push(change.id.clone());
        } else {
            list.retain(|id| id != &change.id);
        }
    }
    Ok(())
}

#[tauri::command]
pub(crate) async fn companion_workspace_restore(
    app: tauri::AppHandle,
    window: tauri::WebviewWindow,
    changes: Vec<Change>,
) -> Result<PluginsView, String> {
    if window.label() != "settings" {
        return Err("Open Companion Preferences to restore settings.".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let _mutation = mutation()?;
        let host = host(&app)?;
        let state = app.try_state::<AppState>().ok_or("Engine is not ready.")?;
        let plugins = view(&app, &host).plugins;
        let installed: Vec<_> = plugins.iter().filter(|p| p.error.is_none()).map(|p| p.id.as_str()).collect();
        let keys = [DISABLED_KEY, HIDE_CLOSED_KEY, HIDE_UNFOCUSED_KEY, SHOW_IN_MENUS_KEY];
        let mut lists = [
            disabled(&app),
            listed(&app, HIDE_CLOSED_KEY),
            listed(&app, HIDE_UNFOCUSED_KEY),
            listed(&app, SHOW_IN_MENUS_KEY),
        ];
        plan(&changes, &mut lists, &installed)?;
        let updates = keys.into_iter().zip(lists.iter()).map(|(key, list)| {
            serde_json::to_string(list).map(|value| (key, value))
        }).collect::<Result<Vec<_>, _>>().map_err(|err| err.to_string())?;
        state.settings.set_batch_durable(&updates)
            .map_err(|err| format!("Could not save workspace. Previous settings retained. {err}"))?;

        for change in &changes {
            if change.key == Control::Enabled {
                host.set_off(&app, &change.id, !change.value);
                super::apply_companion_enabled(&app, &change.id, change.value);
            }
        }
        crate::app::sync_plugin_hotkeys(&app);
        sync_game_hiding(&app);
        crate::game_menus::apply(&app);
        Ok(view(&app, &host))
    }).await.map_err(|err| err.to_string())?
}

// Export only the same four switches the reviewed restore accepts. Neither
// filenames nor file contents come from the webview.
fn export_file(dir: &std::path::Path, rows: Vec<serde_json::Value>, stamp: u128) -> Result<String,String> {
    use std::io::Write;
    if rows.is_empty() { return Err("No installed assistants to back up.".into()); }
    let bytes = serde_json::to_vec_pretty(&serde_json::json!({
        "format": "mrez-workspace", "version": 1, "assistants": rows
    })).map_err(|e| e.to_string())?;
    let name = format!("MrEz-workspace-{stamp}.json");
    let path = dir.join(&name);
    let mut out = std::fs::OpenOptions::new().write(true).create_new(true)
        .open(&path).map_err(|e| format!("Cannot create a file in Downloads. {e}"))?;
    if let Err(e) = out.write_all(&bytes).and_then(|_| out.sync_all()) {
        drop(out);
        let _ = std::fs::remove_file(path);
        return Err(format!("Cannot finish saving the backup. {e}"));
    }
    Ok(name)
}

#[tauri::command]
pub(crate) async fn companion_workspace_export(app: tauri::AppHandle, window: tauri::WebviewWindow) -> Result<String,String> {
    if window.label() != "settings" { return Err("Open Companion Settings to export.".into()); }
    tauri::async_runtime::spawn_blocking(move || {
        let dir = app.path().download_dir().map_err(|e| e.to_string())?;
        let state = {
            let _mutation = mutation()?;
            let host = host(&app)?;
            view(&app, &host)
        };
        let rows = state.plugins.iter().filter(|p| p.error.is_none() && known(&p.id)).map(|p| {
            let mut item = serde_json::json!({
                "id": &p.id, "enabled": !state.disabled.contains(&p.id),
                "hideClosed": state.hide_closed.contains(&p.id),
                "hideUnfocused": state.hide_unfocused.contains(&p.id)
            });
            if p.id != "black-cloud-cards" {
                item["hideMenus"] = (!state.show_in_menus.contains(&p.id)).into();
            }
            item
        }).collect();
        let stamp = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH)
            .map_err(|e| e.to_string())?.as_millis();
        export_file(&dir, rows, stamp)
    }).await.map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn companion_backup_is_readable_and_never_overwrites() {
        let dir = std::env::temp_dir().join(format!("mrez-ux-{}-{}",std::process::id(),
            std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));
        std::fs::create_dir(&dir).unwrap();
        let row = serde_json::json!({"id":"dps-meter","enabled":true,"hideClosed":false,"hideUnfocused":true,"hideMenus":false});
        let file = export_file(&dir, vec![row.clone()], 1).unwrap();
        assert!(export_file(&dir, vec![serde_json::json!({})], 1).is_err());
        let raw = std::fs::read(dir.join(file)).unwrap();
        let backup: serde_json::Value = serde_json::from_slice(&raw).unwrap();
        assert_eq!(backup["assistants"][0], row);
        assert_eq!(backup["format"], "mrez-workspace");
        std::fs::remove_dir_all(dir).unwrap();
    }

    fn lists() -> [Vec<String>; 4] {
        [vec!["dps-meter".into()], vec![], vec![], vec!["black-cloud-cards".into()]]
    }

    #[test]
    fn companion_workspace_checks_reviewed_values_and_preserves_other_entries() {
        let changes = serde_json::from_str::<Vec<Change>>(r#"[
            {"id":"dps-meter","key":"enabled","previous":false,"value":true},
            {"id":"dps-meter","key":"hideMenus","previous":true,"value":false}
        ]"#).unwrap();
        let mut state = lists();
        plan(&changes, &mut state, IDS).unwrap();
        assert!(state[0].is_empty());
        assert_eq!(state[3], ["black-cloud-cards", "dps-meter"]);
        assert!(plan(&changes, &mut state, IDS).is_err());
    }

    #[test]
    fn companion_workspace_refuses_duplicate_and_automatic_shop_visibility() {
        let duplicates = serde_json::from_str::<Vec<Change>>(r#"[
            {"id":"dps-meter","key":"enabled","previous":false,"value":true},
            {"id":"dps-meter","key":"enabled","previous":true,"value":false}
        ]"#).unwrap();
        assert!(plan(&duplicates, &mut lists(), IDS).is_err());
        let shop = serde_json::from_str::<Vec<Change>>(r#"[
            {"id":"black-cloud-cards","key":"hideMenus","previous":false,"value":true}
        ]"#).unwrap();
        assert!(plan(&shop, &mut lists(), IDS).is_err());
    }
}

// The Settings window can opt the current Windows user into launching this
// installed executable. Never accept a command line or a file path from JS.
#[tauri::command]
pub(crate) async fn companion_launch_at_login(window:tauri::WebviewWindow, enabled:Option<bool>)->Result<bool,String>{
    if window.label()!="settings"{return Err("Open Companion Settings first.".into())}
    #[cfg(not(windows))]
    {let _=enabled;Err("Available on Windows only.".into())}
    #[cfg(windows)]
    tauri::async_runtime::spawn_blocking(move || {
        use std::os::windows::process::CommandExt;
        use std::process::Command;
        let system=std::env::var_os("SystemRoot").ok_or("Windows folder unavailable")?;
        let tool=std::path::PathBuf::from(system).join("System32").join("reg.exe");
        let key=r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run";
        let name="MrEz A2Companion";
        let run=|args:&[&str]|Command::new(&tool).args(args).creation_flags(0x08000000).output().map_err(|e|e.to_string());
        let current=run(&["query",key,"/v",name])?;
        if let Some(enable)=enabled {
            let result=if enable {
                let app=std::env::current_exe().map_err(|e|e.to_string())?;
                let path=app.to_str().ok_or("Unsupported application path")?;
                run(&["add",key,"/v",name,"/t","REG_SZ","/d",&format!("\"{path}\""),"/f"])?
            }else{
                if !current.status.success(){return Ok(false)}
                run(&["delete",key,"/v",name,"/f"])?
            };
            if !result.status.success(){return Err("Windows could not change this login preference.".to_owned())}
            Ok(enable)
        }else{Ok(current.status.success())}
    }).await.map_err(|e|e.to_string())?
}

#[tauri::command]
pub(crate) async fn companion_reset_defaults(app:tauri::AppHandle,window:tauri::WebviewWindow)->Result<(),String>{
    if window.label()!="settings"{return Err("Open Companion Settings first.".into())}
    let handle=app.clone();
    tauri::async_runtime::spawn_blocking(move ||{
        let _guard=mutation()?;
        let state=handle.try_state::<AppState>().ok_or("Engine is not ready.")?;
        if state.settings.get("companion.settingsRecovery.v1").is_some(){return Err("Resolve settings recovery before resetting.".to_string())}
        state.settings.set_batch_durable(&[("companion.resetPending","true".to_string())]).map_err(|e|e.to_string())
    }).await.map_err(|e|e.to_string())??;
    app.restart()
}
