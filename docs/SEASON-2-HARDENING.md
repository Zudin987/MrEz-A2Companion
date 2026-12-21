# Global Season 2 hardening — PR 96 follow-up

Scope: December 16–21 Global changes. No Bingo/Hidden Cube feature edits; no regional timer override changes. Existing UI and memory goals retained.

## Implemented or explicitly guarded

- Season 2 history/enrage boundary uses maintenance start 2026-12-16 06:30 UTC, not midnight; pre-maintenance history stays Season 1.
- Prefer structured December summon owner/name and NPC code offsets. Retain legacy parser when the new structure cannot be proven. Named and unnamed fixtures are based on drixed/aion2-overlay 8e2eb1eb.
- Exact Thamon healing effect 160466011 excluded from player damage, corroborated by December Combat Meter capture; no generic effect range blacklist.
- Brawler stance siblings share a cooldown row while exact combo activation stamps remain separate.
- Block/evade reductions use the active abnormal and exact cooldown table, bounded state and rate limits. A server cooldown update supersedes local predictions.
- Skill-use  B3 3D (formerly 01 38) is accepted only as local seven-byte evidence; estimated non-charge timers never overwrite a running server timer or create cast/hit counts. Charges remain server-confirmed.
- Quick-slot whole/change and loadout records filter cooldown rows after a recognized bar, without deleting elapsed timers; malformed/unknown records do not replace a confirmed bar. Partial loadout data is accepted only after complete primary slots.
- Known game-table buff stack caps enforced. Inactive, expired, and duplicate instance data cannot create unbounded rows.
- December Emon, Pydeon, Ellyde, Valkan and Bakarma cast windups add scoped text warnings, not clone hits. Exact captured IDs, not guessed boss lines. Existing voices retained.
- PvE model regression for sixth Arcana and multiple boards, including Marchutan: listed flat Crit/Accuracy attribution; not speculative set bonuses.
- Ariel siege and Nahma regional tests passed, no transfer of non-Global schedules.

## Not proven / deliberately not guessed

- Missing-spawn boss inference, map-specific overlapping NPC IDs and clone entity identity: need unique map+skill evidence and replay against Companion's parser.
- Reflected hits: need verified decoder/result type and separate treatment of damage vs hit/crit counts.
- Full dual deity set rules, conditional bonuses, Heroic title/item definitions, pet/Genus refresh, Brawler weapon rules, and CP gates: current data/model remains bounded to verified values; exact new tables and armory responses needed.
- Nightmare II and Hard Ludra new variant-specific triggers, new regional field/abyss event IDs and event-state signals: not enough corroborated Global evidence. Existing support remains.
- Short-duration buff delivery latency: no polling-cadence change without measured Windows improvement.

## Verification

Local asset staging, assistant replay, prepared bridge, smart defaults, combat tracker, DPS meter, PvE model, workspace, roadmap and Combat Pulse JavaScript tests passed. Added Rust tests require Windows CI (no Rust toolchain locally). Live Global testing and total process-tree RAM measurement are still pending. No merge or release.
