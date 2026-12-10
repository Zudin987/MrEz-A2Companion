# MrEz A2Companion
**0.1.0 source alpha — not a tested Windows release.** Plugin-only companion for AION 2; intended to run alongside any independent DPS meter or by itself. No dependency on an installed A2Tools executable.

## Current implementation
- Reproducible source overlay pinned to A2Tools v2.1.21 (652a6da5bdf4acfb66135d5aee1db8e7a03c52c7).
- Separate application identity and settings directory; original A2Tools untouched.
- Native decoder gating for Raid Assistant and Hidden Cube Radar before expensive decoding, preserving map and collection events.
- Bounded native pending queue: 256 events, 2 MiB serialized payload budget, 256 KiB per event; priority for map transitions. Overload can drop events, with rate-limited logs. The existing bounded replay log remains.
- Periodic DPS calculation/emission and history maintenance disabled; automatic fight snapshots disabled.
- Native boss HP path retained; community feeds remain readable. Boss reports are not published by the companion. Unrelated automatic reporting, rankings, streaming startup and plugin updates are disabled.
- Existing settings/dock/overlay host reused. Tray opens settings. The dedicated companion dashboard and removal of all remaining meter code are future work.

**Important:** The inherited parser still keeps combat state for port recognition and other event processing. This is a staged extraction, not yet the minimal final host. No measured RAM/CPU claims, no guarantee of zero leaks. Community feed access, local boss HP, capture coexistence, installer, and all four plugins require live Windows validation. Arena and Battlefield remain preview-only.

## Build (developers)
Windows 10/11, Git, Node 22, Rust stable MSVC toolchain, Visual Studio C++ build tools, WebView2 and Npcap. Run `powershell -ExecutionPolicy Bypass -File Build-Windows.ps1`. It fetches the pinned upstream checkout, applies checked patches, runs the native policy tests and builds an NSIS installer. The GitHub Actions workflow uses the same script; its artifacts are experimental. Do not distribute the installer until it passes the acceptance checklist. The original upstream license and modified corresponding source must accompany any distribution.

## Import your plugins (on player PC)
The latest verified private bundle is `MrEz-A2Tools-Hybrid-Diagnostics-Update.zip` (not committed here: contains your user-generated voices). With Companion closed, run:
```powershell
powershell -ExecutionPolicy Bypass -File Import-Plugins.ps1 -Bundle "C:\path\MrEz-A2Tools-Hybrid-Diagnostics-Update.zip" -MigrateSettings
```
The import verifies the exact SHA-256 and plugin versions. It copies the four plugin directories into `%APPDATA%\com.mrez.a2companion\custom_plugins`, optionally copying plugin-data only when a destination is absent. It does not copy the original account or meter settings. Launch Companion; right-click the tray to open settings. Npcap and WebView2 remain prerequisites. Do not use the original meter's account or updater in this alpha.

## License
GPL-3.0 (see LICENSE). Derived from [taengu/A2Tools-DPS-Meter](https://github.com/taengu/A2Tools-DPS-Meter/tree/652a6da5bdf4acfb66135d5aee1db8e7a03c52c7), with original author notices preserved by the source preparation process. This repository contains the patch sources and build scripts; the full modified source tree is produced by preparation. Plugin recordings are imported separately and are not published by this repository. No affiliation with NCSoft or A2Tools.
