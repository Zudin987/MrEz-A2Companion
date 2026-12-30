# Calculation validation safeguards
The meter measures observed, accepted game packets; it cannot certify that the
server delivered every packet or recover packets before Companion launched.

- **DPS:** total damage divided by the encounter clock; live DPS uses the trailing
  five-second damage window even after death, so recent damage decays naturally.
  Finalized encounters display zero current DPS. Actor/skill caps remain bounded.
- **Coverage:** named/roster-confirmed players are the only sources attributed to
  party/dummy records. Pending identity/roster events are recovered only after a
  confirmed in-scope hit, on the same target/NPC. An expired/evicted unresolved
  event leaves a conservative lost-capture marker, including across kill finalization.
  Starting mid-fight cannot recreate earlier packets.
- **Records:** complete opening HP (first sample within five seconds, >=95%),
  known scope, server, target and confirmed party coverage (when using party scope)
  are needed for matched boss benchmarks. Solo practice/solo content should use
  Self scope if no party roster exists. Unverified historical fights remain
  browsable, but are not promoted to matched bests. Dummy trials require identical
  duration; rotation/cohort/run comparisons also isolate character and stage.
- **Forecasts:** ETA/enrage/required DPS are unavailable without measured fresh HP
  (<=5 seconds), a near-full opening sample and appropriate capture scope.
  These are estimates, not a model of boss phases, invulnerability or mechanics.
- **Stats:** combat details and opening/average history samples share the same
  complete, character-bound PvE rating calculation as footer/standby. Historical
  raw stat IDs retain explicit legacy labels; ratings are not observed hit/crit
  percentages. Observed event ratios are distinct and invalid counters are not
  displayed as valid rates.
- **Backup import:** reject inconsistent totals, durations, DPS/share, impossible
  hit counters, negative skill damage and other malformed math. Imports are not
  proof of authenticity; existing legitimate partial checkpoints remain readable.
- **Other:** PvP local kills/deaths and inferred assists remain separate from
  official ranking snapshot totals; no inferred assist is labeled awarded.
  Current FPS bypasses the delayed historical sampling queue, retaining the
  loading transition gate. Combat Pulse damage/s excludes healing and incoming
  damage and is explicitly filtered. Missing charge counts remain unknown unless
  a prior observed count supports an estimate. Native Cleric Helper never labels unknown eligibility
  as confirmed resurrection. Death duration is bounded by encounter length.

Native integration requires the Windows build/test workflow. Real-game regression
checks: start before Ludra pull; launch mid-pull; confirmed same-dummy party
damage; PvE sheet vs footer, standby, details and history; death within live DPS
window; stale HP; cross-character and cross-stage comparison; ranking refresh.
Healing/HPS overhaul intentionally deferred, as effective healing/overheal and
support-only timing need distinct verified game observations.
