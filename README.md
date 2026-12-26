# Beyond 88 Webring

The Beyond 88 Webring is a retro-styled Astro site for discovering and
navigating personal websites. The existing pages, artwork, widget, forms,
navigation, and database-backed membership workflow are kept intact.

## Local development

Requirements: Node.js 20+ and npm.

```sh
npm install
npm run dev
```

The local site is served at the URL Astro prints, normally
`http://localhost:4321`.

The production build is:

```sh
npm run build
```

This is an Astro **server** project using `@astrojs/cloudflare`, not a purely
static Astro export. The build produces the Cloudflare worker output in
`dist/`. There is currently no `check` or test script in `package.json`.

## Cloudflare Pages deployment

Create a Pages project named `beyond88-webring` connected to this repository.
Use these build settings:

- Build command: `npm run build`
- Build output directory: `dist`
- Production branch: `main`
- Production domain: `webring.beyond88.net`

The project uses Cloudflare Pages Functions/Worker output because it has
server-side API routes. Do not switch it to a static-only build: the join form,
mailing list, member data endpoint, widget asset endpoints, and admin review
route need the server runtime.

Production deploys are expected to come from the connected GitHub `main` branch.
Cloudflare Pages is the deployment host for this repository.

### D1 database

The app already uses D1. Bind the existing database `beyond88-db` to the
production Pages project under the name `DB`. Do not create a replacement
database unless the existing database is unavailable.

The SQL migrations are in `db/`. The application also calls `ensureSchema()` at
runtime so an existing database can be brought up to date safely. For a fresh
database, apply:

```sh
npx wrangler d1 migrations apply beyond88-db --remote
```

The checked-in `wrangler.jsonc` records the non-secret Pages output and D1
binding. It intentionally contains no API tokens, admin credentials, or other
secrets.

### Environment variables and secrets

Configure these in the Cloudflare Pages project. Never put their values in
source code or client-side JavaScript:

| Name | Type | Purpose |
| --- | --- | --- |
| `DB` | D1 binding | Membership submissions and mailing-list storage |
| `ADMIN_TOKEN` | Secret | Protects the private submission desk |
| `GITHUB_TOKEN` | Secret | Lets approved submissions publish member YAML |
| `GITHUB_REPOSITORY` | Variable | `WesTIChU/beyond88-webring` |
| `GITHUB_BRANCH` | Variable | `main` |

The Cloudflare adapter may mention a `SESSION` KV binding during builds. The
site does not use Astro sessions. If the deployed adapter requires that
binding, create a dedicated KV namespace and bind it as `SESSION`; do not
reuse an unrelated namespace.

## Membership submissions and approvals

Visitors submit a site at `/join/`. The API validates the fields, ignores the
honeypot, and stores the submission as `pending` in D1. An applicant email is
optional, remains private while the application is pending, is never returned
by any public or admin API response, and is cleared when the application is
approved or rejected.

The private review page is `/admin/submissions`. Enter the `ADMIN_TOKEN` in
the page; the browser sends it in the `x-admin-token` header. Approving a
submission writes a YAML member file to the configured GitHub repository and
marks the D1 record approved. Rejecting it marks the record rejected.

## Widget usage

Add this to a member site:

```html
<script src="https://webring.beyond88.net/widget.js?style=delorean"></script>
```

Available styles are `delorean`, `b88`, `beyond88`, and `custom`. Custom mode
does not inject markup; it dispatches `beyond88:ready` with `previous`,
`random`, and `next` URLs so the host site can render its own HTML and CSS.

The widget is served at:

`https://webring.beyond88.net/widget.js`

## Routes and data

The project includes the existing home, member directory, join, widgets,
about, contact, terms, privacy, sitemap, robots, admin, API, and widget asset
routes. Public member data is available at `/data/all.json`; it contains only
approved site names, URLs, and descriptions.

## DNS

Attach `webring.beyond88.net` as a custom domain in Cloudflare Pages. If the
DNS zone is not already managed by the same Cloudflare account, add the
Cloudflare-provided CNAME record for the Pages project at the DNS provider.
Do not commit DNS records or Cloudflare tokens.
