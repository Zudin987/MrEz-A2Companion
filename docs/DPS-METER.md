# DPS Meter

Opt-in local PvE meter with bounded native collection and saved encounter history. Includes class-colored bars, skill breakdowns, boss HP, party statistics, appearance presets, standby card and live ping/FPS telemetry.

See [acceptance checks](ACCEPTANCE.md) for live validation. The meter is not a complete parser rewrite; attribution for unsupported combat events is not assumed. Keep native bounds and existing history/preferences compatible when changing the renderer or collector.

## Live player details in 1.5.2

Select a player in the unlocked meter to follow them. The detail window stays open during standby, target changes and new pulls. **Waiting** keeps the last sample visible until the same player appears again. **Final** marks an ended encounter. Close the card with **Close** or select another player. Changing characters, closing the game or turning off the overlay clears the selection.

![Player details with illustrative Cleric data](images/player-details-crit.png)

The screenshot uses simulated hits. The example skill rates do not represent guaranteed game mechanics.

- **Damage** shows the share of damage and crit rate per skill. Expand a skill for event counts, largest hit and decoded hit flags.
- **Crit impact** compares the observed rate with the rate after excluding that skill. In the example, 128 of 240 direct hits crit (53.3%). Excluding one skill with 80 crits from 80 hits leaves 48 of 160 (30%). Its impact is +23.3 percentage points. These changes cannot be added together. They describe the hit mix, not the expected benefit of changing your rotation.
- **Accuracy** counts landed damage events divided by hits, misses and resists. A parried or blocked hit may still deal damage. Zero-damage blocks are not inferred. Only your own card shows sampled Accuracy Bonus and Critical Hit values.
- Periodic damage is excluded from direct crit. Legacy records without decoded flags show all-hit crit instead. Partial skill records suppress the impact calculation. A short run of critical hits cannot establish a guaranteed effect or a stat cap.

## Combat analysis and recovery in 1.5.1

Open **DPS Meter → History**, select an encounter and expand **Combat analysis & training log**. Select a comparison baseline before opening a second fight to see matching skill changes. Give repeated timed dummy runs the same session name to group them. Matching requires the same character, server, class, location, target, capture scope, result and timer. Runs with unknown server identity are excluded from the session statistics. Keep gear, buffs and test conditions consistent yourself.

- Active DPS divides personal damage by the number of one-second damage buckets. The elapsed calculation includes gaps. Peak windows use one-second buckets. Reordered hits can affect bucket estimates. A damage gap cannot identify invulnerability.
- Cast starts reflect the decoded events the app saw. The opening stats use the first available samples. Sampled buff presence requires the Buff Tracker and a matching character. It cannot distinguish missed packets from inactive buffs. Healing is observed healing, which may include overheal.
- Boss HP milestones use fresh observations. Pace stays neutral with incomplete coverage, a likely late start, missing enrage timing or HP older than five seconds. The 95% first-HP threshold is a heuristic.
- The timeline keeps up to 40 onsets of ping above 150 ms or FPS below 30. The review retains up to 48 buff entries. Display and history capture remain local.
- **Copy anonymous summary** omits names, notes, server and session labels. **Transfer encounters** contains private names and notes. Export up to ten per batch. Import skips existing IDs and entries outside retention. An interrupted batch can be retried. Up to 250 records fit subject to a 32 MB shared storage limit and the per-record limit.
- Failed saves retry while Companion is open. At most 12 pending fights are held in memory. Use **Retry saves** after correcting a storage problem. Closing the app before a failed write succeeds can lose pending results. A missing skill checkpoint is marked as partial and excluded from matching comparisons.
- **Preferences → Recent configuration** previews previous assistant enable and visibility settings. It does not restore individual overlay customizations or combat history. Keep separate backups of encounter data.

## Private combat review

Open player details for **Rotation**, **Survival**, and **Timeline**. Personal timeline ranges use observed five-second buckets; edge buckets can be partial, and all-hit crit includes periodic damage. Rotation is self-observed cast starts, limited to the last 256 entries. Death recaps contain observed focused-boss incoming damage, not verified killing blows. Optional dungeon party HP frames are enabled under Combat tracking; unknown or stale values stay unknown. They are not saved. Cooldown and Buff Tracker each have a separate compact tile or list layout.

In History, assign a unique run label to group dungeon attempts manually, pin a baseline for local comparisons, or import a private backup from a friend. Backup export requires explicit confirmation because names and notes are included. Anonymous PNG/HTML reports omit identities; there is no ranking service. Buff presence and damage between fresh paired samples are estimates from observations, not true uptime or damage caused by a buff. Features requiring unverified telemetry remain excluded.

## Visual Studio and interactive timeline

The dedicated Visuals tab offers Companion Original plus Glacier, Gilded Vanguard, Obsidian Minimal, Prism Competitive, Broadcast Contrast and Arcane Alloy. Existing settings and saved themes are preserved. New options include class palettes, vividness, bar treatments, Windows font stacks, independent number fonts, own-row highlights, styling, preview scenes and sizes. The same renderer is used for combat preview and overlay. The collapsible timeline charts observed five-second group/personal DPS or damage, includes range selectors, axes, keyboard/hover inspection, observed death/HP threshold/buff markers when available, and does not interpolate missing buckets. Buff markers are bounded to 24 and no new capture or WebView is introduced. Live game verification is still required.

Optional automatic themes may select a built-in or saved custom theme for dungeon, dummy, Abyss, open-world or standby using existing encounter state only. Standby respects the selected profile's compatible opacity/scale, while combat styling remains independent. Preview scenes and player counts do not change the actual game capture.

Training dummies use the selected player scope (self, confirmed party, or identified nearby players), even if Open world tracking is disabled. Each dummy entity is a separate encounter; All PvE or Bosses only allows a confirmed non-self direct hit to start an encounter. Current target still follows the player's own direct attack. Timed runs retain their cutoff. Missing network observations are not fabricated; unconfirmed identities remain excluded. Standby card controls and crop editor now live under Visuals, with the existing Settings shortcuts routing there.

### Editing and saving an appearance

Use **Visuals** to preview your base appearance. The same controls style the combat overlay and the sample. Class gradients follow the direction of bar growth. Use **Class gradient** for custom endpoints, **Stripe** or **Segment** for texture strength, and **Glass**, **Gloss** or **Metal** for sheen. On narrow meters, some secondary numbers use compact notation. Hover for exact values.

Choose **Standby card** to adjust the photo, typography, panel and visible readings. Turn off either follow option for independent opacity or scale. Resting and hover opacity multiply the selected overall opacity. Photo cropping stays local. The photo itself stays separate from shared presets.

Under **Manage custom presets**, save up to 12 appearances. Duplicate one to edit a copy. Renaming keeps its automatic assignments. Deleting it restores the base appearance in affected views. **Undo** reverses an appearance reset or application. Automatic profiles affect the live display while the editor continues to show your base settings.

In **Timeline**, drag across buckets or select a start and end. The 30s and 60s buttons use elapsed time. Use Home, End or the arrow keys for individual observations. Averages use retained five-second buckets, so they can differ from whole-fight DPS. Gaps in new captures stay blank. Older records retain their original samples.

## Timing and coverage in v1.7.1

Live average DPS and HPS use elapsed encounter time. The five-second rate uses 100 ms buckets. A timed trial closes at its configured duration. An idle timeout closes at the last damage event, excluding the waiting period. The preparation countdown in Live combat is a cue. The first eligible damage starts the trial.

Accuracy separates direct hits from periodic events when the split is available. Direct attempts include recorded misses and resists. The timeline shows the retained bucket duration and the selected span. Missing buckets remain gaps. Compare like outcomes with known identity and matching capture conditions. Limited, partial and unknown coverage are excluded from matching records. Good coverage means no known limitations in the recorded metadata. It cannot prove every event was received.

Tracking diagnostics show the active capture settings and available roster evidence. Optional keyboard shortcuts require focus in Companion or the unlocked meter. Settings lists the keys. Observed healing may include overheal. Personal healing by skill and known recipient is bounded. Overlapping target totals describe each target's own encounter window. Phase boundaries use observed HP crossings. Damage at active pace is a hypothetical estimate.

### Personal PvP sessions
Standby is always available when the enabled overlay is idle and character data is available, regardless of area. The first observed upstream kill, death or assist expands standby. The next event resets the inactivity timeout (default five minutes). Use × in the unlocked overlay to collapse the counter without ending recording; the next KDA event expands it again. End session in PvP History explicitly closes the session. No map ID or PvP mode classification is required to start recording. Each event saves session and per-character/server totals locally, independent of PvE recording. The newest 500 sessions are retained across characters; lifetime recorded totals remain. Confirmed map transitions and character/game changes end a session. Abyss map IDs are recognized; other maps use their ID until live Arena and Battlefield classifications are verified. Upstream assists are inferred, and events unavailable to capture are not counted. No new capture process or PvP target overlay is added.


### PvP accuracy diagnostic (experimental)
In Combat → PvP History, expand PvP accuracy diagnostic. Open the game's Abyss Ranking to establish a baseline, play PvP, and open Abyss Ranking again. The passive own-ranking decoder (57 8D) reads the personal row's JSON KDA fields when present, checks the current character name and server context, and compares changes with Companion's recorded totals at each snapshot. First snapshot is a baseline; decreasing counters restart the comparison. Old/replayed rows and other ranking types are ignored. A difference is diagnostic, not proof of a parser bug: ranking refresh timing and content scope may differ. No official event is synthesized, no history is rewritten, and no extra game requests are sent. This comparison is in-memory, resets on character/disconnect or manual reset, and needs live Global verification. No ranking names or raw JSON are written to diagnostic storage.

## Raid Focus combat layout

Confirmed dungeon parties and forces use a larger live group DPS reading, a smaller fight average and required DPS, followed by boss HP and compact enrage/ETA/margin readings. The current number is the observed live group rate; pace compares the existing smoothed rate (when available) against the required rate. A changed valid pace classification must persist for three seconds of encounter time before its warning changes; incomplete or stale observations clear the warning immediately. No invulnerability is inferred from damage gaps. Predictions remain conditional on the existing validity checks. Existing appearance presets, row controls and capture policy remain intact. The appearance preview uses synthetic raid data; live gameplay validation is still required.

### Nightmare and Ascension Trial

The recommended Dungeon/raid bosses & training dummy preset also tracks Nightmare (map 200003) and Ascension Trial (38 explicit map IDs from the pinned upstream NPC catalog). The existing dungeon toggle governs both; boss-only, current target and all-PvE target rules still apply, and self/party and Abyss protection are unchanged. History has separate Nightmare and Ascension Trial categories. Unknown map IDs remain excluded rather than opening unrestricted capture. Public catalog cross-check: https://aion2.gaming.tools/maps/dungeon/bosschallenge and https://aion2.gaming.tools/maps/dungeon/awaken. All pinned catalog boss maps tagged Dungeon, Transcendence or Sanctuary are already in the existing 600000-series range. New Season 2 live-only maps and boss classifications require packet/gameplay verification; no unverified IDs were guessed.
