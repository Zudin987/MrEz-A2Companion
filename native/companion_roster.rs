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

fn companion_health(inner:&mut Inner,id:i32,dead:bool){
    if inner.companion_meter.is_none(){return}
    let member=companion_member(inner,id).map(str::to_owned);
    let mut roster=Vec::new();
    if dead&&member.is_some(){
        if inner.self_in_roster&&inner.party_members.len()<=32{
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
    view["partySize"]=json!(inner.party_members.len().max(1));
    let size=inner.party_members.len();
    if !inner.self_in_roster||size<2||!inner.current_map_id.is_some_and(|m|(600_000..700_000).contains(&m)){return}
    let (mut current,mut average,mut duplicate)=(0.0,0.0,false);
    let mut seen=std::collections::BTreeSet::new();
    if let Some(rows)=view["rows"].as_array(){
        for row in rows{
            let Some(name)=row["id"].as_i64().and_then(|id|companion_member(inner,id as i32))else{continue};
            if row["name"].as_str()!=Some(name)||!seen.insert(name){duplicate=true;continue}
            current+=row["currentDps"].as_f64().unwrap_or(0.0);
            average+=row["dps"].as_f64().unwrap_or(0.0);
        }
    }
    view["groupSize"]=json!(size);
    view["groupCurrentDps"]=json!(current);
    view["groupAverageDps"]=json!(average);
    view["groupObserved"]=json!(seen.len());
    view["groupCoverage"]=json!(!duplicate&&seen.len()==size);
}
