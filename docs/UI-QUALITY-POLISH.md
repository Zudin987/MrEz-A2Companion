# UI quality & polish — acceptance matrix

Baseline: main after #137–139. This is a presentation and reliability pass, not a new theme or a capture overhaul. Existing application logo, hexagon assets, user-selected opacity, presets, combat arithmetic, alert cadence, native capture policy, main DPS animation, and privacy boundaries are protected.

## Changes and evidence
| Audit item | Treatment |
| --- | --- |
| A1 / B1/B5 | Player Details uses final row slots with a brief opacity-only fade for genuine live reorders. Explicit sort/filter/tab changes cancel motion. Main meter rank/fill motion unchanged. Browser test samples six animation frames for overlapping row rectangles. |
| A2/A3 | Contrast outlines on raid callouts and event labels; consistent two-line event label slots and timer baselines; dark/bright/busy preview fixtures. Retain the user-controlled callout colors/opacity and existing timer opacity and icon effects. |
| A4 / B4 | Foreground-only standby and DPS metadata contrast. Numeric alignment, no additional displayed averages or panel-opacity change. |
| A5 / B2/B3/B6/B7/B10 | Keep encounter title separate from truthful capture warning; full name and title tooltips; known/unknown state unchanged. Existing 320px fit and 16-member tests retained. |
| A6 | Arrangement width and height limited to the target physical work area; independently scrollable secondary controls, human-readable names, selection count, action feedback and reachable Done/Cancel. Test reduced logical widths; physical DPI and multi-monitor placement need live Windows validation. |
| A7 | Cleric Helper coalesces presentation and serializes native/strip switches. Delayed-close/latest-roster test. No new capture polling or timer. Native IPC failure and live resurrection states still need real-game verification. |
| B8/B9 | Preserve custom profiles and animation, add keyboard focus/scroll margins; existing preset, resize and lost-pointer-capture regression remains. Native resize handle ergonomics and all opacity/background combinations require visual retest. |
| C1/C2/C3/C6 | Home idle next step, remove duplicate Combat Tracker and decorative PvE section headings; compact objective empty state. Preserve necessary experimental qualifiers. |
| C4/C5/C7–C12 | Shared desktop control spacing, bounded text/diagnostic wrap, compact save feedback, recovered-assistant notification dismissal, focus indicators, consistent unavailable class placeholder and clearer arrangement feedback. Existing settings/access controls remain. |
| Assistant polish | Raid outline + balanced voice cards; timers aligned labels; standby/footer contrast; combat tracker digits; cube close control and range text; Cleric strip contrast; party unknown icon; PvE headings; objective empty state; shared widget/desktop spacing. Combat Pulse preview idle cue is settings-only. |
| Further UX refinements | Existing raid segmented selectors, troubleshooting disclosures and preview control flow deliberately retained (replacing working controls without actual visual confirmation risks regressions). Any remaining menu restructuring, tooltip audit, detailed preset-by-preset tuning or more informative Home data should follow the screenshot review, not speculative new runtime work. |

## Verification
- Local JavaScript regressions and pinned upstream preparation.
- Real packaged assistant staging including 1,200 voice clips and all existing mechanic, navigation and workspace tests.
- Windows workflow on this branch captures screenshot artifacts, with additional intermediate-frame collision, small arrangement, contrast and baseline checks. Do not treat tests as passed until the run completes.
- Required manual acceptance: 720p/1080p/1440p/4K/ultrawide, 100/125/150/175/200% DPI and multiple monitors, long CJK names, bright/dark/busy game scenes, all built-in and custom appearances and representative 25/50/60/75/100% supported opacity settings. Exercise launch/standby/combat/wipe/reconnect, concurrent notifications and actual native overlay fit.
- Compare paired in-game CPU, working set, GPU/frame times before and after, including disabled assistants; reject visible animation/detection/accuracy regressions even if resource use falls. No new steady-state polling and no new windows. The 500 MB RAM target is a live measurement goal, not a verified claim.

No version bump, tag, release request or automatic publish.
