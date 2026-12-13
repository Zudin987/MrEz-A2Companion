# Q01–Q13 combat roadmap: first implementation slice

Base: 0f1392cdb542b8ca1aea281373e9ab945c539903. This branch does not authorize release publication.

Implemented in source, pending build and live verification:
- Q01: bounded self observed-cast order (256), opening ranges and gaps in existing player details. Existing per-skill cast dedup is retained; other actors, cast completion, and hit association are not established.
- Q03: keyboard-accessible selection of existing five-second encounter buckets. DPS is damage / observed bucket seconds, not personal DPS. Existing native timeline retains latest ten minutes; edge buckets can be partial. No selected skill, crit, or buff precision is claimed.
- Q05: latest eight deaths in an encounter with up to 128 observed focused-boss incoming damage events per recap, within 15 seconds. Missing sources, healing, shields, HP and killing blows are not inferred. No live alert yet.
- Q07: anonymous preview and script-free standalone HTML with collapsible player details. Existing private transfer format remains compatible; PNG and anonymized structured transfer are not implemented.
- Q02/Q09: existing observed healing and sampled buff presence remain. Validated rDPS and true uptime require source/recipient, lifecycle and formula evidence.
- Q04/Q08/Q10/Q11/Q12/Q13: pending implementation and evidence review. Q06: existing local personal bests remain; backend and ranking comparisons pending.

Added optional fields to encounter records, no destructive migration. Legacy encounters remain valid. New arrays have bounded import checks. The compact meter bridge excludes new analysis arrays. New UI sections are collapsed by default and render on demand. No unrestricted nearby capture, uploads, automation, or external service.

Verification: deterministic tests added to existing scripts/test-roadmap.mjs and native Rust tests. Run Node regression suite and Windows build before merge; test self casts, death/wipe/revive, import/export, resize, standby, game reconnect, and crowded Abyss on actual Windows. No claim of live verification or performance improvement. Compare native heap and WebView memory against the baseline using identical scenarios.

Second slice: Q08 manual run assignment and summary with identity/map matching, overlap exclusions, personal damage, observed healing/deaths and documented denominator; Q07 anonymous PNG and deliberate private transfer opt-in; Q01 matched own opening comparison in history; Q09 matched sampled presence delta (not verified uptime); Q03 quick latest six buckets. Automatic instance grouping and full structured anonymization remain pending.

## Private-use scope revision
Q06 global rankings, accounts, public profiles, submissions, social activity, ranking service, deployment and ranking API are canceled by owner request (three private users). No social subsystem was previously shipped, so no runtime removal was necessary. Keep offline personal bests, private file sharing and local comparisons. OBS is optional and deferred, not a prerequisite. Third slice fixes the regression caused by reusing the skill-sort selector; adds personal 5-second damage/hit/all-hit-crit buckets and incoming skill codes. Recording-disabled transitions clear new retained detail and mark partial capture. No game-wide leaderboard or public upload is introduced. Q04, Q10 and Q12 remain pending. Incoming skill names, actual HP, incoming heals and shields and confirmed killing blow are not established. The personal range is observed data, not a claim of full packet coverage. Prior Windows CI compiled and installed successfully but browser regression failed; rerun required.
