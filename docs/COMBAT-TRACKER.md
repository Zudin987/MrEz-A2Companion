# Combat Tracker
The original Cooldowns & Buffs assistant is now Combat Tracker. The internal
assistant ID, cooldown/buff preferences, tracking switches, and existing overlay
positions are unchanged. It never presses keys or performs game actions.

## Set up a combo
1. Open Assistants → Combat Tracker. Enable cooldown and/or buff tracking.
2. On Combos, select New combo (blank, burst, utility, or skill pair).
3. Add skill-ready and buff-active conditions. All conditions are required.
   Choose a recently discovered skill/effect, browse the pinned class skill
   catalog, enter an exact ID, or learn a newly observed timed effect.
4. Select a lead time, icon and animation. Choose a voice, chime, or silence.
5. Select Grouped or one of four independent overlay slots. Use Preview alert
   & position and the existing overlay unlock/drag controls to place it.
6. Save. Eight combos per character and eight conditions per combo are allowed.

With a charged skill, specify the minimum available charges. A next-charge
timer predicts only the next charge, not the entire bank. A buff must remain
active through the predicted readiness window. Unknown skills, missing buffs,
disabled tracking and expired data cannot produce a confirmed alert.

## Manual fallback and recovery
Set the manual duration in seconds for a skill that does not report its
cooldown. A fresh own cast, or a newly observed matching effect on your
character, can start a manual timer. A game-reported positive cooldown takes
precedence. A matching effect does not prove which player applied it; select
an effect specific to your skill and treat the result as an estimate. Learning
accepts a single newly observed buff and otherwise requests manual selection.

Deadline estimates are bounded and stored separately per character; after
restart or a temporary data loss they are labeled estimated until fresh game
data verifies readiness. Estimated readiness is shown visually, not announced
as a confirmed ready alert. This avoids misleading calls if a skill was used
while Companion was not observing the game. Existing cooldowns, buff timers,
charge alerts and tracker output choices remain available.

## Verification
Run `node scripts/test-combat-tracker.mjs` for the source regression. The Windows
build runs the same checks against the staged assistant. Windows UI, captured
live Season 2 data and the full-application 500 MB memory target require
acceptance testing. Direct-hit-only fallback and verified class-specific
rotation presets are not implemented; the generic templates require the player
to choose the actual skills and effects. Local installed TTS voices are
selectable; prerecorded custom anime voice clips are not bundled with Combat Tracker.
