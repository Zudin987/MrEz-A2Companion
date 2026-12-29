
// The same map can represent distinct visits. Session metadata must not cross
// observed map loads, login boundaries, or a fresh DataStorage instance.
#[cfg(test)]
#[test]
fn companion_visit_follows_observed_map_loads() {
    let s=DataStorage::new();
    s.enable_companion_mode();
    assert!(s.inner.read().companion_visit_id.is_none());
    s.note_map_load(600081);
    let first=s.inner.read().companion_visit_id.clone().unwrap();
    s.reset_companion_meter();
    assert_eq!(s.inner.read().companion_visit_id.as_deref(),Some(first.as_str()));
    s.note_map_load(600081);
    let second=s.inner.read().companion_visit_id.clone().unwrap();
    assert_ne!(first,second);
    s.note_login_start();
    assert!(s.inner.read().companion_visit_id.is_none());
    s.note_map_load(600081);
    assert_ne!(s.inner.read().companion_visit_id.as_deref(),Some(second.as_str()));
    let other=DataStorage::new();
    other.enable_companion_mode();
    other.note_map_load(600081);
    assert_ne!(s.inner.read().companion_visit_id,other.inner.read().companion_visit_id);
    s.note_map_load(100001);
    assert!(s.inner.read().companion_visit_id.is_none());
}
