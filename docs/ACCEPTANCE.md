# Acceptance gates before a beta
- Build the Windows NSIS installer; install on a clean Windows 11 VM with WebView2 and Npcap. Verify independent installation, uninstall, executable identity, tray recovery, no upstream updater invocation.
- Import all four manifests, verify 548 audio clips, mechanic-only callouts, saved settings, Black Cloud S Tier / S+ Tier labels, pet and skin tracking, dash radar and map transitions.
- Run with NotMeter and alone. Validate connection recognition on a real AION 2 session; no packet injection or game process modification.
- Verify bossHp local events (Argo/Kaira), stale fallback, no Core HP invention, server isolation, sharing disabled.
- Stress 30–60 min in crowded Abyss: compare private bytes and working set per process, native and WebView2, with/without Companion; no unbounded trends. Verify queue overload logs and fresh map recovery.
- Verify raid decoder suspension outside exact raid maps; radar decoder suspension in Abyss; collection events and invitations remain available. Check first login, teleport, reconnect and character switch.
- Finish parser retention audit: remove unneeded combat history/state without breaking port lock, HP, inventory, local character or plugins. Replace legacy settings UI with dedicated dashboard; remove unused commands and account/update paths.
- Review AION 2 terms and upstream GPL obligations before distribution. No claim of anti-cheat approval.

## Local Abyss memory test
1. Launch Companion and enter AION 2. Run the sampler from the extracted installer artifact in PowerShell:
   `powershell -NoProfile -ExecutionPolicy Bypass -File .\Measure-Companion-Memory.ps1 -Minutes 60 -IntervalSeconds 15`
2. Record a quiet field baseline, crowded Abyss combat, a teleport out and a second visit. Keep the same game resolution and assistant settings. Repeat with NotMeter running concurrently.
3. Compare HostPrivateMB, ChildPrivateMB and TotalPrivateMB in the CSV. Working set is secondary because it can reflect reclaimable pages. Ignore zero-host samples when the app is closed. A sustained increase across repeated equivalent phases is a reason to investigate, not proof of a leak.
4. Record whether objective HP and party alerts update under load. If a feature fails, note the exact map, approximate time and assistant configuration separately. The CSV contains only local memory counters and timestamps; no game packets, account names or uploads.

The sampler discovers the host process by its executable name and includes its descendants; unrelated processes are excluded. Shared WebView2 processes or a process that exits mid-sample can affect attribution. The script does not impose a RAM limit or change the game or other meter.

## Installer checks
The full build must validate the pinned archive checksum, four expected manifests and 137 clips per pack. CI also requires exactly one nontrivial Windows executable and includes its SHA-256 in the artifact. These checks do not substitute for installation and gameplay testing.

## v0.2.1 single-workspace acceptance
- Upgrade an existing v0.2.0 profile; confirm the previous plugin-data preferences and offline voices survive and the new code versions load. The first-run migration retains the prior code directory for rollback.
- All four controls appear inside their respective main-window tabs. Switching tabs must not destroy or duplicate assistant frames. Closing the main window must hide it to tray, not unload the assistant runtime. Reopen repeatedly and verify voice, widget delivery and no separate configuration dock.
- In-game widgets remain separate transparent alert surfaces; no settings panel should open automatically.
- Black Cloud: open the shop with automatic badges enabled and alignment configured, close to gameplay, alt-tab, change maps and reopen the same stock. Check that badges close and never reappear from stale stock. A direct transition to another game menu is not a proven shop-specific signal; test the bounded safety timeout.
- Objectives: verify local world-boss and mapped Corridor Core HP while in range, community fallback when out of range, server changes, same-map refresh and no synthetic HP. Do not raise memory caps just because Companion controls the runtime.
- Invitations: check real incoming party invite while the main window is hidden, deduplication, timing and native decoder diagnostics. Arena and Battlefield live event mappings are not verified; previews are not live support.
- To diagnose an actual matchmaking event, record a 15-second local sample before and during the popup in Diagnostics. Only opcode/length buckets/counts are retained (256 groups maximum); no raw payload is stored or sent. A sample alone does not prove which event is a match-ready signal.

## v0.3.0 desktop UI
All four settings index pages are newly authored desktop layouts, with a shared theme and explicit dark background. The existing sandboxed runtime is retained for permissions, events, storage and widgets; the previous narrow configuration pages and styles are no longer rendered. The in-game widget pages are unchanged.
- The build must pass a browser smoke test with the real assistant scripts and mocked native host: ready, dark background, navigation, toggle persistence, no runtime errors, desktop and narrow widths.
- Browser screenshots from CI are illustrative offline captures, not evidence of live AION 2 operation.
- Verify the desktop window on Windows at normal/maximized size and at 125% DPI. Tab switching should preserve settings and live runtime, with one application scrollbar for ordinary-sized content.
- Keep the original plugin IDs and settings storage; the higher bundle versions replace only assistant code. Gameplay behavior, offline sound playback and overlay alignment still require live testing.

## v0.4.1 interface and installation audit
- Startup and resource seeding must use the same five-entry canonical list. Verify the Hidden Cube page loads on clean installation and on upgrade from v0.4.0, and its independent enable switch works. Preserve cube-specific preferences. A mocked browser toggle is not a substitute for installed-runtime acceptance.
- Verify sidebar labels at 1107, 920, 760 and 620 CSS pixels; no horizontal scrollbar or cropped invitation label. Compact icon navigation is available below 700 pixels. Keyboard focus must remain visible.
- Verify overview counts, missing-assistant recovery instructions, independent controls, readable diagnostics, copy actions, update status and the compact overlay visibility table.
- Black Cloud is exempt from generic menu hiding. Shop close detection still depends on the available game menu signal; badge timeout is a safety limit, not verified shop-specific closure.
- Verify assistant page controls persist, preview buttons are accurately labelled, and no original host branding is shown in shop/radar status messages. Test both normal and 125% Windows scaling.
- Live gameplay, notifications, overlay positioning, update-and-restart, and installer migration require Windows acceptance; CI browser tests use a mocked native host.

## v0.4.2 usability and runtime reliability
- First-time users should see the next action on Overview when the game is closed, waiting for traffic, connected or unavailable. An enabled assistant is not necessarily actively detecting an event.
- Verify all five inline How to use guides, actual test buttons, optional manual objective tracking and shop alignment guidance. Verify the objective list precedes settings. Check 1000px full workspace and 680px assistant content width, including 125% Windows scaling.
- Verify restored raid and cube slider readouts, click-through descriptions, disconnected diagnostics, and disabled sampling until a game connection exists.
- Verify minimizing to tray stops workspace status polling but does not stop the enabled assistant runtimes. Restore the window and verify refreshed connection state.
- Run actual generated bridge race/flood tests: late startup must not revive a destroyed frame; startup queue overflow must fail once and release listeners/timers when destroyed. Verify retry UI on startup timeout.
- Test upgrade from v0.4.1 and clean install, including one invalid bundled manifest: other assistants must still register; saved preferences must not change. Test a failed directory swap and recovery from backup.
- Test updater with no published release, network error and a previously attempted install. It must not report "latest" when the release API returns 404. End-to-end install/restart remains a Windows acceptance test.
- Do not delete internal legacy compatibility identifiers or upstream notices merely to remove branding. This pass reviews the workspace, generated assistant UI, bridge, seeding and updater; it is not a complete audit of every upstream parser or bundled asset.

## v0.4.3 repeated audit
- v0.4.2 build #24 succeeded: all five browser assistant tests, native policy and updater tests, installer and source archive verified. Release was skipped by design for an ordinary main-branch push.
- Run workspace async state regressions before dependency installation: a stale update status response must not undo a changed automatic-update preference; failed logging writes must roll back the switch. Native probe tests must preserve an in-progress sample when another start request arrives. Canonical version tags must be exact.
- Verify Preferences clearly explains that only published releases trigger automatic updates. Verify Reconnect to game, Configure, overlay hiding descriptions and disabled logging controls before settings load.
- Check Windows build, updater end-to-end, actual Abyss RAM and live notification behavior separately. Do not confuse inactive inherited-code compiler warnings with active runtime work. No release publication requested in this audit.

## v0.4.4 desktop and widget audit
- Overview status is a map eligibility hint, not a report of assistant-specific live detection. Verify all five states in Abyss, supported raids, unsupported field maps and game disconnected. Preserve the enable switches independently of paused state.
- One tray action on Overview; compact raid quick tests and callout controls; preserve all existing voice selections, colors and sizing. New/reset raid text size is Medium (44); previous saved size remains unchanged.
- Run real widget page tests with synthetic payloads for raid callouts, 36-cell Bingo, objective health and stale status, invitation notification, shop badge and cube radar. Check full radar and compact at 75%, 100%, 175%, including distance and key cost/count bounds. Verify the preview is visibly identified where supported.
- Radar test is disabled when detection is disabled, game is closed or Abyss policy pauses detection. Radar compact mode must not reserve the 172px canvas row. Keep map/event restrictions, per-cube key eligibility and original colors. Check live detection, drag/lock, native DPI, opacity and actual memory usage on Windows separately.
- Remove unused duplicated shop/radar templates and CSS only after confirming no references in each generated runtime. Preserve third-party notices and the original asset bundle checksum. 
- v0.4.3 build #25 passed; release skipped by design. v0.4.4 requires fresh Windows build validation before any release.

## v0.4.5 pre-1.0 audit
Baseline: v0.4.4 build #26 completed successfully. This review was made on a separate branch before triggering the next Windows build.

### Repeated source checks
- The checksum-matched original bundle passed its 12 hybrid tests, including 100,000 bounded objective readings and all original assistant JavaScript syntax checks.
- All five generation stages were exercised in build order on the original archive, retaining 548 offline clips. The final integrated source run checked 42 non-voice JavaScript files (including the workspace) and passed the existing and new generated-code regression checks.
- Regression tests exercise the actual generated local HP handler: matching manual pins work at capacity even with automatic discovery off; duplicate and older identity readings are rejected; dismissed objectives are not recreated until restored.
- Regression tests exercise the actual radar sync function: missing both acknowledgement attempts closes the stale widget, prevents automatic reopen, and permits explicit retry.
- Existing tests cover eight supported map/NPC cases, playback-linked raid preview text, native policy/bridge behavior, updater response ordering and preference rollback; new workspace test checks delayed listener registration after disposal.
- These are source/logic checks with synthetic events or mocked host operations. They are not a substitute for a Windows installation or live game session.

### 1.0 release gates
1. Clean installation and upgrade from v0.4.4/v0.4.5; all five assistants and four offline voice packs load; saved preferences and overlay positions persist.
2. Live Raid Assistant, Bingo and text/audio duration on all advertised supported raid modes; check the Season 2 game version for changes.
3. Real party invitation; live Arena and Battlefield are not yet verified and must remain explicitly preview-only or be removed from the supported-feature list until verified.
4. Black Cloud live stock and ownership, shop close via game menu transitions, Alt+Tab, shop tab changes, calibration at 100%/125%/150% DPI.
5. Full and compact radar at 75%–175%, key eligibility, re-entry after Abyss, dismiss/undo, and no stale widget after game exit.
6. Local objective HP with cloud fallback disabled, supported bosses in Abyss/Ludra/Sanctuary, manual pin, dismissal/resume, stale and defeated states. No invented HP outside the locally observable area.
7. Collect at least two representative 60–120 minute crowded Abyss traces using Measure-Companion-Memory.ps1, including combat, map changes and idle recovery. The bounded objective table and combat aggregate tests do not prove every inherited entity/identity map is bounded. Those maps and the remaining inherited parser/third-party modules need further profiling and dependency review before broader removal.
8. Verify installation from a published test release, correct SHA-256 verification, automatic update deferral during play and restart. Decide on Windows code signing and verify distribution rights for bundled offline voice assets before public 1.0 distribution.
9. Confirm license notices, generated assistant source, preparation scripts, installer checksum, and corresponding source archive. Do not publish a release just because a build compiles.

Release policy: keep version v0.4.5 Alpha for this validation build. A successful synthetic or CI run is not sufficient evidence to mark 1.0 stable.

## v0.4.6 desktop and overlay review

The v0.4.5 screenshots showed repeated instructions and connection status, uneven stacks of card controls, and tabs that shifted when the settings area gained a scrollbar. The desktop layout now reserves the scrollbar gutter, uses a 12 px gap between assistant settings panels, and keeps the same left edge for page headings, actions and settings. The rail switches to icons at 700 px. The visibility table stacks by assistant at 475 px.

| View | Change and acceptance check |
|---|---|
| Overview | Character, zone and latency share one session panel. Verify that the connection instructions appear while disconnected and that enabling an assistant keeps focus on its switch. |
| Raid Mechanics | The test actions and settings tabs sit above the library. Live detection, text, voice and Bingo switches sit under Live callout settings. Verify search, bulk controls and keyboard navigation across tabs. |
| Raid Overlay | Test callout stays available while editing opacity, text size and colors. Verify a long callout at the largest text size, zero background opacity and the separate Bingo preview. |
| Raid Voice & audio | Playback settings and the four offline voice packs are visible together. Verify voice selection, sample playback, volume and speed. |
| Invitation Notifications | Party alert controls and preview buttons sit together. Preview alerts identifies Arena and Battlefield as simulations. Verify expanding previews, sound modes and the overlay settings. |
| Objective Overlay | Empty guidance reflects the current game state. In Ludra, the scope reads Ludra. Verify that refreshing HP keeps focus on the same objective action and that stale HP remains clearly labelled. |
| Black Cloud Shop | Alignment and preview sit together. Manual matching and showing live badges are under Live badge controls. Verify a recommendation badge at narrow card width and the alignment workflow at the game's current UI scale. |
| Hidden Cube | Key availability is displayed near detection. Dismissal controls have a dedicated disclosure. Verify the full radar and the compact layout at 75%, 100% and 175%. |
| Preferences | The overlay hide rules have consistent headings across wide and compact layouts. Verify each switch saves and the updater reports the installed version and current release status. |
| Diagnostics | Reconnect is the primary action. Raw engine details, sampling and advanced logging have distinct controls. Verify offline and capture-error states, copying, and logging preference rollback. |

On the desktop panel color, the text, secondary text and gold accent have contrast ratios of approximately 14.3:1, 8.5:1 and 9.5:1 respectively. The connected badge pairs green text with a darker green background at approximately 8.9:1. Labels identify state alongside color.

The browser test exercises the real assistant pages and sandbox bridge against a mocked native host at 420, 620, 760, 920, 1000 and 1107 px. The generated overlay pages receive simulated callouts, Bingo, objectives, invitations, shop badges and radar readings. The installer, Windows scaling, drag behavior, live game events and sustained Abyss memory use still require the Windows checks above before 1.0.

## v1.1 Event Timers and Performance

- In Global AS, open each faction world map and the Abyss map with community reports off. Verify field boss spawn timestamps, due states, pin positions, and reminders. Switch characters or servers and verify cached boss readings stay with their source server.
- Verify fixed schedules on the detected server clock, UTC reset timing, possible Invasion windows and observed openings. Test four pins plus an active reminder in the overlay.
- Verify repeated equal ping and FPS samples are counted, missing readings are skipped, and history survives a restart and local midnight. Test FPS while running with and without administrator access, then pause FPS and verify ping history continues.
- Check the FPS recorder with the dashboard closed, and compare game frame times and Companion memory in the Abyss with FPS recording off and on.

## Black Cloud Shop visual detection

- Outside the Abyss, align cards, open **Pixel detection**, and capture the shop grid and an item’s purchase panel at the same window size. Each capture gives four seconds to return to AION 2. Calibration stays local and stores selected color samples.
- With automatic badges enabled, open Special, Pets, and Skins, select an item to open its purchase panel, then return to the grid. Badges should hide during purchase and reappear after the grid is confirmed.
- Test window resizing, Alt+Enter, Alt+Tab, closing the shop into a different menu, and the Abyss. Unknown frames should keep badges hidden. Verify CPU and memory with actual Windows gameplay.
