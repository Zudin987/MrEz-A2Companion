# Hidden Cube V2 — tracking and acceptance

Scope: Hidden Cube only. No Bingo or raid changes, no new packet parsing, no memory reading, no game input automation. The current frameless arrow, settings, range/height layout and key checks are preserved.

## Implemented
- Hybrid original gold-sector + independently implemented two-ridge brightness/geometry detection, with rejection of competing headings.
- Bounded desaturated minimap reacquisition, multi-frame placement confirmation.
- Camera capture independent from position freshness (only active with an eligible target and enabled compass); measured 34 ms start-to-start scheduling target, one outstanding capture/processing job.
- Lazy dedicated camera Web Worker, invalidation on configuration changes/collection/page disposal; fallback to local analysis if unsupported. Never queue captured frames.
- Last-known camera-relative guidance while a stationary fix is stale, without advertising reliable height. Stationary retention 60 seconds, moving fix retention remains 6 seconds. Range loss is labeled uncertain for up to 12 seconds; confirmed opening, map/identity change and key loss still invalidate targets. No duplicate rediscovery alert within grace.
- Faster adaptive angle interpolation and distance/elevation proximity voice from confirmed local coordinates.

## Validation
- Navigation tests: synthetic hue and edge fixtures, ambiguous/missing frames, relocated minimaps, async worker failure/disposal, angle wrap, safe fallbacks, existing viewport and UI contracts.
- Staged real archive: upgrade, split, local objectives, redesign, refine, pre-navigation tests, navigation staging, simplify, lifecycle hardening and staged radar tests. Verify stationary camera turns, no capture after collection, rediscovery, position expiry, key/map/identity changes and overlay recovery. Stage checks Boss Telegraph bytes unaffected.
- No Windows/live gameplay measurement yet. Targets: 30 Hz camera, 60 FPS render, <=100 ms input-to-guidance, 2–5 degrees heading error, <=20 MB incremental RAM, <=500 MB Companion total. Measure on 1440p, HDR/SDR, movable/resized minimap, bright/low-contrast terrain, fast turns, stationary/dash, collection and teleport. Disable worker or reduce cadence if measured memory exceeds budget.

## Remaining work / evidence gates
- Independent visible cube recognition needs labeled gameplay frames (multiple rotations, sizes, lighting, similar effects); the existing SDK provides minimap pixels only, not a reliable high-resolution world viewport. Do not turn glow matches into confirmed cube locations.
- Independent in-game hum detection needs a permitted audio capture interface and labeled positive/negative clips. Stereo balance is not a world bearing, height or distance.
- Optical flow is experimental: first benchmark edge + color on real minimap sequences before adding another tracking path.
- Additional cube classification: existing IDs 1200040 and 1201756 are already in the archive. The AsseylumVA Dec 3/4 commits identify template 1301466, but disagree about regular vs large classification (one-key reward evidence vs later large flag). Verify live type/key requirement before enabling it; do not guess.
- No confirmed S2-specific packet format change is incorporated here. Keep Bingo compatibility investigation separate.

References (ideas only, original implementation):
- https://github.com/dr89mh/aion2-cube-radar/blob/main/src/CubeRadar.Core/Minimap/ViewConeDetector.cs
- https://github.com/problem-xyz/aion2-map-overlay/blob/main/src/map_overlay/vision/engine.py
- https://github.com/fokeiro2020/Aion2CubeGPS/blob/main/modern_engine.py
- https://github.com/AsseylumVA/aion2-cube-radar/commit/2db370fb9e2cc4b596807d4f7072cc067ee4e00f
