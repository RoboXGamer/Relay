# Relay

Share a portfolio by QR code and exchange contact details with consent. Each person gets a connection in their own dashboard. Shared details can stay current after the first meeting.

[Open Relay](https://connectrelay.netlify.app) · [Convex dashboard](https://dashboard.convex.dev/t/roboxgamer/relay) · [Netlify project](https://app.netlify.com/projects/connectrelay)

**Use test contacts while evaluating Relay.** Email addresses are unverified. A four-digit MPIN can sign in independently, even when a passkey is enrolled. There is no email recovery.

## Run locally

Relay is a client-rendered Solid 2 app built with Vite. Convex stores accounts, portfolios and connections and pushes changes to open dashboards. Use Node.js and pnpm (this checkout uses Node 26 and pnpm 12).

In the project root, install dependencies and start the backend watcher.

```sh
pnpm install --frozen-lockfile
pnpm exec convex dev
```

On first run, select the Relay **development** deployment or create an isolated project. Check that the generated `.env.local` points `CONVEX_DEPLOYMENT` and `VITE_CONVEX_URL` at the same dev backend. Leave the watcher running.

For a **new backend only**, run `pnpm exec convex env set RELAY_PEPPER` in another terminal and enter a random secret at the prompt. Keep a separate value per deployment. Replacing an existing value invalidates existing MPINs.

Start the frontend in the second terminal.

```sh
pnpm dev
```

Open the URL Vite prints. For phone testing, run `pnpm dev --host 0.0.0.0` on a trusted network and open the printed **Network** URL on the computer before displaying the QR. Relay encodes the current origin, so a QR generated on localhost would point the phone back to itself. Use MPINs for LAN testing.

## Try an exchange

1. Create an account, publish a portfolio and open **Your QR code**. The public address is `/p/<handle>`. The QR points to `/q/<id>` and survives username changes. Previous handles remain reserved and resolve to the current page.
2. Scan in a separate browser. Opening the page creates no connection. Confirm sharing as a guest, then claim the account with an MPIN to access it on another device.
3. Check both dashboards. The portfolio owner receives the submitted card. The visitor gets the owner's public profile. Private details are shared only in the authorized direction.
4. Scan again. **Already connected** replaces the original form. **Share more details** offers only missing fields, prefilled when available and unchecked. Adding fields preserves the original connection time.
5. Edit the published name, role or company and watch the other dashboard update. Under **Edit portfolio → Contact updates**, phone and LinkedIn changes reach only recipients who received those fields. Clearing a field removes it from live cards. Values entered for a single share stay specific to that recipient.

Unpublishing blocks new shares and removes the public profile from existing cards. Previously shared details and applicable private updates remain. Removing a contact stops updates for that entry until a new share. Search and CSV export cover loaded rows only, in batches of 100 up to 2,000. Downloaded files stay unchanged.

## Test the built app

Install Microsoft Edge. With the dev backend configured, start the preview and open [localhost:4173](http://localhost:4173).

```sh
pnpm build
pnpm start --port 4173 --strictPort
```

In a separate terminal run `pnpm test`. Playwright uses isolated Edge contexts, decodes a QR and exercises passkeys with a virtual authenticator. `TEST_URL` overrides the preview address. Set both `ADMIN_ALIAS` and `ADMIN_PIN` privately to include moderation checks.

**Passkey origins** are selected in [convex/passkeys.js](convex/passkeys.js). Only the configured Relay dev deployment uses `http://localhost:4173`. Other deployments default to `https://connectrelay.netlify.app`. Adjust the mapping for a new backend or hostname before testing WebAuthn.

The suite creates two accounts. Copy the printed `test-…` identifier, including the prefix. After the run, remove only that fixture on the same dev deployment. In the Convex dashboard, select the dev deployment, open `relay:clearFixture` and run it with `{"id":"test-1700000000000"}` after replacing the example ID.

## Code map

| File                                     | Responsibility                                                                |
| ---------------------------------------- | ----------------------------------------------------------------------------- |
| [main.jsx](main.jsx)                     | Routing, Convex subscriptions, portfolio, sharing, dashboard, QR and admin UI |
| [style.css](style.css)                   | Layout, typography, responsive styles and overlays                            |
| [linkedin.js](linkedin.js)               | LinkedIn input normalization                                                  |
| [convex/schema.js](convex/schema.js)     | Document shapes and indexes                                                   |
| [convex/relay.js](convex/relay.js)       | Accounts, sessions, publishing, share permissions, inbox and moderation       |
| [convex/passkeys.js](convex/passkeys.js) | Server-side WebAuthn operations                                               |
| [test.mjs](test.mjs)                     | End-to-end browser scenarios                                                  |

## Access and moderation

Members can add a passkey under **Account**. Changing the MPIN invalidates previous sessions. Five incorrect attempts trigger an account limit within a 15-minute window. Losing both sign-in methods leaves no self-service recovery.

[/admin](https://connectrelay.netlify.app/admin) requires a separate administrator provisioned through the internal `relay:provision` mutation. Its alias is a login identifier, not a mailbox. Admin sessions are tab-scoped. The directory supports suspending and restoring published portfolios without exposing inboxes or member emails.

Before using real contact data, address email verification, stronger authentication, abuse prevention, retention and security review.

## Release

[netlify.toml](netlify.toml) configures the build, security headers and SPA fallback for direct portfolio and QR links. Netlify needs `CONVEX_DEPLOY_KEY` as a production build secret. Convex injects the public backend URL into Vite. Never place secrets in `VITE_*` variables.

For a manual release, verify the authenticated Convex project and linked Netlify site first. Run the second command only after the first succeeds and builds `dist/` against production.

```sh
pnpm exec convex deploy --cmd "pnpm build" --cmd-url-env-var-name VITE_CONVEX_URL
netlify deploy --prod --dir dist --no-build
```
