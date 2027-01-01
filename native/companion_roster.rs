// Included in combat::data_storage so lookups share one consistent read of Inner.
fn companion_member(inner:&Inner,id:i32)->Option<&str>{
    let own=inner.local_player_id==Some(i64::from(id));
    let name=if own{inner.local_character_name.as_ref().or_else(||inner.nickname_storage.get(&id))?}
             else{inner.nickname_storage.get(&id)?};
    if own&&inner.party_members.is_empty(){return Some(name.as_str())}
    let member=inner.party_members.get(name)?;
    let server=if own{inner.self_server}else{inner.player_servers.get(name).copied().unwrap_or(0)};
    if server!=0&&member.server_id!=0&&server!=member.server_id{return None}
    Some(name.as_str())
}

// A roster can arrive before the local membership flag on a mid-instance launch.
// Only a matching local character, server and nonzero character ID may bridge it.
fn companion_roster_ready(inner:&Inner)->bool{
    if inner.self_in_roster{return true}
    if !inner.local_identity_from_game||inner.login_started.is_some()||inner.self_server==0{return false}
    inner.local_character_name.as_ref().and_then(|n|inner.party_members.get(n))
        .is_some_and(|m|m.server_id==inner.self_server&&m.dbid!=0&&inner.local_dbid==Some(m.dbid))
}

// Only explicitly known solo instances with authenticated local identity qualify.
fn companion_verified_solo(inner:&Inner)->bool{
    inner.party_members.is_empty()&&!inner.self_in_roster&&inner.local_identity_from_game&&inner.login_started.is_none()
        &&inner.local_dbid.is_some_and(|id|id!=0)&&inner.self_server!=0
        &&inner.current_map_id.is_some_and(|map|companion_meter::dungeon_map(map)&&(map==200003||(910000..920000).contains(&map)))
}

// Some party spawns have a roster-backed name before the authoritative name
// packet arrives. Reject guesses, duplicates, stale servers and unrelated actors.
fn companion_dummy_actor(inner:&Inner,id:i32)->bool{
    if !inner.known_player_ids.contains(&id){return false}
    let Some(name)=inner.nickname_storage.get(&id).filter(|n|!n.trim().is_empty()) else{return false};
    if inner.authoritative_name_ids.contains(&id){return true}
    if inner.companion_meter_policy.scope!=1||!companion_roster_ready(inner)
        ||inner.local_character_name.as_ref()==Some(name){return false}
    let Some(member)=inner.party_members.get(name) else{return false};
    member.server_id!=0&&inner.player_servers.get(name).copied()==Some(member.server_id)
        &&!inner.nickname_storage.iter().any(|(other,n)|*other!=id&&n==name&&inner.known_player_ids.contains(other))
}

fn companion_player_hp(inner:&mut Inner,id:i32,hp:i64){
    if !inner.companion_meter_policy.frames||!inner.self_in_roster||inner.party_members.len()>32||!inner.current_map_id.is_some_and(|m|(600_000..700_000).contains(&m)){return}
    let Some(name)=companion_member(inner,id).map(str::to_owned)else{return};
    let Some(member)=inner.party_members.get(&name)else{return};
    let server=if inner.local_player_id==Some(i64::from(id)){inner.self_server}else{inner.player_servers.get(&name).copied().unwrap_or(0)};
    if server==0||server!=member.server_id{return}
    if let Some(m)=inner.companion_meter.as_mut(){m.party_hp(id,&name,server as i64,hp,now_ms());}
}
fn companion_health(inner:&mut Inner,id:i32,dead:bool){
    if inner.companion_meter.is_none(){return}
    let member=companion_member(inner,id).map(str::to_owned);
    let mut roster=Vec::new();
    if dead&&member.is_some(){
        if companion_roster_ready(inner)&&inner.party_members.len()<=32{
            roster.extend(inner.party_members.keys().cloned());
        }else if inner.party_members.is_empty()&&inner.local_player_id==Some(i64::from(id)){
            roster.extend(member.iter().cloned());
        }
    }
    if let Some(m)=inner.companion_meter.as_mut(){m.health_at(id,dead,now_ms(),member.as_deref(),&roster);}
}

fn companion_group(inner:&Inner,view:&mut serde_json::Value){
    use serde_json::json;
    let server=if inner.self_server!=0{inner.self_server}else{
        inner.local_character_name.as_ref().and_then(|n|inner.player_servers.get(n)).copied().unwrap_or(0)
    };
    view["serverId"]=json!(server);
    let mut confirmed=companion_roster_ready(inner);
    if inner.companion_meter_policy.scope==1&&view["observedOnly"].as_bool()==Some(true){
        // Anonymous or non-roster force rows are observed, not authenticated.
        view["rosterConfirmed"]=json!(false);view["groupCoverage"]=json!(false);
        view["partySize"]=view["encounterPartySize"].clone();return;
    }
    if inner.companion_meter_policy.scope==1 && view["encounterSolo"].as_bool()==Some(true)
        && (view["idle"].as_bool()==Some(true)||companion_verified_solo(inner)) {
        view["captureScope"]=json!("self");view["partySize"]=json!(1);view["groupCoverage"]=json!(true);view["rosterConfirmed"]=json!(true);return;
    }
    if inner.companion_meter_policy.scope==1 && (view["idle"].as_bool()==Some(true)||view["ended"].as_bool()==Some(true)) {
        let size=view["encounterPartySize"].as_u64().unwrap_or(1);
        let confirmed=view["encounterRosterConfirmed"].as_bool()==Some(true)&&view["encounterRosterChanged"].as_bool()!=Some(true);
        view["partySize"]=json!(size);view["rosterConfirmed"]=json!(confirmed);
        view["groupCoverage"]=json!(confirmed&&view["encounterGroupCoverage"].as_bool()==Some(true));
        if confirmed&&size>=2&&inner.current_map_id.is_some_and(|m|(600_000..700_000).contains(&m)) {
            view["groupSize"]=json!(size);view["groupCurrentDps"]=view["partyCurrentDps"].clone();view["groupAverageDps"]=view["partyAverageDps"].clone();
            view["groupObserved"]=json!(view["rows"].as_array().map_or(0,Vec::len));
        }
        return;
    }
    let mut party_size=inner.party_members.len().max(1);
    if inner.companion_meter_policy.scope==1{
        if let Some(generation)=view["encounterRosterGeneration"].as_u64(){
            party_size=view["encounterPartySize"].as_u64().unwrap_or(1) as usize;
            let stable=generation==inner.party_generation&&!view["encounterRosterChanged"].as_bool().unwrap_or(false);
            confirmed=confirmed&&stable&&view["encounterRosterConfirmed"].as_bool().unwrap_or(false);
            if !stable{view["captureIncomplete"]=json!(true);}
        }else{confirmed=false;}
        if !confirmed{view["groupCoverage"]=json!(false);}
    }
    view["rosterConfirmed"]=json!(confirmed);
    view["partySize"]=json!(party_size);
    let size=inner.party_members.len();
    if !confirmed||size==0{return}
    let (mut current,mut average,mut duplicate)=(0.0,0.0,false);
    let mut seen=std::collections::BTreeSet::new();
    if let Some(rows)=view["rows"].as_array(){
        for row in rows{
            let Some(name)=row["id"].as_i64().and_then(|id|companion_member(inner,id as i32))else{if inner.companion_meter_policy.scope==1{duplicate=true;}continue};
            if row["name"].as_str()!=Some(name)||!seen.insert(name){duplicate=true;continue}
            current+=row["currentDps"].as_f64().unwrap_or(0.0);
            average+=row["dps"].as_f64().unwrap_or(0.0);
        }
    }
    if inner.companion_meter_policy.scope==1{view["groupCoverage"]=json!(!duplicate&&seen.len()==size);}
    if size<2||!inner.current_map_id.is_some_and(|m|(600_000..700_000).contains(&m)){return}
    if inner.companion_meter_policy.frames&&size<=32&&!view["idle"].as_bool().unwrap_or(false)&&!view["ended"].as_bool().unwrap_or(false){
        if let Some(m)=inner.companion_meter.as_ref(){
            let now=now_ms();let mut members:Vec<_>=inner.party_members.iter().collect();members.sort_by(|a,b|a.0.cmp(b.0));
            let frames:Vec<_>=members.into_iter().map(|(name,member)|{
                let mut candidates=m.party_vitals().iter().filter(|(id,(n,s,_,at))|n==name&&*s==member.server_id as i64&&now>=*at&&now.saturating_sub(*at)<=5000&&companion_member(inner,**id)==Some(name.as_str()));
                let first=candidates.next();let sample=if candidates.next().is_none(){first}else{None};
                let (hp,max,job)=if let Some((id,(_,_,hp,_)))=sample{
                    let max=inner.hp_max.get(id).map(|v|*v as i64).filter(|v|*v>0&&*hp<=*v);
                    let job=view["rows"].as_array().and_then(|rows|rows.iter().find(|r|r["id"].as_i64()==Some(i64::from(*id))&&r["name"].as_str()==Some(name.as_str()))).and_then(|r|r["job"].as_str());
                    (Some(*hp),max,job)
                }else{(None,None,None)};
                json!({"name":name,"hp":hp,"max":max,"job":job})
            }).collect();
            view["partyFrames"]=json!(frames);
        }
    }
    view["groupSize"]=json!(size);
    view["groupCurrentDps"]=json!(current);
    view["groupAverageDps"]=json!(average);
    view["groupObserved"]=json!(seen.len());
}

// Independent bounded cache: only authenticated current party HP/death observations.
// Entries carry the party/zone/instance generations they were observed in so a party
// change or zone load can never surface as a fresh death or health state.
fn companion_cleric_hp_percent(hp:i32,max:i32)->Option<f32>{
    (max>0 && max<=50_000_000 && hp>=0 && hp<=max).then(||100.0*hp as f32/max as f32)
}
#[cfg(test)]
#[test]
fn companion_cleric_hp_pair_validation(){
    assert_eq!(companion_cleric_hp_percent(25,100),Some(25.0));
    assert_eq!(companion_cleric_hp_percent(0,100),Some(0.0));
    assert_eq!(companion_cleric_hp_percent(101,100),None);
    assert_eq!(companion_cleric_hp_percent(-1,100),None);
    assert_eq!(companion_cleric_hp_percent(10,0),None);
}
fn companion_cleric_health(inner:&mut Inner,id:i32,dead:bool,hp:i32,max_hp:Option<i32>){
    if !inner.companion_cleric_enabled || !companion_roster_ready(inner) || inner.login_started.is_some() || inner.party_members.len()>6{return}
    if inner.local_player_id==Some(i64::from(id)){return}
    let Some(name)=companion_member(inner,id).map(str::to_owned)else{return};
    let Some(member)=inner.party_members.get(&name)else{return};
    let server=member.server_id;
    let dbid=member.dbid;
    if server==0 || dbid==0 || inner.player_servers.get(&name).is_some_and(|observed|*observed!=server){return}
    let max_hp=max_hp.or_else(||inner.hp_max.get(&id).map(|value|*value as i32));
    let hp_percent=if dead{None}else{max_hp.and_then(|max|companion_cleric_hp_percent(hp,max))};
    let now=now_ms() as u64;
    let (party_gen,zone_gen,inst_gen)=(inner.party_generation,inner.zone_generation,inner.instance_generation);
    inner.companion_cleric_health.retain(|_,(_,_,_,was_dead,at,party,zone,inst,_)|now.saturating_sub(*at)<=(if *was_dead{20000}else{10000})&&*party==party_gen&&*zone==zone_gen&&*inst==inst_gen);
    if inner.companion_cleric_health.len()>=32&&!inner.companion_cleric_health.contains_key(&id){inner.companion_cleric_health.clear();}
    inner.companion_cleric_health.insert(id,(name,server,dbid,dead,now,party_gen,zone_gen,inst_gen,hp_percent));
}

#[cfg(test)]
#[test]
fn companion_ludra_brawler_missing_remote_names_pipeline(){
    for (map,npc) in [(600081,2301038),(600082,2301014),(600083,2300290)]{
        for scope in ["party","nearby","self"]{
            let s=DataStorage::new();s.enable_companion_mode();s.set_companion_meter(true);
            s.set_local_player_id(Some(101));s.append_nickname_authoritative(101,"Brawler test");
            s.note_map_load(map);s.append_mob(901,npc);s.register_boss(901);
            s.set_companion_meter_policy(&serde_json::json!({"scope":scope,"targets":"current"}));
            let hit=|actor,skill,at|{let mut p=ParsedDamagePacket::new();p.set_actor_id(actor);p.set_target_id(901);p.set_skill_code(skill);p.set_damage(100);p.set_timestamp(at);p};
            // Other force members are genuine observed class-skill actors, but their name packets are late.
            for id in 102..=110{s.append_damage(hit(id,17010000,1000+i64::from(id)));}
            s.append_damage(hit(101,19010000,1200));
            let v=s.companion_meter_snapshot().unwrap();
            assert_eq!(v["rows"].as_array().unwrap().len(),if scope=="self"{1}else{10});
            assert_eq!(v["total"],if scope=="self"{100}else{1000});
            if scope=="party"{assert_eq!(v["groupCoverage"],false);assert_eq!(v["observedOnly"],true);}
            if scope!="self"{
                assert!(v["rows"].as_array().unwrap().iter().any(|r|r["name"]=="Observed player #102"));
                s.append_nickname_authoritative(102,"Named remote");
                s.append_damage(hit(102,17010000,1300));
                let v=s.companion_meter_snapshot().unwrap();
                assert_eq!(v["rows"].as_array().unwrap().len(),10);
                assert_eq!(v["total"],1100);
                assert!(v["rows"].as_array().unwrap().iter().any(|r|r["name"]=="Named remote"));
            }
        }
    }
}

#[cfg(test)]
#[test]
fn companion_ludra_map_reload_preserves_roster_identity(){
    for map in [600081,600082,600083]{
        let s=DataStorage::new();s.enable_companion_mode();s.set_companion_meter(true);
        s.set_local_identity_from_game(101,Some("Brawler test".into()));s.note_self_server(1304);
        s.note_map_load(map);
        let members=(1u8..=10).map(|slot|{
            let name=if slot==1{"Brawler test".into()}else{format!("Member{slot}")};
            (name,PartyMember{slot,level:45,gear_score:3000,combat_power:100000,server_id:1304,dbid:(1304u64<<48)|u64::from(slot),job:Some(JobClass::Fighter)})
        }).collect();
        s.set_party_roster(members,true);
        s.append_nickname_authoritative(102,"Member2");
        s.note_map_load(map);
        let inner=s.inner.read();
        assert_eq!(inner.party_members.len(),10);
        assert_eq!(inner.local_player_id,Some(101));
        assert_eq!(companion_member(&inner,102),Some("Member2"));
    }
}

#[cfg(test)]
#[test]
fn companion_excludes_npc_damage_to_npc(){
    let s=DataStorage::new();s.enable_companion_mode();s.set_companion_meter(true);
    s.set_local_player_id(Some(101));s.append_nickname_authoritative(101,"Player");
    s.note_map_load(600081);s.append_mob(901,2301038);s.register_boss(901);
    s.append_mob(902,2301030);
    s.set_companion_meter_policy(&serde_json::json!({"scope":"nearby","targets":"current"}));
    let hit=|actor,at|{let mut p=ParsedDamagePacket::new();p.set_actor_id(actor);p.set_target_id(901);p.set_skill_code(17010000);p.set_damage(100);p.set_timestamp(at);p};
    s.append_damage(hit(101,1000));
    // An attacker classified as a mob must not appear in the player meter,
    // even if overlapping/stale player identity information is present.
    {let mut inner=s.inner.write();inner.known_player_ids.insert(902);inner.nickname_storage.insert(902,"Stale identity".into());}
    s.append_damage(hit(902,1100));
    assert_eq!(s.companion_meter_snapshot().unwrap()["total"],100);
    // The underlying resolved owner, not the summon entity itself, determines eligibility.
    {let mut inner=s.inner.write();inner.summon_storage.insert(903,101);}
    s.append_damage(hit(903,1200));
    let v=s.companion_meter_snapshot().unwrap();
    assert_eq!(v["total"],200);assert_eq!(v["rows"].as_array().unwrap().len(),1);
}
