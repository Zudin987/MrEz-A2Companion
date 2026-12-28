// Current packet ratings, not a simulated buff stack or an observed hit rate.
// Flat PvE Accuracy is added AFTER the general Accuracy multiplier. The
// packet sheet already contains active stat changes, so never add buff values
// or Precision/Freedom/Death multipliers again. Positional and skill-only crit
// and block penetration apply to specific hit checks, not the general rating.
fn companion_live_pve_ratings(whole:bool,entity:Option<i32>,actor:Option<i64>,stats:&std::collections::BTreeMap<u16,i32>)->Option<Value>{
    if !whole || actor.is_none() || entity.map(i64::from)!=actor{return None}
    let get=|id:u16|f64::from(*stats.get(&id).unwrap_or(&0));
    let weapon=get(318);let bonus=get(104);let pve=get(110);let crit=get(128);
    let af=1.0+get(427)/10000.0;let cf=1.0+get(429)/10000.0;
    let accuracy=(stats.contains_key(&318)||stats.contains_key(&104))
        .then_some((weapon+bonus)*af+pve).filter(|_|weapon>=0.0&&bonus>=0.0&&pve>=0.0&&af>0.0);
    let critical=stats.contains_key(&128).then_some(crit*cf).filter(|_|crit>=0.0&&cf>0.0);
    if accuracy.is_none()&&critical.is_none(){return None}
    Some(serde_json::json!({"accuracy":accuracy.map(f64::round),"critical":critical.map(f64::round)}))
}

#[cfg(test)]
mod live_pve_rating_tests{
    use super::*;
    #[test]
    fn combines_pve_accuracy_and_live_multipliers_without_double_counting(){
        let mut stats=std::collections::BTreeMap::from([(318,500),(104,450),(110,150),(128,1300),(427,1000),(429,1000),(591,100),(100,200),(5,123),(8,110),(14,108)]);
        let read=|s:&_|companion_live_pve_ratings(true,Some(7),Some(7),s).unwrap();
        assert_eq!(read(&stats),serde_json::json!({"accuracy":1195.0,"critical":1430.0}));
        stats.insert(104,550);stats.insert(128,1600);
        assert_eq!(read(&stats),serde_json::json!({"accuracy":1305.0,"critical":1760.0}));
        stats.insert(104,450);stats.insert(128,1300);
        assert_eq!(read(&stats),serde_json::json!({"accuracy":1195.0,"critical":1430.0}));
    }
    #[test]
    fn requires_complete_matching_sheet_and_rejects_invalid_values(){
        let mut stats=std::collections::BTreeMap::from([(318,500),(128,1000)]);
        assert!(companion_live_pve_ratings(false,Some(7),Some(7),&stats).is_none());
        assert!(companion_live_pve_ratings(true,Some(8),Some(7),&stats).is_none());
        assert!(companion_live_pve_ratings(true,None,Some(7),&stats).is_none());
        assert!(companion_live_pve_ratings(true,None,None,&stats).is_none());
        assert_eq!(companion_live_pve_ratings(true,Some(7),Some(7),&stats).unwrap(),serde_json::json!({"accuracy":500.0,"critical":1000.0}));
        stats.insert(427,-10000);stats.remove(&128);
        assert!(companion_live_pve_ratings(true,Some(7),Some(7),&stats).is_none());
    }
}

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
    let pets=if whole && d.companion_pet_identity_ready(){name.as_deref().and_then(|n|companion_pet_collection::snapshot(server,n))}else{None};
    if d.local_player_id()!=actor || d.local_character_name()!=name || d.own_server()!=server{return Err("Character changed during stat read.".into())}
    Ok(serde_json::json!({"actor":actor,"name":name,"server":server,"whole":whole,"stats":stats,"genus":genus,"pets":pets,"class":job,"level":profile.level,"map":d.companion_map_id()}))
}


// Read-only public profile import, only from an explicit workspace click.
static PVE_ARMORY_BUSY:std::sync::atomic::AtomicBool=std::sync::atomic::AtomicBool::new(false);
static PVE_ARMORY_LAST:std::sync::Mutex<Option<std::time::Instant>>=std::sync::Mutex::new(None);
struct PveArmoryGuard;
impl Drop for PveArmoryGuard{fn drop(&mut self){PVE_ARMORY_BUSY.store(false,std::sync::atomic::Ordering::Release);}}
fn pve_text(v:&Value)->Option<String>{match v{Value::String(s)=>Some(s.clone()),Value::Number(n)=>Some(n.to_string()),_=>None}}
fn pve_int(v:&Value)->Option<u32>{pve_text(v)?.parse().ok()}
fn pve_region(server:u16)->Option<&'static str>{if !(1100..1600).contains(&server)&&!(2100..2600).contains(&server){return None}match (server/100)%10{1=>Some("nae"),2=>Some("naw"),3=>Some("eu"),4=>Some("la"),5=>Some("as"),_=>None}}
async fn pve_json(client:&reqwest::Client,url:&str,q:&[(String,String)])->Result<Value,String>{
 let mut r=client.get(url).query(q).header("Accept","application/json").send().await.map_err(|_|"Official armory request failed.".to_string())?;
 if !r.status().is_success(){return Err(format!("Official armory HTTP {}.",r.status().as_u16()))}
 const LIMIT:usize=2*1024*1024;
 if r.content_length().is_some_and(|n|n>LIMIT as u64){return Err("Official armory response too large.".into())}
 let mut body=Vec::new();
 while let Some(chunk)=r.chunk().await.map_err(|_|"Official armory response interrupted.".to_string())?{if body.len().saturating_add(chunk.len())>LIMIT{return Err("Official armory response too large.".into())}body.extend_from_slice(&chunk);}
 serde_json::from_slice(&body).map_err(|_|"Unsupported official armory response.".into())
}
fn pve_rating_rows(v:&Value)->Value{
 let Some(rows)=v.as_array()else{return Value::Null};
 Value::Array(rows.iter().take(64).filter_map(|r|{
  let id=r["id"].as_str()?;if !matches!(id,"Accuracy"|"WeaponAccuracy"|"PvEAccuracy"|"Critical"){return None}
  let value=pve_text(&r["value"])?;if value.len()>24{return None}
  Some(serde_json::json!({"id":id,"value":value}))
 }).collect())
}
// Keep public profile effect text separate from direct equipment rolls.
fn pve_effect_lines(v:&Value)->Value{
 let Some(rows)=v.as_array()else{return Value::Null};
 Value::Array(rows.iter().take(128).filter_map(|r|{
  let line=r.as_str().or_else(||r["desc"].as_str())?;
  if line.len()>160 || line.trim().is_empty(){return None}
  Some(Value::String(line.to_string()))
 }).collect())
}
fn pve_profile_effects(info:&Value,gear:&Value)->Value{
 let title=&info["title"];
 let titles:Vec<Value>=title["titleList"].as_array().into_iter().flatten().take(32).filter_map(|t|{
  let name=t["name"].as_str().filter(|s|!s.is_empty()&&s.len()<=160)?;
  let category=t["equipCategory"].as_str().filter(|s|s.len()<=64);
  Some(serde_json::json!({"id":pve_int(&t["id"]),"name":name,"category":category,"owned":pve_int(&t["ownedCount"]),"total":pve_int(&t["totalCount"]),"equipped":pve_effect_lines(&t["equipStatList"]),"listedOwned":pve_effect_lines(&t["statList"])}))
 }).collect();
 let wing=&gear["petwing"]["wing"];
 let pet=&gear["petwing"]["pet"];
 let identity=|v:&Value|->Value{
  match (pve_int(&v["id"]),v["name"].as_str().filter(|s|!s.is_empty()&&s.len()<=160)){
   (Some(id),Some(name))=>serde_json::json!({"id":id,"name":name,"enchant":pve_int(&v["enchantLevel"]),"level":pve_int(&v["level"]),"equipped":pve_effect_lines(&v["equipStatList"])}),
   _=>Value::Null
  }
 };
 serde_json::json!({"titles":titles,"titleOwnedCount":pve_int(&title["ownedCount"]),"titleTotalCount":pve_int(&title["totalCount"]),"wing":identity(wing),"pet":identity(pet)})
}
#[tauri::command]
pub(crate) async fn companion_pve_armory(app:tauri::AppHandle,window:tauri::WebviewWindow)->Result<Value,String>{
 if window.label()!="settings"{return Err("Armory is available in the trusted workspace only.".into())}
 if PVE_ARMORY_BUSY.swap(true,std::sync::atomic::Ordering::AcqRel){return Err("An armory request is already running.".into())}
 let _guard=PveArmoryGuard;
 {
  let mut last=PVE_ARMORY_LAST.lock().unwrap_or_else(|p|p.into_inner());
  if last.as_ref().is_some_and(|at|at.elapsed()<std::time::Duration::from_secs(60)){return Err("Please allow 60 seconds between official armory refreshes.".into())}
  *last=Some(std::time::Instant::now());
 }
 let d=app.try_state::<AppState>().ok_or_else(||"Engine unavailable".to_string())?.data_storage.clone();
 let name=d.local_character_name().filter(|n|!n.trim().is_empty()&&n.chars().count()<=64).ok_or_else(||"Connect a character first.".to_string())?;
 let actor=d.local_player_id().ok_or_else(||"Connect a character first.".to_string())?;let server=d.own_server();
 let region=pve_region(server).ok_or_else(||"Unsupported or unknown Global server.".to_string())?;
 let current=||d.local_character_name().as_ref()==Some(&name)&&d.own_server()==server&&d.local_player_id()==Some(actor);
 let client=reqwest::Client::builder().timeout(std::time::Duration::from_secs(8)).redirect(reqwest::redirect::Policy::none()).user_agent("MrEz-A2Companion/armory (user-initiated stat check)").build().map_err(|_|"Official armory client unavailable.".to_string())?;
 let search=pve_json(&client,"https://api-search.plaync.com/aion2global/search/v2/character",&[("keyword".into(),name.clone()),("region".into(),region.into()),("localeInfo".into(),"en-US".into())]).await?;
 let list=search["list"].as_array().ok_or_else(||"Official search schema changed.".to_string())?;
 let mut hits=list.iter().filter(|v|pve_int(&v["serverId"])==Some(u32::from(server))&&v["name"].as_str().is_some_and(|n|n.replace("<strong>","").replace("</strong>","").trim().eq_ignore_ascii_case(name.trim())));
 let found=hits.next().ok_or_else(||"Exact character not found in the public armory.".to_string())?;
 if hits.next().is_some(){return Err("Ambiguous official character result.".into())}
 let id=found["characterId"].as_str().ok_or_else(||"Official character ID unavailable.".to_string())?.replace("%3D","=").replace("%3d","=");
 if id.is_empty()||id.len()>256||!id.bytes().all(|b|b.is_ascii_alphanumeric()||b"_-=".contains(&b)){return Err("Unsupported official character ID.".into())}
 let params=vec![("region".into(),region.into()),("lang".into(),"en-US".into()),("characterId".into(),id),("serverId".into(),server.to_string())];
 const ROOT:&str="https://aion2.plaync.com/api/character/";
 let info=pve_json(&client,&format!("{ROOT}info"),&params).await?;
 if !info["profile"]["characterName"].as_str().is_some_and(|n|n.eq_ignore_ascii_case(&name))||pve_int(&info["profile"]["serverId"])!=Some(u32::from(server)){return Err("Official profile identity could not be verified.".into())}
 tokio::time::sleep(std::time::Duration::from_secs(1)).await;
 let gear=pve_json(&client,&format!("{ROOT}equipment"),&params).await?;
 let slots=gear["equipment"]["equipmentList"].as_array().ok_or_else(||"Official equipment schema changed.".to_string())?;
 let deadline=std::time::Instant::now()+std::time::Duration::from_secs(65);
 let mut items=Vec::new();let mut seen=std::collections::BTreeSet::new();let mut blocked=false;
 for item in slots.iter().take(40){
  if !current(){return Err("Character changed during armory import.".into())}if std::time::Instant::now()>=deadline{break}
  let (Some(slot),Some(item_id),Some(enchant),Some(exceed))=(pve_int(&item["slotPos"]),pve_int(&item["id"]),pve_int(&item["enchantLevel"]),pve_int(&item["exceedLevel"]))else{continue};
  if !seen.insert(slot){continue}
  let mut q=params.clone();q.extend([("id".into(),item_id.to_string()),("slotPos".into(),slot.to_string()),("enchantLevel".into(),enchant.to_string()),("exceedLevel".into(),exceed.to_string())]);
  tokio::time::sleep(std::time::Duration::from_secs(1)).await;
  let detail=match pve_json(&client,&format!("{ROOT}equipment/item"),&q).await{Ok(v)=>v,Err(e)=>{if e.contains("HTTP 403")||e.contains("HTTP 429"){blocked=true;break}continue}};
  if pve_int(&detail["id"])!=Some(item_id){continue}
  items.push(serde_json::json!({"slot":slot,"id":item_id,"arcana":item["slotPosName"].as_str().is_some_and(|s|s.starts_with("Arcana")),"main":pve_rating_rows(&detail["mainStats"]),"soul":pve_rating_rows(&detail["subStats"]),"stones":pve_rating_rows(&detail["magicStoneStat"])}));
 }
 let mut boards=Vec::new();let board_list=info["daevanion"]["boardList"].as_array();
 if !blocked{if let Some(list)=board_list{
  let mut seen=std::collections::BTreeSet::new();
  for board in list.iter().take(12){
   if !current(){return Err("Character changed during armory import.".into())}if std::time::Instant::now()>=deadline{break}
   let Some(board_id)=pve_int(&board["id"])else{continue};if !seen.insert(board_id){continue}
   let mut q=params.clone();q.push(("boardId".into(),board_id.to_string()));tokio::time::sleep(std::time::Duration::from_secs(1)).await;
   let v=match pve_json(&client,&format!("{ROOT}daevanion/detail"),&q).await{Ok(v)=>v,Err(e)=>{if e.contains("HTTP 403")||e.contains("HTTP 429"){break}continue}};
   if let Some(list)=v["openStatEffectList"].as_array(){let lines:Vec<_>=list.iter().take(100).filter_map(|r|r["desc"].as_str()).filter(|s|s.len()<=160).collect();boards.push(serde_json::json!({"id":board_id,"lines":lines}));}
  }
 }}
 if !current(){return Err("Character changed during armory import.".into())}
 Ok(serde_json::json!({"name":name,"server":server,"actor":actor,"slotCount":slots.len(),"items":items,"boardCount":board_list.map(|l|l.len()),"boards":boards,"collections":pve_profile_effects(&info,&gear)}))
}
