//! Public release updater. No GitHub credentials required.
//! Signed release manifest is the trust root for asset digests. Older builds retain the legacy API path.
use std::{path::PathBuf,sync::{Mutex,OnceLock},time::{Duration,Instant}};
use serde::{Deserialize,Serialize};
use sha2::{Digest,Sha256};
use tauri::{Manager,Emitter};
use crate::app::AppState;

const MANIFEST_URL:&str="https://zudin987.github.io/MrEz-A2Companion/latest-v1.json";
const UPDATE_PUBLIC_KEY_HEX:&str="0c4d4a418ba5fd6d9813959f3e2f7acdf267198042315afa151e174fe1edbe09";
const UPDATE_REPOSITORY:&str="Zudin987/MrEz-A2Companion";
const ASSET:&str="MrEz-A2Companion-x64-setup.exe";
const MANUAL_ASSET:&str="MrEz-A2Companion-x64-unsigned-manual-setup.exe";
const UNSIGNED_ASSET:&str="MrEz-A2Companion-x64-unsigned-opt-in-setup.exe";
const UNSIGNED_OPT_IN:&str="companion.update.unsignedOptIn.v1";
const MAX:u64=128*1024*1024;
const REMINDER:&str="companion.update.reminder.v1";
const AUTO:&str="companion.update.auto";
const CACHE:&str="companion.update.cache.signed.v1";
const LAST_ATTEMPT:&str="companion.update.lastCheckAttempt.signed.v1";
const RATE_LIMIT:&str="companion.update.rateLimitUntil.signed.v1";
const ATTEMPT:&str="companion.update.attempt";
#[derive(Clone,Debug,Serialize)]
#[serde(rename_all="camelCase")]
struct Status { notes:Vec<UpdateNote>, release_date:Option<String>, prompt:bool, phase:String, message:String, available:Option<String>, installed_update:Option<String>, connected:bool, auto:bool, game_open:bool, unsigned_installation:bool, unsigned_opt_in:bool, unsigned_update:bool, installable:bool }
impl Default for Status {
    fn default()->Self {Self{notes:vec![],release_date:None,prompt:false,phase:"idle".into(),message:"Checking public releases…".into(),available:None,installed_update:None,connected:true,auto:false,game_open:false,unsigned_installation:false,unsigned_opt_in:false,unsigned_update:false,installable:false}}
}
#[derive(Clone,Debug,Serialize,Deserialize)]
struct UpdateNote {#[serde(rename="where")] where_:String,change:String}
#[derive(Deserialize)]
struct Release {repository:String,tag_name:String,draft:bool,prerelease:bool,assets:Vec<Asset>,#[serde(default)] notes:Vec<UpdateNote>,#[serde(default)] release_date:Option<String>}
#[derive(Deserialize)]
struct SignedEnvelope {schema:u32,payload:String,signature:String}
#[derive(Deserialize)]
struct Asset {id:u64,name:String,size:u64,digest:Option<String>,state:String}
#[derive(Clone,Copy,Debug,PartialEq,Eq,Serialize,Deserialize)]
enum UpdateKind { Signed, Unsigned }
impl UpdateKind {fn asset(self)->&'static str{match self{Self::Signed=>ASSET,Self::Unsigned=>UNSIGNED_ASSET}}}
#[derive(Clone,Debug,PartialEq,Eq,Serialize,Deserialize)]
struct Candidate {version:String,id:u64,size:u64,digest:String,kind:UpdateKind}
#[derive(Clone,Debug,PartialEq,Eq)]
enum Publisher { Signed(String), Unsigned, Invalid }
fn publisher_allowed(installed:&Publisher,update:&Publisher,kind:UpdateKind,consent:bool)->bool{
 match (installed,update,kind){
  (Publisher::Signed(a),Publisher::Signed(b),UpdateKind::Signed)=>!a.is_empty()&&a.eq_ignore_ascii_case(b),
  (Publisher::Unsigned,Publisher::Unsigned,UpdateKind::Unsigned)=>consent,
  _=>false
 }
}
// An untrusted, malformed or damaged signature is NOT equivalent to no signature.
// Require the Windows no-signature result AND an empty PE certificate directory.
fn pe_has_no_certificate(mut input:impl std::io::Read+std::io::Seek)->std::io::Result<bool>{
 use std::io::SeekFrom;
 let mut dos=[0u8;64];input.seek(SeekFrom::Start(0))?;input.read_exact(&mut dos)?;
 if &dos[..2]!=b"MZ"{return Ok(false)}
 let offset=u32::from_le_bytes(dos[60..64].try_into().unwrap()) as u64;
 if !(64..=1024*1024).contains(&offset){return Ok(false)}
 input.seek(SeekFrom::Start(offset))?;
 let mut coff=[0u8;24];input.read_exact(&mut coff)?;
 if &coff[..4]!=b"PE\0\0"{return Ok(false)}
 let size=u16::from_le_bytes(coff[20..22].try_into().unwrap()) as usize;
 if !(136..=4096).contains(&size){return Ok(false)}
 let mut optional=vec![0u8;size];input.read_exact(&mut optional)?;
 let magic=u16::from_le_bytes(optional[..2].try_into().unwrap());
 let (count,security)=match magic{0x10b=>(92,128),0x20b=>(108,144),_=>return Ok(false)};
 if size<security+8{return Ok(false)}
 let directories=u32::from_le_bytes(optional[count..count+4].try_into().unwrap());
 Ok(directories>=5&&optional[security..security+8].iter().all(|b|*b==0))
}
#[cfg(windows)]
fn classify_publisher(path:&std::path::Path,file:&std::fs::File)->Publisher{
 match crate::platform::pcap::authenticode_signer(path,file){
  Ok(name) if !name.is_empty()=>Publisher::Signed(name),
  Err(error) if error=="the installer's signature is not trusted (0x800b0100)"&&pe_has_no_certificate(file).unwrap_or(false)=>Publisher::Unsigned,
  _=>Publisher::Invalid
 }
}
fn current_publisher()->Publisher{
 #[cfg(windows)]
 {
  let Ok(path)=std::env::current_exe() else{return Publisher::Invalid};
  let Ok(file)=std::fs::File::open(&path) else{return Publisher::Invalid};
  classify_publisher(&path,&file)
 }
 #[cfg(not(windows))]
 {Publisher::Invalid}
}
fn installed_publisher()->&'static Publisher{
 static PUBLISHER:OnceLock<Publisher>=OnceLock::new();
 PUBLISHER.get_or_init(current_publisher)
}
fn unsigned_opt_in(app:&tauri::AppHandle)->bool{
 app.try_state::<AppState>().map_or(false,|s|s.settings.get(UNSIGNED_OPT_IN).as_deref()!=Some("false"))
}
const UNSIGNED_CONSENT:&str="Unsigned updates are disabled in Settings. Enable them there or download manually.";
fn consent_allowed(kind:UpdateKind,opt_in:bool)->bool{kind==UpdateKind::Signed||opt_in}
enum Latest { Current, NewerInstalled, ManualOnly(String), Available(Candidate) }
struct State {status:Status, candidate:Option<Candidate>, last_check:Option<Instant>, busy:bool}
static STATE:OnceLock<Mutex<State>>=OnceLock::new();
fn state()->&'static Mutex<State>{STATE.get_or_init(||Mutex::new(State{status:Status::default(),candidate:None,last_check:None,busy:false}))}
fn lock()->std::sync::MutexGuard<'static,State>{state().lock().unwrap_or_else(|p|p.into_inner())}

fn unix_now()->u64 {std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_secs()}
#[derive(Serialize,Deserialize)]
struct UpdateCache { #[serde(default)] notes:Vec<UpdateNote>, #[serde(default)] release_date:Option<String>, checked:u64, installed:String, available:Option<String>, candidate:Option<Candidate>, phase:String, message:String }
fn save_cache(app:&tauri::AppHandle){
 let cache={let s=lock();UpdateCache{notes:s.status.notes.clone(),release_date:s.status.release_date.clone(),checked:unix_now(),installed:app.package_info().version.to_string(),available:s.status.available.clone(),candidate:s.candidate.clone(),phase:s.status.phase.clone(),message:s.status.message.clone()}};
 if let Some(state)=app.try_state::<AppState>(){if let Ok(raw)=serde_json::to_string(&cache){state.settings.set(CACHE,&raw);let _=state.settings.flush();}}
}
fn restore_cache(app:&tauri::AppHandle){
 let Some(state)=app.try_state::<AppState>() else{return};
 let Some(raw)=state.settings.get(CACHE) else{return};
 let Ok(c)=serde_json::from_str::<UpdateCache>(&raw) else{return};
 let now=unix_now();
 if c.installed!=app.package_info().version.to_string()||c.checked>now||now-c.checked>24*3600||!matches!(c.phase.as_str(),"available"|"manual"|"current"|"unpublished"){return}
 let mut s=lock();
 s.last_check=Instant::now().checked_sub(Duration::from_secs(now-c.checked));
 s.status.notes=c.notes;s.status.release_date=c.release_date;s.status.available=c.available;s.candidate=c.candidate;s.status.phase=c.phase;s.status.message=c.message;
}
// The installer launch is not proof of success; the restarted binary must match the saved target.
fn completed_attempt(installed:&str,attempt:&str)->bool{
 version(installed).is_some_and(|v|version(attempt)==Some(v))
}
fn restore_install_confirmation(app:&tauri::AppHandle){
 let installed=app.package_info().version.to_string();
 let Some(attempt)=app.try_state::<AppState>().and_then(|s|s.settings.get(ATTEMPT)) else{return};
 if !completed_attempt(&installed,&attempt){return;}
 let mut s=lock();s.status.installed_update=Some(installed.clone());
 if s.status.phase=="idle"{s.status.phase="updated".into();s.status.message=format!("Successfully updated to v{installed}.");}
}
fn restore_attempt(app:&tauri::AppHandle){
 let Some(last)=app.try_state::<AppState>().and_then(|s|s.settings.get(LAST_ATTEMPT)).and_then(|v|v.parse::<u64>().ok()) else{return};
 let now=unix_now();if last>now||now-last>=900{return}
 let Some(at)=Instant::now().checked_sub(Duration::from_secs(now-last)) else{return};
 let mut s=lock();
 if s.last_check.is_none_or(|old|at.saturating_duration_since(old)>=Duration::from_secs(1)){s.last_check=Some(at);if s.status.phase!="updated"{s.status.phase="error".into();s.status.message="Waiting before the next update check.".into();}}
}
fn rate_until(app:&tauri::AppHandle)->u64{
 app.try_state::<AppState>().and_then(|s|s.settings.get(RATE_LIMIT)).and_then(|v|v.parse::<u64>().ok()).unwrap_or(0)
}
fn rate_limited(app:&tauri::AppHandle)->bool{rate_until(app)>unix_now()}
fn record_rate_limit(app:&tauri::AppHandle,headers:&reqwest::header::HeaderMap){
 let now=unix_now();
 let retry=headers.get("retry-after").and_then(|v|v.to_str().ok()).and_then(|v|v.parse::<u64>().ok()).map(|s|now.saturating_add(s)).unwrap_or(0);
 let reset=headers.get("x-ratelimit-reset").and_then(|v|v.to_str().ok()).and_then(|v|v.parse::<u64>().ok()).unwrap_or(0);
 let until=retry.max(reset).max(now+900);
 if let Some(s)=app.try_state::<AppState>(){s.settings.set(RATE_LIMIT,&until.to_string());let _=s.settings.flush();}
}
pub fn notify_meter(app:&tauri::AppHandle){
 let data={let s=lock();serde_json::json!({"phase":s.status.phase,"available":s.status.available})};
 let _=app.emit_to("settings","companion-update-status",());
 let _=app.emit_to("pw_dps-meter_meter","plugin-event",serde_json::json!({"plugin":"dps-meter","event":"widget","data":{"companionUpdate":data}}));
}

struct Busy;
impl Busy {
 fn claim()->Result<Self,String>{let mut s=lock();if s.busy{return Err("An update operation is already running.".into())}s.busy=true;Ok(Self)}
}
impl Drop for Busy {fn drop(&mut self){lock().busy=false;}}
fn version(s:&str)->Option<[u32;3]>{
 let s=s.strip_prefix('v').unwrap_or(s);
 let mut p=s.split('.');
 let mut out=[0;3];
 for n in &mut out{let v=p.next()?;if v.is_empty()||!v.bytes().all(|b|b.is_ascii_digit())||(v.len()>1&&v.starts_with('0')){return None}*n=v.parse().ok()?;}
 if p.next().is_some(){None}else{Some(out)}
}
#[cfg(test)]
#[test]
fn companion_update_restart_confirmation(){
 assert!(completed_attempt("1.16.3","1.16.3"));assert!(!completed_attempt("1.16.2","1.16.3"));assert!(!completed_attempt("1.16.4","1.16.3"));assert!(!completed_attempt("invalid","invalid"));
}
fn release_version(tag:&str)->Option<[u32;3]>{
 let v=version(tag.strip_prefix('v')?)?;
 if tag!=format!("v{}.{}.{}",v[0],v[1],v[2]){return None}
 Some(v)
}
fn credential(app:&tauri::AppHandle)->Result<PathBuf,String>{
 Ok(app.try_state::<AppState>().ok_or("Application is not ready.")?.app_data_dir.join("companion-update.credential"))
}
fn auto(app:&tauri::AppHandle)->bool {
 app.try_state::<AppState>().and_then(|s|s.settings.get(AUTO)).as_deref()==Some("true")
}
fn game_open() -> bool {
 crate::platform::window_detector::find_aion2_window()
}
const WAIT_FOR_GAME: &str = "Automatic installation waits until AION 2 closes. You can install manually now.";
const AUTO_DISABLED: &str = "Automatic installation is off. Select Install update when ready.";

fn launch_allowed(game_open: bool, automatic: bool, auto_enabled: bool) -> bool {
 !automatic || (auto_enabled && !game_open)
}

fn set_attempt(settings: &crate::config::settings::Settings, version: Option<&str>) {
 if let Some(version)=version {settings.set(ATTEMPT,version);}
 else {settings.remove(ATTEMPT);}
}
fn message(phase:&str,text:impl Into<String>){
 let text=text.into();
 if phase=="error"{tracing::warn!(target:"companion_updater","{text}");}else{tracing::info!(target:"companion_updater","{phase}: {text}");}
 let mut s=lock();s.status.phase=phase.into();s.status.message=text;
}
#[derive(Serialize,Deserialize)]
struct Reminder {version:String, until:Option<u64>}
fn reminder_due_at(saved:Option<Reminder>,v:&str,now:u64)->bool{
 saved.is_none_or(|r|r.version!=v||r.until.is_some_and(|t|t<=now))
}
fn reminder_due(app:&tauri::AppHandle,v:&str)->bool{
 let saved=app.try_state::<AppState>().and_then(|s|s.settings.get(REMINDER)).and_then(|raw|serde_json::from_str::<Reminder>(&raw).ok());
 reminder_due_at(saved,v,unix_now())
}
fn snapshot(app:&tauri::AppHandle)->Status{
 let (mut s,unsigned_update,installable)={let state=lock();(state.status.clone(),state.candidate.as_ref().is_some_and(|c|c.kind==UpdateKind::Unsigned),state.candidate.is_some())};
 s.installable=installable;
 s.auto=auto(app);
 s.game_open=s.available.is_some() && game_open();
 s.unsigned_installation=matches!(installed_publisher(),Publisher::Unsigned);
 s.unsigned_opt_in=unsigned_opt_in(app)&&s.unsigned_installation;
 s.unsigned_update=unsigned_update;
 s.prompt=!s.auto&&!s.game_open&&s.phase=="available"&&s.installable&&(!unsigned_update||s.unsigned_opt_in)&&s.available.as_deref().is_some_and(|v|reminder_due(app,v));
 if s.unsigned_update&&!s.unsigned_opt_in&&matches!(s.phase.as_str(),"available"|"retry"){s.message=UNSIGNED_CONSENT.into();}
 s
}
fn settings_only(window:&tauri::WebviewWindow)->Result<(),String>{
 if window.label()=="settings"{Ok(())}else{Err("Only Companion Preferences may request updates.".into())}
}
fn client()->Result<reqwest::Client,String>{
 reqwest::Client::builder().user_agent("MrEz-A2Companion-Updater")
 .redirect(reqwest::redirect::Policy::none()).connect_timeout(Duration::from_secs(12))
 .timeout(Duration::from_secs(600)).build().map_err(|_|"Could not initialize update connection.".into())
}
async fn limited(mut r:reqwest::Response,cap:usize)->Result<Vec<u8>,String>{
 let mut out=Vec::new();
 while let Some(chunk)=r.chunk().await.map_err(|_|"Release response interrupted.")?{
   if out.len().saturating_add(chunk.len())>cap{return Err("Release metadata exceeds its size limit.".into())}
   out.extend_from_slice(&chunk);
 }
 Ok(out)
}
fn decode_hex(value:&str,max:usize)->Result<Vec<u8>,String>{
 if value.len()%2!=0||value.len()/2>max||!value.bytes().all(|b|b.is_ascii_hexdigit()){return Err("UPD-MANIFEST: Invalid hexadecimal data.".into())}
 (0..value.len()).step_by(2).map(|i|u8::from_str_radix(&value[i..i+2],16).map_err(|_|"UPD-MANIFEST: Invalid hexadecimal data.".into())).collect()
}
fn verified_release(raw:&[u8],key_hex:&str)->Result<Release,String>{
 use ed25519_dalek::{Signature,VerifyingKey};
 let e:SignedEnvelope=serde_json::from_slice(raw).map_err(|_|"UPD-MANIFEST: Invalid update envelope.")?;
 if e.schema!=1{return Err("UPD-MANIFEST: Unsupported manifest format.".into())}
 let body=decode_hex(&e.payload,8192)?;
 let public:[u8;32]=decode_hex(key_hex,32)?.try_into().map_err(|_|"UPD-KEY: Invalid pinned update key.")?;
 let signature:[u8;64]=decode_hex(&e.signature,64)?.try_into().map_err(|_|"UPD-SIGNATURE: Invalid manifest signature.")?;
 let key=VerifyingKey::from_bytes(&public).map_err(|_|"UPD-KEY: Invalid pinned update key.")?;
 key.verify_strict(&body,&Signature::from_bytes(&signature)).map_err(|_|"UPD-SIGNATURE: The update manifest signature does not match. No installer will run.")?;
 let rel:Release=serde_json::from_slice(&body).map_err(|_|"UPD-MANIFEST: Invalid signed release data.")?;
 if rel.repository!=UPDATE_REPOSITORY||rel.draft||rel.prerelease||rel.assets.len()!=1{return Err("UPD-MANIFEST: Release is not an authorized stable Companion release.".into())}
 Ok(rel)
}
async fn fetch_release(app:&tauri::AppHandle)->Result<Release,String>{
 if rate_limited(app){return Err("Update checks are temporarily rate-limited. The next check is scheduled automatically.".into())}
 let http=client()?;
 let mut last="Could not contact the signed update feed.".to_string();
 for attempt in 0..3{
  if attempt>0{tokio::time::sleep(Duration::from_secs(if attempt==1{1}else{3})).await;}
  let (sent,started)=(crate::clock::now_ms(),Instant::now());
  let res=match http.get(MANIFEST_URL).header("Accept","application/json").timeout(Duration::from_secs(15)).send().await{Ok(r)=>r,Err(_)=>continue};
  let (got,rtt)=(crate::clock::now_ms(),started.elapsed());
  // Reuse the signed feed request; a cached response is not clock evidence.
  let date=if res.headers().get(reqwest::header::AGE).is_none_or(|v|v.to_str().ok()==Some("0")){
   res.headers().get(reqwest::header::DATE).and_then(|d|d.to_str().ok()).map(str::to_owned)
  }else{None};
  match res.status().as_u16(){
   200=>match limited(res,32768).await{Ok(raw)=>{
    let release=verified_release(&raw,UPDATE_PUBLIC_KEY_HEX)?;
    crate::server_clock::note_answer(app,date.as_deref(),sent,got,rtt);
    return Ok(release);
   },Err(e)=>last=e},
   403|429=>{record_rate_limit(app,res.headers());return Err("Update feed is temporarily rate-limited.".into())},
   404=>return Err("Signed update feed is not published yet. You may download the official release manually.".into()),
   408|500..=599=>last="Update feed temporarily unavailable.".into(),
   _=>return Err("Update feed returned an unexpected response.".into())
  }
 }
 Err(last)
}
async fn latest(app:&tauri::AppHandle)->Result<(Latest,Vec<UpdateNote>,Option<String>),String>{
 let rel=fetch_release(app).await?;
 let current=app.package_info().version.to_string();
 let next=release_version(&rel.tag_name).ok_or("Release tag must use vMAJOR.MINOR.PATCH.")?;
 let installed=version(&current).ok_or("Invalid installed version.")?;
 if next<installed{return Ok((Latest::NewerInstalled,vec![],None))}
 if next==installed{return Ok((Latest::Current,vec![],None))}
 let notes=rel.notes.into_iter().filter(|n|!n.where_.is_empty()&&n.where_.chars().count()<=64&&!n.change.is_empty()&&n.change.chars().count()<=140).take(5).collect();
 let release_date=rel.release_date.filter(|d|d.len()==10&&chrono::NaiveDate::parse_from_str(d,"%Y-%m-%d").is_ok());
 Ok((select_candidate(rel.assets,next,installed_publisher())?,notes,release_date))
}
fn select_candidate(assets:Vec<Asset>,next:[u32;3],publisher:&Publisher)->Result<Latest,String>{
 let v=format!("{}.{}.{}",next[0],next[1],next[2]);
 // The legacy unsigned filename remains manual-only. The new name is
 // intentionally different from BOTH legacy formats.
 let uploaded:Vec<_>=assets.into_iter().filter(|a|a.state=="uploaded"&&matches!(a.name.as_str(),ASSET|MANUAL_ASSET|UNSIGNED_ASSET)).collect();
 if uploaded.len()>1{return Err("Ambiguous release installer.".into())}
 let a=uploaded.into_iter().next().ok_or("Release requires manual download; no compatible installer asset was found.")?;
 let kind=if a.name==MANUAL_ASSET{return Ok(Latest::ManualOnly(v))}
 else if a.name==UNSIGNED_ASSET{
  if next<[1,3,4]||!matches!(publisher,Publisher::Unsigned){return Ok(Latest::ManualOnly(v))}
  UpdateKind::Unsigned
 }else{
  if !matches!(publisher,Publisher::Signed(_)){return Ok(Latest::ManualOnly(v))}
  UpdateKind::Signed
 };
 let digest=a.digest.as_deref().and_then(|d|d.strip_prefix("sha256:")).filter(|d|d.len()==64&&d.bytes().all(|b|b.is_ascii_hexdigit())).ok_or("Release installer has no signed SHA-256 digest.")?.to_ascii_lowercase();
 if a.size<1024*1024||a.size>MAX{return Err("Release installer size is outside the allowed range.".into())}
 Ok(Latest::Available(Candidate{version:v,id:a.id,size:a.size,digest,kind}))
}
async fn check(app:&tauri::AppHandle)->Result<(),String>{
 if rate_limited(app){return Err("Update checks are temporarily rate-limited. The next check is scheduled automatically.".into())}
 let _busy=Busy::claim()?;
 {let mut s=lock();if s.last_check.is_some_and(|t|t.elapsed()<Duration::from_secs(300)){return Ok(())}s.last_check=Some(Instant::now());}
 if let Some(state)=app.try_state::<AppState>(){state.settings.set(LAST_ATTEMPT,&unix_now().to_string());let _=state.settings.flush();}
 message("checking","Checking signed update feed…");
 let result=match latest(app).await{
  Ok((Latest::Available(c),notes,release_date))=>{let mut s=lock();s.status.notes=notes;s.status.release_date=release_date;s.status.available=Some(c.version.clone());s.status.phase="available".into();s.status.message=format!("Version {} is available.",c.version);s.candidate=Some(c);Ok(())},
  Ok((Latest::ManualOnly(v),notes,release_date))=>{let mut s=lock();s.status.notes=notes;s.status.release_date=release_date;s.candidate=None;s.status.available=Some(v.clone());s.status.phase="manual".into();s.status.message=format!("Version {v} requires a manual download from GitHub Releases.");Ok(())},
  Ok((other,_,_))=>{let mut s=lock();s.status.notes.clear();s.status.release_date=None;s.candidate=None;s.status.available=None;let text=if matches!(other,Latest::NewerInstalled){"This development build is newer than the latest published release."}else{"You are running the latest published version."};s.status.phase="current".into();s.status.message=text.into();Ok(())},
  Err(e)=>{message("error",&e);Err(e)}
 };
 if result.is_ok(){save_cache(app);}
 notify_meter(app);result
}
fn asset_host(url:&reqwest::Url)->bool{
 url.scheme()=="https"&&url.username().is_empty()&&url.password().is_none()&&url.port_or_known_default()==Some(443)&&matches!(url.host_str(),Some("release-assets.githubusercontent.com"|"objects.githubusercontent.com"))
}
async fn open_download(http:&reqwest::Client,c:&Candidate,offset:u64)->Result<reqwest::Response,String>{
 let url=format!("https://github.com/Zudin987/MrEz-A2Companion/releases/download/v{}/{}",c.version,c.kind.asset());
 let get=|url:String|{let req=http.get(url).header(reqwest::header::ACCEPT_ENCODING,"identity");if offset>0{req.header(reqwest::header::RANGE,format!("bytes={offset}-"))}else{req}};
 let mut r=get(url).send().await.map_err(|e|format!("Installer request failed: {e}"))?;
 for _ in 0..3{
  if !r.status().is_redirection(){break}
  let raw=r.headers().get(reqwest::header::LOCATION).and_then(|v|v.to_str().ok()).ok_or("Invalid installer redirect.")?;
  let url=reqwest::Url::parse(raw).map_err(|_|"Invalid installer download URL.")?;
  if !asset_host(&url){return Err("Unexpected installer download host.".into())}
  r=get(url.to_string()).send().await.map_err(|e|format!("Installer download failed: {e}"))?;
 }
 Ok(r)
}
fn valid_range(raw:&str,offset:u64,size:u64)->bool{
 let Some(rest)=raw.strip_prefix("bytes ") else{return false};
 let Some((span,total))=rest.split_once('/') else{return false};
 let Some((start,end))=span.split_once('-') else{return false};
 start.parse::<u64>().ok()==Some(offset)&&end.parse::<u64>().ok()==size.checked_sub(1)&&total.parse::<u64>().ok()==Some(size)&&offset<size
}
async fn download(app:&tauri::AppHandle,c:&Candidate)->Result<PathBuf,String>{
 use tokio::io::{AsyncWriteExt,AsyncSeekExt};
 let http=client()?;
 let dir=app.try_state::<AppState>().ok_or("Application is not ready.")?.app_data_dir.join("updates");
 std::fs::create_dir_all(&dir).map_err(|_|"Cannot create local update directory.")?;
 let mut rand=[0u8;16];getrandom::fill(&mut rand).map_err(|_|"Cannot create secure temporary name.")?;
 let nonce:String=rand.iter().map(|b|format!("{b:02x}")).collect();
 let path=dir.join(format!("companion-update-{nonce}.exe"));
 let mut file=tokio::fs::OpenOptions::new().write(true).create_new(true).open(&path).await.map_err(|_|"Cannot create installer file.")?;
 let result=async{
  let mut hash=Sha256::new();let mut count=0u64;let mut last_pct=0;
  for attempt in 0..=4{
   if attempt>0{tokio::time::sleep(Duration::from_secs(1u64<<attempt.min(3))).await;}
   let mut r=match open_download(&http,c,count).await{Ok(r)=>r,Err(e)=>{if attempt==4{return Err(e)}continue}};
   let code=r.status().as_u16();
   if code==429||code==403{return Err(format!("Installer download refused (HTTP {code}). Try again later."))}
   if code==200{
    if count>0{file.set_len(0).await.map_err(|_|"Could not reset installer.")?;file.seek(std::io::SeekFrom::Start(0)).await.map_err(|_|"Could not seek installer.")?;count=0;hash=Sha256::new();last_pct=0;}
   }else if code==206&&count>0{
    let range=r.headers().get(reqwest::header::CONTENT_RANGE).and_then(|v|v.to_str().ok()).unwrap_or("");
    if !valid_range(range,count,c.size){return Err("UPD-RANGE: Invalid installer resume range.".into())}
   }else if attempt<4&&(code==408||code>=500){continue}
   else{return Err(format!("GitHub installer download returned HTTP {code}."))}
   if r.content_length().is_some_and(|n|n!=c.size-count){return Err("UPD-SIZE: Installer length mismatch.".into())}
   loop{
    let chunk=match r.chunk().await{Ok(Some(c))=>c,Ok(None)=>break,Err(_)=>break};
    if count.saturating_add(chunk.len() as u64)>c.size||count.saturating_add(chunk.len() as u64)>MAX{return Err("Installer exceeded expected size.".into())}
    file.write_all(&chunk).await.map_err(|_|"Could not write installer.")?;hash.update(&chunk);count+=chunk.len() as u64;
    let pct=count*100/c.size;
    if pct>=last_pct+5||pct==100{last_pct=pct;message("downloading",format!("Downloading version {}… {pct}%",c.version));}
   }
   if count==c.size{
    file.sync_all().await.map_err(|_|"Could not save installer.")?;
    let actual:String=hash.finalize().iter().map(|b|format!("{b:02x}")).collect();
    if actual!=c.digest{return Err("UPD-HASH: Installer checksum mismatch. The file has been discarded; retry or download manually.".into())}
    return Ok(())
   }
  }
  Err("UPD-NET: Download interrupted after four resume attempts.".into())
 }.await;
 drop(file);
 if let Err(e)=result{let _=tokio::fs::remove_file(&path).await;return Err(e)}
 Ok(path)
}
#[cfg(windows)]
fn launch(path:&std::path::Path,candidate:&Candidate, unsigned_consent:impl Fn()->bool, can_launch: impl Fn()->bool)->Result<bool,String>{
 use std::io::Read;
 use std::os::windows::fs::OpenOptionsExt;
 let mut file=std::fs::OpenOptions::new().read(true).share_mode(1).open(path).map_err(|_|"Cannot lock the verified installer.")?;
 let mut h=Sha256::new();let mut buf=[0u8;65536];let mut first=true;
 loop{let n=file.read(&mut buf).map_err(|_|"Cannot verify installer.")?;if n==0{break}if first{if n<2||&buf[..2]!=b"MZ"{return Err("Installer is not a Windows executable.".into())}first=false;}h.update(&buf[..n]);}
 let actual:String=h.finalize().iter().map(|b|format!("{b:02x}")).collect();
 if actual!=candidate.digest||file.metadata().map_err(|_|"Cannot read installer size.")?.len()!=candidate.size||first{return Err("Installer changed after verification.".into())}
 let installed=current_publisher();
 let update=classify_publisher(path,&file);
 if !can_launch(){return Ok(false)}
 if !publisher_allowed(&installed,&update,candidate.kind,unsigned_consent()){
  return Err("Installer publisher verification failed or unsigned update permission was withdrawn. Use the official manual installer.".into());
 }
 if !can_launch() { return Ok(false); }
 match std::process::Command::new(path).args(["/P","/UPDATE","/R"]).spawn(){
  Ok(_)=>{},
  Err(e) if e.raw_os_error()==Some(740)=>{
   use std::os::windows::ffi::OsStrExt;
   use windows::core::{w,PCWSTR};
   use windows::Win32::Foundation::ERROR_CANCELLED;
   use windows::Win32::UI::Shell::{ShellExecuteExW,SHELLEXECUTEINFOW};
   use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
   let exe:Vec<u16>=path.as_os_str().encode_wide().chain(std::iter::once(0)).collect();
   let params:Vec<u16>="/P /UPDATE /R".encode_utf16().chain(std::iter::once(0)).collect();
   let mut info=SHELLEXECUTEINFOW{cbSize:std::mem::size_of::<SHELLEXECUTEINFOW>() as u32,lpVerb:w!("runas"),lpFile:PCWSTR(exe.as_ptr()),lpParameters:PCWSTR(params.as_ptr()),nShow:SW_SHOWNORMAL.0,..Default::default()};
   if !can_launch() { return Ok(false); }
   match unsafe{ShellExecuteExW(&mut info)}{
    Ok(())=>{},
    Err(e) if e.code()==ERROR_CANCELLED.to_hresult()=>return Err("Windows administrator permission was declined. Select Install update to retry.".into()),
    Err(e)=>return Err(format!("Windows could not start the installer: {e}")),
   }
  },
  Err(e)=>return Err(format!("Windows could not start the installer: {e}")),
 }
 // Hold read-only sharing until the process exits so the verified installer
 // cannot be replaced while it is being launched.
 std::mem::forget(file);Ok(true)
}
#[cfg(not(windows))]
fn launch(_:&std::path::Path,_:&Candidate,_:impl Fn()->bool,_:impl Fn()->bool)->Result<bool,String>{Err("Windows updates only.".into())}

async fn install(app:&tauri::AppHandle,automatic:bool)->Result<(),String>{
 let _busy=Busy::claim()?;
 let candidate=lock().candidate.clone().ok_or("Check for an available release first.")?;
 if automatic && game_open() { return Ok(()); }
 let state=app.try_state::<AppState>().ok_or("Application is not ready.")?;
 if !consent_allowed(candidate.kind,unsigned_opt_in(app)){if automatic{return Ok(())}return Err(UNSIGNED_CONSENT.into())}
 let prior_attempt=state.settings.get(ATTEMPT);
 if automatic && prior_attempt.as_deref()==Some(candidate.version.as_str()) {
  message("retry","An installation was already attempted. Select Install update to retry manually.");
  return Ok(());
 }
 let can_launch = || launch_allowed(game_open(),automatic,auto(app))&&consent_allowed(candidate.kind,unsigned_opt_in(app));
 let deferred = || message("available", if !consent_allowed(candidate.kind,unsigned_opt_in(app)){UNSIGNED_CONSENT}else if automatic && game_open() { WAIT_FOR_GAME } else { AUTO_DISABLED });
 let result=async {
  // Re-read release metadata so a changed asset cannot replace the checked candidate.
  let (Latest::Available(c),_,_)=latest(app).await? else{return Err("The available release has changed.".into())};
  if c!=candidate{return Err("Release changed. Check again before installing.".into())}
  if !can_launch() { deferred(); return Ok(()); }
  message("downloading",format!("Downloading version {}…",candidate.version));notify_meter(app);
  let path=match download(app,&c).await{Err(e) if e.starts_with("UPD-HASH")||e.starts_with("UPD-SIZE")||e.starts_with("UPD-RANGE")=>{message("downloading","Retrying with a fresh installer download…");download(app,&c).await?},other=>other?};
  if !can_launch() {
   let _=tokio::fs::remove_file(&path).await;
   deferred();
   return Ok(());
  }
  set_attempt(&state.settings,Some(&c.version));
  if state.settings.flush().is_err() {
   set_attempt(&state.settings,prior_attempt.as_deref());
   let _=tokio::fs::remove_file(&path).await;
   return Err("Could not save settings before updating.".into());
  }
  match launch(&path,&c,||unsigned_opt_in(app),can_launch) {
   Ok(true) => {
    message("installing","Installing update. Companion will restart.");
    app.exit(0);
   }
   Ok(false) => {
    set_attempt(&state.settings,prior_attempt.as_deref());
    let _=tokio::fs::remove_file(&path).await;
    state.settings.flush().map_err(|_|"Could not save the deferred update state.")?;
    deferred();
   }
   Err(error) => {
    let _=tokio::fs::remove_file(&path).await;
    return Err(error);
   }
  }
  Ok::<(),String>(())
 }.await;
 if let Err(e)=&result{message("error",e);}
 notify_meter(app);result
}
#[tauri::command]
pub fn companion_update_status(app:tauri::AppHandle,window:tauri::WebviewWindow)->Result<serde_json::Value,String>{
 settings_only(&window)?;serde_json::to_value(snapshot(&app)).map_err(|_|"Update status unavailable.".into())
}
#[tauri::command]
pub fn companion_update_remind(app:tauri::AppHandle,window:tauri::WebviewWindow,version:String,skip:bool)->Result<(),String>{
 settings_only(&window)?;
 if lock().status.available.as_deref()!=Some(version.as_str()){return Err("The available version changed.".into())}
 let s=app.try_state::<AppState>().ok_or("Application is not ready.")?;
 let previous=s.settings.get(REMINDER);
 let raw=serde_json::to_string(&Reminder{version,until:if skip{None}else{Some(unix_now()+12*3600)}}).map_err(|_|"Could not encode reminder.")?;
 s.settings.set(REMINDER,&raw);
 if s.settings.flush().is_err(){if let Some(old)=previous{s.settings.set(REMINDER,&old);}else{s.settings.remove(REMINDER)};return Err("Could not save reminder.".into())}
 Ok(())
}
#[tauri::command]
pub fn companion_update_auto(app:tauri::AppHandle,window:tauri::WebviewWindow,enabled:bool)->Result<(),String>{
 settings_only(&window)?;let s=app.try_state::<AppState>().ok_or("Application is not ready.")?;
 let previous=auto(&app);
 s.settings.set(AUTO,if enabled{"true"}else{"false"});
 if s.settings.flush().is_err(){s.settings.set(AUTO,if previous{"true"}else{"false"});return Err("Could not save update preference; previous setting restored.".into())}
 Ok(())
}
#[tauri::command]
pub fn companion_update_unsigned(app:tauri::AppHandle,window:tauri::WebviewWindow,enabled:bool)->Result<(),String>{
 settings_only(&window)?;
 if enabled&&!matches!(installed_publisher(),Publisher::Unsigned){return Err("Only a confirmed unsigned Companion installation may enable this option.".into())}
 let s=app.try_state::<AppState>().ok_or("Application is not ready.")?;
 let previous=unsigned_opt_in(&app);
 s.settings.set(UNSIGNED_OPT_IN,if enabled{"true"}else{"false"});
 if s.settings.flush().is_err(){s.settings.set(UNSIGNED_OPT_IN,if previous{"true"}else{"false"});return Err("Could not save unsigned update permission; previous setting restored.".into())}
 Ok(())
}
#[tauri::command]
pub async fn companion_update_check(app:tauri::AppHandle,window:tauri::WebviewWindow)->Result<(),String>{settings_only(&window)?;check(&app).await}
#[tauri::command]
pub async fn companion_update_install(app:tauri::AppHandle,window:tauri::WebviewWindow)->Result<(),String>{settings_only(&window)?;install(&app,false).await}

pub fn start(app:tauri::AppHandle){
 restore_cache(&app);restore_install_confirmation(&app);restore_attempt(&app);
 // Retire the former updater-only credential; public releases need no secret.
 if let Ok(path)=credential(&app){let _=std::fs::remove_file(path);}

 // Only clean the specific updater-generated installer names from earlier
 // launches. Never touch settings, voice packs or any other directory.
 if let Ok(path)=credential(&app){if let Some(parent)=path.parent(){if let Ok(files)=std::fs::read_dir(parent.join("updates")){
  for f in files.flatten(){let name=f.file_name().to_string_lossy().into_owned();if name.strip_prefix("companion-update-").and_then(|n|n.strip_suffix(".exe")).is_some_and(|n|n.len()==32&&n.bytes().all(|b|b.is_ascii_hexdigit())){let _=std::fs::remove_file(f.path());}}
 }}}
 tauri::async_runtime::spawn(async move{
  tokio::time::sleep(Duration::from_secs(4)).await;
  let mut startup=true;
  loop{
   {
    let due={let s=lock();let interval=if startup||matches!(s.status.phase.as_str(),"error"|"updated"){15*60}else{3600};!s.busy&&!rate_limited(&app)&&s.last_check.is_none_or(|t|t.elapsed()>=Duration::from_secs(interval))};
    if due{let _=check(&app).await;}
    let ready={let s=lock();!s.busy&&s.status.phase=="available"&&s.candidate.as_ref().is_some_and(|c|consent_allowed(c.kind,unsigned_opt_in(&app)))};
    if startup {
     startup=false;
     // Never bring the dashboard forward over AION 2. Existing overlay indicators
     // remain available; the reminder can be seen on the next safe dashboard visit.
     if snapshot(&app).prompt && !game_open() && !app.get_webview_window("settings").is_some_and(|w|w.is_visible().unwrap_or(false)){
      let _=crate::app::open_settings_window(app.clone()).await;
     }
    }
    if ready&&auto(&app)&&!game_open(){let _=install(&app,true).await;}
   }
   tokio::time::sleep(Duration::from_secs(60)).await;
  }
 });
}
#[cfg(test)]
mod tests{
 use super::*;
 #[test]
 fn companion_updater_reminder_version_and_cooldown(){
  assert!(reminder_due_at(None,"1.15.23",10));
  let r=|until|Some(Reminder{version:"1.15.23".into(),until});
  assert!(!reminder_due_at(r(None),"1.15.23",10));
  assert!(!reminder_due_at(r(Some(20)),"1.15.23",10));
  assert!(reminder_due_at(r(Some(20)),"1.15.23",20));
  assert!(reminder_due_at(r(None),"1.15.24",10));
 }
 #[test]
 fn companion_updater_signed_manifest_rejects_tampering(){
  use ed25519_dalek::{Signer,SigningKey};
  let key=SigningKey::from_bytes(&[7u8;32]);
  let hex=|bytes:&[u8]|bytes.iter().map(|b|format!("{b:02x}")).collect::<String>();
  let public=hex(&key.verifying_key().to_bytes());
  let body=br#"{"repository":"Zudin987/MrEz-A2Companion","tag_name":"v1.12.1","draft":false,"prerelease":false,"assets":[{"id":123,"name":"MrEz-A2Companion-x64-unsigned-opt-in-setup.exe","size":2097152,"digest":"sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","state":"uploaded"}]}"#;
  let signature=hex(&key.sign(body).to_bytes());
  let mut e=serde_json::json!({"schema":1,"payload":hex(body),"signature":signature});
  assert!(verified_release(&serde_json::to_vec(&e).unwrap(),&public).unwrap().notes.is_empty());
  assert!(verified_release(&serde_json::to_vec(&e).unwrap(),&public).unwrap().release_date.is_none());
  let mut body_with_notes:serde_json::Value=serde_json::from_slice(body).unwrap();
  body_with_notes["notes"]=serde_json::json!([{"where":"Raid Assistant","change":"New voice."}]);
  body_with_notes["release_date"]=serde_json::json!("2026-12-31");
  let raw=serde_json::to_vec(&body_with_notes).unwrap();
  let envelope=serde_json::json!({"schema":1,"payload":hex(&raw),"signature":hex(&key.sign(&raw).to_bytes())});
  let dated=verified_release(&serde_json::to_vec(&envelope).unwrap(),&public).unwrap();
  assert_eq!(dated.notes[0].where_,"Raid Assistant");assert_eq!(dated.release_date.as_deref(),Some("2026-12-31"));
  assert!(verified_release(&serde_json::to_vec(&e).unwrap(),UPDATE_PUBLIC_KEY_HEX).is_err());
  e["payload"]=serde_json::json!(hex(b"{}"));
  assert!(verified_release(&serde_json::to_vec(&e).unwrap(),&public).is_err());
  assert!(decode_hex("é",8).is_err());
  assert!(ed25519_dalek::VerifyingKey::from_bytes(&decode_hex(UPDATE_PUBLIC_KEY_HEX,32).unwrap().try_into().unwrap()).is_ok());
 }
 #[test]
 fn companion_updater_resume_range(){assert!(valid_range("bytes 10-99/100",10,100));assert!(!valid_range("bytes 9-99/100",10,100));assert!(!valid_range("bytes 10-98/100",10,100));assert!(!valid_range("bytes 10-99/101",10,100));}
 #[test]
 fn companion_updater_manual_allowed_with_game_open_and_auto_waits() {
  assert!(!Status::default().auto);
  assert!(launch_allowed(true,false,true));
  assert!(launch_allowed(true,false,false));
  assert!(!launch_allowed(true,true,false));
  assert!(!launch_allowed(true,true,true));
  assert!(!launch_allowed(false,true,false));
  assert!(launch_allowed(false,false,false));
  assert!(launch_allowed(false,true,true));
 }
 #[test]
 fn companion_updater_unsigned_policy(){
  let signed=Publisher::Signed("Trusted Publisher".into());let other=Publisher::Signed("Other".into());let unsigned=Publisher::Unsigned;let invalid=Publisher::Invalid;
  assert!(publisher_allowed(&signed,&signed,UpdateKind::Signed,false));
  assert!(!publisher_allowed(&signed,&other,UpdateKind::Signed,true));
  assert!(!publisher_allowed(&signed,&unsigned,UpdateKind::Unsigned,true));
  assert!(!publisher_allowed(&unsigned,&signed,UpdateKind::Signed,true));
  assert!(!publisher_allowed(&unsigned,&unsigned,UpdateKind::Unsigned,false));
  assert!(publisher_allowed(&unsigned,&unsigned,UpdateKind::Unsigned,true));
  for p in [&signed,&unsigned,&invalid]{for k in [UpdateKind::Signed,UpdateKind::Unsigned]{assert!(!publisher_allowed(p,&invalid,k,true));assert!(!publisher_allowed(&invalid,p,k,true));}}
  assert!(!Status::default().unsigned_opt_in);assert!(!consent_allowed(UpdateKind::Unsigned,false));assert!(consent_allowed(UpdateKind::Unsigned,true));assert!(consent_allowed(UpdateKind::Signed,false));
 }
 fn fixture_asset(name:&str)->Asset{Asset{id:123,name:name.into(),size:2*1024*1024,digest:Some(format!("sha256:{}", "a".repeat(64))),state:"uploaded".into()}}
 #[test]
 fn companion_updater_asset_policy(){
  let u=Publisher::Unsigned;let signed=Publisher::Signed("Trusted Publisher".into());
  assert!(matches!(select_candidate(vec![fixture_asset(MANUAL_ASSET)],[1,3,3],&u),Ok(Latest::ManualOnly(_))));
  assert!(matches!(select_candidate(vec![fixture_asset(UNSIGNED_ASSET)],[1,3,3],&u),Ok(Latest::ManualOnly(_))));
  assert!(matches!(select_candidate(vec![fixture_asset(UNSIGNED_ASSET)],[1,3,4],&u),Ok(Latest::Available(Candidate{kind:UpdateKind::Unsigned,..}))));
  assert!(matches!(select_candidate(vec![fixture_asset(UNSIGNED_ASSET)],[1,3,4],&signed),Ok(Latest::ManualOnly(_))));
  assert!(matches!(select_candidate(vec![fixture_asset(ASSET)],[1,3,4],&signed),Ok(Latest::Available(Candidate{kind:UpdateKind::Signed,..}))));
  assert!(matches!(select_candidate(vec![fixture_asset(ASSET)],[1,3,4],&u),Ok(Latest::ManualOnly(_))));
  assert!(select_candidate(vec![fixture_asset(UNSIGNED_ASSET),fixture_asset(ASSET)],[1,3,4],&u).is_err());
  let mut corrupt=fixture_asset(UNSIGNED_ASSET);corrupt.digest=None;assert!(select_candidate(vec![corrupt],[1,3,4],&u).is_err());
 }
 #[test]
 fn companion_updater_pe_security_directory(){
  for (magic,count,security) in [(0x10bu16,92usize,128usize),(0x20b,108,144)]{
   let mut bytes=vec![0u8;64+24+240];bytes[..2].copy_from_slice(b"MZ");bytes[60..64].copy_from_slice(&64u32.to_le_bytes());bytes[64..68].copy_from_slice(b"PE\0\0");bytes[84..86].copy_from_slice(&240u16.to_le_bytes());bytes[88..90].copy_from_slice(&magic.to_le_bytes());bytes[88+count..92+count].copy_from_slice(&16u32.to_le_bytes());
   assert!(pe_has_no_certificate(std::io::Cursor::new(&bytes)).unwrap());bytes[88+security]=1;assert!(!pe_has_no_certificate(std::io::Cursor::new(&bytes)).unwrap());
  }
 }
 #[cfg(windows)]
 #[test]
 fn companion_updater_windows_detects_unsigned_test_binary(){
  assert_eq!(current_publisher(),Publisher::Unsigned);
 }
 #[test]fn companion_updater_versions(){assert!(version("v0.3.10")>version("0.3.9"));assert_eq!(version("0.3.1"),Some([0,3,1]));for s in ["0.3","0.03.1","0.3.1-alpha","0.3.1.2","../0.3.1","v-1.0.0"]{assert!(version(s).is_none());}}
 #[test]fn companion_updater_canonical_tag(){assert_eq!(release_version("v0.4.3"),Some([0,4,3]));for s in ["0.4.3","vv0.4.3","v00.4.3","v0.4.3-alpha","v0.4.3/extra"]{assert!(release_version(s).is_none());}}
 #[test]fn companion_updater_redirects(){for s in ["https://release-assets.githubusercontent.com/a","https://objects.githubusercontent.com/a"]{assert!(asset_host(&reqwest::Url::parse(s).unwrap()));}for s in ["http://release-assets.githubusercontent.com/a","https://release-assets.githubusercontent.com.evil.test/a","https://evil.test/a","https://user@release-assets.githubusercontent.com/a","https://release-assets.githubusercontent.com:444/a"]{assert!(!asset_host(&reqwest::Url::parse(s).unwrap()));}}
}
