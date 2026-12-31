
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
    // A same-map load must reset encounter IDs and damage, not merely change visit metadata.
    {
        let mut inner=s.inner.write();
        let m=inner.companion_meter.get_or_insert_with(Default::default);
        m.note(companion_meter::Hit{target:1,npc:7,actor:1,name:"Me".into(),job:"Cleric".into(),cp:None,own:true,at:1000,skill:1,dot:false,amount:100,crit:false,dummy:false});
        assert!(m.snapshot(1000).is_some());
    }
    s.note_map_load(600081);
    assert!(s.inner.read().companion_meter.as_ref().unwrap().snapshot(2000).is_none());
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
