# Player Details and performance candidate

This candidate integrates the supplied skill index (310 exact IDs, 885 normalized names, 285 WebP files; 283 distinct referenced files). No guessed family normalization or new buff/debuff artwork is added. Local skill icons are packaged before the assistant fingerprint; generic fallback remains for unmatched skills. Expanded rows are rendered on demand and filtered skill nodes are retained only for the current bounded actor skill list.

Detached Player Details uses native work-area clamping, independent click-through locking, persisted manual dimensions and the existing persisted window position. Auto sizing occurs at first display or deliberate section/expansion navigation, not each combat update. Keyboard arrows and a diagonal grip resize; double-click restores auto sizing. Live native combat capture, history checkpoint cadence and updater behavior remain unchanged.

Performance changes: revisioned meter delivery avoids redundant heartbeat rendering, party frame elements are reused, closed skill expansions skip updates, hidden dashboard status paints are deferred, duplicate status work is coalesced, native skill name cache avoids needless full-cache flushes on hits, and single-target combat skips a redundant stale-target scan. Memory measurement reports sampled peak, p95, and an optional 500 MiB budget check across the process tree.

## Release and live acceptance

- Require fast checks, browser regression, native Windows build and clean/upgrade tests on the exact combined candidate.
- Verify in real AION 2: short and long skill lists; first open, reopening and manual persistence; horizontal/vertical/diagonal drag; 100/125/150% DPI and monitor removal; independent locking; offline icons in installed bundle; game frame times and captured-event parity.
- Run `Measure-Companion-Memory.ps1 -Minutes 120 -IntervalSeconds 5 -Scenario mixed -EnforceBudget` and repeat in crowded Abyss. 500 MiB is a sampled private-memory acceptance target, not a hard WebView2 allocator limit.
- Automatic process-tree private-commit sampling runs off the capture thread every 10 seconds. At 470 MiB expensive meter motion is suppressed; after two complete samples below 420 MiB it resumes. Closed Player Details WebViews retire after 45 seconds (2 seconds under pressure), without changing the other overlays or background logic. Remaining performance work requires profiling: higher-frequency compact render stream, broader assistant runtime/UI separation, further preloading and overlay latency/CPU/FPS measurement. Do not claim these are implemented or claim a measured memory ceiling without live results.
