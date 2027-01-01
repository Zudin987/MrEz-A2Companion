# Performance audit — 29 December 2026

Scope: MrEz A2Companion v1.16.1, main at `3bd02ab2feac74d29b24bfeabc508ec4682eddb2`, plus the pinned build source (`652a6da5bdf4acfb66135d5aee1db8e7a03c52c7`). This is a conservative code-review candidate, not a Windows or AION 2 profiling result. No version, update feed, release notes, tracking policy, visual defaults or assets were changed.

## Implemented

| Finding | Change | Regression coverage / expected effect |
| --- | --- | --- |
| Boolean assistant checks allocated a vector and cloned enabled IDs, including on movement/cast/cooldown packet paths. | Use the same loaded registry and disabled set with a boolean lookup, short-circuit disabled IDs before the loaded-registry lock, and use the current host in its frame callback. Keep the list API unchanged. | Native test compares the new lookup with the old predicate across all enable/disable combinations, an unknown ID and registry removal. Avoids allocations for positive checks and avoids the loaded-registry lookup for disabled IDs. No decoder or packet selection change. |
| The ordinary ready decoder batch was moved through another allocated vector and re-counted. | Transfer the existing ready buffer and clear its byte counter directly when every event is due; preserve the original per-plugin held-event ordering and reserve/eviction logic otherwise. | Native test checks buffer transfer, order, held-plugin behavior and byte accounting; existing queue flood/reserve tests remain. Reduces temporary allocations and movement, not delivery intervals or limits. |
| Own-hit engagement activity scanned 30 time buckets for each accepted hit. | Maintain three rolling sums while the anchor second is unchanged, and rebuild exactly from the ring when it advances. Late in-window hits use the same age/slot rules and saturated bucket increments. | Native test compares every step to the original full scan for 20,000 deterministic burst, out-of-order, gap and saturation observations. Same 5/10/30-second peaks, active seconds and gaps. Ring reads fall from 30 per same-second hit to three bounded window updates; actual CPU benefit is not measured. |
| Settings dashboard registered a 3-second timer even when hidden in tray. | Schedule only while booted and visible; restore immediately on the existing show event, including a single coalesced follow-up when a read is in flight. Stop after an in-flight read when hidden and skip unused follow-up reads. Do not pause assistant iframes, native capture or overlays. | Fake-clock test cycles native tray hiding 100 times, document visibility and disposal. Eliminates 20 no-op interval callbacks/minute in a hidden dashboard, not a claim about process CPU. |
| Cooldown panel rebuilt the same lookup maps and polled staleness every second even without a game. | Share an index per immutable row array; stop the watchdog while offline. Preserve the original one-second live checking cadence and 4.5 s freshness threshold instead of expiring exactly at the deadline; this avoids earlier clearing during brief packet gaps. | Fake-clock test checks fresh and stale samples, original live check boundaries, index replacement, repeated samples, immediate game disconnect and teardown. Live alerts and overlay rendering still receive every sample, including in a hidden settings panel. |

## Reviewed; intentionally not changed without profiling

- **DPS / history:** snapshots are already bounded and revisioned; actor/skill and history limits, watched details, own-stat and capture attribution unchanged. Further snapshot frequency or truncation changes could compromise capture completeness.
- **Animations / GPU:** live motion uses a short-lived shared frame clock; Combat Pulse queues are bounded and frame-batched; independent CSS/Web Animations effects and memory-pressure behavior remain untouched. No lowered FPS, opacity, intensity or effects.
- **Hidden Cube and shop:** retain existing vision confidence, capture scheduling, spatial/geometry gates and worker fallback; reducing sample frequency or resolution needs a real minimap/shop replay and latency measurement first.
- **Cleric Helper:** its native state and coordinate work remain gated by enablement; no change to position source, range, sample cadence or death recognition. The new enablement lookup reduces work even for users who leave it off.
- **Event Timers, raid alerts and notifications:** keep native heartbeat, critical queue priority, speech timing, exact schedules, notification session and packet decoding unchanged. The packet tap cannot simply be turned off because settings notifications and pet collection support independent features.
- **Startup/RAM:** disabled assistant iframes are destroyed; enabled frames also contain background assistant logic and cannot be destroyed merely because the dashboard is closed. Further lazy loading/retirement requires separating background services from settings UI and checking notification/capture recovery. Existing memory sampler uses private commit, hysteresis and closed-details retirement; no memory-pressure threshold change.
- **Storage / networking:** retain bounded replay logs and meter histories, atomic saves and exact packet handling. No packet dropping, polling shifts or persistence changes proposed beyond the queue/idle work above.

## Validation

Local source checks: CI fast-check scripts, including DPS meter, Combat Pulse, navigation, lifecycle, raid/roadmap, shop vision, Cleric Helper, party notifications, PvE stats, update notes and signing self-test; staged full assistant bundle and pinned source preparation, staged bridge, workspace, cube replay and assistant regression scripts. Local Chromium launcher lacks the actual executable, and this Linux executor has no Rust toolchain: native compiled tests and Windows browser/installer tests are therefore CI gates, not local passes. No in-game FPS, CPU, private memory or network throughput measurements are available.

## Smoothness-first acceptance

Resource savings are secondary to stable, responsive gameplay. Keep the baseline combat data cadence, animation durations, visual quality, actual alert delivery, and enabled-assistant behavior. Reject an optimization even if it saves memory or CPU when it produces a noticeable delay, flicker, stutter, missed alert, inaccurate combat report, or less reliable recovery. This is stricter than a memory-budget target; use a paired live comparison rather than judging on process RAM alone.

## Live acceptance before merge/release

1. Verify Windows CI (fast checks, native tests, browser regression, clean/upgrade installation) for the candidate SHA.
2. On the same PC/settings/build scenario, collect baseline and candidate private memory with `Measure-Companion-Memory.ps1 -Minutes 120 -IntervalSeconds 5 -Scenario mixed -EnforceBudget`, then repeat a crowded Abyss scenario. Record peak/p95, missing-sample count, CPU, GPU and game frame pacing on both builds. 500 MiB is a target, not a guarantee.
3. Compare standby/tray idle, only DPS enabled, Cleric Helper on/off, crowded Abyss and Ludra/Sanctuary force fights, training dummy party capture (including mid-session restart), and a mixed two-hour session. Verify the combat totals, sample age, missed/critical events, alert delivery, motion and layout against baseline.
4. Reject any increase in missed/late data or any material visual/latency regression; record the actual performance differences instead of assigning an unmeasured percentage.

### Paired local benchmark

On the same Windows PC and same game/settings, collect a baseline, then install the candidate without changing the settings. Repeat each scenario (idle, raid, abyss, mixed). Example PowerShell commands from the repository root:

```powershell
.\Measure-Companion-Memory.ps1 -Scenario idle -Minutes 15 -OutputPath "$env:TEMP\companion-idle-base.csv"
.\Measure-Companion-Memory.ps1 -Scenario idle -Minutes 15 -OutputPath "$env:TEMP\companion-idle-candidate.csv" -BaselineCsv "$env:TEMP\companion-idle-base.csv" -EnforceBudget
```

Use 120 minutes for mixed/long-session validation. The sampler reports paired peak/p95 private memory and mean/p95 CPU only for sufficient complete observations; it warns about unmatched sample counts. Record game frame pacing/FPS and missed or delayed events separately using the same in-game tooling on both versions. No performance percentage or live pass can be inferred from synthetic browser tests.
