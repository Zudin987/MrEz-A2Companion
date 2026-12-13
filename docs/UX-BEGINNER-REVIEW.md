# Beginner-first UX overhaul — implementation and acceptance register

Base: v1.7.2. Scope: UX01–UX145 from the source-based usability review. This is an incremental implementation, not a claim that every item is finished. Existing IDs, preference formats, encounter history, capture limits, and update permissions are preserved. No live AION 2 verification has been performed.

| Review IDs | Implemented or retained | Outstanding / needs confirmation |
|---|---|---|
| UX01–08 | First-launch setup; four explicit assistant presets; existing preview and arrangement; missing-overlay recovery; search keywords and tracking/visual destinations | Home test shortcuts, grouped and build-time control-label search, last assistant-reported setup status implemented |
| UX09–12 | Visibility presets; custom matrix; reset and undo; basic per-assistant reason guidance | Native read-only on-demand visibility state now includes all assistants and shop windows. Automatic full causal diagnosis and uniform per-overlay drag/resize remain |
| UX13–22 | Existing icon tooltips, return to live, target selection, pace labels and reset retained; clearer waiting and player-click guidance | One-time overlay hint; consistent expanded toolbar; live specific missing-damage reasons; verify width and pace behavior |
| UX23–30 | Six tracking presets plus custom, examples, pending/cancel, active configuration label, active-fight two-click confirmation, protection under advanced controls | Preset mappings covered by added unit test; live dummy/party/Abyss validation remains |
| UX31–41 | Quick/advanced modes; quick font, bar fill, brightness and highlight; whole-overlay opacity; existing preset thumbnails, preview, conditional controls, reset/undo; saved-look navigation | Quick bar style samples and previous-look comparison implemented; exhaustive thumbnails and deeper preset flow remain |
| UX42–52 | Basic summary and skill list retained, extra hit stats collapsed, mode-specific sorting retained, plain-language labels, observed healing warning, timeline range and survival labels | Independent analysis sections and death recap access implemented; per-metric explanations and live persistence verification remain |
| UX53–61 | Recent/clear/wipe/dummy filters; clearer comparison, management labels; existing anonymous reports and comparable PB guard | Direct saved-fight comparison, collapsed additional filters and history management implemented; manual run grouping retained because no reliable automatic run identity is established |
| UX62–68 | Standby advanced controls collapsed; photo/crop retained; center photo; shared scale/opacity settings retained | Focused crop section, fit/fill, three standby layout shortcuts, eligibility and opacity relationship explanations implemented |
| UX69–76 | Raid callout controls expanded by default, clearer library search; current voice/overlay tests retained | Per-voice select-and-preview buttons and supported encounter group summary derive from actual available UI; live content/difficulty verification remains |
| UX77–86 | Add skill/buff discovery guidance, newest detected entry highlight, clearer alert messages, existing per-character selection limits and tests retained | Sample layout preview, copy options and clearer observed states added; richer discovery and per-channel design remain |
| UX87–94 | Boss HP Tracker name, clearer pin/local HP description and dismiss/resume labels | Freshness labels, preview thumbnails, live boss tracking validation |
| UX95–104 | Existing alignment and two-view capture stages, sample validation and up-to-four resolution profiles; adjustable countdown; clearer setup and errors | Illustrative shop views and observed grid/purchase verification implemented; actual live per-window validation remains |
| UX105–110 | Key/detection guidance, existing paused state and dismissed management retained | Volume disabled with sound off; unified key summary; preview outside active gameplay where supported |
| UX111–118 | Pins prioritized in category; explicit pin/reminder help; advanced reports and animation controls; source labels preserved | Live prep/start verification; next-event summary and distinct reminder state in row now implemented |
| UX119–124 | Ping & FPS name, jitter explanation, existing FPS remediation, history actions and telemetry explanation | Plain-language measured summary implemented; runtime verification remains |
| UX125–134 | Recovery actions, basic vs technical readings, file backup import/export attempt with JSON fallback and review, existing update/security controls retained | Settings shortcuts and suggested health fixes added; native backup save verification and update state refinements remain |
| UX135–145 | Consistent labels, focus outline, progressive disclosure; existing error, save, reset controls preserved | Full shared design system, complete accessibility/keyboard/DPI and per-assistant consistency audit |

## Verification
- JS syntax checks and duplicate HTML ID checks were performed on changed plain JS/HTML during authoring. These do not prove runtime correctness.
- Existing browser regression tests adjusted for intentional changes in disclosure; new tracking preset/cancel coverage added.
- Windows CI must pass before a public release. Do not claim that all 145 UX items are complete or verified until the outstanding column is closed.
- Live game tests remain required for capture, visibility, locking, shop calibration, audio and performance.

## Follow-up CI and implementation
- Run 49104250955 passed fast checks, Windows build/native tests and all six installation scenarios. Browser regression failed because the CSV search shortcut did not open History actions. Fixed the real focus handler and updated regression assertions for intentionally renamed labels.
- Added shared text sizing, standby layout shortcuts and eligibility explanation, next-event summary and reminder state, copying selected alert options, and observed shop verification indicators. New revision still needs browser and live validation.

## Third implementation pass
- Run 49105870129 completed successfully across all automated jobs (release skipped on feature branch).
- Added independent player analysis sections, native on-demand visibility check, Home test shortcuts, additional search links, photo fit/fill, quick visual samples and previous-look comparison, tracker states, and illustrated shop guidance. This revision must pass the full regression workflow; remaining items are not marked complete prematurely.

## Fourth implementation pass
- Added guarded native visibility status for all eight assistant IDs, settings section shortcuts, contextual connection fixes, direct two-fight history comparison, capture missing-data explanations, active-section-only skill rendering, event test shortcut and tracker layout example. Preset mapping unit test added. Native and browser checks must pass before release; game-only acceptance items still require real AION 2.

## Fifth implementation pass
- Browser run 49107668971 identified changed charge-counter text. Restored the original charge and inactive labels while keeping clearer ordinary cooldown and active buff states.
- Added last assistant-reported setup status, grouped setting deep links, per-voice select-and-preview buttons, collapsed history filters and history management, and a dismissible meter help hint. No new background polling. Latest revision requires CI verification.

## Sixth implementation pass
- Build-time settings index reads static packaged labels and controls, including generated standby labels, with sanitized IDs/classes and bounded result count. Direct search opens owning tabs/disclosures without altering preferences. Added fixture and browser regression coverage. Supported raid group summary derives from the actual mechanics library. New revision needs CI verification.
