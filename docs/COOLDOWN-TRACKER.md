# Cooldown & Buff Tracker

The tracker replaces Invitation Notifications and reuses its internal host slot. The Cooldowns and Buffs switches control collection independently. Use a skill or gain a timed effect in game to discover it, then select up to eight entries per category. Selected entries can show a popup, speak a custom message, or alert before an effect ends or a skill becomes ready.

The tracker uses local-character skill starts, cooldown updates and timed effect records. It discards observed state when the character changes, the game closes, or the tracker is disabled. Charge counts use observed values. For skills with known capacity and a recharge timer, estimated recovered charges are marked with `~`. Actual cooldown, charge and buff timings still require live gameplay verification.
