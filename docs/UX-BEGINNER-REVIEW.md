# Beginner UX acceptance register for v1.8.0

PR #5 builds on v1.7.2. This register describes the behavior to check in the packaged application. Each ID is mapped once. The evidence column identifies how to check the group. A source review or simulated input cannot establish what happens on a live server.

## Setup and visibility

| IDs and behavior | Evidence and limits |
|---|---|
| UX01 opens skippable Quick setup on first use. UX02 offers four assistant configurations with a review before applying. UX03 explains prerequisites. UX04 puts tests or examples on Home. | Browser checks cover welcome, profile review, assistant switches and preview routing. Setup changes assistant switches only. |
| UX05 explains missing overlays. UX06 links directly to relevant controls. UX07 keeps Arrange, Recover and Layout profiles on Home. UX08 searches pages, tasks and packaged settings with Ctrl+K. | Browser checks cover search, keyboard focus, conditional settings and expanded sections. Search has a bounded result list and excludes temporary confirmation buttons. |
| UX09 provides visibility presets and a custom matrix with reset and undo. UX10 separates assistant state, last report and visibility. UX11 checks native windows on demand. UX12 offers one arrangement flow, saved positions and recovery. | Browser and native tests cover rule changes and layout validation. Check real window movement, focus, monitor changes and click-through on Windows. Sizing uses controls supported by each overlay. Shop badges stay anchored to calibrated cards. Unknown reasons remain guidance. |

## DPS Meter

| IDs and behavior | Evidence and limits |
|---|---|
| UX13 names toolbar actions. UX14 explains unlocking. UX15 gives a dismissible player-details hint. UX16 returns to live combat. UX17 distinguishes current and average DPS. UX18 explains width-dependent columns. | Widget tests exercise pointer and keyboard access, live and historical views, widths, sorting, player details and party frames. |
| UX19 explains waiting and missing damage. UX20 gives pace text alongside colors. UX21 switches targets. UX22 exposes encounter reset. | Synthetic combat and widget checks cover eligibility, target scope and insufficient evidence. Check actual party, force and boss transitions in game. |
| UX23 provides tracking presets. UX24 gives examples. UX25 keeps Apply visible. UX26 cancels pending edits. UX27 distinguishes saved and pending choices. UX28 warns on live changes. UX29 puts Abyss protection in advanced settings. UX30 names the active configuration. | Preset mapping, cancel and encounter tests cover scope and protection. Verify party joins at a dummy, timed trials and crowded Abyss fights live. |
| UX31 separates Quick and Advanced. UX32 shows style samples. UX33 previews meter states. UX34 gives one overall opacity control in Quick. UX35 sizes text together while retaining individual controls. | Browser checks cover immediate preview, examples, Quick sizing, undo and independent advanced controls. Check readability over real bright and dark scenes. |
| UX36 groups saved looks and guards replacement and deletion. UX37 labels activity-based appearance changes. UX38 identifies the active override. UX39 previews the previous look. UX40 retains category reset and undo. UX41 shows relevant style options. | Browser and appearance tests cover migration, validation, saved looks, base appearance and activity overrides. |
| UX42 separates analysis sections. UX43 starts with the overview. UX44 folds detailed hit information. UX45 uses plain labels. UX46 explains metrics and denominators. UX47 adapts sorting to the skill view. | Detail fixtures check direct hits, periodic damage, critical impact, unknown rates and skill sorting. Avoid class ratings based on unverified critical thresholds. |
| UX48 explains missing data. UX49 labels healing as observed. UX50 keeps player and analysis selection during updates. UX51 offers 30 seconds, 60 seconds or the whole fight. UX52 links to deaths and survival. | Timeline and widget checks cover gaps, partial captures, identity and new pulls. Observed healing cannot establish effective healing or overheal. |
| UX53 starts with recent fights. UX54 groups date, class and player filters. UX55 labels the comparison fight. UX56 compares two saved fights. UX57 puts import and backup in History management. | Browser, storage and comparison checks cover filters, saved encounters, import, partial data and recovery. |
| UX58 suggests a dungeon visit with manual labels available. UX59 keeps report sharing anonymous by default. UX60 links retention and recording with confirmation before automatic deletion. UX61 limits records to comparable fights. | Suggestions use consecutive local fights on the same server, character, class and dungeon with gaps of at most ten minutes. They never write labels. Tests check exclusions, anonymity, invalid retention values and calendar cutoffs. |
| UX62 puts photo and preview together. UX63 focuses the crop editor. UX64 offers Fit and Fill. UX65 folds detailed styling. UX66 explains standby eligibility. UX67 explains opacity and hover. UX68 offers three layout shortcuts. | Browser checks cover crop, navigation, layout selection, photo persistence and telemetry. Verify actual idle and focus transitions in game. |

## Other assistants

| IDs and behavior | Evidence and limits |
|---|---|
| UX69 prioritizes raid warning switches. UX70 keeps supported mechanics enabled on fresh installs. UX71 separates the mechanics library. UX72 derives supported content and difficulty from the bundled catalog. | Review the packaged catalog and exercise supported and unsupported maps. Live raid coverage depends on received events. |
| UX73 previews each available voice. UX74 recommends volume and speed. UX75 explains inactivity. UX76 exposes callout and Bingo tests. | Browser and widget checks cover raid controls and overlays. Listen on Windows and check Bingo on each supported Ludra difficulty. |
| UX77 guides skill and buff discovery. UX78 highlights the latest detection. UX79 puts selections first. UX80 provides Timer, Popup and Voice choices. UX81 folds optional early alerts and custom text. | Browser checks use simulated discoveries and selected entries. Verify real charge events and skill identities in game. |
| UX82 supplies alert text. UX83 copies options between selected entries. UX84 distinguishes active, expired, ready, cooling and waiting. UX85 explains the eight-entry limit. UX86 previews the chosen layout. | Check recorded transitions, expiry just after selection, layout changes and limits. Estimated charges remain labeled. |
| UX87 uses Boss HP Tracker. UX88 prioritizes automatic tracking. UX89 folds manual pins. UX90 shows live or last-seen status. UX91 explains local HP limits. UX92 dismisses current bosses. UX93 restores discovery. UX94 previews each layout. | Browser checks cover live updates, keyboard focus, layout reset, dismissal and simulated Ludra wipes. Stress fixtures feed 100,000 readings. Pinning cannot supply remote HP. |
| UX95 guides shop alignment and capture. UX96 reports setup state. UX97 illustrates both views. UX98 validates samples. UX99 allows a capture delay. | Shop fixtures check window movement, cancellation and distinguishable views. Actual pixel matching needs the player's game window. |
| UX100 retains safe calibration across resizes. UX101 explains recalibration and confirms clearing. UX102 folds fallback timing. UX103 keeps daily controls together. UX104 verifies grid and purchase transitions. | Browser tests simulate shop, purchase, resize, focus loss and Abyss entry. Confirm real badge positions and visibility after Alt+Enter. |
| UX105 combines detection and key status. UX106 explains required keys. UX107 disables volume when silent. UX108 folds dismissed cubes. UX109 identifies the Abyss pause. UX110 offers a radar test or labeled example. | Widget checks cover full and compact layouts. Verify key consumption, movement and pause behavior in game. |
| UX111 shows the next event. UX112 puts pins first within the selected list. UX113 separates pin and reminder status. UX114 labels pin controls. UX115 separates preparation from start. | Browser checks cover default pins, adding and removing pins, server changes and test reminders. Check real start times in game. |
| UX116 defaults to automatic server selection. UX117 distinguishes observed, estimated and reported schedules. UX118 folds reporting and motion settings. | Check source labels and optional requests. Appearance reset preserves pins, server and reminders. |
| UX119 uses Ping & FPS. UX120 explains ping stability. UX121 gives FPS remedies. UX122 separates overlay and sampling. UX123 puts CSV under History actions. UX124 summarizes measured performance. | Browser checks cover history, daily recording, CSV, simulated telemetry and standalone overlay reset. Verify unavailable counters and administrator access on Windows. |

## Settings and shared behavior

| IDs and behavior | Evidence and limits |
|---|---|
| UX125 separates preferences, updates, layouts and backup. UX126 writes a new file to Downloads with manual fallback. UX127 explains scope and previews restore. UX128 recovers missing overlays. | Native and browser checks cover file creation, overwrite refusal and restore validation. Only assistant switches and visibility rules are included. History, photos, presets, calibration, layout profiles and trust permissions stay separate. |
| UX129 folds technical details. UX130 shows connection and capture health. UX131 gives context-specific fixes. UX132 copies diagnostics. UX133 distinguishes update progress, waiting and errors. UX134 keeps unsigned updates opt-in. | Workspace tests cover timeouts, stale responses, failed saves and recovery. Release signature and checksum checks remain in the Windows workflow. |
| UX135 aligns names and switches. UX136 shares control styles and spacing. UX137 gives empty, error and retry states. UX138 keeps descriptions beside controls. UX139 adds inline guidance. | Review all eight packaged assistant pages and the workspace at narrow and wide sizes. Inspect accessible names and duplicate IDs. |
| UX140 keeps primary actions in reach. UX141 identifies examples and previews. UX142 guards destructive changes or provides undo. UX143 scopes resets to the relevant assistant. | Browser checks cover visibility undo, layout deletion, calibration and retention cancellation, presets and appearance resets. |
| UX144 supports keyboard focus, contrast and reduced motion. UX145 adapts to narrow windows and display scaling. | Browser checks exercise six widths from 420 to 1,107 CSS pixels, plus compact and enlarged overlays. Real Windows DPI, multi-monitor movement, assistive technology and in-game contrast need manual acceptance. |

## Release gate

Run the fast checks, packaged Windows browser regression, native build and tests, clean installation and all five upgrade paths on the candidate. The release job is skipped on development branches. Use the linked workflow in PR #5 for the current result.

Live AION 2 verification is separate. Record the game version, map, display scale and reproduction steps for any failures. For crowded Abyss checks, compare memory before combat, during a crowd and after leaving. Synthetic bounds on retained samples do not establish process memory use on a live client.
