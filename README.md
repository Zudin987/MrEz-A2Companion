# MrEz A2Companion

Personal AION 2 companion application. Four independent assistants in one Windows host, designed to run beside your preferred DPS meter or on its own.

**0.1.1 — Windows x64 alpha; installer compiled and packaged, live gameplay not yet verified.**

| Assistant | Purpose |
|---|---|
| Raid Assistant | Mechanics, Bingo and four offline voices |
| Utility Assistant | Market cards, collections and Hidden Cube Radar |
| Combat Notifications | Party and combat alerts |
| Objective Tracker | Hybrid local and community boss HP |

The dedicated dashboard provides assistant controls, game connection and ping, per-assistant visibility, offline voice settings access and local diagnostics. The hidden main window loads a minimal idle document. The host uses independent settings and native map-based decoder gates. Event queues are bounded, periodic DPS calculations and fight saving are disabled. The Companion runtime disables the evidence-packet ring and full heal/hit timelines, and limits retained aggregate combat data to 64 targets, 32 actors per target and 24 skills per actor. Core HP/entity/character parsing is retained. Companion also folds incoming self-stat updates into the current sheet instead of keeping combat buff and stat histories (latest source; pending CI). Remaining native identity and capture buffers still require real-world memory validation. Matchmaking alerts remain experimental/preview-only.

## Personal build
On Windows with Git, Node 22, Rust stable MSVC, C++ build tools, Npcap and WebView2:
1. Put the verified `Companion-Plugin-Assets.zip` beside `Build-Windows.ps1`.
2. Run `powershell -ExecutionPolicy Bypass -File Build-Windows.ps1`.
3. The script stages all four plugins inside the installer. On first launch the app seeds missing plugin directories automatically. Existing plugin files and settings are not overwritten.
4. Open Companion via the tray.

Without the private archive, the same script builds a host-only installer; optional `Import-Plugins.ps1` remains available. The private repository contains the checksum-pinned asset archive; keep it private. GitHub Actions can build on source or asset changes in this private repository. A build without the archive is host-only; with the verified archive it packages all four assistants and 548 offline recordings. All artifacts are experimental until live Windows validation. Download the complete Windows artifact from GitHub Actions, extract it, and run the x64 setup executable. The first successful build stored the installer under `.upstream/src-tauri/target/release/bundle/nsis/`; newer artifacts place it directly beside the checksum file and diagnostic script. A complete build stages all offline voices automatically; no separate voice installation is necessary.

Independent profile: `%APPDATA%\com.mrez.a2companion`.

See [acceptance checklist](docs/ACCEPTANCE.md) before normal use. License: GPL-3.0. See [third-party notices](THIRD-PARTY-NOTICES.md) and [LICENSE](LICENSE) for source attribution and terms.
