# Behavior and reliability audit follow-up

This change is independent of the calculation-validation PR. Existing profiles
retain their preference selections. No release/version change is included.

- B01/B02/B07: the native assistant registry supplies first-run, reset and
  recovery defaults; settings resets keep pending final archive slots,
  journals, and saved combo definitions; switching an assistant commits its
  settings on a blocking worker before applying runtime changes.
- B03/B04: native Windows closure is checked; closure retries are bounded;
  mutually exclusive Cleric Helper windows wait for a confirmed close.
  Ordinary render writes remain coalesced.
- B05/B11/B12: fresh live reports take priority over scheduled boss timeouts;
  an unconfirmed spawn is not described as a kill; stale/due reports stop
  being active; reminder-only notices respect the overlay switch (explicit
  preview remains available).
- B06: respect the meter's result-retention preference; keep native protection
  for a live self-death or a recent wipe, not an ordinary post-clear menu.
  Track only validated pending Dice Roll openings until own roll, winner or
  deadline. This is not detection of every possible loot/voting screen.
- B08/B09: remove applicants matching confirmed current name and server;
  preserve other pending applicants and display capacity warning.
- B10: accept only Spotify and YouTube Music/Pear identities; suppress
  provider thumbnails that repeat the previous track without matching known
  album and artist. Missing album metadata can leave a thumbnail blank rather
  than show a potentially incorrect cover.
- B13/B14: send compact encounter and row evidence to detached details;
  include capture evidence in checkpoint deduplication.
- B15: learning targets the rule object and cancels on rule removal.

Source-driven Node regressions are included in the existing runtime lifecycle
suite. Native tests cover registry/reset, applicant reconciliation, source
identities and roll lifecycle. The real Windows build and packet-dependent
in-game checks remain required; no always-on timer or capture is introduced.
