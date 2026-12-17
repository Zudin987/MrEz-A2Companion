# December 16, 2026 Global Season 2 refresh — partial verification ledger

Base: af9f2ae11250635905ed61c7f4b45090ddccd6ae (v1.10.20).
Source: [official Global patch article](https://aion2.plaync.com/en-us/board/update/view?articleId=6b224500b91033e0fd9468f2), as summarized in the supplied December 16 patch reference and implementation brief. Direct retrieval of the full article failed during this pass; the full Common and eight class tables and versioned live Global samples were not available. This is not a release-ready or complete row-by-row audit.

| Area | Outcome | Evidence / next validation |
| --- | --- | --- |
| Brawler | Partial | Existing fighter alias and palette present. PvE option and display normalization added. Verify authoritative own/party roster IDs, armory Gauntlets, skill/status/icon metadata and all other existing surfaces. |
| Chanter Undefeated Mantra | Updated, partial | Remove obsolete simulated +100 Accuracy from mantra10. Keep +100 Crit explicitly labeled unverified legacy assumption. Specialty 2 Critical Damage Boost is not a rating. Verify the remaining bonus and aura details in Global. |
| Chanter Storm Spell | Needs Global verification | Confirm replacement IDs, conditional accuracy, icons, and historical Sprint Mantra alert identity. |
| Cleric Condemnation / Earth Punishment | Updated hint; metadata pending | Availability windows, specialty 4/5 and DoT change explained; no global rating or decoded damage scaling change. Verify skill IDs, variants, cadence, deduplication and cooldown decoder with samples. |
| Cleric other skills, Ranger, Assassin, Common and remaining classes | Incomplete | Full source row-by-row check pending. Verify current Global data; do not infer changes to unrelated stat assumptions. |
| Ludra Easy | Updated | Shared enrage duration lookup excludes existing map 600081, even with stale saved preference. Tests cover countdown, pace marker, required group DPS and preserved stagger; Normal/Hard fixtures remain independent. Confirm actual live mapping and encounter behavior. |
| Ludra Normal/Hard / mid-boss rating | Historical only | Label existing estimates pre-December 16 and not a verified S2 cap. No global cap or rating increase inferred. |
| Deus/Arkanis | Historical only | Label old T4 references as S1 historical; retain their IDs. Current stage ratings/maps not verified. |
| Cradle of Nihility / Submerged Life Temple | Needs Global verification | Existing candidate map IDs and boss entries require difficulty, final kill and timer start validation. Do not treat upcoming stages as live. |
| Raid Assistant / Boss HP Tracker / History | Incomplete | Reconcile packaged data, allowlists, existing callouts and boss attribution; preserve Fusion Reactor exclusion and private Bingo. |
| Scales / Marchutan / armory progression | Needs Global verification | Existing armory bridge recognizes Arcana by slot name prefix and accepts bounded board list; confirm actual Scales name/slot, board IDs, set effects, combined imports, caching and gear. No speculative schema changes. |
| Black Cloud / pets / wings / titles | Incomplete | Verify actual stock/effect changes; no speculative collection rating changes. |
| Abyss Corridor / Objective Tracker | Incomplete | Need live map/HUD/NPC evidence and staged generated content. |
| Abyss / PvP History | Incomplete | Need new map IDs and ranking reset samples; preserve lifetime KDA and PvE-independent capture. |
| Event Timers / server catalog | Incomplete | Confirm Shugo rotation, keys and actual schedules before changes. |
| Hidden Cube Radar | Incomplete | Check staged event-only cube recognition and cache against Global actor samples. |
| Nightmare / Ascension Trial | Incomplete | Verify affected consumers and maps, keep Nightmare effects scoped to Nightmare. |
| Odyle / reward / shop / crafting / holiday / region / performance | Incomplete | Sweep existing consumers and generated assets; no new feature or changes to observed live inventory. |

## Tests and release status

Added assertions to scripts/test-pve-stat-check.mjs and scripts/test-dps-meter.mjs for the changes above. At the time of writing GitHub Actions run 49756121956 is pending; no test pass, generated build, Windows regression, installed update or gameplay validation is claimed. All six implementation files are committed on the feature branch. Capture base, storage schema, version and main are unchanged. No release, merge or publishing requested or performed.

## Follow-up: Season 2 callouts

Nine existing Cradle warnings rewritten using November client dialogue matched to the pinned trigger IDs and guide mechanics. Collapsed Cradle warning restricted to Hard, since the matching warning line is Hard-only in that client. Valkan's ambiguous 1804160 dialogue stays unchanged. Fifteen candidate cast/use triggers for Singing Ellyde, Deep Sea Pydeon and Submerged Emon scoped to Temple Stage 1 (610010) and Stage 2 (610011). These are provisional, based on regional guide mappings and prepatch client dialogue; no day-one Global packet sample is available. Stage 3/4 excluded from the new entries. New Temple maps enforce text-only output even if older Transcendence voice preferences are enabled. Existing voice behavior elsewhere and Fusion Reactor exclusion preserved. Preparation assertions cover staged trigger presence, exact map scope and text/off modes. Verify the new trigger IDs and directions during actual Global runs before declaring complete coverage. Sources are recorded in scripts/raid-content-reference.json under reference.season2Review. The earlier #443 run passed fast checks, browser regression and native build; those results do not validate this new commit.

## December 17 hotfix: missing Temple mechanic callouts

Reported on v1.12.0: Conquest warnings and Transcendence stagger appear, but Transcendence mechanic warnings do not. The packaged engine requires a displayable action, which the legacy Ellyde 1804640 use entry lacks. The native map gate covered 610010–610013, while the 15 imported Temple casts/uses were scoped to 610010–610011. The current dungeon dictionary names 610010–610019 as Submerged Life Temple; exact stage mapping is not established. Align native and JS map recognition to those ten IDs. Existing directional scope and legacy non-candidate call scope are preserved; exact known cast/use IDs on additional variants display neutral boss dialogue without an inferred countdown. All Temple variants remain text-only. Explicit user disable remains respected. The Raid status shows the observed map ID.

Added synthetic decoded cast/use replays for all 150 map/trigger pairs and native filter assertions, including category-off and cross-map isolation. These tests are not a live Global packet capture; CI and actual Global gameplay still need verification. Do not infer new IDs or cast/use types, or change the working Conquest, Ludra, or stagger logic.
