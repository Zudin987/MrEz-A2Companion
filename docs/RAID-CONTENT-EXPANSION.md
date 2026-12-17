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

## Follow-up external mechanic research (2026-12-17)

This review supersedes the 31 recovered / 49 unresolved candidate counts above. A further 31 of those 49 have at least one supported map with a reviewed instruction, yielding 62/80 original dialogue candidates with actionable map coverage and 18 reference-only. The resolver emits 125 action-bearing candidate records (including map-specific partitions and three new Fire Temple casts), before deduplication against the packaged baseline. No raw boss quotation is emitted by the resolver. Not all variants of each recovered record are approved.

### Evidence and implementation

- Global client 2026-11-11 skill effects and Exploration hints: https://aion2data.com/dungeons/citadel-of-the-fallen-daeva/guide ; https://aion2data.com/dungeons/azure-breath-island/guide ; https://aion2data.com/dungeons/vakron-sky-island/guide ; https://aion2data.com/dungeons/ferocious-horn-den/guide ; https://aion2data.com/dungeons/draupnir/guide ; https://aion2data.com/dungeons/krao-cave/guide ; https://aion2data.com/dungeons/urugugu-canyon/guide ; https://aion2data.com/dungeons/hall-of-illusion/guide . Match the source registry by boss + cast/use + skill ID, then use only the corroborated map scope. November client data is not a December 17 live capture.
- Video-caption-based regional guides (not independent live Global confirmation): https://aion2codex.com/dungeons/citadel-fallen-daeva ; https://aion2codex.com/dungeons/azure-breath-island ; https://aion2base.com/guides/hall-of-illusion/ . Video leads reviewed via searchable descriptions, not direct footage: https://www.youtube.com/watch?v=EfOWx4lTcGE ; https://www.youtube.com/watch?v=-2YzyrnNT4c ; https://www.youtube.com/watch?v=U6mET2Dr6JE ; https://www.youtube.com/watch?v=DOkdiksIxB4 .
- Fire Temple: https://aion2.gg/guides/fire-temple-guide ; https://aion2maps.com/guides/fire-temple/ ; https://raidquest.app/aion2/dungeons/fire-temple ; https://corpus.gg/games/aion-2/collections/red-spark-ignus . Add Murute 1600720 (expanding quake), Ignus 1600850 (safe inner ring), Ignus 1600840 (conditional fire-bomb positioning). All three are cast-triggered, no fabricated countdown/HP threshold; the self-abnormal ID 16008401 is still not independently confirmed. No new boss owner inferred from a shared generic ID.
- Read-only comparison of public GitHub registries: https://github.com/dr89mh/aion2-raid-ansager/blob/main/mods/ludra.json and https://github.com/taengu/A2Tools-Plugins/blob/main/tools/boss-telegraph/mechanics.json . No imported code, no upstream PR/comment/notification. Ludra stays unchanged rather than importing speculative HP triggers.
- Global availability: https://daevaos.com/news/global_asia-2026-12-12-other-50001294 . Hall of Illusion is scheduled January 13 and Azure Breath Island January 20, 2027; regional mechanics are preparatory and are not asserted to be live Global verified. Temple stages 1/2 launched December 16; stage 3 remains future. Preserve existing provisional Temple map behavior and suppress unverified stage-specific directions.

### Still unresolved (18 original records)

| Boss | IDs | Reason |
|---|---|---|
| Griosa, Turgen | 1609040, 1806350 | Reference footage describes mechanics but exact cast-to-action pairing is not established. |
| Dhakan, Gargaum, Kapu | 1607010, 1607051, 1808509, 1808520, 1808650, 1808654, 1808662, 1606930 | Reference registry assigns Nightmare map 200003 but guides place them in Abyssal Horn Den Transcendence; do not reinterpret map ownership without a decoded event trace. |
| Kaisinel's Illusion, Gartua, Sealed Sura | 1603600, 1600490, 1600390, 1600400 | Guide/video evidence does not reliably distinguish the exact trigger's response from other phases. |
| Solemn Valkan | 1804160 | Ambiguous boss attribution. |
| Duanka, Kwapo, Berk | 1604500, 1607010, 1800041 | Shared/repeated dialogue and uncertain cast variants; other verified actions for these bosses remain active. |

Validation: static resolver executed against pinned reference data, 125 output rows, zero prefixed dialogue, 62 original dialogue records with at least one resolved map. The build includes assertions for the three new Fire Temple triggers and existing Temple/Bingo regressions. Full runtime and live Global packet validation remain pending for the follow-up commit.


## Season 2 roadmap pass — 2026-12-17

Priority: all seven roadmap PvE encounters. The user supplied seven guide videos; sampled gameplay frames (not full audio transcription) were reviewed, alongside November Global-client extracted data, regional guides, official preview and the pinned GitHub registry. The 2026-12-11 dated preview supersedes the roadmap image for Mirror's date: https://daevaos.com/news/global_asia-2026-12-12-other-50001294 (Feb 3, 2027, stages 1/2; stage 3 later). Latest Global patch: https://daevaos.com/news/global-2026-12-16-patch-notes-50001359 . Future releases and regional mechanics are not live Global validated.

| Dungeon | Global planned launch | Sampled video observations | Review / change |
|---|---|---|---|
| Cradle of Nihility | Dec 16 | 0:30 blue orb field, 0:48 colored domes, 2:00 directional attack, 2:18 moving group safe area | Polish spear share, safe gaps, marked safe area, colored rock charge, targeted orbs and dome instructions. Official Hard frenzy 240 s; no inferred HP trigger. |
| Submerged Life Temple | Dec 16 stages 1/2; stage 3 later | 1:30 wave-pattern attack, 2:25 circular arena, 6:05 purple ground effect, 7:00–7:55 blue pools | Stage 1/2 instructions preserved, stage 3 has 11 more actionable warnings; other uncertain variants remain mechanic labels, not boss dialogue. Stage 4 not assumed to launch on Global. |
| Dying Dramata's Nest | Dec 23 | 1:10 egg field, 2:00 explicit Hard-only green floor sequence caption, 2:25 poison ground | Preserve outer rocks, use personal rock in Hard, narrow late high flood 1805120 to 610044 only. |
| Hall of Illusion | Jan 13 | 0:12 targeted circle, 0:30 large attack, 1:42 reflection arena, 2:18 multiple targeted circles | Polish ghost assignment, mirror fragment guard, simultaneous clone kill. |
| Azure Breath Island | Jan 20 | 0:12 lightning field, 1:42 clone lanes and energy orbs, 2:00–2:36 restricted arena/crystals | Polish rear stagger, spore colors, orb collection, clone lanes, marked dash positioning. |
| Chalice of Muspel | Jan 27 | 7:00 personal lava circles, 13:00 colored arena/rings, 14:30 directional hazards, 16:00 large flame effect, 17:30 airborne/lava phase | 9 exact cast candidate records for Iscariel and Kaldrix. Avoid fixed raid-size counts or inferred flight trigger; prepare known Normal/Advanced map IDs only. |
| Mirror of Scarlet Desire | Feb 3 stages 1/2 | 0:38 flowers, 1:38 numbered indicators, 2:18 heart corridor | 18 candidate records: shared timed mirror puzzle and blank mirror, scoped Lovesick variant, Stage 4 symbol, flower, heart, dome and bait instructions. Stage 4 is regional preparation, not an announced Global date. |

### Source links and scope

- Official dated Global preview above; current Global Cradle guide https://aion2.mgn.gg/cradle-of-nihility-guide ; official release landing page https://aion2.plaync.com/en-us/conts/261216_update .
- Regional walkthroughs: https://aion2codex.com/dungeons/cradle-of-nihility ; https://aion2codex.com/dungeons/submerged-life-temple ; https://aion2codex.com/dungeons/dying-dramata-nest ; https://aion2codex.com/dungeons/hall-of-illusion ; https://aion2codex.com/dungeons/azure-breath-island ; https://aion2codex.com/dungeons/chalice-muspel ; https://aion2codex.com/dungeons/mirror-scarlet-desire ; https://metaroad.gg/aion2/dungeons/aion-2-mirror-of-scarlet-desire .
- Extracted skill data: https://aion2data.com/dungeons/chalice-of-muspel/guide and https://aion2data.com/dungeons/mirror-of-scarlet-desire/guide plus the existing five guide references. The pinned registry supplies boss/event/skill IDs; sampled frames corroborate visual mechanics but do not independently establish network IDs.
- Map IDs from pinned dungeon catalog and exact client DB: https://aion2pedia.com/db/dungeon/610012/ (Temple stage 3), https://aion2pedia.com/db/dungeon/610013/ (stage 4), https://aion2pedia.com/db/dungeon/610020/ (Mirror stage 1), https://aion2pedia.com/db/dungeon/610023/ (stage 4), https://aion2pedia.com/db/dungeon/610044/ (Dramata Advanced), https://aion2pedia.com/db/dungeon/620021/ (Muspel Advanced), https://aion2pedia.com/db/dungeon/620022/ (Normal). 620011 is a different raid and is not repurposed. Global Easy map ID is still unknown. Native capture already admits the named map families; no broader capture gate is needed.
- Future Mirror/Muspel use text-only warnings on exact supported map IDs, without inferred countdowns. Stage 4 directional instructions are not copied wholesale to stages 1/2. Shared puzzle cues are provisional across stages. Shared generic Frenzy abnormal IDs and ambiguous Valkan/Bakarma owner mapping remain excluded.
- No new Abyss or Outland combat decoding: the roadmap lists PvP activities, not verified instanced raid mechanics. No unsupported world boss warnings or retired Central Abyss Fusion Reactor are restored.

Static resolver: 152 action-bearing candidate records after partitions and before baseline deduplication; 27 roadmap candidate records (18 Mirror, 9 Muspel), 11 stage-3 Temple instructions, zero prefixed boss-dialogue strings. Generated-runtime assertions require coverage on each reviewed future map, exercise newly generated cast/use warnings, verify Ludra isolation and retain Temple/Bingo replay gates. Latest Windows results must be checked against the exact commit. Live Global packet validation remains outstanding.
