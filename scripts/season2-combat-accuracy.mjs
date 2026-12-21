// Selected independently validated December 16+ wire conventions.
// drixed/aion2-overlay 0fc0b0b1, 8e2eb1eb; SkeeveAN/Aion-DPS-Meter 9be741d4.
// Keep older capture layouts and unrelated effects intact.
export function season2CombatAccuracy(source,replaceOnce){
 source=replaceOnce(source,'        let is_damage = matches!(effect_type, 0x02 | 0x0A | 0x06 | 0x0E);','        let damage_effect = matches!(effect_type, 0x02 | 0x0A | 0x06 | 0x0E);','December heal classification');
 source=replaceOnce(source,'        let is_heal = effect_type == 0x01 || effect_type == 0x09 || effect_type == 0x0B;\n        if !is_damage && !is_heal {','        let heal_effect = matches!(effect_type, 0x01 | 0x09 | 0x0B);\n        if !damage_effect && !heal_effect {','December effect gate');
 source=replaceOnce(source,'if actor_info.length < 0 || (is_damage && actor_info.value == target_info.value) {','if actor_info.length <= 0 {','defer self-damage guard until skill classification');
 source=replaceOnce(source,'        let amount_info = read_varint(packet, offset);\n        if amount_info.length < 0 || amount_info.value <= 0 || amount_info.value > 99_999_999 {\n            return;\n        }\n\n        if is_heal {',`        // The December Absolution last tick has the ordinary 0A effect type.
        // Only the corroborated healing skill families override that classification.
        let known_heal = matches!(skill_code / 10_000, 1709 | 1716 | 1729);
        let is_heal = heal_effect || (known_heal && effect_type == 0x0A);
        if !is_heal && actor_info.value == target_info.value { return; }
        let first = read_varint(packet, offset);
        if first.length <= 0 { return; }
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
 // Published December capture fixture.
 source=replaceOnce(source,'    /// A heal tick from a capture (2026-10-05','    #[test]\n    fn companion_december_absolution_counts_only_the_tick() {\n        let storage = Arc::new(DataStorage::new());\n        let mut p = StreamProcessor::new(storage.clone(), Arc::new(SkillLookup::new()), Arc::new(NpcLookup::new()));\n        p.set_override_timestamp(Some(1_000));\n        p.parse_dot_packet(&hex("190538cd210ba917fe06eb810e67900c880638d30701"));\n        p.parse_dot_packet(&hex("170538cd210aa917fe06eb810e67880638d30701"));\n        let heals = storage.get_heal_snapshot();\n        let heal = &heals[&2985][&(17290040, true)];\n        assert_eq!((heal.total_heal, heal.tick_count), (1552, 2));\n        assert!(storage.get_combat_snapshot().is_empty());\n    }\n\n    /// A heal tick from a capture (2026-10-05','December Absolution fixture');
 return source;
}
export function season2Roster(source,replaceOnce){
 return replaceOnce(source,'            33..=36 => Some(JobClass::Chanter),\n            _ => None,','            33..=36 => Some(JobClass::Chanter),\n            45..=48 => Some(JobClass::Fighter),\n            _ => None,','Brawler roster class codes')+
 '\n#[cfg(test)]\n#[test]\nfn companion_global_brawler_roster_codes() {\n    for code in 45..=48 { assert_eq!(JobClass::from_roster_class(code), Some(JobClass::Fighter)); }\n    for code in 37..=44 { assert_eq!(JobClass::from_roster_class(code), None); }\n}\n';
}
