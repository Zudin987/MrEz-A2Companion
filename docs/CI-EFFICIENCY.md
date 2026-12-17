# CI efficiency audit

Baseline: release v1.12.0 (run 49880476997) took 18m53s; Windows build 14m01s; browser job 5m53s in parallel. Two successful feature builds took 13m19s and 17m58s total. Changes here retain all native/browser/installed/source/signing checks, including every historical upgrade case and add latest-release upgrade. No compiler optimization changes.

- CI-only source-check deduplication: the three identical source tests run in fast-checks once; generated/staged assistant tests remain in both preparation paths. Build and fast checks start concurrently; installed and release gates require fast-check success.
- Fresh shallow fetch of the exact upstream SHA; all prepared source anchors and bundle checksum checks remain. Prepared CI source is reused within the same runner, not imported across trust boundaries.
- Rust dependency cache (not workspace crates), npm download caches and digest-checked historical installers. Cold cache remains supported. Native tests still execute and the installer is freshly built and verified. Each command emits timing information.
- Frontend built and checked once; temporary Tauri config disables its duplicate frontend hook, preserving signing options. Final dist is rechecked after packaging.
- Optional preview screenshots disabled on feature pushes, retained on main/manual runs; failure diagnostics and screenshot-based assertions retained. Full trace recording stays for diagnostic coverage.
- Rename stale upgrade-current test to upgrade-1.7.1 (legacy CLI alias kept), add latest public release case with authenticated GitHub metadata and SHA-256 verification. Existing migration fixtures remain unchanged.
- Archive one-time v1.10 branch-pruning script and remove its perpetual CI self-test and unreachable release hook. Move legacy skill import validation report next to docs; keep source evidence. Ignore generated CI output.

Follow-up after measured timings: independent browser sharding, native test/release split only if net faster, cross-job prepared artifact reuse only if upload/restore cost and integrity justify it, and immutable exact-commit release promotion. Signed data-only updates are a separate runtime protocol requiring schema, atomic activation, validation and rollback; not silently introduced by this CI change. No old release assets or historical migration tests are deleted.
