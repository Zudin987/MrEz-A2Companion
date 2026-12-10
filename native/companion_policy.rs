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
fn raid(map: i32) -> bool {
    matches!(map, 600081..=600083 | 620011 | 620021..=620022 |
        600053 | 600055 | 600058 | 610052 | 600063 | 600065 | 600068 |
        610062 | 610010..=610013 | 610020..=610023 | 610070..=610073)
}
fn abyss(map: i32) -> bool { matches!(map, 20..=23) }
pub fn allows(plugin: &str, decoder: &str, map: Option<i32>) -> bool {
    match plugin {
        "boss-telegraph" => decoder == "raid-map-loaded" || map.is_some_and(raid),
        "black-cloud-cards" => match decoder {
            "cube-spawn" | "cube-remove" | "teleport-position" |
            "own-cast-position" | "own-buff-position" | "own-buff-position-b" =>
                map.is_some_and(|m| m > 0 && !abyss(m)),
            _ => true, // collection, inventory-related and map events retained
        },
        _ => true,
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn gates_raid_by_exact_map() {
        assert!(!allows("boss-telegraph","boss-cast",None));
        for m in 20..=23 { assert!(!allows("boss-telegraph","boss-cast",Some(m))); }
        assert!(allows("boss-telegraph","boss-cast",Some(600081)));
        assert!(!allows("boss-telegraph","boss-cast",Some(600084)));
        assert!(allows("boss-telegraph","raid-map-loaded",None));
    }
    #[test] fn radar_and_collection() {
        for d in ["cube-spawn","cube-remove","teleport-position","own-cast-position","own-buff-position","own-buff-position-b"] {
            assert!(!allows("black-cloud-cards",d,Some(20)));
            assert!(!allows("black-cloud-cards",d,None));
            assert!(allows("black-cloud-cards",d,Some(100)));
        }
        assert!(allows("black-cloud-cards","pet-list",Some(20)));
        assert!(allows("black-cloud-cards","shop-map-loaded",None));
        assert!(allows("heal-alert","party-invite",None));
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
