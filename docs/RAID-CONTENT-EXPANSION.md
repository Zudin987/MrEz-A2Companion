# Raid Assistant content expansion — development review

Sources pinned in raid-content-reference.json. The reference includes 54 bosses, 202 source triggers and 201 reviewed instructions. The first-stage import has 34 candidate trigger records on 17 exact maps; existing Companion boss groups and wording take priority. Source lines and review scope are retained. Only exact Global entries with no stage restriction are enabled, and a trigger only applies on its approved map/difficulty. Non-raid content is text-only. No guessed world/Abyss alert mappings or unverified regional mechanics are activated. The upstream registry is not proof of Global live validation; live captures and full CI remain release gates. Existing offline raid speech is unchanged. Native map filtering stays limited to explicit known maps; disabling a category prevents JS mechanic processing, but native per-category preference synchronization remains follow-up work. The original upstream source is GPL-3.0; source attribution is retained.

## Remaining work before release
- Validate all generated runtime anchors and Windows tests, text-only wave/audio behavior, preference persistence and map transitions.
- Research exact field/Abyss triggers and upcoming regional encounters; keep them silent until map, boss and trigger are verified.
- Review existing raid phrasing and offline clip compatibility separately, so existing Ludra calls are not regressed.
- Test in live Global gameplay; no release until regression and build checks pass.

## Expanded client-dialogue fallback
89 additional exact cast/use client-dialogue records are included where no approved Global directional instruction matches the difficulty. They display an explicitly labelled boss quote rather than an invented action, with no inferred phase. Full regional registry references are retained separately for later review, including unreleased content. Field-boss client skill IDs for Nahma and Executor Kaira are recorded as reference only; their generic Attack labels are not a verified skill-to-mechanic mapping. These field maps remain inactive pending actual mapping. Source: https://aion2pedia.com/db/npc/2600084/ and https://aion2pedia.com/db/npc/2600098/. The expanded map count is 34.
