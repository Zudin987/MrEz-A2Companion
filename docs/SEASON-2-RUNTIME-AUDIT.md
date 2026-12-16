# Season 2 cross-feature runtime audit

Scope: all nine registered assistants plus dashboard, native capture/dispatch, data, updater, storage, installation and layout. This is a source-based review and regression plan, not a claim that live game behavior has been exhaustively validated.

## Confirmed changes in this PR

- Combat Pulse: cheaper equivalent placement search, fewer allocations, exact skill icon fast path, stale prewarm guard, manual preview idle stop.
- Hidden Cube: waypoint preview coalescing, robust angle wrapping, observer/animation teardown. Camera heading remains unverified; live compass must not pretend to use camera orientation.
- Shared overlay lifecycle: preserve recovery requirement after failed recover, block stale sends after off, stop work after disposal, clear captured drag state on lock/lost capture, disconnect resize observer.
- PvP KDA: clear prior map and pending character-specific telemetry on verified identity change; preserve totals and classify first event before new map as unknown.
- Performance Monitor: bound daily memory even with hidden panel; immediately clear readings when game closes.
- Cooldown/Buff Tracker: reject null rows and cancel popup timers on page teardown.
- Memory sampler: report missing process-tree samples and reject inadequate coverage in enforced mode.

## Feature-by-feature verification matrix

| Area | Cases required before declaring verified | Evidence / status |
| --- | --- | --- |
| DPS live capture | self/party/nearby, boss/current/all targets, dummies, new Season 2 instances, open world, Abyss opt-in/out; summons, DoT, multi-hit, crit, misses, reconnect, death/wipe, target swap, same entity reused | Existing test-dps-meter and native tests; live capture comparison pending |
| DPS overlay | 1–20 players, sort ties, boss HP, stagger/enrage, ETA, CP, death markers, locks, motion and content presets, hidden/idle/return, no theme reset | browser regression + live FPS pending |
| Player Details | own vs party, skill/icon matching, missing data, timeline hover/drag, keyboard, size and reopening, live/final transitions | browser regression pending |
| Training Dummy | timed/unlimited, solo/party, auto-open, start/stop/reset, leave map, disconnect, restore policy | native practice/dummy tests; in-game pending |
| DPS History | final writes, crash recovery, failed disk writes, retention, full record, partial skills, compare and delete, large history | existing model/roadmap/browser tests; installed fault tests pending |
| PvP KDA | all tracking presets, maps/unknown, death/assist, duplicate/stale events, character switch, timeout/manual close, save and restart, official ranking comparison | added map isolation test; actual KDA packet/official counter validation pending |
| Standby | profile and class, photo upload/crop, hover opacity, selected stats and averaging, transition to combat/KDA/idle and last encounter | browser regression; live transition pending |
| Combat Pulse | low/high hit rates, priorities, icons, all grouping and positioning modes, collision, scale/glow/shake, preview hidden/manual, optional healing/incoming/PvP/Abyss, stale generation | synthetic placement verified, full live browser/GPU test pending |
| Boss Telegraph | supported old/new raid modes, permissions, precise trigger and text, TTS priority, cooldown, repeated casts, kill/wipe, game exit, disabled categories; exclude retired reactor | packaged decoder/model/SDK tests; live boss trigger coverage pending |
| Bingo | authorised only; no public exposure; tile spawn/decode, duplicates, reset, retry, complete board, map exit, no coupling to waypoint | existing packaged replay; Friday behavior and live Ludra pending |
| Objective Tracker / boss HP | multi-target, HP reset, stale samples, retries, duplicates, optional open-world/Abyss, zone changes | lifecycle staging and packaged tests; live map/capture pending |
| Hidden Cube | spawn/collect/despawn, movement/teleport/dash, stale pose, bag/key count, independent radar/compass switches, Abyss protection, no verified camera fallback masquerade | navigation model tests; real coordinates/camera pending |
| Black Cloud Shop | grid vs purchase, new stock session, missing signature, minimised game, scaling/resolution, multi-monitor, rapid reopen, no idle scans | test-shop-vision; real screenshots at supported resolutions pending |
| Event Timers | region/server change, scheduled vs confirmed, DST, date rollover, boss observations, community offline, pin/unpin, reminders once, quiet mode | packaged timer tests; live schedule verification pending |
| Cooldowns/Buffs | multiple charges, no false ready on first sample, missing/expired data, death/logout, TTS queue, quiet mode, selected-only, mode off | source fixes, native/packaged tests; real skill sequences pending |
| Performance Monitor | unavailable admin/FPS, transition, ping/jitter windows, 60-day rollover, sample toggles, disable/exit, history persistence | source fixes; real Windows sampling pending |
| PvE Stat Check / attribution | all classes incl. Brawler, current Season 2 coefficients, armory cache, equipped vs owned effects, pet/mount and Genus, manual values, missing data | model tests; verify live patch data independently |
| Dashboard / settings / setup | all tabs, apply/undo, immediate capture prefs, storage failures, disabled modules, saved theme and layout profiles | existing workspace/browser tests; fresh & migrated installer pending |
| Overlay runtime / layout | lock mid-drag, lost capture, open/off race, acknowledgement, failure/recovery, focus/minimize, window/monitor removal, display scaling, stale iframe | new runtime lifecycle test; Windows browser and monitor tests pending |
| Update / installer | clean install, preserve data, manual update with game open, unattended defer, cancel, offline, incomplete package, hash/signature checks | native updater tests; actual installation/update pending |
| Native dispatch / memory | idle, map change, disconnect, saturated combat, bounded queues, long sessions, pressure hysteresis and recovery | existing native tests and sampler; live 500 MiB process-tree verification pending |

## Release gates

1. Run fast checks, prepared-bundle/SDK replay, native tests, Windows browser regression, and installed smoke tests on the exact candidate SHA.
2. Exercise live Aion 2 on Windows: idle, normal rotation, heavy burst, Sanctuary/Ludra/Bingo, Nightmare, training dummy, Abyss crowd, character/map change, and mixed overlays. Confirm actual gameplay and no false alerts.
3. Sample the entire Companion process tree for at least 60 minutes in mixed play and a separate crowded Abyss/recovery run. Compare baseline and candidate on the same hardware/settings; record CPU, memory p95/peak, game FPS/frame time, visual latency and missing hits. Treat samples with missing process data as incomplete.
4. Do not reduce capture accuracy or add settings to hide defects. Prefer bounded caches, coalescing, event-driven idle work and automatic pressure relief. Maximum sampled private commit below 500 MiB; no sustained growth or material FPS regression. User-reported 200–300 MB is not a controlled baseline.
5. Do not release a build just because synthetic tests pass. Record known gaps explicitly.

The packed source archive cannot be fully extracted in the current audit environment; its transformed runtime must be verified by existing CI and actual installed replay. No claim of flawless live behavior is made.

## Third review pass
- Windows browser run 49869503806: fast checks passed; prepared package successfully replayed all Ludra difficulties, tested original raid decoders, 100,000 bounded objective samples, and all nine staged assistants. Browser check failed solely because the coalesced waypoint preview assertion read before the next frame. Updated assertion to await the actual expected status, not to skip it.
- Black Cloud controller previously stopped polling permanently when eligibility was temporarily false. Now rechecks eligibility every 400 ms during a live stock session without capturing any pixels while ineligible; fresh two-frame confirmation is still mandatory on recovery. Closing the session stops polling. Added regression for starting unfocused and losing eligibility mid-session.
- DPS History: ignore a late non-final checkpoint when a final encounter is already pending; test final precedence during a blocked disk write.
- Layout profiles: include the independent Hidden Cube compass in both native and dashboard allowlists; old profiles remain valid, 11 eligible overlays now supported. Test the new label in both layers.
- Reviewed native dispatch byte accounting, Abyss bounded entity cache, cooldown charge/identity paths and updater download/verification/defer policy. Existing tests cover model behavior; native build and installed Windows verification remain required. No changes to decoder selection or signed/unsigned update policy in this pass.
