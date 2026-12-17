# MrEz A2Companion — skill icon asset pack

Copy the contents of `assistants/` to the repository root, preserving directories.
All runtime assets are in `assistants/dps-meter/assets/skills/`.

- 285 WebP skill icons, 96 × 96 pixels, quality 92, alpha preserved where present.
- Original game icon identifiers retained in lowercase (e.g. `icon_cl_skill_046.webp`).
- 310 exact skill-ID mappings and 885 unambiguous normalized name keys (English, Korean and Traditional Chinese where supplied).
- The lookup JSON is `skill-index.json`, stored in the same directory as its referenced images.
- No separate buff/debuff artwork, unrelated source data or macro files included.
- Skill artwork includes active, passive and stigma skills; some skills grant buffs but are still skills.
- Original valid image payload: 3,069,074 bytes; optimized image payload: 963,818 bytes.

## Integration

`skill-index.json` contains `byId` (string skill ID -> filename) and `byName`
(normalized skill name -> filename). Prefer exact combat skill ID; if unavailable,
try the localized skill name normalized with Unicode NFKC, trimmed and lowercased
(for the included names). A file path is relative to the asset directory.
For example, skill `17440000` (Noble Aura) maps to `icon_cl_skill_046.webp`.

Load the index once and resolve only visible icons. Reuse the image element when
the skill stays the same. Display a generic fallback for missing or ambiguous
matches. Do not assume that combat variant IDs can be rounded to base IDs.
This is an asset pack, not a patch to the Companion renderer.

## Validation and limitations

Four known IDs are left unmapped: two conflicting assignments, one missing
icon and one invalid source image. See `docs/skill-icon-import-validation.json` for details.
The index reflects only the supplied archive and is not guaranteed to cover the
current Global client or every combat event. Image artwork remains the property
of its rights holder. Review redistribution permissions before public release.

## December 16 Global screenshot supplement

The 315 user-supplied 48 × 48 WebP images and `MrEz_Screenshot_Skill_Lookup.json` add 35 named skills for each of the nine classes, including Brawler. Keep the original `skill-index.json` as the legacy source of exact IDs and localized names.

During packaging, `scripts/skill-icon-index.mjs` combines the two sources with the pinned upstream English skill catalogue. The generated index is shared by Player Details and Combat Pulse. It preserves every existing exact ID and prefers the original higher-resolution artwork when its exact catalogue name and class agree; otherwise it uses the screenshot artwork. The build validates all referenced WebP files. Explicitly listed eight-digit catalogue IDs are matched by class and normalized exact name; no unknown IDs are guessed or rounded. Class aliases support Brawler/Fighter and Spiritmaster/Elementalist. Ambiguous unqualified names are not guessed when no exact ID or class is available. The screenshot source and pinned catalogue are not proof of all live Global combat variants; unmatched names retain the normal fallback.
