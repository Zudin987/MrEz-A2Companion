# Black Cloud responsiveness and Abyss preference

- A fresh shop-stock session schedules an immediate scan; active confirmation scans are 100 ms apart, and unknown screens back off after a short burst. The existing 75 ms native rate cap remains.
- Two successful grid samples are still required. A lost known timer signature hides on the first failed sample, before any full-region search. The last verified timer location is cached in memory for the matching viewport only. Closing hints invalidate old samples.
- Priority native closes run independently of the rendering queue. Concurrent closes are deduplicated, stale in-flight opens close themselves, and card opens are batched in groups of three. No idle preloaded native windows: the available SDK has no verified hidden-window lifecycle API, and leaving interactive overlay windows alive would risk click interception or stale badges.
- Allow Black Cloud in Abyss defaults ON and persists via the assistant's local storage. Turning it OFF pauses shop visual capture and closes badges in Abyss; re-enabling requires fresh stock. Unknown map, unfocused game, and invalid shop pixels still fail closed. Hidden Cube Radar and other assistants are unchanged.
- Latency targets are not measured live; verify on Windows with actual shop stock, multiple resolutions, purchase confirmation, rapid reopen, and Abyss toggles before release.
