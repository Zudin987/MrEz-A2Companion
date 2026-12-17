//! Queue accounting for decoded assistant events.
use super::{Pending, companion_policy, take_ready};
use std::{io, sync::atomic::{AtomicU64, Ordering}, time::Instant};

pub(super) static DROPPED: AtomicU64 = AtomicU64::new(0);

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
        if item.wire_bytes <= companion_policy::MAX_EVENT_BYTES {
            if companion_policy::map_event(&item.event) || companion_policy::raid_mechanic_event(&item.event) {
                while !self.is_empty() && !companion_policy::fits(self.len(), self.bytes, item.wire_bytes) {
                    let index = self.entries.iter()
                        .position(|entry| !companion_policy::map_event(&entry.event) && !companion_policy::raid_mechanic_event(&entry.event));
                    let Some(index)=index.or_else(|| if companion_policy::map_event(&item.event){self.entries.iter().position(|entry|!companion_policy::map_event(&entry.event)).or(Some(0))}else{None}) else {break};
                    self.bytes -= self.entries.remove(index).wire_bytes;
                    note_drop("map or raid mechanic priority");
                }
            }
            if companion_policy::fits(self.len(), self.bytes, item.wire_bytes) {
                self.bytes += item.wire_bytes;
                self.entries.push(item);
                return;
            }
        }
        note_drop("bounded queue");
    }

    pub(super) fn drain_ready(&mut self, now: Instant) -> Vec<Pending> {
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

fn note_drop(reason: &str) {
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
    fn companion_dispatch_counts_escaped_json_without_storing_it() {
        let data=serde_json::json!({"name":"É \\ \" \n"});
        assert_eq!(wire_size(&data),serde_json::to_vec(&data).unwrap().len());
        assert_eq!(wire_size(&serde_json::json!("x".repeat(companion_policy::MAX_EVENT_BYTES))),usize::MAX);
    }
}
