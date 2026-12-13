# Experimental skill and buff input

Track up to five saved rules across skills and buffs. Open Experimental, click Discover skills & buffs, then use skills or gain timed buffs within the 60-second discovery window. Select the discovered name, choose a trigger and keyboard key or mouse button, and select 10 ms, 1 second or random 10–2000 ms delay. Rules are character-specific and never auto-arm. Old raw opcode rules are intentionally not migrated.

Normal skills trigger only on cooldown completion. Buffs trigger on a recognized removal or timed expiry after the last active stack ends. Charged skills trigger only on upward recovery to the chosen count, e.g. 1/2, 1/3, 2/3 or maximum. Unknown charge capacity cannot be selected. Recovery timing may be estimated from server-provided timers. No initial-ready or repeated-ready trigger. Pending actions cancel if their condition becomes invalid, focus changes or the character disconnects, dies or changes. Simultaneous actions queue at least 50 ms apart; stale actions older than 250 ms are discarded. Windows timer/input acceptance is best-effort.

Experimental uses independent bounded state with the existing local-character decoders; it does not change Cooldowns & Buffs preferences. No packet payloads are retained by this feature. Use only where game rules allow automatic inputs. Native tests cover trigger edges and rule validation, but live Windows/game behavior requires verification.

## Profiles and warnings

Up to 20 named local profiles, each with up to five rules. Create, duplicate, rename or delete profiles. Switching an active profile requires confirmation and stops/cancels the session; the new profile is never automatically armed. Each explicit enable requires a new risk acknowledgement; explicit disable asks for confirmation. Automatic safety stops never wait for confirmation. Only profile selection and rule configuration persist, not the enabled state. Existing v2 skill/buff rules are imported into Default; raw opcode rules remain unsupported.

## Input diagnostics and UI (v1.9.2)

The Windows input sender uses a conventional 60 ms key/button press rather than submitting both transitions together. Windows accepting the down/up calls is not evidence that AION 2 processed the input. The session displays accepted, pending, and skipped counts plus per-rule live state and the last result. Profiles are unchanged; rules can be edited while stopped. The builder is hidden while active. The 50 ms gap is measured from the preceding completed press; simultaneous inputs may expire rather than be delivered late. Live game verification remains necessary.

## Standard keyboard compatibility (v1.9.3)

Keyboard rules now use documented Windows scan-code input with the foreground thread's keyboard layout, rather than virtual-key-only input. The standard SendInput API, focus checks, 60 ms hold, opt-in warnings and manual arming remain unchanged. Extended keys use the documented extended-key flag; unmappable keys fail with an explicit diagnostic. No drivers, game hooks or filtering bypasses are added. Acceptance remains distinct from successful in-game action; if the game rejects synthetic gameplay input, this change does not override that restriction.

## Standard API comparison (v1.9.4)

Choose one keyboard method before starting a session: SendInput scan code (default), SendInput virtual key, or the deprecated keybd_event API. The latter has no success return and counts as issued/unconfirmed, never Windows accepted. All three are synthetic Windows input; none is an assurance of game response. Mouse rules keep their existing path. No automatic fallback, direct window injection, driver, game hook or anti-cheat bypass is included. Changing method requires stopping and re-acknowledging the risk warning. Existing profiles remain compatible.
