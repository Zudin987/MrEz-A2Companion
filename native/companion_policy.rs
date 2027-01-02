//! MrEz A2Companion: native gate, before decode. Map transitions always pass.
pub const MAX_PENDING: usize = 256;
pub const MAX_PENDING_BYTES: usize = 2 * 1024 * 1024;
pub const MAX_EVENT_BYTES: usize = 256 * 1024;
pub fn fits(count: usize, bytes: usize, next: usize) -> bool {
    count < MAX_PENDING && next <= MAX_EVENT_BYTES &&
        bytes.checked_add(next).is_some_and(|v| v <= MAX_PENDING_BYTES)
}
pub fn map_event(event: &str) -> bool {
    matches!(event, "decoded:raid-map-loaded" | "decoded:shop-map-loaded" |
        "decoded:map-loaded" | "decoded:map" | "decoded:map-position" | "decoded:party-invite" | "blackMarket")
}
pub fn raid_mechanic_event(event:&str)->bool {
    matches!(event,"decoded:boss-cast"|"decoded:boss-skill"|"decoded:boss-buff-added"|"decoded:boss-wave"|"decoded:boss-buff-changed"|"decoded:boss-self-buff-added"|"decoded:boss-self-buff-changed"|"decoded:boss-buff-removed"|"decoded:boss-buffs-removed-plain"|"decoded:boss-buffs-removed-sourced"|"decoded:raid-npc-spawn"|"decoded:raid-entity-gone"|"decoded:raid-bingo-tile-spawn")
}
fn raid(map: i32) -> bool {
    matches!(map, 600081..=600083 | 620011 | 620021..=620022 |
        600053 | 600055 | 600058 | 610052 | 600063 | 600065 | 600068 |
        610062 | 610010..=610019 | 610020..=610023 | 610070..=610073 |
        200003 | 600001 | 600002 | 600004 | 600011 | 600012 | 600013 | 600021 | 600022 | 600023 | 600031 | 600032 | 600033 | 600041 | 600042 | 600071 | 600072 | 600073 | 600091 | 600092 | 600093 | 600121 | 600122 | 600123 | 600131 | 600132 | 600133 | 600141 | 600142 | 600143 | 600144 | 600145 | 600146 | 610044)
}
/// Unknown and supported encounter maps must retain the warm callout renderer.
pub fn callout_retirement_allowed(map: Option<i32>) -> bool {
    map.is_some_and(|m| m > 0 && !raid(m))
}
fn abyss(map: i32) -> bool { matches!(map, 20..=23) }
pub fn allows(plugin: &str, decoder: &str, map: Option<i32>) -> bool {
    match plugin {
        "boss-telegraph" => decoder == "raid-map-loaded" || map.is_some_and(raid),
        "heal-alert" => decoder != "party-hp",
        "hidden-cube-radar" | "black-cloud-cards" => match decoder {
            "cube-spawn" | "cube-remove" | "teleport-position" |
            "own-cast-position" | "own-target-cast-position" | "own-buff-position" | "own-buff-position-b" |
            "own-stop-even" | "own-stop-odd" | "own-correction-3e" | "own-correction-3f" | "own-correction-40" | "own-relocation" | "own-heading-turn" | "own-heading-dodge" =>
                map.is_some_and(|m| m > 0 && !abyss(m)),
            _ => true, // collection, inventory-related and map events retained
        },
        _ => true,
    }
}
// Fixed-size local diagnostics. No packet payloads, player identifiers or positions.
#[derive(Clone, Copy)]
pub enum RaidDecodeResult { MapDenied, DecodeFailed, Decoded }
#[derive(Default)]
struct RaidDecodeCounts {
    map_denied: std::sync::atomic::AtomicU64,
    decode_failed: std::sync::atomic::AtomicU64,
    decoded: std::sync::atomic::AtomicU64,
}
impl RaidDecodeCounts {
    const fn new() -> Self {
        Self {
            map_denied: std::sync::atomic::AtomicU64::new(0),
            decode_failed: std::sync::atomic::AtomicU64::new(0),
            decoded: std::sync::atomic::AtomicU64::new(0),
        }
    }
    fn record(&self, result: RaidDecodeResult) {
        let counter = match result {
            RaidDecodeResult::MapDenied => &self.map_denied,
            RaidDecodeResult::DecodeFailed => &self.decode_failed,
            RaidDecodeResult::Decoded => &self.decoded,
        };
        counter.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
    }
    fn snapshot(&self) -> serde_json::Value {
        use std::sync::atomic::Ordering::Relaxed;
        serde_json::json!({
            "mapDenied": self.map_denied.load(Relaxed),
            "decodeFailed": self.decode_failed.load(Relaxed),
            "decoded": self.decoded.load(Relaxed),
        })
    }
}
static RAID_MAP_COUNTS: RaidDecodeCounts = RaidDecodeCounts::new();
static RAID_NPC_COUNTS: RaidDecodeCounts = RaidDecodeCounts::new();
static RAID_TILE_COUNTS: RaidDecodeCounts = RaidDecodeCounts::new();
static RAID_GONE_COUNTS: RaidDecodeCounts = RaidDecodeCounts::new();

pub fn note_raid_decode(plugin: &str, decoder: &str, result: RaidDecodeResult) {
    if plugin != "boss-telegraph" { return; }
    let counter = match decoder {
        "raid-map-loaded" => &RAID_MAP_COUNTS,
        "raid-npc-spawn" => &RAID_NPC_COUNTS,
        "raid-bingo-tile-spawn" => &RAID_TILE_COUNTS,
        "raid-entity-gone" => &RAID_GONE_COUNTS,
        _ => return,
    };
    counter.record(result);
}
pub fn raid_decode_diagnostics() -> serde_json::Value {
    serde_json::json!({
        "map": RAID_MAP_COUNTS.snapshot(),
        "npc": RAID_NPC_COUNTS.snapshot(),
        "tile": RAID_TILE_COUNTS.snapshot(),
        "entityGone": RAID_GONE_COUNTS.snapshot(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn callout_retirement_only_on_confirmed_non_raid_maps() {
        assert!(!callout_retirement_allowed(None));
        assert!(!callout_retirement_allowed(Some(0)));
        for map in [600081,600082,600083,620011,620021,620022,610010,610023,600122,610044] {
            assert!(!callout_retirement_allowed(Some(map)), "map {map}");
        }
        for map in [20,1010,600084] { assert!(callout_retirement_allowed(Some(map))); }
    }
    #[test] fn raid_diagnostic_counts_only_the_outcome_recorded() {
        let counts = RaidDecodeCounts::new();
        counts.record(RaidDecodeResult::MapDenied);
        counts.record(RaidDecodeResult::DecodeFailed);
        counts.record(RaidDecodeResult::Decoded);
        counts.record(RaidDecodeResult::Decoded);
        assert_eq!(counts.snapshot(), serde_json::json!({"mapDenied":1,"decodeFailed":1,"decoded":2}));
        for map in 600081..=600083 {
            assert!(allows("boss-telegraph", "raid-bingo-tile-spawn", Some(map)));
        }
        assert!(!allows("boss-telegraph", "raid-bingo-tile-spawn", None));
        assert!(!allows("boss-telegraph", "raid-bingo-tile-spawn", Some(20)));
    }
    #[test] fn gates_raid_by_exact_map() {
        assert!(!allows("boss-telegraph","boss-cast",None));
        for m in 20..=23 { assert!(!allows("boss-telegraph","boss-cast",Some(m))); }
        assert!(allows("boss-telegraph","boss-cast",Some(600081)));
        assert!(!allows("boss-telegraph","boss-cast",Some(600084)));
        assert!(allows("boss-telegraph","raid-map-loaded",None));
        // Exact Temple variants, not a wildcard for arbitrary new dungeon IDs.
        for m in 610010..=610019 {
            for decoder in ["boss-cast","boss-skill","raid-npc-spawn","boss-buff-added"] {
                assert!(allows("boss-telegraph",decoder,Some(m)), "Temple map {m}, {decoder}");
            }
        }
        assert!(!allows("boss-telegraph","boss-cast",Some(610009)));
        assert!(!allows("boss-telegraph","boss-cast",Some(610024)));
        assert!(allows("boss-telegraph","boss-cast",Some(600122)));
    }
    #[test] fn radar_and_collection() {
        for d in ["cube-spawn","cube-remove","teleport-position","own-cast-position","own-target-cast-position","own-buff-position","own-buff-position-b","own-stop-even","own-stop-odd","own-correction-3e","own-correction-3f","own-correction-40","own-relocation","own-heading-turn","own-heading-dodge"] {
            assert!(!allows("black-cloud-cards",d,Some(20)));
            assert!(!allows("black-cloud-cards",d,None));
            assert!(allows("black-cloud-cards",d,Some(100)));
        }
        assert!(allows("black-cloud-cards","pet-list",Some(20)));
        assert!(allows("black-cloud-cards","shop-map-loaded",None));
        assert!(allows("heal-alert","party-invite",None));
        assert!(!allows("heal-alert","party-hp",Some(20)));
        assert!(!allows("hidden-cube-radar","cube-spawn",Some(20)));
        assert!(allows("hidden-cube-radar","cube-spawn",Some(100)));
    }
    #[test] fn notification_and_shop_events_have_priority() {
        assert!(map_event("decoded:party-invite"));
        assert!(map_event("blackMarket"));
        assert!(!map_event("decoded:cube-spawn"));
    }
    #[test] fn bounded_queue_under_flood() {
        let mut count=0; let mut bytes=0;
        for _ in 0..100_000 {
            if fits(count,bytes,8192) { count+=1; bytes+=8192; }
        }
        assert_eq!(count,256); assert_eq!(bytes,MAX_PENDING_BYTES);
        assert!(!fits(0,0,MAX_EVENT_BYTES+1));
        assert!(!fits(0,usize::MAX,1));
    }
}

// Explicit, short local matchmaking diagnostic. No payloads or player data.
// The hot path is one atomic read when not armed, bounded counts when armed.
use std::sync::{Mutex,OnceLock,atomic::{AtomicBool,Ordering}};
use std::time::{Duration,Instant};
use std::collections::BTreeMap;
static PROBING: AtomicBool=AtomicBool::new(false);
struct Probe { start:Instant, end:Instant, counts:BTreeMap<(u16,u16),u32>, overflow:u32 }
static PROBE:OnceLock<Mutex<Option<Probe>>>=OnceLock::new();
fn probe()->&'static Mutex<Option<Probe>>{PROBE.get_or_init(||Mutex::new(None))}
fn arm(slot:&mut Option<Probe>, now:Instant)->bool {
    if slot.as_ref().is_some_and(|p| now<p.end){return false;}
    *slot=Some(Probe{start:now,end:now+Duration::from_secs(15),counts:BTreeMap::new(),overflow:0});
    true
}
pub fn start_probe()->Result<(),String> {
    let mut slot=probe().lock().unwrap_or_else(|p|p.into_inner());
    if !arm(&mut slot,Instant::now()){return Err("A diagnostic sample is already recording.".into());}
    PROBING.store(true,Ordering::Release);
    Ok(())
}
#[cfg(test)]
#[test]
fn companion_policy_probe_rejects_overlapping_start(){
    let now=Instant::now();
    let mut slot=None;
    assert!(arm(&mut slot,now));
    slot.as_mut().unwrap().counts.insert((1,128),3);
    assert!(!arm(&mut slot,now+Duration::from_secs(1)));
    assert_eq!(slot.as_ref().unwrap().counts.get(&(1,128)),Some(&3));
    assert!(arm(&mut slot,now+Duration::from_secs(15)));
    assert!(slot.unwrap().counts.is_empty());
}
pub fn observe_probe(opcode:&[u8],len:usize) {
    if !PROBING.load(Ordering::Acquire) || opcode.len()!=2 { return; }
    let mut slot=probe().lock().unwrap_or_else(|p|p.into_inner());
    let Some(p)=slot.as_mut() else {return};
    if Instant::now()>=p.end {PROBING.store(false,Ordering::Release);return;}
    // Exact lengths up to 512; larger frames grouped in 128-byte buckets.
    let bucket=if len<=512{len}else{(len/128*128).min(u16::MAX as usize)};
    let key=(u16::from_be_bytes([opcode[0],opcode[1]]),bucket as u16);
    if let Some(n)=p.counts.get_mut(&key){*n=n.saturating_add(1);}
    else if p.counts.len()<256{p.counts.insert(key,1);}
    else{p.overflow=p.overflow.saturating_add(1);}
}
pub fn probe_result()->serde_json::Value{
    let slot=probe().lock().unwrap_or_else(|p|p.into_inner());
    let Some(p)=slot.as_ref() else{return serde_json::json!({"state":"idle"})};
    let now=Instant::now();
    if now>=p.end{PROBING.store(false,Ordering::Release);}
    let rows:Vec<_>=p.counts.iter().map(|(&(op,len),&count)|serde_json::json!({"opcode":format!("{:04X}",op),"lengthBucket":len,"count":count})).collect();
    serde_json::json!({"state":if now<p.end{"recording"}else{"finished"},"elapsedMs":now.duration_since(p.start).as_millis().min(15000),"remainingMs":p.end.saturating_duration_since(now).as_millis(),"rows":rows,"overflow":p.overflow})
}
