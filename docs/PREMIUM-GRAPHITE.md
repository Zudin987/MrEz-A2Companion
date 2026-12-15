# Premium Graphite desktop visual system

Scope: desktop shell, existing assistant settings, and DPS settings/appearance editor chrome. No controls, IDs, navigation, capture logic, persisted defaults, updater or in-game widget styles changed. Actual preview swatches and class colors remain user-defined.

| Role | Token |
| --- | --- |
| Canvas | #101318 |
| Content / rail | #171B22 |
| Group | #1E232C |
| Control | #282F3A |
| Hover | #323B48 |
| Divider | #2D3541 |
| Control outline | #69778A |
| Primary text | #E8ECF2 |
| Secondary text | #A0AABA |
| Interactive accent | #7795F8 |

Use the existing shared desktop stylesheets (dashboard/companion.css and dashboard/assistant.css). Their token values must remain synchronized across the shell/assistant document boundary. Avoid importing desktop styles into widget pages. The DPS meter stylesheet is shared with the HUD, so editor-specific additions must be scoped to the settings/appearance panels or tab strip.

Spacing: 4px label/help, 8px related controls, 12px row spacing, 16px group padding, 24px between groups, 32px between major regions. Prefer one neutral group surface and subtle dividers; use 6px control and 8px group corners. Narrow windows retain smaller padding. Use colored category icons only; selected controls use the single interactive accent. Preserve labels, semantic statuses, focus outlines, forced-color support and user overlay colors.

Verification: desktop smoke suite checks the shared canvas and accent across all assistant pages, existing narrow-window overflow and existing functional tests. Visually review shell, every assistant, and DPS editor with the prepared Windows build before release. No change to version or release configuration.
