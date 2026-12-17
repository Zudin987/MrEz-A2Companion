# Updater reliability phase 1

This change keeps the existing GitHub release trust and Windows publisher policies intact. The cache is a display optimization only: installation still revalidates current release metadata before executing a package. Resume responses must match the expected byte range, and the complete installer must match the release digest. Failed verification is never bypassed.

Next phase: signed manifest distribution (GitHub Pages or dedicated CDN), dedicated Ed25519 key managed outside source control, verified installer reuse, opt-in background downloads, installation rollback and full Windows end-to-end upgrade tests. Do not enable a signed-manifest path until the publishing key and trusted public key have been provisioned and the migration release has been validated.

## Owner provisioning (future signed-manifest rollout)

The local Node signing helper is included, but the signed distribution path is not active yet. After checking out the feature branch, run `node scripts/update-signing.mjs self-test` and on Windows `node scripts/update-signing.mjs init "$env:USERPROFILE\MrEz-update-key"`. Keep the private file outside the repository and back it up securely. Store its one-line content in repository Actions secret `COMPANION_UPDATE_SIGNING_KEY`; the 64-character public key can be shared and pinned in the next updater release. Never paste the private key into chat, issues, or commits. Do not enable a signed manifest until the pinned key, automatic publishing and strict native verification are wired and tested. No paid Windows certificate is needed for this manifest key.
