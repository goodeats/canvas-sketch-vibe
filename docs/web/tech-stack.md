# Tech stack

Canvas Sketch Vibe is one web app plus a shared engine. The browser renders the
editor and the library, the Express server owns auth, storage, uploads, and MCP,
and a workspace package turns a recipe into a scene and an image. The hosted
build runs on two domains: [traingles.com](https://traingles.com) for production
and [staging.traingles.com](https://staging.traingles.com) for staging.

Read this page when you want the shape of the system, where a request goes, and
which files to open first. It is an overview, not an operator runbook.

## The short version

| Layer | What it is |
| ----- | ---------- |
| App shell | React 19, React Router v7 in framework mode, Vite, TypeScript, Tailwind |
| Server | Express 5 on Node 24 or newer |
| Engine | `@canvas-sketch-vibe/triangle-core`, a workspace package |
| Agent surface | `@canvas-sketch-vibe/triangle-mcp`, official MCP TypeScript SDK v2 |
| Data | SQLite through `better-sqlite3` and Drizzle |
| Hosting | Fly, one machine per app, volume at `/data` |
| Watching | Sentry for errors, a signed webhook that posts alerts to Slack |

Routes are real paths in `app/routes.ts`. There is no query-string view
switch: a page is a route module, and an unknown path is a real HTTP 404.

## How a request flows

A signed-in page load and a Lab save share the first four steps.

1. **TLS and Fly.** The browser talks HTTPS to `traingles.com` or
   `staging.traingles.com`. Each app runs one Fly machine in `iad`, mounts its
   volume at `/data`, and is health-checked on `/healthz`.
2. **Public Express paths come first.** Express answers `/healthz` with
   `{ ok, commit }`, serves the Sentry public config routes through
   `mountSentryPublicRoutes`, accepts the signed Sentry webhook at
   `POST /hooks/sentry`, and mounts MCP at `POST /mcp`. Those run before the
   browser session gate so health checks, Sentry, and agents never need a
   GitHub session.
3. **Gates.** The origin guard checks cross-origin writes. Then the GitHub
   allowlist session gate runs, so an unauthenticated browser is sent to sign in.
4. **React Router renders.** The server loader runs with the context from
   `getLoadContext` in `server/index.ts`: the sketch service, image generation,
   the roll feed, and artworks. `AppPanels` supplies the shared chrome, tabs,
   and panels.
5. **A save.** Lab posts a recipe and seed to `/api/rolls`, a React Router
   resource route. `triangle-core` generates the scene and PNG, and the SQLite
   store writes the image plus `rolls.scene_json` with the roll's pinned
   `engineVersion`.
6. **The response.** React Router revalidates the loader, and the feed shows the
   new roll. The PNG and SVG endpoints read the stored image and scene.

`/api/rolls` and `/api/recipes` are React Router resource routes. Express
forwards those prefixes and returns a JSON 404 for every other `/api/*` path.
`/login`, `/auth/github`, and `/logout` are still Express-owned until the React
Router `_auth` layout takes them over.

## The full-stack map

### Web app and routing

The process entry is `server/index.ts`; its first import is `server/instrument.ts`
so Sentry loads before Express. `createApp` in `server/app.ts` mounts health,
Sentry, MCP, the origin guard, the GitHub gate, then `/api` and the React Router
handler.

- Routes: `app/routes.ts`
- Signed-in layout: `src/routes/_app.tsx`
- Auth layout: `src/routes/_auth.tsx` (empty for now)
- Root route and error boundary: `src/routes/root.tsx`
- Shared chrome: `src/components/layout/app-panels.tsx`

Signed-in pages sit under the pathless `_app` layout. Authenticated `/` redirects
to `/rolls`.

### The engine

`@canvas-sketch-vibe/triangle-core` takes recipe JSON in and returns scene JSON
plus SVG or PNG. It is headless: no React, no three.js, no browser APIs. The CLI,
the MCP server, the web routes, and the tests all call the same package.

The current engine is **2.5.0**. Every roll stores the exact engine version that
made it. Historical engines stay frozen, and `pr-guard` rejects edits to frozen
engines or existing goldens. When output must change, add a new engine version
instead of editing an old one.

- Engine registry: `packages/triangle-core/src/engines.ts`
- Browser-safe version list: `packages/triangle-core/src/engine-info.ts`
- Current version and schema version: `packages/triangle-core/src/version.ts`
- Store and migrations: `packages/triangle-core/src/store/recipe-store.ts`

`RELEASED_ENGINE_VERSIONS` in `engine-info.ts` must match `releasedEngines` in
`engines.ts`; `test/engine-info.test.ts` fails when they drift.

### MCP and stateless auth

`packages/triangle-mcp` speaks MCP through the official TypeScript SDK v2. Local
stdio runs with `npm run mcp`. Hosted requests use `createHttpHandler` in
`packages/triangle-mcp/src/http.ts`, which is stateless Streamable HTTP: a fresh
`createServer()` handles each request.

`server/mcp-route.ts` mounts `POST /mcp` in front of the browser auth gate. It
checks the origin before reading a body, compares a static Bearer token with
timing-safe digests, and returns 405 for other methods. If no token is
configured, `/mcp` fails closed with 503 while the rest of the app keeps running.
See [MCP server](/docs/mcp) for the client side.

### Data and migrations

The store is one SQLite file: `data/art.sqlite` by default, overridable when the
process starts. `openStore()` in `packages/triangle-core/src/store/recipe-store.ts`
copies an existing file to a timestamped `.bak-*` backup, turns foreign keys on,
sets `busy_timeout` to 5000 for Litestream checkpoints, and applies pending
Drizzle migrations from `packages/triangle-core/migrations/`.

`0005_roll-scene-json.sql` adds `rolls.scene_json` so a roll can be re-rendered
or used as a base. List and CLI row queries leave that column out so JSON lines
stay small.

On Fly, `fly.toml` mounts the volume at `/data`. `scripts/start-fly.sh` wraps the
server with Litestream when an object-storage bucket is configured. There is no
`release_command` in `fly.toml`: migrations run inside `openStore()` when the
process starts.

### Hosting, CI, and the agent-build loop

Staging deploys from `dev` to `staging.traingles.com`; production deploys from
`main` to `traingles.com`. Both live in `.github/workflows/deploy.yml`, which
smoke-checks only those two hosts.

Four checks are required on `dev`: `verify + build`, `branch flow`, `pr-guard`,
and `GitGuardian Security Checks`. `verify + build` runs `npm run verify` and
then `npm run build` from `.github/workflows/ci.yml`. `npm run verify` is
structure checks, lint, typecheck, unit tests, core tests, and MCP tests.

Agent-build is a capped OpenCode loop. A GitHub issue labelled `agent-build`
starts `.github/workflows/agent-build.yml`, which works on a branch such as
`agent/<ticket>` cut from `dev` and opens a pull request with the `automerge`
label. The loop is capped and the PR still has to pass the required checks.

### Sentry and Slack alerts

The app uses `@sentry/node` on the server and `@sentry/react` in the browser.
`initSentry` in `server/sentry.ts` runs only when a DSN is set; without one it is
a no-op. Browser init is in `app/entry.client.tsx`. Events and breadcrumbs are
scrubbed in `shared/sentry/scrub.ts` before they leave the process.

`POST /hooks/sentry` in `server/routes/sentry-hook-routes.ts` is mounted before
auth and before `express.json()` so it can verify the raw signed body. It relays
new issue and event alerts to a Slack incoming webhook. An unconfigured webhook
returns 503 and a bad signature returns 401. If Slack itself fails, the error is
logged and the webhook response is unchanged.

## Improve next

These are real gaps in the code today, not a roadmap.

- **MCP auth is a static Bearer token.** Full OAuth 2.1 with RFC 9728 is tracked
  in [PAT-82](https://linear.app/patndev/issue/PAT-82).
- **Migrations are not a Fly release step.** `fly.toml` has no
  `release_command`, so `openStore()` migrates when the process starts rather
  than before traffic reaches the new machine.
- **No coverage gate.** `@vitest/coverage-v8` is a devDependency, but
  `npm run verify` does not fail on low coverage.
- **Auth is split.** Login, the GitHub callback, and logout are Express-owned,
  and the React Router `_auth` layout is empty. That move is part of PAT-109.
- **Lab field controls are a stub.** Engine 2.5.0 supports seeded fields, but Lab
  has no panel for them yet. See [Fields (stub)](/docs/lab/fields).
- **Studio is partial.** `/dashboard` has the Artworks catalog, but collections,
  offers, publications, and dashboard metrics are still to come.
- **The 768–1023px range has one way in.** In `AppPanels`, `belowLg` is
  `max-width: 1023px` and `belowMd` is `max-width: 767px`. Between those widths
  the panels are overlays and the phone tab bar is hidden, so only the hamburger
  opens navigation.

## Related

- [Docs](/docs) — start here.
- [Getting started](/docs/getting-started) — use the app first.
- [MCP server](/docs/mcp) — the agent surface.
- [Engine pins](/docs/lab/engines) — why rolls keep their engine version.
- [Glossary](/docs/glossary) — recipe, roll, revision, and pin.
