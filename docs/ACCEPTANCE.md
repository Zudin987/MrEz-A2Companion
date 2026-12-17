# Release acceptance

The Windows build, browser regression, clean and upgrade installed-app checks, installer checksum and corresponding-source verification must pass on the exact main release commit before publication. Signed releases require a trusted publisher signature. Explicitly authorized unsigned releases follow the migration policy below and must never expose the legacy updater asset name. Automated fixtures are not proof of live AION 2 compatibility.

## Installation and workspace

- Clean install and upgrade from the previous release. Confirm all nine assistants load, saved preferences, history, custom presets, overlay positions and voice packs survive.
- Verify updater checksum, restart, tray operation, exit confirmation, focus restoration and error recovery.
- Check small and large windows, DPI scaling (100%, 125%, 150%), Alt+Enter, Alt+Tab, minimize and game exit. Confirm overlay locks, visibility overrides, page navigation and keyboard controls.
- Validate required GPL notices, asset redistribution permissions, complete corresponding source, and installer digest and Authenticode signature. Feature-branch builds can be unsigned for testing. Signed public releases require a valid signature; v1.3.1 through v1.3.3 may use `MrEz-A2Companion-x64-unsigned-manual-setup.exe`; v1.3.4 onward follow the explicit opt-in policy below. Never provide the signed/legacy filename for an unsigned release.
- The automated installation jobs launch the candidate on a clean Windows runner and upgrade the pinned public v1.3.0 installer with known preferences, presets and a fight archive. The candidate must emit both runner-only readiness files (completed native host startup and a visible settings IPC registry read with all nine error-free assistants), and remain alive after readiness. Debug log output is retained for diagnosis but is intentionally lossy and is not a candidate readiness gate. Keep manual tests for real user desktops, UAC and interrupted updates.
- If using a Windows code-signing PFX, configure `COMPANION_SIGNING_PFX_BASE64` and `COMPANION_SIGNING_PFX_PASSWORD` as Actions secrets. The build imports the certificate only on the runner and uses the Windows certificate store to sign. Keep private material out of the repository.

## Live gameplay

- **DPS Meter:** compare solo and party PvE records with in-game Combat Analysis; verify own/party identity, CP, skill names, damage, misses, resists, target changes, attempt results, history, and standby. Test disable/re-enable and character switching.
- **Raid Assistant:** supported maps and difficulties, mechanic callouts, offline voices, timing, overlapping alerts and Ludra Bingo. Verify Season 2 changes before altering mappings.
- **Cooldown & Buff Tracker:** independently enable modes, discover local skills/effects, select entries, compare actual charge and buff timers, test popup-only and persistent overlays, lock, character changes and stale data. Estimated recovery must remain marked.
- **Objective Overlay:** local HP only; supported Abyss, Ludra and Sanctuary objectives, manual pin, dismissal, stale and defeated states; no fabricated HP.
- **Black Cloud Shop:** align badges, capture grid and purchase panel, verify Special/Pets/Skins, purchase transitions, resize, DPI, focus loss, unknown frames and Abyss gating.
- **Hidden Cube:** key counts, eligible nearest target, radar direction, dismiss/undo, sound, travel, re-entry after Abyss and game exit.
- **Event Timers:** local map readings, server-specific caches, region and reset schedules, possible/confirmed Invasions, pinned order and configurable lead times. Test community reports enabled and disabled.
- **Performance:** compare ping/FPS, administrator requirement, missing samples, midnight and history retention; disable daily recording and verify independent meter telemetry.

- **Combat Pulse (Floater):** personal damage, fixed stack, grouping, effects, preview pause/visibility and Ctrl+K jumps into the generated controls. Verify cosmetic pressure handling does not affect DPS records.

## Sustained memory and CPU

Collect at least two representative 60–120 minute crowded Abyss sessions using `Measure-Companion-Memory.ps1`. Include combat, map changes, idle recovery, FPS capture on/off and assistant enable/disable cycles. Review host and WebView private memory, CPU, handles, queue sizes and dropped events. Bounded assistant collections do not establish that every inherited capture or identity cache is bounded.

Retain results locally and compare against the preceding version. Run the same scenario, duration and sample interval on the baseline and candidate. Use `-BudgetMiB 500 -EnforceBudget` for the candidate; check private memory peak, p95, CPU, incomplete observations and first-to-last change. A disappearing host or multiple simultaneous hosts outside an upgrade run must not count as successful verification. Do not claim production stability or memory savings solely from CI.

## Premium workspace

- Verify Ctrl+K navigation, optional quick setup, last-page restore, deduplicated errors, unchanged control focus, settings retry, appearance undo and responsive settings jumps. In layout mode, test native drag, grid snapping and cancel/restore with previously opened overlays. Verify that per-assistant locks and positions survive restarts. New overlay previews and multiple saved arrangements are not assumed.

- Workspace backup: export and review on/off and visibility choices; reject invalid or duplicate IDs; simulate a failed native write and confirm unchanged controls roll back. Restore does not copy history, calibration or appearance. Verify selected-only tracker filtering and explicit test alerts; export performance CSV with missing measurements left blank.

- Raid: simulate a failed lock request, confirm last native lock state restored; map changes must not interrupt an active library control. Objective: stale/out-of-view HP must be clearly labelled and never display an active kill ETA. Cube: explicit recovery restarts the radar without preview data. Shop: cancel capture during the countdown and verify the existing calibration stays intact; inspect grid/purchase/unknown status and ensure no additional capture polling outside live shop sessions.

- Layout profiles: save and apply visible free-position overlays, validate negative coordinates on secondary displays, unplug a monitor and recover positions. Shop badges and hidden windows are deliberately excluded from immediate moves. Verify lock, scale, history and calibrated shop positions are unchanged. Test corrupted local profile storage and reject duplicate names.

- Diagnostics shows entry counts only (names, mobs, HP caches, etc.); compare counts and process private memory across sustained sessions. Companion no longer stores legacy inferred power samples; verify current stated combat power is unaffected. Test toolbar snap/grid errors and rapid repeated clicks. Toolbar has no polling loop.


## Fight history and Abyss regression

- Exercise a failed fight-index write, a partial deletion and an interrupted overwrite. The archived payload and old index should reconcile at startup. Existing keys and saved fight contents remain readable. On the overhaul candidate, verify 250→1,000 records, 32 pending final slots, full archive and recovery quota, restart replay, deletion, retention and shutdown acknowledgement separately. Confirm that protected queue saturation is reported, not silently ignored.
- The synthetic Abyss test checks sustained entity churn and protects local identity, identified party members, recent bosses and live objective HP. Record independent live Windows CPU/private memory, native entity counters and queue drops during crowded Abyss. Include an idle interval before entry and recovery after exiting. Use the sampler’s `idle`, `abyss` and `recovery` scenario field for separate recordings so the p95 and one-core CPU summaries identify the measured phase. A bounded native cache test cannot measure the WebView process tree or establish live parser accuracy.

### Unsigned update migration (v1.3.3 onward)

The v1.3.3 bootstrap remains manual-only. From v1.3.4, unsigned releases may use only `MrEz-A2Companion-x64-unsigned-opt-in-setup.exe` (never the signed/legacy name). On a confirmed unsigned installation, explicit local unsigned-update consent is off by default and separate from automatic-install permission. Both are needed for automatic unsigned installation, and automatic installation waits for the game to close. From v1.9.1, user-initiated installation may run while AION 2 remains open; only Companion exits and restarts. Verify the actual update path with a running game before claiming live verification. The updater verifies official GitHub HTTPS metadata, size, SHA-256, fresh metadata before download, and the locked file before launch. A bad or untrusted signature is rejected, not treated as unsigned. Signed installations require a trusted matching publisher, with no unsigned fallback. Verify native, browser, clean installation and upgrade gates before every release. The GitHub account/pipeline remains the trust root for unsigned updates; checksums alone cannot prove publisher identity.

### Extended combat engine candidate

Default remains confirmed self/party dungeon bosses and personal training dummy. Open-world and Abyss tracking are opt-in. Nearby mode is observed-only, not a server-wide ranking. All-target mode retains separate target fights, not a combined pull. Keep eight target records, sixteen actors normally, up to thirty-two in extended mode; protection retains the sixteen-actor limit in Abyss. Prioritize local and party actors, mark omitted damage, and bound timeline to 120 five-second samples. No raw combat packet retention. Validate capture correctness and crowded-Abyss memory on live client before claiming parity. Timed training records use the selected duration, reset to restart.

The inherited TCP sequence order handles duplicate, overlapping and delayed segments; the byte accumulator now rejects over-cap growth before appending and re-enters frame resync. Support metrics count only decoded explicit heal records and observed NPC damage on the focused target for actors already tracked. Damage event counts are not skill-cast counts; extra multi-hit components are separately reported. First misses/resists are retained for at most three seconds and 256 keys, only for eligible known actors and targets. Personal bests require a matching character, class, map, NPC and capture scope with a recorded clear and no actor truncation. Full cross-meter and real gameplay validation is still outstanding.

Known-but-unnamed player damage can wait for a matching confirmed in-scope hit for at most three seconds, with a hard 128-event cap. Late summon ownership discards uncertain buffered events instead of guessing. The local skill-start decoder supplies observed own casts only during the currently tracked fight; it is not a complete rotation log. Exact comparison with another meter still requires a matched live trace.

When encounter recording is disabled, live native snapshots omit per-skill arrays except for the two currently selected detail players. Recording enabled retains complete skill snapshots to preserve the existing archive durability behavior. Partial snapshots are never written as full encounter history. A future archive redesign can extend on-demand snapshots to recording mode without losing final skill records.

Open-world opt-in uses the inherited game-data overworld map table; unknown non-dungeon zones are excluded. Nonfocused stale fights expire during subsequent combat. Nearby-player skill storage remains bounded at 24 even when misses/resists arrive. A DataStorage-level regression exercises the default off, self-only, nearby, map transition, Abyss opt-in and disable paths.

### Combat effectiveness (v1.4.1 candidate)

Only decoded damage records populate effectsV1, a fixed 17-counter aggregate per actor and skill. Rates use observed direct damage events, excluding DoT ticks; flags can overlap and unobserved/zero-damage block attempts are not inferred. Multi-hit proc rate counts events with extra hit components, not individual components. Composition partitions recorded total into direct primary, direct extra multi-hit and full DoT damage; invalid or incomplete splits are unavailable. Primary noncritical versus critical averages include other observed modifiers and are not controlled damage multipliers. Historical records without these counters are unknown. No community damage formula or stat-weight model is used.

Summary-only overlay messages omit the new counters; only selected player details and existing encounter snapshots carry them. Existing archive size quotas remain in force. The additional counters use fixed-size storage, but full live memory and IPC benchmarks remain unverified.

### Ludra objective replacement (v1.4.2)
Known Ludra Easy, Normal and Hard bosses occupy one slot per NPC and map. A newer positive HP entity replaces the old card, retaining pin/primary selection but not HP samples or encounter timers. Late retired entity readings are suppressed for the native cache horizon; full HP reuse can re-enter afterward. Different NPCs and Abyss objectives retain independent entity tracking. Browser regression covers all three difficulty maps and late old-entity HP.

### DPS visibility and group pace (v1.4.3)
One bounded in-memory final encounter may survive map transitions; no native capture lifetime extension. Manual reset and game exit clear retained results. Previous explicit hide-idle choice migrates to immediate; new defaults retain results. Group DPS uses observed current roster damage in eligible instance maps only; force label inferred from roster larger than four. Enrage target = remaining HP / configured remaining seconds; red <90%, amber 90–110%, green >110%. No color for stale/missing HP, missing timer, early encounter, incomplete roster or truncated capture. Live timing remains unverified.
