# Beginner-first UX overhaul — implementation and acceptance register

Base: v1.7.2. Scope: UX01–UX145 from the source-based usability review. This is an incremental implementation, not a claim that every item is finished. Existing IDs, preference formats, encounter history, capture limits, and update permissions are preserved. No live AION 2 verification has been performed.

| Review IDs | Implemented or retained | Outstanding / needs confirmation |
|---|---|---|
| UX01–08 | First-launch setup; four explicit assistant presets; existing preview and arrangement; missing-overlay recovery; search keywords and tracking/visual destinations | Per-assistant preview from Home; actual setup-required state and live reason reporting for each assistant; exhaustive settings index |
| UX09–12 | Visibility presets; custom matrix; reset and undo; basic per-assistant reason guidance | Unified measured visibility state, complete automatic diagnosis; uniform per-overlay drag/resize |
| UX13–22 | Existing icon tooltips, return to live, target selection, pace labels and reset retained; clearer waiting and player-click guidance | One-time overlay hint; consistent expanded toolbar; live specific missing-damage reasons; verify width and pace behavior |
| UX23–30 | Six tracking presets plus custom, examples, pending/cancel, active configuration label, active-fight two-click confirmation, protection under advanced controls | Live dummy/party/Abyss validation; verify all preset mappings |
| UX31–41 | Quick/advanced modes; quick font, bar fill, brightness and highlight; whole-overlay opacity; existing preset thumbnails, preview, conditional controls, reset/undo; saved-look navigation | Full visual thumbnails for each style, before/after comparison and deeper preset flow; master text-size now implemented |
| UX42–52 | Basic summary and skill list retained, extra hit stats collapsed, mode-specific sorting retained, plain-language labels, observed healing warning, timeline range and survival labels | Full independent overview/skills/timeline/advanced tabs, per-metric explanations, death recap entry and live persistence verification |
| UX53–61 | Recent/clear/wipe/dummy filters; clearer comparison, management labels; existing anonymous reports and comparable PB guard | Two-selection compare UX, filter consolidation, management and capacity organization, automatic run IDs only if reliable |
| UX62–68 | Standby advanced controls collapsed; photo/crop retained; center photo; shared scale/opacity settings retained | Focused crop dialog, fit/fill and opacity simplification; three standby layout shortcuts and eligibility explanation now implemented |
| UX69–76 | Raid callout controls expanded by default, clearer library search; current voice/overlay tests retained | Supported-content/difficulty list, per-voice preview, recommended defaults, in-game verification |
| UX77–86 | Add skill/buff discovery guidance, newest detected entry highlight, clearer alert messages, existing per-character selection limits and tests retained | Dedicated discovery layout and tracker preview, exact alert states, channel UX; copy selected alert options now implemented |
| UX87–94 | Boss HP Tracker name, clearer pin/local HP description and dismiss/resume labels | Freshness labels, preview thumbnails, live boss tracking validation |
| UX95–104 | Existing alignment and two-view capture stages, sample validation and up-to-four resolution profiles; adjustable countdown; clearer setup and errors | Full illustrated wizard and actual per-window live state validation; observed grid/purchase verification indicators now implemented |
| UX105–110 | Key/detection guidance, existing paused state and dismissed management retained | Volume disabled with sound off; unified key summary; preview outside active gameplay where supported |
| UX111–118 | Pins prioritized in category; explicit pin/reminder help; advanced reports and animation controls; source labels preserved | Live prep/start verification; next-event summary and distinct reminder state in row now implemented |
| UX119–124 | Ping & FPS name, jitter explanation, existing FPS remediation, history actions and telemetry explanation | Plain-language performance summary and runtime verification |
| UX125–134 | Recovery actions, basic vs technical readings, file backup import/export attempt with JSON fallback and review, existing update/security controls retained | Native backup save verification, reorganize preference sections, specific health fixes and update state improvements |
| UX135–145 | Consistent labels, focus outline, progressive disclosure; existing error, save, reset controls preserved | Full shared design system, complete accessibility/keyboard/DPI and per-assistant consistency audit |

## Verification
- JS syntax checks and duplicate HTML ID checks were performed on changed plain JS/HTML during authoring. These do not prove runtime correctness.
- Existing browser regression tests adjusted for intentional changes in disclosure; new tracking preset/cancel coverage added.
- Windows CI must pass before a public release. Do not claim that all 145 UX items are complete or verified until the outstanding column is closed.
- Live game tests remain required for capture, visibility, locking, shop calibration, audio and performance.

## Follow-up CI and implementation
- Run 49104250955 passed fast checks, Windows build/native tests and all six installation scenarios. Browser regression failed because the CSV search shortcut did not open History actions. Fixed the real focus handler and updated regression assertions for intentionally renamed labels.
- Added shared text sizing, standby layout shortcuts and eligibility explanation, next-event summary and reminder state, copying selected alert options, and observed shop verification indicators. New revision still needs browser and live validation.
