# Cleric Helper preview

Independent party roster overlay. Uses the authenticated existing party roster, sorted by slot, excludes the local player, and hides outside parties of 2-6. No packet injection and no additional capture source; the native heartbeat is 1 Hz.

Health and death indicators come only from recent validated party-member HP/death observations (5 s cache). Entries carry the party, map and instance generations they were observed in, so a party change or zone load clears them to unknown rather than showing stale status. Range, when shown, is an experimental estimate from passive position packets (fresh entity <= 8 s, own position <= 5 s, same party/map/instance context). It is labelled as estimated and returns to unknown on any context mismatch or freshness expiry.

Revival availability remains unknown: no verified source is decoded, so `eligible` stays `null` and no confirmed ready state or pulsing ready indicator is shown. Windows build, actual staging and live in-game validation are still required.
