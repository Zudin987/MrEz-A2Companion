#[tauri::command]
pub(crate) fn companion_pve_stats(app:tauri::AppHandle,window:tauri::WebviewWindow)->Result<Value,String>{
    if window.label()!="settings"{return Err("Stat check is available in the trusted workspace only.".into())}
    let state=app.try_state::<AppState>().ok_or_else(||"Engine unavailable".to_string())?;
    let d=&state.data_storage;
    let actor=d.local_player_id();
    let name=d.local_character_name();
    let server=d.own_server();
    let profile=d.local_profile();
    let job=profile.class.map(|j|format!("{j:?}"));
    let sheet=d.own_stat_sheet();
    let whole=sheet.whole && actor.is_some() && name.is_some() && sheet.entity.map(|id|Some(i64::from(id))==actor).unwrap_or(true);
    let stats:std::collections::BTreeMap<u16,i32>=sheet.values.into_iter().filter(|(id,_)|matches!(*id,5|8|14|100|104|110|128|318|427|429|591)).collect();
    let genus=if whole{d.own_genus()}else{None};
    if d.local_player_id()!=actor || d.local_character_name()!=name || d.own_server()!=server{return Err("Character changed during stat read.".into())}
    Ok(serde_json::json!({"actor":actor,"name":name,"server":server,"whole":whole,"stats":stats,"genus":genus,"class":job,"level":profile.level,"map":d.companion_map_id()}))
}
