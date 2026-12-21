# Global Season 2 expanded compatibility follow-up

Scope: Dec 16–21 changes to public Aion 2 tooling; Bingo and Hidden Cube are intentionally excluded. Not a wholesale upstream upgrade or a claim of live gameplay parity.

## Follow-up corrections

- Periodic Cleric heals: December capture in drixed/aion2-overlay (0fc0b0b1, 8e2eb1eb). Absolution 0B's first amount is not the actual tick; the final 0A tick must be attributed as healing, not damage. Restrict the format correction to corroborated heal families (1709/1716/1729); reject truncated/invalid tick values. Retain ordinary damage and direct-heal classification.
- Brawler roster: SkeeveAN/Aion-DPS-Meter (9be741d4), codes 45–48 map to the existing Fighter class. Leave unverified values unknown.
- Ruinous Blow charge lock: use the existing exact specialty rule when the last known charge is spent. Prefer explicit wire recharge; predict only if the report is absent, mark estimated. No fabricated count on an unknown initial charge bank.
- Final encounters and enrage: sam-t-anderson/Aion-2-tools (dfef2c91), cross-checked exact IDs with the refreshed English NPC catalogue. Emon final metadata and Bakarma difficulty variants; default enrage durations only for known Global encounters starting Dec 16+, custom durations take precedence. Easy Ludra remains excluded. 
- A live HP value above the spawn maximum invalidates the previously trusted denominator and clears stale ETA/HP/pace data; observed peak is not an authoritative max. Wait for fresh spawn evidence. This protects against misleading bars but does not reconstruct missing max HP.

## Still awaiting evidence

- Exact monster effect/reflected damage filtering and any new hit-result types: do not transfer raw field offsets across different decoders without a compatible capture.
- Summon attribution and rare named-spawn variants: preceding PR changes already address known layouts; additional ambiguous cases need actual samples.
- Cooldowns from direct-hit/block/evade effects: require exact observed packet and skill semantics.
- Remaining pets, titles, wing effects, armory slots and Marchutan boards: don't invent stats or match localized names without stable IDs.
- Raid callouts and clone identity: existing map/cast trigger tests pass, but in-game Global confirmation remains necessary.

## Validation

Local full preparation, assistant replay, smart defaults, combat tracker, bridge/workspace, DPS logic, PvE model, roadmap and Combat Pulse regression commands passed. Added native regression fixtures for heals, roster IDs, charge lock and invalidated HP. Native Rust/Windows execution is deferred to GitHub Actions, not locally claimed. Live gameplay and the user's 500 MB process-tree target are not measured. No release or merge.
