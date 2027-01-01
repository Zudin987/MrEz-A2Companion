# Release notes

Read the [published releases](https://github.com/Zudin987/MrEz-A2Companion/releases) for the player-facing changes. In Companion, open Settings → Updates to see the same short highlights with release dates.

## Writing future release notes

1. Add one to five short highlights to `docs/update-notes.json` under the exact version. Use `where` for the feature or menu and `change` for what the player will notice.
2. Add the intended UTC publication date (YYYY-MM-DD) to `docs/release-dates.json`. Confirm it on release day; historical dates come from GitHub publication metadata.
3. Run `node scripts/update-notes.mjs sync <version>` to generate the matching repository Markdown. Run `node scripts/test-update-notes.mjs` to validate it.

Describe interesting features and controls with enough detail to use them; keep routine fixes, performance improvements and internal cleanup to a simple line. Do not list implementation details, tests, packet identifiers, or PR jargon. Do not claim unverified results. The publishing workflow requires matching notes and a date; it appends the installer safety warning automatically.

Older notes are in `docs/release-notes-history.json`. Seven historical versions no longer have a published release record; their dates are explicitly not recorded.
