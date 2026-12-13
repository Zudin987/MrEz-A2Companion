# DPS Meter

Opt-in local PvE meter with bounded native collection and saved encounter history. Includes class-colored bars, skill breakdowns, boss HP, party statistics, appearance presets, standby card and live ping/FPS telemetry.

See [acceptance checks](ACCEPTANCE.md) for live validation. The meter is not a complete parser rewrite; attribution for unsupported combat events is not assumed. Keep native bounds and existing history/preferences compatible when changing the renderer or collector.
## Combat analysis and recovery in 1.5.1

Open **DPS Meter → History**, select an encounter and expand **Combat analysis & training log**. Select a comparison baseline before opening a second fight to see matching skill changes. Give repeated timed dummy runs the same session name to group them. Matching requires the same character, server, class, location, target, capture scope, result and timer. Runs with unknown server identity are excluded from the session statistics. Keep gear, buffs and test conditions consistent yourself.

- Active DPS divides personal damage by the number of one-second damage buckets. The elapsed calculation includes gaps. Peak windows use one-second buckets. Reordered hits can affect bucket estimates. A damage gap cannot identify invulnerability.
- Cast starts reflect the decoded events the app saw. The opening stats use the first available samples. Sampled buff presence requires the Buff Tracker and a matching character. It cannot distinguish missed packets from inactive buffs. Healing is observed healing, which may include overheal.
- Boss HP milestones use fresh observations. Pace stays neutral with incomplete coverage, a likely late start, missing enrage timing or HP older than five seconds. The 95% first-HP threshold is a heuristic.
- The timeline keeps up to 40 onsets of ping above 150 ms or FPS below 30. The review retains up to 48 buff entries. Display and history capture remain local.
- **Copy anonymous summary** omits names, notes, server and session labels. **Transfer encounters** contains private names and notes. Export up to ten per batch. Import skips existing IDs and entries outside retention. An interrupted batch can be retried. Up to 250 records fit subject to a 32 MB shared storage limit and the per-record limit.
- Failed saves retry while Companion is open. At most 12 pending fights are held in memory. Use **Retry saves** after correcting a storage problem. Closing the app before a failed write succeeds can lose pending results. A missing skill checkpoint is marked as partial and excluded from matching comparisons.
- **Preferences → Recent configuration** previews previous assistant enable and visibility settings. It does not restore individual overlay customizations or combat history. Keep separate backups of encounter data.
