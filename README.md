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

## Private automatic updates (v0.3.1 onward)

Install the first updater-enabled complete Windows build manually. In Preferences → Software updates → Private release access, create a fine-grained GitHub personal access token restricted to `Zudin987/MrEz-A2Companion`, repository Contents: Read-only, with a suitable expiry. Paste it **only into the installed application's password field**, not into chat or the repository. Windows DPAPI protects it locally; revoke or renew it through GitHub. Each user must have access to this private repository.

The native updater checks on startup and every six hours, including while the workspace is minimized. Automatic installation defaults on after connecting; the user can turn it off. The update only runs while the game is closed, with another check before launch. It compares numeric versions, accepts only a newer published non-prerelease release, limits installer size, verifies the SHA-256 digest supplied by the authenticated GitHub Releases API, and rechecks the executable before launching NSIS. It does not forward the GitHub token to the asset CDN. No PAT or release credential is shipped with the installer. A failed installation attempt is not automatically retried every minute; use Check for updates / Install update or download manually.

### Publishing new versions

1. Change the root `VERSION` file to the next numeric release version (e.g. `0.3.2`).
2. Commit to main. Run **Companion Windows build and release** with `publish_release` selected, or push the matching tag (e.g. `v0.3.2`).
3. The workflow publishes only after the complete installer, UI regression tests, native tests and source export succeed. It creates a draft, checks the uploaded asset digest, then publishes the private release. Never replace an existing release version; bump VERSION for fixes.
4. Normal main pushes build artifacts but do not publish updates.

The updater uses GitHub-authenticated release integrity rather than an independent developer code-signing key. Windows SmartScreen may still warn about unsigned installers. The private repository remains private. End-to-end update and restart on Windows must be tested; the first updater-enabled release cannot update older installations that have no updater.
