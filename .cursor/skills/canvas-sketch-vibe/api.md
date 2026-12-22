# Sketch API reference

Base URL in dev: `http://localhost:5173/api` (Express hosts the UI; all `/api` resources are React Router loaders/actions on one origin). Hosted auth (`/login`, `/auth/github`, `/logout`) is on the same origin, not under `/api`. Unknown `/api/*` paths return JSON 404, never HTML.

All request/response bodies use `SketchDocument` or input types from `@shared/sketch`. Validation runs server-side via Zod parsers in `shared/sketch/schemas.ts`. Route modules: `src/routes/api.sketches*.ts`.

## Endpoints

| Method | Path | Body | Response |
|--------|------|------|----------|
| GET | `/api/sketches` | — | `SketchDocument[]` |
| GET | `/api/sketches/:id` | — | `SketchDocument` or 404 |
| POST | `/api/sketches` | `CreateSketchInput` | 201 `SketchDocument` |
| PUT | `/api/sketches/:id` | `UpdateSketchInput` | `SketchDocument` |
| POST | `/api/sketches/:id/duplicate` | `{ name }` | 201 `SketchDocument` |
| POST | `/api/sketches/:id/rename` | `{ name }` | `SketchDocument` |
| DELETE | `/api/sketches/:id` | — | 204 |
| POST | `/api/sketches/:id/assets` | multipart `file` | 201 `SketchAssetUploadResult` |
| GET | `/api/sketches/:id/assets/:filename` | — | image bytes |
| DELETE | `/api/sketches/:id/assets/:filename` | — | 204 |
| POST | `/api/sketches/:id/assets/from-library/:libraryId` | — | 201 `SketchAssetUploadResult` |

## Input shapes (summary)

**CreateSketchInput**
- `name` (required), `description`, `type`, optional `editorMode`, `script`, partial `params`

**UpdateSketchInput**
- Full sketch fields: `name`, `description`, `type`, `editorMode`, `script`, complete `params`

**RenameSketchInput / DuplicateSketchInput**
- `{ name: string }`

## Client usage

```typescript
import { fetchSketches, createSketch, updateSketch } from '@/api/sketch-api';
// re-exports @features/sketches/api/sketchClient
```

The UI loads sketches in route `loader`s and saves via route `action`s (`src/routes/`, `getLoadContext`). `/api/sketches` is a React Router resource route (CRUD + uploads). Hooks: `useSketchDraft`, `useSketchActions` in `src/features/sketches/hooks/`.

## Error handling

- 400: validation error with `{ message: string }`
- 404: sketch not found
- Client `http.ts` throws on non-OK responses

## When changing the API

1. Update Zod schemas in `shared/sketch/schemas.ts`
2. Update `server/services/sketch-service.ts` + routes if needed
3. Update `sketch-client.ts`
4. Update this file
5. Run `npm run typecheck`

Future endpoints (image upload, export PNG) should follow the same pattern: shared schema → service → route → client.

For new pages, external services, and provider-based APIs, see `.cursor/skills/add-route-page-api/SKILL.md`.

## Rolls API

Resource routes (React Router loaders, session + the existing origin check, no HTML shell). Types in `@shared/rolls/feed`. The page loaders call the same `rollFeed` service directly.

| Method | Path | Body | Response |
|--------|------|------|----------|
| GET | `/rolls` | — | Recency feed. `recipe`, `engine`, `q`, `cursor`, `limit` filter it. |
| GET | `/rolls/starred` | — | Starred feed on its own route, with the same query filters. Old `/rolls?view=starred` URLs 302 here with the other params kept. |
| GET | `/rolls/:rollId` | — | One stored roll, or a page 404 |
| GET | `/api/rolls` | — | `{ rolls, nextCursor, starred, recipe, engine, q }`. `starred=true` lists only starred rolls. |
| GET | `/api/rolls/:rollId` | — | `{ roll }` or JSON 404 |
| POST | `/api/rolls/:rollId/star` | `{ starred: boolean }` | `{ roll }` |
| GET | `/api/rolls/:rollId/thread` | — | `{ rootId, ancestors, roll, children }`. Children are newest-first. Each node has `summary`. 404 if the roll is missing |
| POST | `/api/rolls/:rollId/reroll` | `{ engine?: "same" \| "current" }` | 201 `{ roll }`. Child of that roll, new seed. `current` pins the child to this engine (2.0.0) and appends a linear revision when the pin differs. The parent row stays as it was |
| POST | `/api/rolls/:rollId/share` | `{ includeRecipe?: boolean }` | `{ share }`. Publishes or updates the unlisted link; republishing keeps the slug. Does not rewrite the roll |
| DELETE | `/api/rolls/:rollId/share` | — | `{ revoked: true }`, or 404 if not published. The old `/s/<slug>` now 404s |
| GET | `/api/rolls/:rollId.png` | — | Display PNG (`Content-Disposition: inline`). `width` (64–4096, shared `parseExportPixelWidth`) re-renders on the roll's pinned engine via `exportRoll`. Print: `size` (preset or custom `WxH`), `units` (`in`/`mm`), `orientation` (`portrait`/`landscape`), `dpi`, `bleed`, `crop`. `?download=1` → attachment with deterministic `traingles-…` filename. `metadata=0\|1` (default on for downloads). |
| GET | `/api/rolls/:rollId.svg` | — | SVG re-render through the same `exportRoll` path. Same width/print/`download`/`metadata` rules; `plot=1` for color-separated plotter SVG |
| GET | `/api/rolls/:rollId.webp` / `.jpg` | — | Rasterized from PNG via sharp (quality default 90; JPG flattens on canvas background). Defaults to attachment |
| GET | `/api/rolls/:rollId.json` | — | Recipe sidecar JSON (`{ recipe, seed, engineVersion, rollId, exportedAt }`), always attachment |
| POST | `/api/lab/export` | Lab preview body (`recipe`, `seed`, `engineVersion`, format/scale/print options) | In-memory export without creating a roll. Used by Lab Export Sheet and Cmd/Ctrl+S |
| POST | `/api/lab/normalize-image` | multipart photo (`file`, optional `maxBytes` / `maxEdge`) | Desktop HEIC fallback for Lab/sketch: returns `{ uri, width, height, … }` PNG data URI within recipe or sketch limits (raw upload up to 15 MB) |
| GET | `/api/recipes` | — | `{ recipes }` for the filter control |

Filenames follow `shared/rolls/export.ts` (`buildRollDownloadName`). Express `isReactRouterApi` must allow `/api/lab/export`, `/api/lab/normalize-image`, `/api/generation/*`, `/api/sketches/*`, and the roll extensions or they 404 before React Router. A missing pinned engine returns JSON 409 and leaves the width-less PNG download working. `/api` paths that are not a resource route stay JSON 404.

## Saved designs API

Named palettes (`kind: "palette"` only in v1). Types in `@shared/saved-designs`. Lab Save/Apply uses these JSON routes; `/saved-designs` pages call the same service via loaders/actions. Do not call this library Presets.

| Method | Path | Body | Response |
|--------|------|------|----------|
| GET | `/api/saved-designs` | optional `?kind=palette` | `{ designs: PaletteSummary[] }` |
| POST | `/api/saved-designs` | `{ kind?: "palette", name, colors }` | 201 create `{ design, created, propagated }`; 409 if the name exists (never overwrites) |
| GET | `/api/saved-designs/:id` | — | `{ design }` or JSON 404 |
| PATCH | `/api/saved-designs/:id` | `{ name? and/or colors? }` | `{ design, propagated }`. Colors are the explicit overwrite path and propagate to live links |
| DELETE | `/api/saved-designs/:id` | — | 204 |
| POST | `/api/saved-designs/:id/apply` | `{ recipe, layerIndex?=0, mode?="copy"\|"link" }` | `{ apply }` |

Library pages: `/saved-designs` (list/rename/delete) and `/saved-designs/:id` (swatches + rename/delete). Missing ids use the same clear 404 pattern as collections.

## Public share pages

`/s/<slug>` and `/s/<slug>/image.png` are GET/HEAD-only and skip the GitHub gate. They are signed-out surfaces besides PWA assets, `/healthz`, `/o/:slug`, and `/go/:publicationId`; `/lab`, `/api`, and `/mcp` stay gated. The page shows the stored PNG and OG tags. Seed and recipe JSON appear only when `includeRecipe` was set at publish. Revoking deletes the row, so both routes 404. Types and parsers: `@shared/rolls/shares`.

## Public landing pages (PAT-231)

`/o/<slug>` and `/o/<slug>/image.png` are GET/HEAD-only marketing pages outside `_app` (no `RollsShell`). Auth gate allows them without a login redirect; the session cookie still runs so a signed-in owner can preview drafts. Signed-out visitors only see variants with `landingPublished` on an `active`/`completed` campaign. Draft/unknown slugs 404 with a calm message (never a teaser, never `/login`). Live landings are indexable; drafts are `noindex`. Types: `@shared/studio/landings`. CTA prefers `/go/:publicationId` when a live publication is linked.

## Studio storefront redirect (PAT-230)

Public click-out for a live publication. Express mounts it after `openAppStore()` and before the GitHub gate (same pattern as `/hooks/sentry`). Landing/share CTAs should point here, not at the storefront URL directly.

| Method | Path | Auth | Response |
|--------|------|------|----------|
| GET | `/go/:publicationId` | public | `302` to `publications.url` when the row is `live` and the URL is `http`/`https`. Appends `utm_source` / `utm_campaign` / `utm_content` (from the hop query, defaulting `utm_source=traingles`) and the publication `referral_tag` without dropping existing destination query params or overwriting keys. Increments first-party `publications.clicks`. Captures `storefront_click_out` via `posthog-node` (fire-and-forget) with shared Studio funnel props + `destination_host` (hostname only). Uses the PostHog `distinct_id` cookie when present, else `publication:<id>`. `404` when missing, not live, or the URL is missing/non-http(s) — never open-redirects. |

Shared funnel property builders live in `shared/posthog/funnel.ts`. Destination tag helper: `appendStorefrontTrackingParams` in `shared/studio/landings.ts`. Server capture helper: `server/posthog.ts`. `order_logged` fires from `PublicationsApi.create` / `update` when `orders` first becomes > 0 or increases.

## Generation API

Resource routes under `/api/generation` (React Router loaders/actions; Express forwards these paths and JSON-404s anything else). Types in `@shared/generation`. Route modules: `src/routes/api.generation.*.ts`.

| Method | Path | Body | Response |
|--------|------|------|----------|
| GET | `/api/generation/models` | — | `{ models[], providers[] }` — catalog + configured flags |
| GET | `/api/generation/credits` | — | `GenerationCreditsResponse` — HF monthly credits (needs `billing.read` on token) |
| POST | `/api/generation/images` | `{ prompt, modelId? }` | 201 `{ image: { data, mimeType, width, height }, meta }` |
| GET | `/api/generation/library` | — | `{ items: PromptLibraryItem[] }` |
| PATCH | `/api/generation/library/:id` | `{ name?, starred? }` | `PromptLibraryItem` |
| DELETE | `/api/generation/library/:id` | — | 204 |
| GET | `/api/generation/library/assets/:filename` | — | image bytes |
| POST | `/api/sketches/:id/assets/from-library/:libraryId` | — | 201 `SketchAssetUploadResult` (sketch resource route) |

- `image.data` is base64; client converts to blob URL for preview/download.
- Server proxies Hugging Face via `HF_TOKEN` (see `.env.example`).
- **HF_TOKEN permissions:** `inference.serverless.write` (generate) + `billing.read` (credits). Token-minting steps are kept privately, not in this repo.
- Provider errors map to 400/502/503/504 with `{ message }`.

Client: `src/features/generation/api/generation-client.ts`, hooks in `use-generation.ts`. Workspace: `/prompts` (`/generate` redirects). Generated images auto-save under `prompts/` on disk. Names and filenames use hyphenated slugs.

## Hosted auth (GitHub OAuth)

Off locally unless GitHub env vars are set. Production requires them (`docs/plans/deployment.md`). `/healthz`, `/sentry-config`, `/hooks/sentry`, `/go/:publicationId`, `/o/:slug`, `/s/:slug`, and `/mcp` are not gated. Staging-only `/debug-sentry` uses `SENTRY_PROBE_TOKEN`, not the GitHub session.

Auth UI routes live under the React Router `_auth` layout (`src/routes/login.tsx`, `auth.github.tsx`, `auth.github.callback.tsx`, `logout.tsx`). Express keeps the session cookie, rate limit, require-auth catch-all, and GET `/auth/github` misdirect handling.

| Method | Path | Body | Response |
|--------|------|------|----------|
| GET | `/login` | — | React login page (honeypot + **Sign in with GitHub**) |
| GET | `/auth/github` | — | Express: 303 `/login`. If GitHub sent `code`/`state` here, 303 `/auth/github/callback?…` |
| POST | `/auth/github` | `next` | Route action: 200 React redirect page + `Refresh` to GitHub authorize (PKCE + `state`; attempt stored in SQLite, cookie holds the opaque id). 403 on honeypot or origin-guard failure |
| GET | `/auth/github/callback` | `code`, `state` | Route loader: 303 to `next`, or 403 if the GitHub user id is not allowlisted |
| POST | `/logout` | — | Route action: 303 `/login`; deletes this session. GET is 405 |
| POST | `/logout-everywhere` | — | Route action: 303 `/login`; deletes every session for the owner. GET is 405 |

Unauthenticated pages redirect to `/login?next=…`. Unauthenticated `/api/*` returns `401 {"error":"Sign in required","login":"/login"}`.

Browser mutations (non-GET/HEAD/OPTIONS, including route actions and `/api` writes) are origin-checked: `Sec-Fetch-Site: cross-site` is rejected, and `Origin` (fallback `Referer`) must match **this deploy’s** canonical origin (`https://traingles.com`, `https://staging.traingles.com`, or local loopback). Staging is not trusted on production and vice versa. `POST /mcp`, `/healthz`, and `/hooks/sentry` are exempt. OAuth `redirect_uri` comes from `APP_ORIGIN` / Fly app name, never the `Host` header.

## Sentry (hosted)

| Method | Path | Auth | Response |
|--------|------|------|----------|
| GET | `/sentry-config` | public | `{ dsn, environment, release }`. `dsn` is `null` when `SENTRY_DSN` is unset. |
| GET | `/debug-sentry` | `Authorization: Bearer <SENTRY_PROBE_TOKEN>` | Only when `FLY_APP_NAME` is `canvas-sketch-vibe-staging` (or explicit `SENTRY_ENVIRONMENT=staging` off Fly). `200 { ok, flushed, environment, release }` or `401`. Everywhere else (local, production, unknown apps): `404`. |
| POST | `/hooks/sentry` | `Sentry-Hook-Signature` HMAC-SHA256 over the raw body with `SENTRY_WEBHOOK_SECRET`; public and stateless | `200 { ok, relayed }` (or `deduped: true` when a second delivery for the same Sentry issue id is suppressed), `401` bad/missing signature, `503` when the webhook secret or `SLACK_ALERTS_WEBHOOK_URL` is unset. Relays `issue`/`created` and `event_alert` to Slack once per issue id (10-minute in-memory TTL); other resources are a no-op `200`. |

Ops: [`docs/ops-sentry.md`](../../../docs/ops-sentry.md).
