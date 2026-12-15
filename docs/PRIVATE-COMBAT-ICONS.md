# Optional private skill and status icons

Companion uses the checksum-pinned upstream game's `skill_icons.json` and `abnormals.json` catalogs. Actual artwork is fetched from NCSOFT's game-data CDN only when you explicitly build with the private option, not during gameplay or public CI.

From the repository root on your own Windows PC, using the existing Windows build prerequisites and a fresh upstream checkout:

```powershell
.\Build-Windows.ps1 -PrivateCombatIcons
```

The importer automatically downloads and validates unique images into the ignored `.private-combat-icons` cache. Re-running a private build reuses downloaded images; missing CDN images fall back to existing generic marks. The import report records missing images. The two isolated assistant bundles contain the images they use, with shared names deduplicated within each bundle. No public release or remote requests at runtime are required.

Icons appear in DPS player skill distribution (including history, detached details and training results), cooldown selection and the timed status tracker list and overlay. Buff/debuff IDs use the exact abnormal mapping; no buff type is guessed, and the existing tracker capture coverage is unchanged. Main DPS rows are unchanged. Original small PNG/WebP images are preserved rather than lossy re-encoding. No additional game art is added.

Private artwork and private installers should not be uploaded to a public repository or public release. Follow the game artwork's applicable rights and terms.
