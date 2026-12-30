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
    assert_eq!(both["partySize"],2);
    assert_eq!(both["groupCoverage"],true);
    // A known player whose name evidence arrives late can recover matching dummy hits.
    s.reset_companion_meter();
    hit(101,901,t+73,false);
    {let mut inner=s.inner.write();inner.authoritative_name_ids.remove(&103);inner.nickname_storage.remove(&103);}
    hit(103,901,t+74,false);
    s.append_nickname_authoritative(103,"Next");
    hit(103,901,t+75,false);
    assert_eq!(s.companion_meter_snapshot().unwrap()["total"],300);
    // Even a change that makes the current roster look complete cannot
    // retroactively promote an encounter to fully observed.
    s.set_party_roster(vec![("Own".into(),member(1)),("Next".into(),member(2)),("Ally".into(),member(3))],true);
    let changed=s.companion_meter_snapshot().unwrap();
    assert_eq!(changed["partySize"],2);
    assert_eq!(changed["groupCoverage"],false);
    assert_eq!(changed["captureIncomplete"],true);
    s.note_party_left();
    s.reset_companion_meter();
    hit(103,901,t+80,false);
    assert!(s.companion_meter_snapshot().is_none());
}


// Mid-instance roster recovery must use the same strict local DBID/server
// proof for wipe detection as for DPS capture; a local-only death isn't a wipe.
#[cfg(test)]
#[test]
fn companion_mid_instance_roster_wipe_requires_verified_local_identity() {
    let s=DataStorage::new();
    s.enable_companion_mode();
    s.set_companion_meter(true);
    s.set_companion_meter_policy(&serde_json::json!({"scope":"party","targets":"all"}));
    s.set_local_identity_from_game(101,Some("Own".into()));
    // note_self_server validates actual game server IDs; 1 is not a server.
    const SERVER:u16=1501;
    assert!(crate::capture::servers::exists(SERVER));
    s.note_self_server(SERVER);
    assert_eq!(s.self_record_server(),SERVER);
    s.note_local_dbid(123);
    s.note_map_load(600081);
    s.append_nickname_authoritative(101,"Own");
    s.append_nickname_authoritative(102,"Ally");
    s.set_party_roster(vec![
        ("Own".into(),PartyMember{slot:1,server_id:SERVER,dbid:123,..Default::default()}),
        ("Ally".into(),PartyMember{slot:2,server_id:SERVER,dbid:456,..Default::default()})
    ],true);
    s.append_mob(901,2301038);
    s.register_boss(901);
    let t=now_ms();
    for actor in [101,102] {
        let mut p=ParsedDamagePacket::new();
        p.set_actor_id(actor);p.set_target_id(901);p.set_skill_code(17010000);
        p.set_damage(100);p.set_timestamp(t);s.append_damage(p);
    }
    assert_eq!(s.companion_meter_snapshot().unwrap()["total"],200);
    {
        let mut inner=s.inner.write();
        inner.self_in_roster=false;
        inner.local_dbid=Some(999);
        assert!(!companion_roster_ready(&inner));
        companion_health(&mut inner,101,true);
        assert_ne!(inner.companion_meter.as_ref().unwrap().snapshot(now_ms()).unwrap()["outcome"],"wipe");
        companion_health(&mut inner,101,false);
        inner.local_dbid=Some(123);
        assert!(companion_roster_ready(&inner));
        companion_health(&mut inner,101,true);
        assert_ne!(inner.companion_meter.as_ref().unwrap().snapshot(now_ms()).unwrap()["outcome"],"wipe");
        companion_health(&mut inner,102,true);
    }
    assert_eq!(s.companion_meter_snapshot().unwrap()["outcome"],"wipe");
}
