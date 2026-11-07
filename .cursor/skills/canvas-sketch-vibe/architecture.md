# Architecture reference

## Feature layout

```
src/features/
├── editor/          # SketchEditor, form fields, type selection
├── generation/      # Text-to-image prompt page, generation client/hooks
├── preview/         # Canvas views, Three.js runtime, script evaluation
│   ├── components/  # FocusCanvasView, SketchBoardView, SketchCanvas
│   ├── hooks/       # usePreviewMode
│   ├── model/       # resolveSketch
│   └── runtime/     # triangleScene, triangleGeneration, evaluateSketchScript
└── sketches/        # List, draft state, CRUD hooks, HTTP client
```

Client routing uses `createBrowserRouter` + `RouterProvider` in `src/app/app-routes.tsx`, with a root layout `Outlet`, Epic-style splat 404 (`src/routes/$.tsx`), and Epic-ish modules under `src/routes/`. Workspace routes pass explicit mode into feature workspaces — `SketchWorkspace` (`list` | `new` | `edit`), `PromptWorkspace` / `TemplateWorkspace` (`list` | `detail`) — and do not sniff the pathname. URLs are real paths (`/sketches/:sketchId`), not hash routes.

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

- `server/index.ts` — Express listen, loads `.env` via dotenv; SIGINT/SIGTERM close the MCP handler then the HTTP server. First import is `server/instrument.ts` (Sentry).
- `server/instrument.ts` — `Sentry.init` when `SENTRY_DSN` is set; no-op otherwise. Also loaded via `node --import` on Fly.
- `server/app.ts` — mounts `/healthz`, `/sentry-config`, optional `/debug-sentry`, `/mcp`, GitHub OAuth gate, `/api` routers, static assets
- `server/middleware/auth-gate.ts` — owner-only GitHub OAuth, SQLite sessions, CSRF, rate limits
- `server/auth/` — GitHub OAuth client, login/403 pages, env config
- `server/mcp-route.ts` — Streamable HTTP MCP (`POST /mcp`, Bearer `MCP_BEARER_TOKEN`) wrapping `packages/triangle-mcp`; streams the SDK body, exact Origin match, auth before parse
- `server/routes/sketch-routes.ts` — sketch CRUD + asset upload
- `server/routes/generation-routes.ts` — image generation catalog + proxy
- `server/services/` — business logic (`sketchService`, `imageGenerationService`, …)
- `server/generation/providers/` — external vendor adapters (Hugging Face, …)
- `server/repositories/` — filesystem I/O for sketches and assets

IDs normalize to kebab-case filenames: `triangle-field-v1.json`.

## Registry blocks

`src/registry/radix-nova/blocks/sketch-workspace/` contains composable workspace UI exported for shadcn registry. Sketch route composition lives in `src/features/sketches/components/sketch-workspace.tsx`.

## Reference material

`reference/canvas-sketch/` is the upstream Matt DesLauriers library — use for API ideas and examples. Do not import directly into app code; port patterns into this project's sketch type + renderer model.

## Extension points (ordered)

1. **New sketch type** — see `add-sketch-type` skill
2. **New renderer** — `src/features/preview/runtime/` or `src/sketches/renderers.ts`
3. **New params** — extend `SketchParams`, schema, defaults, form fields
4. **New preview mode** — `usePreviewMode`, views in `preview/components/`
5. **Image input** — likely new params + asset handling (local file or URL); no upload API yet
