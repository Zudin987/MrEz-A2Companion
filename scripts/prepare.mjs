import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const upstream=path.resolve(process.argv[2] || path.join(root,'.upstream'));
const pin="652a6da5bdf4acfb66135d5aee1db8e7a03c52c7";
const actual=execFileSync('git',['-C',upstream,'rev-parse','HEAD'],{encoding:'utf8'}).trim();
if(actual!==pin) throw new Error('Wrong upstream commit: '+actual);
const patches={
  "src-tauri/src/combat/data_storage.rs": [
    [
      "    pub fn current_dungeon_id(&self) -> i32 {",
      "    /// Companion's native decoder gate uses the observed map, not a guessed dungeon.\n    pub fn companion_map_id(&self) -> Option<i32> {\n        self.inner.read().current_map_id\n    }\n\n    pub fn current_dungeon_id(&self) -> i32 {"
    ]
  ],
  "src-tauri/src/plugins/mod.rs": [
    [
      "use decoder::{Decoder, DecoderSpec};",
      "use decoder::{Decoder, DecoderSpec};\nmod companion_policy;"
    ],
    [
      "    data: Value,\n}\n\n/// Decoded events reach",
      "    data: Value,\n    wire_bytes: usize,\n}\n\nfn companion_enqueue(pending: &mut Vec<Pending>, item: Pending) {\n    static DROPPED: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);\n    let priority = companion_policy::map_event(&item.event);\n    let mut bytes: usize = pending.iter().map(|p| p.wire_bytes).sum();\n    if item.wire_bytes <= companion_policy::MAX_EVENT_BYTES {\n        if priority {\n            while !pending.is_empty() && !companion_policy::fits(pending.len(), bytes, item.wire_bytes) {\n                let i = pending.iter().position(|p| !companion_policy::map_event(&p.event)).unwrap_or(0);\n                bytes = bytes.saturating_sub(pending.remove(i).wire_bytes);\n                let n = DROPPED.fetch_add(1, Ordering::Relaxed) + 1;\n                if n.is_power_of_two() { tracing::warn!(\"Companion: decoder queue dropped {n} events (map priority)\"); }\n            }\n        }\n        if companion_policy::fits(pending.len(), bytes, item.wire_bytes) {\n            pending.push(item);\n            return;\n        }\n    }\n    let n = DROPPED.fetch_add(1, Ordering::Relaxed) + 1;\n    if n.is_power_of_two() { tracing::warn!(\"Companion: decoder queue dropped {n} events (bounded queue)\"); }\n}\n\n/// Decoded events reach"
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
      "            let settings = Settings::new(app_data_dir.clone());\n            // Independent profile. Never read the original meter's settings or account.\n            settings.set(\"dpsMeter.showMeter\", \"false\");\n            settings.set(\"dpsMeter.shareData\", \"false\");\n            settings.set(\"dpsMeter.newInstall\", \"false\");\n            settings.set(crate::plugins::DEV_MODE_KEY, \"true\");\n            let folders: Vec<String> = [\"boss-telegraph\", \"heal-alert\", \"objective-tracker\", \"black-cloud-cards\"].iter()\n                .map(|id| app_data_dir.join(\"custom_plugins\").join(id))\n                .filter(|p| p.join(\"manifest.json\").is_file())\n                .map(|p| p.to_string_lossy().into_owned()).collect();\n            settings.set(crate::plugins::DEV_FOLDERS_KEY, &serde_json::to_string(&folders).unwrap_or_else(|_| \"[]\".into()));"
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
      ".tooltip(\"MrEz A2Companion\")"
    ],
    [
      "text(&[\"settings\", \"keybind\", \"toggle\"], \"Show/Hide window\"),",
      "\"Open Companion settings\".into(),"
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
const name='src-tauri/tauri.conf.json';
const config=JSON.parse(fs.readFileSync(path.join(upstream,name),'utf8'));
config.productName='MrEz A2Companion';
config.identifier='com.mrez.a2companion';
config.version='0.1.0';
config.mainBinaryName='MrEz-A2Companion';
config.app.windows[0].title='MrEz A2Companion';
config.app.windows[0].visible=false;
config.bundle.targets=['nsis'];
delete config.bundle.windows.wix;
prepared.set(name,JSON.stringify(config,null,2)+'\n');
prepared.set('src-tauri/src/plugins/companion_policy.rs',fs.readFileSync(path.join(root,'native/companion_policy.rs'),'utf8'));
for(const [name,data] of prepared)fs.writeFileSync(path.join(upstream,name),data);
console.log('Prepared '+prepared.size+' files at upstream '+actual);
