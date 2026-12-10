# MrEz A2Companion

Personal AION 2 companion application. Four independent assistants in one Windows host, designed to run beside your preferred DPS meter or on its own.

**0.1.0 — source alpha; Windows installer and live gameplay not yet verified.**

| Assistant | Purpose |
|---|---|
| Raid Assistant | Mechanics, Bingo and four offline voices |
| Utility Assistant | Market cards, collections and Hidden Cube Radar |
| Combat Notifications | Party and combat alerts |
| Objective Tracker | Hybrid local and community boss HP |

The host uses independent settings and native map-based decoder gates. Event queues are bounded, periodic DPS calculations and fight saving are disabled. Some inherited parser state still needs a retention audit. Matchmaking alerts remain experimental/preview-only.

## Personal build
On Windows with Git, Node 22, Rust stable MSVC, C++ build tools, Npcap and WebView2:
1. Put the verified `Companion-Plugin-Assets.zip` beside `Build-Windows.ps1`.
2. Run `powershell -ExecutionPolicy Bypass -File Build-Windows.ps1`.
3. The script stages all four plugins inside the installer. On first launch the app seeds missing plugin directories automatically. Existing plugin files and settings are not overwritten.
4. Open Companion via the tray.

Without the private archive, the same script builds a host-only installer; optional `Import-Plugins.ps1` remains available. The public repository does not contain the personal audio assets. GitHub Actions is manually triggered and produces experimental host-only artifacts, not a public release.

Independent profile: `%APPDATA%\com.mrez.a2companion`.

See [acceptance checklist](docs/ACCEPTANCE.md) before normal use. License: GPL-3.0. See [third-party notices](THIRD-PARTY-NOTICES.md) and [LICENSE](LICENSE) for source attribution and terms.
