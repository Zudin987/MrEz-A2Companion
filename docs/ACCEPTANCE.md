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
