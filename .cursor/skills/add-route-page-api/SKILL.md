---
name: add-route-page-api
description: >-
  Checklist for adding a new React route, page, Express API endpoint, or external-service
  integration in canvas-sketch-vibe. Use when creating standalone pages, proxying third-party
  APIs, extending the provider pattern, or wiring new server routes and client hooks.
---

# Add Route, Page, or API

Use this when extending the app beyond the sketch workspace — especially when calling an **external service** (Hugging Face, Replicate, etc.) from the server.

**Canonical example:** image generation (`/prompts`, legacy `/generate` redirect, `POST /api/generation/images`, Hugging Face provider).

## Decision guide

| Need | Prefer |
|------|--------|
| Heavy form / workflow that shouldn't touch sketch draft state | **Standalone page** + own feature folder |
| Small action inside existing editor | **Inspector panel** or dialog in `src/features/editor/` |
| Third-party API with secrets | **Server proxy** — never expose API keys to the browser |
| Multiple vendors later | **Provider interface** + config-driven models in `shared/` |
| UI states worth reviewing without live API | **Presentational component** + Storybook stories |

## Checklist — shared contract (always)

1. **Types + Zod** in `shared/{feature}/` — request/response shapes both client and server import.
2. **Constants/config** — model lists, timeouts, limits live in `shared/`, not hardcoded in routes.
3. **Parse at the boundary** — `parseXRequest(input: unknown)` in schemas; service calls it, not raw `request.body`.
4. **Normalized API paths** — group under a resource prefix, e.g. `/api/generation/models`, `/api/generation/images`.
5. **`npm run typecheck`** before done.

## Checklist — server (Express)

1. **Service** — `server/services/{feature}-service.ts` orchestrates validation → provider/repo → response.
2. **Routes** — React Router resource routes under `prefix('api', [...])` in `app/routes.ts` (loader/action, no default export; see `src/routes/api.generation.*.ts` / `api.sketches.*.ts`). Add the path to `isReactRouterApi` in `server/app.ts` so Express leaves the body unread and does not JSON-404 it. For JSON actions use `await readJsonBody(request)` from `server/json-body.ts` before service error handling. Let its 400 and 413 responses propagate. Keep raw webhooks and uploads on their own readers. All `/api` resources are RR; Express only JSON-404s unknown `/api/*`.
3. **Errors** — use `ValidationError` (400), `NotFoundError` (404), `ProviderError` (502/503/504) from `server/errors.ts`.
4. **Route handler pattern** — try/catch (or `generationJsonResponse`-style helpers), `getErrorStatus` + `getErrorMessage`, JSON `{ message }` on failure.
5. **Secrets** — read from `process.env` only on server; document in `.env.example`; load via `dotenv` in `server/index.ts`.
6. **Never commit** `.env`, `.env.*` overrides, `*.pem`, or `*.key` — listed in `.gitignore`. Keep `.env.example` tracked (`!.env.example`).
7. **No mutating GET.** Browser POST/PUT/PATCH/DELETE are origin-checked by `server/middleware/origin-guard.ts` (skip `/mcp` and `/healthz`). Don't add a CSRF token; don't switch cookies off `SameSite=Lax`.

### External service provider pattern

```
server/generation/providers/
├── types.ts              # ImageGenerationProvider interface
├── huggingface-provider.ts
└── index.ts              # registry: getProvider(id), listProviders()
```

Each provider implements:

- `id` — matches `shared/` provider enum
- `isConfigured()` — false when env var missing (UI can warn)
- `generateX(input)` — calls vendor; maps vendor errors → `ProviderError` with user-facing message

Add a vendor = new provider file + register in `index.ts` + add models to `shared/{feature}/constants.ts`.

**Timeouts:** use `AbortController` + shared constant (e.g. `IMAGE_GENERATION_REQUEST_TIMEOUT_MS`).

**Binary responses:** normalize to JSON for round-trip consistency (base64 + mimeType + dimensions) unless streaming is required.

## Checklist — client

1. **Feature folder** — `src/features/{feature}/api/` (client functions), `hooks/` (React Query).
2. **HTTP** — reuse `requestJson` / `parseJson` from `@features/sketches/api/http`.
3. **Query keys** — `src/features/{feature}/api/query-keys.ts` for cache identity.
4. **Workspace / view** — compose hooks + UI in `src/features/{feature}/components/`; pass an explicit route mode prop instead of sniffing `pathname`.
5. **Route** — add an Epic-ish module under `src/routes/` with a server `loader` (call services via `context` from `getLoadContext`, not `/api` fetch) and `action`s for saves. Render the workspace with mode + loader data. Register it in `app/routes.ts` with `route()` / `index()` / `layout()` / `prefix()` from `@react-router/dev/routes` (real paths like `/your-path`, not hash). Signed-in pages go under the pathless `_app` layout and follow the `responsive-route` skill (copy its template, wrap with `AppPanels` / `RollsShell`). Auth pages (`/login`, `/auth/github`, `/logout`) go under `_auth`. Export the page as `default`. Do not wrap the page in `ClientOnly`.
6. **Discoverability** — link from the shared left nav / phone tabs (same href + label) or the page's controls edge if users need to find it. Follow the one-nav-edge / one-controls-edge rule in the `responsive-route` skill; do not add a bespoke sidebar or `?view=` switcher.

## Checklist — Storybook (recommended for pages)

1. Extract **`{Feature}View`** — props for all visual states; page wires hooks.
2. **`stories/fixtures.ts`** — mock catalog/responses; reuse `shared/` constants where possible.
3. **`stories/decorators.tsx`** — `MemoryRouter`, `QueryClientProvider` if needed.
4. **Stories** — empty, loading, error/warning, success, interactive (simulated async without API).
5. Register glob in `.storybook/main.ts`; add section to `preview.tsx` `storySort` if new top-level area.

## Checklist — docs & skills

| Change | Update |
|--------|--------|
| New endpoints | `.cursor/skills/canvas-sketch-vibe/api.md` |
| New feature area | This skill + row in `canvas-sketch-vibe/SKILL.md` meta table |
| Architecture shift | `canvas-sketch-vibe/architecture.md` |
| Env vars | `.env.example` |
| User-facing flow | `docs/user-guide.md` (if applicable) |

## Testing

- **Unit:** Zod parsers in `shared/{feature}/*.test.ts`.
- **Manual:** dev server + curl on GET catalog; POST with valid body; verify 400/503 without token.
- **E2E (optional):** mock provider or MSW — avoid live vendor calls in CI.

## Anti-patterns

- Calling external APIs directly from the browser (exposes keys, CORS pain).
- Vendor-specific request/response shapes leaking into client components.
- Monolithic page component with no extractable view (hard to Storybook).
- Forgetting to register the module in `app/routes.ts` or to mount Express-only paths in `server/app.ts`.
- Adding an Express-owned path without listing it in `server/express-owned.ts` (Vite combined-server will swallow it in dev).
- Committing wiring in a separate pass from feature code — ship route + mount + env in same PR when possible.

## File map (generation reference)

| Layer | Path |
|-------|------|
| Shared types/schemas | `shared/generation/` |
| Provider | `server/generation/providers/huggingface-provider.ts` |
| Service | `server/services/image-generation-service.ts` |
| Routes | `src/routes/api.generation.*.ts` (+ `isReactRouterApi` in `server/app.ts`) |
| Client API | `src/features/generation/api/generation-client.ts` |
| Hooks | `src/features/generation/hooks/use-generation.ts` |
| View + stories | `src/features/generation/components/image-generation-view.tsx` |
| Workspace | `src/features/generation/components/prompt-workspace.tsx` |
| Route module | `src/routes/prompts._index.tsx` / `prompts.$promptId.tsx` |
| Router config | `app/routes.ts` → `/prompts` (legacy `/generate` redirects) |
