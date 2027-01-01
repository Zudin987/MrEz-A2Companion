// Read-only incoming Global invitation layouts. No packet injection or raw storage.
// Evidence: Aion-2-Helper c676d28, Notifications.cs and NotificationVerification.cs;
// Companion's archived 09 92 decoder. Party-finder requests: TK-open-public e72c6d5
// StreamProcessor.kt (MIT), corroborated by Glass Cannon 253709f's Global 9707
// capture catalog. No verified ready-check or matchmaking start.
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{collections::VecDeque, sync::{Mutex, OnceLock, atomic::{AtomicBool, AtomicU64, Ordering}}, time::{Instant, Duration}};
use tauri::{Emitter, Manager};
use crate::app::AppState;
use crate::entity::job_class::JobClass;

const LABEL: &str = "party-notice";
const KEY: &str = "companion.partyNotifications.v1";
const POSITION_KEY: &str = "companion.partyNotificationPosition.v1";
const KINDS: [&str;10] = ["partyInvite","partyRequest","forceInvite","forceRequest","dungeonInvite","partyReady","forceReady","arenaReady","battlefieldReady","matchCancelled"];
const SOUNDS: [&str;6] = ["doublePing","softPop","crystalTap","digitalChirp","bellTick","arcadeBlip"];
const NOTICE_WIDTH: f64 = 410.0;
const NOTICE_ROW_STEP: f64 = 84.0;
const NOTICE_MIN_HEIGHT: f64 = 90.0;
const NOTICE_TOP: f64 = 80.0;
const NOTICE_MARGIN_X: f64 = 24.0;
const NOTICE_MARGIN_BOTTOM: f64 = 12.0;
const MAX_REQUESTS: usize = 128;
const PREFS_SCHEMA: u8 = 1;
#[derive(Clone, Serialize, Deserialize)]
#[serde(default, rename_all="camelCase")]
struct Prefs { schema: u8, enabled: bool, sound: bool, volume: u8, category_volumes:[Option<u8>;4], interval: u64, tone: String, events: [Rule;10] }
#[derive(Clone, Copy, Serialize, Deserialize)]
#[serde(default)]
struct Rule { enabled: bool, repeat: bool }
impl Default for Rule {
    fn default()->Self{Rule{enabled:true,repeat:false}}
}
impl Default for Prefs {
    fn default()->Self {
        let mut events=[Rule::default();10];
        // Only the party ready check repeats by default.
        events[5].repeat=true;
        // schema 0 marks unversioned (legacy) preferences for one-time default repair.
        Self{schema:0,enabled:true,sound:true,volume:65,interval:5,tone:SOUNDS[0].into(),events,category_volumes:[None;4]}
    }
}
impl Prefs {
    fn level(&self,kind:usize)->u8{
        let index=match kind{0|2|4=>0,1|3=>1,5|6=>2,7..=9=>3,_=>return self.volume};
        self.category_volumes[index].unwrap_or(self.volume).min(100)
    }
    fn normalized(mut self)->Self{
        if self.schema<PREFS_SCHEMA{
            // Older defaults repeated Force ready checks too. Repair that default
            // once; a later explicit opt-in is saved with the current schema.
            self.events[6].repeat=false;
            self.schema=PREFS_SCHEMA;
        }
        self.volume=self.volume.min(100);
        if ![1,3,5].contains(&self.interval){self.interval=5}
        if !SOUNDS.contains(&self.tone.as_str()){self.tone=SOUNDS[0].into()}
        self
    }
    fn allows(&self,kind:usize)->bool{self.enabled && self.events[kind].enabled}
}
#[derive(Clone, Debug, PartialEq, Eq)]
struct Invite { kind:usize, key:[u64;3], name:String, job:Option<String>, cp:Option<u32>, server:u16 }
fn le(data:&[u8])->u64{data.iter().enumerate().fold(0,|n,(i,b)|n|(u64::from(*b)<<(8*i)))}
fn classify(op:&[u8], b:&[u8])->Option<Invite>{
    if op==[7,0x97] {
        // Source layout: room u32, requester u64, class u32, two more u32 fields,
        // length-prefixed nickname, server u16 + four bytes, combat power u32.
        // Only a bounded, nonempty UTF-8 name and known world ID are accepted.
        if b.len()<36 || b.len()>160{return None}
        let room=le(&b[..4]);let requester=le(&b[4..12]);
        let n=usize::from(b[24]);let t=25+n;
        if room==0||requester==0||!(1..=72).contains(&n)||t+10>b.len(){return None}
        let server=le(&b[t..t+2]);
        if !(1000..=2999).contains(&server){return None}
        // Global 9707 carries an absolute server deadline after its fixed tail.
        // Keep the previously verified short layout as a legacy fallback.
        let expiry=match b.len()-t {
            23 if b[t+2..t+6]==[0;4] && b[t+10..t+14]==[0;4] => {
                let deadline=le(&b[t+15..t+23]);
                if deadline<1_000_000_000_000 || requester>>48!=server{return None}
                deadline
            },
            // A short legacy record without the full DBID high bits.
            // Do not silently treat a truncated Global application as legacy.
            10..=22 if requester>>48==0=>1,
            _=>return None,
        };
        let name=std::str::from_utf8(&b[25..t]).ok()?;
        if name.trim()!=name||name.is_empty()||name.chars().count()>24||name.chars().any(char::is_control){return None}
        return Some(Invite{kind:1,key:[room,if expiry==1{requester|(server<<48)}else{requester},expiry],name:name.into(),job:JobClass::from_roster_class(le(&b[12..16]) as u32).map(|j|format!("{j:?}")),cp:Some(le(&b[t+6..t+10]) as u32).filter(|v|*v>0),server:server as u16})
    }
    let (kind,s)=match op{[9,0x92]=>(0,0),[0x0e,0x97]=>(4,1),_=>return None};
    // b excludes opcode. Separate observed layouts, exact length and fixed tail checks.
    if b.len()<53+s || b.len()>124+s || (s==1 && b[8]!=0){return None}
    let n=b[28+s] as usize;
    let t=29+s+n;
    if !(1..=72).contains(&n)||t+23!=b.len(){return None}
    let server=&b[14+s..16+s];
    if server==[0,0] || &b[t..t+2]!=server || b[t+2..t+6]!=[0;4] || b[t+14]!=1{return None}
    let key=[le(&b[..8]),le(&b[8+s..14+s]),le(&b[t+15..t+23])];
    if key.contains(&0){return None}
    let name=std::str::from_utf8(&b[29+s..t]).ok()?;
    if name.trim()!=name || name.is_empty() || name.chars().count()>24 || name.chars().any(char::is_control){return None}
    Some(Invite{kind,key,name:name.into(),job:None,cp:None,server:le(server) as u16})
}
// 25 97: exact withdrawn character ID; 0B 97: accepted roster member's ID.
fn terminal_request(op:&[u8],body:&[u8])->Option<u64>{
    let id=match op{
        [0x25,0x97] if body.len()==8=>le(body),
        [0x0b,0x97] if body.len()>11 && (1..=12).contains(&body[1])=>{
            let n=usize::from(body[10]);
            let end=11+n;
            if !(1..=40).contains(&n)||body.len()<end+12{return None}
            let name=std::str::from_utf8(&body[11..end]).ok()?;
            if name.trim().is_empty()||name.chars().any(char::is_control){return None}
            let level=le(&body[end+4..end+8]);let gear=le(&body[end+8..end+12]);
            if !(1..=200).contains(&level)||gear>1_000_000{return None}
            let id=le(&body[2..10]);
            // Match the roster parser's repeated world and bounded CP tail.
            let tail=end+12;
            if !(tail..tail+10).any(|at|{
                let Some(record)=body.get(at..at+13) else{return false};
                let world=le(&record[..2]);let cp=le(&record[5..13]);
                (world==id>>48&&cp<=100_000_000)||((1000..=2999).contains(&world)&&(1..=4).contains(&record[4])&&(1..=100_000_000).contains(&cp))
            }){return None}
            id
        },
        _=>return None,
    };
    (id!=0&&(1000..=2999).contains(&(id>>48))).then_some(id)
}
fn server_now()->u64{
    // Compare deadlines to the current wall clock, not an older queued capture timestamp.
    (std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_millis().min(i64::MAX as u128) as i64).saturating_add(crate::server_clock::offset_ms()).max(0) as u64
}
fn expired(invite:&Invite,wall:u64)->bool{
    invite.kind==1&&invite.key[2]>=1_000_000_000_000&&invite.key[2]<=wall
}
#[derive(Clone,PartialEq,Eq)]
struct Session { port:u16, actor:i64, dbid:Option<u64>, server:u16, name:String, party:u64, finder:Option<u32>, epoch:u64, members:Vec<(String,u16)> }
struct Active { invite:Invite, id:u64, shown:Instant, next:Instant, cp_cached:bool }
// Candidate field equality only: never log names, IDs, values or raw packets.
#[derive(Clone)]
struct InviteProbe { name:String, server:u16, dbid:u64, token:u64, kind:usize, at:Instant, words:[u32;5] }
impl InviteProbe {
    fn new(i:&Invite,b:&[u8],at:Instant)->Option<Self>{
        if !matches!(i.kind,0|4)||!(1000..=2999).contains(&i.server){return None}
        let s=usize::from(i.kind==4);let t=29+s+usize::from(*b.get(28+s)?);
        let mut words=[0;5];
        for (n,at) in [16+s,20+s,24+s,t+6,t+10].into_iter().enumerate(){words[n]=le(b.get(at..at+4)?) as u32;}
        Some(Self{name:i.name.clone(),server:i.server,dbid:invite_dbid(i),token:i.key[2],kind:i.kind,at,words})
    }
    fn matches(&self,job:JobClass,cp:u32)->([bool;5],[bool;5]){
        (self.words.map(|v|JobClass::from_roster_class(v)==Some(job)),self.words.map(|v|cp>0&&v==cp))
    }
}
fn invite_dbid(i:&Invite)->u64{
    if matches!(i.kind,0|4){(u64::from(i.server)<<48)|i.key[1]}else{i.key[1]}
}
#[derive(Default)]
struct Runtime {
    prefs:Prefs, session:Option<Session>, active:Option<Active>,
    requests:Vec<Active>, seen:VecDeque<(usize,[u64;3],Instant)>, pending:VecDeque<(Invite,Instant)>, serial:u64,
    repeat_kind:Option<usize>, last_sound:Option<Instant>, identity_checked:Option<Instant>, preview_until:Option<Instant>, probes:VecDeque<InviteProbe>,
}
impl Runtime {
    fn sync(&mut self, session:Option<Session>)->bool{
        if self.session==session{return false}
        let mut visible=self.active.take().is_some();
        self.pending.clear();
        // A roster change is not a new finder listing. Keep applicants for the
        // same authenticated leader/room, but never carry them to another room.
        let same=self.session.as_ref().zip(session.as_ref()).is_some_and(|(a,b)|a.port==b.port&&a.actor==b.actor&&a.server==b.server&&a.name==b.name&&a.epoch==b.epoch&&a.dbid.zip(b.dbid).is_none_or(|(x,y)|x==y));
        let same_room=same&&self.session.as_ref().zip(session.as_ref()).is_some_and(|(a,b)|a.finder.is_some()&&a.finder==b.finder);
        let before=self.requests.len();
        self.requests.retain(|a|same_room&&a.invite.kind==1&&!session.as_ref().is_some_and(|s|s.members.iter().any(|(n,server)|n==&a.invite.name&&*server==a.invite.server)));
        visible|=before!=self.requests.len();
        if !same{self.seen.clear();self.last_sound=None;self.probes.clear();}
        else if !same_room{self.seen.retain(|(kind,_,_)|*kind!=1);}

        self.identity_checked=None;
        self.session=session; visible
    }
    fn activate(&mut self,invite:Invite,now:Instant){
        self.serial=self.serial.wrapping_add(1);
        self.active=Some(Active{invite,id:self.serial,shown:now,next:now+Duration::from_secs(self.prefs.interval),cp_cached:false});
    }
    fn expire_requests(&mut self,wall:u64)->bool{
        let before=self.requests.len();
        self.requests.retain(|a|!expired(&a.invite,wall));
        before!=self.requests.len()
    }
    fn resolve_request(&mut self,id:u64)->bool{
        let Some(room)=self.session.as_ref().and_then(|s|s.finder).map(u64::from) else{return false};
        let Some(index)=self.requests.iter().position(|a|a.invite.kind==1&&a.invite.key[0]==room&&a.invite.key[1]==id) else{return false};
        self.dismiss(self.requests[index].id,Instant::now())
    }
    fn accept(&mut self,invite:Invite,now:Instant)->bool{
        let Some(session)=self.session.as_ref() else{return false};
        if !self.prefs.allows(invite.kind)||session.dbid==Some(invite.key[1])||expired(&invite,server_now()){return false}
        // 9707 may be seen while browsing finder posts. Only our own room,
        // with the local player confirmed as leader, can yield a request toast.
        if invite.kind==1 && (session.finder.map(u64::from)!=Some(invite.key[0])||session.members.iter().any(|(n,server)|n==&invite.name&&*server==invite.server)){return false}
        self.seen.retain(|(_,_,at)|now.saturating_duration_since(*at)<Duration::from_secs(120));
        // A new application has a different server deadline. Do not let a
        // previous dismissal/expiry suppress it; ignore older retransmissions.
        if invite.kind==1 && invite.key[2]>=1_000_000_000_000 {
            if self.seen.iter().any(|(k,key,_)|*k==1&&key[..2]==invite.key[..2]&&key[2]>invite.key[2]){return false}
            if self.requests.iter().any(|a|a.invite.kind==1&&a.invite.key[..2]==invite.key[..2]&&a.invite.key[2]>invite.key[2]){return false}
            if self.requests.iter().any(|a|a.invite.kind==1&&a.invite.key[..2]==invite.key[..2]){return false}
        }
        // The short packet dedup window must not expire a live applicant.
        if self.requests.iter().any(|a|a.invite.kind==invite.kind&&a.invite.key==invite.key){return false}
        if matches!(invite.kind,1|3)&&self.requests.len()>=MAX_REQUESTS{return false}
        if self.seen.iter().any(|(k,key,_)|*k==invite.kind&&*key==invite.key)||self.active.as_ref().is_some_and(|a|a.invite.kind==invite.kind&&a.invite.key==invite.key){return false}
        if self.seen.len()>=128{self.seen.pop_front();}
        self.seen.push_back((invite.kind,invite.key,now));
        if matches!(invite.kind,1|3){
            self.serial=self.serial.wrapping_add(1);
            self.requests.push(Active{invite,id:self.serial,shown:now,next:now+Duration::from_secs(self.prefs.interval),cp_cached:false});
            return true
        }
        if self.active.is_none(){self.activate(invite,now);return true}
        if self.pending.len()>=8{self.pending.pop_front();}
        self.pending.push_back((invite,now));false
    }
    // Retransmissions can supply missing packet fields but must not add rows,
    // change arrival order, or play the initial sound again.
    fn refresh_request(&mut self,invite:&Invite)->bool{
        if !matches!(invite.kind,1|3){return false}
        let now=server_now();
        if expired(invite,now){return false}
        let Some(a)=self.requests.iter_mut().find(|a|a.invite.kind==invite.kind&&(a.invite.key==invite.key||
            (invite.kind==1&&invite.key[2]>=1_000_000_000_000&&a.invite.key[..2]==invite.key[..2]&&invite.key[2]>a.invite.key[2])))
            else{return false};
        let renewed=a.invite.key!=invite.key;
        if renewed{
            // A still-live request renewed by the server keeps its row and sound.
            a.invite.key=invite.key;
            if self.seen.len()>=128{self.seen.pop_front();}
            self.seen.push_back((invite.kind,invite.key,Instant::now()));
        }
        let id=a.id;
        // Refresh the UI even when class and CP did not change.
        renewed | self.enrich(id,invite.job.clone(),invite.cp)
    }
    fn advance(&mut self,now:Instant){
        self.active=None;
        while let Some((i,at))=self.pending.pop_front(){
            if self.prefs.allows(i.kind)&&now.saturating_duration_since(at)<Duration::from_secs(6){self.activate(i,now);break}
        }
    }
    fn dismiss(&mut self,id:u64,now:Instant)->bool{
        if let Some(i)=self.requests.iter().position(|a|a.id==id){
            let a=self.requests.remove(i);
            // Suppress delayed retransmissions after a local dismissal, even
            // when the original request arrived more than two minutes ago.
            self.seen.retain(|(k,key,_)|*k!=a.invite.kind||*key!=a.invite.key);
            if self.seen.len()>=128{self.seen.pop_front();}
            self.seen.push_back((a.invite.kind,a.invite.key,now));
            return true
        }
        if self.active.as_ref().is_none_or(|a|a.id!=id){return false}
        self.advance(now);true
    }
    // (visual changed, sound due). Called only from existing shared heartbeat.
    fn tick(&mut self,now:Instant)->(bool,bool){
        let before=self.requests.len();
        let prefs=&self.prefs;
        let wall=server_now();
        self.requests.retain(|a|prefs.allows(a.invite.kind)&&!expired(&a.invite,wall));
        let changed=before!=self.requests.len();
        self.repeat_kind=None;
        let mut due=false;
        for a in &mut self.requests{if prefs.events[a.invite.kind].repeat&&now>=a.next{a.next=now+Duration::from_secs(prefs.interval);due=true;self.repeat_kind=Some(a.invite.kind);}}
        let Some(a)=self.active.as_ref() else{return (changed,due)};
        if !self.prefs.allows(a.invite.kind)||(!self.prefs.events[a.invite.kind].repeat&&now.saturating_duration_since(a.shown)>=Duration::from_secs(6)){
            self.advance(now);if self.active.is_some(){self.repeat_kind=None;}return (true,due||self.active.is_some())
        }
        if self.prefs.events[a.invite.kind].repeat&&now>=a.next{
            let step=Duration::from_secs(self.prefs.interval);
            let active=self.active.as_mut().unwrap();
            let next=active.next+step;active.next=if next>now{next}else{now+step};
            self.repeat_kind=Some(active.invite.kind);return (changed,true)
        }
        (changed,due)
    }
    fn set(&mut self,p:Prefs,now:Instant)->bool{
        let interval_changed=self.prefs.interval!=p.interval;
        self.prefs=p;
        self.pending.retain(|(i,_)|self.prefs.allows(i.kind));
        if !self.prefs.enabled {
            let changed=self.sync(None);
            self.pending.clear();self.probes.clear();self.seen.clear();
            self.identity_checked=None;self.last_sound=None;self.repeat_kind=None;
            return changed|self.tick(now).0;
        }
        if interval_changed{for a in self.active.iter_mut().chain(self.requests.iter_mut()){a.next=now+Duration::from_secs(self.prefs.interval);}}
        self.tick(now).0
    }
    fn enrich(&mut self,id:u64,job:Option<String>,cp:Option<u32>)->bool{
        self.enrich_identity(id,job,cp,false)
    }
    fn enrich_identity(&mut self,id:u64,job:Option<String>,cp:Option<u32>,cached:bool)->bool{
        let Some(a)=self.active.iter_mut().chain(self.requests.iter_mut()).find(|a|a.id==id) else{return false};
        let mut changed=false;
        if a.invite.job.is_none() && job.is_some(){a.invite.job=job;changed=true;}
        if (a.invite.cp.is_none()||a.cp_cached&&!cached) && cp.is_some_and(|v|v>0){a.invite.cp=cp;a.cp_cached=cached;changed=true;}
        changed
    }
    fn sound_gate(&mut self,now:Instant)->bool{
        if self.last_sound.is_some_and(|t|now.saturating_duration_since(t)<Duration::from_millis(300)){return false}
        self.last_sound=Some(now);true
    }
    fn view(&self)->Value{
        let wall=server_now();
        let rows:Vec<_>=self.active.iter().chain(self.requests.iter()).map(|a|json!({"id":a.id,"kind":KINDS[a.invite.kind],"name":a.invite.name,"job":a.invite.job,"cp":a.invite.cp,"cpCached":a.cp_cached,"serverId":a.invite.server,"expiresInMs":(a.invite.kind==1&&a.invite.key[2]>=1_000_000_000_000).then(||a.invite.key[2].saturating_sub(wall)),"repeat":self.prefs.events[a.invite.kind].repeat,"queueFull":self.requests.len()>=MAX_REQUESTS})).collect();
        if rows.is_empty(){Value::Null}else{json!(rows)}
    }
    // Sample content is never inserted into the live queue or sound lifecycle.
    fn display_view(&mut self)->Value{
        let live=self.view();
        if !live.is_null(){self.preview_until=None;return live}
        if self.preview_until.is_some_and(|until|Instant::now()<until){
            json!([{"id":0,"kind":"partyRequest","name":"Preview player","job":"Cleric","cp":245800,"serverId":1506,"preview":true}])
        }else{Value::Null}
    }
}
static STATE:OnceLock<Mutex<Runtime>>=OnceLock::new();
fn runtime()->&'static Mutex<Runtime>{STATE.get_or_init(||Mutex::new(Runtime::default()))}
static INIT:OnceLock<()>=OnceLock::new();
static SESSION_EPOCH:AtomicU64=AtomicU64::new(0);
pub(crate) fn new_session(){SESSION_EPOCH.fetch_add(1,Ordering::Relaxed);}
static ENABLED:AtomicBool=AtomicBool::new(true);
fn init(app:&tauri::AppHandle){
    INIT.get_or_init(||{
        if let Some(state)=app.try_state::<AppState>(){
            let p=state.settings.get(KEY).and_then(|s|serde_json::from_str::<Prefs>(&s).ok()).unwrap_or_default().normalized();
            ENABLED.store(p.enabled,Ordering::Relaxed);
            runtime().lock().unwrap_or_else(|e|e.into_inner()).prefs=p;
        }
    });
}
fn session(app:&tauri::AppHandle)->Option<Session>{
    let s=app.try_state::<AppState>()?;
    if !s.data_storage.companion_pet_identity_ready(){return None}
    let mut members:Vec<_>=s.data_storage.get_party_members().into_iter().filter(|(_,m)|m.server_id!=0).map(|(name,m)|(name,m.server_id)).collect();
    members.sort_unstable();
    Some(Session{port:s.port_detector.current_port()?,actor:s.data_storage.local_player_id()?,dbid:s.data_storage.local_dbid(),server:s.data_storage.own_server(),name:s.data_storage.local_character_name()?,party:s.data_storage.party_generation(),finder:s.data_storage.companion_notification_finder_leader(),epoch:SESSION_EPOCH.load(Ordering::Relaxed),members})
}

// Original short synthesized PCM, played through the operating system without
// a new playback process or a persistent audio thread. Keep the currently
// playing PCM alive until the next PlaySound call replaces it.
#[cfg(windows)]
fn play(tone:&str,volume:u8){
    static PCM:OnceLock<Mutex<Option<Vec<u8>>>>=OnceLock::new();
    #[link(name="winmm")]
    unsafe extern "system" {fn PlaySoundW(sound:*const u16,module:isize,flags:u32)->i32;}
    let i=SOUNDS.iter().position(|s|*s==tone).unwrap_or(0);
    let next=wav(i,volume);
    let mut slot=PCM.get_or_init(||Mutex::new(None)).lock().unwrap_or_else(|e|e.into_inner());
    // SND_MEMORY | SND_ASYNC | SND_NODEFAULT. The old buffer remains alive
    // while PlaySound switches away from it; retain the new one on success.
    if unsafe{PlaySoundW(next.as_ptr().cast(),0,0x0004|0x0001|0x0002)}!=0{*slot=Some(next);}
}
#[cfg(not(windows))]
fn play(_: &str,_:u8){}
fn wav(index:usize,volume:u8)->Vec<u8>{
    const RATE:u32=22050;
    let count=RATE/4; let bytes=count*2;
    let mut out=Vec::with_capacity((44+bytes) as usize);
    out.extend(b"RIFF");out.extend((36+bytes).to_le_bytes());out.extend(b"WAVEfmt ");
    out.extend(16u32.to_le_bytes());out.extend(1u16.to_le_bytes());out.extend(1u16.to_le_bytes());
    out.extend(RATE.to_le_bytes());out.extend((RATE*2).to_le_bytes());out.extend(2u16.to_le_bytes());out.extend(16u16.to_le_bytes());out.extend(b"data");out.extend(bytes.to_le_bytes());
    for i in 0..count{
        let t=i as f32/RATE as f32;
        let (f,x,d,h)=match index{
            0=>if t<0.09{(1450.,t,0.09,0.)}else{(870.,t-0.12,0.10,0.)},
            1=>(480.,t,0.13,0.20),2=>(1850.,t,0.16,0.35),
            3=>(900.+t*3000.,t,0.16,0.15),4=>(1150.,t,0.22,0.45),
            _=>(650.+(t*40.).floor()*100.,t,0.18,0.30)
        };
        let env=if x>=0.&&x<d{(x/0.006).min(1.)*(1.-x/d).powi(2)}else{0.};
        let phase=std::f32::consts::TAU*f*x;
        let sample=((phase.sin()+h*(phase*2.01).sin())*env*7500.*(f32::from(volume.min(100))/100.).powi(2)) as i16;
        out.extend(sample.to_le_bytes());
    }
    out
}
// Session controls never change alert subscriptions or repeat deadlines.
static MASTER_VOLUME:AtomicU64=AtomicU64::new(100);
static OVERLAYS_HIDDEN:AtomicBool=AtomicBool::new(false);
pub(crate) fn overlays_hidden()->bool{OVERLAYS_HIDDEN.load(Ordering::Relaxed)}
fn sound(r:&mut Runtime,now:Instant,preview:bool){
    let kind=if preview{None}else{r.active.as_ref().map(|a|a.invite.kind)};
    play_alert(r,now,preview,kind);
}
fn play_alert(r:&mut Runtime,now:Instant,preview:bool,kind:Option<usize>){
    let level=kind.map_or(r.prefs.volume,|k|r.prefs.level(k));
    let volume=((u64::from(level)*MASTER_VOLUME.load(Ordering::Relaxed)+50)/100) as u8;
    if volume>0&&(preview||r.prefs.sound)&&r.sound_gate(now){play(&r.prefs.tone,volume)}
}
static REV:AtomicU64=AtomicU64::new(0);
static RENDERING:AtomicBool=AtomicBool::new(false);
fn notice_margin_x(work_width:f64)->f64{
    NOTICE_MARGIN_X.min(((work_width-160.0)/2.0).max(0.0))
}
fn notice_top(work_height:f64)->f64{
    if work_height>=NOTICE_TOP+NOTICE_MIN_HEIGHT+NOTICE_MARGIN_BOTTOM{NOTICE_TOP}else{4.0_f64.min((work_height-NOTICE_MIN_HEIGHT).max(0.0))}
}
fn notice_size(count:usize,work_width:f64,work_height:f64)->(f64,f64){
    let count=count.max(1) as f64;
    let width=NOTICE_WIDTH.min((work_width-notice_margin_x(work_width)*2.0).max(1.0));
    let desired=(count*NOTICE_ROW_STEP+6.0).max(NOTICE_MIN_HEIGHT);
    let max_height=(work_height-notice_top(work_height)-NOTICE_MARGIN_BOTTOM).max(1.0);
    (width,desired.min(max_height).max(1.0))
}
fn notice_origin(work:(i32,i32,u32,u32),scale:f64,width:f64,height:f64)->(i32,i32){
    let (wx,wy,ww,wh)=work;
    let scale=if scale.is_finite()&&scale>0.0{scale}else{1.0};
    let ww_i=ww as i32;let wh_i=wh as i32;
    let wpx=(width*scale).round().max(1.0) as i32;
    let hpx=(height*scale).round().max(1.0) as i32;
    let margin=(notice_margin_x(ww as f64/scale)*scale).round() as i32;
    let top=(notice_top(wh as f64/scale)*scale).round() as i32;
    let x=if ww_i>wpx{(wx+ww_i-wpx-margin).clamp(wx,wx+ww_i-wpx)}else{wx};
    let y=if wh_i>hpx{(wy+top).clamp(wy,wy+wh_i-hpx)}else{wy};
    (x,y)
}
fn layout_notice(app:&tauri::AppHandle,w:&tauri::WebviewWindow,count:usize){
    let saved=app.try_state::<AppState>().and_then(|s|s.settings.get(POSITION_KEY)).and_then(|s|serde_json::from_str::<(i32,i32)>(&s).ok());
    let monitor=saved.and_then(|(x,y)|app.available_monitors().ok()?.into_iter().find(|m|{let a=m.work_area();x>=a.position.x&&y>=a.position.y&&(x as i64)<a.position.x as i64+a.size.width as i64&&(y as i64)<a.position.y as i64+a.size.height as i64}))
        .or_else(||app.primary_monitor().ok().flatten()).or_else(||w.current_monitor().ok().flatten());
    if let Some(m)=monitor{
        let scale=m.scale_factor();
        let scale=if scale.is_finite()&&scale>0.0{scale}else{1.0};
        let area=m.work_area();
        let work=(area.position.x,area.position.y,area.size.width,area.size.height);
        let (width,height)=notice_size(count,area.size.width as f64/scale,area.size.height as f64/scale);
        let (x,y)=saved.map(|(x,y)|{
            let (wx,wy,ww,wh)=work;
            (x.clamp(wx,wx+(ww as i32-(width*scale).round() as i32).max(0)),y.clamp(wy,wy+(wh as i32-(height*scale).round() as i32).max(0)))
        }).unwrap_or_else(||notice_origin(work,scale,width,height));
        if let Err(e)=w.set_position(tauri::PhysicalPosition::new(x,y)){tracing::warn!("Party notification position failed: {e}");}
        if let Err(e)=w.set_size(tauri::LogicalSize::new(width,height)){tracing::warn!("Party notification resize failed: {e}");}
    }else{
        let height=notice_size(count,1920.0,1080.0).1;
        if let Err(e)=w.set_size(tauri::LogicalSize::new(NOTICE_WIDTH,height)){tracing::warn!("Party notification resize failed: {e}");}
    }
}
fn render(app:&tauri::AppHandle){
    REV.fetch_add(1,Ordering::SeqCst);
    if RENDERING.swap(true,Ordering::SeqCst){return}
    let app=app.clone();
    tauri::async_runtime::spawn(async move{
        loop{
            let revision=REV.load(Ordering::SeqCst);
            let view=if overlays_hidden(){Value::Null}else{runtime().lock().unwrap_or_else(|e|e.into_inner()).display_view()};
            if view.is_null(){
                if let Some(w)=app.get_webview_window(LABEL){let _=w.close();}
            }else{
                let creating=app.get_webview_window(LABEL).is_none();
                if creating{
                    let builder=crate::platform::window::share_process(tauri::WebviewWindowBuilder::new(&app,LABEL,tauri::WebviewUrl::App("party-notice.html".into())),crate::platform::ProcessGroup::Plugins)
                        .title("Party & Matchmaking").inner_size(NOTICE_WIDTH,NOTICE_MIN_HEIGHT).resizable(false).decorations(false).always_on_top(true).skip_taskbar(true).focused(false).focusable(false).transparent(true).shadow(false).visible(false).background_color(tauri::window::Color(0,0,0,0));
                    let front=crate::platform::window::front_window();
                    if let Ok(w)=builder.build(){
                        if let Err(e)=w.set_background_color(Some(tauri::window::Color(0,0,0,0))){tracing::warn!("Party notification transparency: {e}");}
                        crate::platform::window::joined(&w,crate::platform::ProcessGroup::Plugins);
                        crate::platform::window::never_activate(&w,front);
                    }
                }
                // Deliver before resizing/showing so an already-open webview never
                // misses the latest stack while the window changes size.
                if let Err(e)=app.emit_to(LABEL,"party-notice-changed",view.clone()){tracing::warn!("Party notification emit failed: {e}");}
                if let Some(w)=app.get_webview_window(LABEL){
                    let count=view.as_array().map_or(1,Vec::len);
                    if creating||!view.get(0).and_then(|v|v.get("preview")).and_then(Value::as_bool).unwrap_or(false){layout_notice(&app,&w,count);}
                    if let Err(e)=w.show(){tracing::warn!("Party notification show failed: {e}");}
                }
            }
            RENDERING.store(false,Ordering::SeqCst);
            if REV.load(Ordering::SeqCst)==revision||RENDERING.swap(true,Ordering::SeqCst){break}
        }
    });
}
pub(super) fn observe(app:&tauri::AppHandle,op:&[u8],body:&[u8]){
    if !matches!(op,[9,0x92]|[0x0e,0x97]|[7,0x97]|[0x25,0x97]|[0x0b,0x97]){return}
    init(app);
    if !ENABLED.load(Ordering::Relaxed){return}
    if matches!(op,[0x25,0x97]|[0x0b,0x97]){
        let Some(id)=terminal_request(op,body) else{return};
        let current=session(app);
        let mut r=runtime().lock().unwrap_or_else(|e|e.into_inner());
        if !r.prefs.enabled{return;}
        let changed=r.sync(current)|r.resolve_request(id);
        drop(r);
        if changed{render(app)}
        return
    }
    let Some(i)=classify(op,body) else{tracing::debug!("Party notification packet rejected by classifier: {:?}",op);return};
    let identity=i.clone();
    let session=session(app);
    let now=Instant::now();
    let mut r=runtime().lock().unwrap_or_else(|e|e.into_inner());
    if !r.prefs.enabled{return;}
    let changed=r.sync(session)|r.expire_requests(server_now());
    let kind=i.kind;
    let refreshed=r.refresh_request(&i);
    let added=r.accept(i,now);
    tracing::debug!("Party notification kind={kind} accepted={added} session_ready={} session_changed={changed}",r.session.is_some());
    if added{play_alert(&mut r,now,false,Some(kind));if let Some(probe)=InviteProbe::new(&identity,body,now){if r.probes.len()>=8{r.probes.pop_front();}r.probes.push_back(probe);}}
    let enrichment=if added{Some((r.serial,r.session.clone()))}else{None};
    drop(r);
    if changed||added||refreshed{render(app)}
    // Identity is cosmetic: never block packet processing or initial delivery.
    if let Some((id,expected_session))=enrichment{
        let app=app.clone();
        tauri::async_runtime::spawn_blocking(move||{
            let Some(state)=app.try_state::<AppState>() else{return};
            let (job,cp,cached)=state.data_storage.companion_notification_identity(&identity.name,identity.server,invite_dbid(&identity),matches!(identity.kind,0|4));
            let mut r=runtime().lock().unwrap_or_else(|e|e.into_inner());
            if r.session!=expected_session{return}
            let updated=r.enrich_identity(id,job,cp,cached);
            drop(r);
            if updated{render(&app)}
        });
    }
}
pub(super) fn heartbeat(app:&tauri::AppHandle,connected:bool){
    init(app);
    if !ENABLED.load(Ordering::Relaxed){return;}
    // No work when idle; once active, existing host heartbeat checks context
    // and schedules repeats without an additional polling loop.
    if runtime().lock().unwrap_or_else(|e|e.into_inner()).session.is_none(){return}
    let s=if connected{session(app)}else{None};
    let now=Instant::now();
    let mut r=runtime().lock().unwrap_or_else(|e|e.into_inner());
    if !r.prefs.enabled{return;}
    let reset=r.sync(s);
    if reset{tracing::debug!("Party notification session reset cleared visible notifications");}
    let (changed,due)=r.tick(now);
    if due{let kind=r.repeat_kind.or_else(||r.active.as_ref().map(|a|a.invite.kind));play_alert(&mut r,now,false,kind)}
    // An invitation may arrive before the sender's identity is observed. Retry
    // unresolved cosmetics on the existing heartbeat, including promoted invites.
    let missing:Vec<_>=if r.identity_checked.is_none_or(|at|now.saturating_duration_since(at)>=Duration::from_secs(1)){
        r.identity_checked=Some(now);
        r.active.iter().chain(r.requests.iter()).filter(|a|a.invite.job.is_none()||a.invite.cp.is_none()||a.cp_cached).map(|a|(a.id,a.invite.name.clone(),a.invite.server,invite_dbid(&a.invite),matches!(a.invite.kind,0|4))).collect()
    }else{Vec::new()};
    r.probes.retain(|p|now.saturating_duration_since(p.at)<Duration::from_secs(60));
    let probes:Vec<_>=r.probes.iter().filter(|p|r.session.as_ref().is_some_and(|s|s.members.iter().any(|(n,server)|n==&p.name&&*server==p.server))).cloned().collect();
    let expected_session=r.session.clone();
    let active=r.active.is_some()||!r.requests.is_empty();
    let recover=active&&!overlays_hidden()&&app.get_webview_window(LABEL).is_none_or(|w|!w.is_visible().unwrap_or(false));
    drop(r);
    let mut enriched=false;
    if !missing.is_empty(){if let Some(state)=app.try_state::<AppState>(){
        for (id,name,server,dbid,allow_cached) in missing{
            let (job,cp,cached)=state.data_storage.companion_notification_identity(&name,server,dbid,allow_cached);
            if job.is_none()&&cp.is_none(){continue}
            let mut r=runtime().lock().unwrap_or_else(|e|e.into_inner());
            if r.session!=expected_session{break}
            enriched|=r.enrich_identity(id,job,cp,cached);
        }
    }}
    if !probes.is_empty(){if let Some(state)=app.try_state::<AppState>(){
        for p in probes{
            let Some((job,cp))=state.data_storage.companion_notification_probe(&p.name,p.server,p.dbid) else{continue};
            let mut r=runtime().lock().unwrap_or_else(|e|e.into_inner());
            if r.session!=expected_session{break}
            if let Some(index)=r.probes.iter().position(|q|q.dbid==p.dbid&&q.kind==p.kind&&q.token==p.token){
                r.probes.remove(index);
                let (class_matches,cp_matches)=p.matches(job,cp);
                tracing::info!("Invitation field comparison kind={} candidates=[prefix1,prefix2,prefix3,tail1,tail2] class_matches={:?} cp_matches={:?}",p.kind,class_matches,cp_matches);
            }
        }
    }}
    if reset||changed||recover||enriched{render(app)}
}
#[tauri::command]
pub fn companion_presentation(app:tauri::AppHandle,window:tauri::WebviewWindow,volume:u8,hidden:bool)->Result<(),String>{
    if window.label()!="settings"{return Err("Settings window required".into())}
    MASTER_VOLUME.store(u64::from(volume.min(100)),Ordering::Relaxed);
    if OVERLAYS_HIDDEN.swap(hidden,Ordering::Relaxed)!=hidden{
        crate::game_menus::apply(&app);
        render(&app);
    }
    Ok(())
}
#[tauri::command]
pub fn companion_party_preferences(app:tauri::AppHandle,window:tauri::WebviewWindow, prefs:Option<Value>)->Result<Value,String>{
    if window.label()!="settings"{return Err("Settings window required".into())}
    init(&app);
    let mut r=runtime().lock().unwrap_or_else(|e|e.into_inner());
    if let Some(v)=prefs{
        let p=serde_json::from_value::<Prefs>(v).map_err(|e|e.to_string())?.normalized();
        let state=app.try_state::<AppState>().ok_or("Not ready")?;
        state.settings.set(KEY,&serde_json::to_string(&p).map_err(|e|e.to_string())?);
        ENABLED.store(p.enabled,Ordering::Relaxed);
        let now=Instant::now();
        if r.set(p,now)&&r.active.is_some(){sound(&mut r,now,false)}
    }
    let value=serde_json::to_value(&r.prefs).map_err(|e|e.to_string())?;
    drop(r);render(&app);Ok(value)
}
#[tauri::command]
pub fn companion_party_preview(app:tauri::AppHandle,window:tauri::WebviewWindow)->Result<(),String>{
    if window.label()!="settings"{return Err("Settings window required".into())}
    init(&app);sound(&mut runtime().lock().unwrap_or_else(|e|e.into_inner()),Instant::now(),true);Ok(())
}
fn save_preview_position(app:&tauri::AppHandle,window:&tauri::WebviewWindow){
    if let (Ok(p),Some(state))=(window.outer_position(),app.try_state::<AppState>()){
        if let Ok(value)=serde_json::to_string(&(p.x,p.y)){state.settings.set(POSITION_KEY,&value);}
    }
}
#[tauri::command]
pub fn companion_party_overlay_preview(app:tauri::AppHandle,window:tauri::WebviewWindow,action:String)->Result<(),String>{
    init(&app);
    match (window.label(),action.as_str()){
        ("settings","start")=>{
            let mut r=runtime().lock().unwrap_or_else(|e|e.into_inner());
            if !r.view().is_null(){return Err("Dismiss live notifications before previewing their position.".into())}
            if r.preview_until.is_some_and(|until|Instant::now()<until){return Ok(())}
            let until=Instant::now()+Duration::from_secs(30);
            r.preview_until=Some(until);drop(r);render(&app);
            tauri::async_runtime::spawn(async move{
                tokio::time::sleep(Duration::from_secs(30)).await;
                let mut r=runtime().lock().unwrap_or_else(|e|e.into_inner());
                if r.preview_until!=Some(until){return}
                r.preview_until=None;
                // Expiry never dismisses or changes a live notification.
                drop(r);render(&app);
            });
            Ok(())
        },
        (LABEL,"drag"|"finish")=>{
            let mut r=runtime().lock().unwrap_or_else(|e|e.into_inner());
            if !r.view().is_null()||!r.preview_until.is_some_and(|until|Instant::now()<until){return Err("Preview is no longer active.".into())}
            if action=="drag"{drop(r);crate::platform::window::start_drag(&window);}
            else{r.preview_until=None;drop(r);save_preview_position(&app,&window);render(&app);}
            Ok(())
        },
        _=>Err("Invalid notification preview action".into())
    }
}
#[tauri::command]
pub fn companion_party_notice(app:tauri::AppHandle,window:tauri::WebviewWindow,id:Option<u64>)->Result<Value,String>{
    if window.label()!=LABEL{return Err("Notification window required".into())}
    let mut r=runtime().lock().unwrap_or_else(|e|e.into_inner());
    let now=Instant::now();
    let was_active=r.active.as_ref().map(|a|a.id);
    let changed=id.is_some_and(|id|r.dismiss(id,now));
    // Only a newly promoted pending invitation gets a fresh sound cue.
    if changed&&r.active.as_ref().map(|a|a.id)!=was_active&&r.active.is_some(){sound(&mut r,now,false)}
    let view=r.display_view();drop(r);
    if changed{render(&app)}
    Ok(view)
}

#[cfg(test)]
mod tests{
    use super::*;
    fn fixture(d:bool)->Vec<u8>{
        let s=usize::from(d);let n=b"Player";let t=29+s+n.len();let mut b=vec![0;t+23];
        b[0]=1;b[8+s]=2;b[14+s]=3;b[28+s]=n.len() as u8;b[29+s..t].copy_from_slice(n);
        b[t]=3;b[t+14]=1;b[t+15]=4;b
    }
    fn local()->Session{Session{port:1,actor:7,dbid:Some(7),server:3,name:"Local".into(),party:1,finder:Some(1),epoch:0,members:vec![]}}
    #[test]fn companion_notification_classification(){
        for (op,d,k) in [([9,0x92],false,0),([0x0e,0x97],true,4)]{
            let mut b=fixture(d);assert_eq!(classify(&op,&b).unwrap().kind,k);
            assert!(classify(&op,&b[..b.len()-1]).is_none());let t=35+usize::from(d);b[t+14]=0;assert!(classify(&op,&b).is_none());
        }
        assert!(classify(&[1,2],&fixture(false)).is_none());
    }
    #[test]fn companion_notification_finder_request(){
        let mut b=vec![0;41];b[0]=1;b[4]=22;b[24]=6;b[25..31].copy_from_slice(b"Player");b[31..33].copy_from_slice(&1301u16.to_le_bytes());
        b[12..16].copy_from_slice(&32u32.to_le_bytes());b[37..41].copy_from_slice(&185420u32.to_le_bytes());
        let request=classify(&[7,0x97],&b).unwrap();assert_eq!(request.kind,1);
        assert_eq!(request.job.as_deref(),Some("Cleric"));assert_eq!(request.cp,Some(185420));assert_eq!(request.server,1301);
        for (code,expected) in [(5,"Gladiator"),(12,"Templar"),(14,"Ranger"),(17,"Assassin"),(22,"Elementalist"),(28,"Sorcerer"),(36,"Chanter")]{
            b[12..16].copy_from_slice(&(code as u32).to_le_bytes());assert_eq!(classify(&[7,0x97],&b).unwrap().job.as_deref(),Some(expected));
        }
        b[12..16].copy_from_slice(&999u32.to_le_bytes());assert!(classify(&[7,0x97],&b).unwrap().job.is_none());
        assert!(classify(&[7,0x97],&b[..40]).is_none());
        let mut r=Runtime::default();let now=Instant::now();let mut s=local();s.finder=None;r.sync(Some(s.clone()));assert!(!r.accept(request.clone(),now));
        s.finder=Some(2);r.sync(Some(s.clone()));assert!(!r.accept(request.clone(),now));
        s.finder=Some(1);r.sync(Some(s));assert!(r.accept(request.clone(),now));assert!(!r.accept(request,now));
        let id=r.requests[0].id;assert!(!r.enrich(id,Some("Ranger".into()),Some(1)));
        assert_eq!(r.requests[0].invite.job.as_deref(),Some("Cleric"));assert_eq!(r.requests[0].invite.cp,Some(185420));
        assert_eq!(r.view()[0]["serverId"],1301);assert!(r.view()[0]["expiresInMs"].is_null());
    }
    #[test]fn companion_notification_global_deadline_and_terminal(){
        let wall=server_now();let now=Instant::now();
        let mut b=vec![0;54];b[0]=1;
        let first=(1301u64<<48)|0x010203040506;
        b[4..12].copy_from_slice(&first.to_le_bytes());
        b[24]=6;b[25..31].copy_from_slice(b"Player");
        b[31..33].copy_from_slice(&1301u16.to_le_bytes());
        b[37..41].copy_from_slice(&185420u32.to_le_bytes());
        let deadline=wall+24_320;
        b[46..54].copy_from_slice(&deadline.to_le_bytes());
        let i=classify(&[7,0x97],&b).unwrap();
        assert_eq!(i.key,[1,first,deadline]);
        for len in 41..54{assert!(classify(&[7,0x97],&b[..len]).is_none());}
        assert!(!expired(&i,deadline-1));assert!(expired(&i,deadline));
        let mut r=Runtime::default();r.sync(Some(local()));
        assert!(r.accept(i.clone(),now));assert!(!r.accept(i.clone(),now));
        let view=r.view();assert_eq!(view[0]["serverId"],1301);assert!(view[0]["expiresInMs"].as_u64().is_some_and(|ms|ms>0&&ms<=24_320));
        let mut j=i.clone();j.key[1]^=1u64<<40;assert!(r.accept(j.clone(),now));
        assert_eq!(terminal_request(&[0x25,0x97],&first.to_le_bytes()),Some(first));
        assert!(terminal_request(&[0x25,0x97],&first.to_le_bytes()[..7]).is_none());
        assert!(terminal_request(&[0x09,0x97],&first.to_le_bytes()).is_none());
        assert!(r.resolve_request(first));assert_eq!(r.requests.len(),1);
        assert!(!r.accept(i.clone(),now));
        let mut reapplied=i.clone();reapplied.key[2]+=1000;
        assert!(r.accept(reapplied.clone(),now));assert!(!r.accept(i,now));
        let serial=r.requests.last().unwrap().id;reapplied.key[2]+=1000;
        assert!(r.refresh_request(&reapplied));assert_eq!(r.requests.last().unwrap().id,serial);assert!(!r.accept(reapplied.clone(),now));
        assert!(!r.refresh_request(&reapplied));
        assert_eq!(r.requests.last().unwrap().invite.key[2],deadline+2000);
        let mut joined=vec![0,1];joined.extend(j.key[1].to_le_bytes());joined.push(6);joined.extend(b"Player");
        assert!(terminal_request(&[0x0b,0x97],&joined).is_none());
        joined.extend(32u32.to_le_bytes());joined.extend(45u32.to_le_bytes());joined.extend(3000u32.to_le_bytes());
        joined.extend(1301u16.to_le_bytes());joined.extend([0,0,1]);joined.extend(185420u64.to_le_bytes());
        assert_eq!(terminal_request(&[0x0b,0x97],&joined),Some(j.key[1]));
        assert!(r.resolve_request(j.key[1]));assert!(!r.expire_requests(deadline));
        assert!(!r.expire_requests(deadline+1000));assert!(r.expire_requests(deadline+2000));assert!(r.requests.is_empty());
        let mut wrong=b.clone();wrong[33]=1;assert!(classify(&[7,0x97],&wrong).is_none());
    }
    #[test]fn companion_notification_cached_identity_and_probe(){
        let mut b=fixture(false);let t=35;
        b[14..16].copy_from_slice(&1506u16.to_le_bytes());b[t..t+2].copy_from_slice(&1506u16.to_le_bytes());
        b[16..20].copy_from_slice(&32u32.to_le_bytes());b[t+6..t+10].copy_from_slice(&185420u32.to_le_bytes());
        let i=classify(&[9,0x92],&b).unwrap();assert!(i.job.is_none()&&i.cp.is_none());
        let now=Instant::now();let p=InviteProbe::new(&i,&b,now).unwrap();
        assert_eq!(p.matches(JobClass::Cleric,185420),([true,false,false,false,false],[false,false,false,true,false]));
        let mut r=Runtime::default();r.sync(Some(local()));assert!(r.accept(i,now));let id=r.serial;
        assert!(r.enrich_identity(id,Some("Cleric".into()),Some(185420),true));assert_eq!(r.view()[0]["cpCached"],true);
        assert!(!r.enrich_identity(id,None,Some(185420),true));
        assert!(r.enrich_identity(id,None,Some(186000),false));assert_eq!(r.view()[0]["cpCached"],false);assert_eq!(r.view()[0]["cp"],186000);
    }
    #[test]fn companion_notification_late_identity(){
        let now=Instant::now();let mut r=Runtime::default();r.sync(Some(local()));
        let invite=classify(&[9,0x92],&fixture(false)).unwrap();assert!(r.accept(invite,now));
        let id=r.serial;assert!(r.enrich(id,Some("Fighter".into()),Some(123456)));
        assert_eq!(r.view()[0]["job"],"Fighter");assert_eq!(r.view()[0]["cp"],123456);
        assert!(r.dismiss(id,now));assert!(!r.enrich(id,Some("Cleric".into()),None));
    }
    #[test]fn companion_notification_request_stack(){
        let now=Instant::now();let mut r=Runtime::default();r.sync(Some(local()));
        let mut i=classify(&[9,0x92],&fixture(false)).unwrap();i.kind=1;i.cp=Some(123456);
        assert!(r.accept(i.clone(),now));i.key[1]+=1;assert!(r.accept(i.clone(),now));assert!(!r.accept(i,now));
        assert_eq!(r.view().as_array().unwrap().len(),2);let id=r.requests[0].id;assert!(r.dismiss(id,now));assert_eq!(r.requests.len(),1);
        assert_eq!(r.tick(now+Duration::from_secs(6)),(false,false));assert_eq!(r.requests.len(),1);
        assert_eq!(r.tick(now+Duration::from_millis(14_999)),(false,false));assert_eq!(r.requests.len(),1);
        assert_eq!(r.tick(now+Duration::from_secs(15)),(false,false));assert_eq!(r.requests.len(),1);
    }
    #[test]fn companion_notification_resolves_only_confirmed_same_server_member(){
        let now=Instant::now();let mut r=Runtime::default();let mut s=local();r.sync(Some(s.clone()));
        let mut i=classify(&[9,0x92],&fixture(false)).unwrap();i.kind=1;
        assert!(r.accept(i.clone(),now));
        s.party+=1;s.members.push((i.name.clone(),i.server+1));
        assert!(!r.sync(Some(s.clone())));assert_eq!(r.requests.len(),1);
        s.party+=1;s.members.push((i.name.clone(),i.server));
        assert!(r.sync(Some(s)));assert!(r.requests.is_empty());
        assert!(!r.accept(i,now+Duration::from_secs(121)));
    }
    #[test]fn companion_notification_queue_overflow_and_session(){
        let now=Instant::now();let mut r=Runtime::default();let mut s=local();r.sync(Some(s.clone()));
        let mut i=classify(&[9,0x92],&fixture(false)).unwrap();i.kind=1;
        for n in 0..MAX_REQUESTS{
            i.key[1]=100+n as u64;i.name=format!("Player {n}");
            assert!(r.accept(i.clone(),now));
        }
        let first=r.requests[0].id;let last=r.requests[MAX_REQUESTS-1].id;
        i.key[1]+=1;assert!(!r.accept(i.clone(),now));assert_eq!(r.requests.len(),MAX_REQUESTS);
        assert_eq!(r.requests[0].id,first);assert_eq!(r.requests[MAX_REQUESTS-1].id,last);
        assert_eq!(r.view()[0]["queueFull"],true);
        assert_eq!(r.tick(now+Duration::from_secs(121)),(false,false));
        let mut repeated=r.requests[0].invite.clone();repeated.cp=Some(245800);
        assert!(r.refresh_request(&repeated));assert!(!r.accept(repeated.clone(),now+Duration::from_secs(121)));
        assert_eq!(r.requests[0].id,first);assert_eq!(r.requests[0].invite.cp,Some(245800));
        assert!(!r.enrich(first,None,Some(1)));
        s.party+=1;assert!(!r.sync(Some(s.clone())));assert_eq!(r.requests.len(),MAX_REQUESTS);
        assert!(r.dismiss(first,now+Duration::from_secs(122)));
        assert!(!r.accept(repeated.clone(),now+Duration::from_secs(123)));
        assert!(!r.enrich(first,Some("Cleric".into()),None));
        assert!(r.accept(i,now+Duration::from_secs(123)));
        assert_eq!(r.requests[0].invite.name,"Player 1");
        s.finder=Some(2);assert!(r.sync(Some(s.clone())));assert!(r.requests.is_empty());
        repeated.key[0]=2;assert!(r.accept(repeated.clone(),now+Duration::from_secs(124)));
        s.epoch+=1;assert!(r.sync(Some(s.clone())));assert!(r.requests.is_empty());
        assert!(r.accept(repeated.clone(),now+Duration::from_secs(125)));
        assert!(r.sync(None));assert!(r.view().is_null());
        r.sync(Some(s));assert!(r.accept(repeated,now+Duration::from_secs(126)));
        let mut p=r.prefs.clone();p.events[1].enabled=false;assert!(r.set(p,now+Duration::from_secs(127)));assert!(r.view().is_null());
    }
    #[test]fn companion_notification_lifecycle(){
        let now=Instant::now();let i=classify(&[9,0x92],&fixture(false)).unwrap();let mut r=Runtime::default();
        assert!(!r.accept(i.clone(),now));r.sync(Some(local()));let mut own=i.clone();own.key[1]=7;assert!(!r.accept(own,now));assert!(r.accept(i.clone(),now));assert!(!r.accept(i.clone(),now));
        assert!(!r.dismiss(999,now));let id=r.active.as_ref().unwrap().id;assert!(r.dismiss(id,now));assert!(!r.accept(i.clone(),now));
        let mut j=i.clone();j.key[2]+=1;assert!(r.accept(j,now));assert!(r.tick(now+Duration::from_secs(6)).0);
        r.prefs.events[0].repeat=true;r.prefs.interval=1;let mut j=i.clone();j.key[2]+=2;assert!(r.accept(j,now));
        assert_eq!(r.tick(now+Duration::from_millis(999)),(false,false));assert_eq!(r.tick(now+Duration::from_secs(1)),(false,true));
        for interval in [3,5]{r.prefs.interval=interval;let mut j=i.clone();j.key[2]+=interval+10;r.active=None;assert!(r.accept(j,now));assert!(!r.tick(now+Duration::from_secs(interval-1)).1);assert!(r.tick(now+Duration::from_secs(interval)).1);}
        assert!(r.sync(None));assert!(r.active.is_none());assert!(r.pending.is_empty());
        r.sync(Some(local()));assert!(r.accept(i,now));let mut p=r.prefs.clone();p.enabled=false;r.set(p,now);assert!(r.active.is_none());assert!(r.session.is_none());assert!(r.seen.is_empty());assert!(r.pending.is_empty());
    }
    #[test]fn companion_notification_delivery_without_identity(){
        let now=Instant::now();let mut r=Runtime::default();r.sync(Some(local()));
        let i=classify(&[9,0x92],&fixture(false)).unwrap();
        assert!(r.accept(i,now));assert!(r.sound_gate(now));
        let id=r.serial;assert_eq!(r.view()[0]["name"],"Player");
        assert!(!r.enrich(id,None,None));
        assert!(r.enrich(id,Some("Cleric".into()),Some(123456)));
        assert_eq!(r.view()[0]["cp"],123456);
        assert!(r.dismiss(id,now));assert!(!r.enrich(id,Some("Cleric".into()),None));
    }
    #[test]fn companion_notification_defaults_and_audio(){
        let p=Prefs::default();assert_eq!(p.events.iter().filter(|r|r.repeat).count(),1);assert!(p.events[5].repeat);assert!(!p.events[6].repeat);assert_eq!(p.interval,5);assert_eq!(p.volume,65);
        let p=p.normalized();assert_eq!(p.schema,PREFS_SCHEMA);
        let saved=serde_json::to_string(&p).unwrap();let p:Prefs=serde_json::from_str::<Prefs>(&saved).unwrap().normalized();assert!(p.events[5].repeat);assert!(!p.events[6].repeat);
        let mut r=Runtime::default();let now=Instant::now();assert!(r.sound_gate(now));assert!(!r.sound_gate(now+Duration::from_millis(299)));assert!(r.sound_gate(now+Duration::from_millis(300)));
        let mut legacy=serde_json::to_value(Prefs::default()).unwrap();legacy.as_object_mut().unwrap().remove("volume");let legacy=serde_json::from_value::<Prefs>(legacy).unwrap().normalized();assert_eq!(legacy.volume,65);assert_eq!(legacy.schema,PREFS_SCHEMA);
        let partial:Prefs=serde_json::from_str::<Prefs>("{\"volume\":40}").unwrap().normalized();assert_eq!(partial.volume,40);
        assert_eq!(partial.level(9),40);
        let mut custom=partial.clone();custom.category_volumes=[Some(0),None,Some(75),Some(100)];
        let saved:Prefs=serde_json::from_value(serde_json::to_value(custom).unwrap()).unwrap();
        assert_eq!((0..10).map(|i|saved.level(i)).collect::<Vec<_>>(),vec![0,40,0,40,0,75,75,100,100,100]);
        assert!(partial.events[5].repeat);assert!(!partial.events[6].repeat);
        let rules:Prefs=serde_json::from_str::<Prefs>("{\"events\":[{},{},{},{},{},{},{},{},{},{}]}").unwrap().normalized();assert!(rules.events[0].enabled);assert!(!rules.events[5].repeat);
        let old=serde_json::from_str::<Prefs>("{\"events\":[{\"enabled\":true,\"repeat\":false},{\"enabled\":true,\"repeat\":false},{\"enabled\":true,\"repeat\":false},{\"enabled\":true,\"repeat\":false},{\"enabled\":true,\"repeat\":false},{\"enabled\":true,\"repeat\":true},{\"enabled\":true,\"repeat\":true},{\"enabled\":true,\"repeat\":false},{\"enabled\":true,\"repeat\":false},{\"enabled\":true,\"repeat\":false}]}").unwrap().normalized();assert!(old.events[5].repeat);assert!(!old.events[6].repeat);
        let mut opt_in=old.clone();opt_in.events[6].repeat=true;let opt_in=serde_json::from_str::<Prefs>(&serde_json::to_string(&opt_in).unwrap()).unwrap().normalized();assert!(opt_in.events[6].repeat,"explicit opt-in survives after schema upgrade");
        let muted=wav(0,0);assert!(muted[44..].iter().all(|b|*b==0));assert_ne!(wav(0,25),wav(0,100));
        for i in 0..6{let w=wav(i,100);assert_eq!(&w[..4],b"RIFF");assert_eq!(w.len(),44+2*(22050/4));}
    }
    #[test]fn only_party_ready_repeats_by_default(){
        let now=Instant::now();let mut r=Runtime::default();r.sync(Some(local()));
        let mut ready=classify(&[9,0x92],&fixture(false)).unwrap();ready.kind=5;
        assert!(r.accept(ready,now));
        assert_eq!(r.tick(now+Duration::from_secs(5)),(false,true));
        let id=r.active.as_ref().unwrap().id;assert!(r.dismiss(id,now));
        let mut force=classify(&[9,0x92],&fixture(false)).unwrap();force.kind=6;force.key[2]+=1;
        assert!(r.accept(force,now));
        assert_eq!(r.tick(now+Duration::from_secs(5)),(false,false));
        assert_eq!(r.tick(now+Duration::from_secs(6)),(true,false));assert!(r.active.is_none());
    }
    #[test]fn companion_notification_preview_is_not_a_live_request(){
        let mut r=Runtime::default();
        r.preview_until=Some(Instant::now()+Duration::from_secs(30));
        assert!(r.view().is_null());
        assert_eq!(r.display_view()[0]["preview"],true);
        assert!(r.active.is_none()&&r.requests.is_empty());
        let now=Instant::now();r.sync(Some(local()));
        assert!(r.accept(classify(&[9,0x92],&fixture(false)).unwrap(),now));
        assert!(r.display_view()[0].get("preview").is_none());
        assert!(r.preview_until.is_none());
        let id=r.active.as_ref().unwrap().id;assert!(r.dismiss(id,now));
        r.preview_until=Some(Instant::now()-Duration::from_secs(1));
        assert!(r.display_view().is_null());
    }
    #[test]fn companion_notification_window_layout(){
        assert_eq!(notice_size(1,1920.0,1040.0),(410.0,90.0));
        assert_eq!(notice_size(2,1920.0,1040.0),(410.0,174.0));
        let (w,h)=notice_size(128,1366.0,728.0);assert_eq!(w,410.0);assert!(h>0.0&&h<=728.0-80.0-12.0+0.001);
        let (w,h)=notice_size(2,400.0,250.0);assert!(w<=400.0);assert!(h<=250.0-80.0-12.0+0.001);assert!(h>0.0);
        assert_eq!(notice_size(3,400.0,250.0).1,notice_size(2,400.0,250.0).1);
        assert_eq!(notice_origin((0,0,1920,1040),1.0,410.0,90.0),(1920-410-24,80));
        assert_eq!(notice_origin((0,0,1920,1040),1.5,410.0,90.0),(1920-615-36,120));
        assert_eq!(notice_origin((-1920,0,1920,1040),1.0,410.0,90.0),(-434,80));
        let (w,h)=notice_size(2,300.0,200.0);let (x,y)=notice_origin((0,0,300,200),1.0,w,h);assert!(x>=0&&y>=0&&x as f64+w<=300.0&&y as f64+h<=200.0);
    }
}
