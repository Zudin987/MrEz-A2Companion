# Cooldown Tracker (development)

Replaces the planned Cooldown and Buff Tracker; track only the local character's skill availability and charges. No buff list, expiration, stacks, or buff alerts. Keep configurable skill-ready/charge-restored and early-recharge popup/TTS alerts, searchable skills, per-character preferences, compact overlay, and existing low-memory architecture.

The state engine is implemented independently of the parser. Its input contract requires verified local actor/session identity, sequence, skill ID, available/max charges and one monotonic recharge deadline per missing charge (null if unknown). It handles multiple recovery deadlines, stale/duplicate events, verified resets, partial availability and game/character changes. Unknown timings must remain unknown. A skill with an available charge is usable even while another charge recharges.

The pinned compatibility parser has a local skill level/speciality roster in `src-tauri/src/capture/skills.rs`; this is not a cooldown or charge event source. A validated adapter, skill roster bridge, UI/settings integration, notifications, invitation removal, and Windows tests remain required. Do not ship this isolated module as a working live tracker. Test with `node scripts/test-cooldown-tracker.mjs`.
