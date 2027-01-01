// Included in plugins/widgets.rs; only the trusted settings window can invoke these commands.
const PROFILE_WIDGETS: [(&str, &str); 29] = [
    ("dps-meter","meter"), ("boss-telegraph","callout"), ("boss-telegraph","bingo"),
    ("heal-alert","cooldowns"), ("heal-alert","buffs"), ("heal-alert","combos"), ("heal-alert","combo-1"), ("heal-alert","combo-2"), ("heal-alert","combo-3"), ("heal-alert","combo-4"), ("heal-alert","combo-5"), ("heal-alert","combo-6"), ("heal-alert","combo-7"), ("heal-alert","combo-8"), ("heal-alert","combo-9"), ("heal-alert","combo-10"), ("heal-alert","combo-11"), ("heal-alert","combo-12"), ("heal-alert","combo-13"), ("heal-alert","combo-14"), ("heal-alert","combo-15"), ("heal-alert","combo-16"), ("objective-tracker","tracked-objectives"),
    ("hidden-cube-radar","radar"), ("hidden-cube-radar","navigation"), ("event-timers","event-timers"), ("combat-pulse","floater"), ("combat-pulse","party-pulse"), ("cleric-helper","party"),
];
const PROFILE_PERFORMANCE: (&str,&str) = ("performance-monitor","performance");

fn profile_labels() -> impl Iterator<Item=String> {
    PROFILE_WIDGETS.into_iter().chain(std::iter::once(PROFILE_PERFORMANCE)).map(|(id,name)|label(id,name))
}
// Anchored game-relative overlays must not participate in manual group moves.
pub(crate) fn companion_group_editable(key:&str)->bool{
    if matches!(key,"pw_hidden-cube-radar_navigation"|"pw_combat-pulse_floater"){return false;}
    profile_labels().any(|label|label==key)
}
pub(crate) fn companion_recover_display_change(app:&tauri::AppHandle,key:&str){
    if crate::layout::editing()||!companion_group_editable(key){return;}
    let Some(w)=app.get_webview_window(key)else{return;};
    if !profile_visible(&w){return;}
    if let Ok(at)=w.outer_position(){let (x,y)=keep_on_screen(app,&w,(at.x,at.y));if (x,y)!=(at.x,at.y){let _=w.set_position(tauri::PhysicalPosition::new(x,y));}}
}
fn profile_guard(window: &tauri::WebviewWindow) -> Result<(),String> {
    if window.label() != "settings" { return Err("Open Companion Preferences first.".into()); }
    if !cfg!(target_os="windows") { return Err("Layout profiles are available on Windows.".into()); }
    if crate::layout::editing() { return Err("Finish arranging overlays before changing a profile.".into()); }
    Ok(())
}
#[derive(Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(deny_unknown_fields)]
pub struct CompanionProfilePosition {
    label: String,
    x: i32,
    y: i32,
    #[serde(default, skip_serializing_if="Option::is_none")]
    anchor: Option<ProfileAnchor>,
}

#[derive(Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(deny_unknown_fields)]
struct ProfileAnchor {
    monitor: String,
    x: u16,
    y: u16,
}

type WorkArea = (i32, i32, u32, u32);

fn offset_fraction(value: i32, origin: i32, screen_len: u32, overlay_len: u32) -> u16 {
    let slack = i64::from(screen_len.saturating_sub(overlay_len));
    if slack == 0 { return 0; }
    let offset = (i64::from(value) - i64::from(origin)).clamp(0, slack);
    ((offset * 10_000 + slack / 2) / slack) as u16
}

fn fit_on_display(point: (i32,i32), size: (u32,u32), area: WorkArea, anchor: Option<&ProfileAnchor>) -> (i32,i32) {
    let (sx,sy,sw,sh) = area;
    let (slack_x,slack_y) = (i64::from(sw.saturating_sub(size.0)),i64::from(sh.saturating_sub(size.1)));
    let (x,y) = if let Some(anchor) = anchor {
        (slack_x * i64::from(anchor.x) / 10_000, slack_y * i64::from(anchor.y) / 10_000)
    } else {
        ((i64::from(point.0)-i64::from(sx)).clamp(0,slack_x),(i64::from(point.1)-i64::from(sy)).clamp(0,slack_y))
    };
    ((i64::from(sx)+x) as i32,(i64::from(sy)+y) as i32)
}

fn preferred_display(point: (i32,i32), size: (u32,u32), displays: &[(String,WorkArea)], saved: Option<&ProfileAnchor>) -> Option<WorkArea> {
    let (cx,cy) = (i64::from(point.0)+i64::from(size.0)/2,i64::from(point.1)+i64::from(size.1)/2);
    displays.iter().min_by_key(|(name,(x,y,w,h))| {
        let (x,y) = (i64::from(*x),i64::from(*y));
        let dx=(x-cx).max(cx-(x+i64::from(*w))).max(0);
        let dy=(y-cy).max(cy-(y+i64::from(*h))).max(0);
        let other_monitor=saved.is_some_and(|anchor| !anchor.monitor.is_empty() && anchor.monitor!=*name);
        (other_monitor,dx+dy)
    }).map(|(_,area)|*area)
}

fn validate_profile_positions(rows: &[CompanionProfilePosition]) -> Result<(),String> {
    if rows.is_empty() || rows.len()>PROFILE_WIDGETS.len()+1 {return Err("Choose a profile with 1–28 overlay positions.".into());}
    let mut seen=std::collections::HashSet::new();
    let allowed: std::collections::HashSet<_>=profile_labels().collect();
    for row in rows {
        if !allowed.contains(&row.label)||!seen.insert(row.label.as_str())||!(-1000000..1000000).contains(&row.x)||!(-1000000..1000000).contains(&row.y)
            || row.anchor.as_ref().is_some_and(|a| a.x>10_000 || a.y>10_000 || a.monitor.len()>256) {return Err("Invalid or duplicate overlay position.".into());}
    }
    Ok(())
}
fn profile_native_visible(window:&tauri::WebviewWindow)->Option<bool>{
    #[cfg(target_os="windows")]
    {
        use windows::Win32::{Foundation::HWND,UI::WindowsAndMessaging::{IsWindowVisible,IsIconic}};
        let hwnd=HWND(window.hwnd().ok()?.0 as _);
        if hwnd.0.is_null(){return None;}
        return Some(unsafe{IsWindowVisible(hwnd).as_bool()&&!IsIconic(hwnd).as_bool()});
    }
    #[cfg(not(target_os="windows"))]
    {let _=window;None}
}
fn profile_visible(window:&tauri::WebviewWindow) -> bool {
    !is_closed(window.label()) && window.is_visible().unwrap_or(false) && !window.is_minimized().unwrap_or(false) && !crate::platform::window::is_hidden_in_place(window) && profile_native_visible(window)!=Some(false)
}
#[tauri::command]
pub fn companion_overlay_status(app:tauri::AppHandle,window:tauri::WebviewWindow)->Result<Value,String>{
    profile_guard(&window)?;
    const IDS:[&str;10]=["cleric-helper","dps-meter","boss-telegraph","heal-alert","objective-tracker","black-cloud-cards","hidden-cube-radar","event-timers","performance-monitor","combat-pulse"];
    let widgets=app.webview_windows();
    let mut result=Vec::new();
    for id in IDS {
        let prefix=format!("pw_{id}_");
        let mut open=0;let mut visible=0;let mut hidden=0;
        let mut meter_visible=false;
        let mut menu=false;let mut focus=false;let mut minimized=false;let mut outside=false;let mut mismatch=false;
        for (label,widget) in &widgets {
            if !label.starts_with(&prefix)||is_closed(label){continue;}
            open+=1;
            if let (Ok(visible),Ok(minimized),Some(native))=(widget.is_visible(),widget.is_minimized(),profile_native_visible(widget)){
                mismatch |= (visible&&!minimized)!=native;
            }
            if profile_visible(widget) {
                visible+=1;
                if label=="pw_dps-meter_meter" && matches!(widget.current_monitor(),Ok(Some(_))) {
                    meter_visible=true;
                }
                outside |= matches!(widget.current_monitor(), Ok(None));
            } else {
                hidden+=1;
                menu |= crate::game_menus::menu_hides(&app,label);
                focus |= crate::app::widget_needs_focus_hold(&app,label);
                minimized |= widget.is_minimized().unwrap_or(false);
            }
        }
        result.push(serde_json::json!({"id":id,"open":open,"visible":visible,"hidden":hidden,"meterVisible":meter_visible,
            "menu":menu,"combatMeter":id=="objective-tracker"&&crate::game_menus::combat_meter_visible(&app),"focus":focus,"minimized":minimized,"outside":outside,"visibilityMismatch":mismatch,
            "closed":crate::plugins::game_hides(&app,id),"locked":is_locked(&app,id)}));
    }
    Ok(serde_json::json!(result))
}
#[tauri::command]
pub fn companion_layout_snapshot(app:tauri::AppHandle,window:tauri::WebviewWindow)->Result<Vec<CompanionProfilePosition>,String>{
    profile_guard(&window)?;
    Ok(profile_labels().filter_map(|label|{
        let widget=app.get_webview_window(&label)?;
        if !profile_visible(&widget) {return None;}
        let pos=widget.outer_position().ok()?;
        let anchor = widget.current_monitor().ok().flatten().and_then(|monitor| {
            let size = widget.outer_size().ok()?;
            let work = monitor.work_area();
            Some(ProfileAnchor {
                monitor: monitor.name().cloned().unwrap_or_default(),
                x: offset_fraction(pos.x,work.position.x,work.size.width,size.width),
                y: offset_fraction(pos.y,work.position.y,work.size.height,size.height),
            })
        });
        Some(CompanionProfilePosition{label,x:pos.x,y:pos.y,anchor})
    }).collect())
}
#[tauri::command]
pub async fn companion_layout_apply(app:tauri::AppHandle,window:tauri::WebviewWindow,positions:Vec<CompanionProfilePosition>)->Result<Value,String>{
    profile_guard(&window)?;
    validate_profile_positions(&positions)?;
    tauri::async_runtime::spawn_blocking(move || apply_profiles(&app, &window, positions)).await.map_err(|err|err.to_string())?
}

fn apply_profiles(app: &tauri::AppHandle, window: &tauri::WebviewWindow, positions:Vec<CompanionProfilePosition>) -> Result<Value,String> {
    profile_guard(window)?;
    let _mutation = super::companion_workspace::mutation()?;
    let monitors=app.available_monitors().map_err(|err|err.to_string())?;
    let displays: Vec<_>=monitors.iter().map(|m| {
        let work=m.work_area();
        (m.name().cloned().unwrap_or_default(),(work.position.x,work.position.y,work.size.width,work.size.height))
    }).collect();
    if displays.is_empty(){return Err("No display work area is available.".into());}
    let state=app.try_state::<AppState>().ok_or("Engine not ready.")?;
    let mut moved=0;
    let mut skipped=Vec::new();
    let mut failed=Vec::new();
    let mut changed=Vec::new();
    let mut stored=Vec::new();
    for row in positions {
        let Some(widget)=app.get_webview_window(&row.label) else {skipped.push(row.label);continue};
        if !profile_visible(&widget){skipped.push(row.label);continue;}
        let (Ok(size),Ok(previous))=(widget.outer_size(),widget.outer_position()) else {failed.push(row.label);continue};
        let point=(row.x,row.y);
        let size=(size.width,size.height);
        let Some(area)=preferred_display(point,size,&displays,row.anchor.as_ref()) else {failed.push(row.label);continue;};
        let (x,y)=fit_on_display(point,size,area,row.anchor.as_ref());
        if (previous.x,previous.y)!=(x,y) {
            if widget.set_position(tauri::PhysicalPosition::new(x,y)).is_err(){failed.push(row.label);continue;}
            changed.push((widget,previous));
        }
        if let Some((id,name))=parse_label(&row.label){stored.push((place_key(&id,&name),format!("{x},{y}")));}
        moved+=1;
    }
    if !stored.is_empty() {
        let updates: Vec<_>=stored.iter().map(|(key,value)|(key.as_str(),value.clone())).collect();
        if let Err(error)=state.settings.set_batch_durable(&updates) {
            for (widget,previous) in changed {let _=widget.set_position(previous);}
            return Err(format!("Could not save overlay positions: {error}"));
        }
    }
    Ok(serde_json::json!({"moved":moved,"skipped":skipped.len(),"failed":failed.len(),"skippedLabels":skipped,"failedLabels":failed}))
}

#[tauri::command]
pub async fn companion_layout_recover(app:tauri::AppHandle,window:tauri::WebviewWindow,reviewed:Vec<CompanionProfilePosition>)->Result<Value,String>{
    profile_guard(&window)?;
    validate_profile_positions(&reviewed)?;
    let current=companion_layout_snapshot(app.clone(),window.clone())?;
    if current!=reviewed{return Err("Visible windows or positions changed. Review recovery again.".into());}
    let mut positions=reviewed;
    for position in &mut positions {position.anchor=None;}
    companion_layout_apply(app,window,positions).await
}

#[cfg(test)]
mod companion_profile_tests{
    use super::*;
    #[test]
    fn profile_scales_to_the_same_display_and_recovers_when_it_disappears() {
        let old=(-1920,0,1920,1080);
        let anchor=ProfileAnchor{monitor:"secondary".into(),x:offset_fraction(-200,old.0,old.2,200),y:10_000};
        let new=(-2560,0,2560,1440);
        let primary=(0,0,1920,1080);
        let size=(360,160);
        let displays=[("primary".into(),primary),("secondary".into(),new)];
        assert_eq!(preferred_display((-200,900),size,&displays,Some(&anchor)),Some(new));
        assert_eq!(fit_on_display((-200,900),size,new,Some(&anchor)),(-360,1280));
        assert_eq!(preferred_display((-200,900),size,&displays[..1],Some(&anchor)),Some(primary));
        assert_eq!(fit_on_display((-200,3000),size,primary,None),(0,920));
    }

    #[test]
    fn companion_repeated_monitor_changes_stay_visible(){
        for area in [(-2560,-1440,2560,1440),(0,0,1280,720),(1920,0,3840,2160)]{
            for size in [(360,160),(500,680),(720,250)]{
                for point in [(-10000,-9000),(0,0),(8000,6000)]{
                    let (x,y)=fit_on_display(point,size,area,None);
                    assert!(x>=area.0&&y>=area.1);
                    assert!(x+size.0 as i32<=area.0+area.2 as i32&&y+size.1 as i32<=area.1+area.3 as i32);
                }
            }
        }
    }

    #[test]
    fn profile_rejects_unknown_duplicate_and_out_of_range(){
        let p=CompanionProfilePosition{label:"pw_dps-meter_meter".into(),x:-1920,y:25,anchor:None};
        assert!(validate_profile_positions(&[p.clone()]).is_ok());
        assert!(validate_profile_positions(&[CompanionProfilePosition{label:"pw_hidden-cube-radar_navigation".into(),..p.clone()}]).is_ok());
        assert!(validate_profile_positions(&[p.clone(),p.clone()]).is_err());
        assert!(validate_profile_positions(&[CompanionProfilePosition{label:"pw_black-cloud-cards_cloud-card-1".into(),..p.clone()}]).is_err());
        assert!(validate_profile_positions(&[CompanionProfilePosition{x:1000000,..p}]).is_err());
        assert!(validate_profile_positions(&[]).is_err());
    }
}

