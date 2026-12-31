# MrEz Companion usage analytics — Cloudflare setup

Backend and client are independent; do not release the client until the Worker
has been deployed and the Windows test build verified. No domain, SDK, Cloudflare
API token or GitHub secret is needed. Keep the Cloudflare Workers Free plan.

## 1. Initialize the existing database

1. Open [Cloudflare Dashboard](https://dash.cloudflare.com/).
2. Go to Storage & Databases → D1 SQL Database → **mrez-analytics-db** → Console.
3. Execute the contents of [schema.sql](schema.sql). It is idempotent. If the
   console only accepts one SQL statement per invocation, execute each complete
   statement separately (each CREATE TRIGGER includes its BEGIN…END block).
   Alternatively run the file with Wrangler's D1 execute command from a
   locally authenticated Wrangler session. Never paste credentials into chat.
4. Verify this query returns two tables (any
   system tables can be ignored):
   `SELECT name,type FROM sqlite_master WHERE name IN ('installations','daily_budget');`
   Expect **two rows**: installations and daily_budget. Verify four triggers:
   `SELECT name FROM sqlite_master WHERE type='trigger' AND name LIKE 'analytics_%';`

## 2. Configure private secrets

Open Workers & Pages → mrez-analytics → Settings → Variables and Secrets.
The existing D1 binding must be named **DB**.

Add both of the following as **Secret**, not plaintext variables:

- `DASHBOARD_PASSWORD`: a strong randomly generated password of at least 16
  ASCII characters, stored in your password manager.
- `INSTALLATION_SALT`: a different random secret of at least 32 ASCII
  characters. Keep this unchanged across deployments or installation counts
  will reset/duplicate. Do not put either of these values in GitHub, the app,
  or a screenshot.

Disable Worker observability/logging and do not enable request body/header
logging or Logpush for this Worker. Cloudflare still necessarily handles
connection IP addresses and may retain operational/security metadata under
its own policies. The app never sends an IP field and D1 never receives an
IP address; a short-lived, salted isolate-local IP key is used only to throttle
abuse. No country, account, character, hardware, game packet or combat data
is collected. IDs are random, stable across ordinary app updates and are
hashed with the server secret before being stored.

## 3. Deploy the Worker

Open mrez-analytics → Edit code. Replace the Hello World source with the
entire [worker.mjs](worker.mjs) file (standalone ES module). Save and Deploy.
Disable preview URLs if enabled; the public workers.dev endpoint is needed
only for reports, and the dashboard is authenticated.

Under Settings → Triggers (or Cron Triggers), add a daily cron:
`15 3 * * *` (03:15 UTC / 11:15 Malaysia time). This removes records last
seen 180 or more UTC days ago, up to 10,000 per run, and old daily budget
rows. Monitor D1 metrics and clean up any backlog if cron has failed.
Cloudflare D1 Time Travel can retain deleted records in backups for its
standard retention period. Avoid exporting raw D1 rows.

## 4. Confirm deployment (no fabricated installations)

- Open [the private dashboard](https://mrez-analytics.zudinonline.workers.dev/dashboard)
  in a private browser window. A browser login prompt should appear.
  Username **admin**, password your DASHBOARD_PASSWORD. An empty dashboard
  shows zero stats until the first opted-in client reports.
- Visit the same URL without credentials in a separate private session:
  it must return 401 and reveal no counts. Close the private window to clear
  its cached Basic authentication credentials.
- The root URL returns 404 intentionally. POST /v1/report accepts only a
  small validated JSON report with a random 128-bit ID, numeric release
  version and ten-bit enabled-assistant mask. GET on this endpoint returns 404.
- Do not send fabricated reports to production. Test with the actual
  unreleased Companion build: opt in in Settings → General, leave the game
  closed until the startup jitter passes (15–44 seconds), refresh the
  dashboard and confirm one installation. Restart and verify it remains one.
  Opt out and confirm the app sends no additional reports. Test offline,
  in combat, loading/reconnecting, and in Abyss/raid maps before releasing.

## What the numbers mean

- **Unique installations**: distinct participating installations last seen
  in the past 180 UTC calendar days, not lifetime downloads or people.
- **DAU / WAU / MAU**: installations seen today / in the last 7 / 30 UTC
  calendar days (including today). No historical time series is retained.
- **New / returning (30 days)**: active installations first seen during the
  last 30 days / previously seen before that window; mutually exclusive.
- **Version distribution / assistant adoption**: each 30-day active
  installation's first successful report of its most recent UTC day, refreshed immediately on a version change.
  An enabled assistant is not proof that the user actively used it. The ten
  assistant positions are append-only in protocol v1. No subfeature settings.

The one-time notice has only a dismiss control. Acknowledgement is saved durably and does not change sharing; new or unknown preferences remain off in the unrestricted Global build. For a distribution independently reviewed and approved for opt-out analytics, set the build-time environment variable `MREZ_ANALYTICS_POLICY=reviewed-opt-out` before compiling; the Windows workflow also accepts the explicitly approved repository Actions variable `MREZ_ANALYTICS_POLICY` (exact value `reviewed-opt-out`). Leave it unset for the unrestricted Global installer. At startup or the first settings read, an unset legacy preference is durably initialized to enabled, an installation ID is generated, and the updated notice is shown before sending any reports. A stored manual choice (including false) or recovery/reset is never migrated. Dismissal only acknowledges the notice; it does not change the preference. An automatically enabled preference does not authorize reporting if the app later runs in a build without the reviewed opt-out policy. Explicitly setting the toggle takes precedence. No new location lookup or polling is added. A reset turns
it off and may create a new installation ID after re-consent. Opting out does
not delete earlier server records; it halts future requests (an already
transmitted report cannot be recalled). Automatic expiry is 180 days of
inactivity plus the daily job and normal Cloudflare backup retention.

## Resource and abuse controls

Only a sleeping async task exists while opted in; it builds a short-lived
HTTPS client when a report is due. One attempt per hour, no failure retries,
no redirects, 3-second connect and 5-second whole-request timeout. Reports
are postponed in Abyss, raids, unknown capture/identity, or for at least 90
seconds after observed damage; combat cannot be detected perfectly, and a
fight can begin mid-request. Capture freshness allows up to 120 seconds of inactivity, while the 90-second combat quiet period and map/identity/port checks remain. Settings shows process-local last report status on opening; no IDs, response bodies or error details are saved. No new packet capture; only a local timestamp
is reused from the existing damage path. Disabled consent cancels the task.

D1 deduplicates unchanged-version reports to one accepted row update per installation
per UTC day; a version change updates the existing row immediately and counts against the same daily budget. Deploy the updated worker.mjs; no schema migration is necessary. A transactional cap limits new/updated installations to
10,000 per day. This is deliberately below free D1 write quotas, including
index and maintenance costs. Worker request quotas still apply (each send
counts even when the SQL update is a no-op). Stay free and monitor Worker
request counts and D1 row metrics. If usage limits are hit, reporting fails
silently without affecting the app. No need to upgrade.

Public desktop software cannot hold a secret authenticator safely. Use
Cloudflare edge rate limiting if available for this hostname; the Worker
also has a bounded, best-effort per-isolate rate limiter and D1 write budget.
A determined attacker can fabricate IDs or exhaust the free request quota;
counts are estimates, not fraud-proof. Disable the Worker if abuse occurs.
The dashboard uses server-side Basic authentication over HTTPS, no public
stats API, no third-party resources, no cache, and no credentials in the app.
Optionally use additional Cloudflare Access protection scoped to /dashboard
(not /v1/report).

## Local verification

From repo root, Node 22.13+:
`node scripts/test-analytics.mjs`.
Uses real in-memory SQLite for schema, upserts, caps and aggregates, and calls
the Worker handler with a local D1 adapter. It also runs within the existing
CI lifecycle checks. Native Rust tests run with the Windows build. No
production requests are made by the test suite.

Cloudflare references: [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/),
[Worker secrets](https://developers.cloudflare.com/workers/configuration/secrets/),
[Cron triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/).
