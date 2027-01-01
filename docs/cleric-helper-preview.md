# Cleric Helper preview

Independent party roster overlay. Uses the authenticated existing party roster, sorted by slot, excludes the local player, and hides outside parties of 2-6. Compact vertical party panel: five rows with explicit health/range labels and color accents. No packet injection; the roster heartbeat is 1 Hz. The panel does not capture pixels or invoke OCR. Its roster ordering is not guaranteed to match the native HUD.

Health and death indicators come only from recent validated party-member HP/death observations (5 s alive / 20 s dead cache). Entries carry the party, map and instance generations they were observed in, so a party change or zone load clears them to unknown rather than showing stale status. When available, the local member’s fresh party-position record supplements the local movement sample, and differing reported instance IDs suppress a range estimate. Range, when shown, is an experimental estimate from passive position packets (fresh entity <= 8 s, own position <= 5 s, same party/map/instance context). It is labelled as estimated and returns to unknown on any context mismatch or freshness expiry.

Revival availability remains unknown: nearby dead teammates receive an accent based only on estimated range, not a confirmed ready state. Windows build, actual staging and live in-game validation are still required.


## Heal alerts

The existing 1 Hz roster heartbeat includes a percentage only from the decoded party HP packet's current and maximum HP pair (valid bounds, authenticated identity, fresh context). Unknown/invalid data hides the warning. The default 50% threshold is configurable from 10–90%, with 5 percentage points of recovery hysteresis. Death takes precedence. The indicator uses CSS only; reduced-motion preferences disable blinking. Optional audio defaults off, with nearby-only delivery by default, one notification per low-HP episode and a global four-second cooldown. Choose a chime, a local system speech voice with custom phrase, or an imported MP3/WAV/OGG clip up to 256 KB (five seconds of playback). No network voice service is used. Test playback in Windows; installed offline voices and codec availability vary.
