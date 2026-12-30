# December 30 Global compatibility

Source: [December 30 Global patch notes](https://aion2.plaync.com/en-us/board/update/view?articleId=6b34a86c792f576aeb656741). The official Global announcement takes precedence over pre-release client schedules (some list Monday for the Middle bosses; official notes say Thursday/Saturday).

## Time basis

Use the existing region-based IANA server clock (New York, Los Angeles, Berlin, São Paulo, Seoul), not a fixed PST offset. [Independent Global timing cross-check](https://timesaver.gg/blog/aion-2-middle-abyss) corroborates regional wall-clock schedules. AS defaults to KST (UTC+9); MYT (UTC+8) is one hour behind. The official published starts therefore yield nominal MYT: Outland 10:10–12:40 and 19:10–22:40, every 30 minutes; Middle siege and Enraged Nahma 20:00; three Middle bosses 20:30. The December 30 Ariel (1506) in-game countdown screenshots corroborate these starts and indicate Lower siege 20:00, Executors 20:30 and Lower Nahma 20:00 MYT. Remove obsolete per-server and Asia-only offsets for all regions. [Global regional clock cross-check](https://aion2tierlist.com/artifact-siege-timer) and [Nahma timing](https://aion2status.com/en/abyss-bosses/) support 21:00 siege/Nahma and 21:30 Executors on each region’s own clock. [AION2 Dex](https://aion2dex.com/schedule/) documents regional DST and notes that the server-clock basis is community-reported, not officially confirmed. Other regions and Asia servers use this nominal baseline pending direct in-game observation; retain the existing ten-minute Lower siege preparation model provisionally (the map countdown does not distinguish preparation from battle). Saturday and Sunday retain the same weekly pattern pending live verification. Argo 21:30 and Kaira 18:00 MYT agree with existing scheduled fallback values. New starts are scheduled only, not active duration or confirmed spawn. Local middle-boss map reports take precedence only when fresh alive or when every relevant spawn has a valid next time; otherwise the official schedule remains the fallback. Recommended adds Middle events; Minmax/All includes Outland, which is also individually pinnable. Local time and DST tests cover all 5 Global server clocks.

## Capture and HP

Middle Reshanta map 22 is already in the native 20–23 Abyss scope. [Map data](https://aion2pedia.com/db/zone/22/). Confirmed client NPC records: [Nahma 2600479](https://aion2pedia.com/db/npc/2600479/), [Nahma 2600480](https://aion2pedia.com/db/npc/2600480/), [Dramos 2600520](https://aion2pedia.com/db/npc/2600520/), [Ducal 2600521](https://aion2pedia.com/db/npc/2600521/), [Marakha 2600522](https://aion2pedia.com/db/npc/2600522/). Existing Nahma and core IDs remain supported; add the three new boss IDs scoped to map 22. HP is derived from observed packets, not fixed boss HP, so no speculative adjustment to Lower Nahma or core HP. Existing cap and opt-in policy retained; no new background service.

## Independent references

[Aion 2 Maps December 30 guide](https://aion2maps.com/guides/patch-2026-12-30/) corroborates Outland windows, Middle Abyss Thursday/Saturday siege and bosses, Friday/Sunday Enraged Nahma, and confirms no skill damage/healing changes. HP remains packet-derived; do not infer new damage multipliers, buff IDs, or wire formats from the patch.

[NOIA2 field-boss parser](https://github.com/ZDYoung0519/NOIA2/blob/00fa90340cd6e33710b7d9bca7f884a15278204a/src-tauri/src/dps_meter/capture/parser/field_boss_timer.rs) independently identifies map 22 and WorldMapFieldNamed IDs: Nahma 2201 and 2204, Dramos 2202, Ducal 2203, Marakha 2205. These are wired through the existing local map feed; no new community subscription, service, or polling. This is reference evidence, not a live Global packet verification.

[Global 2.0.17.1 map data](https://aion2.gaming.tools/maps/190) identifies Abyss Outland as map 190. Exclude it from ordinary PvE/practice capture and faction/party assist inference; label valid existing personal KDA events separately from official Abyss observations. No new combat decoding or speculative map-range expansion.

## Live validation still required

- Confirm actual Lower and Middle siege preparation/battle transitions, weekend timings and both physical Nahma spawns in game.
- Confirm that Global packets use map 190 and verify the solo PvP protocol before adding combat capture scope. Do not expand to guessed IDs or classify unknown maps as Abyss. Timer support does not imply combat decoding.
- Verify Global damage packets after the chat damage-display UI change (direct damage, DoT, critical, miss/resist, party and PvP), comparing same-session damage log with the meter. Official patch does not establish a wire-format change; do not change decoding on assumption.
- Verify new boss NPCs, HP, observed kills and map-report IDs. Do not enable new raid warnings from generic Attack skill labels. Confirm new Dissipation of Power effect ID and actual stack behavior separately.
- Brawler Revitalization Contract now supports up to 10 stacks server-side; no verified Global Brawler buff ID/cap table change available. Do not reuse Assassin's same-name skill mapping.
- Abyss Boosting Event expires Jan 20; no separate reminder tracker or reward-estimation change. No change to unrelated calculation or features.
