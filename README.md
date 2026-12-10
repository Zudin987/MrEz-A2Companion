# MrEz A2Companion

Personal AION 2 companion application. Four independent assistants in one Windows host, designed to run beside your preferred DPS meter or on its own.

**0.2.0 — independent desktop workspace alpha; current Windows build and gameplay validation pending.**

| Assistant | Purpose |
|---|---|
| Raid Assistant | Mechanics, Bingo and four offline voices |
| Utility Assistant | Market cards, collections and Hidden Cube Radar |
| Combat Notifications | Party and combat alerts |
| Objective Tracker | Hybrid local and community boss HP |

The independently designed desktop workspace has Overview, Raid Assistant, Combat Alerts, Objectives, Utilities, Preferences and Diagnostics. The system tray offers only Open Companion and Exit Companion. No legacy meter settings, account UI, ranking UI or DPS toolbar is reachable from the new workspace. The individual assistant content and compatibility engine are retained; this is not a complete parser rewrite. Build checks verify the actual distribution files and reject legacy UI fallback. The hidden main window loads a minimal idle document. The host uses independent settings and native map-based decoder gates. Event queues are bounded, periodic DPS calculations and fight saving are disabled. The Companion runtime disables the evidence-packet ring and full heal/hit timelines, and limits retained aggregate combat data to 64 targets, 32 actors per target and 24 skills per actor. Core HP/entity/character parsing is retained. Companion folds incoming self-stat updates into the current sheet instead of keeping combat buff and stat histories. Remaining native identity and capture buffers still require real-world memory validation. Matchmaking alerts remain experimental/preview-only.

## Personal build
On Windows with Git, Node 22, Rust stable MSVC, C++ build tools, Npcap and WebView2:
1. Put the verified `Companion-Plugin-Assets.zip` beside `Build-Windows.ps1`.
2. Run `powershell -ExecutionPolicy Bypass -File Build-Windows.ps1`.
3. The script stages all four plugins inside the installer. On first launch the app seeds missing plugin directories automatically. Existing plugin files and settings are not overwritten.
4. Open Companion via the tray.

Without the private archive, the same script builds a host-only installer; optional `Import-Plugins.ps1` remains available. The private repository contains the checksum-pinned asset archive; keep it private. GitHub Actions can build on source or asset changes in this private repository. A build without the archive is host-only; with the verified archive it packages all four assistants and 548 offline recordings. All artifacts are experimental until live Windows validation. Download the complete Windows artifact from GitHub Actions, extract it, and run the x64 setup executable. The first successful build stored the installer under `.upstream/src-tauri/target/release/bundle/nsis/`; newer artifacts place it directly beside the checksum file and diagnostic script. A complete build stages all offline voices automatically; no separate voice installation is necessary.

Independent profile: `%APPDATA%\com.mrez.a2companion`.

See [acceptance checklist](docs/ACCEPTANCE.md) before normal use. License: GPL-3.0. See [third-party notices](THIRD-PARTY-NOTICES.md) and [LICENSE](LICENSE) for source attribution and terms.

## Public automatic updates (v0.4.0 onward)

Install the first public-updater build manually. No account, access token or GitHub login is needed for future public releases. Preferences → Software updates enables automatic installation when AION 2 is closed. The previous updater-only credential is retired locally. Checks run on startup and every six hours, including while the application is minimized. The native updater verifies the release asset SHA-256 digest from GitHub's HTTPS API and never installs a downgrade or prerelease.

To publish: increment the root VERSION file, commit to main, then run the Windows build workflow with publish_release selected or push the matching version tag. Only a complete, tested installer is published. A normal main push builds a development artifact but does not publish it. Never replace an existing version: increment VERSION for fixes.

## v0.4.0 assistants

Five independently enabled runtimes: Raid Assistant, Invitation Notifications, Objective Overlay, Black Cloud Shop and Hidden Cube. The legacy heal-alert internal ID is kept only for invitation settings; party health monitoring and its decoder are removed. The separate cube runtime retains cube-specific saved settings under the original storage namespace.

Objective Overlay receives current HP and verified spawn max HP from the local parser on a bounded one-second channel. Supported zones: Abyss maps 20–23, Ludra Easy/Normal/Hard and catalogued Sanctuary maps 620021/620022. Known Core NPCs and game-table-classified bosses in these zones are supported without cloud discovery. The optional community fallback is off by default, and unavailable HP is never fabricated. New bosses without valid classification and observed HP cannot be displayed until the game data identifies them. No history of raw packets is retained by this feed.

Raid Assistant quick-test text stays visible until audio completion, then a short grace period. Live mechanic timing and priority remain unchanged. Arena and Battlefield event mapping remains unverified.

Windows installation and actual gameplay remain acceptance tests; GitHub release digest verification is not independent Authenticode signing.
