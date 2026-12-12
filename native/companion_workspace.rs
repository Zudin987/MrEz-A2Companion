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
    "hidden-cube-radar", "event-timers", "performance-monitor", "dps-meter",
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

#[cfg(test)]
mod tests {
    use super::*;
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
