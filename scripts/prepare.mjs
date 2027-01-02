import fs from 'node:fs';
import {brandRuntime} from './brand-runtime.mjs';
import {buildSettingsIndex} from './ux-settings-index.mjs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const upstream=path.resolve(process.argv[2] || path.join(root,'.upstream'));
const pin="652a6da5bdf4acfb66135d5aee1db8e7a03c52c7";
const actual=execFileSync('git',['-C',upstream,'rev-parse','HEAD'],{encoding:'utf8'}).trim();
if(actual!==pin) throw new Error('Wrong upstream commit: '+actual);
import {applySeason2Data} from './season2-data.mjs';
applySeason2Data(upstream);
const patches={
  "src-tauri/src/capture/abnormal.rs": [
    ["impl Timeline {\n","/// Only current self-stat packets matter to the Companion runtime.\npub(crate) fn is_stat_packet(packet: &[u8]) -> bool {\n    let len = read_varint(packet, 0).length;\n    if len <= 0 { return false; }\n    let at = len as usize;\n    packet.get(at..at + 2).is_some_and(|op| op == STATS_CHANGED || op == ALL_STATS)\n}\n\nimpl Timeline {\n    /// Fold the latest stats directly into the current sheet. No per-entity\n    /// abnormal instances, stat history or copies of framed packets.\n    pub(crate) fn note_companion_stats(&mut self, ms: i64, packet: &[u8]) {\n        if !is_stat_packet(packet) { return; }\n        if let Some(Record::Stats { entity, values }) = parse(packet) {\n            if entity.is_some() { self.own = entity; }\n            if !values.is_empty() {\n                self.stat_base.apply(&StatEvent { ms, entity, whole_sheet: entity.is_none(), values });\n                self.stat_seq += 1;\n            }\n        }\n    }\n\n"],
    ["    #[test]\n    fn the_sheet_adds_up_to_the_stat_page() {","    #[test]\n    fn companion_policy_keeps_current_stats_without_history() {\n        let mut normal = Timeline::default();\n        let mut companion = Timeline::default();\n        for packet in [hex(LOGIN_SHEET), hex(LOGIN_CHANGES)] {\n            normal.note(1000, &packet);\n            companion.note_companion_stats(1000, &packet);\n        }\n        let expected = normal.stat_sheet_at(i64::MAX);\n        let actual = companion.stat_sheet_at(i64::MAX);\n        assert_eq!(actual.entity, expected.entity);\n        assert_eq!(actual.values, expected.values);\n        let on = hex(STATS_ON);\n        let off = hex(STATS_OFF);\n        for i in 0..50_000 {\n            companion.note_companion_stats(2000 + i, if i % 2 == 0 { &on } else { &off });\n        }\n        assert_eq!(companion.stat_sheet_at(i64::MAX).values.get(&65), Some(&900));\n        assert_eq!(companion.stat_seq, 50_002);\n        assert!(companion.stat_packets.is_empty());\n        assert!(companion.stats.is_empty());\n        assert!(companion.is_empty());\n    }\n\n    #[test]\n    fn the_sheet_adds_up_to_the_stat_page() {"]
  ],
  "src-tauri/src/combat/data_storage.rs": [
    ["    pub fn note_abnormal_packet(&self, packet: &[u8]) {\n        let ms = now_ms();","    pub fn note_abnormal_packet(&self, packet: &[u8]) {\n        // Companion has no fight timeline. Retain the current own-stat sheet\n        // used by assistants, but do not accumulate other entities' buffs.\n        let companion = self.inner.read().companion_mode;\n        if companion {\n            if abnormal::is_stat_packet(packet) {\n                self.abnormals.lock().timeline.note_companion_stats(now_ms(), packet);\n            }\n            return;\n        }\n        let ms = now_ms();"],
    [
      "    pub fn current_dungeon_id(&self) -> i32 {",
      "    /// Companion's native decoder gate uses the observed map, not a guessed dungeon.\n    pub fn companion_map_id(&self) -> Option<i32> {\n        self.inner.read().current_map_id\n    }\n\n    pub fn current_dungeon_id(&self) -> i32 {"
    ],
    [
      "struct Inner {\n    /// Aggregated combat data per target",
      "struct Inner {\n    /// True only in the standalone Companion runtime; parser tests retain original semantics.\n    companion_mode: bool,\n    /// Aggregated combat data per target"
    ],
    [
      "            inner: RwLock::new(Inner {\n                target_combat:",
      "            inner: RwLock::new(Inner {\n                companion_mode: false,\n                target_combat:"
    ],
    [
      "    pub fn append_damage(&self, pdp: ParsedDamagePacket) {",
      "    pub fn enable_companion_mode(&self) {\n        self.inner.write().companion_mode = true;\n    }\n\n    pub fn append_damage(&self, pdp: ParsedDamagePacket) {"
    ],
    [
      "                // Also record per-skill so ally heals show in the HEAL view (the",
      "                if inner.companion_mode { return; }\n                // Also record per-skill so ally heals show in the HEAL view (the"
    ],
    [
      "        if inner.training_dummy_ids.contains(&target_id) {\n            let key = (target_id, actor_id);",
      "        if !inner.companion_mode && inner.training_dummy_ids.contains(&target_id) {\n            let key = (target_id, actor_id);"
    ],
    [
      "        let Some(actor) = inner.target_combat.get_mut(&target_id).and_then(|t| t.actors.get_mut(&actor_id)) else {",
      "        if inner.companion_mode { let actor=summon_resolver::resolve(actor_id,&inner.summon_storage);let own=inner.local_player_id==Some(i64::from(actor));let party=companion_member(&inner,actor).is_some()&&!own;let known=inner.known_player_ids.contains(&actor)&&inner.nickname_storage.contains_key(&actor);let dummy=inner.training_dummy_ids.contains(&target_id)||inner.hp_reset_dummy_ids.contains(&target_id);let policy=inner.companion_meter_policy;if dummy&&!own&&(!companion_dummy_actor(&inner,actor)||!known||policy.scope==1&&!companion_roster_ready(&inner)){return false;}if !inner.mob_storage.contains_key(&target_id)||inner.known_player_ids.contains(&target_id)||inner.summon_storage.contains_key(&target_id)||!policy.eligible(inner.current_map_id,dummy,inner.boss_entity_ids.contains(&target_id))||!policy.actor(own,party,known,dummy){return false;}return inner.companion_meter.as_mut().is_some_and(|m|m.note_no_damage(target_id,actor,skill_code,matches!(kind,NoDamageHit::Resist),now_ms())); }\n        let Some(actor) = inner.target_combat.get_mut(&target_id).and_then(|t| t.actors.get_mut(&actor_id)) else {"
    ],
    [
      "        let from = inner.current_map_id.replace(map_id);",
      "        let from = inner.current_map_id.replace(map_id);\n        if inner.companion_mode {\n            // Only transient meter aggregates; keep the independent HP, entity, identity and inventory state.\n            inner.target_combat.clear();\n            inner.heal_storage.clear();\n            inner.held_dot_ticks.clear();\n        }"
    ],
    [
      "        self.capture_own_heal(&inner, actor_id, target_id, skill_code, amount, is_hot, timestamp);\n        let e = inner",
      "        self.capture_own_heal(&inner, actor_id, target_id, skill_code, amount, is_hot, timestamp);\n        if inner.companion_mode {\n            let actor=summon_resolver::resolve(actor_id,&inner.summon_storage);\n            if skill_code!=PASSIVE_REGEN_SKILL&&inner.companion_meter.is_some(){let own=inner.local_player_id==Some(i64::from(actor));let member=companion_member(&inner,actor).map(str::to_owned);if let Some(m)=inner.companion_meter.as_mut(){if let Some(name)=member{m.support(actor,&name,own,amount,timestamp);}else{m.healing(actor,amount,timestamp);}if own{m.heal_detail(actor,target_id,skill_code,is_hot,amount,timestamp);}}}\n            return;\n        } // bounded observed healing; no heal timelines\n        let e = inner"
    ],
    [
      "    // Get or create target combat data\n    let target_data =",
      "    // Companion retains only small aggregate identity hints, not timelines.\n    let companion = inner.companion_mode;\n    if companion && !inner.target_combat.contains_key(&target_id) && inner.target_combat.len() >= 64 {\n        if let Some(oldest) = inner.target_combat.iter().min_by_key(|(id, t)| (t.last_damage_time, **id)).map(|(&id, _)| id) {\n            inner.target_combat.remove(&oldest);\n        }\n    }\n    // Get or create target combat data\n    let target_data ="
    ],
    [
      "    // Update actor data within target\n    let actor_data =",
      "    // Update actor data within target\n    if companion && !target_data.actors.contains_key(&actor_id) && target_data.actors.len() >= 32 { return; }\n    let actor_data ="
    ],
    [
      "    let skill_key = (skill_code, pdp.is_dot());\n    let skill_data =",
      "    let skill_key = (skill_code, pdp.is_dot());\n    if companion && !actor_data.skills.contains_key(&skill_key) && actor_data.skills.len() >= 24 { return; }\n    let skill_data ="
    ],
    [
      "    skill_data.hit_timestamps.push(timestamp);",
      "    if !companion { skill_data.hit_timestamps.push(timestamp); }"
    ],
    [
      "    for target in inner.target_combat.values_mut() {\n        if let Some(data) = target.actors.remove(&id) {\n            target.actors.entry(owner).or_insert_with(ActorCombatData::new).absorb(data);\n        }\n    }\n    move_heals(inner, id, owner);",
      "    if inner.companion_mode {\n        // The old entity's meter-only aggregate must not migrate into another\n        // actor: merging disjoint skill maps bypasses Companion's skill cap.\n        for target in inner.target_combat.values_mut() {\n            target.actors.remove(&id);\n        }\n        return;\n    }\n    for target in inner.target_combat.values_mut() {\n        if let Some(data) = target.actors.remove(&id) {\n            target.actors.entry(owner).or_insert_with(ActorCombatData::new).absorb(data);\n        }\n    }\n    move_heals(inner, id, owner);"
    ],
    [
      "    fn hit(actor: i32, target: i32, at: i64, damage: i32, dot: bool) -> ParsedDamagePacket {",
      "    #[test]\n    fn companion_policy_bounds_combat_retention() {\n        let s = DataStorage::new();\n        s.enable_companion_mode();\n        // 100,000 realistic hits across a crowded set of targets, actors and skills.\n        // Directly exercise the aggregator to isolate its memory contract from identity classification.\n        {\n            let mut inner = s.inner.write();\n            for i in 0..100_000i32 {\n                let mut p = hit(1000 + (i % 1000), 9000 + ((i / 1000) % 100), i as i64, 100, false);\n                p.set_skill_code(11010000 + i % 64);\n                apply_damage(&mut inner, &p);\n            }\n            assert!(inner.target_combat.len() <= 64);\n            for target in inner.target_combat.values() {\n                assert!(target.actors.len() <= 32);\n                for actor in target.actors.values() {\n                    assert!(actor.skills.len() <= 24);\n                    assert!(actor.skills.values().all(|skill| skill.hit_timestamps.is_empty()));\n                }\n            }\n        }\n        // Exercise skill saturation explicitly: the flood above mostly varies actors.\n        {\n            let mut inner = s.inner.write();\n            let target_id = 42;\n            let owner = 1000;\n            let summon = 1001;\n            for actor in [owner, summon] {\n                for j in 0..64i32 {\n                    let mut p = hit(actor, target_id, 100_001 + j as i64, 100, false);\n                    p.set_skill_code(11010000 + (actor - owner) * 100 + j);\n                    apply_damage(&mut inner, &p);\n                }\n            }\n            assert_eq!(inner.target_combat[&target_id].actors[&owner].skills.len(), 24);\n            assert_eq!(inner.target_combat[&target_id].actors[&summon].skills.len(), 24);\n            inner.summon_storage.insert(summon, owner);\n            forget_entity(&mut inner, summon);\n            assert_eq!(inner.target_combat[&target_id].actors[&owner].skills.len(), 24);\n            assert!(!inner.target_combat[&target_id].actors.contains_key(&summon));\n        }\n        s.note_map_load(20);\n        assert!(s.inner.read().target_combat.is_empty());\n        assert_eq!(s.companion_map_id(), Some(20));\n    }\n\n    fn hit(actor: i32, target: i32, at: i64, damage: i32, dot: bool) -> ParsedDamagePacket {"
    ]
  ],
  "src-tauri/src/plugins/mod.rs": [
    [
      "use decoder::{Decoder, DecoderSpec};",
      "use decoder::{Decoder, DecoderSpec};\nmod companion_policy;"
    ],
    [
      "    data: Value,\n}\n\n/// Decoded events reach",
      "    data: Value,\n    wire_bytes: usize,\n}\n\nstatic DROPPED: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);\n\nfn companion_enqueue(pending: &mut Vec<Pending>, item: Pending) {\n    // Queue drops are also available in local Diagnostics.\n    let priority = companion_policy::map_event(&item.event);\n    let mut bytes: usize = pending.iter().map(|p| p.wire_bytes).sum();\n    if item.wire_bytes <= companion_policy::MAX_EVENT_BYTES {\n        if priority {\n            while !pending.is_empty() && !companion_policy::fits(pending.len(), bytes, item.wire_bytes) {\n                let i = pending.iter().position(|p| !companion_policy::map_event(&p.event)).unwrap_or(0);\n                bytes = bytes.saturating_sub(pending.remove(i).wire_bytes);\n                let n = DROPPED.fetch_add(1, Ordering::Relaxed) + 1;\n                if n.is_power_of_two() { tracing::warn!(\"Companion: decoder queue dropped {n} events (map priority)\"); }\n            }\n        }\n        if companion_policy::fits(pending.len(), bytes, item.wire_bytes) {\n            pending.push(item);\n            return;\n        }\n    }\n    let n = DROPPED.fetch_add(1, Ordering::Relaxed) + 1;\n    if n.is_power_of_two() { tracing::warn!(\"Companion: decoder queue dropped {n} events (bounded queue)\"); }\n}\n\n/// Decoded events reach"
    ],
    [
      "        let body = &packet[at + 2..];\n        let off = self.off.read()",
      "        let body = &packet[at + 2..];\n        // This runs before the parser's map update; map frames themselves always pass.\n        let map = app.try_state::<AppState>().and_then(|s| s.data_storage.companion_map_id());\n        let off = self.off.read()"
    ],
    [
      "                let Some(data) = d.decode(body) else { continue };",
      "                if !companion_policy::allows(&plugin.manifest.id, &d.name, map) { continue; }\n                let Some(data) = d.decode(body) else { continue };"
    ],
    [
      "                self.pending.lock().unwrap_or_else(|p| p.into_inner()).push(Pending {",
      "                let wire_bytes = serde_json::to_vec(&data).map(|v| v.len()).unwrap_or(usize::MAX);\n                companion_enqueue(&mut self.pending.lock().unwrap_or_else(|p| p.into_inner()), Pending {"
    ],
    [
      "                    event: format!(\"decoded:{}\", d.name),\n                    data,",
      "                    event: format!(\"decoded:{}\", d.name),\n                    data,\n                    wire_bytes,"
    ],
    [
      "        for plugin in ids {\n            pending.push(Pending {",
      "        let wire_bytes = serde_json::to_vec(&data).map(|v| v.len()).unwrap_or(usize::MAX);\n        if wire_bytes > companion_policy::MAX_EVENT_BYTES { return; }\n        for plugin in ids {\n            companion_enqueue(&mut pending, Pending {"
    ],
    [
      "                data: data.clone(),\n            });",
      "                data: data.clone(),\n                wire_bytes,\n            });"
    ],
    [
      "Pending { at, settle, read_ms: 0, plugin: plugin.into(), event: name.into(), data: serde_json::Value::Null }",
      "Pending { at, settle, read_ms: 0, plugin: plugin.into(), event: name.into(), data: serde_json::Value::Null, wire_bytes: 4 }"
    ]
  ],
  "src-tauri/src/app.rs": [
    [
      "            let settings = Settings::new(app_data_dir.clone());",
      "            let settings = Settings::new(app_data_dir.clone());\n            // Independent profile. Never read the original meter's settings or account.\n            settings.set(\"dpsMeter.showMeter\", \"false\");\n            settings.set(\"dpsMeter.shareData\", \"false\");\n            settings.set(\"dpsMeter.saveRawPackets\", \"false\");\n            settings.set(\"dpsMeter.newInstall\", \"false\");\n            settings.set(crate::plugins::DEV_MODE_KEY, \"true\");\n            if let Err(e) = seed_companion_plugins(&resource_dir, &app_data_dir) {\n                tracing::warn!(\"Companion bundled plugin setup: {e}\");\n            }\n            let folders: Vec<String> = [\"boss-telegraph\", \"heal-alert\", \"objective-tracker\", \"black-cloud-cards\"].iter()\n                .map(|id| app_data_dir.join(\"custom_plugins\").join(id))\n                .filter(|p| p.join(\"manifest.json\").is_file())\n                .map(|p| p.to_string_lossy().into_owned()).collect();\n            settings.set(crate::plugins::DEV_FOLDERS_KEY, &serde_json::to_string(&folders).unwrap_or_else(|_| \"[]\".into()));"
    ],
    [
      "            if new_install {\n                settings.set(\"dpsMeter.newInstall\", \"true\");\n            }",
      "            if new_install {\n                settings.set(\"dpsMeter.newInstall\", \"false\");\n            }"
    ],
    [
      "            let handle_dps = app.handle().clone();",
      "            // Companion alpha: retain parser state, but never start the periodic DPS calculator.\n            #[cfg(any())]\n            let handle_dps = app.handle().clone();\n            #[cfg(any())]"
    ],
    [
      "            let handle_save = app.handle().clone();",
      "            // No periodic combat history or upload maintenance in companion mode.\n            #[cfg(any())]\n            let handle_save = app.handle().clone();\n            #[cfg(any())]"
    ],
    [
      "fn fights_before_reset(app: &tauri::AppHandle) -> Option<(Vec<FightRecord>, share::SliceNames)> {",
      "fn fights_before_reset(app: &tauri::AppHandle) -> Option<(Vec<FightRecord>, share::SliceNames)> {\n    // Companion does not persist combat history.\n    if std::hint::black_box(true) { return None; }"
    ],
    [
      "fn meter_wanted(app: &tauri::AppHandle) -> bool {\n    app.try_state::<AppState>()\n        .and_then(|s| s.settings.get(SHOW_METER_KEY))\n        .as_deref()\n        != Some(\"false\")\n}",
      "fn meter_wanted(_app: &tauri::AppHandle) -> bool { false }"
    ],
    [
      "fn set_meter_wanted(app: &tauri::AppHandle, shown: bool) {",
      "fn set_meter_wanted(app: &tauri::AppHandle, _shown: bool) {\n    let shown = false;"
    ],
    [
      "pub(crate) fn toggle_meter(app: &tauri::AppHandle) {\n    if let Some(window) = meter_out_of_sight(app) {\n        show_meter_again(app, &window);\n        return;\n    }\n    set_meter_wanted(app, !meter_wanted(app));\n}",
      "pub(crate) fn toggle_meter(app: &tauri::AppHandle) {\n    let handle = app.clone();\n    tauri::async_runtime::spawn(async move { let _ = open_settings_window(handle).await; });\n}"
    ],
    [
      "            crate::presence::spawn(app.handle().clone());",
      "            { /* Companion: presence disabled. */ }"
    ],
    [
      "            crate::supply_report::spawn(app.handle().clone());",
      "            { /* Companion: supply_report disabled. */ }"
    ],
    [
      "            crate::gather_report::spawn(app.handle().clone());",
      "            { /* Companion: gather_report disabled. */ }"
    ],
    [
      "            crate::power_report::spawn(app.handle().clone());",
      "            { /* Companion: power_report disabled. */ }"
    ],
    [
      "            crate::ranking_report::spawn(app.handle().clone());",
      "            { /* Companion: ranking_report disabled. */ }"
    ],
    [
      "            crate::party_presence::spawn(app.handle().clone());",
      "            { /* Companion: party_presence disabled. */ }"
    ],
    [
      "            spawn_guest_delete(app.handle().clone());",
      "            { /* Companion: guest upload maintenance disabled. */ }"
    ],
    [
      "            crate::stream_overlay::sync(app.handle());",
      "            { /* Companion: streaming disabled at startup. */ }"
    ],
    [
      "            crate::ranks::spawn(app.state::<AppState>().http.clone(), app.state::<AppState>().app_data_dir.clone());",
      "            { /* Companion: rankings fetch disabled. */ }"
    ],
    [
      "                    crate::backup::maybe_auto(&handle);",
      "                    { /* Companion: automatic backup disabled. */ }"
    ],
    [
      "                    crate::plugins::find_updates_at_start(&handle);",
      "                    { /* Companion: no upstream plugin auto-update. */ }"
    ],
    [
      "                    claim_sweep(handle).await;",
      "                    { let _ = handle; /* Companion: no fight upload retry. */ }"
    ],
    [
      ".title(\"A2Tools DPS Meter — Settings\")",
      ".title(\"MrEz A2Companion — Settings\")"
    ],
    [
      "pub fn run() {",
      "// Install only the four known bundled plugins, on first run. Preserve any\n// existing plugin directories and all saved preferences. No network access.\nfn seed_companion_plugins(resources: &std::path::Path, app_data: &std::path::Path) -> std::io::Result<()> {\n    use std::{fs, io, path::Path};\n    fn copy_tree(src: &Path, dst: &Path) -> io::Result<()> {\n        fs::create_dir(dst)?;\n        for entry in fs::read_dir(src)? {\n            let entry = entry?;\n            let kind = entry.file_type()?;\n            let out = dst.join(entry.file_name());\n            if kind.is_dir() { copy_tree(&entry.path(), &out)?; }\n            else if kind.is_file() { fs::copy(entry.path(), out)?; }\n            else { return Err(io::Error::new(io::ErrorKind::InvalidData, \"unexpected bundled resource type\")); }\n        }\n        Ok(())\n    }\n    let bundle = resources.join(\"companion-bundle\");\n    if !bundle.is_dir() { return Ok(()); }\n    let dest = app_data.join(\"custom_plugins\");\n    fs::create_dir_all(&dest)?;\n    for id in [\"boss-telegraph\", \"heal-alert\", \"objective-tracker\", \"black-cloud-cards\"] {\n        let src = bundle.join(id);\n        let target = dest.join(id);\n        if target.exists() || !src.join(\"manifest.json\").is_file() { continue; }\n        let stage = dest.join(format!(\".seed-{id}-{}\", std::process::id()));\n        if stage.exists() { return Err(io::Error::new(io::ErrorKind::AlreadyExists, \"staging directory exists\")); }\n        let result = copy_tree(&src, &stage).and_then(|_| fs::rename(&stage, &target));\n        if result.is_err() { let _ = fs::remove_dir_all(&stage); }\n        result?;\n    }\n    Ok(())\n}\n\npub fn run() {"
    ],
    [
      "    .title(\"A2Tools DPS Meter — Fight\")",
      "    .title(\"MrEz A2Companion — Fight\")"
    ],
    [
      "    .title(\"A2Tools DPS Meter — Battle History\")",
      "    .title(\"MrEz A2Companion — Battle History\")"
    ],
    [
      "        \"settings\",\n        tauri::WebviewUrl::App(\"index.html\".into()),",
      "        \"settings\",\n        tauri::WebviewUrl::App(\"companion.html\".into()),"
    ],
    [
      "            tracing::info!(\"A second start: showing this meter instead\");\n            set_meter_wanted(app, true);",
      "            tracing::info!(\"A second start: opening Companion settings\");\n            toggle_meter(app);"
    ],
    [
      "            crate::tray::spawn(app.handle());",
      "            crate::tray::spawn(app.handle());\n            toggle_meter(app.handle());"
    ],
    [
      "        \"localPlayerId\": local_id,\n        \"characterName\": char_name,",
      "        \"localPlayerId\": local_id,\n        \"companionMap\": state.data_storage.companion_map_id(),\n        \"identityMissingDuringCombat\": local_id.is_none() && state.data_storage.last_damage_ms().is_some_and(|at| {let age=crate::clock::now_ms().saturating_sub(at);(0..=180_000).contains(&age)}),\n        \"characterName\": char_name,"
    ],
    [
      "            crate::pairings::spawn(app.state::<AppState>().http.clone());",
      "            { /* Companion: pairings background fetch disabled. */ }"
    ],
    [
      "            crate::ranks::load_cached(&app.state::<AppState>().app_data_dir);",
      "            { /* Companion: rankings cache unused. */ }"
    ],
    [
      "            let handle_roster = app.handle().clone();",
      "            #[cfg(any())]\n            let handle_roster = app.handle().clone();\n            #[cfg(any())]"
    ],
    [
      "            let data_storage = Arc::new(DataStorage::new());",
      "            let data_storage = Arc::new(DataStorage::new());\n            data_storage.enable_companion_mode();"
    ]
  ],
  "src-tauri/src/boss_report.rs": [
    [
      "fn sharing(state: &AppState) -> bool {\n    shares_data(|k| state.settings.get(k))\n}",
      "fn sharing(_state: &AppState) -> bool {\n    // Keep native bossHp and read-only community feeds, never publish boss reports.\n    false\n}"
    ]
  ],
  "src-tauri/src/tray.rs": [
    [
      ".tooltip(\"A2Tools DPS Meter\")",
      ".tooltip(\"MrEz Companion\")"
    ],
    [
      "text(&[\"settings\", \"keybind\", \"toggle\"], \"Show/Hide window\"),",
      "\"Open Companion settings\".into(),"
    ]
  ],
  "index.html": [
    [
      "<title>A2Tools DPS Meter</title>",
      "<title>MrEz A2Companion</title>"
    ]
  ],
  "src-tauri/src/combat/capture_dispatcher.rs": [
    [
      "                        crate::share::ring::record(&ordered, captured_at);",
      "                        // Companion never creates evidence slices or uploads fights.\n                        // Do not retain a second copy of the game stream."
    ]
  ]
};
const prepared=new Map();
for(const [name, pairs] of Object.entries(patches)){
  let data=fs.readFileSync(path.join(upstream,name),'utf8').replace(/\r\n/g,'\n');
  for(const [before,after] of pairs){
    const n=data.split(before).length-1;
    if(n!==1)throw new Error(name+' expected one anchor, got '+n+': '+before.slice(0,100));
    data=data.replace(before,after);
  }
  prepared.set(name,data);
}
// Companion's bounded freeze watchdog is a runtime protection, not a preference.
const watchdogPath='src-tauri/src/logging/watchdog.rs';
let watchdogSource=fs.readFileSync(path.join(upstream,watchdogPath),'utf8').replace(/\r\n/g,'\n');
for(const [before,after] of [
 [`pub fn enabled_by_default() -> bool {
    env!("CARGO_PKG_VERSION").contains('-')
}`,`pub fn enabled_by_default() -> bool { true }`],
 [`pub fn wanted(setting: Option<&str>) -> bool {
    match setting {
        Some(v) => v == "true",
        None => enabled_by_default(),
    }
}`,`pub fn wanted(_setting: Option<&str>) -> bool { enabled_by_default() }`],
 [`pub fn set_enabled(app: &tauri::AppHandle, log_dir: &Path, on: bool) {
    if on {
        start(app.clone(), log_dir.to_path_buf());
    } else if ENABLED.swap(false, Ordering::SeqCst) {
        tracing::info!("Watchdog: off");
    }
}`,`pub fn set_enabled(app: &tauri::AppHandle, log_dir: &Path, _on: bool) { start(app.clone(), log_dir.to_path_buf()); }`],
 [`fn its_setting_turns_it_on_and_off_else_the_build_decides() {
        assert!(wanted(Some("true")));
        assert!(!wanted(Some("false")));
        assert!(!wanted(Some("")));
        assert_eq!(wanted(None), enabled_by_default());
        assert_eq!(enabled_by_default(), env!("CARGO_PKG_VERSION").contains('-'));
    }`,`fn companion_policy_watchdog_always_enabled() {
        assert!(wanted(Some("true")));
        assert!(wanted(Some("false")));
        assert!(wanted(Some("")));
        assert!(wanted(None));
        assert!(enabled_by_default());
    }`]
]){
 if(watchdogSource.split(before).length!==2)throw Error('Watchdog anchor changed: '+before);
 watchdogSource=watchdogSource.replace(before,after);
}
prepared.set(watchdogPath,watchdogSource);
const name='src-tauri/tauri.conf.json';
const config=JSON.parse(fs.readFileSync(path.join(upstream,name),'utf8'));
config.productName='MrEz A2Companion';
config.identifier='com.mrez.a2companion';
const companionVersion=fs.readFileSync(path.join(root,'VERSION'),'utf8').trim();
if(!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(companionVersion))throw Error('Invalid Companion version');
config.version=companionVersion;
config.mainBinaryName='MrEz-A2Companion';
config.app.windows[0].title='MrEz A2Companion';
config.app.windows[0].visible=false;
config.app.windows[0].url='companion-idle.html';
config.bundle.targets=['nsis'];
config.bundle.windows.nsis={
  ...config.bundle.windows.nsis,
  installerIcon:'icons/icon.ico',
  uninstallerIcon:'icons/icon.ico'
};
delete config.bundle.windows.wix;
// Include private assets only when the local builder stages the verified bundle.
if(fs.existsSync(path.join(upstream,'src-tauri/companion-bundle'))) config.bundle.resources.push('companion-bundle/');
config.bundle.resources.push('companion-notices/');
prepared.set(name,JSON.stringify(config,null,2)+'\n');
prepared.set('src-tauri/src/plugins/companion_policy.rs',fs.readFileSync(path.join(root,'native/companion_policy.rs'),'utf8'));
// Change application-name strings only. Service and credit descriptions stay factual.
const uiDir=path.join(upstream,'src/data/i18n/ui');
for(const file of fs.readdirSync(uiDir).filter(f=>f.endsWith('.json'))){
  const key='src/data/i18n/ui/'+file;
  const content=fs.readFileSync(path.join(upstream,key),'utf8');
  const updated=content.replaceAll('A2Tools DPS Meter','MrEz A2Companion').replaceAll('A2Tools - Run as administrator','MrEz Companion - Run as administrator');
  if(updated!==content){JSON.parse(updated);prepared.set(key,updated);}
}
const appKey='src-tauri/src/app.rs';
prepared.set(appKey,prepared.get(appKey).replaceAll('.title("A2Tools DPS Meter — Details")','.title("MrEz A2Companion — Details")'));
const credits=path.join(upstream,'src-tauri/companion-notices');
fs.mkdirSync(credits,{recursive:true});
for(const f of ['LICENSE','THIRD-PARTY-NOTICES.md'])fs.copyFileSync(path.join(root,f),path.join(credits,f));
for (const file of ['companion.html','companion.css','companion.js','companion-idle.html']) {
  prepared.set('public/'+file,fs.readFileSync(path.join(root,'dashboard',file),'utf8'));
}
const uxSearchIndex=buildSettingsIndex(path.join(upstream,'src-tauri/companion-bundle'));
prepared.set('public/companion.js',prepared.get('public/companion.js').replace('const staticSettingsIndex=[];', 'const staticSettingsIndex='+JSON.stringify(uxSearchIndex)+';'));
prepared.set('public/companion.js',prepared.get('public/companion.js').replace('const installedUpdateHistory={};','const installedUpdateHistory='+JSON.stringify(JSON.parse(fs.readFileSync(path.join(root,'docs/update-notes.json'),'utf8')))+';'));
prepared.set('public/companion.js',prepared.get('public/companion.js').replace('const installedUpdateDates={};','const installedUpdateDates='+JSON.stringify(JSON.parse(fs.readFileSync(path.join(root,'docs/release-dates.json'),'utf8')))+';'));
prepared.set('public/companion-icon.png',fs.readFileSync(path.join(root,'dashboard/companion-icon.png')));
// The application shell is independent. Upstream Vite filters public/ to
// Git-tracked files, which excluded our newly added dashboard in v0.1.1.
// Include the explicit Companion assets, and make the original root
// document an inert recovery page, never the old meter application.
function replaceOnce(data,before,after,label){
  if(data.split(before).length!==2)throw new Error(label+' anchor mismatch');
  return data.replace(before,after);
}
const vitePath='vite.config.ts';
let vite=fs.readFileSync(path.join(upstream,vitePath),'utf8').replace(/\r\n/g,'\n');
vite=replaceOnce(vite,'  if (!files.length) return null;','  if (!files.length) return null;\n  for (const name of ["companion.html","companion.css","companion.js","companion-idle.html","companion-icon.png"]) {\n    const file = "public/" + name;\n    if (!files.includes(file)) files.push(file);\n  }',vitePath);
prepared.set(vitePath,vite);
prepared.set('index.html',fs.readFileSync(path.join(root,'dashboard/companion-idle.html'),'utf8'));
let app=prepared.get(appKey);
app=replaceOnce(app,'.title("MrEz A2Companion — Settings")\n    .decorations(false)', '.title("MrEz A2Companion")\n    .decorations(true)', 'desktop title');
const start=app.indexOf('fn build_settings_window('),end=app.indexOf('\n#[tauri::command]\nfn close_settings_window',start);
if(start<0||end<0)throw new Error('desktop window anchors');
let windowCode=app.slice(start,end);
windowCode=windowCode.replaceAll('760.0, 820.0','1000.0, 740.0').replaceAll('width: 760.0, height: 820.0','width: 1000.0, height: 740.0').replace('.min_inner_size(520.0, 420.0)','.min_inner_size(680.0, 480.0)').replace('.always_on_top(true)','.always_on_top(false)');
app=app.slice(0,start)+windowCode+app.slice(end);
app=replaceOnce(app,'            settings.set("dpsMeter.showMeter", "false");','            settings.set("dpsMeter.showMeter", "false");\n            settings.set("dpsMeter.hotkey", "");\n            settings.set("dpsMeter.toggleWindowHotkey", "");\n            settings.set("dpsMeter.lockHotkey", "");','legacy hotkeys');
prepared.set(appKey,app);
// Clean native tray: only the application and quit. Retain the runtime's
// tray presence/relabel contract but no meter or lock menu entries.
prepared.set('src-tauri/src/tray.rs',fs.readFileSync(path.join(root,'native/companion_tray.rs'),'utf8'));
const dockPath='src-tauri/src/plugins/dock.rs';
prepared.set(dockPath,replaceOnce(fs.readFileSync(path.join(upstream,dockPath),'utf8'),'A2Tools Plugins (plugin)','MrEz Assistants (plugin)',dockPath));
// Retain the isolated assistant frames and overlay layout/opacity behavior,
// but remove the inherited DPS toggle and its IPC/listeners entirely.
for(const [page,js] of [['plugin-host.html','pluginHost.js'],['plugin-dock.html','pluginDock.js']]){
  const htmlPath='public/'+page,jsPath='public/src/js/'+js;
  let html=fs.readFileSync(path.join(upstream,htmlPath),'utf8').replace(/\r\n/g,'\n');
  const re=/<button type="button" class="pluginMeter"[\s\S]*?<\/button>/g;
  if([...html.matchAll(re)].length!==1)throw new Error(htmlPath+' meter button mismatch');
  html=html.replace(re,'').replace('A2Tools Plugins','MrEz Assistants').replace('Meter settings','Open Companion').replace('Plugin settings','Open Companion');
  let script=fs.readFileSync(path.join(upstream,jsPath),'utf8').replace(/\r\n/g,'\n');
  const meterBlock=/  const meterBtn = document\.querySelector\("\.pluginMeter"\);[\s\S]*?  meterBtn\.addEventListener\("click", \(\) => \{[\s\S]*?\n  \}\);\n/g;
  if([...script.matchAll(meterBlock)].length!==1)throw new Error(jsPath+' meter handler mismatch');
  script=script.replace(meterBlock,'').replace('t("pluginSettings", "Plugin settings")','"Open Companion"').replace('invoke("open_settings_at", { section: "plugins" })','invoke("open_settings_window")');
  prepared.set(htmlPath,html);prepared.set(jsPath,script);
}

// Match auxiliary overlay chrome to the independent workspace without
// altering fitted alert geometry or the assistant sandbox protocol.
const hostCss='public/src/js/pluginHost.css',dockCss='public/src/js/pluginDock.css';
prepared.set(hostCss,fs.readFileSync(path.join(upstream,hostCss),'utf8')+'\n'+
'body{background:rgba(16,18,23,var(--panel-alpha,1));border-color:rgba(217,189,130,calc(.32 * var(--panel-alpha,1)))}.pluginBar{background:rgba(26,30,39,var(--panel-alpha,1));padding:7px 9px;gap:7px}.pluginName{color:#e8d5aa}.pluginOpacity{accent-color:#d9bd82}.pluginBar button{color:#b8bfc9}.pluginBar button:hover{color:#f4d99f}body.pluginFitted{background:transparent;border-color:transparent}\n');
prepared.set(dockCss,fs.readFileSync(path.join(upstream,dockCss),'utf8')+'\n'+
'.dockBar{padding:4px 8px 0}.dockTabActive{border-bottom-color:#d9bd82;background:#d9bd8218}.dockPanelName{color:#e8d5aa}body:not(.dockStacked) .dockPanelName{visibility:visible}.dockPanelBar{border-bottom:1px solid #d9bd821a}\n');
// Single workspace: enabled assistants each have one persistent sandboxed
// frame in settings. Actual in-game widgets retain their separate surfaces.
function replaceFunction(data,signature,nextSignature,replacement){
  const i=data.indexOf(signature),j=data.indexOf(nextSignature,i);
  if(i<0||j<0)throw Error('Missing function boundary '+signature);
  return data.slice(0,i)+replacement+'\n\n'+data.slice(j);
}
let mainApp=prepared.get(appKey);
mainApp=replaceFunction(mainApp,'fn close_settings_window(app: tauri::AppHandle) {','/// Shown when the frontend of a tool window', 'fn close_settings_window(app: tauri::AppHandle) {\n    if let Some(window)=app.get_webview_window("settings") {\n        let _=app.emit_to("settings", "companion-hidden", ());\n        let _=window.hide();\n    }\n}');
mainApp=replaceOnce(mainApp,'            if window.label() == "main"\n                && let tauri::WindowEvent::CloseRequested { api, .. } = event','            if window.label() == "settings"\n                && let tauri::WindowEvent::CloseRequested { api, .. } = event\n            {\n                api.prevent_close();\n                close_settings_window(window.app_handle().clone());\n                return;\n            }\n            if window.label() == "main"\n                && let tauri::WindowEvent::CloseRequested { api, .. } = event','close to tray');
mainApp=replaceOnce(mainApp,'        platform::window::bring_forward(&existing);','        let _ = existing.show();\n        let _ = existing.unminimize();\n        platform::window::bring_forward(&existing);','reopen persistent workspace');
mainApp=replaceOnce(mainApp,'            crate::plugins::plugin_list,','            crate::plugins::plugin_list,\n            crate::plugins::companion_probe_start,\n            crate::plugins::companion_probe_result,','register probe commands');

mainApp=replaceOnce(mainApp,'            crate::tray::spawn(app.handle());','            crate::tray::spawn(app.handle());\n            #[cfg(feature = "online")]\n            crate::companion_updates::start(app.handle().clone());','private updater startup');
mainApp=replaceOnce(mainApp,'            crate::plugins::companion_probe_result,','            crate::plugins::companion_probe_result,\n            #[cfg(feature = "online")]\n            crate::companion_updates::companion_update_status,\n            #[cfg(feature = \"online\")]\n            crate::companion_updates::companion_update_remind,\n            #[cfg(feature = "online")]\n            crate::companion_updates::companion_update_connect,\n            #[cfg(feature = "online")]\n            crate::companion_updates::companion_update_disconnect,\n            #[cfg(feature = "online")]\n            crate::companion_updates::companion_update_auto,\n            #[cfg(feature = "online")]\n            crate::companion_updates::companion_update_unsigned,\n            #[cfg(feature = "online")]\n            crate::companion_updates::companion_update_check,\n            #[cfg(feature = "online")]\n            crate::companion_updates::companion_update_install,','private updater commands');
const libPath='src-tauri/src/lib.rs';
prepared.set(libPath,fs.readFileSync(path.join(upstream,libPath),'utf8')+'\n#[cfg(feature = "online")]\nmod companion_updates;\n');
prepared.set('src-tauri/src/companion_updates.rs',fs.readFileSync(path.join(root,'native/companion_updates.rs'),'utf8'));
prepared.set('public/companion.html',replaceOnce(prepared.get('public/companion.html'),'{{COMPANION_VERSION}}','v'+companionVersion,'desktop version'));

prepared.set(appKey,mainApp);
const pluginPath='src-tauri/src/plugins/mod.rs';
let plugins=prepared.get(pluginPath);
plugins=replaceOnce(plugins,'    let docked = if window.label() == dock::LABEL { dock::members(window.app_handle()) } else { Vec::new() };','    if window.label() == "settings" {\n        let id=plugin.filter(|id| matches!(*id,"boss-telegraph"|"heal-alert"|"objective-tracker"|"black-cloud-cards")).ok_or("unknown assistant")?;\n        if !plugin_on(window.app_handle(),id) { return Err("assistant disabled or unavailable".into()); }\n        return Ok(id.to_string());\n    }\n    let docked = if window.label() == dock::LABEL { dock::members(window.app_handle()) } else { Vec::new() };','workspace sandbox IPC');
plugins=replaceOnce(plugins,'fn plugin_target(app: &tauri::AppHandle, id: &str) -> String {\n    if dock::docks(app, id) { dock::LABEL.to_string() } else { format!("plugin-{id}") }\n}','fn plugin_target(_app: &tauri::AppHandle, _id: &str) -> String { "settings".to_string() }','workspace event routing');
plugins=replaceOnce(plugins,'        if is_plugin_window(&label) {\n            let _ = app.emit_to(label.as_str(), "plugin-event", payload.clone());','        if label == "settings" || is_plugin_window(&label) {\n            let _ = app.emit_to(label.as_str(), "plugin-event", payload.clone());','workspace broadcast');
plugins=replaceFunction(plugins,'pub async fn plugin_set_enabled(app: tauri::AppHandle, id: String, enabled: bool) -> Result<PluginsView, String> {','/// Hide a plugin','pub async fn plugin_set_enabled(app: tauri::AppHandle, id: String, enabled: bool) -> Result<PluginsView, String> {\n    if !matches!(id.as_str(),"boss-telegraph"|"heal-alert"|"objective-tracker"|"black-cloud-cards") { return Err("unknown assistant".into()); }\n    set_disabled(&app,&id,!enabled);\n    if !enabled { widgets::close_all(&app,&id); fps::forget_plugin(&id); if id == "performance-monitor" { companion_performance::flush(&app); } }\n    let host=host(&app)?;\n    Ok(view(&app,&host))\n}');
plugins=replaceFunction(plugins,'pub async fn plugin_open(app: tauri::AppHandle, id: String) -> Result<(), String> {','/// The plugins the player closed','pub async fn plugin_open(app: tauri::AppHandle, id: String) -> Result<(), String> {\n    if !plugin_on(&app,&id) { return Err("assistant disabled".into()); }\n    crate::app::open_settings_window(app.clone()).await?;\n    let _=app.emit_to("settings","companion-assistant",id);\n    Ok(())\n}');
plugins=replaceFunction(plugins,'pub fn restore_windows(app: &tauri::AppHandle) {','/// The plugin windows and dock','pub fn restore_windows(app: &tauri::AppHandle) { let _=app.emit_to("settings","plugins-changed",()); }');
for(const sig of ['pub fn plugin_window(app:','pub fn plugin_window_fit(app:','pub fn plugin_close(app:']){
  const i=plugins.indexOf(sig),j=plugins.indexOf('    let id = window_plugin(&window, plugin.as_deref())?;',i);
  if(i<0||j<0)throw Error(sig);
  const pos=j+'    let id = window_plugin(&window, plugin.as_deref())?;'.length;
  plugins=plugins.slice(0,pos)+'\n    if window.label() == "settings" { return Ok(()); }'+plugins.slice(pos);
}
plugins=replaceOnce(plugins,'        "gameMenu": crate::game_menus::for_plugins(),','        "gameMenu": crate::game_menus::for_plugins(),\n        "companionMap": app.try_state::<AppState>().and_then(|s| s.data_storage.companion_map_id()),','initial map snapshot');
// Never reopen legacy config panels via overlay double-click/hotkeys.
plugins=replaceOnce(plugins,'        let opened = if dock::docks(app, &id) { dock::open_manually(app, &id) } else { open_window(app, &id, true) };','        let handle=app.clone(); let selected=id.clone();\n        tauri::async_runtime::spawn(async move { let _=plugin_open(handle,selected).await; });\n        let opened: Result<(),String>=Ok(());','reopen assistant workspace');

// Trace only the known invitation decoder's disposition, not packet
// contents or player identity. Rate-limit logs to powers of two.
// The compatibility slot now ships only cooldown and buff tracking; no invitation diagnostic.

plugins=replaceOnce(plugins,'        let body = &packet[at + 2..];','        let body = &packet[at + 2..];\n        companion_policy::observe_probe(opcode,body.len());','bounded local event probe');
plugins=replaceOnce(plugins,'#[tauri::command]\npub fn plugin_list(app: tauri::AppHandle)', '#[tauri::command]\npub fn companion_probe_start(window: tauri::WebviewWindow) -> Result<(),String> { if window.label() != "settings" { return Err("Open Companion Diagnostics first.".into()); } companion_policy::start_probe() }\n#[tauri::command]\npub fn companion_probe_result() -> Value { companion_policy::probe_result() }\n#[tauri::command]\npub fn plugin_list(app: tauri::AppHandle)','event probe commands');

prepared.set(pluginPath,plugins);
// The dock is obsolete. Keep the compatibility functions, but never construct
// a dock for Companion's built-in assistants.
let dock=prepared.get(dockPath);
dock=replaceFunction(dock,'pub fn sync(app: &tauri::AppHandle, focus: Option<&str>) {','/// A plugin that showed itself','pub fn sync(app: &tauri::AppHandle, _focus: Option<&str>) { let _=app.emit_to("settings","plugins-changed",()); }');
prepared.set(dockPath,dock);
// Core health is already decoded natively. Deliver it locally using the same
// bounded percent updates, no upload or raw combat subscription.
let boss=prepared.get('src-tauri/src/boss_report.rs');
boss=replaceOnce(boss,'                    if let Some(own) = hp_request(server, &fresh) {\n                        crate::plugins::boss_live::tell_own_hp(&app, own);\n                    }','                    let mut own = hp_request(server, &fresh).unwrap_or_else(|| json!({"server":server,"bosses":[]}));\n                    let cores: Vec<_> = fresh.iter().filter(|b| crate::capture::abyss_cores::is_core(b.npc)).map(|b| json!({"npc":b.npc,"artifact":crate::capture::abyss_cores::artifact_of(b.npc),"hp":b.percent,"reset":b.reset})).collect();\n                    if !cores.is_empty() { own["cores"]=json!(cores); }\n                    if !fresh.is_empty() { crate::plugins::boss_live::tell_own_hp(&app,own); }','local core HP');
prepared.set('src-tauri/src/boss_report.rs',boss);
// The sandboxed bridge still validates permissions and message source.
// Limit pre-ready buffering, and use an authoritative current map at startup.
const framePath='public/src/js/pluginFrame.js';
let frame=fs.readFileSync(path.join(upstream,framePath),'utf8').replace(/\r\n/g,'\n');
frame=replaceOnce(frame,'toast = () => {}, onFit = () => {}','toast = () => {}, onFit = () => {}, onSize = () => {}','desktop sizing option');
frame=replaceOnce(frame,'      const msg = event.data;\n      if (!msg || msg.a2 !== 1 || !msg.id || typeof msg.call !== "string") return;','      const msg = event.data;\n      if(msg?.a2===1 && typeof msg.companionStatus==="string"){ onStatus(msg.companionStatus.slice(0,240)); return; }\n      if(msg?.a2===1 && Number.isFinite(msg.companionHeight)){ onSize(Math.max(120,Math.min(16000,Math.ceil(msg.companionHeight))),msg.sectionTop); return; }\n      if (!msg || msg.a2 !== 1 || !msg.id || typeof msg.call !== "string") return;','sandbox content sizing');

// Bound startup queues and stop a late asynchronous hello from reviving a
// frame that was already destroyed by the user's disable action.
frame=replaceOnce(frame,'onSize = () => {}','onSize = () => {}, onFailure = () => {}, onStatus = () => {}','frame failure callback');
frame=replaceOnce(frame,'    let ready = false;\n    // Never ready:','    let ready = false, disposed = false, failed = false;\n    const fail = message => { if(disposed || failed) return; failed=true; onFailure(message); };\n    // Never ready:','frame lifecycle flags');
frame=replaceOnce(frame,'    setTimeout(() => {\n      if (!ready) call("plugin_log", { message: "its page has not called a2.ready() 15 s after opening (a script error at start?)" }).catch(() => {});\n    }, 15000);','    const readyTimer=setTimeout(() => {\n      if (!ready && !disposed) { call("plugin_log", { message: "Assistant did not become ready within 15 seconds" }).catch(() => {}); fail("Assistant startup timed out. Retry loading its controls."); }\n    }, 15000);','bounded startup timeout');
frame=replaceOnce(frame,'      if (ready) send(msg);\n      else queue.push(msg);','      if (disposed || failed) return;\n      if (ready) send(msg);\n      else if (queue.length < 256) queue.push(msg);\n      else { queue.length=0; fail("Assistant startup event queue exceeded its limit. Retry loading."); }','bounded startup delivery');
frame=replaceOnce(frame,'      ready: () => {','      ready: () => {\n        if(disposed || failed) return false;\n        clearTimeout(readyTimer);','cancel ready timeout');
frame=replaceOnce(frame,'      if (typeof payload?.event !== "string") return;','      if (disposed || failed || typeof payload?.event !== "string") return;','ignore disposed frame');
frame=replaceOnce(frame,'      else if (early) early.push(payload);','      else if (early) { if(early.length<256) early.push(payload); else { early.length=0; fail("Assistant startup replay queue exceeded its limit. Retry loading."); } }','bounded early replay');
frame=replaceOnce(frame,'        manifest = hello.manifest;','        if(disposed || failed) return hello;\n        manifest = hello.manifest;','ignore late hello');
frame=replaceOnce(frame,'        for (const e of logged) deliverLogged(e);\n        frame = document.createElement("iframe");','        for (const e of logged) deliverLogged(e);\n        if(disposed || failed) return hello;\n        frame = document.createElement("iframe");','avoid late frame recreation');
frame=replaceOnce(frame,'      destroy() {\n        window.removeEventListener("message", onMessage);','      destroy() {\n        if(disposed) return;\n        disposed=true;clearTimeout(readyTimer);queue.length=0;early=null;\n        window.removeEventListener("message", onMessage);','release startup state');
frame=replaceOnce(frame,'        frame = document.createElement("iframe");','        const mapName={"boss-telegraph":"raid-map-loaded","heal-alert":"map-loaded","objective-tracker":"map","black-cloud-cards":"shop-map-loaded"}[id];\n        if(mapName && Number.isSafeInteger(hello.companionMap) && hello.companionMap>0) deliver("decoded:"+mapName,{map:hello.companionMap},{at:Date.now()});\n        frame = document.createElement("iframe");','initial map');
prepared.set(framePath,frame);

// Independently managed assistants. The old invitation id is retained
// solely for its saved notification preferences. Cube preferences retain their
// existing cube-* keys, isolated from shop permissions and runtime.
mainApp=prepared.get(appKey);
// A single canonical list drives both resource seeding and runtime registration.
mainApp=replaceOnce(mainApp,'let folders: Vec<String> = ["boss-telegraph", "heal-alert", "objective-tracker", "black-cloud-cards"].iter()','let folders: Vec<String> = COMPANION_ASSISTANT_IDS.iter()','register bundled assistants');
mainApp=replaceOnce(mainApp,'fn seed_companion_plugins(resources:', 'const COMPANION_ASSISTANT_IDS: [&str; 7] = ["boss-telegraph", "heal-alert", "objective-tracker", "black-cloud-cards", "hidden-cube-radar", "event-timers", "performance-monitor"];\n\nfn seed_companion_plugins(resources:', 'canonical assistant IDs');
// A failed assistant upgrade must not prevent later assistants from loading.
// Restore a previous directory first, validate manifests, and never overwrite
// preferences. Stage code next to its destination so rename is atomic.
mainApp=replaceFunction(mainApp,'fn seed_companion_plugins(resources:', 'pub fn run() {', [
'fn seed_companion_plugins(resources: &std::path::Path, app_data: &std::path::Path) -> std::io::Result<()> {',
'    use std::{fs, io, path::Path};',
'    fn copy_tree(src: &Path, dst: &Path) -> io::Result<()> {',
'        fs::create_dir(dst)?;',
'        for entry in fs::read_dir(src)? {',
'            let entry=entry?;',
'            let kind=entry.file_type()?;',
'            let out=dst.join(entry.file_name());',
'            if kind.is_dir() { copy_tree(&entry.path(),&out)?; }',
'            else if kind.is_file() { fs::copy(entry.path(),out)?; }',
'            else { return Err(io::Error::new(io::ErrorKind::InvalidData,"unexpected resource type")); }',
'        }',
'        Ok(())',
'    }',
'    fn version(dir:&Path,id:&str)->Option<String>{',
'        let raw=fs::read_to_string(dir.join("manifest.json")).ok()?;',
'        let m:serde_json::Value=serde_json::from_str(&raw).ok()?;',
'        if m.get("id")?.as_str()?!=id || !dir.join("index.html").is_file(){return None;}',
'        Some(m.get("version")?.as_str()?.to_string())',
'    }',
'    let bundle=resources.join("companion-bundle");',
'    if !bundle.is_dir(){return Ok(());}',
'    let dest=app_data.join("custom_plugins");',
'    fs::create_dir_all(&dest)?;',
'    let mut failures=Vec::new();',
'    for id in COMPANION_ASSISTANT_IDS {',
'        let src=bundle.join(id);let target=dest.join(id);',
'        let result=(|| -> io::Result<()> {',
'            let backup=dest.join(format!(".previous-{id}"));',
'            if !target.exists() && backup.exists(){fs::rename(&backup,&target)?;}',
'            let expected=version(&src,id).ok_or_else(||io::Error::new(io::ErrorKind::InvalidData,"missing or invalid bundled manifest"))?;',

'            let stamp=fs::read_to_string(src.join("companion-build.sha256"))?;',
'            if stamp.trim().len()!=64 || !stamp.trim().bytes().all(|b|b.is_ascii_hexdigit()){return Err(io::Error::new(io::ErrorKind::InvalidData,"invalid bundle fingerprint"));}',
'            if version(&target,id).as_deref()==Some(expected.as_str()) && fs::read_to_string(target.join("companion-build.sha256")).ok().as_deref()==Some(stamp.as_str()){return Ok(());}',
'            let nonce=std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_nanos();',
'            let stage=dest.join(format!(".seed-{id}-{}-{nonce}",std::process::id()));',
'            if let Err(e)=copy_tree(&src,&stage){let _=fs::remove_dir_all(&stage);return Err(e);}',

'            if version(&stage,id).as_deref()!=Some(expected.as_str()) || fs::read_to_string(stage.join("companion-build.sha256")).ok().as_deref()!=Some(stamp.as_str()){let _=fs::remove_dir_all(&stage);return Err(io::Error::new(io::ErrorKind::InvalidData,"staged bundle mismatch"));}',
'            let swap=(|| -> io::Result<()> {',
'                if backup.exists(){fs::remove_dir_all(&backup)?;}',
'                if target.exists(){fs::rename(&target,&backup)?;}',
'                if let Err(e)=fs::rename(&stage,&target){',
'                    if backup.exists(){let _=fs::rename(&backup,&target);}',
'                    return Err(e);',
'                }',
'                Ok(())',
'            })();',
'            if swap.is_err(){let _=fs::remove_dir_all(&stage);}',
'            swap',
'        })();',
'        if let Err(e)=result{failures.push(format!("{id}: {e}"));}',
'    }',
'    if failures.is_empty(){Ok(())}else{Err(io::Error::other(failures.join("; ")))}',
'}'
].join('\n'));


mainApp=replaceOnce(mainApp,'            #[cfg(feature = "online")]\n            crate::companion_updates::companion_update_connect,\n            #[cfg(feature = "online")]\n            crate::companion_updates::companion_update_disconnect,\n','', 'remove old credential commands');
prepared.set(appKey,mainApp);
plugins=prepared.get(pluginPath);
// The shop must remain visible inside the game menu. Its own lifecycle
// handles shop open/close and fresh stock. This overrides the old generic
// menu-hiding preference without changing the other assistants.
plugins=replaceOnce(plugins,'fn listed(app: &tauri::AppHandle, key: &str) -> Vec<String> {\n    app.try_state::<AppState>()','fn listed(app: &tauri::AppHandle, key: &str) -> Vec<String> {\n    let mut ids: Vec<String> = app.try_state::<AppState>()','shop menu visibility list');
plugins=replaceOnce(plugins,'                Vec::new()\n            }\n        })\n}\n\n/// Whether any plugin hides','                Vec::new()\n            }\n        });\n    if key == SHOW_IN_MENUS_KEY && !ids.iter().any(|id| id == "black-cloud-cards") {\n        ids.push("black-cloud-cards".into());\n    }\n    ids\n}\n\n/// Whether any plugin hides','shop menu policy');
plugins=replaceOnce(plugins,'    let key = match when.as_str() {\n        "closed" => HIDE_CLOSED_KEY,','    if id == "black-cloud-cards" && when == "menus" && hide { return Err("Shop visibility is managed automatically".into()); }\n    let key = match when.as_str() {\n        "closed" => HIDE_CLOSED_KEY,','shop policy guard');
plugins=plugins.replaceAll('"boss-telegraph"|"heal-alert"|"objective-tracker"|"black-cloud-cards"','"boss-telegraph"|"heal-alert"|"objective-tracker"|"black-cloud-cards"|"hidden-cube-radar"|"event-timers"|"performance-monitor"');
plugins=replaceOnce(plugins,'    Ok(state.app_data_dir.join("plugin-data").join(id).join(format!("{key}.json")))','    // Preserve the old cube-specific preferences without allowing the new radar\n    // module to read or write unrelated shop keys.\n    let storage_id=if id=="hidden-cube-radar" {\n        if !key.starts_with("cube-") { return Err("invalid radar storage key".into()); }\n        "black-cloud-cards"\n    } else { id };\n    Ok(state.app_data_dir.join("plugin-data").join(storage_id).join(format!("{key}.json")))','cube storage migration');
plugins=replaceOnce(plugins,'fn plugin_target(_app: &tauri::AppHandle, _id: &str) -> String { "settings".to_string() }',[
'fn plugin_target(_app: &tauri::AppHandle, _id: &str) -> String { "settings".to_string() }',
'/// Local game HP is delivered independently of HTTP sharing/reporting.',
'fn companion_objectives_tick(app:&tauri::AppHandle,state:&AppState) {',
'    let (map,rows)=state.data_storage.companion_objective_snapshot();',
'    if rows.is_empty() {return;}',
'    let rows:Vec<_>=rows.into_iter().map(|(entity,npc,hp,max,at,encounter)|serde_json::json!({"encounter":encounter,"entity":entity,"npc":npc,"hp":hp,"max":max,"at":at,"name":state.npc_lookup.get_npc_name(npc),"boss":state.npc_lookup.is_boss(npc)&&!state.npc_lookup.is_training_dummy(npc)})).collect();',
'    emit_plugin(app,"objective-tracker",serde_json::json!({"plugin":"objective-tracker","event":"companionObjectiveHp","data":{"map":map,"rows":rows,"preferred":state.data_storage.companion_objective_focus(map)}}));',
'}'
].join('\n'),'local HP emit');
prepared.set(pluginPath,plugins);
frame=prepared.get(framePath);
frame=replaceOnce(frame,'"black-cloud-cards":"shop-map-loaded"}[id]','"black-cloud-cards":"shop-map-loaded","hidden-cube-radar":"shop-map-loaded"}[id]','radar startup map');
frame=replaceOnce(frame,'onFailure = () => {}','onFailure = () => {}, onReady = () => {}','frame readiness callback');
frame=replaceOnce(frame,'        ready = true;\n        for (const m of queue.splice(0)) send(m);','        ready = true;\n        for (const m of queue.splice(0)) send(m);\n        onReady();','show controls after SDK handshake');
prepared.set(framePath,frame);

const dataPath='src-tauri/src/combat/data_storage.rs';
let data=prepared.get(dataPath);
data=replaceOnce(data,'    companion_mode: bool,','    companion_mode: bool,\n    // At most 32 known objectives; only current confirmed HP and timestamp.\n    companion_objectives: HashMap<i32,(i32,i64,i64,i64)>,\n    companion_objective_focus: Option<(i32,i64)>,','objective state');
data=replaceOnce(data,'                companion_mode: false,','                companion_mode: false,\n                companion_objectives: HashMap::new(),\n                companion_objective_focus: None,','objective initialization');
data=replaceOnce(data,'    pub fn companion_map_id(&self) -> Option<i32> {','    pub fn note_companion_spawn_hp(&self,id:i32,hp:i64) {\n        let eligible={ let inner=self.inner.read(); inner.companion_mode && inner.current_map_id.is_some_and(|map|inner.mob_storage.get(&id).is_some_and(|&npc|{let classified=inner.boss_entity_ids.contains(&id)&&!inner.training_dummy_ids.contains(&id); (inner.companion_objectives_enabled&&(companion_objective_allowed(map,npc)||companion_objective_map(map)&&classified)) || (inner.companion_meter.is_some()&&companion_meter_raid_spawn_hp(map,npc,classified))})) };\n        if eligible { self.set_mob_current_hp(id,hp); }\n    }\n    pub fn companion_objective_snapshot(&self) -> (Option<i32>,Vec<(i32,i32,i64,i64,i64,Option<String>)>) {\n        let inner=self.inner.read();\n        let now=now_ms();\n        if !inner.current_map_id.is_some_and(companion_objective_map){return (inner.current_map_id,Vec::new());}\n        let rows=inner.companion_objectives.iter().filter(|(_,(_,_,_,at))| now.saturating_sub(*at)<=15_000).map(|(&entity,&(npc,hp,max,at))|(entity,npc,hp,max,at,inner.companion_meter.as_ref().and_then(|m|m.encounter(entity)))).collect();\n        (inner.current_map_id,rows)\n    }\n    pub fn companion_objective_focus(&self,map:Option<i32>)->Option<i32>{\n        let inner=self.inner.read();\n        if map!=inner.current_map_id||!matches!(map,Some(20..=23)){return None;}\n        inner.companion_objective_focus.filter(|(id,at)|now_ms().saturating_sub(*at)<=15_000&&inner.companion_objectives.get(id).is_some_and(|row|row.1>0&&now_ms().saturating_sub(row.3)<=15_000)).map(|(id,_)|id)\n    }\n\n    pub fn companion_map_id(&self) -> Option<i32> {','objective snapshot');
data=replaceOnce(data,'            inner.held_dot_ticks.clear();\n        }\n        self.kda.lock().map_loaded','            inner.held_dot_ticks.clear();\n            inner.companion_objectives.clear();\n        }\n        self.kda.lock().map_loaded','clear on map transition');
data=replaceOnce(data,'        let before = inner.mob_storage.insert(mid, code);','        let before = inner.mob_storage.insert(mid, code);\n        if before!=Some(code) { inner.companion_objectives.remove(&mid); if inner.companion_objective_focus.is_some_and(|(id,_)|id==mid){inner.companion_objective_focus=None;} }','entity reuse');
data=replaceOnce(data,'            inner.spawn_hp_ids.insert(mid);','            inner.spawn_hp_ids.insert(mid);\n            inner.companion_objectives.remove(&mid);','new spawn max');
data=replaceOnce(data,'        inner.mob_current_hp.insert(id, hp);',[
'        inner.mob_current_hp.insert(id, hp);',
'        if inner.companion_mode && inner.spawn_hp_ids.contains(&id) {',
'            if let (Some(map),Some(&npc),Some(&max))=(inner.current_map_id,inner.mob_storage.get(&id),inner.mob_hp_data.get(&id)) {',
'                let classified_boss=inner.boss_entity_ids.contains(&id)&&!inner.training_dummy_ids.contains(&id);',
'                if (companion_objective_allowed(map,npc) || companion_objective_map(map)&&classified_boss) && max>0 && hp<=max {',
'                    let at=now_ms();',
'                    if !inner.companion_objectives.contains_key(&id) && inner.companion_objectives.len()>=32 {',
'                        if let Some(oldest)=inner.companion_objectives.iter().min_by_key(|(id,v)|(v.3,**id)).map(|(&id,_)|id) { inner.companion_objectives.remove(&oldest); }',
'                    }',
'                    inner.companion_objectives.insert(id,(npc,hp,max,at));',
'                }',
'            }',
'        }'
].join('\n'),'current HP ingestion');
data=replaceOnce(data,'        inner.boss_hp_now.remove(&entity_id);\n        inner.boss_hp_sent.remove(&entity_id);','        if let Some(row)=inner.companion_objectives.get_mut(&entity_id) {row.1=0;row.3=now_ms();}\n        inner.boss_hp_now.remove(&entity_id);\n        inner.boss_hp_sent.remove(&entity_id);','local objective defeat');
// Keep exact known IDs from the bundled catalogue. Core IDs without artifact
// mapping are included as local-only rows. No guesses from NPC HP or damage.
data+=[
'',
'fn companion_objective_map(map:i32)->bool { matches!(map,20..=23) }',
'fn companion_objective_allowed(map:i32,npc:i32)->bool {',
'    match map {',
'        22 if matches!(npc,2600520|2600521|2600522)=>true,',
'        20..=23 => matches!(npc,2600068|2600084|2600089|2600093|2600094|2600096|2600097|2600098|2600150|2600156|2600478|2600479|2600480|2600078|2600079|2600080|2600081|2600082|2600083|2600151|2600152|2600153|2600516|2600517|2600518),',
'        _=>false,',
'    }',
'}',
// Preserve raid spawn HP for the separate DPS encounter header, never the objective cache.
'fn companion_meter_raid_spawn_hp(map:i32,npc:i32,classified:bool)->bool {',
'    if !matches!(map,600081..=600083|620021..=620022){return false;}',
'    classified || match map {',
'        600081 => matches!(npc,2301030|2301031|2301032|2301038),',
'        600082 => matches!(npc,2301006|2301007|2301008|2301014),',
'        600083 => matches!(npc,2300282|2300283|2300284|2300290),',
'        620021 => matches!(npc,2301055|2301059|2301060|2301061|2301067),',
'        620022 => matches!(npc,2301085|2301089|2301090|2301091|2301097),',
'        _=>false,',
'    }',
'}',
'#[cfg(test)]',
'mod companion_objective_tests {',
'    use super::*;',
'    #[test] fn companion_policy_objective_scope_and_bound() {',
'        for (map,npc) in [(20,2600068),(23,2600480),(20,2600152),(22,2600479),(22,2600480),(22,2600520),(22,2600521),(22,2600522)] { assert!(companion_objective_allowed(map,npc)); }',
'        for (map,npc) in [(20,2600520),(21,2600521),(23,2600522),(101,2600520)] { assert!(!companion_objective_allowed(map,npc)); }',
'        for (map,npc) in [(600081,2301038),(600082,2301014),(600083,2300290),(620021,2301059),(620022,2301090)] { assert!(!companion_objective_map(map));assert!(!companion_objective_allowed(map,npc));assert!(companion_meter_raid_spawn_hp(map,npc,false)); }',
'        assert!(!companion_objective_allowed(20,2100003));assert!(!companion_objective_allowed(600082,2301038));',
'        let s=DataStorage::new();s.enable_companion_mode();s.note_map_load(20);',
'        for id in 1..1000 { s.append_mob(id,2600068);s.append_mob_hp(id,100_000);s.set_mob_current_hp(id,80_000); }',
'        let (map,rows)=s.companion_objective_snapshot();assert_eq!(map,Some(20));assert_eq!(rows.len(),32);assert!(rows.iter().all(|r|r.2==80_000&&r.3==100_000));',
'        s.note_map_load(22);',
'        for (id,npc) in [(1200,2600520),(1201,2600521),(1202,2600522)] { s.append_mob(id,npc);s.append_mob_hp(id,100_000);s.set_mob_current_hp(id,80_000); }',
'        let (map,rows)=s.companion_objective_snapshot();assert_eq!(map,Some(22));assert_eq!(rows.len(),3);assert!(rows.iter().all(|r|r.2==80_000&&r.3==100_000));',
'        for (map,npc) in [(600081,2301038),(600082,2301014),(600083,2300290),(620021,2301059),(620022,2301090),(600001,2300104),(101,2600068)] {',
'            s.note_map_load(map);s.append_mob(1200,npc);s.register_boss(1200);s.append_mob_hp(1200,100_000);s.set_mob_current_hp(1200,80_000);',
'            assert!(s.inner.read().companion_objectives.is_empty());assert!(s.companion_objective_snapshot().1.is_empty());',
'            assert_eq!(s.get_mob_current_hp(1200),Some(80_000));',
'        }',
'        s.note_map_load(21);s.append_mob(1201,2600068);s.append_mob_hp(1201,100_000);s.set_mob_current_hp(1201,80_000);assert_eq!(s.companion_objective_snapshot().1.len(),1);',
'    }',
'}',''
].join('\n');
prepared.set(dataPath,data);
const streamPath='src-tauri/src/capture/stream_processor.rs';
let stream=prepared.get(streamPath)||fs.readFileSync(path.join(upstream,streamPath),'utf8').replace(/\r\n/g,'\n');
stream=replaceOnce(stream,'                        self.data_storage.append_mob_hp(real_actor_id, max_hp.value);','                        self.data_storage.append_mob_hp(real_actor_id, max_hp.value);\n                        self.data_storage.note_companion_spawn_hp(real_actor_id,current_hp.value);','actual spawn HP');
import {season2Capture} from './season2-capture.mjs';
stream=season2Capture(stream,replaceOnce);
const middleFieldPath='src-tauri/src/capture/field_bosses.rs';
let middleField=fs.readFileSync(path.join(upstream,middleFieldPath),'utf8').replace(/\r\n/g,'\n');
middleField=replaceOnce(middleField,"    (2600098, 2008), // Executor Kaira\n","    (2600098, 2008), // Executor Kaira\n    // Global Dec 30 Middle Reshanta (A2Tools 189133a).\n    (2600479, 2201), // Enraged Guardian Lord Nahma\n    (2600480, 2202), // Enraged Guardian Lord Nahma\n    (2600520, 2203), // Executioner Dramos\n    (2600521, 2204), // Turncoat Ducal\n    (2600522, 2205), // Ravager Marakha\n",'Dec 30 Middle boss table');
middleField=replaceOnce(middleField,"        assert_eq!(world_map_id(2600089), Some(2002)); // Watcher Kaira, the Abyss","        assert_eq!(world_map_id(2600089), Some(2002)); // Watcher Kaira, the Abyss\n        for (npc,id) in [(2600479,2201),(2600480,2202),(2600520,2203),(2600521,2204),(2600522,2205)] { assert_eq!(world_map_id(npc),Some(id)); }",'Dec 30 Middle boss test');
prepared.set(middleFieldPath,middleField);
import {season2CombatAccuracy,season2Roster} from "./season2-combat-accuracy.mjs";
stream=season2CombatAccuracy(stream,replaceOnce);
const jobClassPath="src-tauri/src/entity/job_class.rs";
prepared.set(jobClassPath,season2Roster(fs.readFileSync(path.join(upstream,jobClassPath),"utf8").replace(/\r\n/g,"\n"),replaceOnce));
prepared.set(streamPath,stream);

// Stage the new native journal alongside the existing plugin host. The frame
// rate is sampled on the host's existing one-second clock, even in the tray.
prepared.set('src-tauri/src/plugins/companion_performance.rs',fs.readFileSync(path.join(root,'native/companion_performance.rs'),'utf8'));
let fpsModule=fs.readFileSync(path.join(upstream,'src-tauri/src/plugins/fps.rs'),'utf8').replace(/\r\n/g,'\n');
fpsModule=replaceOnce(fpsModule,'pub(super) fn poll() -> Option<FpsReading> {\n    if watching() {','pub(super) fn poll(recording: bool) -> Option<FpsReading> {\n    if recording || watching() {','reuse native game frame tracker');
fpsModule=replaceOnce(fpsModule,'reading_json(poll().unwrap_or(FpsReading::NoGame))','reading_json(poll(false).unwrap_or(FpsReading::NoGame))','existing on-demand FPS command');
prepared.set('src-tauri/src/plugins/fps.rs',fpsModule);

plugins=prepared.get(pluginPath);
plugins=replaceOnce(plugins,'pub mod fps;','pub mod fps;\npub(crate) mod companion_performance;','performance module');
const fpsPolling=`                    // The game's frame rate, while a plugin asks (fps.rs), to
                    // plugins with "fps" when it changes.
                    match fps::poll().map(fps::reading_json) {
                        Some(now) if fps_told.as_ref() != Some(&now) => {
                            host.tell_permitted(&app, "fps", "fps", now.clone());
                            fps_told = Some(now);
                        }
                        Some(_) => {}
                        None => fps_told = None,
                    }
`;
plugins=replaceOnce(plugins,fpsPolling,'','move FPS work out of packet-driven rounds');
plugins=replaceOnce(plugins,'                    if second_told.elapsed() >= Duration::from_secs(1) {','                    let second_due = second_told.elapsed() >= Duration::from_secs(1);\n                    if second_due {','share existing second clock');
plugins=replaceOnce(plugins,'                        wd::clock_sent();',`                        wd::clock_sent();
                        let frames = fps::poll(companion_performance::watch(&app, game));
                        companion_performance::tick(&app, game, frames);
                        match frames.map(fps::reading_json) {
                            Some(now) if fps_told.as_ref() != Some(&now) => {
                                host.tell_permitted(&app, "fps", "fps", now.clone());
                                fps_told = Some(now);
                            }
                            Some(_) => {}
                            None => fps_told = None,
                        }`,'performance sampling clock');

// The local map feed is read directly. Stamp each snapshot with the home
// server and seed a newly opened timer panel from the retained recent maps.
plugins=replaceOnce(plugins,'fn boss_map_event(map: &crate::capture::boss_map::BossMap) -> Value {','fn boss_map_event(map: &crate::capture::boss_map::BossMap, server: u16) -> Value {','tag boss map with server');
plugins=replaceOnce(plugins,'serde_json::json!({ "map": map.map_id, "bosses": bosses })','serde_json::json!({ "map": map.map_id, "server": server, "bosses": bosses })','server-scoped map snapshot');
plugins=replaceOnce(plugins,'                let mut map_seq = 0u64;',`                let mut map_seq = 0u64;
                let mut map_server = 0u16;
                let mut map_seen = 0i64;`,'map stream cursor');
const oldMapLoop=`                        if let Some((next, maps)) = state.data_storage.boss_maps_since(map_seq) {
                            map_seq = next;
                            if let Some(map) = maps.iter().filter(|m| m.header == 0).max_by_key(|m| m.seen_ms) {
                                host.tell_permitted(&app, "feed:boss-timers", "bossMap", boss_map_event(map));
                            }
                        }`;
plugins=replaceOnce(plugins,oldMapLoop,`                        if second_due && plugin_on(&app, "event-timers") {
                            let server = state.data_storage.own_server();
                            if server != map_server {
                                map_server = server;
                                map_seq = 0;
                                map_seen = 0;
                            }
                            if server != 0 {
                                if let Some((next, maps)) = state.data_storage.boss_maps_since(map_seq) {
                                    map_seq = next;
                                    let previous = map_seen;
                                    for map in maps.iter().filter(|m| m.header == 0 && m.seen_ms > previous) {
                                        map_seen = map_seen.max(map.seen_ms);
                                        host.tell_permitted(&app, "feed:boss-timers", "bossMap", boss_map_event(map, server));
                                    }
                                }
                            }
                        }`,'deliver bounded local boss-map updates');
plugins=replaceOnce(plugins,'        "companionMap": app.try_state::<AppState>().and_then(|s| s.data_storage.companion_map_id()),',`        "companionMap": app.try_state::<AppState>().and_then(|s| s.data_storage.companion_map_id()),
        "companionPerformance": if id == "performance-monitor" { companion_performance::snapshot(&app) } else { None },
        "companionBossMaps": if id == "event-timers" {
            app.try_state::<AppState>().and_then(|state| {
                let server = state.data_storage.own_server();
                if server == 0 { return None; }
                state.data_storage.boss_maps_since(0).map(|(_, maps)| maps.iter()
                    .filter(|map| map.header == 0).map(|map| boss_map_event(map, server)).collect::<Vec<_>>())
            })
        } else { None },`,'initialize timer and performance pages');
prepared.set(pluginPath,plugins);

frame=prepared.get(framePath);
frame=replaceOnce(frame,'      if ("ping" in hello) out.push(["ping", { ms: typeof hello.ping === "number" ? hello.ping : null, jitter: typeof hello.jitter === "number" ? hello.jitter : null }]);',`      if ("ping" in hello) out.push(["ping", { ms: typeof hello.ping === "number" ? hello.ping : null, jitter: typeof hello.jitter === "number" ? hello.jitter : null }]);
      if (id === "event-timers" && Array.isArray(hello.companionBossMaps)) out.push(["bossMapsInitial", hello.companionBossMaps]);
      if (id === "performance-monitor" && hello.companionPerformance) out.push(["performanceInitial", hello.companionPerformance]);`,'seed new assistant state');
frame=replaceOnce(frame,'      "fps.admin": () => {',`      "performance.fps": ([enabled]) => {
        if (id !== "performance-monitor" || !allowed("fps")) throw Error("Performance settings are unavailable");
        return call("plugin_companion_performance_fps", { enabled: enabled === true });
      },
      "fps.admin": () => {`,'bounded FPS settings bridge');
prepared.set(framePath,frame);
const sdkPath='src-tauri/src/plugins/a2.js';
const sdk=fs.readFileSync(path.join(upstream,sdkPath),'utf8').replace(/\r\n/g,'\n');
prepared.set(sdkPath,replaceOnce(sdk,'    fpsAdmin: () => call("fps.admin", []),','    fpsAdmin: () => call("fps.admin", []),\n    performanceFps: on => call("performance.fps", [on === true]),','performance settings SDK'));

mainApp=prepared.get(appKey);
mainApp=replaceOnce(mainApp,'                    flush_settings_before_exit(app);','                    crate::plugins::companion_performance::flush(app);\n                    flush_settings_before_exit(app);','save daily history at exit');
mainApp=replaceOnce(mainApp,'            crate::plugins::fps::plugin_fps_watch,','            crate::plugins::fps::plugin_fps_watch,\n            crate::plugins::companion_performance::plugin_companion_performance_fps,','register FPS setting');
prepared.set(appKey,mainApp);

data=prepared.get(dataPath);
data=replaceOnce(data,'        inner.boss_maps.push(map);','        inner.boss_maps.push(map);\n        if inner.companion_mode && inner.boss_maps.len() > 16 { inner.boss_maps.remove(0); }','bound retained boss maps');
data=replaceOnce(data,'            inner.self_server = server_id;','            if inner.companion_mode && inner.self_server != 0 && inner.self_server != server_id {\n                inner.boss_maps.clear();\n                inner.boss_map_seq += 1;\n            }\n            inner.self_server = server_id;','discard map snapshots on home-server change');
prepared.set(dataPath,data);

const pingPath='src-tauri/src/combat/ping_tracker.rs';
const pingSource=fs.readFileSync(path.join(upstream,pingPath),'utf8').replace(/\r\n/g,'\n');
prepared.set(pingPath,replaceOnce(pingSource,'    pub fn last_reading_at(&self) -> Option<i64> {',`    pub fn latest_companion_ping(&self) -> Option<(i64, i32)> {
        self.inner.lock().history.last().copied()
    }

    pub fn last_reading_at(&self) -> Option<i64> {`,'read ping and sample timestamp together'));


 // Opt-in native meter, independent of the existing shared identity/HP pipeline.
 prepared.set('src-tauri/src/combat/companion_meter.rs',fs.readFileSync(path.join(root,'native/companion_meter.rs'),'utf8'));
 data=prepared.get(dataPath);
 data=replaceOnce(data,'    companion_mode: bool,','    companion_mode: bool,\n    companion_meter: Option<companion_meter::Meter>,\n    companion_meter_policy: companion_meter::Policy,\n    companion_meter_record: bool,','meter allocation gate');
 data=replaceOnce(data,'                companion_mode: false,','                companion_mode: false,\n                companion_meter: None,\n                companion_meter_policy: companion_meter::Policy::default(),\n                companion_meter_record: true,','meter starts without storage');
 data=replaceOnce(data,'    pub fn companion_map_id(&self) -> Option<i32> {',`    pub fn set_companion_meter(&self, enabled:bool) {
        if self.inner.read().companion_meter.is_some()==enabled{return;}
        let mut inner=self.inner.write();
        if enabled && inner.companion_meter.is_none(){let mut m=companion_meter::Meter::default();m.set_policy(inner.companion_meter_policy);m.set_record(inner.companion_meter_record);inner.companion_meter=Some(m);}
        else if !enabled && inner.companion_meter.is_some(){inner.companion_meter=None;}
    }
    pub fn set_companion_meter_record(&self,record:bool){let mut inner=self.inner.write();inner.companion_meter_record=record;if let Some(m)=inner.companion_meter.as_mut(){m.set_record(record);}}
    pub fn watch_companion_meter_details(&self,ids:[Option<i32>;2]){if let Some(m)=self.inner.write().companion_meter.as_mut(){m.watch_details(ids);}}
    pub fn set_companion_meter_policy(&self,value:&serde_json::Value){let p=companion_meter::Policy::parse(value);let mut inner=self.inner.write();if inner.companion_meter_policy!=p{inner.companion_meter_policy=p;if let Some(m)=inner.companion_meter.as_mut(){m.set_policy(p);}}}
    pub fn companion_cast_wanted(&self,actor:i32)->bool{self.inner.read().companion_meter.as_ref().is_some_and(|m|m.wants_cast(actor))}
    pub fn note_companion_cast(&self,actor:i32,skill:i32,seq:u8){
        let mut inner=self.inner.write();
        let own=inner.local_player_id==Some(i64::from(actor));
        let party=inner.companion_meter_record&&inner.companion_meter_policy.scope>=1&&companion_roster_ready(&inner)&&companion_member(&inner,actor).is_some()&&inner.authoritative_name_ids.contains(&actor)&&!inner.mob_storage.contains_key(&actor)&&!inner.summon_storage.contains_key(&actor);
        let boss=inner.boss_entity_ids.contains(&actor);
        if let Some(m)=inner.companion_meter.as_mut(){if own{m.own_cast(actor,skill,seq,now_ms());}else if party{m.party_cast(actor,skill,seq,now_ms());}else if boss||m.inferred_boss(actor).is_some(){m.boss_cast(actor,skill,seq,now_ms());}}
    }
    pub fn companion_summon_candidate(&self,id:i32){
        if let Some(m)=self.inner.write().companion_meter.as_mut(){m.summon_candidate(id,now_ms());}
    }
    pub fn select_companion_target(&self,id:Option<i32>)->bool{self.inner.write().companion_meter.as_mut().is_some_and(|m|m.select(id))}
    pub fn companion_meter_standby_area(&self)->bool{
        let inner=self.inner.read();let map=inner.current_map_id;
        map.is_some_and(|m|m>0) && !inner.companion_meter_policy.area(map,false)
    }
    pub fn companion_meter_snapshot(&self)->Option<serde_json::Value>{
        self.companion_view(false)
    }
    pub fn companion_stream_snapshot(&self)->Option<serde_json::Value>{self.companion_view(true)}
    fn companion_view(&self,stream:bool)->Option<serde_json::Value>{
        let inner=self.inner.read();
        let meter=inner.companion_meter.as_ref()?;
        let mut draft=meter.snapshot_draft(now_ms(),stream)?;
        let view=&mut draft.report;
        view["mapId"]=serde_json::json!(inner.current_map_id);
        companion_group(&inner,view);
        let id=view["target"].as_i64()? as i32;
        view["boss"]=serde_json::json!(inner.boss_entity_ids.contains(&id)||meter.inferred_boss(id).is_some());
        // Reuse the decoded upstream gauge, never derive stagger from damage.
        if inner.boss_entity_ids.contains(&id)&&!inner.dead_entity_ids.contains(&id)&&!inner.training_dummy_ids.contains(&id)&&!inner.hp_reset_dummy_ids.contains(&id){if let Some(percent)=self.stagger_pct(id){view["staggerPercent"]=serde_json::json!(percent);}}
        if inner.dead_entity_ids.contains(&id){view["hpPercent"]=serde_json::json!(0.0);view["hpStale"]=serde_json::json!(false);}
        drop(inner);
        Some(draft.finish())
    }
    pub fn companion_map_id(&self) -> Option<i32> {`,'meter snapshot');
 data=replaceOnce(data,'            inner.companion_objectives.clear();','            inner.companion_objectives.clear();\n            inner.companion_objective_focus=None;\n            // A map load reallocates entity IDs, even on the same map. Never carry an active fight across it.\n            if let Some(m)=inner.companion_meter.as_mut(){m.clear();}','meter zone reset');
 data=replaceOnce(data,'        self.capture_own_hit(&inner, &pdp, resolved);',`        // Only selected-scope observed damage to a known PvE entity, including training dummies. The
        // disabled path is a single Option check; no strings or maps allocated.
        // Reject confirmed NPC attackers after summon-owner resolution, not raw summon IDs.
        let inferred_npc=inner.companion_meter.as_ref().and_then(|m|m.inferred_boss(target_id));
        let meter_npc=inner.mob_storage.get(&target_id).copied().or(inferred_npc);
        if inner.companion_meter.is_some() && meter_npc.is_some()
            && !inner.mob_storage.contains_key(&resolved)
            && !inner.known_player_ids.contains(&target_id) && !inner.summon_storage.contains_key(&target_id) {
            let own=inner.local_player_id==Some(i64::from(resolved));
            let dummy=inner.training_dummy_ids.contains(&target_id)||inner.hp_reset_dummy_ids.contains(&target_id);
            if inner.known_player_ids.contains(&resolved){apply_pending_nickname(&mut inner,resolved);}
            // A class guess or a roster seen before joining cannot establish dummy ownership.
            let known=inner.known_player_ids.contains(&resolved)
                && inner.nickname_storage.get(&resolved).is_some_and(|name|!name.trim().is_empty())
                && (!dummy||companion_dummy_actor(&inner,resolved));
            let roster_ready=companion_roster_ready(&inner);
            let party=!own&&(!dummy||(known&&roster_ready))&&companion_member(&inner,resolved).is_some();
            let boss=inner.boss_entity_ids.contains(&target_id)||inferred_npc.is_some();let policy=inner.companion_meter_policy;
            let abyss=matches!(inner.current_map_id,Some(20..=23));
            // Ludra is an isolated force instance. If remote names/roster are late,
            // retain actually observed player damage without claiming membership.
            // Never infer an actor from a mob/summon or unknown skill alone.
            let raid_observed=policy.scope>=1&&!own&&!party&&!dummy&&boss
                &&inner.current_map_id.is_some_and(|map|companion_meter::ludra_boss(map,meter_npc.unwrap()))
                &&inner.known_player_ids.contains(&resolved)&&!inner.mob_storage.contains_key(&resolved)
                &&!inner.summon_storage.contains_key(&resolved)&&!inner.confirmed_summon_ids.contains(&resolved)
                &&!inner.summon_spawn_ids.contains(&resolved);
            if policy.eligible(inner.current_map_id,dummy,boss) && (policy.actor(own,party,known,dummy)||raid_observed) {
                let name=inner.nickname_storage.get(&resolved).filter(|n|!n.trim().is_empty()).cloned().or_else(||if own{inner.local_character_name.clone().or_else(||Some("You".to_string()))}else if raid_observed{Some(format!("Observed player #{resolved}"))}else{None});
                if let Some(name)=name {
                    let member=inner.party_members.get(&name).filter(|_|own||party);
                    let player_key=member.filter(|m|m.dbid!=0&&m.server_id!=0&&roster_ready&&
                        (own&&inner.local_dbid==Some(m.dbid)||!own&&inner.authoritative_name_ids.contains(&resolved)&&inner.player_servers.get(&name)==Some(&m.server_id))).map(|m|(m.server_id,m.dbid));
                    let cp=member.map(|m|m.combat_power).filter(|v|*v>0).or_else(||if own{stated_for(&inner.self_combat_power,inner.local_character_name.as_deref().map(str::trim)).filter(|v|*v>0)}else{None});
                    let job=member.and_then(|m|m.job).or_else(||inner.actor_jobs.get(&resolved).copied()).or_else(||JobClass::convert_from_skill(skill_code)).map(|j|format!("{j:?}")).unwrap_or_default();
                    let npc=meter_npc.unwrap();
                    let h=companion_meter::Hit{target:target_id,npc,actor:resolved,name,job,cp,own,at:pdp.timestamp(),skill:skill_code,dot:pdp.is_dot(),amount:pdp.total_damage(),crit:pdp.is_crit(),dummy};
                    let solo=companion_verified_solo(&inner);
                    let roster=(inner.party_generation,inner.party_members.len().max(1),roster_ready||solo,solo);
                    if let Some(m)=inner.companion_meter.as_mut(){m.party_context(roster.0,roster.1,roster.2,roster.3);m.note_scoped_decoded(h,if own{2}else if party{1}else{0},boss,abyss,pdp.multi_hit_count().max(0) as u32,Some(companion_meter::DecodedHit::from_packet(&pdp)));m.party_actor_key(target_id,resolved,player_key);}
                }
            }else if policy.scope>=1&&!own&&policy.eligible(inner.current_map_id,dummy,boss)&&inner.known_player_ids.contains(&resolved)&&(if dummy{!known&&(policy.scope==2||roster_ready&&(inner.nickname_storage.get(&resolved).is_none()||companion_member(&inner,resolved).is_some()))}else{!inner.nickname_storage.contains_key(&resolved)||policy.scope==1&&!roster_ready}){
                let h=companion_meter::Hit{target:target_id,npc:meter_npc.unwrap(),actor:resolved,name:String::new(),job:String::new(),cp:None,own:false,at:pdp.timestamp(),skill:skill_code,dot:pdp.is_dot(),amount:pdp.total_damage(),crit:pdp.is_crit(),dummy};
                if let Some(m)=inner.companion_meter.as_mut(){m.note_unresolved_decoded(h,pdp.multi_hit_count().max(0) as u32,boss,abyss,Some(companion_meter::DecodedHit::from_packet(&pdp)));}
            }
        }
        self.capture_own_hit(&inner, &pdp, resolved);`,'confirmed party PvE collection');
 data+='\nmod companion_meter;\n';
 // Resolve a sibling source file from data_storage.rs rather than a nested directory.
 data=replaceOnce(data,'        inner.loot_identity.applied = false;\n        inner.login_started = None;',`        if inner.local_player_id.is_some()&&(inner.local_player_id!=Some(id)||inner.local_character_name.is_some()&&inner.local_character_name!=name){
            if let Some(m)=inner.companion_meter.as_mut(){m.clear();}
            inner.companion_objectives.clear();inner.companion_objective_focus=None;
        }
        inner.loot_identity.applied = false;
        inner.login_started = None;`,'clear combat when a different character logs in');
 data=replaceOnce(data,'        if joined || left {\n            inner.party_generation += 1;',`        let identity_changed=members.iter().any(|(name,member)|inner.party_members.get(name).is_some_and(|old|old.server_id!=0&&member.server_id!=0&&old.server_id!=member.server_id||old.dbid!=0&&member.dbid!=0&&old.dbid!=member.dbid));
        if joined || left || identity_changed {
            inner.party_generation += 1;`,'roster identity generation');
 data=data.replace(/inner\.party_generation \+= 1;/g,'inner.party_generation += 1; if let Some(m)=inner.companion_meter.as_mut(){m.party_roster_changed(now_ms());}');
 data+='\n'+fs.readFileSync(path.join(root,'native/companion_roster.rs'),'utf8');
 data=data.replace('mod companion_meter;','#[path="companion_meter.rs"] mod companion_meter;');
 prepared.set(dataPath,data);
 mainApp=prepared.get(appKey);
 mainApp=replaceOnce(mainApp,'const COMPANION_ASSISTANT_IDS: [&str; 7] = ["boss-telegraph", "heal-alert", "objective-tracker", "black-cloud-cards", "hidden-cube-radar", "event-timers", "performance-monitor"];','const COMPANION_ASSISTANT_IDS: [&str; 8] = ["boss-telegraph", "heal-alert", "objective-tracker", "black-cloud-cards", "hidden-cube-radar", "event-timers", "performance-monitor", "dps-meter"];','meter registration');
 mainApp=replaceOnce(mainApp,'            settings.set("dpsMeter.showMeter", "false");',`            settings.set("dpsMeter.showMeter", "false");
            if settings.get("companion.meter.initialized").as_deref()!=Some("true"){
                let mut disabled:Vec<String>=settings.get(crate::plugins::DISABLED_KEY).and_then(|s|serde_json::from_str(&s).ok()).unwrap_or_default();
                if !disabled.iter().any(|id|id=="dps-meter"){disabled.push("dps-meter".into());}
                settings.set(crate::plugins::DISABLED_KEY,&serde_json::to_string(&disabled).unwrap_or_default());
                settings.set("companion.meter.initialized","true");
            }`,'default meter off');
 prepared.set(appKey,mainApp);
 plugins=prepared.get(pluginPath);
 plugins=plugins.replaceAll('"event-timers"|"performance-monitor"','"event-timers"|"performance-monitor"|"dps-meter"');
 plugins=replaceOnce(plugins,'    set_disabled(&app,&id,!enabled);',`    set_disabled(&app,&id,!enabled);
    if id=="dps-meter"{if let Some(state)=app.try_state::<AppState>(){state.data_storage.set_companion_meter(enabled);}}`,'immediate native meter shutdown');
 plugins=replaceOnce(plugins,'                        wd::clock_sent();',`                        wd::clock_sent();
                        if let Some(state)=app.try_state::<AppState>(){
                            let enabled=plugin_on(&app,"dps-meter");
                            static METER_POLICY_INIT:std::sync::Once=std::sync::Once::new();
                            METER_POLICY_INIT.call_once(||{if let Ok(file)=data_file(&app,"dps-meter","meter-capture-policy"){if let Ok(raw)=std::fs::read_to_string(file){if let Ok(v)=serde_json::from_str::<Value>(&raw){state.data_storage.set_companion_meter_policy(&v);}}}if let Ok(file)=data_file(&app,"dps-meter","meter-prefs"){if let Ok(raw)=std::fs::read_to_string(file){if let Ok(v)=serde_json::from_str::<Value>(&raw){state.data_storage.set_companion_meter_record(v["record"].as_bool().unwrap_or(true));}}}});
                            state.data_storage.set_companion_meter(enabled);
                            if enabled {
                                let performance=companion_performance::meter_reading(&state,game);
                                let outside=state.data_storage.companion_meter_standby_area();
                                // Reuse the current own-stat sheet and 1 Hz meter heartbeat.
                                let actor=state.data_storage.local_player_id();let name=state.data_storage.local_character_name();let server=state.data_storage.own_server();
                                let sheet=state.data_storage.own_stat_sheet();
                                let live_pve_stats=if game&&state.data_storage.companion_pet_identity_ready()&&name.is_some()&&actor==state.data_storage.local_player_id()&&name==state.data_storage.local_character_name()&&server==state.data_storage.own_server(){
                                    companion_live_pve_ratings(sheet.whole,sheet.entity,actor,&sheet.values)
                                }else{None};
                                let mut snapshot=state.data_storage.companion_stream_snapshot();
                                crate::game_menus::note_combat(snapshot.as_ref());
                                emit_plugin(&app,"dps-meter",serde_json::json!({"plugin":"dps-meter","event":"companionStandby","data":{
                                    "combatVisibility":if game {crate::game_menus::combat_visibility(snapshot.as_ref())}else{Value::Null},
                                    "outside":outside,\n                                    "livePveStats":live_pve_stats,\n                                    "livePveName":name,\n                                    "livePveServer":server,\n                                    "objectiveView":if plugin_on(&app,"objective-tracker"){crate::plugins::widgets::companion_objective_view().map(|mut view|{view["preferred"]=serde_json::json!(state.data_storage.companion_objective_focus(state.data_storage.companion_map_id()));view})}else{None},\n                                    "mapId":state.data_storage.companion_map_id(),
                                    "ping":performance.as_ref().map(|(ping,_,_)|ping),
                                    "fps":performance.as_ref().map(|(_,fps,_)|fps),
                                    "rollingPerformance":performance.as_ref().map(|(_,_,rolling)|rolling)
                                }}));
                                if let Some(ref mut v)=snapshot{
                                    if let Some(npc)=v["npc"].as_i64(){v["targetName"]=serde_json::json!(state.npc_lookup.get_npc_name(npc as i32));}
                                if let Some(targets)=v["targets"].as_array_mut(){for target in targets{if let Some(npc)=target["npc"].as_i64(){target["name"]=serde_json::json!(state.npc_lookup.get_npc_name(npc as i32));}}}
                                    if let Some((ping,fps,rolling))=performance{v["ping"]=ping;v["fps"]=fps;v["rollingPerformance"]=rolling;}
                                    if let Some(ref ratings)=live_pve_stats{v["pveAccuracyStat"]=ratings["accuracy"].clone();v["effectiveCriticalStat"]=ratings["critical"].clone();}
                                    let meter_skill_name=|code:i32|{
                                        thread_local!{static NAMES:std::cell::RefCell<std::collections::BTreeMap<i32,Value>>=Default::default();}
                                        NAMES.with(|cache|{
                                            let mut cache=cache.borrow_mut();
                                            if cache.len()>=2048&&!cache.contains_key(&code){cache.clear();}
                                            cache.entry(code).or_insert_with(||serde_json::json!(state.skill_lookup.lookup_skill_name(code))).clone()
                                        })
                                    };
                                    if let Some(casts)=v["ownCasts"].as_array_mut(){for cast in casts{if let Some(code)=cast["code"].as_i64(){cast["name"]=meter_skill_name(code as i32);}}}
                                    if let Some(casts)=v["bossCasts"].as_array_mut(){for cast in casts{if let Some(code)=cast.get(1).and_then(|c|c.as_i64()){if let Some(parts)=cast.as_array_mut(){parts.push(serde_json::json!(meter_skill_name(code as i32)));}}}}
                                    let incoming_codes:std::collections::BTreeSet<i32>=v["deathRecaps"].as_array().into_iter().flatten().flat_map(|r|r[2].as_array().into_iter().flatten()).filter_map(|e|e[3].as_i64().filter(|code|*code>0).map(|code|code as i32)).take(1024).collect();
                                    if !incoming_codes.is_empty(){v["deathSkillNames"]=Value::Object(incoming_codes.into_iter().take(64).map(|code|(code.to_string(),meter_skill_name(code))).collect());}
                                if let Some(rows)=v["rows"].as_array_mut(){for row in rows{for field in ["skills","healSkills","observedCasts"]{if let Some(skills)=row[field].as_array_mut(){for skill in skills{if let Some(code)=skill["code"].as_i64(){skill["name"]=meter_skill_name(code as i32);}}}}}}
                                }
                                emit_plugin(&app,"dps-meter",serde_json::json!({"plugin":"dps-meter","event":"companionMeter","data":snapshot}));
                            } else { crate::game_menus::note_combat(None); }
                            crate::game_menus::reconcile_combat(&app);
                        }`,'one second bounded meter snapshots');
 prepared.set(pluginPath,plugins);


 // The Objective Overlay's own HP cache is now opt-in too. Shared HP and
 // entity identity remain available to the other enabled assistants.
 data=prepared.get(dataPath);
 data=replaceOnce(data,'    companion_meter: Option<companion_meter::Meter>,','    companion_meter: Option<companion_meter::Meter>,\n    companion_objectives_enabled: bool,','objective native gate');
 data=replaceOnce(data,'                companion_meter: None,','                companion_meter: None,\n                companion_objectives_enabled: false,','objective allocation default');
 data=replaceOnce(data,'    pub fn set_companion_meter(&self, enabled:bool) {',`    pub fn set_companion_objectives_enabled(&self,enabled:bool){
        if self.inner.read().companion_objectives_enabled==enabled{return;}
        let mut inner=self.inner.write();
        inner.companion_objectives_enabled=enabled;
        if !enabled{inner.companion_objectives=HashMap::new();inner.companion_objective_focus=None;}
    }
    pub fn set_companion_meter(&self, enabled:bool) {`,'drop objective cache immediately');
 data=replaceOnce(data,'if inner.companion_mode && inner.spawn_hp_ids.contains(&id)','if inner.companion_mode && inner.companion_objectives_enabled && inner.spawn_hp_ids.contains(&id)','objective HP gate');
 data=replaceOnce(data,'let s=DataStorage::new();s.enable_companion_mode();s.note_map_load(20);','let s=DataStorage::new();s.enable_companion_mode();s.set_companion_objectives_enabled(true);s.note_map_load(20);','objective test opts in');
 prepared.set(dataPath,data);
 plugins=prepared.get(pluginPath);
 plugins=replaceOnce(plugins,'    if id=="dps-meter"{if let Some(state)=app.try_state::<AppState>(){state.data_storage.set_companion_meter(enabled);}}','    if id=="dps-meter"{if let Some(state)=app.try_state::<AppState>(){state.data_storage.set_companion_meter(enabled);}}\n    if id=="objective-tracker"{if let Some(state)=app.try_state::<AppState>(){state.data_storage.set_companion_objectives_enabled(enabled);}}','immediate objective shutdown');
 plugins=replaceOnce(plugins,'                            let enabled=plugin_on(&app,"dps-meter");','                            let objectives_enabled=plugin_on(&app,"objective-tracker");\n                            state.data_storage.set_companion_objectives_enabled(objectives_enabled);\n                            if objectives_enabled {companion_objectives_tick(&app,&state);}\n                            let enabled=plugin_on(&app,"dps-meter");','startup objective gate');
 prepared.set(pluginPath,plugins);


 // Widget gear button: open only the trusted bundled meter's settings.
 const meterWidgetsPath='src-tauri/src/plugins/widgets.rs';
 let meterWidgets=prepared.get(meterWidgetsPath)||fs.readFileSync(path.join(upstream,meterWidgetsPath),'utf8').replace(/\r\n/g,'\n');
 meterWidgets=replaceOnce(meterWidgets,'    let event = serde_json::json!({ "plugin": id, "event": "widget-message", "data": { "name": name, "data": data } });',`    #[cfg(feature = "online")]
    if id=="dps-meter" && name=="meter" && super::plugin_on(&app,&id){
        if data.get("action").and_then(|v|v.as_str())==Some("update-status"){
            crate::companion_updates::notify_meter(&app);return Ok(());
        }
        if data.get("action").and_then(|v|v.as_str())==Some("update-open"){
            let handle=app.clone();
            tauri::async_runtime::spawn(async move{
                if crate::app::open_settings_window(handle.clone()).await.is_ok(){
                    let _=handle.emit_to("settings","companion-assistant","software-update");
                }
            });return Ok(());
        }
    }
    if id=="dps-meter" && name=="meter" && data.get("action").and_then(|v|v.as_str())==Some("open-companion") && super::plugin_on(&app,&id){
        let handle=app.clone();
        tauri::async_runtime::spawn(async move { let _=crate::app::open_settings_window(handle).await; });
        return Ok(());
    }
    if id=="dps-meter" && name=="meter" && data.get("action").and_then(|v|v.as_str())==Some("settings") && super::plugin_on(&app,&id){
        let handle=app.clone();
        tauri::async_runtime::spawn(async move {
            if crate::app::open_settings_window(handle.clone()).await.is_ok(){
                let _=handle.emit_to("settings","companion-assistant","dps-meter-settings");
            }
        });
        return Ok(());
    }
    let event = serde_json::json!({ "plugin": id, "event": "widget-message", "data": { "name": name, "data": data } });`,'meter widget settings');
 prepared.set(meterWidgetsPath,meterWidgets);


 // Chromium paints an opaque canvas for a sandboxed iframe with a mismatched
 // preferred color scheme. Match the host and child, not just their backgrounds.
 const overlayHostPath='public/plugin-widget.html';
 let overlayHost=fs.readFileSync(path.join(upstream,overlayHostPath),'utf8').replace(/\r\n/g,'\n');
 overlayHost=replaceOnce(overlayHost,'html, body { margin: 0; width: 100%; height: 100%; overflow: hidden; background: transparent; }','html, body { color-scheme: light; margin: 0; width: 100%; height: 100%; overflow: hidden; background: transparent !important; }','transparent host canvas');
 overlayHost=replaceOnce(overlayHost,'iframe { display: block; width: 100%; height: 100%; border: 0; background: transparent; }','iframe { color-scheme: light; display: block; width: 100%; height: 100%; border: 0; background: transparent !important; }','transparent child frame');
 prepared.set(overlayHostPath,overlayHost);
 meterWidgets=prepared.get(meterWidgetsPath);
 meterWidgets=replaceOnce(meterWidgets,'    crate::platform::window::joined(&widget, crate::platform::ProcessGroup::Plugins);',`    if matches!(id.as_str(),"dps-meter"|"event-timers"|"boss-telegraph"|"heal-alert"){
        if let Err(e)=widget.set_background_color(Some(tauri::window::Color(0,0,0,0))){tracing::warn!("Overlay transparency: {e}");}
    }
    crate::platform::window::joined(&widget, crate::platform::ProcessGroup::Plugins);`,'explicit transparent WebView2');
 meterWidgets=replaceOnce(meterWidgets,'    let area = checked_area(&rects, scale)?;',`    let mut area = checked_area(&rects, scale)?;
    // Event Timers: first rectangle is visual extent, second is the drag handle.
    if id=="event-timers"{
        if rects.len()==2 {
            let (full,handle)=(&rects[0],&rects[1]);
            if full.x!=0.0||full.y!=0.0||handle.width<=0.0||handle.height<=0.0||handle.x+handle.width>full.width||handle.y+handle.height>full.height{return Err("invalid event timer handle".into());}
            area.0.remove(0);
        }else{area.0.clear();}
    }
    // These bundled widgets own their intrinsic dimensions. Never retain
    // the oversized provisional viewport once their actual content is known.
    let celestial=id=="cleric-helper"&&name=="party";
    if ((id=="dps-meter"||celestial)&&rects.len()==1||id=="event-timers"&&matches!(rects.len(),1|2)) && rects[0].x==0.0 && rects[0].y==0.0 {
        let w=rects[0].width.ceil().clamp(24.0,if celestial{1200.0}else{800.0});
        let h=rects[0].height.ceil().clamp(24.0,800.0);
        if rects[0].width>0.0 && rects[0].height>0.0 {
            let factor=window.scale_factor().unwrap_or(1.0);
            if window.inner_size().map(|s|(s.width as f64/factor-w).abs()>1.1||(s.height as f64/factor-h).abs()>1.1).unwrap_or(true) {
                crate::platform::window::set_size(&window,tauri::LogicalSize::new(w,h).into());
                if let Ok(at)=window.outer_position(){let (x,y)=keep_on_screen(&app,&window,(at.x,at.y));if (x,y)!=(at.x,at.y){let _=window.set_position(tauri::PhysicalPosition::new(x,y));}}
            }
        }
    }`,'fit actual overlay bounds');
 meterWidgets=replaceOnce(meterWidgets,'        crate::platform::window::set_size(&widget, tauri::LogicalSize::new(width, height).into());\n        // Grown past',`        if !matches!(id.as_str(),"dps-meter"|"event-timers"|"cleric-helper") || !areas().lock().unwrap_or_else(|p|p.into_inner()).contains_key(widget.label()){
            crate::platform::window::set_size(&widget, tauri::LogicalSize::new(width, height).into());
        }
        // Grown past`,'keep measured overlay size on reopen');
 prepared.set(meterWidgetsPath,meterWidgets);
 plugins=prepared.get(pluginPath);
 plugins=replaceOnce(plugins,'            .header("Content-Type", kind)','            .header("Content-Type", kind)\n            .header("Cache-Control", "no-store")','avoid stale assistant webview assets');
 prepared.set(pluginPath,plugins);


 // Exercise the exact production migration with a previously installed
 // assistant of the same manifest version, a new assistant, and saved data.
 mainApp=prepared.get(appKey);
 mainApp=replaceOnce(mainApp,'pub fn run() {',`#[cfg(test)]
 #[test]
 fn companion_policy_upgrade_preserves_user_data() {
    use std::{fs,path::PathBuf};
    let base=std::env::temp_dir().join(format!("companion-upgrade-{}-{}",std::process::id(),std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));
    struct Cleanup(PathBuf);
    impl Drop for Cleanup {fn drop(&mut self){let _=fs::remove_dir_all(&self.0);}}
    let _cleanup=Cleanup(base.clone());
    let resources=base.join("resources");let data=base.join("data");
    let stamp="a".repeat(64);
    for id in COMPANION_ASSISTANT_IDS {
        let dir=resources.join("companion-bundle").join(id);
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join("manifest.json"),serde_json::json!({"id":id,"version":"1.0.0"}).to_string()).unwrap();
        fs::write(dir.join("index.html"),"new code").unwrap();
        fs::write(dir.join("companion-build.sha256"),&stamp).unwrap();
    }
    let installed=data.join("custom_plugins").join("event-timers");
    fs::create_dir_all(&installed).unwrap();
    fs::write(installed.join("manifest.json"),serde_json::json!({"id":"event-timers","version":"1.0.0"}).to_string()).unwrap();
    fs::write(installed.join("index.html"),"old code").unwrap();
    let saved=data.join("plugin-data").join("event-timers");
    fs::create_dir_all(&saved).unwrap();
    fs::write(saved.join("settings.json"),"keep me").unwrap();
    seed_companion_plugins(&resources,&data).unwrap();
    assert_eq!(fs::read_to_string(installed.join("index.html")).unwrap(),"new code");
    assert!(data.join("custom_plugins/dps-meter/index.html").is_file());
    assert_eq!(fs::read_to_string(saved.join("settings.json")).unwrap(),"keep me");
    let source=resources.join("companion-bundle/event-timers");
    fs::write(source.join("index.html"),"newer code, same manifest").unwrap();
    fs::write(source.join("companion-build.sha256"),"b".repeat(64)).unwrap();
    seed_companion_plugins(&resources,&data).unwrap();
    assert_eq!(fs::read_to_string(installed.join("index.html")).unwrap(),"newer code, same manifest");
    assert_eq!(fs::read_to_string(saved.join("settings.json")).unwrap(),"keep me");
    seed_companion_plugins(&resources,&data).unwrap();
    assert_eq!(fs::read_to_string(installed.join("index.html")).unwrap(),"newer code, same manifest");
 }
 pub fn run() {`,'in-place assistant upgrade regression test');
 prepared.set(appKey,mainApp);


 data=prepared.get(dataPath);
 data=replaceOnce(data,'        let before = inner.last_hp.insert(entity_id, hp);',`        let before = inner.last_hp.insert(entity_id, hp);
        companion_player_hp(&mut inner,entity_id,hp as i64);
        if hp==0||before==Some(0)||inner.dead_entity_ids.contains(&entity_id){companion_health(&mut inner,entity_id,hp==0);}`,'meter revive and death from player HP');
 data=replaceOnce(data,'        let first_death = inner.dead_entity_ids.insert(entity_id);',`        let first_death = inner.dead_entity_ids.insert(entity_id);
        companion_health(&mut inner,entity_id,true);if let Some(m)=inner.companion_meter.as_mut(){m.target_dead_at(entity_id,now_ms());}`,'meter explicit death packet');
 data=replaceOnce(data,'            inner.companion_objectives.remove(&mid);',`            inner.companion_objectives.remove(&mid);
            if inner.companion_objective_focus.is_some_and(|(id,_)|id==mid){inner.companion_objective_focus=None;}\n            if let Some(m)=inner.companion_meter.as_mut(){m.target_spawned(mid);}`,'reset killed target on respawn');
 data=replaceOnce(data,'if eligible { self.set_mob_current_hp(id,hp); }',`let meter_eligible={let inner=self.inner.read();inner.companion_meter.is_some()&&inner.mob_storage.contains_key(&id)&&inner.companion_meter_policy.eligible(inner.current_map_id,inner.training_dummy_ids.contains(&id)||inner.hp_reset_dummy_ids.contains(&id),inner.boss_entity_ids.contains(&id))};
        if eligible||meter_eligible { self.set_mob_current_hp(id,hp); }`,'retain real spawn HP for eligible meter targets');
 data=replaceOnce(data,'    pub fn set_companion_meter(&self, enabled:bool) {',`    pub fn reset_companion_meter(&self){if let Some(m)=self.inner.write().companion_meter.as_mut(){m.clear();}}
    pub fn set_companion_meter(&self, enabled:bool) {`,'manual encounter reset');
 prepared.set(dataPath,data);
 meterWidgets=prepared.get(meterWidgetsPath);
 meterWidgets=replaceOnce(meterWidgets,'    if id=="dps-meter" && name=="meter" && data.get("action").and_then(|v|v.as_str())==Some("settings")',`    if id=="dps-meter" && name=="meter" && data.get("action").and_then(|v|v.as_str())==Some("select-target") && super::plugin_on(&app,&id){
        let target=data.get("value").and_then(|v|v.as_str()).filter(|s|!s.is_empty()).and_then(|s|s.parse::<i32>().ok());
        if let Some(state)=app.try_state::<AppState>(){if !state.data_storage.select_companion_target(target){return Err("Target is no longer available.".into());}}
        return Ok(());
    }
    if id=="dps-meter" && name=="meter" && data.get("action").and_then(|v|v.as_str())==Some("reset") && super::plugin_on(&app,&id){
        if let Some(state)=app.try_state::<AppState>(){state.data_storage.reset_companion_meter();}
        super::emit_plugin(&app,&id,serde_json::json!({"plugin":"dps-meter","event":"companionMeterReset","data":null}));
        return Ok(());
    }
    if id=="dps-meter" && name=="meter" && data.get("action").and_then(|v|v.as_str())==Some("settings")`,'meter reset from trusted widget');
 prepared.set(meterWidgetsPath,meterWidgets);

 data=prepared.get(dataPath);
 data=replaceOnce(data,'        inner.mob_current_hp.insert(id, hp);',`        inner.mob_current_hp.insert(id, hp);
        // A live value exceeding the spawn denominator disproves that denominator.
        // Never promote an observed HP peak into trusted boss max HP.
        if inner.spawn_hp_ids.contains(&id)&&inner.mob_hp_data.get(&id).is_none_or(|&max|max<=0||hp>max){
            inner.spawn_hp_ids.remove(&id);
            inner.companion_objectives.remove(&id);
            if inner.companion_objective_focus.is_some_and(|(entity,_)|entity==id){inner.companion_objective_focus=None;}
            if let Some(m)=inner.companion_meter.as_mut(){m.invalidate_target_hp(id);}
        }
        if inner.spawn_hp_ids.contains(&id){if let Some(&max)=inner.mob_hp_data.get(&id){if let Some(m)=inner.companion_meter.as_mut(){m.target_hp(id,hp,max,now_ms());}}}`,'meter local HP timestamp');
 prepared.set(dataPath,data);

 // Companion menu preferences are per assistant, independent of the old master switch.
 plugins=prepared.get(pluginPath);
 plugins=replaceOnce(plugins,'            "class": p.class.map(|c| c.class_name().to_string()),','            "class": p.class.map(|c| c.class_name().to_string()),\n            "classId": p.class.map(|c| c.class_prefix()),','stable character class prefix');
 plugins=replaceOnce(plugins,'    sync_game_hiding(&app);\n    let host = host(&app)?;','    sync_game_hiding(&app);\n    crate::game_menus::apply(&app);\n    let host = host(&app)?;','apply changed menu preference immediately');
 plugins=replaceOnce(plugins,'            if widgets::is_closed(&label) {\n                continue;\n            }\n            if !crate::platform::window::reveal_in_place(&window) {','            if widgets::is_closed(&label) {\n                continue;\n            }\n            if crate::game_menus::menu_hides(app, &label) { crate::game_menus::hold_for_menu(&window); continue; }\n            if !crate::platform::window::reveal_in_place(&window) {','game reopen respects menu policy');
 prepared.set(pluginPath,plugins);
 const menusPath='src-tauri/src/game_menus.rs';
 let menus=prepared.get(menusPath)||fs.readFileSync(path.join(upstream,menusPath),'utf8').replace(/\r\n/g,'\n');
 menus=replaceOnce(menus,'pub fn apply(app: &tauri::AppHandle) {','pub(crate) fn menu_hides(app:&tauri::AppHandle,label:&str)->bool {\n    if crate::plugins::companion_party_notifications::overlays_hidden(){return true;}\n    if crate::layout::editing(){return false;}\n    if label=="pw_objective-tracker_tracked-objectives" && combat_meter_visible(app){return true;}\n    if matches!(label,"pw_dps-meter_meter"|"pw_objective-tracker_tracked-objectives"){return combat_menu_hides(menu_open(),crate::plugins::shows_in_menus(app,"pw_dps-meter_meter"),COMBAT_PROTECTED.load(Ordering::Relaxed),loot_voting_active());}\n    menu_open() && (crate::plugins::is_plugin_window(label)||crate::plugins::widgets::parse_label(label).is_some()) && !crate::plugins::shows_in_menus(app,label)\n}\npub(crate) fn hold_for_menu(window:&tauri::WebviewWindow){\n    crate::platform::window::hide_in_place(window);\n    let mut list=hidden().lock().unwrap_or_else(|p|p.into_inner());\n    if !list.iter().any(|label| label==window.label()){if window.label()==\"pw_dps-meter_meter\"{tracing::debug!(\"DPS meter: menu visibility hold\");}list.push(window.label().to_string());}\n}\npub fn apply(app: &tauri::AppHandle) {','per-assistant menu policy');
 menus=replaceFunction(menus,'pub fn apply(app: &tauri::AppHandle) {','#[cfg(test)]',[
 'pub fn apply(app: &tauri::AppHandle) {',
 '    let old=std::mem::take(&mut *hidden().lock().unwrap_or_else(|p|p.into_inner()));',
 '    let mut keep=Vec::new();',
 '    for label in old {',
 '        let Some(window)=app.get_webview_window(&label) else {continue};',
 '        if crate::plugins::widgets::is_closed(&label){continue;}',
 '        if menu_hides(app,&label){keep.push(label);continue;}',
 '        if let Some((id,_))=crate::plugins::widgets::parse_label(&label){',
 '            if crate::plugins::game_hides(app,&id){crate::plugins::hold_for_game(&window);continue;}',
 '            if crate::plugins::hold_for_hotkey(&window){continue;}',
 '            if crate::app::widget_needs_focus_hold(app,&label){crate::app::hold_widget_for_focus(&window);continue;}',
 '        }',
 '        if !crate::platform::window::reveal_in_place(&window){crate::platform::window::show_on_top_without_focus(&window);}',
 '        if label=="pw_dps-meter_meter"{tracing::debug!(visible=?window.is_visible(),"DPS meter: menu visibility released");}',
 '    }',
 '    {let mut list=hidden().lock().unwrap_or_else(|p|p.into_inner());for label in keep{if !list.contains(&label){list.push(label);}}}',
 '    for window in crate::layout::pieces(app){',
 '        if menu_hides(app,window.label()){hold_for_menu(&window);}',
 '    }',
 '    crate::layout::apply_locks(app);',
 '}',
 '',
 ''].join('\n'));
 menus=menus.replace("pub(crate) fn menu_hides",fs.readFileSync(path.join(root,"native/companion_overlay_context.rs"),"utf8")+"\npub(crate) fn menu_hides");
 prepared.set(menusPath,menus);
 meterWidgets=prepared.get(meterWidgetsPath);
 meterWidgets=replaceOnce(meterWidgets,"fn last_sent() ->",`pub(crate) fn companion_meter_has_panel()->bool{
    let sent=last_sent().lock().unwrap_or_else(|p|p.into_inner());
    sent.get("pw_dps-meter_meter").is_some_and(|(_,v)|v.get("view").is_some_and(Value::is_object)||v.get("standby").is_some_and(Value::is_object))
}
pub(crate) fn companion_objective_view()->Option<Value>{
    const LABEL:&str="pw_objective-tracker_tracked-objectives";
    if is_closed(LABEL){return None;}
    let sent=last_sent().lock().unwrap_or_else(|p|p.into_inner());
    let (_,v)=sent.get(LABEL)?;
    let rows=v.get("view")?.get("rows")?.as_array()?;
    Some(serde_json::json!({"map":v.get("companionMap")?,"sentAt":v.get("companionAt")?,"rows":rows.iter().take(4).cloned().collect::<Vec<_>>()}))
}
fn last_sent() ->`,"combat view identity");
 meterWidgets=replaceOnce(meterWidgets,'            if crate::app::widget_needs_focus_hold(&app, widget.label()) {','            if crate::game_menus::menu_hides(&app,widget.label()) {\n                crate::game_menus::hold_for_menu(&widget);\n            } else if crate::app::widget_needs_focus_hold(&app, widget.label()) {','existing widget menu hold');
 meterWidgets=replaceOnce(meterWidgets,'    } else if !super::hold_for_hotkey(&widget) && (starts_focus_hidden || crate::app::widget_needs_focus_hold(&app, widget.label())) {\n        crate::app::hold_widget_for_focus(&widget);\n    }','    } else if !super::hold_for_hotkey(&widget) {\n        if crate::game_menus::menu_hides(&app,widget.label()){crate::game_menus::hold_for_menu(&widget);}\n        else if starts_focus_hidden || crate::app::widget_needs_focus_hold(&app,widget.label()){crate::app::hold_widget_for_focus(&widget);}\n    }','new widget menu hold');
 meterWidgets=replaceOnce(meterWidgets,'    if !is_closed(window.label()) && crate::app::widget_needs_focus_hold(&app, window.label()) {\n        crate::app::hold_widget_for_focus(&window);\n    }','    if !is_closed(window.label()) {\n        if crate::game_menus::menu_hides(&app,window.label()){crate::game_menus::hold_for_menu(&window);}\n        else if crate::app::widget_needs_focus_hold(&app,window.label()){crate::app::hold_widget_for_focus(&window);}\n    }','widget hello menu hold');
 // Scoped details geometry and lock.
 meterWidgets=replaceOnce(meterWidgets,"fn widget_of(window: &tauri::WebviewWindow)","fn detail_locked(app:&tauri::AppHandle)->bool {\n     app.try_state::<AppState>().and_then(|s|s.settings.get(\"companion.details.lock.v1\")).as_deref()==Some(\"true\")\n }\n fn widget_locked(app:&tauri::AppHandle,id:&str,name:&str)->bool{\n     if id==\"dps-meter\"&&name==\"player-details\"{detail_locked(app)}else{is_locked(app,id)}\n }\n fn report_detail_lock(app:&tauri::AppHandle){\n     let locked=detail_locked(app);\n     if let Some(widget)=app.get_webview_window(&label(\"dps-meter\",\"player-details\")){\n         apply_lock(&widget,locked);\n         let _=app.emit_to(widget.label(),\"plugin-event\",serde_json::json!({\"plugin\":\"dps-meter\",\"event\":\"locked\",\"data\":locked}));\n     }\n     super::emit_plugin(app,\"dps-meter\",serde_json::json!({\"plugin\":\"dps-meter\",\"event\":\"widget-message\",\"data\":{\"name\":\"player-details\",\"data\":{\"action\":\"detail-lock-state\",\"locked\":locked}}}));\n }\n fn resize_details(app:&tauri::AppHandle,window:&tauri::WebviewWindow,data:&Value)->Result<(),String>{\n     if detail_locked(app)&&data.get(\"automatic\").and_then(Value::as_bool)!=Some(true){return Ok(())}\n     let w=data.get(\"width\").and_then(Value::as_f64).filter(|v|v.is_finite()).ok_or(\"Invalid details width\")?;\n     let h=data.get(\"height\").and_then(Value::as_f64).filter(|v|v.is_finite()).ok_or(\"Invalid details height\")?;\n     let factor=window.scale_factor().unwrap_or(1.0).max(0.1);\n     let monitor=window.current_monitor().ok().flatten().or_else(||app.primary_monitor().ok().flatten());\n     let (mw,mh)=monitor.map(|m|{let a=m.work_area();(a.size.width as f64/factor,a.size.height as f64/factor)}).unwrap_or((800.0,800.0));\n     let w=w.clamp(380.0,4000.0).min(mw);let h=h.clamp(260.0,4000.0).min(mh);\n     if window.inner_size().map(|s|(s.width as f64/factor-w).abs()>1.1||(s.height as f64/factor-h).abs()>1.1).unwrap_or(true){\n         crate::platform::window::set_size(window,tauri::LogicalSize::new(w,h).into());\n         if let Ok(at)=window.outer_position(){let (x,y)=keep_on_screen(app,window,(at.x,at.y));if (x,y)!=(at.x,at.y){let _=window.set_position(tauri::PhysicalPosition::new(x,y));}}\n     }\n     Ok(())\n }\n fn widget_of(window: &tauri::WebviewWindow)","player details native helpers");
 meterWidgets=replaceOnce(meterWidgets,"if let Some((id, _)) = parse_label(window.label()) {\n        apply_lock(window, is_locked(app, &id));","if let Some((id, name)) = parse_label(window.label()) {\n        apply_lock(window, widget_locked(app, &id,&name));","details relock");
 meterWidgets=replaceOnce(meterWidgets,"apply_lock(&widget, is_locked(&app, &id));","apply_lock(&widget, widget_locked(&app, &id,&name));","details reopen lock");
 meterWidgets=replaceOnce(meterWidgets,"    let (id, _) = widget_of(&window)?;\n    let rects = match","    let (id, name) = widget_of(&window)?;\n    let rects = match","details area scope");
 meterWidgets=replaceOnce(meterWidgets,"apply_lock(&window, is_locked(&app, &id));","apply_lock(&window, widget_locked(&app, &id,&name));","details area lock");
 meterWidgets=replaceOnce(meterWidgets,"    let locked = is_locked(&app, &id);\n    apply_lock(&window, locked);","    let locked = widget_locked(&app, &id,&name);\n    apply_lock(&window, locked);","details hello lock");
 meterWidgets=replaceOnce(meterWidgets,"    for widget in open_widgets(app, id) {\n        apply_lock(&widget, locked);","    for widget in open_widgets(app, id) {\n        if id==\"dps-meter\"&&parse_label(widget.label()).is_some_and(|(_,name)|name==\"player-details\"){continue;}\n        apply_lock(&widget, locked);","separate meter lock");
 meterWidgets=replaceOnce(meterWidgets,"    let (id, _) = widget_of(&window)?;\n    if !is_locked(&app, &id) || crate::layout::may_drag()","    let (id, name) = widget_of(&window)?;\n    if !widget_locked(&app, &id,&name) || crate::layout::may_drag()","details drag lock");
 meterWidgets=replaceOnce(meterWidgets,"parse_label(&label).is_some_and(|(id, _)| !is_locked(app, &id))","parse_label(&label).is_some_and(|(id, name)| !widget_locked(app, &id,&name))","details visible unlocked");
 meterWidgets=replaceOnce(meterWidgets,"    let (id, _) = widget_of(&window)?;\n    let locked = !is_locked(&app, &id);","    let (id, name) = widget_of(&window)?;\n    if id==\"dps-meter\"&&name==\"player-details\"{let locked=!detail_locked(&app);if let Some(s)=app.try_state::<AppState>(){s.settings.set(\"companion.details.lock.v1\",if locked{\"true\"}else{\"false\"});}report_detail_lock(&app);return Ok(locked);}\n    let locked = !is_locked(&app, &id);","details layout lock");
 meterWidgets=replaceOnce(meterWidgets,"    let seq = next_seq();\n    last_sent()","    if id==\"dps-meter\"&&name==\"player-details\"{\n         match data.get(\"detailControl\").and_then(Value::as_str){\n             Some(\"read-lock\")=>{report_detail_lock(&app);return Ok(());},\n             Some(\"lock\")=>{let locked=data.get(\"locked\").and_then(Value::as_bool).ok_or(\"Invalid details lock\")?;if let Some(s)=app.try_state::<AppState>(){s.settings.set(\"companion.details.lock.v1\",if locked{\"true\"}else{\"false\"});}report_detail_lock(&app);return Ok(());},\n             _=>{}\n         }\n     }\n     let seq = next_seq();\n     last_sent()","details independent lock control");
 // Stamp objective publications after the details lock patch has consumed its original anchor.
 meterWidgets=replaceOnce(meterWidgets,'    last_sent().lock().unwrap_or_else(|p| p.into_inner()).insert(label(&id, &name), (seq, data.clone()));','    let mut data=data;\n    if id=="objective-tracker" && name=="tracked-objectives" && data.is_object(){\n        data["companionMap"]=serde_json::json!(app.try_state::<AppState>().and_then(|s|s.data_storage.companion_map_id()));\n        data["companionAt"]=serde_json::json!(std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d|d.as_millis().min(i64::MAX as u128) as i64).unwrap_or(0));\n    }\n    last_sent().lock().unwrap_or_else(|p| p.into_inner()).insert(label(&id, &name), (seq, data.clone()));\n    if id=="dps-meter" && name=="meter" {crate::game_menus::reconcile_combat(&app);}',"immediate combat handover");
 meterWidgets=replaceOnce(meterWidgets,"    let (id, name) = widget_of(&window)?;\n    if data.to_string().len() > MAX_MESSAGE {","    let (id, name) = widget_of(&window)?;\n     if id==\"dps-meter\"&&name==\"player-details\"&&data.get(\"action\").and_then(Value::as_str)==Some(\"details-size\"){return resize_details(&app,&window,&data);}\n     if data.to_string().len() > MAX_MESSAGE {","details scoped resize request");
 meterWidgets=replaceOnce(meterWidgets,'.visible(!starts_focus_hidden || crate::platform::window::HIDE_AFTER_BUILD)', '.visible(!(id=="objective-tracker"&&crate::game_menus::combat_meter_visible(&app)) && (!starts_focus_hidden || crate::platform::window::HIDE_AFTER_BUILD))','avoid initial standalone HP flash');
 prepared.set(meterWidgetsPath,meterWidgets);
 mainApp=prepared.get(appKey);
 mainApp=replaceOnce(mainApp,'            if crate::plugins::hold_for_hotkey(&window) {\n                continue;\n            }','            if crate::plugins::hold_for_hotkey(&window) {\n                continue;\n            }\n            if crate::game_menus::menu_hides(app,&label){crate::game_menus::hold_for_menu(&window);continue;}','focus restore respects menu');
 prepared.set(appKey,mainApp);

// Native local-only cooldown stream. The historical heal-alert ID is a
// compatibility slot only; the staged invitation manifest and decoder are removed.
prepared.set('src-tauri/src/plugins/companion_cooldowns.rs',fs.readFileSync(path.join(root,'native/companion_cooldowns.rs'),'utf8'));
prepared.set('src-tauri/src/plugins/companion_cooldown_data.rs',fs.readFileSync(path.join(root,'native/companion_cooldown_data.rs'),'utf8'));
plugins=prepared.get(pluginPath);
plugins=replaceOnce(plugins,'pub(crate) mod companion_performance;','pub(crate) mod companion_performance;\npub(crate) mod companion_cooldowns;','cooldown native module');
plugins=replaceOnce(plugins,'        companion_policy::observe_probe(opcode,body.len());',[
 '        companion_policy::observe_probe(opcode,body.len());',
 '        if opcode==[2,0x38] && plugin_on(app,"dps-meter"){if let Some(state)=app.try_state::<AppState>(){if let Some(actor)=companion_cooldowns::meter_actor(body).filter(|id|state.data_storage.companion_cast_wanted(*id)){if let Some((skill,seq))=companion_cooldowns::meter_cast(body,i64::from(actor)){state.data_storage.note_companion_cast(actor,skill,seq);}}}}',
 '        if companion_cooldowns::wanted(opcode) && plugin_on(app,"heal-alert") {',
 '            if let Some(state)=app.try_state::<AppState>() {',
 '                if let (Some(actor),Some(name))=(state.data_storage.local_player_id(),state.data_storage.local_character_name()) {',
 '                    let identity=format!("{}:{}",state.data_storage.own_server(),name);',
 '                    if matches!(opcode,[0x2a,0x38]|[0x2b,0x38]|[0x2c,0x38]|[0x33,0x36]) {companion_cooldowns::observe_buff(packet,actor,&identity);} else {companion_cooldowns::observe(opcode,body,actor,&identity);}',
 '                }',
 '            }',
 '        }'
].join('\n'),'local cooldown frames');
plugins=replaceOnce(plugins,'                        let frames = fps::poll(companion_performance::watch(&app, game));',[
 '                        static TRACKER_INIT:std::sync::Once=std::sync::Once::new();',
 '                        TRACKER_INIT.call_once(||{if let Ok(file)=data_file(&app,"heal-alert","tracking-modes"){if let Ok(raw)=std::fs::read_to_string(file){if let Ok(v)=serde_json::from_str::<Value>(&raw){companion_cooldowns::modes(v["cooldowns"].as_bool().unwrap_or(false),v["buffs"].as_bool().unwrap_or(false));}}}});',
 '                        let tracker_connected=game && app.try_state::<AppState>().is_some_and(|state|state.port_detector.current_port().is_some());',
 '                        if tracker_connected && plugin_on(&app,"heal-alert") && companion_cooldowns::tracking_enabled() {',
 '                            if let Some(state)=app.try_state::<AppState>() {',
 '                                let actor=state.data_storage.local_player_id();',
 '                                let identity=state.data_storage.local_character_name().map(|name|format!("{}:{}",state.data_storage.own_server(),name)).unwrap_or_default();',
 '                                let dead=state.data_storage.own_hp().is_some_and(|(hp,_)|hp==0);if dead{companion_cooldowns::clear();}let rows:Vec<_>=companion_cooldowns::snapshot(actor,&identity).into_iter().map(|r|serde_json::json!({"id":r.id,"name":state.skill_lookup.lookup_skill_name(r.id as i32),"remaining":r.remaining,"chargeTracked":r.charge_tracked,"charges":r.charges,"max":r.max,"next":r.next,"estimated":r.estimated})).collect();',
 '                                let casts=companion_cooldowns::cast_snapshot(actor,&identity);let hits=companion_cooldowns::hit_snapshot(actor,&identity);let buff_triggers=companion_cooldowns::buff_trigger_snapshot(actor,&identity);let (buffs,ended_buffs)=companion_cooldowns::buff_snapshot(actor,&identity);if companion_cooldowns::buffs_enabled()&&plugin_on(&app,"dps-meter"){emit_plugin(&app,"dps-meter",serde_json::json!({"plugin":"dps-meter","event":"companionBuffSample","data":{"identity":identity,"buffs":buffs}}));}',
 '                                emit_plugin(&app,"heal-alert",serde_json::json!({"plugin":"heal-alert","event":"companionCooldowns","data":{"game":true,"dead":dead,"identity":identity,"rows":rows,"casts":casts,"hits":hits,"buffTriggers":buff_triggers,"buffs":buffs,"endedBuffs":ended_buffs}}));',
 '                            }',
 '                        } else if !tracker_connected || !plugin_on(&app,"heal-alert") {',
 '                            companion_cooldowns::clear();',
 '                            if plugin_on(&app,"heal-alert"){emit_plugin(&app,"heal-alert",serde_json::json!({"plugin":"heal-alert","event":"companionCooldowns","data":{"game":game,"identity":"","rows":[]}}));}',
 '                        }',
 '                        let frames = fps::poll(companion_performance::watch(&app, game));'
].join('\n'),'one second cooldown snapshots');
plugins=replaceOnce(plugins,'    crate::atomic_file::write(&file, value.as_bytes()).map_err(|e| e.to_string())','    crate::atomic_file::write(&file, value.as_bytes()).map_err(|e| e.to_string())?;\n    if id=="heal-alert" && key=="tracking-modes" {if let Ok(v)=serde_json::from_str::<Value>(&value){companion_cooldowns::modes(v["cooldowns"].as_bool().unwrap_or(false),v["buffs"].as_bool().unwrap_or(false));}}\n    if id=="dps-meter" && key=="meter-capture-policy" {if let Some(state)=app.try_state::<AppState>(){if let Ok(v)=serde_json::from_str::<Value>(&value){state.data_storage.set_companion_meter_policy(&v);}}}\n    if id=="dps-meter" && key=="meter-prefs" {if let Some(state)=app.try_state::<AppState>(){if let Ok(v)=serde_json::from_str::<Value>(&value){state.data_storage.set_companion_meter_record(v["record"].as_bool().unwrap_or(true));}}}\n    Ok(())','tracker mode switches');
prepared.set(pluginPath,plugins);

// The DPS Meter asks the trusted host for a Windows dialog and receives only
// the bytes the player selects. The assistant sandbox remains unchanged.
prepared.set('src-tauri/src/plugins/companion_standby_photo.rs',fs.readFileSync(path.join(root,'native/companion_standby_photo.rs'),'utf8'));
plugins=prepared.get(pluginPath);
prepared.set(pluginPath,replaceOnce(plugins,'mod companion_cooldowns;','mod companion_cooldowns;\npub(crate) mod companion_standby_photo;','standby photo picker module'));
mainApp=prepared.get(appKey);
prepared.set(appKey,replaceOnce(mainApp,'            crate::plugins::companion_performance::plugin_companion_performance_fps,','            crate::plugins::companion_performance::plugin_companion_performance_fps,\n            crate::plugins::companion_standby_photo::plugin_companion_standby_photo,','register standby photo picker'));
frame=prepared.get(framePath);
prepared.set(framePath,replaceOnce(frame,'      "performance.fps": ([enabled]) => {',`      "standby.photo": () => {
        if (id !== "dps-meter" || !docked || !allowed("storage")) throw Error("Standby photo picker is unavailable");
        return call("plugin_companion_standby_photo");
      },
      "performance.fps": ([enabled]) => {`,'standby photo picker bridge'));
prepared.set(sdkPath,replaceOnce(prepared.get(sdkPath),'    performanceFps: on => call("performance.fps", [on === true]),','    performanceFps: on => call("performance.fps", [on === true]),\n    chooseStandbyPhoto: () => call("standby.photo", []),','standby photo picker SDK'));

// Cleric Helper uses the same trusted, owned Windows dialog as the standby photo.
prepared.set(appKey,replaceOnce(prepared.get(appKey),'            crate::plugins::companion_standby_photo::plugin_companion_standby_photo,','            crate::plugins::companion_standby_photo::plugin_companion_cleric_sound,\n            crate::plugins::companion_standby_photo::plugin_companion_standby_photo,','register Cleric Helper sound picker'));
prepared.set(framePath,replaceOnce(prepared.get(framePath),'      "standby.photo": () => {',`      "cleric.sound": () => {
        if (id !== "cleric-helper" || !docked || !allowed("storage")) throw Error("Custom audio picker is unavailable");
        return call("plugin_companion_cleric_sound");
      },
      "standby.photo": () => {`,'Cleric Helper sound picker bridge'));
prepared.set(sdkPath,replaceOnce(prepared.get(sdkPath),'    chooseStandbyPhoto: () => call("standby.photo", []),','    chooseClericSound: () => call("cleric.sound", []),\n    chooseStandbyPhoto: () => call("standby.photo", []),','Cleric Helper sound picker SDK'));

// Only Black Cloud's bundled settings frame can request a bounded local sample.
prepared.set('src-tauri/src/plugins/companion_shop_vision.rs',fs.readFileSync(path.join(root,'native/companion_shop_vision.rs'),'utf8'));
plugins=prepared.get(pluginPath);
prepared.set(pluginPath,replaceOnce(plugins,'pub(crate) mod companion_standby_photo;','pub(crate) mod companion_standby_photo;\npub(crate) mod companion_shop_vision;','shop visibility module'));
mainApp=prepared.get(appKey);
prepared.set(appKey,replaceOnce(mainApp,'            crate::plugins::companion_standby_photo::plugin_companion_standby_photo,','            crate::plugins::companion_standby_photo::plugin_companion_standby_photo,\n            crate::plugins::companion_shop_vision::plugin_companion_shop_sample,\n            crate::plugins::companion_shop_vision::plugin_companion_cube_sample,\n            crate::plugins::companion_shop_vision::plugin_companion_cube_center,\n            crate::plugins::companion_shop_vision::plugin_companion_cleric_align,','register shop visibility sampler'));
frame=prepared.get(framePath);
prepared.set(framePath,replaceOnce(frame,'      "standby.photo": () => {',`      "cleric.align": ([names,manual]) => {
        if(id!=="cleric-helper" || !docked || !allowed("widgets")) throw Error("Party alignment unavailable");
        return call("plugin_companion_cleric_align",{names,manual:manual??null});
      },
      "cube.center": () => {
        if(id!=="hidden-cube-radar" || !docked) throw Error("Cube calibration unavailable");
        return call("plugin_companion_cube_center");
      },
      "cube.sample": ([roi,delayMs]) => {
        if(id!=="hidden-cube-radar" || !docked) throw Error("Cube sampling unavailable");
        return call("plugin_companion_cube_sample",{roi,delayMs:Math.max(0,Math.min(250,Number(delayMs)||0))});
      },
      "shop.sample": ([anchors]) => {
        if (id !== "black-cloud-cards" || !docked || !allowed("events:black-market")) throw Error("Shop sampling is unavailable");
        if(anchors!=null&&(!Array.isArray(anchors)||anchors.length!==10||anchors.some(p=>!Array.isArray(p)||p.length!==2||!p.every(Number.isInteger)||p[0]<30||p[0]>769||p[1]<45||p[1]>405)))throw Error("Invalid shop anchor request");
        return call("plugin_companion_shop_sample",{anchors:anchors??null});
      },
      "standby.photo": () => {`,'shop visibility bridge'));
prepared.set(sdkPath,replaceOnce(prepared.get(sdkPath),'    chooseStandbyPhoto: () => call("standby.photo", []),','    chooseStandbyPhoto: () => call("standby.photo", []),\n    sampleBlackCloudShop: anchors => call("shop.sample", [anchors??null]),\n    sampleCubeMinimap: (roi,delayMs=0) => call("cube.sample", [roi,delayMs]),\n    cubeMinimapCenter: () => call("cube.center", []),\n    clericAlign: (names,manual) => call("cleric.align", [names,manual??null]),','shop visibility SDK'));

// Build decoder indices with the loaded manifest and retain the existing permission/map checks.
plugins=prepared.get(pluginPath);
plugins=replaceOnce(plugins,"    decoders: Vec<Decoder>,\n    /// Installed from the signed catalog","    decoders: Vec<Decoder>,\n    decoder_index: std::collections::BTreeMap<[u8;2], Vec<usize>>,\n    /// Installed from the signed catalog","decoder opcode index");
plugins=replaceOnce(plugins,"    Ok(Loaded { manifest, dir: dir.to_path_buf(), decoders, reviewed: false })","    let mut decoder_index=std::collections::BTreeMap::<[u8;2],Vec<usize>>::new();\n    for (index,decoder) in decoders.iter().enumerate(){decoder_index.entry(decoder.opcode).or_default().push(index);}\n    Ok(Loaded { manifest, dir: dir.to_path_buf(), decoders, decoder_index, reviewed: false })","build index at load");
plugins=replaceOnce(plugins,"let off = self.off.read().unwrap_or_else(|p| p.into_inner()).clone();\n        let loaded = self.loaded.read()","let off = self.off.read().unwrap_or_else(|p| p.into_inner());\n        let loaded = self.loaded.read()","avoid per-frame disabled set clone");
plugins=replaceOnce(plugins,"            for d in plugin.decoders.iter().filter(|d| d.opcode == opcode) {","            let Some(indices)=plugin.decoder_index.get(&[opcode[0],opcode[1]]) else {continue};\n            for &index in indices {\n                let d=&plugin.decoders[index];","lookup matching decoders");
prepared.set(pluginPath,plugins);

plugins=prepared.get(pluginPath);
plugins=replaceOnce(plugins,'pub fn companion_probe_result() -> Value { companion_policy::probe_result() }','pub fn companion_probe_result(app: tauri::AppHandle) -> Value {\n    let mut result=companion_policy::probe_result();\n    result["queueDrops"]=serde_json::json!(DROPPED.load(Ordering::Relaxed));\n    if let Ok(host)=host(&app){let pending=host.pending.lock().unwrap_or_else(|p| p.into_inner());result["queueEvents"]=serde_json::json!(pending.len());result["queueBytes"]=serde_json::json!(pending.iter().map(|p|p.wire_bytes).sum::<usize>());}\n    result\n}','local queue counters');
prepared.set(pluginPath,plugins);

const layoutPath="src-tauri/src/layout.rs";
// Normalize Windows checkouts before later multi-line arrangement patches.
prepared.set(layoutPath,replaceOnce((prepared.get(layoutPath)||fs.readFileSync(path.join(upstream,layoutPath),"utf8")).replace(/\r\n/g,"\n"),'.title("A2Tools Layout")','.title("MrEz Overlay Arrangement")',layoutPath));
prepared.set("public/layout-bar.html",fs.readFileSync(path.join(root,"dashboard/layout-bar.html"),"utf8"));
prepared.set("public/src/js/layoutBar.js",fs.readFileSync(path.join(root,"dashboard/layout-bar.js"),"utf8"));
// The independent meter uses stated CP, not the inherited calculator's inferred power scalars.
// Keep the original behavior for non-Companion uses and expose only counts in diagnostics.
let premiumData=prepared.get(dataPath);
premiumData=replaceOnce(premiumData,'    pub fn enable_companion_mode(&self) {\n        self.inner.write().companion_mode = true;', '    pub fn enable_companion_mode(&self) {\n        let mut inner=self.inner.write();\n        inner.companion_mode=true;\n        inner.actor_power_scalars.clear();\n        inner.actor_power_scalars.shrink_to_fit();','release legacy power-scalar cache');
premiumData=replaceOnce(premiumData,'        let set = inner.actor_power_scalars.entry(actor_id).or_default();','        if inner.companion_mode {return;}\n        let set = inner.actor_power_scalars.entry(actor_id).or_default();','skip unused legacy power-scalar samples');
premiumData=replaceOnce(premiumData,'    pub fn get_power_scalars(&self) -> HashMap<i32, HashSet<i32>> {',`    // Count only; no names, character identifiers or packet data leave the engine.
    pub fn companion_cache_counts(&self)->serde_json::Value {
        let inner=self.inner.read();
        let (actors,skills,pending)=inner.companion_meter.as_ref().map(|m|m.resources()).unwrap_or_default();
        serde_json::json!({
            "meterActors":actors,"meterSkills":skills,"pendingDamage":pending,
            "objectives":inner.companion_objectives.len(),"abyssEvictions":inner.companion_abyss_evicted,
            "names":inner.nickname_storage.len(),
            "pendingNames":inner.pending_nicknames.len(),
            "authoritativeNames":inner.authoritative_name_ids.len(),
            "jobs":inner.actor_jobs.len(),
            "summons":inner.summon_storage.len(),
            "mobs":inner.mob_storage.len(),
            "maxHp":inner.mob_hp_data.len(),
            "currentHp":inner.mob_current_hp.len(),
            "powerActors":inner.actor_power_scalars.len(),
            "combatTargets":inner.target_combat.len(),
            "healActors":inner.heal_storage.len()
        })
    }

    pub fn get_power_scalars(&self) -> HashMap<i32, HashSet<i32>> {`,'local capture cache counts');
premiumData+=`
#[cfg(test)]
mod companion_premium_cache_tests {
    use super::*;
    #[test]
    fn companion_does_not_keep_unused_legacy_power_samples(){
        let storage=DataStorage::new();
        storage.note_power_scalar(1,100);
        assert_eq!(storage.get_power_scalars().len(),1);
        storage.enable_companion_mode();
        assert!(storage.get_power_scalars().is_empty());
        for id in 1..10000 {storage.note_power_scalar(id,100);}
        assert!(storage.get_power_scalars().is_empty());
        assert_eq!(storage.companion_cache_counts()["powerActors"].as_u64(),Some(0));
    }
}
`;
prepared.set(dataPath,premiumData);
plugins=prepared.get(pluginPath);
prepared.set(pluginPath,replaceOnce(plugins,'    result["queueDrops"]=serde_json::json!(DROPPED.load(Ordering::Relaxed));','    result["queueDrops"]=serde_json::json!(DROPPED.load(Ordering::Relaxed));\n    result["criticalQueueDrops"]=serde_json::json!(CRITICAL_DROPPED.load(Ordering::Relaxed));\n    if let Some(state)=app.try_state::<crate::app::AppState>(){result["cacheCounts"]=state.data_storage.companion_cache_counts();let (cooldowns,buffs)=companion_cooldowns::resources();result["cacheCounts"]["cooldowns"]=serde_json::json!(cooldowns);result["cacheCounts"]["buffs"]=serde_json::json!(buffs);}','diagnostic cache sizes'));
// Native position profiles, deliberately scoped to visible freely positioned widgets.
const profilePath="src-tauri/src/plugins/widgets.rs";
prepared.set(profilePath,prepared.get(profilePath)+"\n"+fs.readFileSync(path.join(root,"native/companion_layout_profiles.rs"),"utf8"));
mainApp=prepared.get(appKey);
prepared.set(appKey,replaceOnce(mainApp,'            crate::layout::layout_edit_start,','            crate::layout::layout_edit_start,\n            crate::plugins::widgets::companion_layout_snapshot,\n            crate::plugins::widgets::companion_layout_apply,\n            crate::plugins::widgets::companion_layout_recover,\n            crate::plugins::widgets::companion_overlay_status,','register scoped layout profile commands'));
// Count queue bytes once per event without allocating a serialized payload.
prepared.set("src-tauri/src/plugins/companion_dispatch.rs",fs.readFileSync(path.join(root,"native/companion_dispatch.rs"),"utf8"));
plugins=prepared.get(pluginPath);
plugins=replaceFunction(plugins,"static DROPPED: std::sync::atomic::AtomicU64", "/// Decoded events reach",
 "mod companion_dispatch;\nuse companion_dispatch::{DROPPED, CRITICAL_DROPPED, PendingQueue, wire_size};");
plugins=replaceOnce(plugins,"pending: Mutex<Vec<Pending>>","pending: Mutex<PendingQueue>","incremental queue accounting");
plugins=plugins.replaceAll("take_ready(&mut pending, Instant::now())","pending.drain_ready(Instant::now())");
plugins=replaceOnce(plugins,"take_ready(&mut host.pending.lock().unwrap_or_else(|p| p.into_inner()), Instant::now())","host.pending.lock().unwrap_or_else(|p| p.into_inner()).drain_ready(Instant::now())","drain accounted queue");
plugins=replaceOnce(plugins,"self.pending.lock().unwrap_or_else(|p| p.into_inner()).retain(|p| p.plugin != id)","self.pending.lock().unwrap_or_else(|p| p.into_inner()).remove_plugin(id)","release disabled plugin queue bytes");
plugins=plugins.replaceAll("serde_json::to_vec(&data).map(|v| v.len()).unwrap_or(usize::MAX)","wire_size(&data)");
plugins=replaceOnce(plugins,"companion_enqueue(&mut self.pending.lock().unwrap_or_else(|p| p.into_inner()), Pending {","self.pending.lock().unwrap_or_else(|p| p.into_inner()).enqueue(Pending {","account decoded events");
plugins=replaceOnce(plugins,"companion_enqueue(&mut pending, Pending {","pending.enqueue(Pending {","account permission events");
plugins=replaceOnce(plugins,"pending.iter().map(|p|p.wire_bytes).sum::<usize>()","pending.bytes()","report accounted bytes");
prepared.set(pluginPath,plugins);

// Restore the reviewed enable/visibility changes in one durable settings write.
const settingsPath="src-tauri/src/config/settings.rs";
let settingsSource=(prepared.get(settingsPath)||fs.readFileSync(path.join(upstream,settingsPath),"utf8")).replace(/\r\n/g,"\n");
// Generate initial native values from the dashboard reset definition. Existing files, including missing optional keys, retain their prior behavior.
const visibilitySource=fs.readFileSync(path.join(root,"dashboard/companion.js"),"utf8").match(/^const visibilityDefaults=(\{[^\n]+\});$/m);
if(!visibilitySource)throw Error("Visibility defaults definition missing");
const visibilityDefaults=JSON.parse(visibilitySource[1]);
const visibilityKeys={hideClosed:"dpsMeter.pluginsHideClosed",hideUnfocused:"dpsMeter.pluginsHideUnfocused",showInMenus:"dpsMeter.pluginsShowInMenus"};
const freshVisibility=Object.entries(visibilityKeys).map(([k,key])=>`            values.insert("${key}".into(), r#"${JSON.stringify(visibilityDefaults[k])}"#.into());`).join("\n");
settingsSource=replaceOnce(settingsSource,"        let missing = !file_path.exists();",`        let missing = !file_path.exists();\n        if missing && values.is_empty() {\n${freshVisibility}
            // A missing file alone is not evidence of a new player.
            if !app_data_dir.join("plugin-data").exists() && !app_data_dir.join("plugins").exists()
                && !file_path.with_extension("last-good.json").exists() {
                values.insert("companion.performance.daily".into(),"false".into());
                values.insert("companion.firstRun.v2".into(),"true".into());
                values.insert("dpsMeter.pluginsDisabled".into(), companion_all_disabled());
            }
        }`,"fresh install visibility defaults");
settingsSource=replaceOnce(settingsSource,'Ok(text) => serde_json::from_str(&text).unwrap_or_default(),\n                Err(_) => HashMap::new(),','Ok(text) => companion_read_settings(&file_path,&text),\n                Err(_) => companion_recover_settings(&file_path,None),','recover malformed settings');
settingsSource=replaceOnce(settingsSource,'match std::fs::read_to_string(&file_path) {\n                Ok(text) => companion_read_settings(&file_path,&text),\n                Err(_) => companion_recover_settings(&file_path,None),','match companion_bounded_settings_bytes(&file_path).and_then(|bytes|String::from_utf8(bytes).ok()) {\n                Some(text) => companion_read_settings(&file_path,&text),\n                None => companion_recover_settings(&file_path,None),','bound startup settings read');
settingsSource=replaceOnce(settingsSource,"        // Migrate from Kotlin app's settings.properties if our settings are empty",`        if !file_path.exists() && values.is_empty() && companion_profile_evidence(&app_data_dir,&file_path){
            values=companion_recover_settings(&file_path,None);
        }
        // Migrate from Kotlin app's settings.properties if our settings are empty`,"recover missing established profile before migration");
settingsSource=replaceOnce(settingsSource,'    file_path: PathBuf,','    file_path: PathBuf,\n    recovery_blocked: bool,','settings recovery guard');
settingsSource=replaceOnce(settingsSource,'        let s = Self {','        let recovery_blocked=values.get("companion.settingsRecovery.v1").is_some_and(|v|v=="blocked");\n        let s = Self {','initialize recovery guard');
settingsSource=replaceOnce(settingsSource,'                file_path,\n                saving:','                file_path,\n                recovery_blocked,\n                saving:','persist recovery guard');
settingsSource=replaceOnce(settingsSource,'        let generation = values.generation;','        let generation = values.generation;\n        if self.recovery_blocked {return (generation,Err(io::Error::other("Settings recovery is read-only; preserve the original file first.")));}','guard ordinary writes');
settingsSource=replaceOnce(settingsSource,'        let result = json.and_then(|json| {','        let result = json.and_then(|json| {\n            if json.len() as u64>COMPANION_SETTINGS_LIMIT{return Err(io::Error::other("Settings exceed the supported size limit."));}','keep settings writes within read limit');
settingsSource=replaceOnce(settingsSource,'    pub fn set(&self, key: &str, value: &str) -> bool {','    pub fn set(&self, key: &str, value: &str) -> bool {\n        if self.inner.recovery_blocked{return false;}','guard setter');
settingsSource=replaceOnce(settingsSource,'    pub fn remove(&self, key: &str) {','    pub fn remove(&self, key: &str) {\n        if self.inner.recovery_blocked{return;}','guard removal');
settingsSource=replaceOnce(settingsSource,'    pub fn clear(&self) {','    pub fn clear(&self) {\n        if self.inner.recovery_blocked{return;}','guard reset');
settingsSource=replaceOnce(settingsSource,'        let recovery_blocked=values.get("companion.settingsRecovery.v1")',`        if values.contains_key("companion.resetPending") {
            let defaults={
                let mut values:HashMap<String,String>=HashMap::new();
${freshVisibility}
                values.insert("dpsMeter.pluginsDisabled".into(),companion_all_disabled());
                values.insert("companion.firstRun.v2".into(),"true".into());
                values.insert("companion.performance.daily".into(),"false".into());
                values
            };
            if let Err(error)=companion_reset_on_boot(&file_path,&mut values,defaults){
                tracing::error!("Could not restore Companion defaults: {error}");
                values.insert("companion.resetFailed".into(),"true".into());
            }
            values.remove("companion.resetPending");
        }
        let recovery_blocked=values.get("companion.settingsRecovery.v1")`,'restore defaults before loading assistants');
prepared.set(settingsPath,settingsSource+"\n"+fs.readFileSync(path.join(root,"native/companion_settings.rs"),"utf8"));
prepared.set("src-tauri/src/plugins/companion_workspace.rs",fs.readFileSync(path.join(root,"native/companion_workspace.rs"),"utf8"));
plugins=prepared.get(pluginPath);
plugins=replaceOnce(plugins,"mod companion_policy;","mod companion_policy;\npub(crate) mod companion_workspace;","workspace restore module");
plugins=replaceFunction(plugins,"pub async fn plugin_set_enabled(app: tauri::AppHandle, id: String, enabled: bool) -> Result<PluginsView, String> {","/// Hide a plugin",`pub async fn plugin_set_enabled(app: tauri::AppHandle, id: String, enabled: bool) -> Result<PluginsView, String> {
    if !companion_workspace::known(&id) { return Err("unknown assistant".into()); }
    tauri::async_runtime::spawn_blocking(move || {
        let _mutation = companion_workspace::mutation()?;
        let host=host(&app)?;
        let state=app.try_state::<AppState>().ok_or("Engine is not ready.")?;
        let mut ids=disabled(&app);
        ids.retain(|x|x!=&id);
        if !enabled {ids.push(id.clone());}
        let value=serde_json::to_string(&ids).map_err(|e|e.to_string())?;
        state.settings.set_batch_durable(&[(DISABLED_KEY,value)])
            .map_err(|e|format!("Could not save assistant state. Previous settings retained. {e}"))?;
        host.set_off(&app,&id,!enabled);
        apply_companion_enabled(&app,&id,enabled);
        crate::app::sync_plugin_hotkeys(&app);
        sync_game_hiding(&app);
        crate::game_menus::apply(&app);
        Ok(view(&app,&host))
    }).await.map_err(|e|e.to_string())?
}

fn apply_companion_enabled(app: &tauri::AppHandle, id: &str, enabled: bool) {
    if let Some(state)=app.try_state::<AppState>() {
        if id=="dps-meter" {state.data_storage.set_companion_meter(enabled);}
        if id=="objective-tracker" {state.data_storage.set_companion_objectives_enabled(enabled);}
        if id=="cleric-helper" && !enabled {state.data_storage.companion_cleric_disable();}
    }
    if !enabled {
        widgets::close_all(app,id);
        if id=="performance-monitor" {companion_performance::flush(app);}
    }
}

`,"workspace enable effects");
plugins=replaceOnce(plugins,"pub fn plugin_set_hide(app: tauri::AppHandle, id: String, when: String, hide: bool) -> Result<PluginsView, String> {","pub fn plugin_set_hide(app: tauri::AppHandle, id: String, when: String, hide: bool) -> Result<PluginsView, String> {\n    let _mutation = companion_workspace::mutation()?;","serialize workspace visibility updates");
plugins=replaceOnce(plugins,'    state.settings.set(key, &serde_json::to_string(&ids).unwrap_or_default());\n    sync_game_hiding(&app);','    let value = serde_json::to_string(&ids).map_err(|e| e.to_string())?;\n    state.settings.set_batch_durable(&[(key,value)]).map_err(|e| format!("Could not save visibility. Previous settings retained. {e}"))?;\n    sync_game_hiding(&app);\n    crate::game_menus::apply(&app);',"durable visibility switch");
prepared.set(pluginPath,plugins);
mainApp=prepared.get(appKey);
prepared.set(appKey,replaceOnce(mainApp,"            crate::plugins::widgets::companion_layout_snapshot,","            crate::plugins::widgets::companion_layout_snapshot,\n            crate::plugins::companion_workspace::companion_workspace_restore,\n            crate::plugins::companion_workspace::companion_workspace_export,\n            crate::plugins::companion_workspace::companion_launch_at_login,\n            crate::plugins::companion_workspace::companion_reset_defaults,","register transactional restore"));
// Distinguish an absent fight file from an unreadable one during journal recovery.
plugins=prepared.get(pluginPath);
plugins=replaceOnce(plugins,`    Ok(std::fs::read_to_string(data_file(&app, &id, &key)?).ok())`,`    let file=data_file(&app,&id,&key)?;
    match std::fs::read_to_string(file) {
        Ok(value) => Ok(Some(value)),
        Err(error) if error.kind()==std::io::ErrorKind::NotFound || id!="dps-meter" => Ok(None),
        Err(error) => Err(format!("Could not read encounter storage: {error}")),
    }`,"fight history read failures");
prepared.set(pluginPath,plugins);
// Bound the inherited entity store where Companion's combat meter is paused.
premiumData=prepared.get(dataPath);
premiumData=replaceOnce(premiumData,"    companion_mode: bool,","    companion_mode: bool,\n    companion_abyss_seen: HashMap<i32,u64>,\n    companion_abyss_order: u64,\n    companion_abyss_evicted: u64,","Abyss cache counters");
premiumData=replaceOnce(premiumData,"                companion_mode: false,","                companion_mode: false,\n                companion_abyss_seen: HashMap::new(),\n                companion_abyss_order: 0,\n                companion_abyss_evicted: 0,","initialize Abyss cache counters");
premiumData=replaceOnce(premiumData,"        let target_id = pdp.target_id();\n\n        // Not damage:","        let target_id = pdp.target_id();\n        let companion_skip_abyss_damage=if companion_in_abyss(&inner) {\n            if inner.companion_objectives_enabled&&inner.local_player_id==Some(i64::from(actor_id))&&!pdp.is_dot()&&pdp.total_damage()>0&&inner.mob_storage.get(&target_id).is_some_and(|&npc|inner.current_map_id.is_some_and(|map|companion_objective_allowed(map,npc))) {inner.companion_objective_focus=Some((target_id,now_ms()));}\n            let resolved=summon_resolver::resolve(actor_id,&inner.summon_storage);\n            let own=inner.local_player_id==Some(i64::from(resolved));\n            let party=companion_member(&inner,resolved).is_some()&&!own;\n            let known=inner.known_player_ids.contains(&resolved)&&inner.nickname_storage.contains_key(&resolved);\n            let boss=inner.boss_entity_ids.contains(&target_id);\n            let incoming=inner.mob_storage.contains_key(&actor_id)&&!inner.summon_storage.contains_key(&actor_id)&&(1_000_000..=9_999_999).contains(&skill_code)&&(inner.local_player_id==Some(i64::from(target_id))||in_party(&inner,target_id));\n            let link=owner_link(skill_code,actor_id,target_id).is_some();\n            let skip=inner.companion_meter.is_none()||!inner.companion_meter_policy.abyss||(!incoming&&!link&&(!inner.mob_storage.contains_key(&target_id)||!inner.companion_meter_policy.eligible(inner.current_map_id,false,boss)||!(inner.companion_meter_policy.actor(own,party,known,false)||inner.companion_meter_policy.scope>=1&&inner.known_player_ids.contains(&resolved)&&!inner.nickname_storage.contains_key(&resolved))));\n            // Keep personal PvP hit evidence and summon identity even when PvE is filtered.\n            let target_owner=summon_resolver::resolve(target_id,&inner.summon_storage);\n            let personal=own&&!inner.mob_storage.contains_key(&target_owner)||inner.local_player_id==Some(i64::from(target_owner))&&!inner.mob_storage.contains_key(&resolved);\n            if skip&&!link&&!personal{return;}\n            skip\n        }else{false};\n\n        // Not damage:","skip unused Abyss damage aggregation");
premiumData=replaceOnce(premiumData,"        // Party healing: player-on-player damage is actually healing/buffs","        // Personal PvP evidence above is independent of the PvE meter policy.\n        if companion_skip_abyss_damage{return;}\n\n        // Party healing: player-on-player damage is actually healing/buffs","stop excluded Abyss packets after personal KDA evidence");
premiumData=replaceOnce(premiumData,"        let from = inner.current_map_id.replace(map_id);","        let from = inner.current_map_id.replace(map_id);\n        update_abyss_scope(&mut inner,from);\n        if inner.companion_mode{self.stagger.lock().clear();}","Abyss cache map lifecycle");
const abyssWrites=[
 ["        let before = inner.mob_storage.insert(mid, code);","mid"],
 ["            inner.mob_hp_data.insert(mid, hp);","mid"],
 ["        inner.mob_current_hp.insert(id, hp);","id"],
 ["        let first_death = inner.dead_entity_ids.insert(entity_id);","entity_id"],
 ["        inner.hp_from_max.remove(&entity_id);\n        let before = inner.last_hp","entity_id"],
 ["            inner.hp_max.insert(tail.entity, hp);","tail.entity"],
 ["        inner.pending_nicknames.insert(uid, nickname.to_string());","uid"]
];
for(const [anchor,id] of abyssWrites){
 const indent=anchor.match(/^ +/)[0];
 premiumData=replaceOnce(premiumData,anchor,indent+"note_abyss_entity(&mut inner,"+id+");\n"+anchor,"track Abyss entity "+anchor.trim());
}
premiumData=replaceOnce(premiumData,"    let existing = inner.nickname_storage.get(&uid);","    note_abyss_entity(inner,uid);\n    let existing = inner.nickname_storage.get(&uid);","track Abyss identity names");
premiumData=replaceOnce(premiumData,"    inner.confirmed_summon_ids.insert(summon);\n    inner.known_player_ids.remove(&summon);","    note_abyss_entity(inner,summon);\n    inner.confirmed_summon_ids.insert(summon);\n    inner.known_player_ids.remove(&summon);","track Abyss summon links");
premiumData=replaceOnce(premiumData,"        inner.summon_spawn_ids.insert(id);","        note_abyss_entity(&mut inner,id);\n        inner.summon_spawn_ids.insert(id);","track Abyss summons");
premiumData=replaceOnce(premiumData,'            "powerActors":inner.actor_power_scalars.len(),','            "powerActors":inner.actor_power_scalars.len(),\n            "abyssEntities":inner.companion_abyss_seen.len(),\n            "abyssEvictions":inner.companion_abyss_evicted,','Abyss diagnostics');
premiumData+="\n"+fs.readFileSync(path.join(root,"native/companion_abyss.rs"),"utf8");
prepared.set(dataPath,premiumData);
// Widget calls are time-bounded. Recreate only a bundled assistant's own
// simple overlay when its renderer fails to acknowledge two deliveries.
let preparedWidgets=prepared.get(profilePath);
preparedWidgets=replaceOnce(preparedWidgets,'    if all_widgets(&app, &id).len() >= MAX_WIDGETS {','    let widget_limit=if id=="heal-alert"{19}else{MAX_WIDGETS};\n    if all_widgets(&app, &id).len() >= widget_limit {','Combat Tracker overlay capacity');
preparedWidgets=replaceOnce(preparedWidgets,'return Err(format!("at most {MAX_WIDGETS} widgets"));','return Err(format!("at most {widget_limit} widgets"));','tracker-specific widget limit');
const widgetRecover=`
#[tauri::command]
pub(crate) async fn plugin_widget_recover(app: tauri::AppHandle, window: tauri::WebviewWindow, plugin: Option<String>, name: String) -> Result<(), String> {
    let id=window_plugin(&window, plugin.as_deref())?;
    require(&app,&id,"widgets")?;
    if !matches!((id.as_str(),name.as_str()),
        ("dps-meter","meter"|"player-details") | ("heal-alert","cooldowns"|"buffs"|"combos"|"combo-1"|"combo-2"|"combo-3"|"combo-4"|"combo-5"|"combo-6"|"combo-7"|"combo-8"|"combo-9"|"combo-10"|"combo-11"|"combo-12"|"combo-13"|"combo-14"|"combo-15"|"combo-16") |
        ("performance-monitor","performance") | ("event-timers","event-timers")) {
        return Err("This overlay does not support renderer recovery.".into());
    }
    let widget_label=label(&id,&name);
    if let Some(widget)=app.get_webview_window(&widget_label) {
        widget.destroy().map_err(|err|err.to_string())?;
    }
    Ok(())
}

`;
prepared.set(profilePath,replaceOnce(preparedWidgets,'/// Hand widget `name` data from its plugin:',widgetRecover+'/// Hand widget `name` data from its plugin:',"register recovery implementation"));
mainApp=prepared.get(appKey);
prepared.set(appKey,replaceOnce(mainApp,"            crate::plugins::widgets::plugin_widget_send,","            crate::plugins::widgets::plugin_widget_send,\n            crate::plugins::widgets::plugin_widget_recover,","register overlay recovery"));
frame=prepared.get(framePath);
prepared.set(framePath,replaceOnce(frame,'      "widgets.send": ([name, data]) => {',`      "widgets.recover": ([name]) => {
        if (!docked || !allowed("widgets")) throw Error("Overlay recovery is unavailable");
        return call("plugin_widget_recover", {name});
      },
      "widgets.send": ([name, data]) => {`,"overlay recovery bridge"));
// The explicit local replay export uses an anchor download. Keep all other
// assistant frames on the original sandbox restrictions.
prepared.set(framePath,replaceOnce(prepared.get(framePath),'frame.setAttribute("sandbox", "allow-scripts");','frame.setAttribute("sandbox", id==="hidden-cube-radar"?"allow-scripts allow-downloads":"allow-scripts");',"allow explicit cube replay download"));
let cappedSdk=prepared.get(sdkPath);
cappedSdk=replaceOnce(cappedSdk,'      pending.set(id, { resolve, reject });',`      if (pending.size>=128) {reject(new Error("Too many assistant requests are outstanding"));return;}
      const timeout=name.startsWith("widgets.")||name.startsWith("widget.")||name==="alive";
      const deadline=timeout?setTimeout(()=>{
        if(pending.delete(id))reject(new Error("Overlay command timed out"));
      },6000):null;
      pending.set(id, { resolve, reject, deadline });`,"bound pending assistant IPC");
cappedSdk=replaceOnce(cappedSdk,'      const { resolve, reject } = pending.get(msg.id);','      const { resolve, reject, deadline } = pending.get(msg.id);\n      clearTimeout(deadline);',"clear assistant IPC deadline");
cappedSdk=replaceOnce(cappedSdk,'    widgets: Object.freeze({','    widgets: Object.freeze({\n      recover: name => call("widgets.recover",[name]),',"overlay recovery SDK");
prepared.set(sdkPath,cappedSdk);
// Share the existing WinVerifyTrust implementation with the Windows updater.
const pcapWindows="src-tauri/src/platform/win32/pcap.rs";
const windowsCapture=prepared.get(pcapWindows)||fs.readFileSync(path.join(upstream,pcapWindows),"utf8");
prepared.set(pcapWindows,replaceOnce(windowsCapture,"fn authenticode_signer(","pub(crate) fn authenticode_signer(","share Windows publisher verification"));
// Daily history is independent of live ping and FPS sampling.
mainApp=prepared.get(appKey);
prepared.set(appKey,replaceOnce(mainApp,"            crate::plugins::companion_performance::plugin_companion_performance_fps,","            crate::plugins::companion_performance::plugin_companion_performance_fps,\n            crate::plugins::companion_performance::plugin_companion_performance_daily,","register daily statistics preference"));
frame=prepared.get(framePath);
prepared.set(framePath,replaceOnce(frame,'      "performance.fps": ([enabled]) => {',`      "performance.daily": ([enabled]) => {
        if (id!=="performance-monitor" || !docked) throw Error("Only Performance can change daily statistics");
        return call("plugin_companion_performance_daily",{enabled:enabled===true});
      },
      "performance.fps": ([enabled]) => {`,"daily statistics bridge"));
cappedSdk=prepared.get(sdkPath);
prepared.set(sdkPath,replaceOnce(cappedSdk,'    performanceFps: on => call("performance.fps", [on === true]),','    performanceFps: on => call("performance.fps", [on === true]),\n    performanceDaily: on => call("performance.daily", [on === true]),',"daily statistics SDK"));
// The startup worker and setup thread must not race to register global hotkeys.
// CI readiness uses explicit files rather than the lossy debug tracing layer.
mainApp=prepared.get(appKey);
const hotkeySetup='            app.manage(Hotkeys {\n                manager: platform::hotkeys::HotkeyManager::new(),\n                status: Arc::new(Mutex::new(HashMap::new())),\n                plugin_keys: Mutex::new(Vec::new()),\n            });';
mainApp=replaceOnce(mainApp,hotkeySetup+'\n            apply_global_hotkeys(app.handle());','', 'remove concurrent startup hotkey registration');
mainApp=replaceOnce(mainApp,'            app.manage(std::sync::Arc::clone(&plugin_host));','            app.manage(std::sync::Arc::clone(&plugin_host));\n'+hotkeySetup,'manage hotkeys before assistant worker');
mainApp=replaceOnce(mainApp,'                    host.reload(&handle);','                    host.reload(&handle);\n                    apply_global_hotkeys(&handle);\n                    companion_startup_check(&handle, "host");','signal completed host initialization');
mainApp=replaceOnce(mainApp,'/// Shown when the frontend of a tool window has painted.',`// Runner-only, one-shot startup evidence. Normal launches never write these files.
pub(crate) fn companion_startup_check(app: &tauri::AppHandle, stage: &str) {
    if std::env::var("GITHUB_ACTIONS").as_deref() != Ok("true")
        || std::env::var("COMPANION_STARTUP_CHECK").as_deref() != Ok("1") { return; }
    if !matches!(stage, "host" | "workspace") { return; }
    if let Some(state) = app.try_state::<AppState>() {
        let path = state.app_data_dir.join(format!("startup-check-{stage}.ready"));
        if !path.is_file() {
            if let Err(error) = std::fs::write(path, stage) {
                tracing::warn!("Companion startup check: {error}");
            }
        }
    }
}

/// Shown when the frontend of a tool window has painted.`,'runner startup readiness writer');
prepared.set(appKey,mainApp);
plugins=prepared.get(pluginPath);
plugins=replaceOnce(plugins,'pub fn plugin_list(app: tauri::AppHandle) -> Result<PluginsView, String> {\n    Ok(view(&app, &*host(&app)?))\n}',`pub fn plugin_list(app: tauri::AppHandle, window: tauri::WebviewWindow) -> Result<PluginsView, String> {
    let result = view(&app, &*host(&app)?);
    if std::env::var("COMPANION_STARTUP_CHECK").as_deref() == Ok("1")
        && window.label() == "settings" && window.is_visible().unwrap_or(false)
        && ["boss-telegraph", "heal-alert", "objective-tracker", "black-cloud-cards",
            "hidden-cube-radar", "event-timers", "performance-monitor", "dps-meter"]
            .iter().all(|id| result.plugins.iter().any(|p| p.id == *id && p.error.is_none())) {
        crate::app::companion_startup_check(&app, "workspace");
    }
    Ok(result)
}`,'verify real settings IPC and loaded assistants');
prepared.set(pluginPath,plugins);
// Native map-load events include same-map teleports when the decoder observes them.
let telemetryData=prepared.get(dataPath);
telemetryData=replaceOnce(telemetryData,"        let from = inner.current_map_id.replace(map_id);","        let from = inner.current_map_id.replace(map_id);\n        if inner.companion_mode { crate::plugins::companion_performance::mark_map_transition(now_ms()); }","mark native map transition for performance samples");
prepared.set(dataPath,telemetryData);

// TCP reassembly already deduplicates sequence ranges; enforce the accumulator
// cap before extending and resynchronize after reset instead of parsing a tail.
const accPath="src-tauri/src/capture/packet_accumulator.rs",assemblerPath="src-tauri/src/capture/stream_assembler.rs";
let acc=prepared.get(accPath)||fs.readFileSync(path.join(upstream,accPath),"utf8").replace(/\r\n/g,"\n");
acc=replaceOnce(acc,`    pub fn append(&mut self, data: &[u8]) {
        if self.buffer.len() > MAX_BUFFER_SIZE {
            tracing::error!("PacketAccumulator buffer exceeded limit, resetting");
            self.buffer.clear();
        }
        self.buffer.extend_from_slice(data);
    }`,`    pub fn append(&mut self, data: &[u8]) -> bool {
        let reset=self.buffer.len().saturating_add(data.len())>MAX_BUFFER_SIZE;
        if reset {
            tracing::warn!("PacketAccumulator buffer exceeded limit, resetting");
            self.buffer.clear();
        }
        if data.len()>MAX_BUFFER_SIZE {
            self.buffer.extend_from_slice(&data[data.len()-MAX_BUFFER_SIZE..]);
        } else {self.buffer.extend_from_slice(data);}
        reset
    }`,"strict TCP accumulator bound");
acc+=`\n#[cfg(test)]\n#[test]\nfn companion_policy_accumulator_hard_bound(){let mut a=PacketAccumulator::new();assert!(!a.append(&vec![0;MAX_BUFFER_SIZE-1]));assert!(a.append(&[0;8]));assert_eq!(a.size(),8);assert!(a.append(&vec![0;MAX_BUFFER_SIZE+1]));assert_eq!(a.size(),MAX_BUFFER_SIZE);}\n`;
prepared.set(accPath,acc);
let assembler=prepared.get(assemblerPath)||fs.readFileSync(path.join(upstream,assemblerPath),"utf8").replace(/\r\n/g,"\n");
assembler=replaceOnce(assembler,"        self.accumulator.append(data);","        if self.accumulator.append(data){self.after_gap=true;}","reassemble after buffer reset");
assembler=replaceOnce(assembler,"            let snapshot = self.accumulator.snapshot().to_vec();\n            let consumed = processor.consume_stream(&snapshot);","            let consumed = processor.consume_stream(self.accumulator.snapshot());","avoid cloning the full TCP buffer");
prepared.set(assemblerPath,assembler);
let combatData=prepared.get(dataPath);
combatData=replaceOnce(combatData,"        self.loot_rolls.lock().push(crate::capture::loot_rolls::LootRollEvent { at, roll });","        if self.inner.read().companion_mode {crate::game_menus::note_loot_vote(&roll,at);}\n        self.loot_rolls.lock().push(crate::capture::loot_rolls::LootRollEvent { at, roll });","bounded Companion loot vote context");
combatData=replaceOnce(combatData,`            if attacker == me && target_id != me && !in_party(&inner, target) {
                self.kda.lock().note_my_hit(target, pdp.timestamp());
            }`,`            // Companion only credits observed hostile damage, not nearby heals/buffs.
            // The direct-hit flags are the same evidence used by Combat Pulse.
            let hostile_hit = target_id == target && target != me
                && inner.known_player_ids.contains(&target)
                && inner.authoritative_name_ids.contains(&target)
                && pdp.total_damage() > 0
                && [SpecialDamage::Back, SpecialDamage::Frontal, SpecialDamage::ShieldBlock,
                    SpecialDamage::Parry, SpecialDamage::PerfectBlock]
                    .iter().any(|flag| pdp.specials().contains(flag));
            if attacker == me && target_id != me && !in_party(&inner, target)
                && (!inner.companion_mode || hostile_hit) {
                self.kda.lock().note_my_hit(target, pdp.timestamp());
            }`,'require hostile PvP assist evidence');
combatData=replaceOnce(combatData,`            let ally_killer = in_party(&inner, killer)
                || crate::combat::kda::killer_on_your_side(own_server, killer_server, server, pairing.as_deref());`,`            let ally_killer = (in_party(&inner, killer)
                || crate::combat::kda::killer_on_your_side(own_server, killer_server, server, pairing.as_deref()))
                && (!inner.companion_mode || !in_party(&inner, victim));`,'exclude party victims from assists');
combatData=replaceOnce(combatData,"            self.capture_incoming(&inner, &pdp, false);\n            if inner.known_player_ids.contains(&resolved_target) {","            self.capture_incoming(&inner, &pdp, false);\n            if inner.companion_mode {let local_raid=inner.local_player_id==Some(i64::from(resolved_target))&&pdp.total_damage()>0;let npc=inner.mob_storage.get(&actor_id).copied().unwrap_or(0);let raid=local_raid&&inner.current_map_id.is_some_and(|map|companion_meter::ludra_boss(map,npc));if let Some(m)=inner.companion_meter.as_mut(){if raid{m.note_ludra_local_incoming(actor_id,npc,pdp.timestamp());}m.incoming_skill(actor_id,resolved_target,i64::from(pdp.total_damage()),pdp.timestamp(),skill_code);}return;}\n            if inner.known_player_ids.contains(&resolved_target) {","observed NPC damage taken without legacy allocation");
// Keep the inherited own-hit notification and name binding, but skip duplicate
// legacy damage aggregation for Abyss: the bounded Companion meter owns it.
combatData=replaceOnce(combatData,"        apply_damage(&mut inner, &pdp);\n        self.notify_hit(&pdp);","        if !companion_in_abyss(&inner){apply_damage(&mut inner, &pdp);}\n        self.notify_hit(&pdp);","avoid duplicate Abyss damage aggregation");
combatData=replaceOnce(combatData,"    inner.summon_storage.insert(summon, owner);\n    purge_friendly_damage(inner, summon);","    inner.summon_storage.insert(summon, owner);\n    if let Some(m)=inner.companion_meter.as_mut(){m.discard_unresolved_actor(summon);}\n    purge_friendly_damage(inner, summon);","discard uncertain pre-owner hits rather than guess attribution");
combatData += "\n#[cfg(test)]\n#[test]\nfn companion_extended_native_capture_scope(){\n    let s=DataStorage::new();s.enable_companion_mode();s.set_companion_meter(true);\n    s.set_local_player_id(Some(101));s.append_nickname_authoritative(101,\"Own test\");\n    s.append_nickname_authoritative(102,\"Nearby test\");\n    let hit=|actor,target,at,amount|{let mut p=ParsedDamagePacket::new();p.set_actor_id(actor);p.set_target_id(target);p.set_skill_code(17010000);p.set_damage(amount);p.set_timestamp(at);p};\n    s.note_map_load(100001);s.append_mob(901,2600068);s.register_boss(901);\n    s.append_damage(hit(101,901,1000,100));assert!(s.companion_meter_snapshot().is_none());\n    s.set_companion_meter_policy(&serde_json::json!({\"world\":true,\"scope\":\"self\"}));\n    s.append_damage(hit(101,901,2000,100));s.append_damage(hit(102,901,2100,200));\n    let v=s.companion_meter_snapshot().unwrap();assert_eq!(v[\"total\"],100);assert_eq!(v[\"rows\"].as_array().unwrap().len(),1);\n    s.set_companion_meter_policy(&serde_json::json!({\"world\":true,\"scope\":\"nearby\",\"targets\":\"all\"}));\n    s.append_damage(hit(101,901,3000,100));s.append_damage(hit(102,901,3100,200));\n    let v=s.companion_meter_snapshot().unwrap();assert_eq!(v[\"total\"],300);assert_eq!(v[\"observedOnly\"],true);\n    s.note_map_load(20);s.append_mob(902,2600068);s.register_boss(902);\n    s.append_damage(hit(101,902,4000,100));assert!(s.companion_meter_snapshot().is_none());\n    s.set_companion_meter_policy(&serde_json::json!({\"abyss\":true,\"scope\":\"nearby\"}));\n    s.append_damage(hit(101,902,5000,100));s.append_damage(hit(102,902,5100,200));\n    let v=s.companion_meter_snapshot().unwrap();assert_eq!(v[\"total\"],300);assert_eq!(v[\"rows\"].as_array().unwrap().len(),2);\n    s.set_companion_meter(false);assert!(s.companion_meter_snapshot().is_none());\n}\n";
combatData += "\n#[cfg(test)]\n#[test]\nfn companion_dummy_decoded_scope(){\n let s=DataStorage::new();s.enable_companion_mode();s.set_companion_meter(true);s.set_local_player_id(Some(101));s.note_map_load(100001);\n s.append_nickname_authoritative(101,\"Own test\");s.append_nickname_authoritative(102,\"Nearby test\");s.append_mob(901,2600068);\n {let mut inner=s.inner.write();inner.training_dummy_ids.insert(901);}\n let hit=|actor,at,amount|{let mut p=ParsedDamagePacket::new();p.set_actor_id(actor);p.set_target_id(901);p.set_skill_code(17010000);p.set_damage(amount);p.set_timestamp(at);p};\n s.set_companion_meter_policy(&serde_json::json!({\"scope\":\"self\",\"targets\":\"all\",\"dummy\":true}));\n s.append_damage(hit(102,1000,200));assert!(s.companion_meter_snapshot().is_none());\n s.append_damage(hit(101,1100,100));assert_eq!(s.companion_meter_snapshot().unwrap()[\"total\"],100);\n s.set_companion_meter_policy(&serde_json::json!({\"scope\":\"nearby\",\"targets\":\"all\",\"dummy\":true}));\n s.append_damage(hit(102,2000,200));s.append_damage(hit(101,2100,100));let v=s.companion_meter_snapshot().unwrap();assert_eq!(v[\"total\"],300);assert_eq!(v[\"rows\"].as_array().unwrap().len(),2);\n s.set_companion_meter_policy(&serde_json::json!({\"scope\":\"nearby\",\"targets\":\"all\",\"dummy\":false}));\n s.append_damage(hit(102,3000,200));assert!(s.companion_meter_snapshot().is_none());\n}\n";
combatData += '\n'+fs.readFileSync(path.join(root,'native/companion_dummy_tests.rs'),'utf8');
combatData += "\n#[cfg(test)]\n#[test]\nfn companion_boss_stagger_snapshot(){\n let s=DataStorage::new();s.enable_companion_mode();s.set_companion_meter(true);s.set_local_player_id(Some(101));s.append_nickname_authoritative(101,\"Own test\");s.note_map_load(600002);s.append_mob(901,2600068);s.register_boss(901);\n let mut p=ParsedDamagePacket::new();p.set_actor_id(101);p.set_target_id(901);p.set_skill_code(17010000);p.set_damage(100);p.set_timestamp(1000);s.append_damage(p);\n assert!(s.companion_meter_snapshot().unwrap()[\"staggerPercent\"].is_null());\n s.note_stagger_spawn(901,100,75);assert_eq!(s.companion_meter_snapshot().unwrap()[\"staggerPercent\"],25.0);\n s.note_stagger_gauge(901,100,20,2);assert_eq!(s.companion_stream_snapshot().unwrap()[\"staggerPercent\"],80.0);\n s.note_stagger_break(901);assert_eq!(s.companion_meter_snapshot().unwrap()[\"staggerPercent\"],100.0);\n s.note_map_load(600003);assert!(s.stagger_pct(901).is_none());\n}\n";
combatData += "\n#[cfg(test)]\n#[test]\nfn companion_pvp_hits_independent_of_pve_policy(){\n let s=DataStorage::new();s.enable_companion_mode();s.set_companion_meter(true);s.set_local_player_id(Some(101));s.note_map_load(20);\n s.append_nickname_authoritative(101,\"Own test\");s.append_nickname_authoritative(102,\"Enemy test\");\n let mut at=1000i64;\n for abyss in [false,true]{for scope in [\"self\",\"party\",\"nearby\"]{for targets in [\"boss\",\"current\",\"all\"]{\n  s.set_companion_meter_policy(&serde_json::json!({\"abyss\":abyss,\"scope\":scope,\"targets\":targets}));\n  at+=100;let mut p=ParsedDamagePacket::new();p.set_actor_id(101);p.set_target_id(102);p.set_skill_code(17010000);p.set_damage(100);p.set_specials(vec![SpecialDamage::Frontal]);p.set_timestamp(at);s.append_damage(p);\n  assert_eq!(s.kda.lock().hit_age(102,at),Some(0));assert!(s.companion_meter_snapshot().is_none());\n }}}\n}\n";
combatData += "\n#[cfg(test)]\n#[test]\nfn companion_pvp_assists_require_hostile_damage() {\n    let s=DataStorage::new();\n    s.enable_companion_mode(); s.set_local_player_id(Some(101)); s.note_map_load(20);\n    s.note_self_server(1304);\n    for (id,name) in [(101,\"Self\"),(102,\"Enemy\"),(103,\"Nearby ally\"),(104,\"Other enemy\"),(105,\"Zero damage\"),(106,\"Own kill\")] {\n        s.append_nickname_authoritative(id,name);\n    }\n    for name in [\"Enemy\",\"Other enemy\",\"Zero damage\",\"Own kill\"] { s.note_player_server(name,2303); }\n    s.note_player_server(\"Nearby ally\",1304);\n    let hit=|actor,target,amount,attack,at|{\n        let mut p=ParsedDamagePacket::new();\n        p.set_actor_id(actor);p.set_target_id(target);p.set_skill_code(17010000);\n        p.set_damage(amount);p.set_timestamp(at);\n        if attack {p.set_specials(vec![SpecialDamage::Frontal]);}\n        s.append_damage(p);\n    };\n    hit(101,103,500,false,1000); // a nearby non-party heal/buff\n    hit(101,104,100,false,1000); // no hostile evidence\n    hit(101,105,0,true,1000);\n    hit(101,999,100,true,1000); // unidentified target\n    hit(102,104,100,true,1000); // someone else's damage\n    for id in [103,104,105,999] {assert_eq!(s.kda.lock().hit_age(id,1100),None);}\n    assert_eq!(s.note_player_killed(104,201,1304,1200),None);\n    assert_eq!(s.note_player_killed(105,201,1304,1200),None);\n    hit(101,102,100,true,1300);\n    hit(101,102,100,true,1400);\n    assert_eq!(s.note_player_killed(102,201,1304,1500),Some(KdaKind::Assist));\n    assert_eq!(s.note_player_killed(102,201,1304,1501),None);\n    assert_eq!(s.note_player_killed(106,101,1304,1600),Some(KdaKind::Kill));\n    s.kda.lock().died(1700);\n    let (_,events)=s.kda_since(0).unwrap();\n    assert_eq!(events.iter().filter(|e|e.kind==KdaKind::Assist).count(),1);\n    assert_eq!(events.iter().filter(|e|e.kind==KdaKind::Kill).count(),1);\n    assert_eq!(events.iter().filter(|e|e.kind==KdaKind::Death).count(),1);\n}\n";
combatData += "\n#[cfg(test)]\n#[test]\nfn companion_effectiveness_decoded_packet_pipeline(){\n let s=DataStorage::new();s.enable_companion_mode();s.set_companion_meter(true);s.set_local_player_id(Some(101));s.append_nickname_authoritative(101,\"Own test\");s.note_map_load(600002);s.append_mob(901,2600068);s.register_boss(901);\n let mut p=ParsedDamagePacket::new();p.set_actor_id(101);p.set_target_id(901);p.set_skill_code(17010000);p.set_damage(100);p.set_timestamp(1000);p.set_multi_hit_count(2);p.set_multi_hit_damage(40);p.set_specials(vec![SpecialDamage::Critical,SpecialDamage::Double,SpecialDamage::Back]);\n s.append_damage(p);\n let v=s.companion_meter_snapshot().unwrap();assert_eq!(v[\"total\"],140);assert_eq!(v[\"rows\"][0][\"effectsV1\"],serde_json::json!([1,1,1,1,0,1,0,1,0,0,0,100,40,0,100,0,0]));\n}\n";
prepared.set(dataPath,combatData);

const summonPath="src-tauri/src/entity/summon_resolver.rs";
let summon=prepared.get(summonPath)||fs.readFileSync(path.join(upstream,summonPath),"utf8").replace(/\r\n/g,"\n");
summon=replaceOnce(summon,`    let mut visited = std::collections::HashSet::new();
    let mut hops = 0;
    while hops < 16 && visited.insert(resolved) {
        match summon_data.get(&resolved) {
            Some(&parent) if parent > 0 => {
                resolved = parent;
                hops += 1;
            }
            _ => break,
        }
    }`,`    let mut visited = [0i32;16];
    let mut hops = 0;
    while hops < visited.len() && !visited[..hops].contains(&resolved) {
        visited[hops]=resolved;
        match summon_data.get(&resolved) {
            Some(&parent) if parent > 0 => {
                resolved = parent;
                hops += 1;
            }
            _ => break,
        }
    }`,"allocation-free bounded summon resolution");
summon+=`\n#[cfg(test)] #[test] fn companion_policy_summon_chain(){let m=HashMap::from([(1,2),(2,3),(4,5),(5,4)]);assert_eq!(resolve(1,&m),3);assert_eq!(resolve(4,&m),4);assert_eq!(resolve(9,&m),9);let mut remapped=m.clone();remapped.insert(2,7);assert_eq!(resolve(1,&remapped),7);remapped.remove(&1);assert_eq!(resolve(1,&remapped),1);}\n`;
prepared.set(summonPath,summon);


plugins=prepared.get(pluginPath);
plugins=replaceOnce(plugins,"#[tauri::command]\npub fn plugin_list(app: tauri::AppHandle, window: tauri::WebviewWindow)",`#[tauri::command]
pub(crate) fn companion_meter_watch(app:tauri::AppHandle,window:tauri::WebviewWindow,ids:[Option<i32>;2])->Result<(),String>{
 if window.label()!="settings"||!plugin_on(&app,"dps-meter"){return Err("DPS Meter is unavailable.".into())}
 if let Some(state)=app.try_state::<AppState>(){state.data_storage.watch_companion_meter_details(ids);}
 Ok(())
}
#[tauri::command]
pub fn plugin_list(app: tauri::AppHandle, window: tauri::WebviewWindow)`,"bounded on-demand details command");
// Extend only the meter's disk archive. Preserve upstream quotas for every other plugin.
plugins=replaceOnce(plugins,'    if value.len() > MAX_STORED {\n        return Err("value larger than 1 MB".into());\n    }',`    let history_metadata=id=="dps-meter"&&(key=="meter-history-index-v2"||key=="meter-history-intent-v1");
    let final_slot=id=="dps-meter"&&key.strip_prefix("meter-final-").and_then(|n|n.parse::<usize>().ok()).is_some_and(|n|n<32&&key==format!("meter-final-{n}"));
    let value_limit=if id=="dps-meter"&&key=="meter-history-index-v2"{4*MAX_STORED}else if history_metadata{2*MAX_STORED}else{MAX_STORED};
    if value.len() > value_limit {
        return Err(format!("value larger than {} MB",value_limit/(1024*1024)));
    }`,'meter index and intent size allowances');
plugins=replaceOnce(plugins,'        if !file.exists() && keys >= MAX_STORED_KEYS {',`        let key_limit=if id=="dps-meter"{if history_metadata||final_slot{1064}else{1024}}else{MAX_STORED_KEYS};
        if !file.exists() && keys >= key_limit {`,'reserve metadata key capacity');
plugins=plugins.replace('at most {MAX_STORED_KEYS} storage keys','at most {key_limit} storage keys');
plugins=replaceOnce(plugins,'        if others + value.len() as u64 > MAX_STORED_TOTAL {\n            return Err(format!("plugin storage full ({} MB at most)", MAX_STORED_TOTAL / (1024 * 1024)));\n        }',`        // Normal meter writes cannot consume the reserved transaction budget.
        let byte_limit=if id=="dps-meter"{if history_metadata||final_slot{176*1024*1024}else{128*1024*1024}}else{MAX_STORED_TOTAL};
        if others + value.len() as u64 > byte_limit {
            return Err(format!("plugin storage full ({} MB at most)", byte_limit / (1024 * 1024)));
        }`,'reserve metadata byte capacity');
plugins=replaceOnce(plugins,'    let file=data_file(&app,&id,&key)?;\n    match std::fs::read_to_string(file) {',`    let file=data_file(&app,&id,&key)?;
    if id=="dps-meter"&&key=="meter-capacity"{
        let (mut keys,mut bytes)=(0usize,0u64);
        if let Some(dir)=file.parent().filter(|d|d.exists()){
            for entry in std::fs::read_dir(dir).map_err(|e|e.to_string())?{
                let entry=entry.map_err(|e|e.to_string())?;
                bytes+=entry.metadata().map_err(|e|e.to_string())?.len();keys+=1;
            }
        }
        return Ok(Some(serde_json::json!({"keys":keys,"limit":1024,"bytes":bytes,"max":128*1024*1024,"transactionMax":176*1024*1024}).to_string()))
    }
    match std::fs::read_to_string(file) {`,'read actual meter storage capacity');
prepared.set(pluginPath,plugins);
mainApp=prepared.get(appKey);
prepared.set(appKey,replaceOnce(mainApp,"            crate::plugins::companion_standby_photo::plugin_companion_standby_photo,","            crate::plugins::companion_standby_photo::plugin_companion_standby_photo,\n            crate::plugins::companion_meter_watch,","register meter detail watch"));
frame=prepared.get(framePath);
prepared.set(framePath,replaceOnce(frame,'      "standby.photo": () => {',`      "meter.details": ([ids]) => {
        if(id!=="dps-meter"||!docked||!allowed("storage"))throw Error("Meter details unavailable");
        return call("companion_meter_watch",{ids:Array.from({length:2},(_,i)=>Number.isSafeInteger(ids?.[i])?ids[i]:null)});
      },
      "standby.photo": () => {`,"on-demand meter detail bridge"));
prepared.set(sdkPath,replaceOnce(prepared.get(sdkPath),'    chooseStandbyPhoto: () => call("standby.photo", []),','    chooseStandbyPhoto: () => call("standby.photo", []),\n    meterDetails: ids => call("meter.details",[ids]),',"meter detail SDK"));


// Session-only practice uses an explicitly temporary, dummy-only native policy.
// The saved capture-policy file and its normal write path are untouched.
let practiceData=prepared.get(dataPath);
practiceData=replaceOnce(practiceData,'    companion_meter_policy: companion_meter::Policy,','    companion_meter_policy: companion_meter::Policy,\n    companion_practice_saved: Option<companion_meter::Policy>,','practice policy storage');
practiceData=replaceOnce(practiceData,'                companion_meter_policy: companion_meter::Policy::default(),','                companion_meter_policy: companion_meter::Policy::default(),\n                companion_practice_saved: None,','practice starts inactive');
practiceData=replaceOnce(practiceData,'else if !enabled && inner.companion_meter.is_some(){inner.companion_meter=None;}','else if !enabled && inner.companion_meter.is_some(){companion_restore_practice(&mut inner);inner.companion_meter=None;}','practice ends on disable');
practiceData=replaceOnce(practiceData,'pub fn set_companion_meter_policy(&self,value:&serde_json::Value){let p=companion_meter::Policy::parse(value);let mut inner=self.inner.write();if inner.companion_meter_policy!=p{inner.companion_meter_policy=p;if let Some(m)=inner.companion_meter.as_mut(){m.set_policy(p);}}}','pub fn set_companion_meter_policy(&self,value:&serde_json::Value){let p=companion_meter::Policy::parse(value);let mut inner=self.inner.write();companion_restore_practice(&mut inner);if inner.companion_meter_policy!=p{inner.companion_meter_policy=p;if let Some(m)=inner.companion_meter.as_mut(){m.set_policy(p);}}}','saved tracking edit replaces temporary policy');
practiceData=replaceOnce(practiceData,'        let from = inner.current_map_id.replace(map_id);','        companion_restore_practice(&mut inner);\n        let from = inner.current_map_id.replace(map_id);','practice ends on map load');
practiceData=replaceOnce(practiceData,'        self.inner.write().login_started = Some(now_ms());','        let mut inner=self.inner.write();\n        companion_restore_practice(&mut inner);\n        inner.login_started=Some(now_ms());','practice ends on login');
practiceData=replaceOnce(practiceData,'if inner.local_player_id.is_some()&&(inner.local_player_id!=Some(id)||inner.local_character_name.is_some()&&inner.local_character_name!=name){','if inner.local_player_id.is_some()&&(inner.local_player_id!=Some(id)||inner.local_character_name.is_some()&&inner.local_character_name!=name){\n            companion_restore_practice(&mut inner);','practice ends on identity change');
practiceData+= '\n'+fs.readFileSync(path.join(root,'native/companion_practice.rs'),'utf8');
prepared.set(dataPath,practiceData);
plugins=prepared.get(pluginPath);
plugins=replaceOnce(plugins,'"mapId":state.data_storage.companion_map_id(),\n                                    "ping":','"mapId":state.data_storage.companion_map_id(),\n                                    "practice":state.data_storage.companion_practice_status(),\n                                    "ping":','practice state accompanies existing telemetry');
plugins=replaceOnce(plugins,'                            host.tell_all(&app, "game", serde_json::json!({ "running": running }));','                            if !running {if let Some(state)=app.try_state::<AppState>(){state.data_storage.cancel_companion_practice();}}\n                            host.tell_all(&app, "game", serde_json::json!({ "running": running }));','practice ends when game closes');
plugins=replaceOnce(plugins,'#[tauri::command]\npub(crate) fn companion_meter_watch(', '#[tauri::command]\npub(crate) fn companion_meter_practice(app:tauri::AppHandle,window:tauri::WebviewWindow,enabled:bool,scope:String,seconds:u32)->Result<Value,String>{\n if window.label()!="settings"||!plugin_on(&app,"dps-meter"){return Err("DPS Meter is unavailable.".into())}\n if enabled&&!crate::platform::window_detector::find_aion2_window(){return Err("Open AION 2 and enter your character first.".into())}\n let state=app.try_state::<AppState>().ok_or_else(||"Combat engine unavailable".to_string())?;\n let mut response=state.data_storage.set_companion_practice(enabled,&scope,seconds)?;\n if let Some(v)=response.get_mut("result").filter(|v|v.is_object()){\n  if let Some(npc)=v["npc"].as_i64(){v["targetName"]=serde_json::json!(state.npc_lookup.get_npc_name(npc as i32));}\n  if let Some(casts)=v["ownCasts"].as_array_mut(){for cast in casts{if let Some(code)=cast["code"].as_i64(){cast["name"]=serde_json::json!(state.skill_lookup.lookup_skill_name(code as i32));}}}\n  if let Some(rows)=v["rows"].as_array_mut(){for row in rows{for field in ["skills","healSkills","observedCasts"]{if let Some(skills)=row[field].as_array_mut(){for skill in skills{if let Some(code)=skill["code"].as_i64(){skill["name"]=serde_json::json!(state.skill_lookup.lookup_skill_name(code as i32));}}}}}}\n }\n Ok(response)\n}\n#[tauri::command]\npub(crate) fn companion_meter_watch(','register temporary practice command');
prepared.set(pluginPath,plugins);
prepared.set(appKey,replaceOnce(prepared.get(appKey),'            crate::plugins::companion_meter_watch,','            crate::plugins::companion_meter_watch,\n            crate::plugins::companion_meter_practice,','register practice command'));
prepared.set(framePath,replaceOnce(prepared.get(framePath),'      "meter.details": ([ids]) => {','      "meter.practice": ([enabled,scope,seconds]) => {\n        if(id!=="dps-meter"||!docked||!allowed("storage"))throw Error("Practice unavailable");\n        if(typeof enabled!=="boolean"||!["self","party"].includes(scope)||![0,30,60,120,180,300].includes(seconds))throw Error("Invalid practice setup");\n        return call("companion_meter_practice",{enabled,scope,seconds});\n      },\n      "meter.details": ([ids]) => {','session practice bridge'));
prepared.set(sdkPath,replaceOnce(prepared.get(sdkPath),'    meterDetails: ids => call("meter.details",[ids]),','    meterDetails: ids => call("meter.details",[ids]),\n    meterPractice: (enabled,scope,seconds) => call("meter.practice",[enabled,scope,seconds]),','practice SDK'));


// Share the bundled Black Cloud collection schema and genus catalogue with the
// native stat planner, even when its shop overlay is disabled. Host-only builds
// have no collection reference and deliberately keep the manual fallback.
const petBundle=path.join(upstream,'src-tauri/companion-bundle/black-cloud-cards');
const petReference={decoders:[],genus:{}};
if(fs.existsSync(path.join(petBundle,'manifest.json'))){
 const wanted=new Set(['pet-list','level-up','pet-unlocked']);
 petReference.decoders=JSON.parse(fs.readFileSync(path.join(petBundle,'manifest.json'),'utf8')).decoders.filter(d=>wanted.has(d.name));
 if(petReference.decoders.length!==wanted.size)throw Error('Incomplete bundled pet collection decoder schema');
 const panel=fs.readFileSync(path.join(petBundle,'panel.js'),'utf8');
 const catalogue=panel.match(/const marketCatalog\s*=\s*\{([\s\S]*?)\n\};/);
 if(!catalogue)throw Error('Bundled pet genus catalogue missing');
 for(const line of catalogue[1].split('\n')){
  const match=line.match(/^\s*\d+\s*:\s*(\{.*\}),?\s*$/);if(!match)continue;
  const item=JSON.parse(match[1]);if(item.kind!=='pet')continue;
  if(!Number.isSafeInteger(item.id)||item.id<=0)continue;
  // Preserve unknown or conflicting IDs as unknown; never count them as zero.
  const genus=['cogni','fera','natura','varian','special'].includes(item.genus)?item.genus:'unknown';
  if(petReference.genus[item.id]&&petReference.genus[item.id]!==genus)petReference.genus[item.id]='unknown';
  else petReference.genus[item.id]=genus;
 }
 if(Object.values(petReference.genus).filter(g=>g!=='unknown').length<100)throw Error('Incomplete bundled pet genus catalogue');
}
prepared.set('src-tauri/src/plugins/companion_pet_reference.json',JSON.stringify(petReference));
prepared.set('src-tauri/src/plugins/companion_pet_collection.rs',fs.readFileSync(path.join(root,'native/companion_pet_collection.rs'),'utf8'));
plugins=prepared.get(pluginPath);
plugins=replaceOnce(plugins,'        companion_policy::observe_probe(opcode,body.len());','        companion_policy::observe_probe(opcode,body.len());\n        companion_pet_collection::observe(opcode,body);','observe bounded pet collection using bundled schema');
plugins=replaceOnce(plugins,'pub(crate) mod companion_performance;','pub(crate) mod companion_performance;\npub(crate) mod companion_pet_collection;','register shared pet collection module');
plugins=replaceOnce(plugins,'                            if !running {if let Some(state)=app.try_state::<AppState>(){state.data_storage.cancel_companion_practice();}}','                            if !running {companion_pet_collection::end_session();if let Some(state)=app.try_state::<AppState>(){state.data_storage.cancel_companion_practice();state.data_storage.forget_abnormals();}}','invalidate pet collection when game closes');
prepared.set(pluginPath,plugins);
let petData=prepared.get(dataPath);
petData=replaceOnce(petData,'        tracing::info!("login started");','        tracing::info!("login started");\n        crate::plugins::companion_pet_collection::begin_login();','invalidate pet collection on login');
petData=replaceOnce(petData,'    pub fn local_character_name(&self) -> Option<String> {','    pub fn companion_pet_identity_ready(&self) -> bool {\n        let inner=self.inner.read();\n        inner.login_started.is_none() && inner.local_identity_from_game && inner.local_player_id.is_some() && inner.local_character_name.is_some()\n    }\n\n    pub fn local_character_name(&self) -> Option<String> {','never attribute pre-identity pet data');
prepared.set(dataPath,petData);

// Trusted workspace-only stat snapshot; no extra capture retention or subscription.
const pveScripts=fs.readFileSync(path.join(root,'dashboard/pve-stat-model.js'),'utf8')+'\n'+fs.readFileSync(path.join(root,'dashboard/pve-stat-view.js'),'utf8');
prepared.set('public/companion.js',replaceOnce(prepared.get('public/companion.js'),'if(!invoke){say("Desktop engine unavailable — browser preview.",true);return}',pveScripts+'\nif(!invoke){say("Desktop engine unavailable — browser preview.",true);return}','initialize PvE view inside workspace before boot'));
prepared.set(pluginPath,prepared.get(pluginPath)+'\n'+fs.readFileSync(path.join(root,'native/companion_pve_stats.rs'),'utf8'));
prepared.set(appKey,replaceOnce(prepared.get(appKey),'            crate::plugins::companion_meter_watch,','            crate::plugins::companion_meter_watch,\n            crate::plugins::companion_pve_stats,\n            crate::plugins::companion_pve_armory,','register trusted PvE stat snapshot and opt-in armory'));

// Memory budget sampling is independent of capture, telemetry and history.
const memoryCargoPath="src-tauri/Cargo.toml";
const memoryCargo=prepared.get(memoryCargoPath)||fs.readFileSync(path.join(upstream,memoryCargoPath),"utf8").replace(/\r\n/g,"\n");
prepared.set(memoryCargoPath,replaceOnce(memoryCargo,'    "Win32_System_Diagnostics_Etw",','    "Win32_System_Diagnostics_Etw",\n    "Win32_System_Diagnostics_ToolHelp",\n    "Win32_System_ProcessStatus",\n    "Win32_System_WinRT",\n    "Foundation_Collections",\n    "Graphics_Imaging",\n    "Media_Ocr",\n    "Storage_Streams",','memory process-tree APIs'));
prepared.set("src-tauri/src/plugins/companion_memory.rs",fs.readFileSync(path.join(root,"native/companion_memory.rs"),"utf8"));
plugins=prepared.get(pluginPath);
plugins=replaceOnce(plugins,'pub(crate) mod companion_performance;','pub(crate) mod companion_performance;\nmod companion_memory;','memory sampler module');
plugins=replaceOnce(plugins,'                        companion_performance::tick(&app, game, frames);','                        companion_memory::tick();\n                        companion_performance::tick(&app, game, frames);','sample off the capture thread');
plugins=replaceOnce(plugins,'                                    "outside":outside,','                                    "memoryPressure":companion_memory::pressured(),\n                                    "outside":outside,','standby memory state');
plugins=replaceOnce(plugins,'if let Some(ref mut v)=snapshot{','if let Some(ref mut v)=snapshot{\n                                    v["memoryPressure"]=serde_json::json!(companion_memory::pressured());','meter memory state');
plugins=replaceOnce(plugins,'    let mut result=companion_policy::probe_result();','    let mut result=companion_policy::probe_result();\n    result["memory"]=companion_memory::snapshot();','report process-tree memory');
prepared.set(pluginPath,plugins);
// Keep frequently opened meter and alert windows warm; retire only closed player reports.
let detailWidgets=prepared.get(profilePath);
detailWidgets=replaceOnce(detailWidgets,'fn detail_locked(app:&tauri::AppHandle)->bool {','static DETAIL_CLOSE_EPOCH:std::sync::atomic::AtomicU64=std::sync::atomic::AtomicU64::new(0);\n fn detail_locked(app:&tauri::AppHandle)->bool {','details idle eviction generation');
detailWidgets=replaceOnce(detailWidgets,'fn open(app: &tauri::AppHandle, id: &str, name: &str, width: f64, height: f64) -> Result<(), String> {\n    let (app, id, name) = (app.clone(), id.to_string(), name.to_string());','fn open(app: &tauri::AppHandle, id: &str, name: &str, width: f64, height: f64) -> Result<(), String> {\n    let (app, id, name) = (app.clone(), id.to_string(), name.to_string());\n    if id=="boss-telegraph"&&name=="callout"{CALLOUT_CLOSE_EPOCH.fetch_add(1,std::sync::atomic::Ordering::Relaxed);}','invalidate callout idle retirement on reopen');
detailWidgets=replaceOnce(detailWidgets,'static DETAIL_CLOSE_EPOCH:std::sync::atomic::AtomicU64=std::sync::atomic::AtomicU64::new(0);\n fn detail_locked(app:&tauri::AppHandle)->bool {','static DETAIL_CLOSE_EPOCH:std::sync::atomic::AtomicU64=std::sync::atomic::AtomicU64::new(0);\n static CALLOUT_CLOSE_EPOCH:std::sync::atomic::AtomicU64=std::sync::atomic::AtomicU64::new(0);\n fn detail_locked(app:&tauri::AppHandle)->bool {','callout idle retirement generation');

detailWidgets=replaceOnce(detailWidgets,'    let (app, id, name) = (app.clone(), id.to_string(), name.to_string());','    let (app, id, name) = (app.clone(), id.to_string(), name.to_string());\n    if id=="dps-meter"&&name=="player-details"{DETAIL_CLOSE_EPOCH.fetch_add(1,std::sync::atomic::Ordering::Relaxed);}\n    if id=="dps-meter"&&name=="meter"{crate::game_menus::begin_combat_meter_open(&app);}','cancel details eviction on reopening');
detailWidgets=replaceOnce(detailWidgets,'        closed().lock().unwrap_or_else(|p| p.into_inner()).insert(widget.label().to_string());\n        crate::platform::window::hide_in_place(&widget);\n    }\n    Ok(())\n}',`        closed().lock().unwrap_or_else(|p| p.into_inner()).insert(widget.label().to_string());
        crate::platform::window::hide_in_place(&widget);
        if id=="dps-meter"&&name=="player-details"{
            let generation=DETAIL_CLOSE_EPOCH.fetch_add(1,std::sync::atomic::Ordering::Relaxed)+1;
            let app=app.clone();let key=widget.label().to_string();
            tauri::async_runtime::spawn(async move{
                // Re-evaluate pressure while closed, not only at close time.
                // A reopen invalidates the generation before touching the renderer.
                let started=std::time::Instant::now();
                loop {
                    tokio::time::sleep(Duration::from_secs(2)).await;
                    if DETAIL_CLOSE_EPOCH.load(std::sync::atomic::Ordering::Relaxed)!=generation||!is_closed(&key){return}
                    if started.elapsed()>=Duration::from_secs(45)||super::companion_memory::pressured(){break}
                }
                let _opening=Opening::claim(key.clone()).await;
                if DETAIL_CLOSE_EPOCH.load(std::sync::atomic::Ordering::Relaxed)!=generation||!is_closed(&key){return}
                if let Some(w)=app.get_webview_window(&key){
                    if w.destroy().is_ok(){
                        areas().lock().unwrap_or_else(|p|p.into_inner()).remove(&key);
                        last_sent().lock().unwrap_or_else(|p|p.into_inner()).remove(&key);
                        fronts().lock().unwrap_or_else(|p|p.into_inner()).remove(&key);
                    }
                }
            });
        }
        if id=="boss-telegraph"&&name=="callout"{
            let generation=CALLOUT_CLOSE_EPOCH.fetch_add(1,std::sync::atomic::Ordering::Relaxed)+1;
            let app=app.clone();let key=widget.label().to_string();
            tauri::async_runtime::spawn(async move{
                // A quiet minute can occur during a boss fight. Only a confirmed
                // non-raid map permits retirement. Unknown map is conservatively warm.
                let outside_raid=||super::companion_policy::callout_retirement_allowed(
                    app.try_state::<AppState>().and_then(|state|state.data_storage.companion_map_id()));
                let _opening=loop {
                    tokio::time::sleep(Duration::from_secs(60)).await;
                    if CALLOUT_CLOSE_EPOCH.load(std::sync::atomic::Ordering::Relaxed)!=generation||!is_closed(&key){return}
                    if !outside_raid(){continue}
                    let _opening=Opening::claim(key.clone()).await;
                    if CALLOUT_CLOSE_EPOCH.load(std::sync::atomic::Ordering::Relaxed)!=generation||!is_closed(&key){return}
                    if outside_raid(){break _opening}
                };
                if let Some(w)=app.get_webview_window(&key){if w.destroy().is_ok(){
                    closed().lock().unwrap_or_else(|p|p.into_inner()).remove(&key);
                    areas().lock().unwrap_or_else(|p|p.into_inner()).remove(&key);
                    last_sent().lock().unwrap_or_else(|p|p.into_inner()).remove(&key);
                    fronts().lock().unwrap_or_else(|p|p.into_inner()).remove(&key);
                }}
            });
        }
    }
    Ok(())
}`,'reclaim inactive player report renderer');
detailWidgets=replaceOnce(detailWidgets,'        if id=="dps-meter"&&name=="player-details"{\n            let generation=DETAIL_CLOSE_EPOCH',`        if id=="heal-alert" && name.starts_with("combo-") && (super::companion_memory::pressured() || all_widgets(&app,&id).iter().filter(|w|is_closed(w.label())&&parse_label(w.label()).is_some_and(|(_,n)|n.starts_with("combo-"))).count()>4) {
            let key=widget.label().to_string();
            widget.destroy().map_err(|e|e.to_string())?;
            closed().lock().unwrap_or_else(|p|p.into_inner()).remove(&key);
            areas().lock().unwrap_or_else(|p|p.into_inner()).remove(&key);
            last_sent().lock().unwrap_or_else(|p|p.into_inner()).remove(&key);
            fronts().lock().unwrap_or_else(|p|p.into_inner()).remove(&key);
        }
        if id=="dps-meter"&&name=="player-details"{
            let generation=DETAIL_CLOSE_EPOCH`,'reclaim idle combo windows');
prepared.set(profilePath,detailWidgets);

// Combat Pulse: independent, bounded personal PvE event stream; never alters meter aggregates.
prepared.set('src-tauri/src/plugins/companion_pulse.rs',fs.readFileSync(path.join(root,'native/companion_pulse.rs'),'utf8'));
let pulseApp=prepared.get(appKey);
pulseApp=replaceOnce(pulseApp,'const COMPANION_ASSISTANT_IDS: [&str; 8] = ["boss-telegraph", "heal-alert", "objective-tracker", "black-cloud-cards", "hidden-cube-radar", "event-timers", "performance-monitor", "dps-meter"];','const COMPANION_ASSISTANT_IDS: [&str; 9] = ["boss-telegraph", "heal-alert", "objective-tracker", "black-cloud-cards", "hidden-cube-radar", "event-timers", "performance-monitor", "dps-meter", "combat-pulse"];','register Combat Pulse');
pulseApp=replaceOnce(pulseApp,'            settings.set("dpsMeter.showMeter", "false");',`            settings.set("dpsMeter.showMeter", "false");
            if settings.get("companion.pulse.initialized").as_deref()!=Some("true"){
                for key in [crate::plugins::DISABLED_KEY,"dpsMeter.pluginsHideClosed","dpsMeter.pluginsHideUnfocused"] {
                    let mut ids:Vec<String>=settings.get(key).and_then(|s|serde_json::from_str(&s).ok()).unwrap_or_default();
                    if !ids.iter().any(|id|id=="combat-pulse"){ids.push("combat-pulse".into());}
                    settings.set(key,&serde_json::to_string(&ids).unwrap_or_default());
                }
                settings.set("companion.pulse.initialized","true");
            }`,'new floater defaults off');
prepared.set(appKey,pulseApp);
let pulseData=prepared.get(dataPath);
pulseData=replaceOnce(pulseData,'        let companion_skip_abyss_damage=if companion_in_abyss(&inner) {',`        if inner.companion_mode && inner.login_started.is_none() && inner.local_identity_from_game
            && inner.local_player_id==Some(i64::from(target_id)) && actor_id!=target_id && !pdp.is_dot()
            && pdp.specials().iter().any(|flag|matches!(flag,crate::entity::special_damage::SpecialDamage::ShieldBlock|crate::entity::special_damage::SpecialDamage::Parry|crate::entity::special_damage::SpecialDamage::PerfectBlock)) {
            crate::plugins::companion_cooldowns::observe_defense(i64::from(target_id),true);
        }
        let companion_skip_abyss_damage=if companion_in_abyss(&inner) {`,'local block cooldown trigger before meter filter');

pulseData=replaceOnce(pulseData,'        if companion_skip_abyss_damage{return;}',`        if inner.companion_mode && crate::plugins::companion_cooldowns::hit_enabled()
            && inner.login_started.is_none() && inner.local_identity_from_game
            && inner.current_map_id.is_some_and(|map|map>0)
            && inner.local_player_id==Some(i64::from(actor_id)) && actor_id!=target_id
            && pdp.total_damage()>0 && !pdp.is_dot() && skill_code>0 {
            let npc=inner.mob_storage.contains_key(&target_id)&&!inner.known_player_ids.contains(&target_id)&&!inner.summon_storage.contains_key(&target_id);
            use crate::entity::special_damage::SpecialDamage::{Back,Frontal,ShieldBlock,Parry,PerfectBlock};
            let attack=[Back,Frontal,ShieldBlock,Parry,PerfectBlock].iter().any(|flag|pdp.specials().contains(flag));
            let opponent=inner.known_player_ids.contains(&target_id)&&inner.authoritative_name_ids.contains(&target_id)&&!in_party(&inner,target_id)&&attack;
            if npc||opponent {crate::plugins::companion_cooldowns::observe_direct_hit(i64::from(actor_id),skill_code as u32);}
        }
        if companion_skip_abyss_damage{return;}`,'own direct hit fallback before meter gates');
pulseData=replaceOnce(pulseData,'            if skip&&!link&&!personal{return;}',
`            let pulse_personal=crate::plugins::companion_pulse::enabled()&&((own&&inner.mob_storage.contains_key(&target_id)&&!inner.known_player_ids.contains(&target_id)&&!inner.summon_storage.contains_key(&target_id))||incoming&&inner.local_player_id==Some(i64::from(target_id)));
            let tracker_personal=crate::plugins::companion_cooldowns::hit_enabled()&&own;\n            if skip&&!link&&!personal&&!pulse_personal&&!tracker_personal{return;}`,'keep personal floater events through Abyss gate');
pulseData=replaceOnce(pulseData,'        if companion_skip_abyss_damage{return;}',`        if inner.companion_mode && crate::plugins::companion_pulse::enabled() && inner.login_started.is_none() && inner.local_identity_from_game
            && inner.current_map_id.is_some_and(|map|map>0) && pdp.total_damage()>0 {
            let actor=summon_resolver::resolve(actor_id,&inner.summon_storage);
            let target=summon_resolver::resolve(target_id,&inner.summon_storage);
            let own=inner.local_player_id==Some(i64::from(actor));
            let on_me=inner.local_player_id==Some(i64::from(target));
            let npc=inner.mob_storage.contains_key(&target_id)&&!inner.known_player_ids.contains(&target_id)&&!inner.summon_storage.contains_key(&target_id);
            use crate::entity::special_damage::SpecialDamage::{Back,Frontal,ShieldBlock,Parry,PerfectBlock};
            let attack=[Back,Frontal,ShieldBlock,Parry,PerfectBlock].iter().any(|flag|pdp.specials().contains(flag));
            let outland=inner.current_map_id==Some(190);
            let pvp_out=own&&!on_me&&inner.known_player_ids.contains(&target)&&inner.authoritative_name_ids.contains(&target)&&(outland||!in_party(&inner,target))&&attack;
            let pvp_in=on_me&&!own&&inner.known_player_ids.contains(&actor)&&inner.authoritative_name_ids.contains(&actor)&&(outland||!in_party(&inner,actor))&&attack;
            // Confirm party identity independently of the DPS recording policy.
            // Restrict party pulses to instanced PvE; never collect them in Abyss.
            if npc&&!own&&crate::plugins::companion_pulse::party_enabled()
                && inner.self_in_roster && inner.party_members.len()<=8
                && inner.current_map_id.is_some_and(|map|(600_000..700_000).contains(&map))
                && inner.known_player_ids.contains(&actor)&&inner.authoritative_name_ids.contains(&actor) {
                if let Some(name)=companion_member(&inner,actor) {
                    let job=inner.party_members.get(name).and_then(|m|m.job).or_else(||inner.actor_jobs.get(&actor).copied()).or_else(||JobClass::convert_from_skill(skill_code)).map(|j|format!("{j:?}")).unwrap_or_default();
                    crate::plugins::companion_pulse::push(serde_json::json!({"party":true,"actor":actor,"actorName":name,"job":job,"skill":skill_code,"target":target_id,"amount":pdp.total_damage(),"at":pdp.timestamp(),"crit":pdp.is_crit(),"dot":pdp.is_dot(),"summon":actor_id!=actor,"kind":"damage","multi":pdp.multi_hit_count().max(0)}));
                }
            }
            if own&&npc||pvp_out||pvp_in {
                let total=pdp.total_damage();let extra=pdp.multi_hit_damage();
                crate::plugins::companion_pulse::push(serde_json::json!({"skill":skill_code,"target":target_id,"amount":total,"at":pdp.timestamp(),"crit":pdp.is_crit(),"dot":pdp.is_dot(),"summon":actor_id!=actor,"kind":if pvp_in{"incoming"}else{"damage"},"back":pdp.specials().contains(&Back),"front":pdp.specials().contains(&crate::entity::special_damage::SpecialDamage::Frontal),"double":pdp.specials().contains(&crate::entity::special_damage::SpecialDamage::Double),"perfect":pdp.specials().contains(&crate::entity::special_damage::SpecialDamage::Perfect),"shieldBlock":pdp.specials().contains(&crate::entity::special_damage::SpecialDamage::ShieldBlock),"parry":pdp.specials().contains(&crate::entity::special_damage::SpecialDamage::Parry),"perfectBlock":pdp.specials().contains(&crate::entity::special_damage::SpecialDamage::PerfectBlock),"multi":pdp.multi_hit_count().max(0),"parts":if extra>0&&extra<total{vec![total-extra,extra]}else{vec![total]},"abyss":matches!(inner.current_map_id,Some(20..=23)),"pvp":pvp_out||pvp_in}));
            }
        }
        if companion_skip_abyss_damage{return;}`,'personal damage before meter filtering');
pulseData=replaceOnce(pulseData,'        self.capture_own_heal(&inner, actor_id, target_id, skill_code, amount, is_hot, timestamp);',`        if inner.companion_mode && crate::plugins::companion_pulse::enabled() && inner.login_started.is_none() && inner.local_identity_from_game
            && inner.current_map_id.is_some_and(|map|map>0)
            && skill_code!=PASSIVE_REGEN_SKILL && amount>0 && inner.local_player_id==Some(i64::from(summon_resolver::resolve(actor_id,&inner.summon_storage))){
            crate::plugins::companion_pulse::push(serde_json::json!({"skill":skill_code,"target":target_id,"amount":amount,"at":timestamp,"crit":false,"dot":is_hot,"summon":actor_id!=summon_resolver::resolve(actor_id,&inner.summon_storage),"kind":"heal","abyss":matches!(inner.current_map_id,Some(20..=23))}));
        }
        self.capture_own_heal(&inner, actor_id, target_id, skill_code, amount, is_hot, timestamp);`,'observed personal healing floater');
pulseData=replaceOnce(pulseData,'            self.capture_incoming(&inner, &pdp, false);',`            if inner.companion_mode && crate::plugins::companion_pulse::enabled() && inner.login_started.is_none() && inner.local_identity_from_game
                && inner.current_map_id.is_some_and(|map|map>0) && inner.local_player_id==Some(i64::from(resolved_target)) && pdp.total_damage()>0 {
                crate::plugins::companion_pulse::push(serde_json::json!({"skill":skill_code,"target":resolved_target,"amount":pdp.total_damage(),"at":pdp.timestamp(),"crit":pdp.is_crit(),"dot":pdp.is_dot(),"summon":false,"kind":"incoming","abyss":matches!(inner.current_map_id,Some(20..=23))}));
            }
            self.capture_incoming(&inner, &pdp, false);`,'confirmed NPC damage taken floater');
pulseData=replaceOnce(pulseData,'        let from = inner.current_map_id.replace(map_id);','        let from = inner.current_map_id.replace(map_id);\n        crate::plugins::companion_pulse::clear();','clear floater on map transition');
pulseData=replaceOnce(pulseData,'        crate::plugins::companion_pet_collection::begin_login();','        crate::plugins::companion_pet_collection::begin_login();\n        crate::plugins::companion_pulse::clear();','clear floater on login');
prepared.set(dataPath,pulseData);
let pulsePlugins=prepared.get(pluginPath);
pulsePlugins=replaceOnce(pulsePlugins,'    if id=="heal-alert" && key=="tracking-modes"', '    if id=="combat-pulse" && key=="pulse-prefs" {if let Ok(v)=serde_json::from_str::<Value>(&value){companion_pulse::set_party_prefs(&v);widgets::set_party_pulse_lock(&app,v["partyLock"].as_bool().unwrap_or(true));}}\n    if id=="heal-alert" && key=="tracking-modes"','party pulse persisted opt-in');

pulsePlugins=replaceOnce(pulsePlugins,'pub(crate) mod companion_performance;','pub(crate) mod companion_performance;\npub(crate) mod companion_pulse;','floater native module');
pulsePlugins=pulsePlugins.replaceAll('"event-timers"|"performance-monitor"|"dps-meter"','"event-timers"|"performance-monitor"|"dps-meter"|"combat-pulse"');
pulsePlugins=replaceOnce(pulsePlugins,'            "hidden-cube-radar", "event-timers", "performance-monitor", "dps-meter"]','            "hidden-cube-radar", "event-timers", "performance-monitor", "dps-meter", "combat-pulse"]','startup floater registration proof');
pulsePlugins=replaceOnce(pulsePlugins,'        if !self.flusher.swap(true, Ordering::SeqCst) {\n            let host = Arc::clone(self);',`        if !self.flusher.swap(true, Ordering::SeqCst) {
            let pulse_app=app.clone();
            let pulse_stream=match companion_pulse::start(move |generation,mut hits| {
                if let Some(state)=pulse_app.try_state::<AppState>() {
                    for h in &mut hits {if let Some(skill)=h["skill"].as_i64(){h["name"]=serde_json::json!(state.skill_lookup.lookup_skill_name(skill as i32));}}
                }
                if companion_pulse::enabled() && generation==companion_pulse::generation() {
                    emit_plugin(&pulse_app,"combat-pulse",serde_json::json!({"plugin":"combat-pulse","event":"companionPulse","data":{"game":true,"generation":generation,"hits":hits,"memoryPressure":companion_memory::pressured()}}));
                }
            }) {
                Ok(())=>true,
                Err(e)=>{tracing::warn!("Combat Pulse worker unavailable; using plugin-loop fallback: {e}");false}
            };
            let host = Arc::clone(self);`,'independent wake-driven floater delivery');
pulsePlugins=replaceOnce(pulsePlugins,'    if !enabled {\n        widgets::close_all(app,id);','    if id=="combat-pulse" && !enabled {companion_pulse::set_enabled(false);}\n    if !enabled {\n        widgets::close_all(app,id);','immediate floater disable');
pulsePlugins=replaceOnce(pulsePlugins,'                        let tracker_connected=game && app.try_state::<AppState>().is_some_and(|state|state.port_detector.current_port().is_some());',`                        let tracker_connected=game && app.try_state::<AppState>().is_some_and(|state|state.port_detector.current_port().is_some());
                        let pulse_on=tracker_connected&&plugin_on(&app,"combat-pulse")&&app.try_state::<AppState>().is_some_and(|state|state.data_storage.companion_pet_identity_ready()&&state.data_storage.companion_map_id().is_some_and(|map|map>0));
                        static PULSE_PREFS_INIT:std::sync::Once=std::sync::Once::new();
                        PULSE_PREFS_INIT.call_once(||{if let Ok(file)=data_file(&app,"combat-pulse","pulse-prefs"){if let Ok(raw)=std::fs::read_to_string(file){if let Ok(v)=serde_json::from_str::<Value>(&raw){companion_pulse::set_party_prefs(&v);}}}});
                        companion_pulse::set_enabled(pulse_on);
                        if pulse_on {
                            // The worker owns the queue; the shared loop provides state/heartbeat only.
                            // If thread creation failed, keep the former bounded delivery as a fallback.
                            let (generation,mut hits)=if pulse_stream{(companion_pulse::generation(),Vec::new())}else{companion_pulse::drain()};
                            if !hits.is_empty(){if let Some(state)=app.try_state::<AppState>() {
                                for h in &mut hits {if let Some(skill)=h["skill"].as_i64(){h["name"]=serde_json::json!(state.skill_lookup.lookup_skill_name(skill as i32));}}
                            }}
                            if generation==companion_pulse::generation() && (!hits.is_empty()||second_due) {emit_plugin(&app,"combat-pulse",serde_json::json!({"plugin":"combat-pulse","event":"companionPulse","data":{"game":true,"generation":generation,"hits":hits,"memoryPressure":companion_memory::pressured()}}));}
                        } else if second_due && plugin_on(&app,"combat-pulse"){emit_plugin(&app,"combat-pulse",serde_json::json!({"plugin":"combat-pulse","event":"companionPulse","data":{"game":false,"generation":companion_pulse::generation(),"hits":[],"memoryPressure":companion_memory::pressured()}}));}`,'bounded floater stream');
prepared.set(pluginPath,pulsePlugins);
let pulseWidgets=prepared.get(profilePath);
pulseWidgets=replaceOnce(pulseWidgets,'("performance-monitor","performance") | ("event-timers","event-timers"))','("performance-monitor","performance") | ("event-timers","event-timers") | ("combat-pulse","floater"|"party-pulse") | ("cleric-helper","party"|"native-party") | ("hidden-cube-radar","navigation"))','floater recovery');

pulseWidgets=replaceOnce(pulseWidgets,'fn widget_locked(app:&tauri::AppHandle,id:&str,name:&str)->bool{',`fn party_pulse_locked(app:&tauri::AppHandle)->bool {
    app.try_state::<AppState>().and_then(|s|s.settings.get("companion.party-pulse.lock.v1")).as_deref()!=Some("false")
}
pub(crate) fn set_party_pulse_lock(app:&tauri::AppHandle,locked:bool){
    if party_pulse_locked(app)==locked{return;}
    if let Some(s)=app.try_state::<AppState>(){s.settings.set("companion.party-pulse.lock.v1",if locked{"true"}else{"false"});}
    if let Some(widget)=app.get_webview_window(&label("combat-pulse","party-pulse")){
        apply_lock(&widget,locked);
        let _=app.emit_to(widget.label(),"plugin-event",serde_json::json!({"plugin":"combat-pulse","event":"locked","data":locked}));
    }
    super::emit_plugin(app,"combat-pulse",serde_json::json!({"plugin":"combat-pulse","event":"widget-message","data":{"name":"party-pulse","data":{"action":"party-lock-state","locked":locked}}}));
}
fn widget_locked(app:&tauri::AppHandle,id:&str,name:&str)->bool{
    if id=="combat-pulse"&&name=="party-pulse"{return party_pulse_locked(app);}`,'independent party pulse lock');
pulseWidgets=replaceOnce(pulseWidgets,'        if id=="dps-meter"&&parse_label(widget.label()).is_some_and(|(_,name)|name=="player-details"){continue;}','        if id=="combat-pulse"&&parse_label(widget.label()).is_some_and(|(_,name)|name=="party-pulse"){continue;}\n        if id=="dps-meter"&&parse_label(widget.label()).is_some_and(|(_,name)|name=="player-details"){continue;}','preserve party lock when personal lock changes');
pulseWidgets=replaceOnce(pulseWidgets,'    if id=="dps-meter"&&name=="player-details"{let locked=!detail_locked(&app);','    if id=="combat-pulse"&&name=="party-pulse"{let locked=!party_pulse_locked(&app);set_party_pulse_lock(&app,locked);return Ok(locked);}\n    if id=="dps-meter"&&name=="player-details"{let locked=!detail_locked(&app);','party layout lock toggle');
pulseWidgets=replaceOnce(pulseWidgets,'     if id=="dps-meter"&&name=="player-details"&&data.get("action").and_then(Value::as_str)==Some("details-size")',`     if id=="combat-pulse"&&matches!(name.as_str(),"floater"|"party-pulse")&&data.get("action").and_then(Value::as_str)==Some("pulse-size"){
         if widget_locked(&app,&id,&name){return Ok(());}
         let w=data.get("width").and_then(Value::as_f64).filter(|v|v.is_finite()).ok_or("Invalid pulse width")?.clamp(180.0,800.0);
         let h=data.get("height").and_then(Value::as_f64).filter(|v|v.is_finite()).ok_or("Invalid pulse height")?.clamp(90.0,800.0);
         crate::platform::window::set_size(&window,tauri::LogicalSize::new(w,h).into());
         if let Ok(at)=window.outer_position(){let (x,y)=keep_on_screen(&app,&window,(at.x,at.y));if (x,y)!=(at.x,at.y){let _=window.set_position(tauri::PhysicalPosition::new(x,y));}}
         super::emit_plugin(&app,&id,serde_json::json!({"plugin":id,"event":"widget-message","data":{"name":name,"data":{"action":"pulse-size","width":w,"height":h}}}));
         return Ok(());
     }
     if id=="dps-meter"&&name=="player-details"&&data.get("action").and_then(Value::as_str)==Some("details-size")`,'scoped pulse window resize');
prepared.set(profilePath,pulseWidgets);

 // A live Black Cloud grid is a single transparent, non-interactive widget.
 // Permit only this specific widget to exceed the SDK's 800 logical px limit.
 let cloudWidgets=prepared.get(profilePath);
 cloudWidgets=replaceOnce(cloudWidgets,'let size = |v: f64| if v.is_finite() { v.clamp(24.0, 800.0) } else { 64.0 };','let limit=if id=="black-cloud-cards"&&name=="cloud-shop-grid"{4096.0}else{800.0};\n    let size = |v: f64| if v.is_finite() { v.clamp(24.0, limit) } else { 64.0 };','Black Cloud grid size');
 cloudWidgets=replaceOnce(cloudWidgets,'fn apply_lock(window: &tauri::WebviewWindow, locked: bool) {','fn apply_lock(window: &tauri::WebviewWindow, locked: bool) {\n    if window.label()=="pw_event-timers_event-timers"{\n        let locked=locked||crate::app::screenshot_tool_in_front();\n        let area=areas().lock().unwrap_or_else(|p|p.into_inner()).get(window.label()).cloned();\n        let keep=if locked{None}else{area.as_ref().map(|(rects,scale)|(rects.as_slice(),*scale))};\n        if !crate::platform::window::widget_click_through(window,true,keep)&&!cfg!(target_os="linux"){let _=window.set_ignore_cursor_events(true);}\n        return;\n    }\n    if parse_label(window.label()).is_some_and(|(id,name)|(id=="black-cloud-cards"&&name=="cloud-shop-grid")||(id=="hidden-cube-radar"&&name=="navigation")){\n        if !crate::platform::window::widget_click_through(window,true,None)&&!cfg!(target_os="linux"){let _=window.set_ignore_cursor_events(true);}\n        return;\n    }','Black Cloud grid always click-through');
 cloudWidgets=replaceOnce(cloudWidgets,'    crate::platform::window::never_activate(&widget, front);','    crate::platform::window::never_activate(&widget, front);\n    if (id=="black-cloud-cards"&&name=="cloud-shop-grid")||(id=="hidden-cube-radar"&&name=="navigation")||(id=="event-timers"&&name=="event-timers")||(id=="cleric-helper"&&name=="native-party"){apply_lock(&widget,true);}','Black Cloud initial click-through');
 cloudWidgets=replaceOnce(cloudWidgets,'    if id=="combat-pulse"&&name=="party-pulse"{return party_pulse_locked(app);}',
    '    if id=="hidden-cube-radar"&&name=="navigation"{return true;}\n    if id=="combat-pulse"&&name=="party-pulse"{return party_pulse_locked(app);}','navigation always locked');
 // Fit only the hidden cube navigation widget; no arbitrary position or size input.
 cloudWidgets=replaceOnce(cloudWidgets,'     if id=="combat-pulse"&&matches!(name.as_str(),"floater"|"party-pulse")&&data.get("action").and_then(Value::as_str)==Some("pulse-size"){',
 `     if id=="hidden-cube-radar"&&name=="navigation"&&data.get("action").and_then(Value::as_str)==Some("cube-navigation-fit"){
         super::companion_shop_vision::fit_cube_navigation(&window);
         return Ok(());
     }
     if id=="combat-pulse"&&matches!(name.as_str(),"floater"|"party-pulse")&&data.get("action").and_then(Value::as_str)==Some("pulse-size"){`,'scope navigation frame positioning');
 prepared.set(profilePath,cloudWidgets);


// Preserve the pinned ping detector; reset only connection-specific pairing.
const pingDispatchPath='src-tauri/src/combat/capture_dispatcher.rs';
let pingDispatch=prepared.get(pingDispatchPath);
const pingReset='self.ping_tracker.reset();';
if(pingDispatch.split(pingReset).length!==3)throw Error('Unexpected existing ping resets');
pingDispatch=pingDispatch.replaceAll(pingReset,pingReset+'\n                    crate::plugins::companion_performance::mark_connection_transition(crate::clock::now_ms());');
for(const [anchor,count] of [['self.port_detector.move_port(cap.src_port);',2],['self.port_detector.move_port(new_port);',1],['self.port_detector.move_device(other);',1]]){
 if(pingDispatch.split(anchor).length!==count+1)throw Error('Unexpected connection-switch anchor: '+anchor);
 pingDispatch=pingDispatch.replaceAll(anchor,anchor+'\n                        self.ping_tracker.reset();\n                        crate::plugins::companion_performance::mark_connection_transition(crate::clock::now_ms());');
}
pingDispatch=replaceOnce(pingDispatch,'let had_ping_before = self.ping_tracker.current_ping_ms();','let had_ping_before = self.ping_tracker.last_reading_at();','count equal-valued ping responses as activity');
pingDispatch=replaceOnce(pingDispatch,'let has_ping_now = self.ping_tracker.current_ping_ms();','let has_ping_now = self.ping_tracker.last_reading_at();','count new ping timestamp');
prepared.set(pingDispatchPath,pingDispatch);
let pingApp=prepared.get(appKey);
pingApp=replaceOnce(pingApp,'    let ping = state.ping_tracker.current_ping_ms();','    let ping_reading = crate::plugins::companion_performance::fresh_game_ping(&state,crate::clock::now_ms());\n    let ping=ping_reading.map(|(value,_)|value);\n    let ping_at=ping_reading.map(|(_,at)|at);','fresh diagnostics ping');
pingApp=replaceOnce(pingApp,'        "ping": ping,','        "ping": ping,\n        "pingAt":ping_at,','diagnostics ping sample time');
pingApp=replaceOnce(pingApp,'    state.ping_tracker.reset();','    state.ping_tracker.reset();\n    crate::plugins::companion_performance::mark_connection_transition(crate::clock::now_ms());','manual capture reset invalidates ping');
prepared.set(appKey,pingApp);


// Keep all player-location restrictions and the aggregate per-read budget.
// A bounded larger single compressed bundle can accommodate denser legal raid
// traffic without allowing arbitrary allocations. Counters distinguish this
// hypothesis from map gating and schema failures; no payloads are retained.
const raidFramingPath="src-tauri/src/capture/framing.rs";
let raidFraming=fs.readFileSync(path.join(upstream,raidFramingPath),"utf8").replace(/\r\n/g,"\n");
raidFraming=replaceOnce(raidFraming,"const MAX_DECOMPRESSED_BYTES: usize = 1_000_000;","const MAX_DECOMPRESSED_BYTES: usize = 2_000_000;","bounded large raid bundle");
raidFraming=replaceOnce(raidFraming,"const MAX_DECOMPRESSED_PER_READ: usize = 8 * MAX_DECOMPRESSED_BYTES;","const MAX_DECOMPRESSED_PER_READ: usize = 8_000_000;","preserve original total expansion budget");
raidFraming=replaceOnce(raidFraming,"/// included: four levels of 1 MB bundles that each hold more of them would","/// included: nested bundles that each hold more of them would","update expansion budget comment");
raidFraming=replaceOnce(raidFraming,"pub fn decompress_bundle(payload: &[u8]) -> Option<Vec<u8>> {",[
 "#[cfg(feature = \"desktop\")]",
 "static COMPANION_BUNDLE_SIZE_REJECTS: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);",
 "#[cfg(feature = \"desktop\")]",
 "static COMPANION_BUNDLE_BUDGET_REJECTS: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);",
 "#[cfg(feature = \"desktop\")]",
 "static COMPANION_BUNDLE_INVALID: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);",
 "#[cfg(feature = \"desktop\")]",
 "pub(crate) fn companion_bundle_diagnostics() -> (u64, u64, u64) {",
 "    use std::sync::atomic::Ordering::Relaxed;",
 "    (COMPANION_BUNDLE_SIZE_REJECTS.load(Relaxed), COMPANION_BUNDLE_BUDGET_REJECTS.load(Relaxed), COMPANION_BUNDLE_INVALID.load(Relaxed))",
 "}",
 "pub fn decompress_bundle(payload: &[u8]) -> Option<Vec<u8>> {"
].join("\n"),"bundle diagnostic counters");
raidFraming=replaceOnce(raidFraming,"    if size == 0 || size > MAX_DECOMPRESSED_BYTES {\n        return None;","    if size == 0 || size > MAX_DECOMPRESSED_BYTES {\n        #[cfg(feature = \"desktop\")]\n        COMPANION_BUNDLE_SIZE_REJECTS.fetch_add(1, std::sync::atomic::Ordering::Relaxed);\n        return None;","count failed bundle sizes");
raidFraming=replaceOnce(raidFraming,"    if size > left {\n        return None;","    if size > left {\n        #[cfg(feature = \"desktop\")]\n        COMPANION_BUNDLE_BUDGET_REJECTS.fetch_add(1, std::sync::atomic::Ordering::Relaxed);\n        return None;","count exhausted expansion budgets");
raidFraming=replaceOnce(raidFraming,"    lz4_flex::decompress(&payload[6..], size).ok()","    let decoded = lz4_flex::decompress(&payload[6..], size).ok();\n    #[cfg(feature = \"desktop\")]\n    if decoded.is_none() { COMPANION_BUNDLE_INVALID.fetch_add(1, std::sync::atomic::Ordering::Relaxed); }\n    decoded","count invalid compressed data");
raidFraming=replaceOnce(raidFraming,"    fn a_read_decompresses_no_more_than_its_budget() {",[
 "    fn companion_raid_larger_bundle_stays_bounded() {",
 "        let inner = vec![7u8; 1_500_000];",
 "        let packed = bundle(&inner);",
 "        let payload = &packed[packed.iter().position(|&b| b == 0xFF).unwrap()..];",
 "        new_read();",
 "        assert_eq!(decompress_bundle(payload).unwrap(), inner);",
 "        let mut oversize = vec![0xFF, 0xFF];",
 "        oversize.extend_from_slice(&((MAX_DECOMPRESSED_BYTES + 1) as u32).to_le_bytes());",
 "        oversize.push(0);",
 "        assert!(decompress_bundle(&oversize).is_none());",
 "        assert_eq!(MAX_DECOMPRESSED_PER_READ, 8_000_000);",
 "    }",
 "    #[test]",
 "    fn a_read_decompresses_no_more_than_its_budget() {"
].join("\n"),"test bounded larger bundles and rejects");
prepared.set(raidFramingPath,raidFraming);
plugins=prepared.get(pluginPath);
plugins=replaceOnce(plugins,"                if !companion_policy::allows(&plugin.manifest.id, &d.name, map) { continue; }\n                let Some(data) = d.decode(body) else { continue };",[
 "                if !companion_policy::allows(&plugin.manifest.id, &d.name, map) {",
 "                    companion_policy::note_raid_decode(&plugin.manifest.id, &d.name, companion_policy::RaidDecodeResult::MapDenied);",
 "                    continue;",
 "                }",
 "                let Some(data) = d.decode(body) else {",
 "                    companion_policy::note_raid_decode(&plugin.manifest.id, &d.name, companion_policy::RaidDecodeResult::DecodeFailed);",
 "                    continue;",
 "                };",
 "                companion_policy::note_raid_decode(&plugin.manifest.id, &d.name, companion_policy::RaidDecodeResult::Decoded);"
].join("\n"),"local raid decoder diagnostics");
plugins=replaceOnce(plugins,'    result["criticalQueueDrops"]=serde_json::json!(CRITICAL_DROPPED.load(Ordering::Relaxed));',[
 '    result["criticalQueueDrops"]=serde_json::json!(CRITICAL_DROPPED.load(Ordering::Relaxed));',
 '    result["raidDecoderCounts"]=companion_policy::raid_decode_diagnostics();',
 '    let (size,budget,invalid)=crate::capture::framing::companion_bundle_diagnostics();',
 '    result["bundleRejects"]=serde_json::json!({"size":size,"budget":budget,"invalid":invalid});'
].join("\n"),"expose aggregate local raid and framing outcomes");
prepared.set(pluginPath,plugins);

// Narrow S1/S2 compatibility for existing Ludra decoders only.
{
 const decoderPath='src-tauri/src/plugins/decoder.rs';
 let decoder=prepared.get(decoderPath)||fs.readFileSync(path.join(upstream,decoderPath),'utf8').replace(/\r\n/g,'\n');
 decoder=replaceOnce(decoder,"    pub fn decode(&self, body: &[u8]) -> Option<Value> {\n        let mut pos = 0;","    pub fn decode(&self, body: &[u8]) -> Option<Value> {\n        if self.opcode == [0x41, 0x36] {\n            if self.name == \"raid-bingo-tile-spawn\" {\n                return companion_ludra_spawn(body, true).ok().flatten();\n            }\n            if self.name == \"raid-npc-spawn\" {\n                match companion_ludra_spawn(body, false) {\n                    Ok(Some(value)) => return Some(value),\n                    Err(()) => return None,\n                    Ok(None) => {} // Preserve the existing non-Ludra decoder.\n                }\n            }\n        }\n        let mut pos = 0;",'restrict S2 adaptation to existing raid events');
 decoder=replaceOnce(decoder,'fn check_fields(',"// Decode only known Ludra records; the generic raid NPC path remains the\n// fallback for all other legacy NPCs. Never scan arbitrary bytes for IDs.\nfn companion_ludra_spawn(body: &[u8], tile: bool) -> Result<Option<Value>, ()> {\n    let mut prefix = 0;\n    let Some(entity) = varint(body, &mut prefix) else { return Ok(None); };\n    if !(1..=9_999_999).contains(&entity) { return Ok(None); }\n    let read_layout = |width: usize| -> Option<Value> {\n        let gate = prefix.checked_add(width)?;\n        let flags = *body.get(gate)?;\n        let mut pos = gate.checked_add(1)?;\n        if flags & 1 != 0 {\n            let len = usize::from(*take(body, &mut pos, 1)?.first()?);\n            if len == 0 || len > 64 { return None; }\n            let name = std::str::from_utf8(take(body, &mut pos, len)?).ok()?;\n            if name.chars().any(char::is_control) { return None; }\n        }\n        let npc = number(\"u32\", body, &mut pos)?;\n        if !tile {\n            // Exactly the current Ludra difficulty bosses, wipe helper and Hard orb.\n            if !matches!(npc, 2301038 | 2301014 | 2300290 | 2920770 | 2920754) { return None; }\n            return Some(serde_json::json!({\"entity\":entity,\"npc\":npc}));\n        }\n        if !matches!(npc, 2920771 | 2920772) { return None; }\n        let marker = take(body, &mut pos, 2)?;\n        if marker != [0, 2] && marker != [0x40, 2] { return None; }\n        let x = number(\"u32\", body, &mut pos)?;\n        let y = number(\"u32\", body, &mut pos)?;\n        let z = number(\"u32\", body, &mut pos)?;\n        if ![x,y,z].iter().all(|v| f32::from_bits(*v as u32).abs() < 10_000_000.0) { return None; }\n        Some(serde_json::json!({\"entity\":entity,\"npc\":npc,\"x\":x,\"y\":y,\"z\":z}))\n    };\n    match (read_layout(4), read_layout(2)) {\n        (Some(a), Some(b)) if a != b => Err(()),\n        (Some(a), _) => Ok(Some(a)),\n        (_, b) => Ok(b),\n    }\n}\n\n#[cfg(test)]\nmod companion_bingo_compat_tests {\n    use super::*;\n    fn body(width: usize, named: bool, npc: u32, marker: u8) -> Vec<u8> {\n        let mut b = vec![0xe8, 0x07];\n        b.extend([4, 0]);\n        if width == 4 { b.extend([0, 0]); }\n        if named { b.extend([1, 3, b'A', b'B', b'C']); } else { b.push(0); }\n        b.extend(npc.to_le_bytes());\n        b.extend([marker, 2]);\n        for coordinate in [10000.0_f32,20000.0,100.0] {\n            b.extend(coordinate.to_bits().to_le_bytes());\n        }\n        b\n    }\n    #[test]\n    fn seasonal_tile_layouts_preserve_sdk_values() {\n        for npc in [2920771,2920772] {\n            let expected = serde_json::json!({\"entity\":1000,\"npc\":npc,\"x\":10000.0_f32.to_bits(),\"y\":20000.0_f32.to_bits(),\"z\":100.0_f32.to_bits()});\n            for width in [2,4] {\n                for named in [false,true] {\n                    for marker in [0,0x40] {\n                        let packet=body(width,named,npc,marker);\n                        assert_eq!(companion_ludra_spawn(&packet,true),Ok(Some(expected.clone())));\n                        for end in 0..packet.len() {\n                            assert_eq!(companion_ludra_spawn(&packet[..end],true),Ok(None));\n                        }\n                    }\n                }\n            }\n        }\n        assert_eq!(companion_ludra_spawn(&body(4,false,2920752,0),true),Ok(None));\n        assert_eq!(companion_ludra_spawn(&body(4,false,2920772,1),true),Ok(None));\n        let mut packet = body(4,false,2920772,0);\n        let end=packet.len();\n        packet[end-4..].copy_from_slice(&f32::NAN.to_bits().to_le_bytes());\n        assert_eq!(companion_ludra_spawn(&packet,true),Ok(None));\n    }\n    #[test]\n    fn seasonal_ludra_boss_and_helper_records() {\n        for npc in [2301038,2301014,2300290,2920770,2920754] {\n            for width in [2,4] {\n                for named in [false,true] {\n                    let packet=body(width,named,npc,0);\n                    assert_eq!(companion_ludra_spawn(&packet,false),Ok(Some(serde_json::json!({\"entity\":1000,\"npc\":npc}))));\n                    assert_eq!(companion_ludra_spawn(&packet,true),Ok(None));\n                    for end in 0..packet.len()-14 {\n                        assert_eq!(companion_ludra_spawn(&packet[..end],false),Ok(None));\n                    }\n                }\n            }\n        }\n        assert_eq!(companion_ludra_spawn(&body(4,false,2301006,0),false),Ok(None));\n    }\n}\n\nfn check_fields(",'bounded legacy and S2 raid spawn layouts');
 decoder=replaceOnce(decoder,'    pub fn decode(&self, body: &[u8]) -> Option<Value> {','    pub fn decode(&self, body: &[u8]) -> Option<Value> {\n        if matches!(self.name.as_str(), "own-stop-even" | "own-stop-odd" | "own-correction-3e" | "own-correction-3f" | "own-correction-40" | "own-relocation" | "own-heading-turn" | "own-heading-dodge") && (self.self_field.as_deref() != Some("entity") || !companion_cube_fix_layout(&self.name, self.opcode, body)) { return None; }','validated own-position keyframes');
 decoder+='\n'+fs.readFileSync(path.join(root,'native/cube_position_decoder.rs'),'utf8');
 prepared.set(decoderPath,decoder);
}


// Global incoming invitation notification service, independent of assistant enable state.
{
 const file='src-tauri/src/plugins/companion_party_notifications.rs';
 prepared.set(file,fs.readFileSync(path.join(root,'native/companion_party_notifications.rs'),'utf8'));
 let p=prepared.get(pluginPath);
 p=replaceOnce(p,'mod companion_policy;','mod companion_policy;\npub(crate) mod companion_party_notifications;','party notifications module');
 p=replaceOnce(p,'        companion_policy::observe_probe(opcode,body.len());','        companion_policy::observe_probe(opcode,body.len());\n        companion_party_notifications::observe(app,opcode,body);','party invitation frames');
 p=replaceOnce(p,'                        let tracker_connected=game && app.try_state::<AppState>().is_some_and(|state|state.port_detector.current_port().is_some());','                        let tracker_connected=game && app.try_state::<AppState>().is_some_and(|state|state.port_detector.current_port().is_some());\n                        companion_party_notifications::heartbeat(&app,tracker_connected);','party notification shared heartbeat');
 p=replaceOnce(p,'let any_decoders = loaded.iter().any(|l| !l.decoders.is_empty());','// Settings notifications share the existing capture tap even with all assistants disabled.\n        let any_decoders = true;','retain existing frame tap for settings notifications');
 prepared.set(pluginPath,p);
 let d=prepared.get(dataPath);
 d=replaceOnce(d,'    pub fn party_generation(&self) -> u64 {',`    pub fn companion_notification_identity(&self,name:&str,server:u16,dbid:u64,allow_cached:bool)->(Option<String>,Option<u32>,bool){
        let inner=self.inner.read();
        if server==0{return (None,None,false)}
        let exact=|m:&&PartyMember|m.server_id==server&&dbid!=0&&m.dbid==dbid;
        let roster=inner.party_members.get(name).filter(exact);
        let prior=if allow_cached&&roster.is_none(){inner.former_party_members.get(name).filter(exact)}else{None};
        let member=roster.or(prior);
        let cp=member.and_then(|m|u32::try_from(m.combat_power).ok()).filter(|v|*v>0);
        let cached=cp.is_some()&&prior.is_some();
        if let Some(job)=member.and_then(|m|m.job){return (Some(format!("{job:?}")),cp,cached)}
        if inner.player_servers.get(name).copied()!=Some(server){return (None,cp,cached)}
        let mut ids=inner.nickname_storage.iter().filter(|(id,n)|n.as_str()==name&&inner.known_player_ids.contains(*id)&&inner.authoritative_name_ids.contains(*id));
        let job=ids.next().and_then(|(id,_)|inner.actor_jobs.get(id)).copied();
        if ids.next().is_some(){return (None,cp,cached)}
        (job.map(|j|format!("{j:?}")),cp,cached)
    }
    pub fn companion_notification_probe(&self,name:&str,server:u16,dbid:u64)->Option<(JobClass,u32)>{
        let inner=self.inner.read();
        let member=inner.party_members.get(name).filter(|m|dbid!=0&&m.dbid==dbid&&m.server_id==server)?;
        Some((member.job?,u32::try_from(member.combat_power).ok().filter(|v|*v>0)?))
    }
    pub fn companion_notification_finder_leader(&self) -> Option<u32> {
        let inner=self.inner.read();
        if !inner.self_in_roster || !inner.local_identity_from_game {return None}
        let name=inner.local_character_name.as_deref()?;
        let member=inner.party_members.get(name)?;
        // Slot one is the finder leader. Require the same authenticated character/server.
        if member.slot!=1 || member.server_id!=inner.self_server || inner.local_dbid.is_some_and(|dbid|dbid!=member.dbid){return None}
        inner.own_party_key
    }
    pub fn party_generation(&self) -> u64 {`,'local finder leader context');
 d=replaceOnce(d,'crate::plugins::companion_pet_collection::begin_login();','crate::plugins::companion_pet_collection::begin_login();\n        if self.inner.read().companion_mode {self.forget_abnormals();}\n        crate::plugins::companion_party_notifications::new_session();\n        crate::game_menus::clear_loot_votes();','party notification login boundary');
 prepared.set(dataPath,d);
 let a=prepared.get(appKey);
 a=replaceOnce(a,'            crate::plugins::companion_probe_start,','            crate::plugins::companion_probe_start,\n            crate::plugins::companion_party_notifications::companion_presentation,\n            crate::plugins::companion_party_notifications::companion_party_preferences,\n            crate::plugins::companion_party_notifications::companion_party_preview,\n            crate::plugins::companion_party_notifications::companion_party_overlay_preview,\n            crate::plugins::companion_party_notifications::companion_party_notice,','party notification commands');
 prepared.set(appKey,a);
 const caps='src-tauri/capabilities/default.json';
 const c=JSON.parse(prepared.get(caps)||fs.readFileSync(path.join(upstream,caps),'utf8'));c.windows.push('party-notice');prepared.set(caps,JSON.stringify(c,null,2));
 for(const name of ['party-notice.html','party-notice.js'])prepared.set('public/'+name,fs.readFileSync(path.join(root,'dashboard',name),'utf8'));
 const v=prepared.get(vitePath);
 prepared.set(vitePath,replaceOnce(v,'"companion-idle.html","companion-icon.png"','"companion-idle.html","companion-icon.png","party-notice.html","party-notice.js"','bundle notification assets'));
}

// Cleric Helper: independent roster snapshot; observed health/death and
// context-bound estimated range, with revival availability unknown.
{
 const widgetPath="src-tauri/src/plugins/widgets.rs";
 let widgets=prepared.get(widgetPath);
 widgets=replaceOnce(widgets,'fn apply_lock(window: &tauri::WebviewWindow, locked: bool) {','fn apply_lock(window: &tauri::WebviewWindow, locked: bool) {\n    if window.label()=="pw_cleric-helper_native-party"{if !crate::platform::window::widget_click_through(window,true,None)&&!cfg!(target_os="linux"){let _=window.set_ignore_cursor_events(true);}return;}','native party always click-through');
 widgets=replaceOnce(widgets,'     let seq = next_seq();\n     let mut data=data;',`    if id=="cleric-helper"&&name=="native-party"{
        let Some(w)=app.get_webview_window(&label(&id,&name)) else{return Err("Native party not open".into())};
        apply_lock(&w,true);
        if !super::companion_shop_vision::fit_cleric_party(&w,&data["bounds"]){crate::platform::window::hide_in_place(&w);return Err("Party alignment no longer valid".into());}
        if !super::game_hides(&app,&id)&&!crate::game_menus::menu_hides(&app,w.label())&&!crate::app::widget_needs_focus_hold(&app,w.label()){crate::platform::window::show_on_top_without_focus(&w);}
    }
    let seq = next_seq();
     let mut data=data;`,'native party fit');
 widgets=replaceOnce(widgets,'    last_sent().lock().unwrap_or_else(|p| p.into_inner()).insert(label(&id, &name), (seq, data.clone()));',`    if (id=="cleric-helper" && name=="party") || (id=="hidden-cube-radar" && name=="navigation") {
        let is_preview=|v:&Value| if id=="hidden-cube-radar"{v.get("navigation").and_then(|n|n.get("preview")).and_then(Value::as_bool)==Some(true)}else{v.get("preview").and_then(Value::as_bool)==Some(true)};
        if let Some(w)=app.get_webview_window(&label(&id,&name)){
            if is_preview(&data){
                // User-requested sample can be positioned even when the game is closed.
                crate::platform::window::show_on_top_without_focus(&w);
            }else if last_sent().lock().unwrap_or_else(|p|p.into_inner()).get(&label(&id,&name)).is_some_and(|(_,v)|is_preview(v)){
                if super::game_hides(&app,&id){super::hold_for_game(&w);}
                else if crate::game_menus::menu_hides(&app,w.label()){crate::game_menus::hold_for_menu(&w);}
                else if crate::app::widget_needs_focus_hold(&app,w.label()){crate::app::hold_widget_for_focus(&w);}
            }
        }
    }
    last_sent().lock().unwrap_or_else(|p| p.into_inner()).insert(label(&id, &name), (seq, data.clone()));`,'cleric and cube explicit overlay preview');
 prepared.set(widgetPath,widgets);

 let a=prepared.get(appKey);
 a=replaceOnce(a,'const COMPANION_ASSISTANT_IDS: [&str; 9] = [','const COMPANION_ASSISTANT_IDS: [&str; 10] = ["cleric-helper", ','cleric registration');
 a=replaceOnce(a,'            if settings.get("companion.pulse.initialized")',`            if settings.get("companion.cleric.initialized").as_deref()!=Some("true"){
                for key in [crate::plugins::DISABLED_KEY,"dpsMeter.pluginsHideClosed","dpsMeter.pluginsHideUnfocused"] {
                    let mut ids:Vec<String>=settings.get(key).and_then(|s|serde_json::from_str(&s).ok()).unwrap_or_default();
                    if !ids.iter().any(|id|id=="cleric-helper"){ids.push("cleric-helper".into());}
                    settings.set(key,&serde_json::to_string(&ids).unwrap_or_default());
                }
                settings.set("companion.cleric.initialized","true");
            }
            if settings.get("companion.pulse.initialized")`,'cleric default off');
 prepared.set(appKey,a);
 let p=prepared.get(pluginPath);
 p=p.replaceAll('"event-timers"|"performance-monitor"|"dps-meter"|"combat-pulse"','"event-timers"|"performance-monitor"|"dps-meter"|"combat-pulse"|"cleric-helper"');
 p=replaceOnce(p,'                        companion_party_notifications::heartbeat(&app,tracker_connected);',`                        companion_party_notifications::heartbeat(&app,tracker_connected);
                        if second_due && plugin_on(&app,"cleric-helper") {
                            let (rows,status,context)=app.try_state::<AppState>().map(|s|(s.data_storage.companion_cleric_roster(tracker_connected),s.data_storage.companion_cleric_status(tracker_connected),s.data_storage.companion_cleric_context())).unwrap_or_default();
                            emit_plugin(&app,"cleric-helper",serde_json::json!({"plugin":"cleric-helper","event":"clericRoster","data":{"rows":rows,"status":status,"mapId":context.0,"inDungeon":context.1}}));
                        } else if second_due { if let Some(s)=app.try_state::<AppState>(){s.data_storage.companion_cleric_disable();} }`,'cleric independent roster heartbeat');
 prepared.set(pluginPath,p);
 let d=prepared.get(dataPath);
 d=replaceOnce(d,'    companion_meter: Option<companion_meter::Meter>,','    companion_meter: Option<companion_meter::Meter>,\n    companion_cleric_enabled: bool,\n    companion_cleric_health: std::collections::HashMap<i32, (String, u16, u64, bool, u64, u64, u64, u64, Option<f32>)>,','cleric health cache');
 d=replaceOnce(d,'                companion_meter: None,','                companion_meter: None,\n                companion_cleric_enabled: false,\n                companion_cleric_health: std::collections::HashMap::new(),','cleric health default');
 d=replaceOnce(d,'    pub fn note_hp(&self, entity_id: i32, hp: i32) {','    pub fn note_hp(&self, entity_id: i32, hp: i32) { self.note_hp_with_max(entity_id,hp,None); }\n    pub fn note_hp_with_max(&self, entity_id: i32, hp: i32, max:Option<i32>) {','cleric paired HP entry');
 d=replaceOnce(d,'        companion_player_hp(&mut inner,entity_id,hp as i64);','        companion_player_hp(&mut inner,entity_id,hp as i64);\n        companion_cleric_health(&mut inner,entity_id,hp==0,hp,max);','cleric HP observation');
 d=replaceOnce(d,'        companion_health(&mut inner,entity_id,true);','        companion_cleric_health(&mut inner,entity_id,true,0,None);\n        companion_health(&mut inner,entity_id,true);','cleric explicit death observation');
 d=replaceOnce(d,'        let from = inner.current_map_id.replace(map_id);','        inner.companion_cleric_health.clear();\n        inner.cleric_positions.clear();\n        inner.cleric_own_position=None;\n        let from = inner.current_map_id.replace(map_id);','cleric map boundary');
 d=replaceOnce(d,'    pub fn companion_notification_identity(',`    pub fn companion_cleric_disable(&self){if !self.inner.read().companion_cleric_enabled{return;}let mut inner=self.inner.write();if inner.companion_cleric_enabled{inner.companion_cleric_enabled=false;inner.companion_cleric_health=HashMap::new();inner.cleric_positions=HashMap::new();inner.cleric_own_position=None;}}
    pub fn companion_cleric_context(&self)->(Option<i32>,bool){let inner=self.inner.read();let map=inner.current_map_id;(map,map.is_some_and(companion_meter::dungeon_map))}
    pub fn companion_cleric_status(&self,connected:bool)->&'static str{
        let inner=self.inner.read();
        if !connected{return "Waiting for game packet connection"}
        if inner.login_started.is_some()||!inner.local_identity_from_game||inner.local_character_name.is_none(){return "Waiting for local character identity"}
        if inner.party_members.is_empty(){return "Waiting for packet party roster"}
        if !companion_roster_ready(&inner){return "Waiting for verified local party membership"}
        if inner.party_members.len()>6{return "Party roster exceeds supported size"}
        "Packet roster received"
    }
    pub fn companion_cleric_roster(&self,connected:bool)->Vec<serde_json::Value>{
        let mut inner=self.inner.write();
        if !connected || inner.login_started.is_some() || !inner.local_identity_from_game || !companion_roster_ready(&inner) || inner.party_members.is_empty() || inner.party_members.len()>6{
            inner.companion_cleric_enabled=false;
            inner.companion_cleric_health.clear();
            inner.cleric_positions.clear();
            inner.cleric_own_position=None;
            return Vec::new()
        }
        inner.companion_cleric_enabled=true;
        if inner.local_character_name.is_none(){return Vec::new()};
        let now=now_ms() as u64;
        let (party_gen,zone_gen,inst_gen,current_map)=(inner.party_generation,inner.zone_generation,inner.instance_generation,inner.current_map_id);
        // Drop observations from a previous party, map load or instance boundary.
        inner.companion_cleric_health.retain(|_,(_,_,_,dead,at,party,zone,inst,_)|*party==party_gen&&*zone==zone_gen&&*inst==inst_gen&&now.saturating_sub(*at)<=(if *dead{20000}else{10000}));
        inner.cleric_positions.retain(|_,(_,_,_,at,party,zone,inst)|*party==party_gen&&*zone==zone_gen&&*inst==inst_gen&&now.saturating_sub(*at)<=8000);
        if inner.cleric_own_position.is_some_and(|(_,at,party,zone,inst)|party!=party_gen||zone!=zone_gen||inst!=inst_gen||now.saturating_sub(at)>5000){inner.cleric_own_position=None;}
        let mut own_position=inner.cleric_own_position.filter(|(_,at,party,zone,inst)|*party==party_gen&&*zone==zone_gen&&*inst==inst_gen&&now.saturating_sub(*at)<=5000);
        let Some(own)=inner.local_character_name.as_deref() else{return Vec::new()};
        // The periodic party position feed can also contain our own stable roster identity.
        // Prefer the freshest same-context sample; it helps when the player is stationary.
        let own_party_sample=inner.party_members.get(own).filter(|m|m.server_id!=0&&m.dbid!=0).and_then(|m|inner.cleric_positions.get(&((u64::from(m.server_id)<<48)|(m.dbid&0x0000_ffff_ffff_ffff)))).copied()
            .filter(|(map,_,_,at,_,_,_)|current_map.and_then(|m|u32::try_from(m).ok())==Some(*map)&&now.saturating_sub(*at)<=5000);
        if let Some((_,_,pos,at,party,zone,inst))=own_party_sample{
            if own_position.is_none_or(|(_,old,_,_,_)|at>old){own_position=Some((pos,at,party,zone,inst));}
        }
        let mut members:Vec<_>=inner.party_members.iter().filter(|(name,_)|name.as_str()!=own).collect();
        members.sort_by(|a,b|a.1.slot.cmp(&b.1.slot).then_with(||a.0.cmp(b.0)));
        members.into_iter().map(|(name,member)|{
            let mut samples=inner.companion_cleric_health.iter().filter(|(id,(n,server,dbid,dead,at,party,zone,inst,_))|n==name&&member.dbid!=0&&*server==member.server_id&&*dbid==member.dbid&&*party==party_gen&&*zone==zone_gen&&*inst==inst_gen&&now.saturating_sub(*at)<=(if *dead{20000}else{10000})&&companion_member(&inner,**id)==Some(name.as_str()));
            let first=samples.next();let single=samples.next().is_none();let dead=if single{first.map(|(_,(_,_,_,dead,_,_,_,_,_))|*dead)}else{None};
            let hp_percent=if single && dead==Some(false){first.and_then(|(_,(_,_,_,_,_,_,_,_,pct))|*pct)}else{None};
            let key=if member.server_id!=0&&member.dbid!=0{Some((u64::from(member.server_id)<<48)|(member.dbid&0x0000_ffff_ffff_ffff))}else{None};
            let distance_m=key.and_then(|key|{
                let (map,instance,pos,at,party,zone,inst)=*inner.cleric_positions.get(&key)?;
                if own_party_sample.is_some_and(|(_,own_instance,_,_,_,_,_)|own_instance!=instance){return None}
                let (own_pos,own_at,own_party,own_zone,own_inst)=own_position?;
                if party!=party_gen||zone!=zone_gen||inst!=inst_gen||own_party!=party_gen||own_zone!=zone_gen||own_inst!=inst_gen{return None}
                if map==0||current_map.and_then(|m|u32::try_from(m).ok())!=Some(map){return None}
                if now.saturating_sub(at)>8000||now.saturating_sub(own_at)>5000{return None}
                let distance=pos.iter().zip(own_pos).map(|(a,b)|(*a-b).powi(2)).sum::<f32>().sqrt();
                distance.is_finite().then_some(distance/100.0)
            });
            // Summon Resurrection: 40 m. Range only, not cooldown or cast availability.
            let range=distance_m.map(|m|m<=40.0);
            let eligible=if dead==Some(true){distance_m.map(|m|m<=40.0)}else{None};
            serde_json::json!({"name":name,"position":range,"dead":dead,"eligible":eligible,"distance":distance_m,"hpPercent":hp_percent,"job":member.job.map(|j|format!("{j:?}"))})
        }).collect()
    }
    pub fn companion_notification_identity(`,'cleric roster identity');
 // Experimental passive party range, based on AVION2 documented wire layouts.
 d=replaceOnce(d,'    companion_cleric_enabled: bool,','    companion_cleric_enabled: bool,\n    cleric_positions: std::collections::HashMap<u64,(u32,u32,[f32;3],u64,u64,u64,u64)>,\n    cleric_own_position: Option<([f32;3],u64,u64,u64,u64)>,','cleric range fields');
 d=replaceOnce(d,'                companion_cleric_enabled: false,','                companion_cleric_enabled: false,\n                cleric_positions: std::collections::HashMap::new(),\n                cleric_own_position: None,','cleric range defaults');
 d=replaceOnce(d,'    pub fn companion_cleric_disable(',`    pub fn companion_cleric_packet(&self,op:[u8;2],body:&[u8]){
        let mut inner=self.inner.write();
        if !inner.companion_cleric_enabled{return}
        let now=now_ms() as u64;
        let (party_gen,zone_gen,inst_gen)=(inner.party_generation,inner.zone_generation,inner.instance_generation);
        let current_map=inner.current_map_id.and_then(|m|u32::try_from(m).ok());
        let u32at=|i:usize|->Option<u32>{Some(u32::from_le_bytes(body.get(i..i+4)?.try_into().ok()?))};
        let xyz=|i:usize|->Option<[f32;3]>{let p=[f32::from_bits(u32at(i)?),f32::from_bits(u32at(i+4)?),f32::from_bits(u32at(i+8)?)];p.iter().all(|v|v.is_finite()&&v.abs()<10_000_000.0).then_some(p)};
        let vi=|at:&mut usize|->Option<u64>{let mut v=0u64;for shift in (0..35).step_by(7){let b=*body.get(*at)?;*at+=1;v|=u64::from(b&127)<<shift;if b&128==0{return Some(v)}}None};
        match op {
            [0x1c,0x92]=>{
                if body.len()<49{return}
                let key=u64::from_le_bytes(body[..8].try_into().unwrap());
                let Some(map)=u32at(12)else{return};
                let Some(instance)=u32at(16)else{return};
                let Some(pos)=xyz(24)else{return};
                if map==0||current_map!=Some(map){inner.cleric_positions.remove(&key);return}
                let known=inner.party_members.values().any(|m|m.server_id!=0&&m.dbid!=0&&((u64::from(m.server_id)<<48)|(m.dbid&0x0000_ffff_ffff_ffff))==key);
                if !known{return}
                inner.cleric_positions.retain(|_,(_,_,_,at,party,zone,inst)|now.saturating_sub(*at)<=8000&&*party==party_gen&&*zone==zone_gen&&*inst==inst_gen);
                if inner.cleric_positions.len()>=32&&!inner.cleric_positions.contains_key(&key){inner.cleric_positions.clear();}
                inner.cleric_positions.insert(key,(map,instance,pos,now,party_gen,zone_gen,inst_gen));
            },
            [0x23,0x36] if body.first()==Some(&0)=>{inner.cleric_positions.clear();inner.cleric_own_position=None;},
            [0x1a,0x37]|[0x3c,0x37]|[0x3e,0x37]|[0x3f,0x37]|[0x40,0x37]=>{let mut i=0;let Some(id)=vi(&mut i)else{return};if inner.local_player_id!=Some(id as i64){return}let Some(&flags)=body.get(i)else{return};let offset=if op==[0x1a,0x37]{let expected=16+usize::from(flags&1!=0)+if flags&12!=0{9}else{0};if body.len()-i!=expected{return}2+usize::from(flags&1!=0)}else{if op!=[0x3c,0x37]&&body.len()-i!=16{return}1};if let Some(pos)=xyz(i+offset){inner.cleric_own_position=Some((pos,now,party_gen,zone_gen,inst_gen));}},
            [0x2a,0x38]=>{let mut i=0;let Some(id)=vi(&mut i)else{return};if inner.local_player_id!=Some(id as i64)||body.get(i)!=Some(&1){return}i+=1;let Some(&flags)=body.get(i)else{return};i+=1;if vi(&mut i).is_none(){return}i+=20;if vi(&mut i).is_none(){return}i+=2+if flags&2!=0{4}else{0};if let Some(pos)=xyz(i){inner.cleric_own_position=Some((pos,now,party_gen,zone_gen,inst_gen));}},
            _=>{}
        }
    }
    pub fn companion_cleric_disable(`,'cleric passive position decoder');
 prepared.set(streamPath,replaceOnce(prepared.get(streamPath),'        self.data_storage.note_hp(actor_id, hp_info.value);','        self.data_storage.note_hp_with_max(actor_id, hp_info.value, Some(hp_max_info.value));','cleric same-packet current and max HP'));
 p=prepared.get(pluginPath);
 p=replaceOnce(p,'        companion_party_notifications::observe(app,opcode,body);','        companion_party_notifications::observe(app,opcode,body);\n        if matches!(opcode,[0x1c,0x92]|[0x23,0x36]|[0x1a,0x37]|[0x3c,0x37]|[0x3e,0x37]|[0x3f,0x37]|[0x40,0x37]|[0x2a,0x38]) && plugin_on(app,"cleric-helper"){if let Some(s)=app.try_state::<AppState>(){if let Ok(op) = <[u8;2]>::try_from(opcode) { s.data_storage.companion_cleric_packet(op,body); }}}','cleric frame tap');
 prepared.set(pluginPath,p);
 prepared.set(dataPath,d);
}
import {applyWeeklyBossHp} from './weekly-boss-hp.mjs';
const weeklyHp=applyWeeklyBossHp(prepared.get(streamPath),prepared.get(dataPath),replaceOnce);
prepared.set(streamPath,weeklyHp.stream);
prepared.set(dataPath,weeklyHp.data);
import {applyCompanionPvp} from './pvp-attribution.mjs';
const kdaPath='src-tauri/src/combat/kda.rs', matchupPath='src-tauri/src/capture/matchup.rs';
const pvpPatch=applyCompanionPvp(prepared.get(dataPath),
    prepared.get(kdaPath)||fs.readFileSync(path.join(upstream,kdaPath),'utf8').replace(/\r\n/g,'\n'),
    prepared.get(matchupPath)||fs.readFileSync(path.join(upstream,matchupPath),'utf8').replace(/\r\n/g,'\n'),replaceOnce);
prepared.set(dataPath,pvpPatch.data);
prepared.set(kdaPath,pvpPatch.kda);
prepared.set(matchupPath,pvpPatch.matchup);
// Explicit group arrangement commands exist only while the toolbar is open.
{
 let layout=prepared.get(layoutPath);
 layout=replaceOnce(layout,'const BAR_HEIGHT: f64 = 72.0;','const BAR_HEIGHT: f64 = 142.0;','expanded arrangement toolbar');
 // The toolbar is initially hidden. Fit it in the target monitor's physical work area
 // before showing, including high-DPI displays where 960 logical pixels may exceed it.
 layout=replaceOnce(layout,'    if let (Some(screen), Ok(size)) = (screen, bar.outer_size()) {\n        let area = screen.work_area();',`    if let Some(screen) = screen {
        let area = screen.work_area();
        let scale = screen.scale_factor();
        let width = ((BAR_WIDTH * scale).round() as u32).min(area.size.width.max(1));
        let height = ((BAR_HEIGHT * scale).round() as u32).min(area.size.height.max(1));
        crate::platform::window::set_size(&bar, tauri::PhysicalSize::new(width, height).into());
        let size = tauri::PhysicalSize::new(width, height);`,'fit arrangement bar to target display');
 prepared.set(layoutPath,layout+"\n"+fs.readFileSync(path.join(root,'native/companion_arrange.rs'),'utf8'));
 let appSource=prepared.get(appKey);
 appSource=replaceOnce(appSource,'            crate::layout::layout_edit_start,','            crate::layout::layout_edit_start,\n            crate::layout::companion_arrange_list,\n            crate::layout::companion_arrange_group,','group arrangement commands');
 appSource=replaceOnce(appSource,'            // The layout editor: a piece let go snaps into place.','            if matches!(event,tauri::WindowEvent::ScaleFactorChanged{..}){crate::plugins::widgets::companion_recover_display_change(window.app_handle(),window.label());}\n            // The layout editor: a piece let go snaps into place.','event-driven display recovery');
 prepared.set(appKey,appSource);
}
// Session identity comes from an observed dungeon map load, never a time-gap guess.
{
 let d=prepared.get(dataPath);
 d=replaceOnce(d,'    zone_generation: u64,','    zone_generation: u64,\n    companion_visit_id: Option<String>,','dungeon visit identity');
 d=replaceOnce(d,'                zone_generation: 0,','                zone_generation: 0,\n                companion_visit_id: None,','dungeon visit default');
 d=replaceOnce(d,'        inner.zone_generation += 1;',`        inner.zone_generation += 1;
        inner.companion_visit_id=if inner.companion_mode&&(600_000..700_000).contains(&map_id){
            static VISIT_SEQ:std::sync::atomic::AtomicU64=std::sync::atomic::AtomicU64::new(0);
            Some(format!("{}-{}-{}",now_ms(),std::process::id(),VISIT_SEQ.fetch_add(1,std::sync::atomic::Ordering::Relaxed)))
        }else{None};`,'observed dungeon visit boundary');
 d=replaceOnce(d,'        inner.login_started=Some(now_ms());','        inner.login_started=Some(now_ms());\n        inner.companion_visit_id=None;','invalidate previous visit on login');
 d=replaceOnce(d,'        view["mapId"]=serde_json::json!(inner.current_map_id);','        view["mapId"]=serde_json::json!(inner.current_map_id);\n        if let Some(visit)=inner.companion_visit_id.as_ref(){view["visitId"]=serde_json::json!(visit);}','attach visit to encounter snapshot');
 d+=fs.readFileSync(path.join(root,'native/companion_visit_tests.rs'),'utf8');
 prepared.set(dataPath,d);
}
// Read-only boolean enablement checks occur on movement, cooldown and cast
// packets as well as the heartbeat. Avoid allocating an ID Vec/String for a
// predicate; the disabled set and loaded registry remain the source of truth.
{
 let p=prepared.get(pluginPath);
 p=replaceOnce(p,'    fn on_ids(&self, keep: impl Fn(&Loaded) -> bool) -> Vec<String> {',`    fn is_on(&self,id:&str)->bool {
        let off=self.off.read().unwrap_or_else(|p|p.into_inner());
        if off.contains(id){return false;}
        let loaded=self.loaded.read().unwrap_or_else(|p|p.into_inner());
        loaded.iter().any(|entry|entry.manifest.id==id)
    }

    fn on_ids(&self, keep: impl Fn(&Loaded) -> bool) -> Vec<String> {`,'allocation-free assistant check');
 p=replaceOnce(p,'    host(app).is_ok_and(|h| !h.on_ids(|l| l.manifest.id == id).is_empty())','    app.try_state::<Arc<PluginHost>>().is_some_and(|host|host.is_on(id))','boolean assistant check');
 p=replaceOnce(p,'&& plugin_on(app,"cleric-helper"){if let Some(s)=app.try_state','&& self.is_on("cleric-helper"){if let Some(s)=app.try_state','cleric movement gate');
 p=replaceOnce(p,'if opcode==[2,0x38] && plugin_on(app,"dps-meter")','if opcode==[2,0x38] && self.is_on("dps-meter")','meter cast gate');
 p=replaceOnce(p,'if companion_cooldowns::wanted(opcode) && plugin_on(app,"heal-alert")','if companion_cooldowns::wanted(opcode) && self.is_on("heal-alert")','cooldown packet gate');
 p+=`
#[cfg(test)]
#[test]
fn companion_plugin_enablement_matches_registry(){
    let host=PluginHost::default();
    let entries=["dps-meter","cleric-helper","heal-alert"];
    {
        let mut loaded=host.loaded.write().unwrap();
        for id in entries {
            loaded.push(Loaded {
                manifest:serde_json::from_value(serde_json::json!({"id":id,"name":id,"version":"1.0.0","apiVersion":1})).unwrap(),
                dir:PathBuf::new(),decoders:Vec::new(),decoder_index:Default::default(),reviewed:false
            });
        }
    }
    for mask in 0..8 {
        {
            let mut off=host.off.write().unwrap();
            off.clear();
            for (i,id) in entries.iter().enumerate(){if mask&(1<<i)!=0{off.insert(id.to_string());}}
        }
        for id in ["dps-meter","cleric-helper","heal-alert","missing"] {
            assert_eq!(host.is_on(id),!host.on_ids(|l|l.manifest.id==id).is_empty());
        }
    }
    host.off.write().unwrap().clear();
    host.loaded.write().unwrap().clear();
    assert!(!host.is_on("dps-meter"));
}
`;
 prepared.set(pluginPath,p);
}

// Opt-in Windows media sessions, scoped to the DPS Meter settings and its
// existing meter window. A separate event never replaces the combat cache.
prepared.set("src-tauri/src/plugins/companion_music.rs",fs.readFileSync(path.join(root,"native/companion_music.rs"),"utf8"));
prepared.set(memoryCargoPath,replaceOnce(prepared.get(memoryCargoPath),'    "Media_Ocr",','    "Media_Ocr",\n    "Media_Control",',"music-only WinRT API"));
prepared.set(pluginPath,replaceOnce(prepared.get(pluginPath),'pub(crate) mod companion_standby_photo;','pub(crate) mod companion_standby_photo;\npub(crate) mod companion_music;',"music service module"));
prepared.set(pluginPath,replaceOnce(prepared.get(pluginPath),'    if !enabled {\n        widgets::close_all(app,id);','    if !enabled {\n        if id=="dps-meter" {companion_music::stop(app);}\n        widgets::close_all(app,id);',"stop media when assistant disabled"));
prepared.set(appKey,replaceOnce(prepared.get(appKey),'            crate::plugins::companion_standby_photo::plugin_companion_standby_photo,','            crate::plugins::companion_standby_photo::plugin_companion_standby_photo,\n            crate::plugins::companion_music::plugin_companion_music,',"register music opt-in command"));
prepared.set(framePath,replaceOnce(prepared.get(framePath),'      "standby.photo": () => {',`      "music.enabled": ([enabled]) => {
        if (id !== "dps-meter" || !docked || !allowed("storage")) throw Error("Music integration is unavailable");
        return call("plugin_companion_music", { enabled: enabled === true });
      },
      "standby.photo": () => {`,"scoped music settings bridge"));
prepared.set(sdkPath,replaceOnce(prepared.get(sdkPath),'    chooseStandbyPhoto: () => call("standby.photo", []),','    chooseStandbyPhoto: () => call("standby.photo", []),\n    musicEnabled: enabled => call("music.enabled", [enabled === true]),',"music settings SDK"));
prepared.set(profilePath,replaceOnce(prepared.get(profilePath),'    let (id, name) = widget_of(&window)?;\n     if id=="hidden-cube-radar"&&name=="navigation"',`    let (id, name) = widget_of(&window)?;
     if id=="dps-meter"&&name=="meter"&&matches!(data.get("action").and_then(Value::as_str),Some("music-sync"|"music-control")){
        return super::companion_music::widget_request(&app,&data,widget_locked(&app,&id,&name));
     }
     if id=="hidden-cube-radar"&&name=="navigation"`,"session-specific music widget controls"));
const mediaWidgetPath="public/src/js/pluginWidget.js";
prepared.set(mediaWidgetPath,replaceOnce(prepared.get(mediaWidgetPath)||fs.readFileSync(path.join(upstream,mediaWidgetPath),"utf8").replace(/\r\n/g,"\n"),'    if (payload.event === "widget" || payload.event === "locked" || payload.event === "language" || payload.event === "clock") {','    if (payload.event === "widget" || payload.event === "locked" || payload.event === "language" || payload.event === "clock" || (id === "dps-meter" && name === "meter" && payload.event === "companionMusic")) {',"isolated media event delivery"));

// Optional anonymous usage statistics; no dependency or new capture pipeline.
prepared.set(libPath,prepared.get(libPath)+'\n#[cfg(feature = "online")]\nmod companion_analytics;\n');
prepared.set('src-tauri/src/companion_analytics.rs',fs.readFileSync(path.join(root,'native/companion_analytics.rs'),'utf8'));
prepared.set(appKey,replaceOnce(prepared.get(appKey),'            crate::companion_updates::start(app.handle().clone());','            crate::companion_updates::start(app.handle().clone());\n            #[cfg(feature = "online")]\n            crate::companion_analytics::start(app.handle().clone());','analytics startup'));
prepared.set(appKey,replaceOnce(prepared.get(appKey),'            crate::companion_updates::companion_update_status,','            crate::companion_updates::companion_update_status,\n            #[cfg(feature = "online")]\n            crate::companion_analytics::companion_analytics_consent,','analytics consent command'));
prepared.set(dataPath,replaceOnce(prepared.get(dataPath),'    pub fn append_damage(&self, pdp: ParsedDamagePacket) {','    pub fn append_damage(&self, pdp: ParsedDamagePacket) {\n        #[cfg(feature = "online")]\n        crate::companion_analytics::note_damage();','local analytics combat deferral'));
// Global Dec 30 late compatibility fixes, applied after the other capture patches.
import {applyOutlandFollowup} from './outland-followup.mjs';
const deathRecapPath='src-tauri/src/combat/death_recap.rs';
const outlandPatch=applyOutlandFollowup(prepared.get(dataPath),prepared.get(streamPath),
    prepared.get(deathRecapPath)||fs.readFileSync(path.join(upstream,deathRecapPath),'utf8').replace(/\r\n/g,'\n'),replaceOnce);
prepared.set(dataPath,outlandPatch.data);
prepared.set(streamPath,outlandPatch.stream);
prepared.set(deathRecapPath,outlandPatch.recap);
// Dec 31 follow-up; bounded existing capture and overlay paths.
{
 let d=prepared.get(dataPath);
 d=replaceOnce(d,'        // Not damage: a spirit and its owner naming each other.',`
        // Heal-only NPC skills from the client effect table (Skeeve Dec 30).
        if inner.companion_mode && inner.mob_storage.contains_key(&target_id)
            && matches!(skill_code, 1000790 | 1001030 | 1001040 | 1001300 | 1010000 | 1214460 | 1215920 | 1216080 | 1216230 | 1216330 | 1216620 | 1216860 | 1217320 | 1217460 | 1217980 | 1218745 | 1219045 | 1220140 | 1220570 | 1221490 | 1221760 | 1222670 | 1222790 | 1223030 | 1223520 | 1223750 | 1224365 | 1224410 | 1224730 | 1225210 | 1225330 | 1225370 | 1226010 | 1227100 | 1227650 | 1228850 | 1232230 | 1233020 | 1235120 | 1236460 | 1237140 | 1238550 | 1239620 | 1240580 | 1241230 | 1242730 | 1242900 | 1243520 | 1243580 | 1500290 | 1503310 | 1503810 | 1601837 | 1602662 | 1604501 | 1607025 | 1610101 | 1801892 | 1804427 | 1900306 | 1900465 | 1900514 | 1900908 | 1900910 | 1900911 | 1910071 | 1910121 | 1910412 | 1980200 | 1980230 | 1980410 | 1990000) {return;}

        // Not damage: a spirit and its owner naming each other.`,'NPC healing exclusion');
 d=replaceOnce(d,'    pub fn companion_map_id(&self) -> Option<i32> {',`    pub fn companion_boss_engagement(&self,id:i32,engaged:bool){
        let mut inner=self.inner.write();
        if inner.boss_entity_ids.contains(&id){if let Some(m)=inner.companion_meter.as_mut(){m.boss_engagement(id,engaged);}}
    }
    pub fn companion_capture_gap(&self){if let Some(m)=self.inner.write().companion_meter.as_mut(){m.capture_gap(now_ms());}}
    pub fn companion_map_id(&self) -> Option<i32> {`,'boss engagement and capture gap');
 d=replaceOnce(d,'        inner.authoritative_name_ids.insert(uid);\n        append_nickname_inner_with_force(&mut inner, uid, nickname, true);\n        rebind_roster_after_naming',`        if inner.companion_mode && inner.nickname_storage.get(&uid).is_some_and(|old|old!=nickname){inner.actor_jobs.remove(&uid);}
        inner.authoritative_name_ids.insert(uid);
        append_nickname_inner_with_force(&mut inner, uid, nickname, true);
        rebind_roster_after_naming`,'invalidate recycled class');
 prepared.set(dataPath,d);
 let s=prepared.get(streamPath);
 s=replaceOnce(s,'        self.parse_map_load_packet(packet);',`        self.parse_map_load_packet(packet);
        let n=read_varint(packet,0).length;
        if n>0 && packet.get(n as usize..n as usize+2)==Some(&[0x21,0x8d][..]){
            let at=n as usize+2;let id=read_varint(packet,at);
            if id.length>0&&id.value>0{
                let body=packet.get(at+id.length as usize..).unwrap_or_default();
                if body==[0,0]{self.data_storage.companion_boss_engagement(id.value,false);}
                else if body.len()==10&&body.starts_with(&[1,1]){self.data_storage.companion_boss_engagement(id.value,true);}
            }
        }`,'confirmed boss engage/disengage frames');
 s+="\n// Anonymized ten-seat Normal Ludra capture from nicholascostadev/aion-companion-public PR #38.\n// Other difficulties use synthetic dungeon-ID substitutions; class 46 is a synthetic edit.\n#[cfg(test)]\n#[test]\nfn companion_ludra_ten_seat_roster_and_brawler_self_profile(){\n    let hex=\"029707000000204c756472612074657374206c6f626279202020202020202020202020202020200a122809000003915f010000007a05ff01020a1c01915f010000007a0504503031780e0000002d0000009d0b00007a0531110459410300000000000102010000008f0000000000000001011c02925f010000007e0506503032787878090000002d0000002a0c00007e05311101b85b0300000000000102010000009f0000000000000001011e03935f0100000063090450303378100000002d000000ac0b000063093111026e1e0300000000000102010000005d0000000000000001011e04945f010000007b050a50303478787878787878220000002d000000190b00007b0531110378f8020000000000010201000000590000000000000001021e05955f010000007905065030357878781e0000002d0000009c0c0000ff79053111039d53030000000000010201000000530100000000000001011e06965f010000006309085030367878787878070000002d0000006a0b00006309311101d0f3020000000000010201000000570000000000000001011e07975f0100000063090750303778787878140000002d0000005e0b00006309311102b431030000000000010201000000bb0000000000000001011c08985f010000007a050750303878787878120000002d000000860b00007a053111025ce1020000000000010201000000980000000000000001011e09995f010000007a05085030397878787878210000002d0000009d0b00007a053111031ffc020000000000010201000000ef0000000000000001011c0a9a5f0100000065090b5031307878787878787878240000002d000000a10b0000016509311103d7eb0200000000000102010000003e0000000000000001010009\";\n    let original:Vec<u8>=(0..hex.len()).step_by(2).map(|i|u8::from_str_radix(&hex[i..i+2],16).unwrap()).collect();\n    for map in [600081u32,600082,600083]{\n        let mut data=original.clone();\n        let dungeon_at=2+4+1+usize::from(data[6])+1;\n        data[dungeon_at..dungeon_at+4].copy_from_slice(&map.to_le_bytes());\n        let initial=parse_party_roster_at(&data,2).unwrap();\n        let first=initial.name_fields[0].end;\n        data[first..first+4].copy_from_slice(&46u32.to_le_bytes());\n        let roster=parse_party_roster_at(&data,2).unwrap();\n        assert_eq!(roster.dungeon_id,map as i32);\n        assert!(roster.complete);\n        assert_eq!(roster.members.len(),10);\n        assert!(roster.members.iter().enumerate().all(|(i,(_,m))|usize::from(m.slot)==i+1));\n        assert_eq!(roster.members[0].1.job,Some(JobClass::Fighter));\n    }\n    for code in 45u32..=48{\n        let mut profile=1304u16.to_le_bytes().to_vec();profile.extend(code.to_le_bytes());\n        assert_eq!(self_profile(&profile,0),Some((1304,Some(JobClass::Fighter))));\n    }\n}\n";
 prepared.set(streamPath,s);
 let j=prepared.get(jobClassPath);
 j=replaceOnce(j,'    pub fn convert_from_skill(skill_code: i32) -> Option<JobClass> {','    pub fn convert_from_skill(skill_code: i32) -> Option<JobClass> {\n        // Predation is shared: retain damage, never infer its class.\n        if skill_code / 10_000 == 1134 {return None;}','shared Predation class inference');
 j+='\n#[cfg(test)]\n#[test]\nfn companion_shared_predation_is_not_a_class(){assert!(JobClass::convert_from_skill(11340028).is_none());assert_eq!(JobClass::convert_from_skill(17010000),Some(JobClass::Cleric));}\n';
 prepared.set(jobClassPath,j);
 let c=prepared.get(pingDispatchPath);
 c=replaceOnce(c,'                if !contains_any(&cap.data, &COMBAT_SIGNATURES) {\n                    continue;\n                }','                let key=(cap.src_port.min(cap.dst_port),cap.src_port.max(cap.dst_port));\n                if !contains_any(&cap.data, &COMBAT_SIGNATURES) && !assemblers.contains_key(&key) {continue;}','retain continuation of candidate stream');
 c=replaceOnce(c,'                slot.0 += 1;\n                slot.1 = now;\n            }\n\n            // A flow locks','                if contains_any(&cap.data,&COMBAT_SIGNATURES){slot.0 += 1;slot.1 = now;}\n            }\n\n            // A flow locks','candidate signature rate remains strict');
 c=replaceOnce(c,'                        assembler.lose_bytes();','                        if !unlocked {self.data_storage.companion_capture_gap();}\n                        assembler.lose_bytes();','mark confirmed capture gaps');
 prepared.set(pingDispatchPath,c);
}
// Apply the explicitly announced remote class after recycled entity cleanup.
{
 let d=prepared.get(dataPath);
 d=replaceOnce(d,'    pub fn note_player_profile(&self, id: i32, profile: death_recap::Profile) {\n        self.death_recaps.lock().note_profile(id, profile);',`    pub fn note_player_profile(&self, id: i32, profile: death_recap::Profile) {
        {
            let mut inner=self.inner.write();
            if inner.companion_mode && inner.local_player_id!=Some(i64::from(id))
                && inner.authoritative_name_ids.contains(&id)
                && profile.name.as_ref().is_some_and(|name|inner.nickname_storage.get(&id)==Some(name)) {
                if let Some(job)=profile.class {inner.actor_jobs.insert(id,job);}
            }
        }
        self.death_recaps.lock().note_profile(id, profile);`,'authoritative remote spawn class');
 d+=`\n#[cfg(test)]
#[test]
fn companion_spawn_class_after_recycled_entity(){
 let s=DataStorage::new();s.enable_companion_mode();
 s.append_nickname_authoritative(102,"Old");
 s.inner.write().actor_jobs.insert(102,JobClass::Cleric);
 s.note_player_spawn(102);s.append_nickname_authoritative(102,"New");
 s.note_player_profile(102,death_recap::Profile{name:Some("New".into()),class:Some(JobClass::Fighter),..Default::default()});
 assert_eq!(s.inner.read().actor_jobs.get(&102),Some(&JobClass::Fighter));
 s.note_player_profile(102,death_recap::Profile{name:Some("Old".into()),class:Some(JobClass::Cleric),..Default::default()});
 assert_eq!(s.inner.read().actor_jobs.get(&102),Some(&JobClass::Fighter));
}\n`;
 prepared.set(dataPath,d);
 let stream=prepared.get(streamPath);
 stream=replaceOnce(stream,'        self.data_storage.note_player_profile(actor_id, profile);\n        // 45/44 36 player spawn is an authoritative id↔name source.','        // 45/44 36 player spawn is an authoritative id↔name source.','move spawn profile after entity cleanup');
 stream=replaceOnce(stream,'            .append_nickname_authoritative(actor_id, &sanitized);','            .append_nickname_authoritative(actor_id, &sanitized);\n        self.data_storage.note_player_profile(actor_id, profile);','apply spawn class after authoritative naming');
 prepared.set(streamPath,stream);
}
// Conservative capture recovery, exclusively within the opt-in native meter.
{
 let d=prepared.get(dataPath);
 d=replaceOnce(d,'        let target_id = pdp.target_id();\n        let companion_skip_abyss_damage=', `        let target_id = pdp.target_id();
        // A late-started Ludra actor needs a recent local attack AND three
        // distinct map-specific boss skill families. Never modify shared NPC
        // identity, raid callouts, HP or the legacy meter from this inference.
        if inner.companion_meter.is_some()&&pdp.total_damage()>0&&matches!(inner.current_map_id,Some(600081..=600083)){
            let map=inner.current_map_id.unwrap();
            let unknown=|id:i32|!inner.mob_storage.contains_key(&id)&&!inner.known_player_ids.contains(&id)&&!inner.summon_storage.contains_key(&id)&&!inner.confirmed_summon_ids.contains(&id)&&!inner.summon_spawn_ids.contains(&id);
            let own_attack=inner.local_player_id==Some(i64::from(actor_id))&&unknown(target_id)&&is_player_skill(skill_code)&&!pdp.is_dot();
            let boss_hit=inner.local_player_id==Some(i64::from(target_id))&&unknown(actor_id)&&!pdp.is_dot();
            if let Some(m)=inner.companion_meter.as_mut(){if own_attack{m.note_unknown_ludra_target(map,target_id,pdp.timestamp());}if boss_hit{m.infer_ludra_boss(map,actor_id,skill_code,pdp.timestamp());}}
        }
        // Hold only post-spawn, explicitly typed, unlinked player-skill summons.
        // Reuse the existing 128-hit/3-second pending limit, never count them
        // until a confirmed owner later lands an eligible hit on this target.
        if inner.companion_meter.as_ref().is_some_and(|m|m.is_summon_candidate(actor_id,pdp.timestamp()))&&
           !inner.summon_storage.contains_key(&actor_id)&&!inner.known_player_ids.contains(&actor_id)&&!inner.despawned_summon_ids.contains(&actor_id)&&owner_link(skill_code,actor_id,target_id).is_none()&&is_player_skill(skill_code)&&pdp.total_damage()>0&&
           inner.mob_storage.contains_key(&target_id)&&!inner.known_player_ids.contains(&target_id)&&!inner.summon_storage.contains_key(&target_id){
            let npc=inner.mob_storage[&target_id];let boss=inner.boss_entity_ids.contains(&target_id);
            let dummy=inner.training_dummy_ids.contains(&target_id)||inner.hp_reset_dummy_ids.contains(&target_id);
            let abyss=matches!(inner.current_map_id,Some(20..=23));
            if !dummy&&inner.companion_meter_policy.eligible(inner.current_map_id,dummy,boss){
                let h=companion_meter::Hit{target:target_id,npc,actor:actor_id,name:String::new(),job:String::new(),cp:None,own:false,at:pdp.timestamp(),skill:skill_code,dot:pdp.is_dot(),amount:pdp.total_damage(),crit:pdp.is_crit(),dummy};
                if let Some(m)=inner.companion_meter.as_mut(){m.note_unresolved_decoded(h,pdp.multi_hit_count().max(0) as u32,boss,abyss,Some(companion_meter::DecodedHit::from_packet(&pdp)));}
            }
        }
        let companion_skip_abyss_damage=`,'bounded late boss and summon evidence');
 d=replaceOnce(d,'    if let Some(m)=inner.companion_meter.as_mut(){m.discard_unresolved_actor(summon);}',`    let resolved_owner=summon_resolver::resolve(owner,&inner.summon_storage);
    if let Some(m)=inner.companion_meter.as_mut(){m.confirm_summon_owner(summon,resolved_owner,now_ms());}`,'confirmed ownership rekeys pending hits');
 d=replaceOnce(d,'        self.stagger.lock().note_break(entity, now_ms());',`        let at=now_ms();
        self.stagger.lock().note_break(entity, at);
        if let Some(m)=self.inner.write().companion_meter.as_mut(){m.stagger_break(entity,at);}`,'observed stagger break boundary');
 d=replaceOnce(d,'        self.stagger.lock().note_gauge(entity, max, rest, status, now_ms());',`        let at=now_ms();
        self.stagger.lock().note_gauge(entity, max, rest, status, at);
        if max>0&&rest>=max{if let Some(m)=self.inner.write().companion_meter.as_mut(){m.stagger_end(entity,at,true);}}`,'close on observed gauge refill');
 d=replaceOnce(d,'fn forget_entity(inner: &mut Inner, id: i32) {','fn forget_entity(inner: &mut Inner, id: i32) {\n    if let Some(m)=inner.companion_meter.as_mut(){m.forget_actor_evidence(id);}','invalidate evidence on entity reuse');
 d=replaceOnce(d,'        if inner.summon_storage.contains_key(&id) {\n            inner.despawned_summon_ids.insert(id);','        if let Some(m)=inner.companion_meter.as_mut(){m.boss_disappeared(id,now_ms());}\n        if inner.summon_storage.contains_key(&id) {\n            inner.despawned_summon_ids.insert(id);','visibility loss is not a kill');
 prepared.set(dataPath,d);
 let stream=prepared.get(streamPath);
 stream=replaceOnce(stream,'        let is_summon = kind == 0x5F;',`        let is_summon = kind == 0x5F;
        if matches!(kind,0x5F|0x1F|0x1D|0x5D){self.data_storage.companion_summon_candidate(real_actor_id);}`,'explicit summon family evidence after NPC exclusion');
 prepared.set(streamPath,stream);
}
brandRuntime(upstream,prepared);
// A successful close response must mean the Windows surface was actually hidden.
const checkedClosePath="src-tauri/src/plugins/widgets.rs";
let checkedClose=prepared.get(checkedClosePath);
const closeAt=checkedClose.indexOf("pub fn plugin_widget_close(");
if(closeAt<0)throw Error("widget close command missing");
const closeHide="        crate::platform::window::hide_in_place(&widget);";
const hideAt=checkedClose.indexOf(closeHide,closeAt);
if(hideAt<0)throw Error("widget close hide missing");
checkedClose=checkedClose.slice(0,hideAt)+closeHide+'\n        #[cfg(target_os="windows")]\n        if widget.is_visible().map_err(|e|e.to_string())? {return Err("Overlay is still visible; close will be retried.".into());}'+checkedClose.slice(hideAt+closeHide.length);
prepared.set(checkedClosePath,checkedClose);
for(const [name,data] of prepared)fs.writeFileSync(path.join(upstream,name),data);
console.log('Prepared '+prepared.size+' files at upstream '+actual);
