# MrEz A2Companion

A Windows companion for AION 2. [Download the latest release](https://github.com/Zudin987/MrEz-A2Companion/releases/latest)

Choose **Start DPS Meter** to track party boss fights and training dummies, or **Skip** to leave everything off. Existing installations keep their saved choices.

- **Home** shows connection and fight status. Pin up to three assistants here.
- **Combat** opens live damage, history, tracking and appearance. Preview a look before applying it.
- **Assistants** lets you inspect all nine tools, enable one, or review a set.
- **Overlays** controls placement, recovery and when windows may appear.
- **Settings** contains updates, help and backup. Press **Ctrl+K** to find a control.

**History** stores encounters locally. Saved looks are managed in Combat → Appearance. Photos, calibration and window positions are separate local data.

### Optional usage statistics
A one-time notice explains usage analytics. Existing choices are preserved; new users are asked explicitly because Companion does not reliably know which consent jurisdiction applies. If you choose to share through the notice or Settings → General, Companion sends a randomly generated installation ID, app version and enabled assistant choices to the project’s Cloudflare Worker. No character names, account details, hardware identifiers, game packets or combat logs are sent. Reports wait for quiet periods, never block gameplay, and stop when disabled. The server retains pseudonymous records for up to 180 days of inactivity (plus daily cleanup/backup delay); Cloudflare necessarily processes the connecting IP address to deliver the request, but the project does not write it to its analytics database. Statistics count participating installations, not people. See the [deployment and privacy notes](analytics/README.md).

[UI guide and release checks](docs/UX-1.10.md) · [GPL-3.0](LICENSE) · [Credits](THIRD-PARTY-NOTICES.md)
