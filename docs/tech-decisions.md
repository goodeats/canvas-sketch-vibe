# Tech decisions (running)

Living record of technical choices for canvas-sketch-vibe, mainly the headless recipe engine ([plan](plans/headless-recipe-engine.md)). Agents update this file. The `tech-stack-review` skill re-checks it against the community.

## How this doc works

**Confidence rubric** (how sure the deciding agent is that this is the best choice for this repo now):

| Confidence | Status | What happens |
| ---------- | ------ | ------------ |
| > 75% | **Decided** | Implemented without asking; listed here with the reasoning |
| 50–75% | **Suggested** | Recommendation stated; waits for the owner's call before anything irreversible |
| < 50% | **Trade-off** | Options laid out; owner decides |

**Rules**
- IDs are stable: `T-nn` decided, `S-nn` suggested, `X-nn` trade-off. When a suggestion is accepted, move it to Decided with a new `T` id and note `(was S-nn)`.
- Every entry has a **revisit when** trigger. Reviews check triggers first.
- Changing a decided entry needs a dated line in the [review log](#review-log) saying what changed and why.
- Cite sources with the date checked. Download counts are npm weekly downloads.

**Owner preferences** (apply to every decision)
1. Best-in-class standards.
2. Install established libraries before writing code; prefer community standards. Write simple local code only when it's genuinely the right size.
3. E2E tests over unit tests. Unit tests are fine during development to prove something works and can be deleted once E2E covers it. Use widely adopted test tools.
4. Re-check the stack periodically for better options (`tech-stack-review` skill).

---

## Summary

| ID | Area | Choice | Conf. | Revisit when |
| -- | ---- | ------ | ----- | ------------ |
| T-01 | Repo layout | npm workspaces, `packages/triangle-core` | 90% | A second package needs a shared build or task graph |
| T-02 | Core module format | TypeScript source, ESM, `NodeNext` + `.js` import suffixes, run with `tsx`, no build step | 80% | Publishing the package or a consumer needs compiled JS |
| T-03 | Schemas | Zod 4: strict objects, discriminated unions, `z.toJSONSchema` for MCP | 90% | Zod major release |
| T-04 | Seeded randomness | `pure-rand` `xoroshiro128plus`; local FNV-1a string → 32-bit stream seed; small local helpers | 78% | Need noise or distributions (see watchlist) |
| T-05 | Seeds | Strings; new seed = 8 base-36 chars from `crypto` | 80% | — |
| T-06 | SVG output | Local template-string renderer (no library) | 85% | Need text, gradients, or filters |
| T-07 | PNG output | `@resvg/resvg-js` (SVG → PNG) | 78% | resvg-js 2.7 stable ships, or rasterizing 100k+ items is too slow |
| T-08 | CLI | `commander` | 85% | — |
| T-09 | Engine tests | Vitest 5: CLI E2E (spawn the real CLI) + golden SVGs via `toMatchFileSnapshot` + fixture sweep | 80% | — |
| T-10 | SQLite driver | `better-sqlite3` | 80% | `node:sqlite` leaves release candidate (Node 24 is pinned, T-18) |
| T-11 | MCP | Official TypeScript SDK **v2** (`@modelcontextprotocol/server`), spec `2026-07-28`, stdio + hosted Streamable HTTP | 90% | Next spec revision; OAuth 2.1 (PAT-82) |
| T-12 | Units | Original percent + basis vocabulary; v1 size basis `canvas-width` / `canvas-height` | 80% | Containers or margins arrive |
| T-13 | DB file | `data/art.sqlite`, git-ignored, `ART_DB_PATH` override | 80% | Multi-machine sync needed |
| T-14 | UI E2E | Playwright (already in repo) | 90% | — |
| T-15 | HTTP | Keep Express 5; mount engine routes on it | 80% | Server is rewritten |
| T-16 | DB query + migrations (was S-01) | Drizzle ORM + drizzle-kit | owner | Drizzle 1.0 stable changes the migration format |
| T-17 | One test runner (was S-02) | Vitest everywhere; legacy tests in a node `unit` project | owner | — |
| T-18 | Node version (was S-03) | Node 24 LTS (`.nvmrc`, `engines`, npm 11 `allowScripts`) | owner | Node 26 becomes LTS |
| T-19 | Lint + format (was S-04) | Biome 2 (`npm run lint`, part of `verify`) | owner | Need type-aware rules Biome lacks (e.g. `no-floating-promises`) |
| T-20 | Major upgrades (was S-05) | TypeScript 7 `tsc` + TS 6 API alias; Vitest 5; Storybook 10.6 | owner | Tools ship TS 7 API support (drop the TS 6 alias) |
| T-21 | CI + branch flow | GitHub Actions `verify + build`, `branch flow`, and `pr-guard` on every PR; feature → `dev` → `main`; rulesets in `.github/rulesets/` (parked: GitHub Free, reconfirmed 2026-11-13) | 90% | Repo goes public or Pro, or CI time hurts |
| S-06 | Cloud agent Node 24 | Make Cloud Agent VMs run Node 24 by default | 55% | Owner call; environment change |
| S-07 | Contact sheet | `/lab` route in the existing app first; MCP App later | 60% | Owner call; next UI slice |
| X-01 | Live preview in `/lab` | **Decided as T-34:** inline SVG from `generate` + `renderSvg` | 88% | Lab edits pixel, or a recipe is too large for the DOM |
| T-28 | Resize after engine bumps | **Superseded by T-29.** Interim certified from→current pairs (PR #70). | 88% | — |
| T-29 | Engine pinning (was X-02) | Exact engine SemVer on each revision and roll; retained implementations + dispatcher; missing version errors; opt-in upgrade. Scene JSON on rolls is optional (T-35). | 90% | First engine that cannot ship in-tree |
| T-35 | Trait lock from base scene | Optional `recipe.base` + engine 2.2.0; persist `rolls.scene_json`; lock traits skip their RNG streams; hosted `rollId` resolves at the boundary | 88% | Per-user roll ownership |
| T-22 | Hosting | Fly.io (staging + prod apps, 1 machine + `/data` volume each), Litestream 0.5 → Tigris for the SQLite file | 80% | Need more than one writer machine, or Litestream stops being maintained |
| T-23 | Hosted access | GitHub OAuth restricted to `ALLOWED_GITHUB_USER_ID`, Epic-style `users`/`connections`/`sessions` in `art.sqlite`, signed httpOnly SameSite=Lax session cookie; origin guard on browser mutations; `/healthz` open; `/mcp` Bearer (`MCP_BEARER_TOKEN`) | 88% | Anyone besides the owner needs an account, or remote MCP needs OAuth (PAT-82) |
| T-24 | Dependency updates | Dependabot PRs into `dev` merge themselves when CI is green and the bump is patch/minor, or DeepSeek approves a flagged breaking bump (`dependabot-automerge.yml`); workspace `package.json` allowed; `main` stays a human release | 88% | A merged update breaks staging twice |
| T-33 | Dev PR auto-merge | Label `automerge` squash-merges a green PR into `dev` (`dev-automerge.yml`; same-repo `pull_request` label trigger). `pr-guard` blocks frozen-engine and existing-golden edits. Infra diffs need `infra-reviewed` or auto-merge stays off. Native rulesets and Allow auto-merge stay parked on Free. `main` is never auto-merged | 85% | Import `.github/rulesets/` or turn on Allow auto-merge |
| T-25 | Web framework | React Router v7 framework mode, explicit `app/routes.ts`, hosted by the existing Express server | 88% | RR v8 stable, or the UI is rewritten around `/lab` |
| T-26 | UI routes | Pathless `_app`/`_auth` layouts; page loaders/actions call Express services via `getLoadContext`; real HTTP 404s | 86% | PAT-108 resource routes, PAT-109 auth modules, or `/lab` replaces `/` |
| T-27 | Sentry SDK | `@sentry/node` + `@sentry/react` v11, errors only, DSN from `SENTRY_DSN` at runtime, no-op when unset | 88% | source maps; `@sentry/react-router` if loader/action tracing is wanted |
| T-30 | PNG decode (pixel basis) | `pngjs` 7 (pure JS) for embedded recipe data URIs | 92% | Hosted `assets` / sharp, or jpeg/webp |
| T-31 | Theme | `theme` cookie (`light`/`dark`/`system`), SSR class on `<html>`, blocking head script for system; shadcn/Radix, no `next-themes` | 90% | A second signed-in surface needs a different default, or the cookie must be partitioned |
| T-34 | Lab preview | Client `generate` + `renderSvg` without images. Recipes with a PNG use the existing server SVG renderer | 88% | The server preview no longer meets interaction latency needs |
| T-36 | Agent-build loop | Label `agent-build` → Actions → OpenCode CLI `@opencode/cli@2.3.2` + DeepSeek `deepseek-flash` Ralph loop → verify+build → reuse/update `agent/<ticket>` (force-with-lease) or `agent/<ticket>-<run_id>` after merge → merge latest `origin/dev` → `automerge` (skip label + PR comment on conflict); caps 8 / $2 / 2× same check | 88% | Stage 3 leash (PAT-143) or OpenCode major |
| T-37 | Hosted monitoring | Sentry via the existing Fly-SSO org (`patn-dev`) + hand-set `SENTRY_DSN` Fly secret (not `fly ext sentry create`); dashboards/logs on Fly Grafana (`fly-metrics.net`) and Grafana log search | 88% | Fly restores Sentry provisioning; we need PromQL Slack alerts (then Grafana Cloud) |
| T-38 | Incident-fix loop | Cursor Automations Sentry trigger → Cloud Agent PR to `dev`, never merged by agents; Slack `@Cursor` is the human path | 82% | First forced-error drill fails; Automations lacks Sentry triggers on this plan (fall back to GitHub Actions + Cursor API) |
| T-39 | MCP list cursors + payload budgets | App-level opaque keyset `cursor`/`nextCursor` on `list_rolls`/`list_recipes`; `roll` `count × width` ≤ 8192; sequence output ≤ 8 MiB; hosted HTTP `maxRequestBodySize` 4 MiB and `maxToolInputElements` 300000 set explicitly (inline base64 + JSON share the body, prefer https URL frames); remote preview default 384px | 88% | Remote MCP moves to OAuth and needs per-user cursors, or a tool returns stored assets instead of inline bytes (PAT-88) |
| T-40 | Private shadcn registry | Hosted `@traingles` catalog at `GET /r/{name}.json` with Bearer `REGISTRY_TOKEN`; build to `registry/r/` (not `public/`); seed from rolls UI + theme | 88% | A second public catalog, or install targets diverge from live app paths |
| T-41 | MCP resources, links, prompts | Roll PNG/SVG are MCP resources at the app's own `/api/rolls/:id.png` and `.svg`; `roll` / `get_roll_image` add `resource_link` blocks; `make-art` prompt mirrors the guide; links use the request origin (stdio: `APP_ORIGIN` or localhost) | 88% | Images move to a separate asset host, or MCP goes OAuth and links must be per-user/signed |
| T-42 | Print export | Export-only preset or custom width × height, units (`in`/`mm`), orientation, × DPI, 0.125 in bleed, crop marks; one `resolvePrintSize` normalizer shared by CLI/HTTP/MCP; `renderPrintSvg` wraps the frozen SVG; cap at the 20,000 px recipe canvas max; generic `width` keeps 4096 | 88% | New engine-level margins, or the app needs > 20,000 px exports |
| T-50 | Export orchestrator | One Node-only `exportRoll()` returns structured PNG/SVG/plot artifacts; CLI, HTTP roll-feed, and MCP call it; shared `parseExportPixelWidth` (64–4096) + `sizeSvg`; print still via `resolvePrintSize`; omit-width returns stored PNG | 88% | Browser needs the same path without `@resvg`, or GIF/MP4 join this helper |
| T-51 | Languages / file types | TypeScript-only hand-written sources; `check:structure` allowlist; exceptions documented in `docs/languages-and-file-types.md` | 92% | A tool truly requires committed JS beyond `public/sw.js` |
| T-43 | Pan/zoom canvas | One `PanZoomCanvas` over `react-zoom-pan-pinch` for Lab, Focus, and Board; `fitOnInit`, `minScale < 1`, shared zoom/fit/100% controls | 88% | Rolls needs a node canvas (it does not), or the library stops working |
| T-44 | Share links | Unlisted `/s/<slug>` capability links for one roll: 128-bit base64url slug, stored PNG only, recipe/seed opt-in, revoke deletes the slug; no public index or per-user ownership | 90% | Multi-user accounts, expiring links, or collections (PAT-183) need share rows to grow |
| T-45 | Signed-in page edges | One navigation edge + one controls edge per page; shared `AppPanels`/`RollsShell`; real routes only (no `?view=`); Lab find-a-control is a Cmd/Ctrl-K palette (PAT-263), not a third edge | 90% | A page type needs a third persistent edge, or phone tabs stop mapping 1:1 to the desktop left nav |
| T-46 | Docker runtime layers | BuildKit `npm` cache; pruned runtime `node_modules` (keep `tsx`); separate deps vs app COPY; tight `.dockerignore` (keep `docs/web` + guide images for build) | 88% | Server is bundled to JS (no `tsx`), or Fly remote builders change cache behavior |
| T-47 | Studio funnel analytics | PostHog project 780198; client `$pageview` query-param register; public Express `GET /go/:publicationId` + `posthog-node` `storefront_click_out`; `order_logged` from PublicationsApi with `distinct_id=publication:<id>`; no new tables / no in-app checkout | 88% | In-app checkout or person-level buyer identity arrives |
| T-48 | App vs recipe persistence | triangle-core keeps recipe/roll schema + store; Studio/auth/share/saved-design schema + stores live in `server/persistence/` (`openAppStore`); same `art.sqlite` + migrations `0000`–`0010` untouched | 90% | A second SQLite file or multi-tenant DB |
| T-49 | Public landings `/o/:slug` | Marketing page per offer angle outside `_app`; dedicated `/o/:slug/image.png`; auth-gate GET/HEAD after session for draft preview; CTA via `/go` with UTM + referral_tag + click increment | 88% | A/B assignment, public gallery index, or in-app checkout |
| T-52 | Page head + favicon | Root loader generates a 3-triangle SVG tab icon per document (data URI, first href kept across client navigation); non-share routes use `pageMeta()` for `trAIngles` titles + manifest description + `og:title`/`og:description`; share/landing meta and static PWA icons untouched; no default `og:image` | 88% | A real favicon URL must be cacheable, or share pages need a default social image |
| T-53 | Signed-in design system | One surface ladder, hairline, and density scale in `src/styles.css`; `LibraryLayout` / `EditorLayout` on the existing shell; `lab-sidebar` stays the older registry name | 86% | A second product surface needs a different palette, or phone tap targets can shrink below 44px |
| T-54 | Photo normalize for Lab/sketch | Client `createImageBitmap` + canvas fit to recipe PNG; desktop HEIC via `heic-decode` + `sharp` at `POST /api/lab/normalize-image` (15 MB raw). Shared `shared/photo/` accept list | 88% | Sharp builds ship HEVC decode, or AVIF intake |
| T-55 | Local test selection | Targeted Vitest runs are a local inner-loop shortcut only; full `npm run verify` + `npm run build` stay the commit/CI/agent-loop gate. Config/unknown paths, zero-test selections, cross-project importers, and `app/`/route changes fall back to full verify; timings and missed-test examples in `docs/local-test-selection.md` | 88% | A tested dependency-graph selector exists, or local iteration still too slow after E2E hotspots move |
| T-56 | Artwork store extraction | After PAT-334 publications, extract **collections** next as `CollectionStore` behind existing `store.artwork.*` delegates; offers, campaigns, landing, and dashboard reads stay in `ArtworkStore`; no schema change | 88% | Offers/campaigns extraction is scheduled, a shared roll-projection query is shared by two stores, or extraction touches services/routes/schema |
| T-57 | Lab high-density preview | Up to 20,000 items: inline SVG (or server SVG for image recipes). Above 20,000 to the engine's 200,000 budget: debounced 400ms server PNG from `POST /api/lab/export` (`format: "png"`, max 1080 px wide, `AbortController`), same `PanZoomCanvas`, subtle updating badge; no dead-end 20k warning | 88% | Server PNG latency becomes a UX problem, or a browser-native raster path matches SVG/PNG output |
| T-58 | Agent-bench scoreboard | Frozen `evals/agent-bench/` tickets + JSONL scoreboard; label/`workflow_dispatch` `eval-bench` (no cron); caps 8 / $2 / ticket, $8 / bench, $10 / month; baseline placeholders until paid `--write-baseline`; repro tolerance ±1 ticket or ±15% USD | 86% | Stage 6 self-improve (PAT-146) needs richer coverage_delta, or bench set grows past the $8 run cap |
| T-59 | SQLite recovery (PAT-85) | Keep five WAL-aware pre-migration snapshots on volume for synchronous startup without bucket access. Use SQLite online backup for GitHub owner downloads and Litestream for volume loss. See [monthly drill](plans/deployment.md#monthly-restore-drill). | 90% | Revisit retention if volume headroom falls below one more snapshot. |
| T-60 | SQLite contention (PAT-390) | Use WAL for file-backed stores and BEGIN IMMEDIATE for read-then-write transactions so the five-second busy timeout applies before the first read. | 95% | Revisit if writers routinely hold locks longer than five seconds. |
| T-61 | Shared designs (PAT-368) | Resolve defaults and references before layer validation. Preserve authored JSON for storage so shared PNGs stay compact. | 92% | Revisit if editing resolved layers becomes a public API. |
| T-62 | MCP `retile_gif` + upload (PAT-485) | Hosted GIF retile reuses `sharp` decode + `gifenc` encode; `POST /api/mcp/uploads` shares MCP Bearer/`generate` auth; results are filesystem artifacts next to `art.sqlite` with public unguessable GIF URLs; no new lockfile dependency | 90% | Raise 8 MiB / frame caps, or add WebP/MP4 output |
| T-62 | Recipe inference (PAT-400) | Share one router across batches and MCP. Count HF attempts in a SQLite sidecar beside the art database so retries and restarts respect a rolling 24-hour limit. | 90% | A deployment with independent volumes needs a shared counter for a global cap. |
| T-63 | Surface textures (PAT-434) | Engine 2.22.0 renders the canvas with resvg, applies ordered passes with pngjs and embeds the result in SVG. Bayer thresholds select exact palette entries. Lab uses server PNG for all textured drafts. | 88% | Print scaling preserves the canvas grid but cannot add vector detail. |
| T-64 | Hosted rate limits (PAT-431) | Use bounded per-process express-rate-limit counters for minute windows. Share batch counters across browser and MCP requests and pass admission checks through request context to keep stdio independent. See [deployment](plans/deployment.md). | 90% | Multiple replicas would need shared counters for a global limit. |
| T-65 | HTTP hardening (PAT-432) | Apply default CSP at header write so route policies take precedence. Count streamed JSON bytes before parsing. Give legacy OAuth registrations 24 hours from first startup because their creation dates are unknown. | 95% | Approved clients retain their registration. The one-time staging deletion is recorded in the same SQLite transaction. |
| T-66 | GIF background removal (PAT-489 / PAT-130) | Optional `retile_gif.removeBackground` runs free on-server U²-NetP (`u2netp.onnx` ~4.57 MiB, Apache-2.0 via rembg) through `onnxruntime-node` CPU; checksum-pinned download at Docker build / first use; Fly VM 2gb for RSS headroom; no paid API or secrets. Mask helper is reusable later for source-image background removal. | 88% | Quality unacceptable on real GIFs, or memory pressure forces a smaller model / quantized path |

---

## Decided

### T-01 Repo layout: npm workspaces
- **Decision:** add `"workspaces": ["packages/*"]`; the engine lives in `packages/triangle-core` with its own `package.json`, `tsconfig.json`, and tests. The app and server import it by package name.
- **Why:** npm is already the package manager. Workspaces are built in and are the community default for a small monorepo. Turborepo or Nx would add a task graph we don't need yet.
- **Alternatives:** top-level `core/` folder (no dependency isolation); pnpm (switching cost, no gain at this size).

### T-02 Core module format
- **Decision:** ESM TypeScript source, `module`/`moduleResolution: NodeNext`, relative imports end in `.js` (matching `shared/`), executed with `tsx`. The package `exports` points at `src/index.ts`.
- **Why:** consumers (tsx, Vite, Vitest) all read TS directly; a build step adds nothing for an unpublished package.

### T-03 Zod 4
- **Decision:** Zod 4 (already `^4.3.6`). Recipe objects are **strict** (unknown keys fail, so typos from agents surface). Each basis is a discriminated-union member. TS types come from `z.infer`. MCP tool schemas use `z.toJSONSchema`.
- **Why:** already in the repo and the community default; Zod 4 has native JSON Schema export.

### T-04 Seeded randomness
- **Decision:** `pure-rand` with an explicitly named `xoroshiro128plus` generator. Each stream is seeded with FNV-1a 32-bit of `"{seed}:{layerIndex}:{design}"` (about 10 lines of local code). Helpers `float`, `range`, `int`, `pick` are local and tiny.
- **Why:** `pure-rand` is the most-used seeded PRNG in JS (~105M weekly, via fast-check), maintained (8.4.x, 2026), TypeScript, zero dependencies. Naming the algorithm explicitly keeps sequences stable across library upgrades, which seed reproducibility requires (see `versioning` skill).
- **Alternatives:** `random` (~208k/wk, nice distributions, default generator may change between majors); `ulam-prng` (art-focused, named streams, noise, but 213/wk and v0.5, too new); `seedrandom` (unmaintained); keep the repo's local Mulberry32 (works, but the preference is established libraries).
- **Sources (2026-10-17):** npm registry and downloads API; ulam-prng.pages.dev; pure-rand README.

### T-05 Seeds
- **Decision:** seeds are strings (`"ig-0412"` or generated). A new roll gets 8 base-36 characters from `crypto.randomBytes`. Any string is a valid seed, so humans can pick memorable ones.

### T-06 SVG renderer: local code
- **Decision:** a small renderer that emits `<polygon>` elements with fixed number formatting (2 decimals).
- **Why:** SVG for flat polygons is a few lines; libraries like svg.js need a DOM. Fixed formatting keeps golden files stable.

### T-07 PNG: resvg-js
- **Decision:** `@resvg/resvg-js` turns the SVG into a PNG.
- **Why:** pure-Rust renderer with consistent output on every platform (sharp's `librsvg` varies by OS), prebuilt binaries, ~4M/wk. Goldens compare SVG text, so PNGs are for viewing and export.
- **Risks:** stable is 2.6.2 (2023); 2.7.0 alphas in 2026 show it's maintained. Fallback: `@napi-rs/canvas` (Skia, Canvas 2D API).
- **Sources (2026-10-17):** thx/resvg-js releases; wxt-dev/wxt#2228 (sharp/librsvg platform issues); privatenumber/sharp-vs-resvgjs (sharp faster in bulk).

### T-08 CLI: commander
- **Why:** the standard Node CLI framework (~538M/wk), typed, subcommands and help for free.

### T-09 Engine tests: Vitest, E2E first
- **Decision:** the engine's main tests are **E2E**: spawn the real CLI on fixture recipes and check the output files. A **fixture sweep** proves every recipe of every schema version still parses and generates. **Golden SVGs** use `toMatchFileSnapshot` so an output change shows up as a reviewable file diff. Unit tests only during development; delete them once E2E covers the behavior.
- **Why:** Vitest is the community-standard TS test runner and already installed. File snapshots are mature in Vitest; `node:test` snapshots are still experimental.
- **Note:** since T-17 the whole repo uses Vitest; `check:structure` rejects `node:test` imports.

### T-10 SQLite driver: better-sqlite3
- **Why:** mature, maintained (13.x, Aug 2026), ~11M/wk, synchronous API (right for a local file), prebuilt binaries. `node:sqlite` is still Release Candidate (Stability 1.2) on Node 24.15+, prints an experimental warning on our Node 22.14, and has open defects.
- **Sources (2026-10-17):** photostructure node-sqlite library comparison; nodejs/node#57445; mako.ai SQLite guide.

### T-11 MCP: official SDK
- **Hosted OAuth (PAT-421, staging first)** uses owner consent and S256. Cache up to 128 verified HTTPS client documents for five minutes (16 KiB, five seconds). Limit public registration to ten requests per IP per minute. Keep registrations, activity and token digests in art.sqlite.mcp.sqlite so art restores cannot revive access. Rotate refresh tokens atomically and retain spent digests to detect replay across restarts. Revoke ends one grant, while Disconnect ends all grants and outstanding codes for that client. Operator and personal tokens remain independent.
- **Decision:** the official TypeScript SDK v2, `@modelcontextprotocol/server` ^2.6.0 (with matching `@modelcontextprotocol/client` for tests), in `packages/triangle-mcp`. It implements the current spec revision **2026-07-28** (stateless: no `initialize`, per-request `_meta` envelope, mandatory `server/discover`) and, through `serveStdio`, still serves 2025-era clients that open with `initialize`. Most hosts still speak 2025-11-25, so dropping legacy would lock them out. PAT-316 bumped 2.3/2.4 → 2.6 for the normative `-32602` invalid-params fix and validation hardening; experimental `ext/skills` / `ext/events` / `ext/tasks` stay out of scope (PAT-135, PAT-152).
- **HTTP (2026-11-07, PAT-80):** the same `createServer` factory is served over Streamable HTTP by `createMcpHandler` at `POST /mcp` on the hosted Express app. Stateless (no MCP session table). Auth is a static Fly secret `MCP_BEARER_TOKEN` compared with `crypto.timingSafeEqual` (SHA-256 digests, length-safe). Unset token fails closed with 503; the app still boots. Origin allowlist: canonical exact origins (scheme+host+port) — same-origin plus `MCP_ALLOWED_ORIGINS`; missing `Origin` is allowed. Origin and Bearer run before the body is read. A declared `Content-Length` over 4 MiB is 413 at the Express mount (same JSON-RPC payload as the SDK) before `handler.fetch`; `Expect: 100-continue` is not continued for that POST, and leftover body bytes are discarded so the 413 is not lost to a socket RST (PAT-271). The SDK response is piped with backpressure; client disconnect becomes `Request.signal`. SIGINT/SIGTERM call `handler.close()`. Full OAuth 2.1 + RFC 9728 is PAT-82; `WWW-Authenticate: Bearer` leaves room for `resource_metadata`.
- **Not v1:** `@modelcontextprotocol/sdk` 1.32 (~39M/wk) tops out at 2025-11-25; v2 replaces it. `@modelcontextprotocol/node` 2.1 peers `@modelcontextprotocol/server` ^2.4, so the Express mount pipes `handler.fetch` rather than taking a SDK upgrade in this slice.
- **Schemas:** tool inputs are Zod. Recipe arguments are `z.unknown()` carrying the recipe's JSON Schema as metadata, so models see the full shape while `parseRecipe` does the validation (any supported `schemaVersion`, readable errors) and the store saves the JSON as given. Results carry `structuredContent` + `outputSchema`; images are PNG content blocks.
- **Proof:** `test:mcp` spawns the real stdio server and connects a client pinned to `2026-07-28` and a default legacy client. `server/mcp-route.test.ts` (in `test:unit`) drives `createApp` over HTTP for initialize + `tools/list` + `list_presets`, 401/503/403 (including scheme/port mismatch), auth-before-parse, disconnect, over-limit 413 from `Content-Length` / `Expect: 100-continue`, and browser-gate bypass.
- **Sources (2026-10-18):** modelcontextprotocol.io/specification/versioning ("current protocol version is 2026-07-28") and the 2026-07-28 changelog; ts.sdk.modelcontextprotocol.io/v2 (protocol versions, tools, errors, stdio, testing, HTTP). Rechecked 2026-11-07 for `createMcpHandler`.

### T-12 Units: keep the original vocabulary
- **Decision:** `size: { min, max, format: 'percent' | 'pixel', basis: 'canvas-width' | 'canvas-height' }`, `line: { width, format, basis: 'size' | 'canvas-width' | 'canvas-height' }`. `size` is the triangle's side length (circumradius = size / √3), matching the original. When a stroke is drawn, the size shrinks by `lineWidth/2 + 2 × miter overhang` so outlines fit, matching the original.
- **Why:** matches the owner's prior work and the original renderer, so old pieces translate directly. `width`/`height` bases come back when containers exist (an additive change, no schema bump).

### T-13 DB file location
- **Decision:** `data/art.sqlite` (git-ignored), overridable with `ART_DB_PATH`. Portable: copy the file to move everything, images included.

### T-14 Playwright, T-15 Express
- Already in the repo and community standards; no reason to churn.

### T-16 Drizzle ORM + drizzle-kit for storage (was S-01)
- **Decision:** Drizzle (~28M/wk) for typed queries and generated migrations over `better-sqlite3`, using SQLite generated columns (`generatedAlwaysAs`) for attributes pulled out of the stored recipe JSON.
- **Implemented (2026-10-18):** `drizzle-orm` 0.45 + `drizzle-kit` 0.31 (stable line; 1.0 is beta), `better-sqlite3` 13 (prebuilt binaries ship in the package, so its `node-gyp` install script stays blocked by npm 11). Recipe/roll schema in `packages/triangle-core/src/store/schema.ts`; Studio/auth/share/saved-design schema in `server/persistence/schema.ts` (PAT-245 / T-48). SQL in `packages/triangle-core/migrations/`, `npm run db:generate -w @canvas-sketch-vibe/triangle-core -- --name <kebab>`. A store E2E test fails when the schema files and the migrations disagree.
- **Watch:** Drizzle 1.0 (in beta) changes the migration folder format; applied migrations are never edited (see `versioning` skill).

### T-17 One test runner: Vitest (was S-02)
- **Decision:** the 47 legacy test files import `describe`/`it`/`test` from `vitest` and keep `node:assert/strict`, so the swap was import-only. A `unit` project (node environment) in `vite.config.ts` covers `src/`, `shared/`, `server/`; `npm run test:unit` runs it. `check:structure` rejects `node:test` imports.
- **Found on the way:** the old `tsx --test` globs skipped `shared/templates/*.test.ts`; those 29 tests now run (172 → 201) and pass.

### T-18 Node 24 LTS (was S-03)
- **Decision:** `.nvmrc` = `24`, `"engines": { "node": ">=24" }`. npm 11 blocks dependency install scripts by default, so `package.json` `allowScripts` names the two that need them (`esbuild`, `msw`). Native modules (`@resvg/resvg-js`, later `better-sqlite3`) use prebuilt binaries and need no scripts.
- **Note:** Cloud Agent VMs still put Node 22 first on `PATH`; see S-06. Local fresh-Linux workaround when a prebuild miss still triggers a `node-gyp`/`make` rebuild: `npm ci --ignore-scripts` then `npm run postinstall` (same shape as the Docker image). Vite keeps `@resvg/resvg-js` out of browser `optimizeDeps` (PAT-448); do not patch `node_modules`.

### T-19 Biome 2 for lint + format (was S-04)
- **Decision:** `@biomejs/biome` 2.5 (pinned exact, as Biome recommends). `npm run lint` = `biome ci .` and is part of `verify`; `npm run lint:fix` = `biome check --write .`. Style matches the existing code: 2 spaces, single quotes, semicolons, no trailing commas, line width 110 (the width with the least churn when measured against 80/100/120/140).
- **Scope:** `src`, `app`, `shared`, `server`, `packages`, `scripts`, `.storybook`, root `*.ts`. Engine fixtures and goldens are excluded (frozen). Vendored shadcn `src/components/ui` is format-only.
- **Legacy relaxations:** in `src/`, `useExhaustiveDependencies`, `useSemanticElements`, `useKeyWithClickEvents`, `noArrayIndexKey` are warnings, because fixing them changes React behavior in code the spike may retire. `noImplicitAnyLet` is off repo-wide (TS strict types evolving `let` already). New code should not add warnings.
- **Schema:** `biome.json` `$schema` points at `./node_modules/@biomejs/biome/configuration_schema.json`, not a versioned biomejs.dev URL, so a Biome bump doesn't add a version-mismatch diagnostic.
- **Blame:** the bulk format commit is listed in `.git-blame-ignore-revs` (`git config blame.ignoreRevsFile .git-blame-ignore-revs`).
- **Alternatives:** ESLint 9 + typescript-eslint has full type-aware rules and the biggest plugin ecosystem; Oxlint is fastest but lint-only. Revisit if a type-aware rule becomes necessary.
- **Sources (2026-10-17):** pkgpulse Biome vs ESLint vs Oxlint 2026; biomejs.dev comparison.

### T-20 Major upgrades: TypeScript 7, Vitest 5, Storybook 10.6 (was S-05)
- **TypeScript:** TS 7 (native compiler) has no JavaScript compiler API yet, which `react-docgen-typescript` (Storybook docs) and other tools need. Following Microsoft's side-by-side guidance, `typescript` is an npm alias of `@typescript/typescript6` (API consumers get TS 6) and `@typescript/native` is TS 7, which provides the `tsc` binary used by `npm run typecheck`. `tsc6` is available to compare. TS 7 removed `baseUrl`; `paths` were already relative, so it was deleted.
- **Vitest 5 + Storybook 10.6:** Storybook 10.6's Vitest addon supports Vitest 5. Upgraded with `npx storybook@10.6.2 upgrade` (migrated `.storybook/main.ts` to `getAbsolutePath`). Fixing the story test run surfaced a real bug: the Vite dev proxy for `/sketches/assets` captured source imports of example images (`?import`); it now bypasses those.
- **Verified:** `verify`, `build`, `build-storybook`, `test:stories` (87), server smoke.
- **Revisit:** when Storybook/docgen support the TS 7 API, drop the TS 6 alias.

### T-21 CI and branch flow
- **Decision:** `.github/workflows/ci.yml` runs `npm ci` → `npm run verify` → `npm run build` (Node from `.nvmrc`, runner pinned to `ubuntu-24.04`) on every PR. Operator-docs-only PRs (`docs/plans/**`, shipping/tech-decisions/agent/ops docs — not `docs/web`, `docs/guides`, glossary, or recipes) skip those steps but still report `verify + build` success (lightweight pass-through; workflow-level `paths-ignore` would drop the check and break automerge/rulesets). `dev` → `main` release PRs reuse a prior green `verify + build` for the exact head SHA when one already completed successfully on that SHA (`scripts/ci-release-reuse-verify.ts`, same `findSuccessfulVerify` rules as deploy; fail open to a full run). Deploy reuses a prior green `verify + build` for the same git tree (`scripts/deploy-reuse-verify.ts`) and otherwise re-runs verify. `branch-flow` and `pr-guard` use `concurrency: cancel-in-progress` per ref. `.github/workflows/branch-flow.yml` fails a PR unless it targets `dev`, or targets `main` from `dev`. `.github/workflows/pr-guard.yml` rejects edits to frozen engines and existing goldens on PRs into `dev` (T-33). Rulesets (`.github/rulesets/dev.json`, `main.json`) require those checks plus GitGuardian, block deletion and force pushes, allow only squash into `dev`, and allow only merge commits into `main`. Dependabot opens weekly grouped minor/patch PRs into `dev`, which merge themselves when green (T-24). Process: [`shipping.md`](shipping.md).
- **Why:** stacked PRs were closed when their base branch was deleted (#15 lost its work that way), and nothing stopped a red merge. `dev` → staging and `main` → production mirrors the Epic Stack flow the owner already uses. PAT-206 cuts duplicate Actions minutes once the repo is public without weakening gates. PAT-411 extends that to release PRs: the tip of `dev` already passed CI/deploy verify before the release PR opens, so re-running 3–4 minutes of suites is wasted when the exact SHA is already green.
- **Hesitation:** rulesets need GitHub Pro or a public repo. **Parked (2026-10-18, owner; reconfirmed 2026-11-13; repo public Nov 2026 but import still a follow-up):** `.github/rulesets/` is kept for later but isn't applied. The checks run and show red but don't block. The free substitutes are in [`shipping.md`](shipping.md#on-github-free): `dev` as the default branch, merging only green PRs, the `automerge` label (T-33), and deploy-time gates.

---

## Suggested (waiting on owner)

### S-06 Cloud Agent VMs on Node 24 (55%)
- **Problem:** the repo needs Node 24 (T-18), but on Cloud Agent VMs `/exec-daemon/node` (22.14) comes first on `PATH`. Agents currently prefix `PATH` with nvm's Node 24 (`export PATH=$HOME/.nvm/versions/node/v24.22.0/bin:$PATH`).
- **Recommendation:** save an environment install step that installs Node 24 via nvm and puts it first on `PATH` for agent shells, then rebuild the environment.
- **Hesitation:** the environment is personal and managed in the dashboard (no `.cursor/environment.json` in the repo, no builds yet), so the change happens outside git and affects every agent run.

---

### S-07 Contact sheet: `/lab` route first, MCP App later (60%)
- **Need:** browse saved rolls as a grid, star/unstar, open one large, copy its seed or id. Chat images work but scroll away.
- **Recommendation:** a `/lab` route in the existing Vite app, with Express endpoints over the store (`GET /api/lab/rolls`, roll PNG, `POST` star). Works in any browser and reuses the app shell. Later, wrap the same view as an **MCP App** (Cursor supports the Apps extension) so the grid can appear inline in chat.
- **Hesitation:** an MCP App alone would skip a web route entirely and keep everything in chat, but it ties viewing to hosts that support the extension, and that extension is newer than the core spec.

## Trade-offs (owner decides)

### X-01 Live preview renderer for `/lab` (45%)
| Option | For | Against |
| ------ | --- | ------- |
| Inline SVG of the engine's output | Same artifact as export; zero new code | Slows past ~50k elements in the DOM |
| Canvas 2D renderer in the browser | Fast at 100k+ items; matches the original | A second renderer to keep identical to SVG |
| Three.js (existing preview) | Path to 3D | Heaviest; current runtime is tied to the legacy model |

Lean: inline SVG first, add Canvas 2D only if counts make it slow. PAT-71 took that lean (T-34).

### T-28 Certified engine pairs for resize (88%) — superseded by T-29
Interim gate on PR #70 (PAT-83 Slice A): resize was allowed only for an exact engine match or an explicit certified pair with frozen scene/SVG goldens. Replaced by exact pinning (T-29). Do not revive `CERTIFIED_ENGINE_PAIRS` as a substitute for a missing implementation.

### T-29 Exact engine pinning with retained implementations (90%) (was X-02)
**Decision:** Persist an exact engine SemVer on every saved revision and roll. Keep each released engine as a frozen file under `src/engines/` (generator + RNG stream construction + SVG renderer) and dispatch `generate(recipe, seed, engineVersion)` / `renderSvg(scene)` to those files. A missing pin throws `MissingEngineError` (resize: roll id, both versions, width, omit-width hint; MCP `isError: true`). Opt-in `upgrade` / `upgrade-roll` (MCP `upgrade_recipe` / `upgrade_roll`) create a new revision/roll at the target pin; originals are never rewritten. `schemaVersion` stays separate. Recipe JSON does not carry the pin. Historical scene/SVG/RNG goldens prove the retained implementation still runs. PNG is rasterizer fidelity (`@resvg/resvg-js` in the lockfile), not an engine freeze. Roll scene JSON is a separate optional column (T-35); pinning does not require it.

### T-35 Trait locking from a base scene (88%) (PAT-134, PAT-139)
**Decision:** Engine 2.2.0 minor adds optional `recipe.base: { scene, lock, ids? }` on schemaVersion 1 (no schema bump). Lockable traits: `position`, `size`, `rotation`, `fill`, `stroke`, `line`. Match by stable item id (`${seed}:L${layer}:I${index}`) / layer+index slot. Count mismatch: drop excess base items; generate fresh beyond the base. **Stream rule (skip):** locked traits do not consume their RNG stream for that item; streams remain independent per trait. Persist resolved scene on new rolls as nullable `rolls.scene_json` (migration `0005_roll-scene-json`). CLI `--base` / `--lock` / `--scene-out`; sequence `--chain-base first|previous` with `--lock`. Older engines reject `base`. Hosted MCP `roll` / `sequence`, `save_recipe`, and `POST /api/rolls` also accept `{ rollId, lock, ids? }` and resolve it through the store to the roll's `scene_json` before parse/generate (exactly one of `scene` or `rollId`). Access is the existing shared roll read; there is no per-user ownership yet.
**Why:** Re-rolls and sequence frames need "keep position, recolour from a new image" without shifting unrelated streams. Inline scene keeps `generate` pure; named roll references stay out of the engine and canonical stored recipe.
**Alternatives:** Store-only rollId in core (breaks purity / sequence); always consume-and-discard locked draws (shifts nothing within a stream but burns entropy the brief forbade).

**#70 is not deployed; #71 supersedes it** (#69 landed on `dev`; this PR is `0003_revision-engine-version` after `0002_oauth-attempts`). No host ever runs engine 1.1.0 without `recipe_revisions.engine_version`. Backfill: a pre-pinning revision is `1.0.0` only if it has no 1.1.0-only features (`match-stroke`) and every roll (if any) is `1.0.0`; `match-stroke` with every roll (if any) `1.1.0` is `1.1.0`; 1.1.0 rolls on a non-match-stroke revision, unanimous unavailable roll engines, or mixed evidence stay `unresolved` (never a silent 1.1.0 repin). Unanimous 1.1.0 rolls do not prove the revision originated on 1.1.0.

**Why:** Pat's PAT-83 lock: old rolls must re-render after engine bumps using the engine that made them. Certified pairs (T-28) were permission to substitute a newer engine when output was proven identical — that is not allowed in the dispatcher. Per-major `generate@1` is too coarse (`1.0.0` vs `1.1.0`). Storing scene JSON (~1 MB / 10k items) can supplement later but does not replace exact-version dispatch.

**Revisit when:** an engine cannot ship in-tree (size, license, or a version we must drop). Then consider storing scene JSON for those pins only.

**Future-only alternative (deferred, PAT-347; do not build without Pat).** Preserving the frozen per-SemVer snapshots remains the default. "Future-only" means dropping retained historical implementations (or freezing only versions from some future point) and letting newer code handle old pins. Historical engine duplication — the frozen `src/engines/v*`, `rng-v*`, `svg-v*`, and helper copies plus their compat fixtures and goldens — is what keeps saved recipe + seed + pin outputs reproducible; dropping it would make silent art changes possible on existing revisions and rolls. The current cost is small (about 1.1 MB of engine source and 2.3 MB of compat/engine fixtures as of Dec 2026), while every saved roll is live data and `pr-guard` already keeps old files from drifting. Revisit only with Pat's call and measured evidence that the duplication actually hurts (image size, browser bundle, startup, build time, or a dependency/runtime that can no longer ship). Bring this compatibility evidence first:

- **Pin inventory:** counts of stored `recipe_revisions.engine_version` and `rolls.engine_version` per released version (including `unresolved`) from a current production/backup `art.sqlite`, and which old pins are still resized or exported. A version with no stored rows and no callers is a much narrower question than dropping all history.
- **Pinned recipe + seed outputs:** for every released engine version, the fixed recipe + seed corpus already recorded under `fixtures/engine-compat/<semver>/`, `fixtures/engines/<semver>/{historical-matrix,rng-vectors}.json`, and the seed-`golden` goldens under `test/__goldens__/`, plus every older `schemaVersion` fixture. Compare the old snapshot with the proposed future engine's `generate` scene JSON, `renderSvg` text, RNG hash/stream vectors, and same-lockfile `renderPng` bytes. Scene JSON and SVG text must be exactly identical; PNG identity is rasterizer fidelity (`@resvg/resvg-js`), not engine freeze. Include `schemaVersion` parsing/defaults and feature-gate behavior so old pins still reject fields they never supported.
- **Real stored data:** export every stored revision and roll (recipe JSON, seed, pin) and re-render through CLI/HTTP/MCP — roll save, resize/`get_roll_image`, SVG export, and the print/plot wrappers. Any differing scene or SVG for a recipe + seed is a failed compatibility claim, not an acceptable nuance. Stored roll PNGs are never regenerated, and omitted-width export must still return those bytes unchanged.
- **Mismatch policy:** how old pins behave when a future engine produces different output — retain that snapshot, error with the stored-PNG fallback, or offer only an explicit opt-in upgrade. Certified-pair substitution was rejected (T-28); there is no silent repin.
- **Measured win:** the concrete bundle/image/startup/build numbers or unsupported dependency the removal fixes. Without a measured benefit, keep the snapshots.

This note authorizes no implementation or edits to frozen engines, fixtures, goldens, or outputs.

### T-22 Fly.io + Litestream → Tigris (80%)
The store is synchronous better-sqlite3 on local disk and writes PNG bytes per roll, so it wants a real disk next to the process. Fly gives that (a volume) with the Epic Stack deploy shape the owner already knows. Cloudflare D1/Workers would need an async store and wasm resvg (2–3× slower, 10 ms CPU on the free plan). LiteFS is unsupported by Fly now and conflicts with auto-stop; Turso would also force an async store. Litestream streams WAL changes to Tigris and restores on an empty volume (`restore-if-db-not-exists`), verified in Docker with point-in-time restore. Plan: [`docs/plans/deployment.md`](plans/deployment.md).

### T-23 GitHub OAuth owner gate (88%)
One owner (`goodeats`). PAT-99 replaces the PIN page with GitHub OAuth, modeled on [Epic Stack authentication](https://github.com/epicweb-dev/epic-stack/blob/main/docs/authentication.md): `users`, `connections`, `sessions` in the existing `art.sqlite` (Drizzle migration `0001_auth-tables`). Signups are off; the allowlist is the immutable numeric GitHub user id (`ALLOWED_GITHUB_USER_ID`), not the login string.

`server/middleware/auth-gate.ts`:
- GitHub OAuth app flow with `state` and PKCE S256 (`server/auth/github.ts`, Node `fetch`, injectable for tests). remix-auth is Remix-specific; arctic would wrap two HTTP calls. Express + `fetch` is the right size.
- Server-side session rows; `cookie-session` holds only the session id and an opaque OAuth attempt id. Cookie is httpOnly, SameSite=Lax, Secure in production, 30-day expiry. Switching to `SameSite=None` or adding a mutating GET requires CSRF tokens again (Epic Stack 035).
- OAuth `state` + PKCE verifier live in `oauth_attempts` (AuthStore), 10-minute TTL, single-use. `redirect_uri` is the canonical origin (`APP_ORIGIN`, else Fly app name, else `https://traingles.com` in production / `http://localhost:5173` locally) — never the `Host` header.
- No double-submit CSRF token. Central origin guard (`server/middleware/origin-guard.ts`) on non-GET/HEAD/OPTIONS: reject `Sec-Fetch-Site: cross-site`; when `Origin` is missing or opaque (`null`/malformed), allow only if `Sec-Fetch-Site: same-origin` (plain HTML login form POST); a parseable `Origin` must still match this deploy’s canonical origin (`https://traingles.com` in production, `https://staging.traingles.com` on staging, loopback only locally). Fallback `Referer` uses that origin (path/query stripped). Multi-value and other malformed Origins without same-origin are rejected. Auth pages use `Referrer-Policy: same-origin` so same-origin form POSTs keep a Referer while cross-origin nav to GitHub sends none. Logs record only sanitized scheme+host, never the raw Referer/Origin query. Exempt `/mcp` and `/healthz`. Logout is POST-only (GET 405). Login form has a honeypot. `express-rate-limit` on auth routes (20 unsuccessful / 15 min / IP).
- Refuses to start in production without `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `ALLOWED_GITHUB_USER_ID`, and `SESSION_SECRET`. Locally the gate stays off until all GitHub vars are set.
- `/healthz` public; `/mcp` still Bearer (`MCP_BEARER_TOKEN`). PAT-82 reuses this identity for MCP OAuth.
- Public URLs are `https://traingles.com` (production) and `https://staging.traingles.com` (staging) — intentional spelling. Each GitHub OAuth app registers that environment's homepage and one callback, `https://<custom domain>/auth/github/callback`. GitHub allows up to 10 callback URLs; extra slots stay empty. Sign in at the custom domain.

### T-25 React Router v7 framework mode on Express (88%)
- **Decision:** Adopt React Router v7 **framework mode** with an explicit `app/routes.ts` using `route()`, `layout()`, `index()`, and `prefix()` from `@react-router/dev/routes` (not `@react-router/fs-routes` / flatRoutes). Express remains the process (`T-15`): `GET /healthz` → `POST /mcp` → GitHub OAuth gate (PAT-109 moves it) → `/api` → static assets → `createRequestHandler`. `ssr: true` so a server build exists for the handler, UI loaders/actions, and later resource routes (PAT-108). Dev is one process (`NODE_ENV=development`, port 5173) with Vite in middleware mode, so `/login` reaches Express. Production is `react-router build` → `build/client` + `build/server`, started with `NODE_ENV=production node --import tsx server/index.ts`. Unknown `/api/*` returns JSON 404, never HTML. The engine packages stay framework-independent.
- **Why:** The SPA table in `src/app/app-routes.tsx` plus a Vite proxy could not see `/login` in local dev and served SPA HTML for unknown `/api` paths in prod. Framework mode is the Remix/Epic Stack default the owner already knows; explicit route config matches [Pat's preference](https://v2.remix.run/docs/discussion/routes). `@react-router/express` is the official adapter.
- **Alternatives:** SPA mode (`ssr: false`) skips the server build, so resource routes and `createRequestHandler` HTML would not work. `flatRoutes()` conventions fight the existing Epic-ish `src/routes/` names. Bundling `server/app.ts` as the Vite SSR input would pull `better-sqlite3` into the bundle.
- **Revisit when:** PAT-108 (`/api` resource routes) and PAT-109 (auth route modules) land; React Router v8.
- **Sources (2026-11-07):** reactrouter.com framework conventions (`routes.ts`, custom Express server template); PAT-106.

### T-26 UI pages as route modules with loaders/actions (86%)
- **Decision:** Each UI page is a route module under the pathless `_app` layout. Loaders and actions call the existing Express services through `getLoadContext` (not a Vite-bundled `server/app.ts`, and not `fetch('/api')` for first paint or saves). Missing sketch/prompt/template ids and unknown paths throw HTTP 404. Authenticated `/` is the Home dashboard (PAT-217; it used to redirect to `/rolls`). Studio stays at `/dashboard`. `_auth` holds `/login`, POST `/auth/github`, `/auth/github/callback`, and `/logout` (PAT-109); Express keeps the cookie-session gate, rate limit, and GET `/auth/github` misdirect redirects. All `/api/*` resources (rolls, recipes, saved-designs, lab export, generation, sketches) are React Router resource routes (PAT-108 complete). `/healthz`, `POST /mcp`, and static `/sketches/assets` stay on Express.
- **Why:** Epic Stack's loader/action model is the point of framework mode. Passing services via `getLoadContext` keeps better-sqlite3 and the auth gate out of the React Router server bundle (T-25). Browser mutations are origin-checked (PAT-110).
- **Alternatives:** Loaders that `fetch` `/api` (extra hop, still ClientOnly-shaped); importing `sketchService` directly from route modules (bundles `server/` into Vite SSR).
- **Revisit when:** further auth UX, or the contact sheet lands.
- **Sources (2026-11-07):** PAT-107; Epic Stack pathless `_app`/`_auth` layouts; PAT-109.


### T-24 Dependabot automerge into dev (88%)
Merging a green Dependabot PR by hand adds no information: the owner reads a changelog the tests already exercised. The risky part is a breaking bump, not a click. `.github/workflows/dependabot-automerge.yml` runs after `CI` completes (`workflow_run`, default-branch context, never checks out PR code) and calls `scripts/dependabot-automerge.sh`, which squash-merges only when all of these hold:
- the PR is Dependabot's, targets `dev`, and every commit is a signed Dependabot commit (a human push, even "Update branch", opts that PR out);
- only a non-empty subset of `package-lock.json`, root `package.json`, and `packages/*/package.json` changed (GitHub Actions bumps edit the deploy path, so those stay manual);
- the four named merge gates are success on that head SHA (REST check-runs + commit statuses via `scripts/required-checks.ts`, same as T-33 — not `gh pr checks` / GraphQL), and the last staging deploy of `dev` is not red;
- then either `scripts/classify-lockfile-update.ts` finds only patch/minor bumps (**$0 fast path**, zero LLM calls), or it flags a breaking bump and `scripts/review-dependabot-bump.ts` asks DeepSeek (`deepseek-flash`, `DEEPSEEK_API_KEY`) for a strict JSON `merge`/`hold` after those gates. Fail closed: missing key, HTTP/timeout, bad JSON, or any non-`merge` → hold + SHA-deduped PR comment. Rubric favors transitive / `devDependencies` tooling with green CI; direct runtime majors stay for the owner.

Why this is safe: blast radius is staging. `main` (production) only moves through a human release PR, the deploy re-runs `verify` + `build` on `dev` and smoke-checks the public host, and a squash is one `git revert`. GitHub's native auto-merge and rulesets are unavailable on private Free repos, hence the workflow. Routine non-Dependabot PRs use the same idea with an `automerge` label (T-33). A `GITHUB_TOKEN` merge doesn't trigger the push-based Deploy, so the script dispatches `deploy.yml` itself. Kill switch: repository variable `DEPENDABOT_AUTOMERGE=off`. `pr-guard` does not flag a Dependabot lockfile-only diff, so this path still goes green.
- **Alternatives:** `dependabot/fetch-metadata` + label (third-party action, no `update-type` for security or transitive bumps, and a label step that shows as a skipped check on every human PR); a PAT merge (long-lived credential, and it would also start Deploy by itself, which we don't need); leaving every breaking bump manual (piles up transitive 0.x noise); always calling DeepSeek (wastes $ on patch/minor).
- **Hesitation:** `verify` has no browser E2E or stories, so a runtime-only UI regression from a minor bump can reach staging. DeepSeek can still mis-label an ambiguous direct bump as merge; fail-closed and the PR comment make that visible. Adding `test:e2e` to CI would close more of the gap; not done here.

### T-27 Sentry SDK: errors only, runtime DSN (88%)
PAT-104. Exception capture for the hosted Express server and the React Router UI. Checked 2026-11-07 against Sentry JS SDK v11 (Express `expressIntegration`, no `setupExpressErrorHandler`; tracing off unless `tracesSampleRate` is set). PAT-106's framework mode is in: client init is `app/entry.client.tsx` (`hydrateRoot`), SSR errors go through `app/entry.server.tsx` `handleError`.

- One Fly secret `SENTRY_DSN` per app (projects `canvas-sketch-vibe-staging` / `canvas-sketch-vibe` in org `patn-dev`). The SDK reads `process.env.SENTRY_DSN` and does not init when it is empty, so local/CI stay quiet.
- Environment from `SENTRY_ENVIRONMENT` or `FLY_APP_NAME` (`*-staging` → `staging`, otherwise on Fly → `production`). Release is `COMMIT_SHA`. `NODE_ENV=production` is true on both Fly apps, so it must not be the environment tag.
- Browser DSN is served at runtime from `GET /sentry-config` (DSN is a public key). Vite build-time `VITE_*` would bake the wrong DSN into the shared Docker image.
- Vite combined-server skips `/sentry-config` and `/debug-sentry` (with `/healthz`, `/mcp`, OAuth, `/api`) so middleware does not swallow Express routes.
- Errors only: `tracesSampleRate: 0`, no Replay, no `mcpServerIntegration` content. `beforeSend` + `dataCollection` strip cookies, `Authorization`, OAuth `code`/`state`, `ACCESS_PIN`, and similar secrets.
- Staging probe: `GET /debug-sentry` with `SENTRY_PROBE_TOKEN`, off in production. Ops: [`ops-sentry.md`](ops-sentry.md).
- **Alternatives:** Vite `VITE_SENTRY_DSN` at build (wrong for one image / two DSNs); `@sentry/react-router` (official RR framework SDK; extra tracing we do not want yet); default SDK tracing + Replay (noise and PII for a one-user app).
- **Hesitation:** source maps are not uploaded yet (`SENTRY_AUTH_TOKEN`). Staging events will point at minified client frames until that slice. Server frames are TypeScript via `tsx` and are readable enough.

### T-30 PNG decode: pngjs (92%)
PAT-76 locked `pngjs` (pure JS, no native addon) for v1 pixel sampling of an embedded PNG data URI. Limits (engine 2.3.0+ / PAT-118): ≤ 512 KiB **decoded** (outer base64 guard 699052 chars); engines 1.4.0–2.2.0 keep the frozen base64-character cap in `engines/png-v1-4-0.ts`. Also ≤ 1024×1024 px, non-interlaced. The first chunk must be a single valid IHDR (spec bit-depth/colour-type, no duplicates); dimensions/interlace/depth are rejected before `PNG.sync.read`. IDAT inflate uses `zlib.maxOutputLength = rowBytes * height` from that header. Sampling is nearest-neighbour at the triangle centre through `cover`/`contain`/`fill` (port of `resolveImageDrawRect`). JPEG/WebP, bilinear, interlaced PNG, and hosted `assets`/sharp stay later.

**Why:** the locked spec; no native compile on Cloud Agent VMs; deterministic decode. **Alternatives:** `sharp` (native, deferred), `@napi-rs/canvas` (overkill). **Revisit when:** asset storage lands or pngjs is unmaintained.

### T-31 Theme: cookie read in SSR (90%)
PAT-125. The signed-in app and the login page share one `theme` cookie: `light`, `dark`, or `system`. Missing cookie means system. The root loader reads it and sets `class` and `data-theme` on `<html>` before paint. A static script, the first child of `<head>`, applies `.dark` when the choice is system and `prefers-color-scheme: dark`, and follows later OS changes. Explicit light is a `light` class; light tokens live on `:root`, dark tokens on `.dark`. The cookie is `Path=/; Max-Age=31536000; SameSite=Lax`, and `Secure` only when `import.meta.env.PROD` so localhost keeps the choice. The sidebar control writes the cookie and toggles the class without a reload. `next-themes` is not a dependency.

**Why:** the first paint has to match the saved choice, including on the login page, which cannot run a script. A cookie the server already sees is enough; a client-only theme library flashes the wrong theme. **Alternatives:** `next-themes` (client-only, flashes); `localStorage` (invisible to the login response). **Revisit when:** a second signed-in surface needs a different default, or the cookie must be partitioned.

### T-32 Phone shell and installable PWA (90%)
PAT-129. Signed-in layout is phone-first: base styles are a 360–430px screen, then `md` 768, `lg` 1024, `xl` 1280. Below 1024 the left nav is a sheet and the right context panel is a sheet; on a phone (below 768) the right panel is a full-screen sheet sized from `window.visualViewport` (PAT-163), because a bottom drawer and a keyboard fight for the same edge. At 1024 and up the shared shell docks those edges; Lab collapses the nav to an icon rail (T-45). Open state is the cookies `sidebar_state` and `panel_right_state` (7 days, same writer as the shadcn sidebar) read in the root loader. Overlay open state is not stored. The phone chrome is a 48px top bar plus a bottom tab bar; the bottom bar hides while a text field has focus or the keyboard is open, and the left nav closes on route change. The inset sidebar stays at `lg`. `vaul` remains for the `/rolls` search sheet. The hand-written `public/sw.js` precaches the offline page, manifest, and icons, cache-first for fonts, network-first for HTML, and does not touch `/api/*`, `/mcp`, `/auth/*`, `/login`, `/logout`, or `/healthz`. It registers only on `traingles.com`, `staging.traingles.com`, and loopback (Lighthouse and Playwright). Never `*.fly.dev`. Production sends `/sw.js` with `Cache-Control: no-cache`; other client files keep the one-hour cache, and hashed `/assets` stay immutable. Login CSP is unchanged.

**Why:** Pat uses the app from his phone and wants it on the home screen. Cookies avoid a flash of the wrong docked panel. A small worker is easier to prove than Workbox, which will cache a route that was not excluded. **Alternatives:** Workbox injectManifest (more moving parts for the same bypass list); one sidebar that becomes a sheet at 768 (the editor breakpoint, and it leaves no place for roll metadata). **Revisit when:** a second installable host is added, or the worker must precache hashed JS for a real offline library.

### T-45 One nav edge, one controls edge (90%)
PAT-218. Every signed-in page uses at most one **navigation edge** and one **controls edge**. A "sidebar" is whichever edge holds the controls for the current task, not only a left strip. There are no per-page bespoke sidebars. Destinations are real routes (`/`, `/rolls`, `/rolls/starred`, `/saved-designs`, `/lab`, `/docs/*`, …); never `?view=`. Library pages keep the Slack-style left nav on desktop (with **Home** → `/`, PAT-217) and phone tabs **Rolls**, **Lab**, **Studio** (`/dashboard`), **More** (PAT-186 swapped Docs off the phone bar; Docs/Guides stay in More and desktop Learn; no phone Home tab). Lab collapses that nav to an icon rail with a right layers/design panel (phone: canvas + bottom sheet; PAT-219). Find-a-control is a command palette overlay (Cmd/Ctrl-K, `/`, header search; PAT-263 rework of PAT-220's pinned bar), later shared with chat (PAT-111) — not a third persistent edge. Docs/Guides keep a left contents list plus a sticky right "On this page" TOC on wide screens; phones use the top "On this page" menu and the "Docs menu" drawer (PAT-189 A+B, shipped). Agents follow the `responsive-route` skill; `AGENTS.md` hard-rules point here.

**Why:** Pat locked the Web App UX direction (Nov 30 2026) from the sidebar-alignment chart so later page PRs reuse one chrome pattern instead of inventing new rails. **Alternatives:** per-page custom sidebars; Cmd-K as primary app nav; `?view=` toggles inside a single path; pinned bottom composer (reverted by PAT-263). **Revisit when:** a page type needs a third persistent edge, or phone tabs stop mapping cleanly to the desktop left nav.

### T-53 Signed-in design system (86%) (PAT-233)

PAT-233. The private registry grows from the live shell, and the signed-in UI shares one token set instead of per-page Tailwind.

- Surfaces: `--surface`, `--surface-sunken`, `--surface-raised`. Hairlines: `--hairline` / `--hairline-strong` (cards, dialogs, menus, inputs use one border, not a ring plus a border). Labels: `--label`. Hover/press: `--state-hover` / `--state-active`.
- Density: `--control-height` (2.5rem), `--control-height-compact` (1.75rem), `--control-height-touch` (2.75rem / 44px). `Button` sizes `comfortable` and `compact`; `Input` uses a `density` prop (`comfortable`, `compact`, `touch`) so the native `size` attribute still works; `Select` `size` adds the same steps; `TabsList` has `density`; `Badge` adds `muted` plus sizes; `Card` variants are `raised`, `sunken`, `plain`.
- Grouping: `SectionHeader`, `PageTitle`, `FieldRow`, `ControlGroup`, `.library-page`, `.surface-group`, `.empty-state`.
- Registry: `app-header`, `app-shell`, `library-layout`, `editor-layout`, plus the grouping components. `lab-sidebar` remains installable and is documented as the older name for `app-shell`. Docs/Guides stay on the same shell without a `docs-layout` item.
- Pages: `LibraryLayout` on `/`, `/rolls`, `/rolls/starred`, and `/dashboard` (no empty right column). `EditorLayout` on `/lab` and on the sketch, prompt, and template workspaces.

**Why:** Pat asked for spacing, shadcn variants, and groupings that read as one system across the signed-in app, and for agents to install that shell from `@traingles` instead of inventing headers. **Alternatives:** a new visual theme unrelated to the warm paper palette; retiring the `lab-sidebar` name in the same change. **Revisit when:** a second product surface needs a different palette, or phone tap targets can shrink below 44px.

### T-54 Photo normalize for Lab and sketch upload (88%) (PAT-266)

PAT-266. Lab and the sketch Image panel accept HEIC/HEIF, JPEG, WebP, and PNG (including empty / `application/octet-stream` MIME with a matching extension). A shared client path (`createImageBitmap` with EXIF orientation + canvas stepped downscale) produces a recipe PNG ≤512 KiB / ≤1024 edge before Lab embeds it. Desktop HEIC falls back to `POST /api/lab/normalize-image` (`heic-decode` + `sharp`; raw multipart up to 15 MB) because the repo's sharp/libvips build decodes AVIF but not HEVC HEIC. Sketch assets still store ≤3 MB JPEG/PNG/WebP after the same HEIC conversion. Recipe schema stays PNG-only (T-30).

**Why:** iPhone Photos uploads were rejected as non-PNG and oversized; conversion must happen before the engine sees the data URI. **Alternatives:** ship `heic-to` WASM in the client bundle (~26 MB); depend on sharp HEVC (not in this binary). **Revisit when:** sharp builds include HEVC decode, or AVIF intake is required.

### T-46 Docker runtime image layers (88%)

PAT-208. Fly builds one image from `Dockerfile` for staging and production. The old runtime stage did `COPY --from=build /app /app`, so every app edit re-shipped full `node_modules` (including Playwright, Storybook, Vitest, Biome) and edits under `e2e/`, tests, or `docs/plans/` busted the build context.

- **deps:** `npm ci --ignore-scripts` with BuildKit `--mount=type=cache,target=/root/.npm`, then `postinstall`.
- **build:** full tree needed for `react-router build` (including `docs/web` and `docs/guides/**` Markdown + PNGs — Vite inlines them; never ignore guide images).
- **prod-deps:** `npm prune --omit=dev`, then reinstall locked `tsx` only (T-02: Express, MCP, and `npm run triangle` still run `.ts` sources). `better-sqlite3` / `@resvg` stay on production deps and their prebuilds.
- **runtime:** Litestream + sqlite3 first; `COPY` pruned `node_modules` as its own layer; then selective app paths (`build/`, `server/`, `shared/`, engine/MCP sources, migrations, preset fixtures, `registry/r/`, sketch examples + seed assets, `scripts/start-fly.sh`, `litestream.yml`). No `app/`, `src/`, operator docs, or test trees in the final image.

**Why:** Smaller deploys and cached rebuilds on one-line app edits without changing Fly machine size or app behavior. **Alternatives:** bundle the server to drop `tsx` (larger change); keep monolithic `COPY /app` (simple, wasteful). **Revisit when:** the server is bundled to JS, or Fly remote builder cache behavior changes.

### T-47 Studio funnel analytics (88%) (PAT-230)

Manual-first selling loop on traingles.com: attributed `$pageview` → public `GET /go/:publicationId` (`storefront_click_out`) → `order_logged` when Studio bumps a publication's `orders`. Shared props in `shared/posthog/funnel.ts` (omit nulls; never PII or full secret-bearing destination URLs). Server capture uses `posthog-node` (`server/posthog.ts`) with the same token/host helpers as PAT-229; click-outs prefer the PostHog cookie `distinct_id`, else `publication:<id>`; order events always use `publication:<id>` so the owner's signed-in id does not fake a person funnel. No new tables, no in-app checkout. **Why:** ad blockers drop client click beacons; property breakdowns answer the 1-day check without buyer identity. **Revisit when:** checkout or a real buyer id exists.

### T-49 Public offer-angle landings (88%) (PAT-231)

Reusable marketing page at `/o/:slug` (and `/o/:slug/image.png`) outside the signed-in `_app` shell. Reads campaign variant copy + offer facts + featured roll PNG. Signed-out: only `landingPublished` variants on `active`/`completed` campaigns; drafts/unknown 404 (never login redirect). Signed-in owner previews drafts at the same path with a “Preview · not live” banner (`noindex`; live is indexable). Auth gate allows GET/HEAD under `/o` **after** the session cookie (unlike `/s`, which early-skips session) so preview can detect sign-in. CTA goes through `/go/:publicationId` with standard UTMs + `referral_tag` appended on the destination and first-party click increments. Brand wordmark only (`trAIngles`); no Studio nav. **Why:** one real public path per angle feeding Gumroad/Etsy without in-app checkout. **Revisit when:** traffic splitting or a public gallery of landings.

### T-33 Opt-in squash auto-merge into dev (85%)

PAT-128. The repeated engine-PR checklist (green checks, frozen engines and existing goldens untouched, no lockfile or workflow diff, squash, staging curl, Linear close) is deterministic. GitHub should do it.

- **`pr-guard`** (`.github/workflows/pr-guard.yml`, `scripts/pr-guard.ts`) diffs `origin/dev...HEAD`. It fails when an older `v*`, `rng-v*`, `svg-v*`, `color-v*`, or `image-v*` file is modified, deleted, or renamed, except an additive `does not support` throw or the one-way PAT-118 PNG import retarget (removed `../image/png-data-uri.js`, added `./png-v1-4-0.js`; the reverse and any added live import fail). The current `ENGINE_VERSION` files may change. Existing paths under `test/__goldens__/` and `fixtures/` may not; new files may. Release PRs (`dev` → `main`) skip the guard.
- **Infra** (lockfile, `Dockerfile`, `fly.toml`, `.github/workflows/**`, `reference/**`) warns and does not fail CI. Auto-merge refuses those PRs until the label `infra-reviewed` is present. Dependabot lockfile-only PRs stay exempt (T-24).
- **Auto-merge** is the label `automerge`. `.github/workflows/dev-automerge.yml` wakes on that label via same-repo `pull_request` (not `pull_request_target` — GitHub's Dec 2026 default Actions policy blocks `pull_request_target` on public repos with `startup_failure` and zero jobs unless an event policy allowlists it; PAT-249), plus when CI / branch flow / pr-guard / a non-Actions check suite (GitGuardian) completes. Unused `status` and `pull_request_review` triggers were dropped (PAT-412). A pre-checkout gate exits when there is no open `automerge`-labeled PR into `dev`; known non-`dev` bases are filtered in the job `if`. Concurrency is per PR/head (`cancel-in-progress: false`) so unrelated PRs do not serialize and a merge + linked-issue close is not aborted mid-flight. It checks out `dev` (never the PR head), re-runs the guard in `merge-gate` mode, and squash-merges when `verify + build`, `branch flow`, `pr-guard`, and `GitGuardian Security Checks` are success. Skipped or neutral on those four does not count. A cancelled duplicate check run (cancel-in-progress) is ignored when a later non-cancelled run with the same name exists (`scripts/required-checks.ts`). The automerge job is not a gate, so it does not wait on itself. Gates are read from REST `commits/{sha}/check-runs` and `commits/{sha}/status` (`checks: read`, `statuses: read`). `gh pr checks` is not used: its GraphQL `statusCheckRollup` is denied to this `GITHUB_TOKEN`, and treating that empty result as "not ready" exited 0 on green PRs (PAT-131). An unreadable read fails the job after three attempts. After merge, `close-linked-issue.ts` retries if the pulls API lags on `merged` and logs each close/skip. The last staging deploy must not be red. Then it dispatches Deploy. **No GitHub approving review** (and no `DEV_REVIEWER_BOT` / independent-writer check) is required for non-infra PRs; drafts and PRs labeled `self-heal`, `local-experiment`, or `no-automerge` still hold, and body text “no automerge” / “hold for owner … review” is honored (PAT-408). `gh pr merge --auto --squash` is the same opt-in once *Allow auto-merge* exists. `main` is never auto-merged.
- **Staging smoke** (`scripts/staging-smoke.sh`) runs after the staging deploy against `https://staging.traingles.com` only: `/healthz` commit, `/login` 200 with a Content-Security-Policy header, unauthenticated `POST /mcp` 401 with `WWW-Authenticate: Bearer`, `/sentry-config` staging + release (DSN not printed), `/debug-sentry` 404, cross-site `POST /api/sketches` 403 with no `Set-Cookie`, signed-out `/`, `/rolls`, `/api/rolls`, and public `/sw.js` plus `/manifest.webmanifest` (200, no redirect). It retries until the commit is up (about 3 minutes), then fails the Deploy run.
- **Production smoke** (inline in `.github/workflows/deploy.yml` after a `main` deploy) polls `https://traingles.com/healthz` for the deployed commit for about 3 minutes (18 × 10s; raised from 6 × 10s / ~60s in PAT-207). Staging's fuller contract script is unchanged.
- **Linear:** PR bodies include `Fixes PAT-xxx` (builder template and `create-pr` skill).

**Why this shape:** rulesets and *Allow auto-merge* returned 403 on 2026-11-13 (Free private repo; the token also cannot change repo settings). A failing infra check would leave the workflow PR red until a human label, so infra blocks auto-merge instead and CI stays green. The merge script on `dev` is the trusted copy, so a PR cannot weaken the gate that merges it.

**Revisit when:** the repo is on GitHub Pro or public. Import `.github/rulesets/dev.json` (squash only) and `main.json`, and turn on Allow auto-merge. The label workflow can stay as the opt-in.

### T-34 Lab preview in the browser (88%)

PAT-71. `/lab` edits a recipe in the right panel and previews it in the page with `generate` + `renderSvg` from `@canvas-sketch-vibe/triangle-core`, debounced 160ms. The last good SVG stays up when the recipe is invalid. Save and Re-roll are `POST /api/rolls`, which parses again, checks the item budget and the released engine, generates, then `saveRecipe` and `addRoll`. The client does not import `./png` or `./store`. Frozen engines 1.4.0 and later reach `node:zlib` through `png-data-uri.ts` (2.3.0+) or the frozen `png-v1-4-0.ts` (1.4.0–2.2.0), so the client bundle (and Storybook) resolve both modules to `src/lib/browser-png-data-uri.ts`, which throws if a pixel recipe is previewed. Node tests, SSR, and `POST /api/rolls` keep the real decoder. PAT-257 uses the existing `POST /api/lab/export` SVG response to preview recipes with an embedded PNG. The server validates the PNG and uses the pinned engine, and the browser cancels stale requests when the draft changes. A preset or stored recipe is loaded by the Lab loader, which lists fixture names and descriptions.

**Why:** the ticket asks for a live browser preview, and rewriting frozen engines to drop the PNG import would change files that must stay frozen. **Alternatives:** preview via a server PNG (extra round trip, and the ticket says client `generate`); a browser inflate of the real decoder (pixel is out of scope for Lab v1, and a second decoder can drift). **Revisit when:** Lab edits pixel fill or stroke.

### T-57 Lab high-density raster preview (88%) (PAT-366)

Recipes with up to 20,000 polygons (`LAB_INLINE_SVG_ITEM_CEILING`, including visible paint lists) stay on the fast inline SVG path; embedded-PNG recipes below it keep the server SVG path. Above 20,000 items, Lab requests a server PNG from `POST /api/lab/export` (`format: "png"`, `includeMetadata: false`, width capped at 1080 px), debounced 400 ms, and aborts stale requests on every edit so out-of-order frames cannot land. The PNG blob URL renders in the same `LabStage`/`PanZoomCanvas` frame as SVG, with a non-blocking “Updating preview…” badge while pending. The 20,000-item dead-end warning is removed; the server/engine still enforces the real 200,000-item budget and its error is shown for recipes over it. Save/Export still render full canvas size. No schema, engine, scene, DB, or frozen-file change.

**Why:** full parity with blend modes, filters, and image layers without 20k+ DOM polygons or a second renderer. **Alternatives:** client `<canvas>` renderer (must reproduce strokes, blend modes, frames, filters faithfully); Web Worker + `OffscreenCanvas` (more code for the same parity risk). **Revisit when:** server PNG round-trip latency makes dense editing sluggish, or the canvas renderer reaches SVG/PNG parity.

### T-43 Shared pan/zoom canvas (88%)

PAT-192. Lab, Focus, and Board render through one app-layer `PanZoomCanvas` (`src/components/canvas/pan-zoom-canvas.tsx`) on the existing `react-zoom-pan-pinch` 4.4.0 dependency. It owns `fitOnInit`, wheel/trackpad/touch pinch, click/Space/middle-drag pan, double-click fit, and one 44px toolbar with a visible scale readout (zoom out, zoom in, fit, reset to 100%). Lab passes the recipe's true pixel frame as unscaled content, `minScale` below 1, and a `fitKey` of `width×height` so an aspect chip re-runs fit after the size observer settles. The transform is view-only: export and save still use `recipe.canvas`. **Alternatives:** React Flow/tldraw (node-graph editors; the stage is one artboard, not a graph); a Lab-only `TransformWrapper` (duplicates three wrappers); a second default aspect (PAT-188 already sets 9:16 1080×1920). **Revisit when:** the optional `/rolls` canvas needs editing or graph semantics, or the library loses these gestures.

### T-36 Labeled agent-build Ralph loop (88%) (PAT-141)

Event-only GitHub Actions workflow (`.github/workflows/agent-build.yml`): label `agent-build` on an issue or same-repo PR (or `workflow_dispatch` with an issue number) runs OpenCode CLI `@opencode/cli@2.3.2` with `opencode run --standalone --auto --archived --format json` against DeepSeek `deepseek/deepseek-flash` (`opencode.json`, key from `DEEPSEEK_API_KEY` only). [`scripts/agent-loop.ts`](../scripts/agent-loop.ts) is the Ralph harness: prompt = ticket + `AGENTS.md`, eval = `npm run verify` + `npm run build`, caps = 8 iterations / $2 estimated (peak Flash rate card, or OpenCode `step_finish.cost`) / stop after two consecutive failures on the same check with an issue comment. Success publishes `agent/<ticket>` (fresh from `dev` each run): stale remote heads without an open PR are overwritten with `git push --force-with-lease` against the fetched SHA; an existing open PR is updated instead of `gh pr create`; a head that already has a merged PR switches to `agent/<ticket>-<run_id>`. Immediately before `automerge`, the loop merges latest `origin/dev` into the PR branch (merge commit, not rebase); a conflict skips the label, comments on the PR, and fails the job (PAT-210). Per-run JSON summary is a workflow artifact and job summary. Collaborator write+ required; fork heads refused. Docs: [`agent-build.md`](agent-build.md).

PR title skips a duplicate `{ticket}:` prefix when the issue title already has it. The body comes from the shared `.github/pull_request_template.md` (What this does / Why / Linear / How it was tested); after checks pass, one extra model call fills it from the diff and issue, and the builder keeps `Fixes <ticket>` plus a collapsed Agent-build details block. If the filled sections are empty, the body uses the issue's first paragraph + diffstat, then the title. No period/first-sentence truncation; paths and inline code stay exact. The workflow feeds the title via `--title-file` and `gh` gets the body via `--body-file`, so bash never command-substitutes backticks in titles (PAT-155, PAT-157).

**Why:** cheapest buildable stage toward a repo-orchestrated loop (PAT-140) without burning Cursor/Grok weekly quota; reuses existing CI gates and automerge. Stable `agent/<ticket>` keeps one PR per ticket across Actions re-runs (force-with-lease over a per-run branch name). **Alternatives:** Cursor cloud agents per ticket (cost/pool); a cron sweeper (rejected — event trigger only); always `agent/<ticket>-<run_id>` (works, but duplicates PRs for the same ticket). **Revisit when:** stage 3 leash (PAT-143) needs richer telemetry, or OpenCode major changes CLI flags.

### T-58 Agent-bench scoreboard (86%) (PAT-142)

Frozen bench set under `evals/agent-bench/` (four synthetic `BENCH-0N` tickets with broken starters + Vitest pass commands). [`scripts/agent-bench.ts`](../scripts/agent-bench.ts) applies a break, runs the stage 1 Ralph loop with `--skip-pr` (or `--oracle` / `--dry-run` for harness smoke), appends JSONL rows to `evals/agent-bench/results/scoreboard.jsonl`, and uploads a summary artifact. Trigger is label `eval-bench` or `workflow_dispatch` only — no cron, no production deploy. Caps: 8 iterations / $2 per ticket, **$8 per full bench run** (declared + enforced), $10 / UTC month from scoreboard history. Baseline file ships as PLACEHOLDER rows until Pat runs `--write-baseline` with `DEEPSEEK_API_KEY`; dry-run/oracle must not pin metrics. Reproducibility tolerance: **±1 ticket** pass-count or **±15%** total USD vs the pinned baseline (`summarizeBenchRun`). Docs: [`agent-bench.md`](agent-bench.md).

**Why:** stage 1 had no yardstick; stage 6 (PAT-146) needs a fixed metric before self-improving the harness. **Alternatives:** reuse real Linear tickets (non-deterministic, risk frozen engines); cron nightly bench (rejected — spend + PAT-140 event-only rule); invent baseline numbers in git (rejected — honesty). **Revisit when:** coverage_delta is collected for real, or the bench set outgrows the $8 run cap.

### T-37 Hosted monitoring: Sentry DSN + Fly Grafana (88%)
PAT-104. Exception capture is Sentry; machine/proxy health and log search are Fly's managed stack. Checked 2026-11-07 against [Fly Sentry docs](https://fly.io/docs/monitoring/sentry), [Fly metrics](https://fly.io/docs/monitoring/metrics), [log search](https://fly.io/docs/monitoring/search-logs), and the live org:

- `fly ext sentry create --app canvas-sketch-vibe-staging` returns `createAddOn Sentry is no longer accepting new Fly.io integrations`. The Sentry partnership post is deprecated (August 2026). Existing Fly-provisioned projects (`patn-dev-stack`, `epic-pppaaattt-c2a6`, `emma-app-6496`, plus stagings) still list and still have `SENTRY_DSN`. Org `patn-dev` now also has `canvas-sketch-vibe-staging` and `canvas-sketch-vibe`, with `SENTRY_DSN` on both Fly apps.
- Reuse that Fly-SSO Sentry org (`patn-dev`): projects created in the UI; `fly secrets set SENTRY_DSN=…` on each app (same env var the old extension injected). Do not open a second Sentry org unless SSO is dead.
- Grafana: [fly-metrics.net](https://fly-metrics.net) is already the org dashboard (built-in `fly_edge_*` / `fly_instance_*` / `fly_volume_*`, ~15 day retention, no extra charge). Grafana log search is 7 days, beta, free during beta. Fly's managed Grafana has **no alerting**.
- Alerts: Sentry issue/uptime rules → Linear. Sentry → Slack needs the Team plan (we are on free) and is skipped; a custom Sentry-webhook route may add Slack (`#alerts-traingles`) later. No Sentry GitHub App: `goodeats` is already linked to another Sentry org and the free plan blocks sharing, so no suspect commits or GitHub linking for now. Grafana Cloud (or a self-hosted Grafana scraping `https://api.fly.io/prometheus/<org>/`) only if we want PromQL-threshold alerts. No Fly Log Shipper until 7-day search is not enough.

SDK shipped as T-27 (`@sentry/node` + `@sentry/react`, runtime `/sentry-config`). Source maps remain a later slice. Ops: [`docs/ops-sentry.md`](ops-sentry.md). Plan: [`docs/plans/self-healing.md`](plans/self-healing.md).
- **Alternatives:** Grafana Cloud as the primary dashboard (duplicates fly-metrics.net); new sentry.io signup (splits orgs); `fly ext sentry create` (API rejects it).
- **Hesitation:** Fly-SSO Sentry plan is **free** (confirmed 2026-11-23), so retention is limited and Sentry → Slack stays skipped. Architecture is the same.

### T-38 Incident-fix loop: Cursor Automations → PR to `dev` (82%)
PAT-105. A new Sentry issue on **staging** starts a Cursor Cloud Agent (Automations Sentry *Issue created* trigger, or the marketplace "Investigate Sentry issues" template). The agent diagnoses, writes a regression test, opens a PR to `dev` labeled `self-heal`, and Slacks the link. **It never merges.** Production Sentry only notifies. The owner merges from GitHub Mobile / Cursor iOS. Saturday human path: `@Cursor` in Slack on the automation message or Linear issue (Sentry → Slack is skipped on the free plan; bot-posted `@Cursor` mentions are unreliable, so they are not the auto-router).

Why not the other coders: Seer Autofix does not follow this repo's `verify` / kebab-case / `dev` base and is a paid Sentry add-on (price model changing 2026-12-08). Copilot coding agent needs Copilot Pro+, not Copilot Free, and also does not know the skills. A Grok Bot / BDK Slack coordinator is a hosted service this one-person app does not need. GitHub Actions + Cursor API is the fallback if Automations has no Sentry trigger on this plan. Grafana alerts never open code PRs (no stack trace).

pstack / "software factory" here means the invariants (one owner per PR, proof via `verify`, human only on merge), not a coordinator bot. Plan: [`docs/plans/self-healing.md`](plans/self-healing.md). Agent rule: [`docs/agent-access.md`](agent-access.md).
- **Alternatives:** Seer opens the PR; Seer RCA then Cursor; Sentry Slack → `@Cursor`; Actions webhook; Copilot; Grok Bot.
- **Hesitation:** Automations Sentry triggers have not been exercised on this repo yet. First forced-error drill is the revisit.

### T-50 Export orchestrator (88%) (PAT-237)

CLI, hosted HTTP, and MCP were assembling PNG/SVG/plot export with two copies of the same SVG width regex and three disagreeing pixel-width caps. One Node-only `exportRoll()` returns structured artifacts on top of the existing render wrappers; callers only choose format and write or return them. Generic width uses `parseExportPixelWidth` (64–4096); print stays on `resolvePrintSize`. Omit-width returns stored PNG bytes; resize still goes through `generatePinned`. Exported from `@canvas-sketch-vibe/triangle-core/png` so the browser bundle does not pull `@resvg`.

### T-42 Print export (88%) (PAT-87, extended PAT-267)

Printing is an **export transform**, not a recipe or engine capability. One `resolvePrintSize` normalizer maps a preset (`8x10`, `11x14`, `12x18`, `16x20`, `18x24`, `24x36`, `mug-11oz`, `iphone-case`, `sticker-5x5` in; `a4`, `a3` mm) **or** a custom `[width, height]` with `units` (`in`/`mm`) and `orientation` (`portrait`/`landscape`, which swaps the trim) through physical units × DPI to pixels; `renderPrintSvg` wraps the frozen engine SVG with a print viewBox, a background rectangle through the bleed/mark margin, and optional crop marks. The CLI, hosted HTTP query adapter, and MCP `get_roll_image` all call that one helper, so their output pixels and real-unit SVG attributes cannot drift. The art keeps its composition with `contain` inside the trim, matching the legacy sketch exporter (`src/features/preview/export/canvas2d-export.ts`), so a 9:16 roll on 3:4 paper gets background bands rather than a crop or a new recipe margin. SVG export writes real units on the root (`width="18in"`); PNG export writes the matching pixels (never an upscale of the stored `1080×1920` preview). The hosted endpoints take `?size=&units=&orientation=&dpi=&bleed=&crop=`; `size` is a preset id or `WxH` (e.g. `8.5x11`, `210x297mm`).

PAT-267 adds Printful product masters and a shared **Print Export** catalog (`shared/rolls/print-export-presets.ts`) consumed by the Export Sheet on Rolls, Lab, and Studio Artwork / Offer. Product filenames use a slug (`poster-18x24`) instead of raw `WxH`. In-process PNG rasterization is capped at `PRINT_PNG_MAX_PIXELS` (~80 MP) for the 1 GB Fly host; oversized PNG requests fail with a clear message while master SVG still downloads. 24×36 @ 300 DPI (~78 MP) stays under that cap.

The print side cap remains the recipe canvas maximum (20,000 px per side). The generic `width` export keeps its existing 4096 cap, and stored PNGs, scenes, recipes, engine files, and DB migrations are untouched.

- **Why:** a physical preset must be reproducible from the stored roll's pinned engine, and an export-only wrapper avoids the engine/margin work that would change stored output. `contain` is the repo's established export behavior. Product presets belong in one shared sheet so Studio / Lab / Rolls cannot drift.
- **Alternatives:** stretch to the paper (distorts grids), cover/crop the art (changes composition), add margin fields to the recipe (needs a new engine), raise the generic 4096 width cap (changes an existing contract), silo Printful presets to Studio only (violates the generalization principle).
- **Revisit when:** margin/inset placement lands as a recipe feature, prints need more than 20,000 px per side, or Fly RAM forces streaming/tiled PNG for 24×36+.

### T-40 Private shadcn registry `@traingles` (88%) (PAT-187)
Host a private shadcn-compatible catalog named `traingles` so agents and later surfaces install shared rolls UI (sidebar, card, contact sheet, theme) instead of inventing new chrome. Root `registry.json` lists items with paths into the live app (`src/features/rolls/…`, theme helpers). `npm run registry:build` writes flattened JSON under `registry/r/` (not `public/`). Express serves `GET /r/{name}.json` with Bearer `REGISTRY_TOKEN` after `/healthz` and `/mcp` and before the GitHub gate; missing or wrong token is 401 JSON. Pat sets the Fly secret; never commit it. `components.json` points `@traingles` at `https://staging.traingles.com/r/{name}.json`. Do not submit to the public shadcn index. Operator note: [`docs/registry.md`](registry.md).

**Why:** the CLI has no GitHub session cookie, so a static Bearer matches hosted MCP; keeping JSON out of `public/` stops `clientAssets` from leaking the catalog. **Alternatives:** public `public/r` (leaks); GitHub-session gate (breaks the CLI); a separate registry host (extra infra). **Revisit when:** a second public catalog is needed, or install targets diverge from live app paths.

### T-41 MCP resources, `resource_link`, and the make-art prompt (88%) (PAT-88)

Roll assets stay on the app's existing HTTPS routes instead of a second store. The MCP server registers a roll resource template at `<public origin>/api/rolls/{rollId}.{format}` (PNG and SVG), lists the newest 50 rolls in `resources/list`, and reads any stored roll by id in `resources/read`. The PNG is the stored roll PNG; the SVG is re-rendered with the roll's exact engine pin, matching `/api/rolls/:id.svg` and the `/lab` roll views. Recipes are `triangle://recipes/{recipeId}` resources returning the saved JSON. The same allowlisted Markdown the app renders under `/docs` and `/guides` is listed ahead of the rolls as `triangle://docs/<slug>` (`text/markdown`), from `IN_APP_DOC_FILES`; a generated snapshot at `shared/docs/in-app-doc-markdown.json` (regenerate with `npm run sync:doc-markdown`) keeps the hosted runtime from needing a `docs/` tree, and a sync test fails on drift. `roll` and `get_roll_image` add `resource_link` blocks to those HTTPS URIs; a `save: false` preview has no stored asset, so no link. A `make-art` prompt (`idea`, `preset`) mirrors the make-art skill and first-image guide. The origin is `APP_ORIGIN` when set; otherwise hosted requests use the request Express already builds with `trust proxy` (so Fly's TLS edge gives `https://<public host>`), and stdio uses `http://localhost:5173`. The direct URL is still behind the GitHub session; MCP `resources/read` is the token-authenticated path.

**Why:** the routes, auth, and `/lab` already exist, so links and resources need no new Fly secret or asset store. Docs live at the source of truth but ship as a snapshot so the runtime image stays free of operator docs and a docs read costs no filesystem dependency. **Alternatives:** inline base64 only (heavy and truncated by clients); a separate asset CDN (new infra); custom `triangle://` URIs for links (a client could not open the app's asset); reading `docs/` from the runtime image (would copy operator-doc trees and break the current deploy boundary). **Revisit when:** images move to a separate asset host, MCP moves to per-user OAuth and needs signed links, or `resources/list` needs cursor paging.

### T-44 Share links (90%) (PAT-94)

A share is one row in `roll_shares`: a 128-bit `base64url` slug primary key, one roll (unique FK, cascade on roll delete), `include_recipe`, and timestamps. The slug is the capability; there is no account check on the public side and no public list of slugs. `/s/<slug>` and `/s/<slug>/image.png` are GET/HEAD-only and skip the GitHub gate and the Vite middleware, but they are separate React Router routes, not an exemption for `/api`, `/lab`, or `/mcp`. The page serves the roll's stored PNG bytes with OG image meta. Seed and recipe JSON are omitted from the loader data unless the publisher turned `includeRecipe` on. Publishing inserts or updates only the share row; the roll, seed, pin, and PNG are never rewritten. Revoking deletes the row, so the slug 404s. Signed-in `/shares` lists live links and `/api/rolls/:rollId/share` publishes (`POST`) or revokes (`DELETE`). Migration is `0008_roll-shares` (after `0007_collections-keywords`).

- **Why:** a finished piece needs a copyable link that works signed out, without a public gallery or a second auth system.
- **Alternatives:** signed query token on `/rolls/:id` (leaks the app shell and all its APIs); folder of exported PNGs (no revoke); public gallery with hidden routes (still an index).
- **Revisit when:** multi-user accounts, expiring links, or collections arrive (PAT-183), or a share needs to survive a roll deletion.

### T-39 MCP list cursors and payload budgets (88%) (PAT-84)

App-level pagination, not protocol pagination: MCP protocol `cursor` applies to `tools/list` and `resources/list`, not custom tool result lists. `list_rolls` and `list_recipes` accept an opaque base64url keyset cursor and return `nextCursor`. The roll cursor is the same `(createdAt, id)` shape as the hosted `/rolls` feed; recipes use `(updatedAt, id)`. The store decodes and validates both, so a tampered value is a normal tool error (`isError`) rather than a crash, and the same contract works over stdio and Streamable HTTP.

Payload bounds are hard limits at the tool boundary, not suggestions. `roll` rejects `count × width` > 8192 preview pixels before generating; that keeps 8×512 and 4×1024 working while cutting the worst case (8×4096) by 4×. Hosted `sequence` stops rendering at 8 MiB of returned PNG/GIF bytes; input frames already had a 48-frame / 2 MiB / 32 MiB decoded cap. Remote HTTP uses 384px `roll` previews by default (stdio stays 512px) because the main cost is bytes over the wire. Docs: [`docs/recipes.md`](../recipes.md); skill: `make-art`.

One cap sits outside the tool, at the hosted transport (PAT-156, PAT-151, PAT-271). [`packages/triangle-mcp/src/http.ts`](../packages/triangle-mcp/src/http.ts) sets `maxRequestBodySize` explicitly to `MCP_HTTP_MAX_REQUEST_BODY_BYTES` (4 MiB, the SDK default value). A single `POST /mcp` body over that gets a 413 before any tool runs. Express refuses a declared `Content-Length` over the cap before `handler.fetch` (same JSON-RPC 413 as the SDK), skips `100 Continue` for that POST, and discards leftover body bytes so a client mid-write still reads the 413. That 4 MiB body budget is separate from the 32 MiB decoded-frame total: inline base64 and the JSON around it share the body, and base64 is 4/3 the decoded size (~3 MiB of decoded inline frames in practice), so a frame set that fits the decoded caps can still 413. https URL frames are fetched server-side and do not count toward the body, which is the documented way to send larger sets; PAT-88's stored references are the next step. `createServer` also sets `maxToolInputElements` to `MCP_MAX_TOOL_INPUT_ELEMENTS` (300000), above the densest legitimate call that still fits the body (inline `recipe.base.scene`; GHSA-46jr-4wx8-v453). The `sequence` tool description and schema state the same 4 MiB inline limit. HTTP tests cover over-limit 413 (Expect: 100-continue, no body), a tiny-send-buffer write while 413 is in flight, over-limit tool-input elements, and an at-limit `sequence` success.

- **Why:** once PAT-80 exposes the server over HTTP, unbounded lists and multi-PNG results are remote timeout/DoS risks; a documented bound gives the model a fixable error instead of a dropped connection.
- **Alternatives:** protocol pagination (does not cover custom tool results); offset/limit cursors (unstable when matching rows change); deriving `count` from width alone (the response size is `count × width`).
- **Revisit when:** PAT-88 links stored frames instead of inlining them, or remote MCP needs per-user cursors and its own quota.

### T-48 App vs recipe persistence (90%) (PAT-245)

`packages/triangle-core` owns the headless recipe engine and the recipe/roll domain only (`recipes`, `recipe_revisions`, `rolls`, `RecipeStore`, `openStore` / `openMigratedSqlite`). Hosted Studio, auth, share, and saved-design tables and store classes live in `server/persistence/` behind `openAppStore()` / `AppStore`. Both layers share one SQLite file (`data/art.sqlite` / `ART_DB_PATH`) and the existing Drizzle migration chain in `packages/triangle-core/migrations/` (`0000`–`0010` stay byte-identical). `drizzle.config.ts` lists both schema paths. MCP, CLI palette commands, and Express use `openAppStore`; recipe-only tests can keep `openStore`.

- **Why:** triangle-core was documented as a headless recipe engine but owned hosted app persistence; lifting keeps the package boundary honest without splitting the portable DB.
- **Alternatives:** a second SQLite file (breaks shared FKs and backup); a new workspace package (extra surface for the same files); leaving stores in triangle-core (rejects the headless boundary).
- **Revisit when:** multi-tenant DBs or a second SQLite file becomes necessary.

---

### T-51 Languages and file types (92%) (PAT-250)

- **Decision:** Hand-written code is TypeScript only (`.ts` / `.tsx`), run with the repo's existing `tsx` / `node --import tsx` after install. Cheap CI gates that must run *before* `npm ci` (`pr-guard`, docs-only detect, deploy reuse, automerge shell helpers) use `node --experimental-strip-types` so they need no `node_modules`. Repo scripts under `scripts/` were converted from `.mjs`. `npm run check:structure` fails on new `.js`/`.mjs`/`.cjs`, new shell, or any extension outside `ALLOWED_EXTENSIONS`, unless the path is on `PATH_ALLOWLIST` / `EXTENSIONLESS_ALLOWLIST` with a reason. Doc: [`languages-and-file-types.md`](languages-and-file-types.md); Cursor rule: `.cursor/rules/languages-and-file-types.mdc`.
- **Why:** Agents kept adding vanilla JS scripts next to a TypeScript codebase; one allowlist + CI check encodes the rule. Pre-install gates cannot `node --import tsx` (PAT-250 CI red on #255).
- **Exceptions:** `public/sw.js` (browser service worker, no TS build for `public/`); five `scripts/*.sh` Actions/Fly wrappers; `Dockerfile` / `LICENSE` (extensionless).
- **Scripts typecheck:** `tsconfig.scripts.json` (progressive typing: `strict: false` for the migrated scripts; tighten as they are edited). Wired into `npm run typecheck`.
- **Revisit when:** a tool truly requires committed JS beyond `public/sw.js`, scripts typing is tightened to `strict: true`, or Node makes strip-types stable / drops the flag.

---

### T-52 Page head and generative favicon (88%) (PAT-215)

- **Decision:** `shared/favicon.ts` builds a 32px SVG with three random triangles in the engine palette. The root loader turns it into a `data:image/svg+xml` URI, and `app/root.tsx` keeps the first href for the life of the document (loader data can refresh on client navigation). Non-share routes use `pageMeta()` in `src/lib/page-meta.ts` for `trAIngles` titles plus the manifest description and default `og:title` / `og:description`. `/s/:slug` and `/o/:slug` keep their own meta and real `og:image`; PWA/Home Screen PNGs stay static and there is no default `og:image`.
- **Why:** the tab gets a fresh generative mark on refresh/new tab without hydration mismatch, and every page has usable titles/sharing defaults without inventing a social image.
- **Alternatives:** one static favicon (no generative mark); client `useEffect` generation (flash before the icon appears); a `/favicon.svg` route (extra request and cache semantics).
- **Revisit when:** the favicon must be a cacheable URL, or non-share pages need a default social image.

### T-55 Local changed-file test selection (88%) (PAT-348)

- **Decision:** Targeted Vitest runs may shorten the local inner loop (~2–6s per file, ~16–20s with full `check:structure` + `lint` + `typecheck` vs ~221s full `npm run verify`), but they are never proof. `npm run verify` + `npm run build` remain the commit, CI, and agent-loop gate. Always fall back to full verification for config/manifest/workflow/infra/fixture/unknown paths, zero-test selections, cross-project importers (`shared/**`, `packages/triangle-core/**`, `server/app.ts` fan-out), and `app/`/route/E2E/story changes. Local server/UI unit tests need a fresh `npm run build` when `build/` already exists.
- **Why:** measured on 4 vCPU/Node 24 (2026-12-21), full verify is dominated by MCP `server.e2e.test.ts` (~83s) and core E2E files, while a single unit file is ~2s; static import data shows single-file runs miss 8–88 dependents across projects and route files can have zero unit tests. Keeping `verify`/CI/agent-loop intact preserves PAT-305 failed-stage attribution, retry excerpts, and the operator-docs-only skip.
- **Alternatives:** build a changed-file selector now (risk of stale build, missed cross-workspace dependents, and config paths); split/skip slow E2E in `verify` (loosens the gate). Both are left for PAT-143 or a later tested selector.
- **Revisit when:** a tested dependency-graph selector with a full-verify fallback default exists, or E2E hotspots are optimized.

---

### T-56 Artwork store extraction boundary (88%) (PAT-345)

- **Decision:** after PAT-334's publication persistence extraction, the next boundary is **collections** behind the existing `store.artwork.*` API: add `CollectionStore` in `server/persistence/collection-store.ts`, construct it on `AppStore`, and keep `ArtworkStore`'s seven collection methods as delegates. Offers, campaigns, landing reads, and dashboard reads stay in `ArtworkStore` for now. No schema or migration changes. Full map: [`docs/plans/artwork-store-extraction.md`](plans/artwork-store-extraction.md).
- **Why:** collections are the smallest remaining domain (two tables, seven methods), have no publication/campaign dependencies, need no cross-domain transaction, and already have an isolated regression suite (`collection-store.test.ts`); offers and campaigns still share publication/offer/landing lookups and should wait.
- **Alternatives:** extract offers next (pulls in publication/campaign detail reads and shared offer helpers); extract campaigns next (largest fan-out, six-table landing read); split landing or dashboard reads into stores (read-only, no write ownership); stop now (leaves the 1,707-line multi-domain class).
- **Revisit when:** offers/campaigns extraction is scheduled, a shared roll-projection query is needed by a second extracted store, or the extraction touches services, routes, or schema.

---
## Watchlist

| Item | Why it matters | Check |
| ---- | -------------- | ----- |
| `node:sqlite` stable | Zero-dependency SQLite (T-10) | Node release notes |
| `@resvg/resvg-js` 2.7 stable | PNG renderer health (T-07) | GitHub releases |
| Drizzle 1.0 | Migration format (T-16) | Drizzle blog/releases |
| TypeScript 7 JS API | Drop the `@typescript/typescript6` alias (T-20) | TS release notes, react-docgen-typescript |
| Oxlint type-aware rules (via tsgo) | Could change T-19 | OXC releases |
| `simplex-noise`, `ulam-prng` | Noise and position-based bases (size by y, fades) | npm downloads, releases |
| `@napi-rs/canvas` | Fallback rasterizer / Canvas 2D in Node | npm, releases |
| `npm audit` dev-only leftovers | `braces` DoS (no fixed release) via `shadcn` CLI; old `esbuild` via `drizzle-kit`'s `@esbuild-kit`. Both dev CLIs; the offered fixes are downgrades | `npm audit`; drizzle-kit 1.0 drops `@esbuild-kit` |
| MCP spec / SDK | Next revision after `2026-07-28`; SDK v2 minors | modelcontextprotocol.io changelog, SDK releases |
| Fly Sentry extension | `create` is retired; `list`/`dashboard` still work for old apps (T-37) | `fly ext sentry create`; fly.io/docs/monitoring/sentry |
| fly-metrics.net alerting | Managed Grafana still has no alert rules (T-37) | fly.io/docs/monitoring/metrics *Alerting* |

## Review log

| Date | Reviewer | Changes |
| ---- | -------- | ------- |
| 2026-10-17 | agent | Initial decisions T-01–T-15, suggestions S-01–S-04, trade-offs X-01–X-02, watchlist. |
| 2026-10-17 | agent | Added S-05 from the first `stack:report` run. Implemented T-01–T-09 and T-12 in `packages/triangle-core` (`pure-rand` 8.4, `@resvg/resvg-js` 2.6.2, `commander` 15). Shared `zod` resolved to 4.6.7 (minor; legacy `verify` passes). |
| 2026-10-17 | owner + agent | Owner accepted S-01–S-05 → T-16–T-20. Implemented T-17–T-20 (Node 24, Storybook 10.6, Vitest 5, TS 7 + TS 6 alias, Vitest-only tests, Biome). T-16 lands with storage. T-09 updated to Vitest 5. Added S-06 (Cloud Agent Node 24). |
| 2026-10-18 | agent | Implemented T-16 (store slice): drizzle-orm 0.45.4, drizzle-kit 0.31.11, better-sqlite3 13.0.3. X-02 unchanged (no scene JSON stored yet). |
| 2026-10-18 | agent | T-11 revised: MCP SDK v1 → v2 (`@modelcontextprotocol/server` 2.3.1) to target spec 2026-07-28; legacy clients still served. Added S-07 (contact sheet). `npm audit fix` applied (semver-compatible); dev-only leftovers on the watchlist. |
| 2026-12-20 | agent | T-11 HOLD (PAT-316): bump `@modelcontextprotocol/server` and `@modelcontextprotocol/client` to ^2.6.0. No adoption of experimental `ext/skills`, `ext/events`, or `ext/tasks`. |
| 2026-12-21 | agent | T-55 (PAT-348): document local changed-file test-selection timings, missed dependents, config/unrecognized fallback rules; verify/CI/agent-loop unchanged. |
| 2026-10-18 | agent | Added T-22 (Fly.io + Litestream 0.5.17 → Tigris; `busy_timeout = 5000` on the store) and T-23 (Basic auth gate, `basic-auth` 3). GitHub Free: one repo-level `FLY_API_TOKEN` (no environments), and the production deploy checks that `main` came from `dev`. |
| 2026-10-26 | owner + agent | T-23 revised: the Basic auth dialog is replaced by a full-page PIN login (`cookie-session` 2.1, `express-rate-limit` 8.7); `basic-auth` removed. |
| 2026-11-07 | agent | T-11 + T-23: hosted Streamable HTTP MCP at `POST /mcp` (PAT-80). Static Bearer; browser gate does not apply to `/mcp`. |
| 2026-11-07 | owner + agent | T-23 revised (PAT-99): PIN page replaced by GitHub OAuth restricted to `ALLOWED_GITHUB_USER_ID`. Epic-style auth tables in `art.sqlite`. |
| 2026-11-07 | owner + agent | T-23: public host is `traingles.com` (intentional spelling). OAuth apps register only the custom-domain homepage and callback. GitHub allows up to 10 callbacks; we register one. |
| 2026-11-07 | agent | T-11: stream MCP responses, exact origin match, auth before parse, `handler.close()` on shutdown (#57 spec review). |
| 2026-11-07 | owner + agent | T-25 (PAT-106): React Router v7 framework mode, explicit `app/routes.ts`, Express host. |
| 2026-11-07 | agent | T-26 (PAT-107): UI pages as route modules with loaders/actions, pathless `_app`/`_auth`, real HTTP 404s. `ClientOnly` removed. |
| 2026-11-07 | agent | T-27: Sentry SDK errors-only (`@sentry/node` + `@sentry/react`), runtime `/sentry-config`, staging `/debug-sentry`. Client init in `app/entry.client.tsx` after PAT-106. |
| 2026-11-07 | agent | T-37 (Sentry DSN + Fly Grafana; `fly ext sentry create` is retired) and T-38 (Cursor Automations incident-fix PRs to `dev`, never auto-merged). Plan: `docs/plans/self-healing.md`. Rebased 2026-11-22 onto `dev` after T-25/T-26 were taken by React Router.
| 2026-11-07 | agent | T-23 (PAT-110): Epic Stack 035 CSRF — SameSite=Lax + no mutating GET + origin allowlist middleware; OAuth state/PKCE in AuthStore; login honeypot; `redirect_uri` from canonical origin. |
| 2026-11-07 | agent | T-23 HOLD: each deploy trusts only its own canonical origin; origin-guard logs sanitize scheme+host (never Referer/Origin query); malformed/`null`/multi-value Origin rejected in production. |
| 2026-11-22 | agent | T-23 HOLD (PAT-138): allow `Sec-Fetch-Site: same-origin` even when `Origin` is `null`/missing (plain HTML login form POST); auth pages use `Referrer-Policy: same-origin`. |
| 2026-11-22 | agent | T-11 HOLD (PAT-137): hosted MCP `sequence` tool. Reuses `runSequenceFromFrames` / `encodeGifBytes`. Inline frames (base64/data-URI/https) with SSRF-safe fetch; caps 48 / 2 MiB / 32 MiB. `jpeg-js` 0.4.4 + `pngjs` 7.0.0 exact pins in `triangle-mcp` for JPEG→PNG at the boundary (recipe engine stays PNG-only, T-30). |
| 2026-11-07 | agent | T-28 (PAT-83 Slice A, **interim**): certified engine pairs for resize until exact engine pinning with retained historical engines. X-02 narrowed to incompatible/major pairs only. Engine 1.1.0 (PAT-100 `match-stroke`). T-27 is Sentry on #66. |
| 2026-11-07 | agent | T-29 (PAT-83, was X-02): exact engine SemVer pinning, retained implementations, dispatcher, missing-version errors, opt-in upgrade. T-28 superseded. Migration is `0003_revision-engine-version` after #69 `0002_oauth-attempts`. |
| 2026-11-07 | agent | T-30 (PAT-76): `pngjs` 7 for engine 1.4.0 pixel-basis PNG data URIs. Rebased onto PAT-115 (#73, engine 1.3.0). |
| 2026-11-07 | agent | T-30 HOLD: parse IHDR and reject oversized/interlaced PNGs before `PNG.sync.read`; bound IDAT with `zlib.inflateSync({ maxOutputLength })`. |
| 2026-11-10 | agent | T-30 HOLD follow-up: reject duplicate/misplaced IHDR and invalid bit-depth/colour-type before inflate; decoded bitmap must match the validated header. |
| 2026-11-13 | agent | T-31 (PAT-125): `theme` cookie read in the root loader and the login HTML. Removed `next-themes`. Self-hosted Geist and Geist Mono. |
| 2026-11-14 | agent | T-32 (PAT-129): phone-first `AppPanels`, docked panels at 1024, vaul drawer on the phone, installable PWA on traingles.com and staging only. |
| 2026-11-14 | agent | T-33 (PAT-128): `pr-guard`, opt-in squash auto-merge into `dev`, staging smoke including the public service worker and manifest. Rulesets stay parked on Free. |
| 2026-11-14 | agent | T-33 (PAT-131): dev automerge reads REST check runs and fails when they stay unreadable, and wakes when the last required check completes. |
| 2026-11-14 | agent | T-34 (PAT-71): Lab previews with client `generate` + `renderSvg`. The browser bundle stubs PNG decode so frozen engines can load; pixel preview stays on the server. |
| 2026-11-22 | agent | T-35 (PAT-134): engine 2.2.0 trait lock from `recipe.base`; `rolls.scene_json` via `0005_roll-scene-json`; skip stream rule; hosted `base.rollId` deferred (PAT-139). |
| 2026-11-22 | agent | T-35 (PAT-139): hosted `roll` / `sequence` / `save_recipe` and `POST /api/rolls` resolve `base.rollId` to `rolls.scene_json` before generate; exactly one of `scene` / `rollId`; no schema/engine/DB change. |
| 2026-11-22 | agent | T-36 (PAT-141): labeled `agent-build` workflow; OpenCode + DeepSeek Flash capped Ralph loop; per-run JSON summary artifact. |
| 2026-11-22 | agent | T-36 HOLD: re-runs reuse `agent/<ticket>` with `--force-with-lease` / open-PR update; merged heads get `agent/<ticket>-<run_id>`. |
| 2026-11-26 | agent | T-36 HOLD (PAT-155): agent-build PR title avoids duplicate `KEY:`; body is `## What this does` + Linear/source links + collapsed Agent-build details. |
| 2026-11-27 | agent | T-36 HOLD (PAT-157): shared `.github/pull_request_template.md`; loop fills it with one extra model call from the diff + issue, keeps paths/inline code intact, and falls back to issue paragraph + diffstat. |
| 2026-11-27 | agent | T-36 HOLD (PAT-157): `--title-file` + `gh --body-file` so bash/`gh` never eat backticks in titles or bodies (PR #121 regression). |
| 2026-12-08 | agent | T-36 HOLD (PAT-210): before `automerge`, merge latest `origin/dev` into the PR branch (merge commit, not rebase); conflict skips the label, comments on the PR, and fails the job. |
| 2026-12-15 | agent | T-36 HOLD (PAT-300): `from-local` + existing `origin/agent/<slug>` resumes that branch with `--resume` (verify first; fix-only `buildFixPrompt`; `--max-diff-lines` cap; skip `automerge` for `local-experiment`; clear handoff labels on finish). |
| 2026-12-15 | agent | T-36 HOLD (PAT-300 review): failure comments require `<!-- agent-local-failure -->` from `goodeats` only; missing remote branch escalates (no fresh `dev` rebuild); resume diff cap stages with `git add -A` + `--cached`. |
| 2026-11-26 | agent | T-39 (PAT-84): opaque `cursor`/`nextCursor` on MCP `list_rolls` and `list_recipes`; `roll` count × width budget 8192 px; hosted `sequence` output budget 8 MiB; remote preview default 384px. |
| 2026-11-27 | agent | T-39 (PAT-156): keep the MCP SDK's 4 MiB `maxRequestBodySize` (413 before tools run) and document it as a transport cap separate from the 32 MiB decoded frames; inline base64 + JSON share the body, so https URL frames are the way to send larger sets. No `maxRequestBodySize` override. |
| 2026-11-30 | agent | T-39 (PAT-151): set `maxRequestBodySize` (4 MiB) and `maxToolInputElements` (300000) explicitly on the hosted MCP server (GHSA-46jr-4wx8-v453). Align `sequence` description/schema with the 4 MiB inline body cap; keep 32 MiB for https-fetched decoded frames. |
| 2026-12-13 | agent | T-39 HOLD (PAT-271): Express rejects a declared `Content-Length` over 4 MiB before the SDK, skips `100 Continue` for that `POST /mcp`, and discards leftover body bytes. Tests use `Expect: 100-continue` without writing a body, plus a tiny `SO_SNDBUF` write. |
| 2026-11-27 | agent | T-32 HOLD (PAT-163): phone right panel is full-screen and sized from `visualViewport`; bottom tab bar hides while a text field is focused or the keyboard is open; left nav closes on route change. `vaul` stays for the search sheet. |
| 2026-11-28 | agent | T-40 (PAT-187): private `@traingles` shadcn registry at `GET /r/{name}.json` with Bearer `REGISTRY_TOKEN`; build output under `registry/r/` so `clientAssets` cannot leak it. |
| 2026-11-28 | agent | T-41 (PAT-88): roll PNG/SVG as MCP resources at the app's `/api/rolls/:id.png`/`.svg`; `resource_link` blocks from `roll`/`get_roll_image`; `make-art` prompt. |
| 2026-11-28 | agent | T-42 (PAT-87): export-only physical print presets with DPI, 0.125 in bleed, and crop marks. `renderPrintSvg` wraps the frozen engine SVG (contain inside trim, background through the margin); the SVG root uses real units. Print cap is the 20,000 px recipe canvas max; generic `width` stays 4096. No schema, engine, scene, DB, or stored-PNG change. |
| 2026-12-06 | agent | T-50 (PAT-237): unified `exportRoll()` for CLI/HTTP/MCP; shared pixel-width validator and `sizeSvg`; no frozen-engine or generate() change. |
| 2026-11-28 | agent | T-43 (PAT-192): shared `PanZoomCanvas` for Lab/Focus/Board over `react-zoom-pan-pinch`; `fitOnInit`, `minScale < 1`, view-only transform so export/save keep `recipe.canvas`. |
| 2026-11-28 | agent | T-44 (PAT-94): unlisted `/s/<slug>` share links for rolls (migration `0008_roll-shares`); 128-bit slug is the capability, GET/HEAD-only bypass of the GitHub gate, stored PNG plus OG meta, recipe/seed only on opt-in, revoke deletes the slug. No public index. |
| 2026-12-01 | agent | T-26 HOLD (PAT-109): `/login`, POST `/auth/github`, `/auth/github/callback`, `/logout` moved into `_auth` route modules; AuthStore/session reused; Express keeps cookie gate + GET `/auth/github` misdirect; `allowedActionOrigins` from APP_ORIGIN at runtime. |
| 2026-12-01 | agent | T-45 (PAT-218): document one-nav-edge / one-controls-edge layout rule in `AGENTS.md`, `responsive-route` skill, and this file. Docs/Guides TOC + phone "On this page" already shipped (PAT-189 B). No product UI change. |
| 2026-12-01 | agent | T-46 (PAT-208): slim Fly runtime image — BuildKit npm cache, prune devDeps (keep `tsx`), separate `node_modules` vs app COPY, tighter `.dockerignore` while keeping in-app docs/guide images for build. |
| 2026-12-02 | agent | T-47 (PAT-230): Studio funnel v1 — `$pageview` attribution, `/go/:publicationId` → `storefront_click_out`, `order_logged` via `posthog-node`; property breakdown not unique-user funnel; no new tables. |
| 2026-12-02 | agent | T-48 (PAT-245): lift Studio/auth/share/saved-design schema + stores into `server/persistence/`; triangle-core keeps recipe/roll; same `art.sqlite` + migrations `0000`–`0010` untouched. |
| 2026-12-02 | agent | T-49 (PAT-231): public `/o/:slug` landings + `/o/:slug/image.png`; auth-gate allowlist; `/go` appends UTM/referral and increments clicks; Studio view/copy landing link. |
| 2026-12-06 | agent | T-21 (PAT-206): cut duplicate Actions minutes — deploy reuses same-tree green verify; CI operator-docs pass-through (not workflow paths-ignore); branch-flow/pr-guard cancel-in-progress. |
| 2026-12-26 | agent | T-21 (PAT-411): `dev` → `main` release PRs reuse exact-SHA green `verify + build` via `scripts/ci-release-reuse-verify.ts`; fall back to full suites when missing. |
| 2026-12-06 | agent | T-32 HOLD (PAT-216): `/login` inherits the root layout's PWA head tags because PAT-109 moved it under React Router; manifest `start_url` moves to `/` now that PAT-217 made Home real; new `pwa` skill owns manifest/worker/install work. |
| 2026-12-06 | agent | T-33 HOLD (PAT-249): ignore cancelled duplicate required checks; label trigger uses same-repo `pull_request` instead of blocked `pull_request_target`. |
| 2026-12-08 | agent | T-51 (PAT-250): TypeScript-only sources; convert `scripts/*.mjs` → `.ts`; languages/file-types allowlist in `check:structure`; doc + Cursor rule. |
| 2026-12-12 | agent | T-52 (PAT-215): generative 3-triangle tab favicon from the root loader; `pageMeta()` for `trAIngles` titles + default description/OG; share/landing meta and static PWA icons unchanged. |
| 2026-12-12 | agent | T-53 (PAT-233): shared surface/hairline/density tokens, shadcn density variants, and registry layouts `app-header`, `app-shell`, `library-layout`, `editor-layout`. `lab-sidebar` stays the older shell name. |
| 2026-12-12 | agent | T-54 (PAT-266): shared photo normalize (HEIC/JPEG/WebP/PNG → ≤512 KiB PNG); Lab client-first + `heic-decode` server fallback; sketch HEIC intake. |
| 2026-12-21 | agent | T-57 (PAT-366): Lab previews recipes above 20,000 items with a debounced server PNG (`POST /api/lab/export`, max 1080 px wide, `AbortController`) instead of freezing the last SVG; removes the dead-end 20k warning. No schema, engine, scene, DB, or frozen-file change. |
| 2026-12-21 | agent | T-29 (PAT-347): documented why frozen engine snapshots remain the default and the pinned recipe + seed compatibility evidence required before revisiting a future-only alternative. Deferred; no code, fixture, or golden change. |
| 2026-12-21 | agent | T-56 (PAT-345): plan next artwork-store extraction after publications — collections next behind existing store API (`CollectionStore`), offers/campaigns/landing/dashboard stay; transaction ownership, shared queries, callers, and regression tests documented in `docs/plans/artwork-store-extraction.md`. No code moves or schema changes. |
| 2026-12-22 | agent | T-58 (PAT-142): frozen `evals/agent-bench/` tickets + JSONL scoreboard; `eval-bench` label / workflow_dispatch only (no cron); caps 8 / $2 / ticket, $8 / bench, $10 / month; baseline placeholders until paid `--write-baseline`. T-52 stayed the favicon decision already on `dev`. |
| 2027-01-01 | agent | T-66 (PAT-489 / PAT-130 decision): optional `retile_gif.removeBackground` via on-server U²-NetP + `onnxruntime-node`; checksum-pinned weights; Fly memory 1gb → 2gb; no paid API/secrets. Mask helper left reusable for later source-image removal. |
| 2026-12-26 | agent | T-33 HOLD (PAT-412): pre-checkout eligibility gate + per-PR concurrency; drop unused `status`/`pull_request_review` wakes; filter known non-`dev` bases; retry/log linked-issue close after GITHUB_TOKEN squash. |
