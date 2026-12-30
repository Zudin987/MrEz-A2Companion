# December 30 Global compatibility

Source: [December 30 Global patch notes](https://aion2.plaync.com/en-us/board/update/view?articleId=6b34a86c792f576aeb656741). The official Global announcement takes precedence over pre-release client schedules (some list Monday for the Middle bosses; official notes say Thursday/Saturday).

## Time basis

Use the existing region-based IANA server clock (New York, Los Angeles, Berlin, São Paulo, Seoul), not a fixed PST offset. [Independent Global timing cross-check](https://timesaver.gg/blog/aion-2-middle-abyss) corroborates regional wall-clock schedules. AS defaults to KST (UTC+9); MYT (UTC+8) is one hour behind. The official published starts therefore yield nominal MYT: Outland 10:10–12:40 and 19:10–22:40, every 30 minutes; Middle siege and Enraged Nahma 20:00; three Middle bosses 20:30. These are NOT live-observed Ariel group times. Do not copy Lower Abyss regional/server delays. Keep its observed 20:10 prep, 20:20 battle, 20:40 Executors and 20:10 Nahma unchanged. New starts are scheduled only, not active duration or confirmed spawn. No live boss-map identifiers are inferred from NPC IDs. Recommended adds Middle events; Minmax/All includes Outland, which is also individually pinnable. Local time and DST tests cover all 5 Global server clocks.

## Capture and HP

Middle Reshanta map 22 is already in the native 20–23 Abyss scope. [Map data](https://aion2pedia.com/db/zone/22/). Confirmed client NPC records: [Nahma 2600479](https://aion2pedia.com/db/npc/2600479/), [Nahma 2600480](https://aion2pedia.com/db/npc/2600480/), [Dramos 2600520](https://aion2pedia.com/db/npc/2600520/), [Ducal 2600521](https://aion2pedia.com/db/npc/2600521/), [Marakha 2600522](https://aion2pedia.com/db/npc/2600522/). Existing Nahma and core IDs remain supported; add the three new boss IDs scoped to map 22. HP is derived from observed packets, not fixed boss HP, so no speculative adjustment to Lower Nahma or core HP. Existing cap and opt-in policy retained; no new background service.

## Live validation still required

- Confirm AS/Ariel offsets and Middle siege preparation behavior in game; validate Sunday and both physical Nahma spawns.
- Confirm actual Outland map ID and solo PvP protocol before adding capture scope. Do not expand to guessed IDs or classify unknown maps as Abyss. Timer support does not imply combat decoding.
- Verify Global damage packets after the chat damage-display UI change (direct damage, DoT, critical, miss/resist, party and PvP), comparing same-session damage log with the meter. Official patch does not establish a wire-format change; do not change decoding on assumption.
- Verify new boss NPCs, HP, observed kills and map-report IDs. Do not enable new raid warnings from generic Attack skill labels. Confirm new Dissipation of Power effect ID and actual stack behavior separately.
- Brawler Revitalization Contract now supports up to 10 stacks server-side; no verified Global Brawler buff ID/cap table change available. Do not reuse Assassin's same-name skill mapping.
- Abyss Boosting Event expires Jan 20; no separate reminder tracker or reward-estimation change. No change to unrelated calculation or features.
