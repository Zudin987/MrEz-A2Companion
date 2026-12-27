// Verified Waffle meter 4f34969b (2026-12-23) and RemainHpStatDecodeTests:
// 00 8D is an entity stat list, not a fixed 32-bit current-HP record.
// Keep legacy embedded/unknown-entity handling, but use complete frames for known bosses.
export function applyWeeklyBossHp(stream,data,replaceOnce){
 stream=replaceOnce(stream,`        if data.len() >= 4 {
            self.scan_for_entity_hp(data);
        }`,`        if self.data_storage.companion_capture_mode() {
            for r in regions {
                let bytes = &data[r.clone()];
                if let Some((id, max, current)) = companion_boss_stat_hp(bytes) {
                    if self.data_storage.note_companion_boss_stat_hp(id, max, current) { continue; }
                }
                self.scan_for_entity_hp(bytes);
            }
        } else if data.len() >= 4 {
            self.scan_for_entity_hp(data);
        }`,'weekly boss stat frame order');
 stream+=`
 // Only accept a complete, exactly consumed 00 8D frame. Stat 0 is current,
 // stat 7 is maximum; neither is inferred from the other.
 fn companion_boss_stat_hp(packet: &[u8]) -> Option<(i32, Option<i64>, Option<i64>)> {
    let len = read_varint(packet, 0);
    if len.length <= 0 || super::framing::frame_size(len.value, len.length)? != packet.len() { return None; }
    let mut at = len.length as usize;
    if packet.get(at..at+2)? != [0, 0x8d] { return None; }
    at += 2;
    let id = read_varint(packet, at);
    if id.length <= 0 || !(100..=9_999_999).contains(&id.value) { return None; }
    at += id.length as usize;
    let mask = read_varint(packet, at);
    if mask.length <= 0 || !matches!(mask.value, 2 | 3) { return None; }
    at += mask.length as usize;
    if mask.value & 1 != 0 {
        let n = usize::from(*packet.get(at)?);
        at += 1 + n * 5;
    }
    let n = usize::from(*packet.get(at)?);
    at += 1;
    if at + n * 9 != packet.len() { return None; }
    let (mut max, mut current) = (None, None);
    for entry in packet[at..].chunks_exact(9) {
        let value = i64::try_from(u64::from_le_bytes(entry[1..9].try_into().ok()?)).ok()?;
        match entry[0] {
            0 if current.is_none() => current = Some(value),
            7 if max.is_none() => max = Some(value),
            0 | 7 => return None,
            _ => {}
        }
    }
    Some((id.value, max, current))
 }

 #[cfg(test)]
 #[test]
 fn companion_weekly_boss_hp_stat_frames() {
    let storage = Arc::new(DataStorage::new());
    let mut p = StreamProcessor::new(storage.clone(), Arc::new(SkillLookup::new()), Arc::new(NpcLookup::new()));
    storage.enable_companion_mode();
    storage.note_map_load(20);
    let id = 12015;
    storage.append_mob(id, 2600068);
    storage.register_boss(id);
    storage.append_mob_hp(id, 729_000_000);
    let frame = |stats: &[(u8, i64)]| {
        let mut bytes = vec![0, 0, 0x8d, 0xef, 0x5d, 2, stats.len() as u8];
        for &(stat, value) in stats { bytes.push(stat); bytes.extend(value.to_le_bytes()); }
        bytes[0] = (bytes.len() + 3) as u8;
        bytes
    };
    let raise = frame(&[(7,21_870_000_000),(0,21_870_000_000)]);
    assert_eq!(p.consume_stream(&raise), raise.len());
    assert_eq!(storage.spawn_max_hp(id), Some(21_870_000_000));
    assert_eq!(storage.get_mob_current_hp(id), Some(21_870_000_000));
    // Max-only notification must not publish a current-HP reading.
    let max_only = frame(&[(7,21_870_000_000)]);
    p.consume_stream(&frame(&[(0,10_978_752_501)]));
    p.consume_stream(&max_only);
    assert_eq!(storage.get_mob_current_hp(id), Some(10_978_752_501));
    // A smaller max on the kill frame does not change the fight denominator.
    p.consume_stream(&frame(&[(7,729_000_000),(0,0)]));
    assert_eq!(storage.get_mob_current_hp(id), Some(0));
    assert_eq!(storage.spawn_max_hp(id), Some(21_870_000_000));
    assert!(companion_boss_stat_hp(&raise[..raise.len()-1]).is_none());
    let mut malformed=raise.clone(); malformed[5]=4;
    assert!(companion_boss_stat_hp(&malformed).is_none());
    let mut resource=vec![0,0,0x8d,0xef,0x5d,3,1,1,0,0,0,0,1,0];
    resource.extend(2_500_000_000i64.to_le_bytes());
    resource[0]=(resource.len()+3) as u8;
    assert_eq!(companion_boss_stat_hp(&resource),Some((id,None,Some(2_500_000_000))));
 }
 `;
 data=replaceOnce(data,'    pub fn spawn_max_hp(&self, id: i32) -> Option<i64> {',`    pub fn companion_capture_mode(&self) -> bool { self.inner.read().companion_mode }

    // Only server stat 7 can replace an authoritative denominator. Never
    // lower it on a kill/reset packet or mistake an observed peak for max.
    pub fn note_companion_boss_stat_hp(&self, id:i32, max:Option<i64>, current:Option<i64>) -> bool {
        let current = {
            let mut inner = self.inner.write();
            if !inner.companion_mode || !inner.boss_entity_ids.contains(&id)
                || !inner.mob_storage.contains_key(&id) || inner.known_player_ids.contains(&id)
                || inner.confirmed_summon_ids.contains(&id) { return false; }
            let cap = if matches!(inner.current_map_id, Some(20..=23)) { 1_000_000_000_000 } else { 10_000_000_000 };
            if let Some(value) = max.filter(|&v| v > 0 && v <= cap) {
                let old = inner.mob_hp_data.get(&id).copied().unwrap_or(0);
                if !inner.spawn_hp_ids.contains(&id) || value > old {
                    inner.mob_hp_data.insert(id,value);
                    inner.spawn_hp_ids.insert(id);
                    inner.companion_objectives.remove(&id);
                    if let Some(m) = inner.companion_meter.as_mut() { m.invalidate_target_hp(id); }
                }
            }
            let bound = if inner.spawn_hp_ids.contains(&id) {
                inner.mob_hp_data.get(&id).copied().unwrap_or(0)
            } else { 100_000_000 };
            current.filter(|&hp| hp >= 0 && hp <= bound && hp <= cap)
        };
        if let Some(hp) = current { self.set_mob_current_hp(id,hp); }
        true
    }

    pub fn spawn_max_hp(&self, id: i32) -> Option<i64> {`,'server-confirmed boss maximum HP');
 return {stream,data};
}
