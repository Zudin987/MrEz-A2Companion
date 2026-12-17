# Updater reliability phase 1

This change keeps the existing GitHub release trust and Windows publisher policies intact. The cache is a display optimization only: installation still revalidates current release metadata before executing a package. Resume responses must match the expected byte range, and the complete installer must match the release digest. Failed verification is never bypassed.

Next phase: signed manifest distribution (GitHub Pages or dedicated CDN), dedicated Ed25519 key managed outside source control, verified installer reuse, opt-in background downloads, installation rollback and full Windows end-to-end upgrade tests. Do not enable a signed-manifest path until the publishing key and trusted public key have been provisioned and the migration release has been validated.
