# Hidden Cube V2 — tracking and acceptance

Scope: Hidden Cube only. No Bingo or raid changes, no new packet parsing, no memory reading, no game input automation. The current frameless arrow, settings, range/height layout and key checks are preserved.

## Implemented
- Hybrid original gold-sector + independently implemented two-ridge brightness/geometry detection, with rejection of competing headings.
- Bounded desaturated minimap reacquisition, multi-frame placement confirmation.
- Camera capture independent from position freshness (only active with an eligible target and enabled compass); measured 34 ms start-to-start scheduling target, one outstanding capture/processing job.
- Lazy dedicated camera Web Worker, invalidation on configuration changes/collection/page disposal; fallback to local analysis if unsupported. Never queue captured frames.
- Last-known camera-relative guidance while a stationary fix is stale, without advertising reliable height. Stationary retention 60 seconds, moving fix retention remains 6 seconds. Range loss is labeled uncertain for up to 12 seconds; confirmed opening, map/identity change and key loss still invalidate targets. No duplicate rediscovery alert within grace.
- Faster adaptive angle interpolation and distance/elevation proximity voice from confirmed local coordinates.
- Experimental sparse rotational optical flow: compare local luminance patches on both verified viewing-cone ridges across three radius bands. Require agreement within 3 degrees, distinctive correlation peaks, and at least two bands per edge. Use only after absolute recognition fails; direct recognition always wins. One 4.3 KiB anchor profile, no image history or accumulated prediction drift; maximum 160 ms and 35 degrees from the last verified anchor. Flow cannot initialize a heading or renew its expiration. Reset on capture failure, ROI/recalibration, map/identity change, teleport, collection and disposal.

## Validation
- Navigation tests: synthetic hue and edge fixtures, ambiguous/missing frames, relocated minimaps, async worker failure/disposal, angle wrap, safe fallbacks, existing viewport and UI contracts. Optical-flow tests use actual faded/partially obscured cone frames, wrap-around, independent edge disagreement, missing ridges, reset/expiry, direct priority and worker/local parity.
- Staged real archive: upgrade, split, local objectives, redesign, refine, pre-navigation tests, navigation staging, simplify, lifecycle hardening and staged radar tests. Verify stationary camera turns, no capture after collection, rediscovery, position expiry, key/map/identity changes and overlay recovery. Stage checks Boss Telegraph bytes unaffected.
- Synthetic Node microbenchmark (200 alternating 192×192 absolute/partial frames after warm-up, local Linux workspace): median 0.43 ms absolute + anchor, 0.54 ms partial + flow, p95 0.74/0.80 ms respectively. This excludes capture, worker transport, rendering and OS scheduling.
- No Windows/live gameplay measurement yet. Targets: 30 Hz camera, 60 FPS render, <=100 ms input-to-guidance, 2–5 degrees heading error, <=20 MB incremental RAM, <=500 MB Companion total. Measure on 1440p, HDR/SDR, movable/resized minimap, bright/low-contrast terrain, fast turns, stationary/dash, collection and teleport. Disable worker or reduce cadence if measured memory exceeds budget.

## Revised scope / remaining evidence gates
- Visual cube recognition and independent in-game hum detection are deliberately excluded by user decision: cube appearance may change between seasons and users may mute game audio. The game-network cube source remains primary. Existing optional proximity voice output remains unchanged.
- Optical flow is implemented as an experimental confidence-gated fallback, not a replacement for direct recognition. Validate actual minimap sequences (camera rotates vs player translation, moving/resized ROI, low contrast, brief occlusion, fast turns); reduce or disable the fallback if real-world false headings are observed. It does not reduce the cost of absolute detection, which still runs on every captured frame.
- Additional cube classification: existing IDs 1200040 and 1201756 are already in the archive. The AsseylumVA Dec 3/4 commits identify template 1301466, but disagree about regular vs large classification (one-key reward evidence vs later large flag). Verify live type/key requirement before enabling it; do not guess.
- No confirmed S2-specific packet format change is incorporated here. Keep Bingo compatibility investigation separate.

References (ideas only, original implementation):
- https://github.com/dr89mh/aion2-cube-radar/blob/main/src/CubeRadar.Core/Minimap/ViewConeDetector.cs
- https://github.com/problem-xyz/aion2-map-overlay/blob/main/src/map_overlay/vision/engine.py
- https://github.com/fokeiro2020/Aion2CubeGPS/blob/main/modern_engine.py
- https://github.com/AsseylumVA/aion2-cube-radar/commit/2db370fb9e2cc4b596807d4f7072cc067ee4e00f
