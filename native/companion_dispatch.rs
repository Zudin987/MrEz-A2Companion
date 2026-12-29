//! Queue accounting for decoded assistant events.
use super::{Pending, companion_policy, take_ready};
use std::{io, sync::atomic::{AtomicU64, Ordering}, time::Instant};

pub(super) static DROPPED: AtomicU64 = AtomicU64::new(0);
pub(super) static CRITICAL_DROPPED: AtomicU64 = AtomicU64::new(0);
const RESERVED_EVENTS: usize = 32;
const RESERVED_BYTES: usize = 512 * 1024;

fn protected(event: &str) -> bool {
    companion_policy::map_event(event) || companion_policy::raid_mechanic_event(event) || event == "decoded:cube-remove"
}
fn transition(event: &str) -> bool {
    matches!(event, "decoded:raid-map-loaded" | "decoded:shop-map-loaded" |
        "decoded:map-loaded" | "decoded:map" | "decoded:map-position")
}
fn fits_protected(count: usize, bytes: usize, next: usize) -> bool {
    count < companion_policy::MAX_PENDING + RESERVED_EVENTS &&
        next <= companion_policy::MAX_EVENT_BYTES &&
        bytes.checked_add(next).is_some_and(|v| v <= companion_policy::MAX_PENDING_BYTES + RESERVED_BYTES)
}

#[derive(Default)]
pub(super) struct PendingQueue {
    entries: Vec<Pending>,
    bytes: usize,
}

impl PendingQueue {
    pub(super) fn len(&self) -> usize { self.entries.len() }
    pub(super) fn is_empty(&self) -> bool { self.entries.is_empty() }
    pub(super) fn bytes(&self) -> usize { self.bytes }

    pub(super) fn enqueue(&mut self, item: Pending) {
        let important=protected(&item.event);
        if item.wire_bytes <= companion_policy::MAX_EVENT_BYTES {
            if important {
                // Preserve the existing eviction behavior for ordinary traffic,
                // but do not evict another protected event just to stay at the
                // ordinary limit. A bounded reserve absorbs critical bursts.
                while !self.is_empty() && !companion_policy::fits(self.len(), self.bytes, item.wire_bytes) {
                    let Some(index)=self.entries.iter().position(|entry| !protected(&entry.event)) else {break};
                    let removed=self.entries.remove(index);
                    self.bytes -= removed.wire_bytes;
                    note_drop(false,"protected event priority");
                }
                // A real map transition still takes precedence at the hard
                // ceiling. Shop/invite events must not displace raid mechanics.
                if transition(&item.event) {
                    while !self.is_empty() && !fits_protected(self.len(), self.bytes, item.wire_bytes) {
                        let index=self.entries.iter().position(|entry|!transition(&entry.event)).unwrap_or(0);
                        let removed=self.entries.remove(index);
                        self.bytes -= removed.wire_bytes;
                        note_drop(protected(&removed.event),"transition at critical reserve limit");
                    }
                }
            }
            let fits=if important{fits_protected(self.len(),self.bytes,item.wire_bytes)}else{companion_policy::fits(self.len(),self.bytes,item.wire_bytes)};
            if fits {
                self.bytes += item.wire_bytes;
                self.entries.push(item);
                return;
            }
        }
        note_drop(important,"bounded queue");
    }

    pub(super) fn drain_ready(&mut self, now: Instant) -> Vec<Pending> {
        // Normal traffic is already due. Transfer the existing vector instead
        // of allocating a second vector and re-counting every event's bytes.
        // If any event still needs settling, retain the original per-plugin
        // ordering logic (a held event must block later events of that plugin).
        if self.entries.iter().all(|p| !p.settle || now.saturating_duration_since(p.at) >= super::SETTLE) {
            self.bytes = 0;
            return std::mem::take(&mut self.entries);
        }
        let ready = take_ready(&mut self.entries, now);
        self.bytes -= ready.iter().map(|entry| entry.wire_bytes).sum::<usize>();
        ready
    }

    pub(super) fn remove_plugin(&mut self, id: &str) {
        self.entries.retain(|entry| {
            if entry.plugin != id { return true; }
            self.bytes -= entry.wire_bytes;
            false
        });
    }
}

fn note_drop(critical: bool, reason: &str) {
    if critical {
        let n=CRITICAL_DROPPED.fetch_add(1, Ordering::Relaxed)+1;
        if n.is_power_of_two(){tracing::warn!("Companion: protected decoder queue dropped {n} events ({reason})");}
    }
    let n = DROPPED.fetch_add(1, Ordering::Relaxed) + 1;
    if n.is_power_of_two() {
        tracing::warn!("Companion: decoder queue dropped {n} events ({reason})");
    }
}

#[derive(Default)]
struct ByteCount(usize);

impl io::Write for ByteCount {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        if bytes.len() > companion_policy::MAX_EVENT_BYTES - self.0 {
            return Err(io::Error::other("Assistant event exceeds the queue limit"));
        }
        self.0 += bytes.len();
        Ok(bytes.len())
    }

    fn flush(&mut self) -> io::Result<()> { Ok(()) }
}

pub(super) fn wire_size(data: &serde_json::Value) -> usize {
    let mut count = ByteCount::default();
    serde_json::to_writer(&mut count, data).map_or(usize::MAX, |_| count.0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn companion_dispatch_releases_bytes_after_drain_and_disable() {
        let now=Instant::now();
        let entry=|plugin:&str,settle:bool| Pending {
            at:now, settle, read_ms:0, plugin:plugin.into(),
            event:"decoded:cube-spawn".into(), data:serde_json::Value::Null, wire_bytes:4,
        };
        let mut queue=PendingQueue::default();
        queue.enqueue(entry("cube",true));
        queue.enqueue(entry("raid",false));
        assert_eq!(queue.bytes(),8);
        assert_eq!(queue.drain_ready(now).len(),1);
        assert_eq!(queue.bytes(),4);
        queue.remove_plugin("cube");
        assert!(queue.is_empty());
        assert_eq!(queue.bytes(),0);
    }

    #[test]
    fn companion_dispatch_transfers_ready_buffer_and_preserves_held_order() {
        let now=Instant::now();
        let entry=|plugin:&str,settle:bool,wire_bytes:usize| Pending {
            at:now,settle,read_ms:0,plugin:plugin.into(),
            event:"decoded:cube-spawn".into(),data:serde_json::Value::Null,wire_bytes,
        };
        let mut queue=PendingQueue::default();
        queue.enqueue(entry("cube",false,4));
        queue.enqueue(entry("raid",false,8));
        let original=queue.entries.as_ptr();
        let ready=queue.drain_ready(now);
        assert_eq!(ready.as_ptr(),original,"the already-ready buffer is moved, not copied");
        assert_eq!(ready.iter().map(|p|p.wire_bytes).collect::<Vec<_>>(),vec![4,8]);
        assert_eq!(queue.bytes(),0);
        queue.enqueue(entry("cube",true,4));
        queue.enqueue(entry("cube",false,8));
        queue.enqueue(entry("raid",false,12));
        let ready=queue.drain_ready(now);
        assert_eq!(ready.iter().map(|p|p.wire_bytes).collect::<Vec<_>>(),vec![12]);
        assert_eq!(queue.bytes(),12);
        let ready=queue.drain_ready(now+super::super::SETTLE);
        assert_eq!(ready.iter().map(|p|p.wire_bytes).collect::<Vec<_>>(),vec![4,8]);
        assert!(queue.is_empty());assert_eq!(queue.bytes(),0);
    }

    #[test]
    fn raid_mechanic_displaces_ordinary_traffic_but_not_map_or_other_mechanics() {
        let now=Instant::now();
        let entry=|event:&str| Pending {at:now,settle:false,read_ms:0,plugin:"raid".into(),event:event.into(),data:serde_json::Value::Null,wire_bytes:4};
        let mut queue=PendingQueue::default();
        queue.enqueue(entry("decoded:raid-map-loaded"));
        for _ in 1..companion_policy::MAX_PENDING {queue.enqueue(entry("decoded:cube-spawn"));}
        queue.enqueue(entry("decoded:boss-cast"));
        assert_eq!(queue.len(),companion_policy::MAX_PENDING);
        assert!(queue.entries.iter().any(|e|e.event=="decoded:boss-cast"));
        assert!(queue.entries.iter().any(|e|e.event=="decoded:raid-map-loaded"));
        assert_eq!(queue.bytes(),companion_policy::MAX_PENDING*4);
    }

    #[test]
    fn protected_burst_has_bounded_reserve_without_ordinary_consumption() {
        let now=Instant::now();
        let entry=|event:&str,wire_bytes:usize| Pending {at:now,settle:false,read_ms:0,plugin:"raid".into(),event:event.into(),data:serde_json::Value::Null,wire_bytes};
        let mut queue=PendingQueue::default();
        for _ in 0..companion_policy::MAX_PENDING {queue.enqueue(entry("decoded:boss-cast",4));}
        queue.enqueue(entry("decoded:cube-spawn",4));
        assert_eq!(queue.len(),companion_policy::MAX_PENDING);
        for _ in 0..RESERVED_EVENTS {queue.enqueue(entry("decoded:boss-skill",4));}
        assert_eq!(queue.len(),companion_policy::MAX_PENDING+RESERVED_EVENTS);
        queue.enqueue(entry("blackMarket",4));
        assert!(!queue.entries.iter().any(|e|e.event=="blackMarket"));
        assert_eq!(queue.entries.iter().filter(|e|e.event=="decoded:boss-cast").count(),companion_policy::MAX_PENDING);
        queue.enqueue(entry("decoded:raid-map-loaded",4));
        assert_eq!(queue.len(),companion_policy::MAX_PENDING+RESERVED_EVENTS);
        assert!(queue.entries.iter().any(|e|e.event=="decoded:raid-map-loaded"));
        queue.drain_ready(now);
        assert!(queue.is_empty());assert_eq!(queue.bytes(),0);
        let mut queue=PendingQueue::default();
        let max=companion_policy::MAX_EVENT_BYTES;
        for _ in 0..(companion_policy::MAX_PENDING_BYTES+RESERVED_BYTES)/max {queue.enqueue(entry("decoded:boss-cast",max));}
        assert_eq!(queue.bytes(),companion_policy::MAX_PENDING_BYTES+RESERVED_BYTES);
        queue.enqueue(entry("decoded:boss-skill",1));
        assert_eq!(queue.bytes(),companion_policy::MAX_PENDING_BYTES+RESERVED_BYTES);
    }

    #[test]
    fn companion_dispatch_counts_escaped_json_without_storing_it() {
        let data=serde_json::json!({"name":"É \\ \" \n"});
        assert_eq!(wire_size(&data),serde_json::to_vec(&data).unwrap().len());
        assert_eq!(wire_size(&serde_json::json!("x".repeat(companion_policy::MAX_EVENT_BYTES))),usize::MAX);
    }
}
