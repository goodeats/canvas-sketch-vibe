# Architecture reference

## Feature layout

```
src/features/
├── editor/          # SketchEditor, form fields, type selection
├── generation/      # Text-to-image prompt page, generation client/hooks
├── lab/             # /lab editor shell, draft helpers, stage, flipbook
│   └── controls/    # Focused inspector groups (layout, size, palette, …); LabControls stays a thin shell
├── preview/         # Canvas views, Three.js runtime, script evaluation
│   ├── components/  # FocusCanvasView, SketchBoardView, SketchCanvas
│   ├── hooks/       # usePreviewMode
│   ├── model/       # resolveSketch
│   └── runtime/     # triangleScene, triangleGeneration, evaluateSketchScript
└── sketches/        # List, draft state, CRUD hooks, HTTP client
```

Client routing is React Router v7 framework mode. Explicit `app/routes.ts` lists the tree with `route()`, `layout()`, `index()`, and `prefix()` from `@react-router/dev/routes` (not flatRoutes). Pathless layouts: `_app` (signed-in pages) and `_auth` (`/login`, `/auth/github` action, `/auth/github/callback`, `/logout`). `app/root.tsx` is the HTML document; modules under `src/routes/` load data in server `loader`s and save via `action`s (`getLoadContext` via `server/load-context.ts` passes studio services including `artworks`, `collections`, `offers`, `publications`, `campaigns`, `landings`, `savedDesigns`, `sketchAssetService`, plus optional `auth`). Workspace routes pass explicit mode plus loader data into feature workspaces — `SketchWorkspace` (`list` | `new` | `edit`), `PromptWorkspace` / `TemplateWorkspace` (`list` | `detail`) — and do not sniff the pathname. URLs are real paths (`/sketches/:sketchId`). Authenticated `/` is the Home dashboard (counts + links; PAT-217); Studio stays at `/dashboard`. Unknown paths throw a real HTTP 404 (splat + ErrorBoundary). Express owns the session cookie + require-auth gate, GET `/auth/github` misdirect/login redirects, `/healthz`, `/sentry-config`, `/debug-sentry`, `/mcp`, and the JSON 404 for unknown `/api/*`. Public share pages at `/s/:slug` and landing pages at `/o/:slug` (plus each prefix's `/image.png`) are React Router routes outside `_app` that the GitHub gate lets through for GET/HEAD only. All `/api/*` resources (rolls, recipes, saved-designs, lab export, generation, sketches) are React Router resource routes; Express forwards those prefixes. Vite combined-server skips Express-owned paths so middleware does not swallow them.

## Sketch document model

Defined in `shared/sketch/types.ts` and validated by Zod in `shared/sketch/schemas.ts`.

- `SketchDocument`: id, name, description, type, editorMode, script, params, timestamps
- `SketchType`: key in `sketchTypes` (`triangleField`, `layeredTriangleField`, etc.)
- `SketchParams`: triangle count, sizes, colors, placement, lighting, fog
- `SketchEditorMode`: `form` | `script`

Script mode (`evaluate-sketch-script.ts`):
- Runs user script via `new Function('defaults', 'helpers', script)`
- Helpers: `random`, `pick`, `radians`, `range`
- Returns `{ type?, params?, triangles? }` merged into preview

## Preview pipeline

1. `resolveSketch(sketch)` — script merge
2. `mountSketch(container, sketch)` — creates WebGL renderer, orthographic camera, lights
3. Triangles from `result.triangles` or generated via `buildGeneratedTriangle` + placement mode
4. Layered types enable fog and depth-scaled sizes

## Server

- `server/index.ts` — process entry: first import is `server/instrument.ts` (Sentry); loads `.env`; in development mounts Vite middleware (skipping Express-owned paths) + the React Router handler; in production serves `build/client` then the handler; `getLoadContext` passes `sketchService` / `imageGenerationService` into route loaders/actions; SIGINT/SIGTERM close Vite (dev), the MCP handler, then the HTTP server
- `server/instrument.ts` — `Sentry.init` when `SENTRY_DSN` is set; no-op otherwise. Also loaded via `node --import` on Fly.
- `app/entry.client.tsx` — `initBrowserSentry()` then `hydrateRoot` (not `createRoot`)
- `app/entry.server.tsx` — SSR `handleRequest` + `handleError` captures loader/render exceptions
- `server/app.ts` — `createApp`: `GET /healthz` → `/sentry-config` and optional `/debug-sentry` → MCP → origin guard → optional Vite-before-auth → `openAppStore` (`server/persistence/`) → public `GET /go/:publicationId` → GitHub OAuth gate → `/api` forward/JSON-404 → `sketches/assets` → optional React Router handler. Tests call `createApp()` without the router.
- `server/posthog.ts` — `posthog-node` product-analytics capture (Studio funnel); no-ops without a project token; flushed on process shutdown alongside OTEL logs in `server/instrument.ts`
- `server/middleware/origin-guard.ts` — PAT-110: `Sec-Fetch-Site` + this deploy’s Origin/Referer (staging is not trusted on production); skips GET/HEAD/OPTIONS, `/mcp`, `/healthz`
- `server/middleware/auth-gate.ts` — owner-only GitHub OAuth, SQLite sessions + oauth_attempts, SameSite=Lax cookies, honeypot, rate limits; GET/HEAD `/s` early-skips (no session), GET/HEAD `/o` allowed after session for draft landing preview
- `server/auth/` — GitHub OAuth client, login/403 pages, canonical origins, env config
- `server/mcp-route.ts` — Streamable HTTP MCP (`POST /mcp`, Bearer `MCP_BEARER_TOKEN`) wrapping `packages/triangle-mcp`; streams the SDK body, exact Origin match, auth before parse
- `src/routes/api.sketches*.ts` — sketch CRUD + asset upload/from-library (React Router resource routes)
- `src/routes/api.generation.*.ts` — image generation catalog + proxy (React Router resource routes)
- `server/persistence/` — `AppStore` composes domain stores (`auth`, `artwork`, `publications`, `shares`, `savedDesigns`) over one SQLite file; `PublicationStore` owns publication persistence and `ArtworkStore` keeps the existing `store.artwork.*` publication delegates; further Studio selling splits (collections next) are in [`docs/plans/artwork-store-extraction.md`](../../../docs/plans/artwork-store-extraction.md)
- `server/services/` — business logic (`sketchService`, `imageGenerationService`, …)
- `server/generation/providers/` — external vendor adapters (Hugging Face, …)
- `server/repositories/` — filesystem I/O for sketches and assets

IDs normalize to kebab-case filenames: `triangle-field-v1.json`.

## Docker runtime (Fly)

`Dockerfile` builds deps → build + prod-deps → runtime (T-46). Runtime keeps pruned `node_modules` (plus `tsx`) in its own layer, then copies only what the process reads: `build/{client,server}`, `server/`, `shared/`, `packages/triangle-{core,mcp}` sources, core migrations + preset fixtures, `registry/r/`, sketch examples/seed assets, `scripts/start-fly.sh`, `litestream.yml`. In-app docs/guides are baked into the React Router build from `docs/web` and `docs/guides` (including guide PNGs) — they are not read from disk at runtime. `.dockerignore` excludes e2e/tests/plans so those edits do not bust `npm run build`.

## In-app docs

Allowlisted Markdown under `docs/web/` and `docs/guides/<guide>/README.md` renders on real `/docs/*` and `/guides/*` routes via `DocsView`. `IN_APP_DOC_FILES` (in `shared/docs/`) is the single content allowlist; `IN_APP_DOCS` builds the pages from `shared/docs/in-app-doc-markdown.json`, a snapshot generated from those files with `npm run sync:doc-markdown` (a unit test fails on drift), and the MCP server serves the same snapshot as `triangle://docs/<slug>` resources. `docs-nav.ts` is the section sidebar / prev-next manifest (path, title, section, order) and must stay in sync with the allowlist and `app/routes.ts`. `MarkdownDoc` stamps stable heading `id`s (via `remarkHeadingIds`) so sidebar and TOC `#` anchors scroll on the page. The section sidebar nests the active page's `h2`s as same-page `#` links. Desktop shows the section nav beside the article; wide screens also get a sticky on-page TOC (`h2`/`h3`); phones use a fixed "Docs menu" drawer for page-to-page nav (not a nested Radix Sheet — AppPanels already owns chrome Sheets) plus a collapsible "On this page" menu at the top of the article. Article footers link previous/next pages from flat `DOCS_NAV` order. `/docs/tech-stack` is the cold-start map of the stack, service/setting **names** (never secret values), and the agent-build loop (static SVG at `public/diagrams/agent-build-loop.svg`). `/docs/releases` is the user-facing changelog: production promotions to `main` / `traingles.com`, then a separate `triangle-core` engine/library section (source: `docs/web/releases.md`; keep in sync when releasing — see `docs/shipping.md`). Operator docs stay outside `docs/web/` and 404 as routes.

## Registry blocks

`src/registry/radix-nova/blocks/sketch-workspace/` contains composable workspace UI exported for shadcn registry. Sketch route composition lives in `src/features/sketches/components/sketch-workspace.tsx`.

## Upstream inspiration

Print/export and design-control notes from public sources (no vendored trees): [`docs/reference-inspiration.md`](../../../docs/reference-inspiration.md). Port patterns into this project's sketch type + renderer model; do not import third-party sketch libraries into app code.

## Extension points (ordered)

1. **New sketch type** — see `add-sketch-type` skill
2. **New renderer** — `src/features/preview/runtime/` or `src/sketches/renderers.ts`
3. **New params** — extend `SketchParams`, schema, defaults, form fields
4. **New preview mode** — `usePreviewMode`, views in `preview/components/`
5. **Image input** — likely new params + asset handling (local file or URL); no upload API yet
