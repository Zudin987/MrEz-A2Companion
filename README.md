# MrEz A2Companion

AION 2 companion for Windows with built-in assistants. Download the x64 installer from [GitHub Releases](https://github.com/Zudin987/MrEz-A2Companion/releases/latest).

| Assistant | Purpose |
|---|---|
| Raid Assistant | Mechanic callouts, Ludra Bingo and four offline voices |
| Invitation Notifications | Party invitation sound and overlay |
| Objective Overlay | Boss and Corridor Core HP with optional community reports |
| Black Cloud Shop | Item recommendations, shop badges and skin ownership |
| Hidden Cube | Radar and chimes for cubes you have enough keys to open |
| Event Timers (v1.1) | Regional schedules, game-sourced boss respawns, and pinned countdowns |
| Performance (v1.1) | Live ping, jitter and FPS with up to 60 days of daily averages |

The independently designed desktop workspace has Overview, a settings page for each assistant, Preferences and Diagnostics. The system tray offers only Open Companion and Exit Companion. No legacy meter settings, account UI, ranking UI or DPS toolbar is reachable from the new workspace. The individual assistant content and compatibility engine are retained; this is not a complete parser rewrite. Build checks verify the actual distribution files and reject legacy UI fallback. The hidden main window loads a minimal idle document. The host uses independent settings and native map-based decoder gates. Event queues are bounded, periodic DPS calculations and fight saving are disabled. The Companion runtime disables the evidence-packet ring and full heal/hit timelines, and limits retained aggregate combat data to 64 targets, 32 actors per target and 24 skills per actor. Core HP/entity/character parsing is retained. Companion folds incoming self-stat updates into the current sheet instead of keeping combat buff and stat histories. Remaining native identity and capture buffers still require real-world memory validation. Matchmaking alerts remain experimental/preview-only.

## Personal build
On Windows with Git, Node 22, Rust stable MSVC, C++ build tools, Npcap and WebView2:
1. Put the verified `Companion-Plugin-Assets.zip` beside `Build-Windows.ps1`.
2. Run `powershell -ExecutionPolicy Bypass -File Build-Windows.ps1`.
3. The script stages the assistants inside the installer. On first launch the app seeds missing plugin directories automatically. Existing plugin files and settings are not overwritten.
4. Open Companion via the tray.

The complete installer includes the built-in assistants and 548 offline recordings. Without the checksum-pinned archive, the builder produces a host-only installer. The build writes the installer under `.upstream/src-tauri/target/release/bundle/nsis/`.

Independent profile: `%APPDATA%\com.mrez.a2companion`.

See [acceptance checklist](docs/ACCEPTANCE.md) before normal use. License: GPL-3.0. See [third-party notices](THIRD-PARTY-NOTICES.md) and [LICENSE](LICENSE) for source attribution and terms.

## Public automatic updates (v0.4.0 onward)

Install the first public-updater build manually. No account, access token or GitHub login is needed for future public releases. Preferences → Software updates enables automatic installation; Companion may update while AION 2 remains open. The previous updater-only credential is retired locally. Checks run on startup and every six hours, including while the application is minimized. The native updater verifies the release asset SHA-256 digest from GitHub's HTTPS API and never installs a downgrade or prerelease.

To publish: increment the root VERSION file, commit to main, then run the Windows build workflow with publish_release selected or push the matching version tag. Only a complete, tested installer is published. A normal main push builds a development artifact but does not publish it. An explicit main commit named exactly `Publish release v<version>` can also request publication, provided it matches VERSION. Never replace an existing version: increment VERSION for fixes.

## v0.4.0 assistants

Eight independently enabled assistants: Raid Assistant, Cooldown & Buff Tracker, Objective Overlay, Black Cloud Shop, Hidden Cube, Event Timers, Performance and DPS Meter. The legacy heal-alert internal ID is retained for compatibility; party health monitoring and invitation decoding are removed. The separate cube runtime retains cube-specific saved settings under the original storage namespace.

Objective Overlay receives current HP and verified spawn max HP from the local parser on a bounded one-second channel. Supported zones: Abyss maps 20–23, Ludra Easy/Normal/Hard and catalogued Sanctuary maps 620021/620022. Known Core NPCs and game-table-classified bosses in these zones are supported without cloud discovery. Objective HP is local-only, and unavailable HP is never fabricated. New bosses without valid classification and observed HP cannot be displayed until the game data identifies them. No history of raw packets is retained by this feed.

Raid Assistant quick-test text stays visible until audio completion, then a short grace period. Live mechanic timing and priority remain unchanged. Arena and Battlefield event mapping remains unverified.

Windows installation and actual gameplay remain acceptance tests; GitHub release digest verification is not independent Authenticode signing.

## Event Timers and Performance

Event Timers reads the game’s boss-map updates as you play. Open the world map or Abyss map to refresh known spawn times. Fixed schedules follow the detected server region, and uncertain Invasion windows are marked as possible. The pinned overlay and reminders become active once the Companion workspace has opened in the current session. Community boss reports are optional, read-only requests and enabled by default. The Event Timers switch disables them. Local observations are cached for up to 16 servers.

Performance collects valid network readings and game frame-rate samples locally while Companion runs, including in the tray. Daily averages use the Windows local date and retain up to 60 days. FPS recording requires Windows administrator access. FPS capture can be paused independently of the overlay. Daily history is recorded only while Performance is enabled; the DPS Meter can still receive live readings without recording daily Performance history.

## Runtime branding (v1.2.18)

The local assistant scheme is `mrezplugin` (`http://mrezplugin.localhost` on Windows). The workspace uses the existing Tauri/WebView2 framework and a branded exit confirmation rather than a browser prompt. Existing app data, assistant IDs, storage keys and original service URLs remain compatible. Third-party notices remain in the installer and corresponding source.
