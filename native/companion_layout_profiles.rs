// Included in plugins/widgets.rs; only the trusted settings window can invoke these commands.
const PROFILE_WIDGETS: [(&str, &str); 8] = [
    ("dps-meter","meter"), ("boss-telegraph","callout"), ("boss-telegraph","bingo"),
    ("heal-alert","cooldowns"), ("heal-alert","buffs"), ("objective-tracker","tracked-objectives"),
    ("hidden-cube-radar","radar"), ("event-timers","event-timers"),
];
const PROFILE_PERFORMANCE: (&str,&str) = ("performance-monitor","performance");

fn profile_labels() -> impl Iterator<Item=String> {
    PROFILE_WIDGETS.into_iter().chain(std::iter::once(PROFILE_PERFORMANCE)).map(|(id,name)|label(id,name))
}
fn profile_guard(window: &tauri::WebviewWindow) -> Result<(),String> {
    if window.label() != "settings" { return Err("Open Companion Preferences first.".into()); }
    if !cfg!(target_os="windows") { return Err("Layout profiles are available on Windows.".into()); }
    if crate::layout::editing() { return Err("Finish arranging overlays before changing a profile.".into()); }
    Ok(())
}
#[derive(Clone, serde::Serialize, serde::Deserialize)]
#[serde(deny_unknown_fields)]
pub struct CompanionProfilePosition { label: String, x: i32, y: i32 }

fn validate_profile_positions(rows: &[CompanionProfilePosition]) -> Result<(),String> {
    if rows.is_empty() || rows.len()>9 {return Err("Choose a profile with 1–9 overlay positions.".into());}
    let mut seen=std::collections::HashSet::new();
    let allowed: std::collections::HashSet<_>=profile_labels().collect();
    for row in rows {
        if !allowed.contains(&row.label)||!seen.insert(row.label.as_str())||!(-1000000..1000000).contains(&row.x)||!(-1000000..1000000).contains(&row.y) {return Err("Invalid or duplicate overlay position.".into());}
    }
    Ok(())
}
fn profile_visible(window:&tauri::WebviewWindow) -> bool {
    !is_closed(window.label()) && window.is_visible().unwrap_or(false) && !window.is_minimized().unwrap_or(false) && !crate::platform::window::is_hidden_in_place(window)
}
#[tauri::command]
pub fn companion_layout_snapshot(app:tauri::AppHandle,window:tauri::WebviewWindow)->Result<Vec<CompanionProfilePosition>,String>{
    profile_guard(&window)?;
    Ok(profile_labels().filter_map(|label|{
        let widget=app.get_webview_window(&label)?;
        if !profile_visible(&widget) {return None;}
        let pos=widget.outer_position().ok()?;
        Some(CompanionProfilePosition{label,x:pos.x,y:pos.y})
    }).collect())
}
#[tauri::command]
pub fn companion_layout_apply(app:tauri::AppHandle,window:tauri::WebviewWindow,positions:Vec<CompanionProfilePosition>)->Result<Value,String>{
    profile_guard(&window)?;
    validate_profile_positions(&positions)?;
    let monitors=screens(&app);
    if monitors.is_empty(){return Err("No display work area is available.".into());}
    let state=app.try_state::<AppState>().ok_or("Engine not ready.")?;
    let (mut moved,mut skipped,mut failed)=(0,0,0);
    for row in positions {
        let Some(widget)=app.get_webview_window(&row.label) else {skipped+=1;continue};
        if !profile_visible(&widget){skipped+=1;continue;}
        let Ok(size)=widget.outer_size() else {failed+=1;continue};
        let (x,y)=on_screen((row.x,row.y,size.width as i32,size.height as i32),&monitors);
        if widget.set_position(tauri::PhysicalPosition::new(x,y)).is_err(){failed+=1;continue;}
        if let Some((id,name))=parse_label(&row.label){state.settings.set(&place_key(&id,&name),&format!("{x},{y}"));}
        moved+=1;
    }
    Ok(serde_json::json!({"moved":moved,"skipped":skipped,"failed":failed}))
}
#[tauri::command]
pub fn companion_layout_recover(app:tauri::AppHandle,window:tauri::WebviewWindow)->Result<Value,String>{
    let positions=companion_layout_snapshot(app.clone(),window.clone())?;
    if positions.is_empty(){return Ok(serde_json::json!({"moved":0,"skipped":0,"failed":0}));}
    companion_layout_apply(app,window,positions)
}

#[cfg(test)]
mod companion_profile_tests{
    use super::*;
    #[test]
    fn profile_rejects_unknown_duplicate_and_out_of_range(){
        let p=CompanionProfilePosition{label:"pw_dps-meter_meter".into(),x:-1920,y:25};
        assert!(validate_profile_positions(&[p.clone()]).is_ok());
        assert!(validate_profile_positions(&[p.clone(),p.clone()]).is_err());
        assert!(validate_profile_positions(&[CompanionProfilePosition{label:"pw_black-cloud-cards_cloud-card-1".into(),..p.clone()}]).is_err());
        assert!(validate_profile_positions(&[CompanionProfilePosition{x:1000000,..p}]).is_err());
        assert!(validate_profile_positions(&[]).is_err());
    }
}
