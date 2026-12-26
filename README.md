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
| `GITHUB_TOKEN` | Secret | Lets approved submissions publish member YAML |
| `GITHUB_WEBHOOK_SECRET` | Secret | Verifies GitHub pull-request status webhooks |
| `GITHUB_REPOSITORY` | Variable | `WesTIChU/beyond88-webring` |
| `GITHUB_BRANCH` | Variable | `main` |

The Cloudflare adapter may mention a `SESSION` KV binding during builds. The
site does not use Astro sessions. If the deployed adapter requires that
binding, create a dedicated KV namespace and bind it as `SESSION`; do not
reuse an unrelated namespace.

## Membership submissions and approvals

Visitors submit a site at `/join/`. The API validates the fields, ignores the
honeypot, stores the submission as `pending` in private D1, and opens a GitHub
pull request from a branch named `submissions/<safe-slug>-<id>`. The branch
contains only `directory/<safe-slug>.yaml` with `name`, `url`, and
`description`. Applicant email is optional, remains private in D1, is never
written to GitHub or returned by an API, and is cleared when the pull request
is merged or closed.

GitHub is the approval system. Maintainers must check the site before merging
the pull request. A merged pull request marks the D1 submission approved; a
closed unmerged pull request marks it rejected. A signed GitHub
`pull_request` webhook updates those statuses. Only approved D1 submissions
whose member YAML has been merged into `directory/` are used for navigation
and public member data.

The approved-member order is shuffled deterministically once per London
calendar day. Every endpoint and widget receives the same circular order, which
changes at midnight in the `Europe/London` timezone and therefore follows GMT
and BST automatically. Random navigation remains independent of that daily
order.

The separate `beyond88-webring-verifier` Worker runs hourly. It fetches every
approved member site, follows HTTP redirects, and checks for the standard
Beyond 88 widget script. A failed check is retained in D1 without immediate
removal; members have a 14-day grace period from their last successful check.
After the grace period, the member becomes inactive and the verifier opens a
GitHub removal pull request. It never deletes a member YAML directly.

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
