//! Companion's own system tray.
use tauri::Manager;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};

const ID: &str = "mrez-companion-tray";

pub fn present(app: &tauri::AppHandle) -> bool { app.tray_by_id(ID).is_some() }

fn menu(app: &tauri::AppHandle) -> tauri::Result<Menu<tauri::Wry>> {
    Menu::with_items(app, &[
        &MenuItem::with_id(app, "open", "Open Companion", true, None::<&str>)?,
        &PredefinedMenuItem::separator(app)?,
        &MenuItem::with_id(app, "quit", "Quit Companion immediately", true, None::<&str>)?,
    ])
}
fn open(app: &tauri::AppHandle) {
    let handle=app.clone();
    tauri::async_runtime::spawn(async move {
        if let Err(e)=crate::app::open_settings_window(handle).await {
            tracing::warn!("Could not open Companion: {e}");
        }
    });
}
pub fn spawn(app: &tauri::AppHandle) {
    if !crate::platform::window::tray_supported() { return; }
    let Some(icon)=app.default_window_icon().cloned() else { return; };
    let result=menu(app).and_then(|menu| TrayIconBuilder::with_id(ID)
        .icon(icon).tooltip("MrEz A2Companion").menu(&menu).show_menu_on_left_click(false)
        .on_menu_event(|app,event| match event.id().as_ref() {
            "open" => open(app),
            "quit" => crate::app::quit_app(app.clone()),
            _ => {}
        })
        .on_tray_icon_event(|tray,event| {
            if let TrayIconEvent::Click {button:MouseButton::Left,button_state:MouseButtonState::Up,..}=event {
                open(tray.app_handle());
            }
        }).build(app));
    if let Err(e)=result { tracing::warn!("Companion tray unavailable: {e}"); }
}
pub fn relabel(app: &tauri::AppHandle) {
    if let (Some(tray),Ok(menu))=(app.tray_by_id(ID),menu(app)) { let _=tray.set_menu(Some(menu)); }
}
