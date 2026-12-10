//! Private release updater. No credentials in the executable or web storage.
//! The authenticated GitHub API is the trust root for release asset digests.
use std::{path::PathBuf,sync::{Mutex,OnceLock},time::{Duration,Instant}};
use serde::{Deserialize,Serialize};
use sha2::{Digest,Sha256};
use tauri::Manager;
use crate::app::AppState;

const API:&str="https://api.github.com/repos/Zudin987/MrEz-A2Companion";
const ASSET:&str="MrEz-A2Companion-x64-setup.exe";
const ENTROPY:&[u8]=b"MrEz Companion private updater v1";
const MAX:u64=128*1024*1024;
const AUTO:&str="companion.update.auto";
const ATTEMPT:&str="companion.update.attempt";
#[derive(Clone,Debug,Serialize)]
#[serde(rename_all="camelCase")]
struct Status { phase:String, message:String, available:Option<String>, connected:bool, auto:bool }
impl Default for Status {
    fn default()->Self {Self{phase:"idle".into(),message:"Connect your private release repository.".into(),available:None,connected:false,auto:true}}
}
#[derive(Deserialize)]
struct Release {tag_name:String,draft:bool,prerelease:bool,assets:Vec<Asset>}
#[derive(Deserialize)]
struct Asset {id:u64,name:String,size:u64,digest:Option<String>,state:String}
#[derive(Clone)]
struct Candidate {version:String,id:u64,size:u64,digest:String}
struct State {status:Status, candidate:Option<Candidate>, last_check:Option<Instant>, busy:bool}
static STATE:OnceLock<Mutex<State>>=OnceLock::new();
fn state()->&'static Mutex<State>{STATE.get_or_init(||Mutex::new(State{status:Status::default(),candidate:None,last_check:None,busy:false}))}
fn lock()->std::sync::MutexGuard<'static,State>{state().lock().unwrap_or_else(|p|p.into_inner())}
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
fn credential(app:&tauri::AppHandle)->Result<PathBuf,String>{
 Ok(app.try_state::<AppState>().ok_or("Application is not ready.")?.app_data_dir.join("companion-update.credential"))
}
fn token(app:&tauri::AppHandle)->Result<String,String>{
 let path=credential(app)?;
 if std::fs::metadata(&path).map_err(|_|"Connect GitHub release access first.")?.len()>16384{return Err("Invalid saved release credential.".into())}
 let bytes=std::fs::read(path).map_err(|_|"Connect GitHub release access first.")?;
 let raw=crate::platform::secret::unprotect(&bytes,ENTROPY).map_err(|_|"Saved release credential cannot be unlocked. Reconnect.")?;
 String::from_utf8(raw).map_err(|_|"Invalid saved credential.".into())
}
fn auto(app:&tauri::AppHandle)->bool{app.try_state::<AppState>().and_then(|s|s.settings.get(AUTO)).as_deref()!=Some("false")}
fn message(phase:&str,text:impl Into<String>){
 let mut s=lock();s.status.phase=phase.into();s.status.message=text.into();
}
fn snapshot(app:&tauri::AppHandle)->Status{
 let mut s=lock().status.clone();s.connected=credential(app).is_ok_and(|p|p.is_file());s.auto=auto(app);s
}
fn settings_only(window:&tauri::WebviewWindow)->Result<(),String>{
 if window.label()=="settings"{Ok(())}else{Err("Only Companion Preferences may request updates.".into())}
}
fn client()->Result<reqwest::Client,String>{
 reqwest::Client::builder().user_agent("MrEz-A2Companion-Updater")
 .redirect(reqwest::redirect::Policy::none()).connect_timeout(Duration::from_secs(12))
 .timeout(Duration::from_secs(180)).build().map_err(|_|"Could not initialize update connection.".into())
}
fn request(client:&reqwest::Client,url:String,token:&str,accept:&str)->reqwest::RequestBuilder{
 client.get(url).bearer_auth(token).header("Accept",accept).header("X-GitHub-Api-Version","2022-11-28")
}
async fn limited(mut r:reqwest::Response,cap:usize)->Result<Vec<u8>,String>{
 let mut out=Vec::new();
 while let Some(chunk)=r.chunk().await.map_err(|_|"Release response interrupted.")?{
   if out.len().saturating_add(chunk.len())>cap{return Err("Release metadata exceeds its size limit.".into())}
   out.extend_from_slice(&chunk);
 }
 Ok(out)
}
async fn latest(app:&tauri::AppHandle)->Result<Option<Candidate>,String>{
 let key=token(app)?;let http=client()?;
 let res=request(&http,format!("{API}/releases/latest"),&key,"application/vnd.github+json").send().await.map_err(|_|"Could not contact GitHub releases.")?;
 match res.status().as_u16(){
  200=>{},
  401|403=>return Err("GitHub denied access. Check the release token and its expiry.".into()),
  404=>return Err("No published release found, or token lacks repository access.".into()),
  _=>return Err("GitHub releases temporarily unavailable.".into())
 }
 let rel:Release=serde_json::from_slice(&limited(res,1024*1024).await?).map_err(|_|"Invalid release metadata.")?;
 if rel.draft||rel.prerelease{return Ok(None)}
 let current=app.package_info().version.to_string();
 let next=rel.tag_name.strip_prefix('v').and_then(version).ok_or("Release tag must use vMAJOR.MINOR.PATCH.")?;
 if next<=version(&current).ok_or("Invalid installed version.")?{return Ok(None)}
 let mut assets=rel.assets.into_iter().filter(|a|a.name==ASSET&&a.state=="uploaded");
 let a=assets.next().ok_or("Release does not contain the full Windows installer.")?;
 if assets.next().is_some(){return Err("Ambiguous release installer.".into())}
 let digest=a.digest.as_deref().and_then(|d|d.strip_prefix("sha256:")).filter(|d|d.len()==64&&d.bytes().all(|b|b.is_ascii_hexdigit())).ok_or("Release installer has no GitHub SHA-256 digest.")?.to_ascii_lowercase();
 if a.size<1024*1024||a.size>MAX{return Err("Release installer size is outside the allowed range.".into())}
 Ok(Some(Candidate{version:format!("{}.{}.{}",next[0],next[1],next[2]),id:a.id,size:a.size,digest}))
}
async fn check(app:&tauri::AppHandle)->Result<(),String>{
 let _busy=Busy::claim()?;
 {let mut s=lock();s.last_check=Some(Instant::now());s.candidate=None;s.status.available=None;}
 message("checking","Checking private GitHub releases…");
 match latest(app).await{
  Ok(Some(c))=>{let mut s=lock();s.status.available=Some(c.version.clone());s.status.phase="available".into();s.status.message=format!("Version {} is available.",c.version);s.candidate=Some(c);Ok(())},
  Ok(None)=>{message("current","You are running the latest published version.");Ok(())},
  Err(e)=>{message("error",&e);Err(e)}
 }
}
fn game_running()->bool{crate::platform::window_detector::find_aion2_window()}
fn asset_host(url:&reqwest::Url)->bool{
 url.scheme()=="https"&&url.username().is_empty()&&url.password().is_none()&&url.port_or_known_default()==Some(443)&&matches!(url.host_str(),Some("release-assets.githubusercontent.com"|"objects.githubusercontent.com"))
}
async fn download(app:&tauri::AppHandle,c:&Candidate)->Result<PathBuf,String>{
 let key=token(app)?;let http=client()?;
 let mut r=request(&http,format!("{API}/releases/assets/{}",c.id),&key,"application/octet-stream").send().await.map_err(|_|"Installer request failed.")?;
 if r.status().is_redirection(){
  let raw=r.headers().get(reqwest::header::LOCATION).and_then(|v|v.to_str().ok()).ok_or("Invalid installer redirect.")?;
  let url=reqwest::Url::parse(raw).map_err(|_|"Invalid installer download URL.")?;
  if !asset_host(&url){return Err("Unexpected installer download host.".into())}
  // The repository token is deliberately not forwarded to the asset host.
  r=http.get(url).send().await.map_err(|_|"Installer download failed.")?;
 }
 if !r.status().is_success(){return Err("GitHub did not provide the installer.".into())}
 if r.content_length().is_some_and(|n|n!=c.size){return Err("Installer length mismatch.".into())}
 let dir=credential(app)?.parent().ok_or("Invalid update directory.")?.join("updates");
 std::fs::create_dir_all(&dir).map_err(|_|"Cannot create local update directory.")?;
 let mut rand=[0u8;16];getrandom::fill(&mut rand).map_err(|_|"Cannot create secure temporary name.")?;
 let nonce:String=rand.iter().map(|b|format!("{b:02x}")).collect();
 let path=dir.join(format!("companion-update-{nonce}.exe"));
 let mut file=tokio::fs::OpenOptions::new().write(true).create_new(true).open(&path).await.map_err(|_|"Cannot create installer file.")?;
 let result=async{
   use tokio::io::AsyncWriteExt;
   let mut hash=Sha256::new();let mut count=0u64;
   while let Some(chunk)=r.chunk().await.map_err(|_|"Installer download interrupted.")?{
     count=count.saturating_add(chunk.len() as u64);
     if count>c.size||count>MAX{return Err("Installer exceeded expected size.".to_string())}
     hash.update(&chunk);file.write_all(&chunk).await.map_err(|_|"Could not write installer.")?;
   }
   file.sync_all().await.map_err(|_|"Could not save installer.")?;
   let actual:String=hash.finalize().iter().map(|b|format!("{b:02x}")).collect();
   if count!=c.size||actual!=c.digest{return Err("Installer verification failed.".into())}
   Ok::<(),String>(())
 }.await;
 drop(file);
 if let Err(e)=result{let _=tokio::fs::remove_file(&path).await;return Err(e)}
 Ok(path)
}
#[cfg(windows)]
fn launch(path:&std::path::Path,digest:&str)->Result<(),String>{
 use std::io::Read;
 use std::os::windows::fs::OpenOptionsExt;
 let mut file=std::fs::OpenOptions::new().read(true).share_mode(1).open(path).map_err(|_|"Cannot lock the verified installer.")?;
 let mut h=Sha256::new();let mut buf=[0u8;65536];let mut first=true;
 loop{let n=file.read(&mut buf).map_err(|_|"Cannot verify installer.")?;if n==0{break}if first{if n<2||&buf[..2]!=b"MZ"{return Err("Installer is not a Windows executable.".into())}first=false;}h.update(&buf[..n]);}
 let actual:String=h.finalize().iter().map(|b|format!("{b:02x}")).collect();
 if actual!=digest{return Err("Installer changed after verification.".into())}
 std::process::Command::new(path).args(["/P","/UPDATE","/R"]).spawn().map_err(|_|"Unable to start the Windows installer.")?;
 // Hold read-only sharing until the process exits so the verified installer
 // cannot be replaced while it is being launched.
 std::mem::forget(file);Ok(())
}
#[cfg(not(windows))]
fn launch(_:&std::path::Path,_:&str)->Result<(),String>{Err("Windows updates only.".into())}

async fn install(app:&tauri::AppHandle,automatic:bool)->Result<(),String>{
 let _busy=Busy::claim()?;
 if game_running(){message("available","Update will be installed after AION 2 closes.");return Ok(())}
 let candidate=lock().candidate.clone().ok_or("Check for an available release first.")?;
 if automatic && app.try_state::<AppState>().and_then(|s|s.settings.get(ATTEMPT)).as_deref()==Some(candidate.version.as_str()){return Ok(())}
 message("downloading",format!("Downloading version {}…",candidate.version));
 let result=async{
  // Re-read current release metadata to prevent installing a removed/replaced
  // asset from a stale check.
  let c=latest(app).await?.ok_or("The available release has changed.")?;
  if c.id!=candidate.id||c.digest!=candidate.digest{return Err("Release changed. Check again before installing.".into())}
  let path=download(app,&c).await?;
  if game_running()||(automatic&&!auto(app)){let _=tokio::fs::remove_file(&path).await;message("available","Installation deferred. The game is open or automatic installation was disabled.");return Ok(())}
  let state=app.try_state::<AppState>().ok_or("Application is not ready.")?;
  state.settings.set(ATTEMPT,&c.version);
  if state.settings.flush().is_err(){let _=tokio::fs::remove_file(&path).await;return Err("Could not save settings before updating.".into())}
  if let Err(e)=launch(&path,&c.digest){let _=tokio::fs::remove_file(&path).await;return Err(e)}
  message("installing","Installing update. Companion will restart.");
  app.exit(0);
  Ok::<(),String>(())
 }.await;
 if let Err(e)=&result{message("error",e);}
 result
}
#[tauri::command]
pub fn companion_update_status(app:tauri::AppHandle,window:tauri::WebviewWindow)->Result<serde_json::Value,String>{
 settings_only(&window)?;serde_json::to_value(snapshot(&app)).map_err(|_|"Update status unavailable.".into())
}
#[tauri::command]
pub fn companion_update_connect(app:tauri::AppHandle,window:tauri::WebviewWindow,token:String)->Result<(),String>{
 settings_only(&window)?;let _busy=Busy::claim()?;
 let key=token.trim();
 if !key.starts_with("github_pat_")||key.len()>512||!key.bytes().all(|b|b.is_ascii_alphanumeric()||b==b'_'){return Err("Use a fine-grained GitHub access token.".into())}
 let sealed=crate::platform::secret::protect(key.as_bytes(),ENTROPY)?;
 crate::atomic_file::write(&credential(&app)?,&sealed).map_err(|_|"Could not save the encrypted release credential.")?;
 {let mut s=lock();s.last_check=None;s.candidate=None;s.status.available=None;}
 message("idle","Release access saved. Checking for updates.");Ok(())
}
#[tauri::command]
pub fn companion_update_disconnect(app:tauri::AppHandle,window:tauri::WebviewWindow)->Result<(),String>{
 settings_only(&window)?;let _busy=Busy::claim()?;
 let path=credential(&app)?;
 if path.exists(){std::fs::remove_file(path).map_err(|_|"Could not remove release credential.")?;}
 {let mut s=lock();s.candidate=None;s.status=Status::default();s.last_check=None;}Ok(())
}
#[tauri::command]
pub fn companion_update_auto(app:tauri::AppHandle,window:tauri::WebviewWindow,enabled:bool)->Result<(),String>{
 settings_only(&window)?;let s=app.try_state::<AppState>().ok_or("Application is not ready.")?;
 s.settings.set(AUTO,if enabled{"true"}else{"false"});s.settings.flush().map_err(|_|"Could not save update preference.".into())
}
#[tauri::command]
pub async fn companion_update_check(app:tauri::AppHandle,window:tauri::WebviewWindow)->Result<(),String>{settings_only(&window)?;check(&app).await}
#[tauri::command]
pub async fn companion_update_install(app:tauri::AppHandle,window:tauri::WebviewWindow)->Result<(),String>{settings_only(&window)?;install(&app,false).await}

pub fn start(app:tauri::AppHandle){
 // Only clean the specific updater-generated installer names from earlier
 // launches. Never touch settings, voice packs or any other directory.
 if let Ok(path)=credential(&app){if let Some(parent)=path.parent(){if let Ok(files)=std::fs::read_dir(parent.join("updates")){
  for f in files.flatten(){let name=f.file_name().to_string_lossy().into_owned();if name.starts_with("companion-update-")&&name.ends_with(".exe")&&name.len()==53{let _=std::fs::remove_file(f.path());}}
 }}}
 tauri::async_runtime::spawn(async move{
  tokio::time::sleep(Duration::from_secs(12)).await;
  loop{
   if credential(&app).is_ok_and(|p|p.is_file()){
    let due={let s=lock();!s.busy&&s.last_check.is_none_or(|t|t.elapsed()>=Duration::from_secs(6*3600))};
    if due{let _=check(&app).await;}
    let ready={let s=lock();!s.busy&&s.status.phase=="available"&&s.candidate.is_some()};
    if ready&&auto(&app)&&!game_running(){let _=install(&app,true).await;}
   }
   tokio::time::sleep(Duration::from_secs(60)).await;
  }
 });
}
#[cfg(test)]
mod tests{
 use super::*;
 #[test]fn companion_updater_versions(){assert!(version("v0.3.10")>version("0.3.9"));assert_eq!(version("0.3.1"),Some([0,3,1]));for s in ["0.3","0.03.1","0.3.1-alpha","0.3.1.2","../0.3.1","v-1.0.0"]{assert!(version(s).is_none());}}
 #[test]fn companion_updater_redirects(){for s in ["https://release-assets.githubusercontent.com/a","https://objects.githubusercontent.com/a"]{assert!(asset_host(&reqwest::Url::parse(s).unwrap()));}for s in ["http://release-assets.githubusercontent.com/a","https://release-assets.githubusercontent.com.evil.test/a","https://evil.test/a","https://user@release-assets.githubusercontent.com/a","https://release-assets.githubusercontent.com:444/a"]{assert!(!asset_host(&reqwest::Url::parse(s).unwrap()));}}
}
