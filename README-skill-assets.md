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
icon and one invalid source image. See `validation-report.json` for details.
The index reflects only the supplied archive and is not guaranteed to cover the
current Global client or every combat event. Image artwork remains the property
of its rights holder. Review redistribution permissions before public release.
