// Included in combat/data_storage.rs. Abyss capture is opt-in. Bound the
// common entity cache even when the damage meter is disabled.
const ABYSS_ENTITY_HIGH: usize = 8192;
const ABYSS_ENTITY_LOW: usize = 6144;
const ABYSS_ACTIVE_BOSS_LIMIT: usize = 256;

fn companion_in_abyss(inner: &Inner) -> bool {
    inner.companion_mode && matches!(inner.current_map_id, Some(20..=23))
}

fn abyss_protected(inner: &Inner, id: i32, recent_bosses: &HashSet<i32>) -> bool {
    inner.local_player_id == Some(i64::from(id))
        || inner.permanent_nicknames.contains_key(&id)
        || inner.nickname_storage.get(&id).is_some_and(|name| inner.party_members.contains_key(name))
        || inner.companion_objectives.contains_key(&id)
        || recent_bosses.contains(&id)
}

fn forget_abyss_entity(inner: &mut Inner, id: i32) {
    inner.companion_abyss_seen.remove(&id);
    if inner.nickname_storage.remove(&id).is_some() {
        inner.names_generation += 1;
    }
    inner.authoritative_name_ids.remove(&id);
    inner.pending_nicknames.remove(&id);
    inner.known_player_ids.remove(&id);
    inner.actor_jobs.remove(&id);
    inner.mob_storage.remove(&id);
    inner.mob_hp_data.remove(&id);
    inner.mob_current_hp.remove(&id);
    inner.spawn_hp_ids.remove(&id);
    inner.boss_entity_ids.remove(&id);
    inner.boss_hp_now.remove(&id);
    inner.boss_hp_sent.remove(&id);
    inner.training_dummy_ids.remove(&id);
    inner.hp_floored_ids.remove(&id);
    inner.hp_reset_dummy_ids.remove(&id);
    inner.hp_max.remove(&id);
    inner.last_hp.remove(&id);
    inner.hp_from_max.remove(&id);
    inner.dead_entity_ids.remove(&id);
    inner.hostile_target_ids.remove(&id);
    inner.summon_storage.remove(&id);
    inner.summon_spawn_ids.remove(&id);
    inner.confirmed_summon_ids.remove(&id);
    inner.despawned_summon_ids.remove(&id);
}

fn trim_abyss_entities(inner: &mut Inner, limit: usize, active_id: Option<i32>) {
    if inner.companion_abyss_seen.len() <= limit {
        return;
    }
    let mut oldest: Vec<_> = inner.companion_abyss_seen.iter().map(|(&id, &order)| (order, id)).collect();
    // Partition by (sequence, entity) to keep deterministic ties without
    // sorting the whole crowd. Protect recent bosses before selecting victims.
    let mut bosses:Vec<_>=oldest.iter().copied()
        .filter(|(_,id)|inner.boss_entity_ids.contains(id)).collect();
    if bosses.len()>ABYSS_ACTIVE_BOSS_LIMIT {
        bosses.select_nth_unstable_by(ABYSS_ACTIVE_BOSS_LIMIT,|a,b|b.cmp(a));
        bosses.truncate(ABYSS_ACTIVE_BOSS_LIMIT);
    }
    let recent_bosses:HashSet<_>=bosses.into_iter().map(|(_,id)|id).collect();
    let remove=oldest.len()-limit;
    oldest.retain(|&(_,id)|Some(id)!=active_id&&!abyss_protected(inner,id,&recent_bosses));
    if oldest.len()>remove {
        oldest.select_nth_unstable(remove);
        oldest.truncate(remove);
    }
    for (_, id) in oldest {
        forget_abyss_entity(inner, id);
        inner.companion_abyss_evicted += 1;
    }
}

fn note_abyss_entity(inner: &mut Inner, id: i32) {
    if !companion_in_abyss(inner) || id <= 0 {
        return;
    }
    inner.companion_abyss_order += 1;
    inner.companion_abyss_seen.insert(id, inner.companion_abyss_order);
    if inner.companion_abyss_seen.len() > ABYSS_ENTITY_HIGH {
        trim_abyss_entities(inner, ABYSS_ENTITY_LOW, Some(id));
    }
}

fn update_abyss_scope(inner: &mut Inner, prior_map: Option<i32>) {
    if !inner.companion_mode {
        return;
    }
    if companion_in_abyss(inner) {
        if !matches!(prior_map, Some(20..=23)) {
            // Seed records that may have arrived before the map notification.
            let seen = &mut inner.companion_abyss_seen;
            for id in inner.mob_storage.keys()
                .chain(inner.nickname_storage.keys())
                .chain(inner.pending_nicknames.keys())
                .chain(inner.summon_storage.keys())
                .chain(inner.mob_hp_data.keys())
                .chain(inner.mob_current_hp.keys())
                .chain(inner.actor_jobs.keys())
                .chain(inner.last_hp.keys())
                .chain(inner.hp_max.keys())
                .chain(inner.known_player_ids.iter())
                .chain(inner.summon_spawn_ids.iter())
                .chain(inner.dead_entity_ids.iter())
                .chain(inner.hostile_target_ids.iter())
            {
                seen.entry(*id).or_insert(0);
            }
            trim_abyss_entities(inner, ABYSS_ENTITY_LOW, None);
        }
    } else if matches!(prior_map, Some(20..=23)) {
        // Allow a brief overlap in packet order when crossing between areas.
        // A new Abyss visit re-seeds facts from the live store.
        inner.companion_abyss_seen.clear();
    }
}

#[cfg(test)]
#[test]
fn companion_abyss_limits_churn_and_preserves_local_and_objective_facts() {
    let data = DataStorage::new();
    data.enable_companion_mode();
    data.note_map_load(20);
    data.set_companion_objectives_enabled(true);
    {
        let mut inner = data.inner.write();
        inner.local_player_id = Some(17);
        note_abyss_entity(&mut inner, 17);
        inner.nickname_storage.insert(17, "Local test player".into());
    }
    data.append_mob(31, 2600068);
    data.append_mob_hp(31, 100_000);
    data.set_mob_current_hp(31, 80_000);
    for id in 1000..(1000 + 4 * ABYSS_ENTITY_HIGH as i32) {
        data.append_mob(id, 1000001);
        data.append_mob_hp(id, 100);
        data.cache_pending_nickname(id, "nearby");
    }
    let inner = data.inner.read();
    assert!(inner.companion_abyss_seen.len() <= ABYSS_ENTITY_HIGH);
    assert!(inner.mob_storage.len() <= ABYSS_ENTITY_HIGH);
    assert!(inner.mob_hp_data.len() <= ABYSS_ENTITY_HIGH);
    assert!(inner.pending_nicknames.len() <= ABYSS_ENTITY_HIGH);
    assert!(inner.companion_abyss_evicted > 0);
    assert_eq!(inner.nickname_storage[&17],"Local test player");
    assert_eq!(inner.companion_objectives[&31].1,80_000);
}
#[cfg(test)]
#[test]
fn companion_abyss_partition_matches_oldest_eligible(){
    let data=DataStorage::new();
    let mut inner=data.inner.write();
    for id in 1..=2000 {
        inner.companion_abyss_seen.insert(id,(id%37) as u64);
        if id%4==0{inner.boss_entity_ids.insert(id);}
    }
    let mut ordered:Vec<_>=inner.companion_abyss_seen.iter().map(|(&id,&t)|(t,id)).collect();
    ordered.sort_unstable();
    let bosses:HashSet<_>=ordered.iter().rev().map(|&(_,id)|id).filter(|id|id%4==0).take(256).collect();
    let victim:HashSet<_>=ordered.iter().map(|&(_,id)|id).filter(|id|*id!=37&&!bosses.contains(id)).take(1000).collect();
    trim_abyss_entities(&mut inner,1000,Some(37));
    assert_eq!(inner.companion_abyss_seen.len(),1000);
    assert!(inner.companion_abyss_seen.keys().all(|id|!victim.contains(id)));
}
