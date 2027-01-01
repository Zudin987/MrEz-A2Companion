# Hidden Cube Radar V4

## Gameplay review (1 Jan 2027)
46.44-second, 1280×720 user recording: repeated live/last-known transitions while traversing rocks and foliage; direction changes and loss near the target, including elevation changes. At roughly 36–44 seconds the position is old again. The video is not a decoded event or calibrated camera replay; exact coordinate/yaw error and recording overhead cannot be measured from it.

## V4 behavior
- Camera-relative world bearing only; never silently substitute character/travel yaw or north-up. Auto north correction retains the fixed north-up convention and existing terrain calibration. A conflicting cone immediately suspends the arrow until confirmed.
- Keep a stable target identity through uncertain observations; require two distinct, recent position observations for a discretionary target switch. Collection/removal, map and identity resets still invalidate immediately.
- Neutral last-known/reacquiring marker with horizontal distance when confidence is inadequate; no extrapolation of the arrow. At 5 m horizontal proximity (7 m exit hysteresis), use proximity and independent elevation cues; never claim arrival based on horizontal range alone.
- Retain cached minimap geometry, multi-frame heading verification, native capture single-flight, timed full-client reacquisition and manual HUD override; prioritize reacquiring/nearby frames, slow down when far. Bounded capture latency accommodates moderate contention. Debug recording remains opt-in and does not control tracking cadence; avoid extra snapshot work between recorded samples.
- Disabled feature cancels sampling, calibration and worker lifetime; an already in-flight capture may complete but is discarded by epoch guards.

## Verification
Navigation regression covers camera rotation, loss, stale positions, elevation, proximity hysteresis, duplicate observations, replacement and collection. Staged runtime tests cover real panel integration and arbitrary HUD geometry. Live Windows gameplay, packet truth, recording-mode performance and CPU/RAM still require retesting. Video is not committed.

## Follow-up: idle radar reset (35.83-second recording)
The second recording shows the radar repeatedly reporting last-known distances even when stationary and also while traversing terrain. The model previously treated no packet for 1.5 s as stale and removed the displayed coordinates after 6 s (moving) or 60 s (stationary); verified terrain positions also had an unconditional 12 s cap. These are separate from cube existence. Preserve the last authoritative position for display until map/identity/lifecycle invalidation, but never present it as live after freshness expires. A fixed minimap reference can now continually renew horizontal stationary confidence while repeatedly matched, with an 800 ms maximum capture gap; movement, mismatch, or geometry changes invalidate it. Elevation remains unverified without fresh authoritative altitude. The 12 s/25 m bounds remain for moving visual estimates. No new polling or capture when the assistant is disabled.
