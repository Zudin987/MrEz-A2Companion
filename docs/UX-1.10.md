# Companion 1.10 interface and release checks

This page supersedes earlier navigation and setup examples. Existing task IDs, saved layouts and assistant identifiers stay stable. Home pins and the last page are independent of game settings. A missing settings file alone does not qualify a returning player for onboarding.

## Daily tasks

- Choose **Assistants → Set up several** to review a set before applying. Switching off an assistant stops its runtime. Closing a settings page leaves enabled collectors running.
- Use **Combat → Live combat → Practice** to choose training scope and duration. A countdown is a cue. Measurement starts on the first eligible hit. Applying tracking changes ends the current encounter. Changing displayed rows does not.
- Under **After combat**, choose how long to keep results. Standby replacement can take over on eligible maps. A locked overlay can be unlocked from Overlays or Combat. Click the player in the desktop meter to inspect skills.
- A cosmetic preview keeps the meter scale, opacity, bar and percentage meanings, display fields and standby options. Full looks and per-activity overrides can change those fields. Use **Undo** to restore the preceding applied look. Photo data stays separate.
- **Show changed** compares the main controls with defaults. The appearance editor compares styles with the selected base. The comparison excludes saved entries, custom alerts and calibration. Use Ctrl+K to reach specific controls.
- A hidden overlay can still collect information or play alerts. Check the assistant's own switches and **Why is my overlay missing?** for the last window check. Home can mute non-raid reminders for this session. Raid alerts stay independent.
- **Settings → Switches and visibility** excludes encounters, themes, layouts, photos, calibration, tracked entries and update permissions. Review each restore. Never replace files in the live data directory during a downgrade.

## Verification

The browser suite runs against the staged assistant code with a simulated host. The Windows workflow uploads screenshots and control-counts.json. Counts include visible form fields, buttons and disclosure summaries at the default desktop size. Each added primary decision needs a user task, an explanation of why a disclosure is insufficient and a regression check.

| Owner | Primary limit | Check one | Check two |
| --- | ---: | --- | --- |
| Raid | 10 | Disable and undo mechanics | Move between tabs by keyboard |
| Cooldowns and buffs | 8 | Repair a silent selection | Confirm alert expiry and charge readings |
| Boss HP | 10 | Jump to update age | Preserve pinned and distinct entities |
| Black Cloud | 12 | Show calibration actions on first use | Keep calibration after cancelling reset |
| Radar | 10 | Start compact with chime off | Verify full and compact geometry |
| Timers | 24 | Open pinned events | Keep thirteen legacy pins through edits |
| Performance | 10 | Reset the panel independently | Export recorded days |
| DPS Meter | 16 | Start the meter alone | Preview, cancel and apply a scoped look |

Shop setup includes countdown, capture and alignment actions before calibration. Completed calibration collapses these controls. Timer budgets include per-row pin buttons, which vary with detected faction and data. The full legacy list remains an upgrade fixture.

## Windows and player verification

Record the game build, display scale, observed outcome and any failures separately from automated results. No player-study results are assumed.

1. Install over a saved profile. Check optional switches, history, custom presets, calibration and positions. Repeat with a clean Windows user and verify Skip.
2. Change maps, wipe at Ludra and encounter a replacement boss. Duplicate suppression is optional and requires a recent match for map, entity and NPC plus a visible meter. Confirm that manual and stale targets stay.
3. While a real callout is active, try a preview and mute non-raid alerts. Confirm the call finishes. Quit during a fight and verify the warning.
4. Check dragging at mixed display scales and after monitor removal. Test with a crowded Abyss and inspect the local support sample. Automatic installation must wait for game closure.

## Post-audit assurance branch

Manual update installation remains available while AION 2 is running, with explicit unsigned permission where required. Automatic installation still waits for game closure. Never modify capture policy, history or consent to simplify navigation. The initial follow-up corrects the daily-recording route, protects cosmetic settings through an explicit allowlist, timestamps local status reports, clarifies the shared cooldown list repair, retains saved character configurations at capacity, and makes the practice countdown work from its settings route. Isolated assistant control counts are not a whole-workspace or human usability result. Release requires the complete staged regression, Windows clean/upgrade checks, a matched workspace measurement and live checks that are not available from CI alone.

The Home action budget now adapts session slots to connection, meter-start and mute actions, keeping up to three prioritized tools and at most six body actions without hiding the meter-start route. Shop calibration uses explicit loading/grid/purchase/ready states. The meter widget and effective-state explanation share one outcome function, with a truth-table test. A status tone cannot assert a visible overlay without recent native evidence. Cooldown repair changes one scope at a time, and unreadable saved tracker settings no longer become silently writable defaults. Timer community reporting is off when no explicit consent exists.

### Damaged settings recovery
Valid settings and explicit updater consent remain unchanged on normal upgrades. If settings are unreadable, empty with established profile evidence, or missing with established profile evidence, recover known values only after preserving recovery inputs locally. Keep the original backup and archive the damaged input; in this exceptional state turn off automatic collection and updater consent until reviewed. If preserving the original fails, block settings persistence. This is not a reset of history, calibration, or assistant-specific data. Manual update while AION 2 stays open remains the normal supported flow.

### Temporary practice
Practice opens its own live-combat panel. The temporary native session captures only training dummy damage for self or confirmed party, with an optional 1/3/5-minute trial. It refuses transitions during an active fight, does not write the saved tracking policy, and restores normal capture on explicit end, map load, identity/login change, meter disable or game closure. The durable custom training duration remains available in Settings. Native and mocked browser checks cover the saved policy boundary; actual in-game practice remains a release verification requirement.

### Context and activity boundaries
Assistant headers now keep preview, Home priority and changed-settings inspection under a single optional action group. Disabled Home pins remain remembered without consuming visible slots; removing priority does not disable a tool. Home encounter results include observed personal DPS and duration when available. New activity look assignments apply explicitly approved cosmetic keys only; full saved appearance remains available through a clearly labeled per-activity opt-in. Legacy full assignments migrate without silently changing appearance. Standby cosmetics preserve information fields, photo visibility, scale and opacity. Preview still edits the base look; the status states which activity override is effective.

### Duplicate HP and position recovery
A meter proof now names the exact encounter as well as entity, NPC and map. The workspace compares it against the latest native encounter both before and after the window-status read, expires it quickly, and invalidates it on target changes, settings mutations, and connection changes. The optional duplicate suppression must fail open to the independent HP tracker. Overlay recovery submits the reviewed snapshot to the native command; a changed snapshot is rejected. Position undo restores the previous applicable positions within available display work areas (never intentionally restores an off-screen window). Shop badge calibration is excluded.

### Selective reconciliation of lean-feature PR #7
The backup workflow accepts a normal JSON file without opening the advanced editor, and a failed restore offers a fresh review rather than applying the old plan blindly. Manual JSON recovery remains available. Shop stock diagnostics are collapsed. A failed or malformed calibration read blocks automatic badges and calibration writes until a successful explicit retry, instead of treating the failure as a new installation. Twenty simulated grid/purchase/grid cycles across two window sizes exercise the controller; live AION 2 cycles are still required. Legacy capture, analytics, CSV export, preview and appearance behavior are not removed merely to reconcile an older branch.

### Integrated PvE Stat Check preview (PR #9)
The fifth navigation section remains unchanged: open the optional PvE Stat Check from Combat. The candidate combines the existing on-demand stat and Genus preview with the post-audit workspace, temporary practice, safe calibration and backup retry. Public armory import is explicit and sends the current character name and server to NCSOFT only on request. No capture policy or updater consent changes. In-game formulas and source attribution remain provisional. Both the existing browser suite and PvE scenario tests are mandatory before publication.

### Final PR reconciliation and release evidence
PR #8 is the foundation, with the safe backup retry and shop refinements selected from #7 and the read-only stat preview from #9. The merge retains all three heads as parents while keeping the reviewed combined tree. The older PR #7 changes that disable historical capture, remove useful exports/appearance previews, or make duplicate HP/performance suppression unconditional are deliberately not adopted. The combined candidate passed fast and browser checks in run 49239264529. Public publication remains gated on the final main run's full Windows build, browser checks, and clean/upgrade installation matrix, followed by verification of the actual release asset checksum. Live game combat, five Ludra wipes, mixed DPI, 20 real shop cycles, resource profiling, and human usability remain unverified; the PvE preview makes no hard-cap or comprehensive attribution claim. The explicit v1.10.0 publication run may prune only exact reviewed branch tips after publication, with ancestry, open PR and force-with-lease checks. Tags and release assets are never deleted.
