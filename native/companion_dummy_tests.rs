// Included in data_storage, exercising the same decoded events as live capture.
#[cfg(test)]
#[test]
fn companion_dummy_confirmed_roster_transitions() {
    let s = DataStorage::new();
    s.enable_companion_mode();
    s.set_companion_meter(true);
    s.set_companion_meter_policy(&serde_json::json!({"scope":"party","targets":"all","dummy":true}));
    s.note_map_load(100001);
    s.set_local_character_name(Some("Own".into()));
    s.set_local_player_id(Some(101));
    for (id, name) in [(101,"Own"),(102,"Ally"),(103,"Next")] {
        s.append_nickname_authoritative(id, name);
    }
    for id in [901,902] {
        s.append_mob(id,2600068);
        s.inner.write().training_dummy_ids.insert(id);
    }
    let member = |slot| PartyMember {slot,server_id:1,..Default::default()};
    let pair = |name:&str| vec![("Own".to_string(),member(1)),(name.to_string(),member(2))];
    let hit = |actor,target,at,dot| {
        let mut p=ParsedDamagePacket::new();
        p.set_actor_id(actor);
        p.set_target_id(target);
        p.set_skill_code(17010000);
        p.set_damage(100);
        p.set_timestamp(at);
        p.set_dot(dot);
        s.append_damage(p);
    };
    let t=now_ms();
    // No local membership yet. Neither a join notice nor another roster suffices.
    s.note_party_join("Ally".into(),member(2));
    hit(102,901,t,false);
    s.set_party_roster(vec![("Ally".into(),member(2)),("Next".into(),member(3))],true);
    hit(102,901,t+10,false);
    assert!(s.companion_meter_snapshot().is_none());
    s.set_party_roster(pair("Ally"),true);
    hit(104,901,t+20,false);
    hit(102,901,t+30,true);
    assert!(s.companion_meter_snapshot().is_none());
    hit(102,901,t+40,false);
    assert_eq!(s.companion_meter_snapshot().unwrap()["total"],100);
    s.note_party_join("Next".into(),member(2));
    hit(102,901,t+50,false);
    hit(103,901,t+60,false);
    assert_eq!(s.companion_meter_snapshot().unwrap()["total"],200);
    s.set_party_roster(pair("Next"),true);
    hit(103,902,t+70,false);
    assert!(s.select_companion_target(Some(902)));
    assert_eq!(s.companion_meter_snapshot().unwrap()["total"],100);
    assert!(s.select_companion_target(Some(901)));
    assert_eq!(s.companion_meter_snapshot().unwrap()["total"],200);
    // Exact name + server can bridge a late spawn name, but a bare alias cannot.
    s.reset_companion_meter();
    hit(101,901,t+71,false);
    {
        let mut inner=s.inner.write();
        inner.authoritative_name_ids.remove(&103);
        inner.player_servers.insert("Next".into(),2);
        assert!(!companion_dummy_actor(&inner,103));
        inner.player_servers.insert("Next".into(),1);
        assert!(companion_dummy_actor(&inner,103));
        inner.known_player_ids.insert(105);
        inner.nickname_storage.insert(105,"Next".into());
        assert!(!companion_dummy_actor(&inner,103));
        inner.nickname_storage.remove(&105);
        inner.known_player_ids.remove(&105);
    }
    hit(103,901,t+72,false);
    let both=s.companion_meter_snapshot().unwrap();
    assert_eq!(both["rows"].as_array().unwrap().len(),2);
    assert_eq!(both["total"],200);
    s.note_party_left();
    s.reset_companion_meter();
    hit(103,901,t+80,false);
    assert!(s.companion_meter_snapshot().is_none());
}
