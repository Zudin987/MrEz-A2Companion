// Selected independently validated December 16+ wire conventions.
// drixed/aion2-overlay 0fc0b0b1, 8e2eb1eb; SkeeveAN/Aion-DPS-Meter 9be741d4.
// Keep older capture layouts and unrelated effects intact.
export function season2CombatAccuracy(source,replaceOnce){
 source=replaceOnce(source,'        let is_damage = matches!(effect_type, 0x02 | 0x0A | 0x06 | 0x0E);','        let damage_effect = matches!(effect_type, 0x02 | 0x0A | 0x06 | 0x0E | 0x4A);','December heal classification');
 source=replaceOnce(source,'        let is_heal = effect_type == 0x01 || effect_type == 0x09 || effect_type == 0x0B;\n        if !is_damage && !is_heal {','        let heal_effect = matches!(effect_type, 0x01 | 0x09 | 0x0B);\n        if !damage_effect && !heal_effect {','December effect gate');
 source=replaceOnce(source,'if actor_info.length < 0 || (is_damage && actor_info.value == target_info.value) {','if actor_info.length <= 0 {','defer self-damage guard until skill classification');
 source=replaceOnce(source,'        let amount_info = read_varint(packet, offset);\n        if amount_info.length < 0 || amount_info.value <= 0 || amount_info.value > 99_999_999 {\n            return;\n        }\n\n        if is_heal {',`        // The December Absolution last tick has the ordinary 0A effect type.
        // Only the corroborated healing skill families override that classification.
        let known_heal = matches!(skill_code / 10_000, 1709 | 1716 | 1729);
        let is_heal = heal_effect || (known_heal && effect_type == 0x0A);
        if !is_heal && actor_info.value == target_info.value { return; }
        let first = read_varint(packet, offset);
        if first.length <= 0 { return; }
        // Reflected damage has two trailing u32 fields; require the effect's own skill.
        if effect_type == 0x4A {
            let tail=offset+first.length as usize;
            if !companion_reflected_tail(packet,tail,skill_code) {return;}
        }
        // For the recorded 0B Cleric periodic heals, the first amount is the
        // remaining effect total and the second is the tick itself. A malformed
        // or incomplete record must not inflate healing with the first number.
        let amount_info = if effect_type == 0x0B && known_heal {
            read_varint(packet, offset + first.length as usize)
        } else { first };
        if amount_info.length <= 0 || amount_info.value <= 0 || amount_info.value > 99_999_999 {
            return;
        }

        if is_heal {`,'December healing tick amount');
 source=replaceOnce(source,'                effect_type == 0x0B,\n                self.override_timestamp','                effect_type == 0x0B || (known_heal && effect_type == 0x0A),\n                self.override_timestamp','classify final heal tick');
 source=replaceOnce(source,'        if !self.dot_damage_skill_ids.contains(&skill_code) {','        if effect_type != 0x4A && !self.dot_damage_skill_ids.contains(&skill_code) {','validated reflected tick');
 // Published December capture fixture.
 source=replaceOnce(source,'    /// A heal tick from a capture (2026-10-05','    #[test]\n    fn companion_december_absolution_counts_only_the_tick() {\n        let storage = Arc::new(DataStorage::new());\n        let mut p = StreamProcessor::new(storage.clone(), Arc::new(SkillLookup::new()), Arc::new(NpcLookup::new()));\n        p.set_override_timestamp(Some(1_000));\n        p.parse_dot_packet(&hex("190538cd210ba917fe06eb810e67900c880638d30701"));\n        p.parse_dot_packet(&hex("170538cd210aa917fe06eb810e67880638d30701"));\n        let heals = storage.get_heal_snapshot();\n        let heal = &heals[&2985][&(17290040, true)];\n        assert_eq!((heal.total_heal, heal.tick_count), (1552, 2));\n        assert!(storage.get_combat_snapshot().is_empty());\n    }\n\n    /// A heal tick from a capture (2026-10-05','December Absolution fixture');
 // Prefer the structurally confirmed December NPC field over a coincidental
 // 00 40 02 byte pattern elsewhere in the owner name or optional payload.
 source=replaceOnce(source,'fn spawn_mob_code(packet: &[u8], start_offset: usize) -> Option<(i32, usize)> {',`fn s2_spawn_code(packet:&[u8],offset:usize)->Option<(i32,usize)>{
    if packet.get(offset+2..offset+4)?!=[0,0]{return None}
    let at=match *packet.get(offset+4)?{
      0=>offset+5,
      1=>{let n=usize::from(*packet.get(offset+5)?);let start=offset+6;exact_name(packet.get(start..start+n)?)?;start+n},
      _=>return None
    };
    let b=packet.get(at..at+6)?;
    if b[3]!=0||!matches!(b[4],0|0x40)||b[5]!=2{return None}
    let code=i32::from_le_bytes(b[..4].try_into().ok()?);
    (2_000_000..3_000_000).contains(&code).then_some((code,at+3))
}
fn spawn_mob_code(packet: &[u8], start_offset: usize) -> Option<(i32, usize)> {
    if let Some(result)=s2_spawn_code(packet,start_offset){return Some(result)}`,'December structured summon spawn');
 source=replaceOnce(source,'    read_name_at(MASK_U32_SUBTREE).or_else(|| read_name_at(MASK_U16_SUBTREE))','    if s2_spawn_code(packet,offset).is_some(){return read_name_at(MASK_U32_SUBTREE)}\n    read_name_at(MASK_U32_SUBTREE).or_else(|| read_name_at(MASK_U16_SUBTREE))','December unnamed summons cannot fall back to false owner');
 source=replaceOnce(source,'        let skill_code = parse_u32_le(packet, offset) as i32 / 100;','        let raw_effect = parse_u32_le(packet, offset);\n        // Thamon healing effect, not player damage (December capture).\n        if matches!(raw_effect, 160466011 | 160467011 | 122069011) { return; }\n        let skill_code = raw_effect as i32 / 100;','Thamon exact healing effect exclusion');
 source=replaceOnce(source,'            if no_value {\n                // An entry of a hit with no value at all',`            if no_value {
                // A decoded miss on the local target is evade evidence, never a resist.
                if !require_trusted && dummy_type==1 && actor_value!=target_value {
                    crate::plugins::companion_cooldowns::observe_defense(i64::from(target_value),false);
                }
                // An entry of a hit with no value at all`,'local evade cooldown trigger');
 source+=`\nfn companion_reflected_tail(packet:&[u8],tail:usize,skill:i32)->bool{packet.len()==tail.saturating_add(8)&&packet.get(tail+4..tail+8).is_some_and(|b|i32::from_le_bytes(b.try_into().unwrap())==skill)}\n#[cfg(test)]\n#[test]\nfn companion_reflected_tail_validation(){let mut p=vec![0,1,2,3,4,5,6,7,8];p[5..9].copy_from_slice(&11410040i32.to_le_bytes());assert!(companion_reflected_tail(&p,1,11410040));assert!(!companion_reflected_tail(&p[..8],1,11410040));assert!(!companion_reflected_tail(&p,1,11410041));}\n#[cfg(test)]
#[test]
fn companion_december_spawn_fields(){
    let mut named=vec![0x5f,0,0,0,1,9];
    named.extend(b"SonOfGunz");
    named.extend([0xd4,0x90,0x2c,0,0x40,2]);
    assert_eq!(spawn_mob_code(&named,0),Some((0x2c90d4,18)));
    assert_eq!(spawn_name_at(&named,0).unwrap().0,"SonOfGunz");
    let unnamed=[0x5f,0,0,0,0,0x21,0x91,0x2c,0,0x40,2];
    assert_eq!(spawn_mob_code(&unnamed,0),Some((0x2c9121,8)));
    assert!(spawn_name_at(&unnamed,0).is_none());
}\n`;
 return source;
}
export function season2Roster(source,replaceOnce){
 return replaceOnce(source,'            33..=36 => Some(JobClass::Chanter),\n            _ => None,','            33..=36 => Some(JobClass::Chanter),\n            45..=48 => Some(JobClass::Fighter),\n            _ => None,','Brawler roster class codes')+
 '\n#[cfg(test)]\n#[test]\nfn companion_global_brawler_roster_codes() {\n    for code in 45..=48 { assert_eq!(JobClass::from_roster_class(code), Some(JobClass::Fighter)); }\n    for code in 37..=44 { assert_eq!(JobClass::from_roster_class(code), None); }\n}\n';
}
