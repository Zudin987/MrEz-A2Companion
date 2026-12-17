# Runtime smoothness pass — v1.12.1 baseline

Source-based review on 219ee73. No capture rules, skill calculations, assistant authorization, alert semantics, compiler settings or public release changes. v1.12.1 release CI passed; live Windows memory and game FPS remain unmeasured here.

- Player details: coalesce native size messages, preserve width when returning to auto-fit, re-fit after filters/toggles/viewport changes, avoid redundant forced layout on unchanged content geometry, terminate resize on pointer loss or lock, and stop pending work after disposal.
- Shared overlay sizing: serialize area updates and retain only newest pending rectangle, retry a transient stationary IPC failure once, never send after teardown. No delay added to combat event delivery.
- Performance history: preserve row nodes and update only modified days rather than iterating and rewriting all 60 records for every live sample. Hidden views retain bounded dirty state; daily export is unchanged.
- Native pressure hysteresis: a failed sample cannot count toward consecutive low-memory recovery.
- Tests: add dirty-row/bounded history, IPC coalescing, lost resize capture and failed memory sample cases. Existing all-assistant gates remain mandatory.

Further audit: existing capture queues, Combat Pulse caches, DPS history, KDA identity isolation, event timers, cooldown state, shop gating and cube/raid staging are bounded or have prior regression cases. No verified live game traces, full package extraction or Windows frame timings are available here. A wider change to animation cadence or caches without measurements could regress combat accuracy. Keep whole process-tree peak private commit below 500 MiB; 200–300 MiB user-reported baseline is not a measured candidate result. Use the existing sampler and compare mixed combat, crowded Abyss, idle and recovery. Review live raid/cube/game-data behavior separately.
