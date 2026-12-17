# Raid Assistant content expansion — development review

Sources pinned in raid-content-reference.json. The reference includes 54 bosses, 202 source triggers and 201 reviewed instructions. The first-stage import has 34 candidate trigger records on 17 exact maps; existing Companion boss groups and wording take priority. Source lines and review scope are retained. Only exact Global entries with no stage restriction are enabled, and a trigger only applies on its approved map/difficulty. Non-raid content is text-only. No guessed world/Abyss alert mappings or unverified regional mechanics are activated. The upstream registry is not proof of Global live validation; live captures and full CI remain release gates. Existing offline raid speech is unchanged. Native map filtering stays limited to explicit known maps; disabling a category prevents JS mechanic processing, but native per-category preference synchronization remains follow-up work. The original upstream source is GPL-3.0; source attribution is retained.

## Remaining work before release
- Validate all generated runtime anchors and Windows tests, text-only wave/audio behavior, preference persistence and map transitions.
- Research exact field/Abyss triggers and upcoming regional encounters; keep them silent until map, boss and trigger are verified.
- Review existing raid phrasing and offline clip compatibility separately, so existing Ludra calls are not regressed.
- Test in live Global gameplay; no release until regression and build checks pass.

## Expanded client-dialogue fallback
89 additional exact cast/use client-dialogue records are included where no approved Global directional instruction matches the difficulty. They display an explicitly labelled boss quote rather than an invented action, with no inferred phase. Full regional registry references are retained separately for later review, including unreleased content. Field-boss client skill IDs for Nahma and Executor Kaira are recorded as reference only; their generic Attack labels are not a verified skill-to-mechanic mapping. These field maps remain inactive pending actual mapping. Source: https://aion2pedia.com/db/npc/2600084/ and https://aion2pedia.com/db/npc/2600098/. The expanded map count is 34.

## Recovered legacy Boss Telegraph audit (2026-12-02)

The user's archived `boss-telegraph-callout-audit.csv` predates the raid-only restriction in v0.1.9-action.37. It contains 389 rows, 57 boss names and 20 dungeon labels; rows include cast/use/status and supporting signals, not 389 distinct actionable warnings. Use the historical review alongside the current pinned upstream registry; it is not independent verification of the current Global client.

The 54 boss names in the current expansion registry all occur in the historical audit. The following three names occur only in the historical audit relative to that registry:

| Dungeon / boss | Event / ID | Historical action | Review status |
|---|---|---|---|
| Central Abyss Fusion Reactor | Excluded | Not restored | Deliberately removed by the user; generation explicitly excludes the boss and skill 1802550. |
| Fire Temple / Black Smoke Murute | cast 1600720 | Get out now. | Boss owner/player response needs corroboration. Keep inactive. |
| Fire Temple / Red Spark Ignus | cast 1600850 | Move in close to Ignus. | Boss owner/player response needs corroboration. Keep inactive. |
| Fire Temple / Red Spark Ignus | self-abnormal 16008401 | Fire bomb on you. Drop it at the edge. | Boss owner/player response needs corroboration. Keep inactive. |

Before release, reconcile the full archived audit against the packaged baseline and the expansion registry using event type, ID, boss, map, difficulty and stage; don't compare phrase counts as trigger counts. Review existing wording and use precise, short action instructions in preference to dialogue fallback when the exact trigger and difficulty are supported. Keep unsupported regional/owner mappings inactive; preserve Ludra Bingo and existing raid audio compatibility. The archived evidence scopes include 108 shared boss-status rows, 91 client-dialogue/named-mechanic rows and 28 rows requiring live mode/owner corroboration. These must not be promoted wholesale into live directional callouts.

Legacy source references recorded in the audit: https://github.com/taengu/A2Tools-Plugins/blob/0ebf38883d448f8fadb2b4f07cb09dbf6fb42e46/plugins/boss-telegraph/bosses.js and https://github.com/taengu/A2Tools-Plugins/blob/0ebf38883d448f8fadb2b4f07cb09dbf6fb42e46/tools/boss-telegraph/mechanics.json.

## Latest release comparison and recovery policy

Baseline: v1.10.11 (834d47c6b5f6e7550fa0a87a3561828293564f11). The tagged ZIP's raw boss catalog contains 218 calls, 23 boss keys and eight content groups, including one retired Reactor record. Applying the missing-boss/group and duplicate-key filters to the 123 expansion candidates yields 115 new records across 31 bosses and 34 exact maps: 34 scoped directional instructions and 81 client-dialogue warnings; eight candidates overlap existing content and are skipped. The generator excludes the retired Reactor record and checks that every other baseline call, boss and group is unchanged. All candidate map scopes are statically checked against their source group. Exploration-only variants lacking a confirmed exact map, Fire Temple owner/mechanic mappings, and unsupported regional variants remain reference-only. These are static catalog checks, not live gameplay or full Windows build validation. The user requested recovery of absent content only; do not restore previously removed content or overwrite current raid behavior.

## Overview complexity regression

The eight activity selectors are now grouped in a native, collapsed Content preferences disclosure on the existing Raid Overview. The 11-primary-control budget remains unchanged; no new tab or default expanded settings section is added. Browser coverage checks the default collapsed state, all eight selectors, text-only versus voice-capable modes, storage writes, preservation of the expanded state while changing preferences, and keyboard collapse. The previous run (49541976354) failed solely on the 18-visible-control budget; a new Windows run must verify this correction before release.

## Action-only warnings (2026-12-17)

Supersedes the earlier dialogue-fallback policy. Of the 138 reference candidates, 58 already have actions; 31 of the 80 dialogue candidates now resolve to short actions from explicit in-game hints or an existing Global guide entry with matching boss, event, ID and map/difficulty scope. The other 49 dialogue candidates remain reference-only, and unsupported maps of partially resolved records are omitted. These counts are before existing baseline-group and duplicate filtering. No KR-only direction or unverified stage-specific instruction is promoted. The 15 Submerged Life Temple triggers retain the existing scoped instructions and show mechanic-specific names, without an inferred countdown, on the other recognized maps. The renderer strips dialogue from warning text and speech while preserving actual action strings and existing special mechanics. Full packaged Windows regression and live Global validation remain required; no release is triggered by this change.
