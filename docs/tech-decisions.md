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
| T-11 | MCP | Official TypeScript SDK **v2** (`@modelcontextprotocol/server`), spec `2026-07-28`, stdio first | 90% | Remote/HTTP access needed; next spec revision |
| T-12 | Units | Original percent + basis vocabulary; v1 size basis `canvas-width` / `canvas-height` | 80% | Containers or margins arrive |
| T-13 | DB file | `data/art.sqlite`, git-ignored, `ART_DB_PATH` override | 80% | Multi-machine sync needed |
| T-14 | UI E2E | Playwright (already in repo) | 90% | — |
| T-15 | HTTP | Keep Express 5; mount engine routes on it | 80% | Server is rewritten |
| T-16 | DB query + migrations (was S-01) | Drizzle ORM + drizzle-kit | owner | Drizzle 1.0 stable changes the migration format |
| T-17 | One test runner (was S-02) | Vitest everywhere; legacy tests in a node `unit` project | owner | — |
| T-18 | Node version (was S-03) | Node 24 LTS (`.nvmrc`, `engines`, npm 11 `allowScripts`) | owner | Node 26 becomes LTS |
| T-19 | Lint + format (was S-04) | Biome 2 (`npm run lint`, part of `verify`) | owner | Need type-aware rules Biome lacks (e.g. `no-floating-promises`) |
| T-20 | Major upgrades (was S-05) | TypeScript 7 `tsc` + TS 6 API alias; Vitest 5; Storybook 10.6 | owner | Tools ship TS 7 API support (drop the TS 6 alias) |
| T-21 | CI | GitHub Actions: `npm ci` → `verify` → `build` on every PR and push to `main` | 90% | Deploy workflows land (S-09), or CI time hurts |
| T-22 | Local backup | `npm run backup`: SQLite online backup of the store + legacy `sketches/my`/assets to `ART_BACKUP_DIR` | 80% | Hosted store becomes the source of truth (X-03) |
| S-06 | Cloud agent Node 24 | Make Cloud Agent VMs run Node 24 by default | 55% | Owner call; environment change |
| S-07 | Contact sheet | `/lab` route in the existing app first; MCP App later | 60% | Owner call; next UI slice |
| S-08 | Hosting | Cloudflare Workers (static assets + API) + D1 + R2, behind Cloudflare Access | 70% | Owner call; [deployment plan](plans/deployment.md) |
| S-09 | Environments + release | Staging auto-deploys on merge to `main`; production = approved promote of the same commit; PR previews as staging version aliases | 70% | Owner call; lands with S-08 |
| S-10 | Worker HTTP framework | Hono for the Worker API (T-15 Express stays for the local legacy server) | 65% | Owner call; lands with S-08 |
| X-01 | Live preview in `/lab` | Inline SVG vs Canvas 2D vs Three.js | 45% | Building `/lab` |
| X-02 | Store scenes? | Store scene JSON per roll vs regenerate from recipe + seed + engine | 45% | Building storage |
| X-03 | Where saved art lives once hosted | Hosted store is the source of truth vs local-first with push sync | 45% | Building CLI/MCP remote mode (deployment plan slice 5) |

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
- **Decision:** the official TypeScript SDK v2, `@modelcontextprotocol/server` 2.3 (~7.6M/wk, the SDK's stable line), in `packages/triangle-mcp`. It implements the current spec revision **2026-07-28** (stateless: no `initialize`, per-request `_meta` envelope, mandatory `server/discover`) and, through `serveStdio`, still serves 2025-era clients that open with `initialize`. Most hosts still speak 2025-11-25, so dropping legacy would lock them out.
- **Not v1:** `@modelcontextprotocol/sdk` 1.32 (~39M/wk) tops out at 2025-11-25; v2 replaces it.
- **Schemas:** tool inputs are Zod. Recipe arguments are `z.unknown()` carrying the recipe's JSON Schema as metadata, so models see the full shape while `parseRecipe` does the validation (any supported `schemaVersion`, readable errors) and the store saves the JSON as given. Results carry `structuredContent` + `outputSchema`; images are PNG content blocks.
- **Proof:** `test:mcp` spawns the real server and connects a client pinned to `2026-07-28` (pinning fails if the server can't speak it) and a default legacy client. MCP Inspector 2.11 CLI also lists and calls the tools.
- **Sources (2026-10-18):** modelcontextprotocol.io/specification/versioning ("current protocol version is 2026-07-28") and the 2026-07-28 changelog; ts.sdk.modelcontextprotocol.io/v2 (protocol versions, tools, errors, stdio, testing); npm registry.

### T-12 Units: keep the original vocabulary
- **Decision:** `size: { min, max, format: 'percent' | 'pixel', basis: 'canvas-width' | 'canvas-height' }`, `line: { width, format, basis: 'size' | 'canvas-width' | 'canvas-height' }`. `size` is the triangle's side length (circumradius = size / √3), matching the original. When a stroke is drawn, the size shrinks by `lineWidth/2 + 2 × miter overhang` so outlines fit, matching the original.
- **Why:** matches the owner's prior work and the original renderer, so old pieces translate directly. `width`/`height` bases come back when containers exist (an additive change, no schema bump).

### T-13 DB file location
- **Decision:** `data/art.sqlite` (git-ignored), overridable with `ART_DB_PATH`. Portable: copy the file to move everything, images included.

### T-14 Playwright, T-15 Express
- Already in the repo and community standards; no reason to churn.

### T-16 Drizzle ORM + drizzle-kit for storage (was S-01)
- **Decision:** Drizzle (~28M/wk) for typed queries and generated migrations over `better-sqlite3`, using SQLite generated columns (`generatedAlwaysAs`) for attributes pulled out of the stored recipe JSON.
- **Implemented (2026-10-18):** `drizzle-orm` 0.45 + `drizzle-kit` 0.31 (stable line; 1.0 is beta), `better-sqlite3` 13 (prebuilt binaries ship in the package, so its `node-gyp` install script stays blocked by npm 11). Schema in `src/store/schema.ts`, SQL in `migrations/`, `npm run db:generate -w @canvas-sketch-vibe/triangle-core -- --name <kebab>`. A store E2E test fails when `schema.ts` and the migrations disagree.
- **Watch:** Drizzle 1.0 (in beta) changes the migration folder format; applied migrations are never edited (see `versioning` skill).

### T-17 One test runner: Vitest (was S-02)
- **Decision:** the 47 legacy test files import `describe`/`it`/`test` from `vitest` and keep `node:assert/strict`, so the swap was import-only. A `unit` project (node environment) in `vite.config.ts` covers `src/`, `shared/`, `server/`; `npm run test:unit` runs it. `check:structure` rejects `node:test` imports.
- **Found on the way:** the old `tsx --test` globs skipped `shared/templates/*.test.ts`; those 29 tests now run (172 → 201) and pass.

### T-18 Node 24 LTS (was S-03)
- **Decision:** `.nvmrc` = `24`, `"engines": { "node": ">=24" }`. npm 11 blocks dependency install scripts by default, so `package.json` `allowScripts` names the two that need them (`esbuild`, `msw`). Native modules (`@resvg/resvg-js`, later `better-sqlite3`) use prebuilt binaries and need no scripts.
- **Note:** Cloud Agent VMs still put Node 22 first on `PATH`; see S-06.

### T-19 Biome 2 for lint + format (was S-04)
- **Decision:** `@biomejs/biome` 2.5 (pinned exact, as Biome recommends). `npm run lint` = `biome ci .` and is part of `verify`; `npm run lint:fix` = `biome check --write .`. Style matches the existing code: 2 spaces, single quotes, semicolons, no trailing commas, line width 110 (the width with the least churn when measured against 80/100/120/140).
- **Scope:** `src`, `shared`, `server`, `packages`, `scripts`, `.storybook`, root `*.ts`. Engine fixtures and goldens are excluded (frozen). Vendored shadcn `src/components/ui` is format-only.
- **Legacy relaxations:** in `src/`, `useExhaustiveDependencies`, `useSemanticElements`, `useKeyWithClickEvents`, `noArrayIndexKey` are warnings, because fixing them changes React behavior in code the spike may retire. `noImplicitAnyLet` is off repo-wide (TS strict types evolving `let` already). New code should not add warnings.
- **Blame:** the bulk format commit is listed in `.git-blame-ignore-revs` (`git config blame.ignoreRevsFile .git-blame-ignore-revs`).
- **Alternatives:** ESLint 9 + typescript-eslint has full type-aware rules and the biggest plugin ecosystem; Oxlint is fastest but lint-only. Revisit if a type-aware rule becomes necessary.
- **Sources (2026-10-17):** pkgpulse Biome vs ESLint vs Oxlint 2026; biomejs.dev comparison.

### T-20 Major upgrades: TypeScript 7, Vitest 5, Storybook 10.6 (was S-05)
- **TypeScript:** TS 7 (native compiler) has no JavaScript compiler API yet, which `react-docgen-typescript` (Storybook docs) and other tools need. Following Microsoft's side-by-side guidance, `typescript` is an npm alias of `@typescript/typescript6` (API consumers get TS 6) and `@typescript/native` is TS 7, which provides the `tsc` binary used by `npm run typecheck`. `tsc6` is available to compare. TS 7 removed `baseUrl`; `paths` were already relative, so it was deleted.
- **Vitest 5 + Storybook 10.6:** Storybook 10.6's Vitest addon supports Vitest 5. Upgraded with `npx storybook@10.6.2 upgrade` (migrated `.storybook/main.ts` to `getAbsolutePath`). Fixing the story test run surfaced a real bug: the Vite dev proxy for `/sketches/assets` captured source imports of example images (`?import`); it now bypasses those.
- **Verified:** `verify`, `build`, `build-storybook`, `test:stories` (87), server smoke.
- **Revisit:** when Storybook/docgen support the TS 7 API, drop the TS 6 alias.

### T-21 CI: GitHub Actions running `verify` + `build`
- **Decision:** `.github/workflows/ci.yml` runs `npm ci`, `npm run verify`, `npm run build` on Node from `.nvmrc`, for every PR and every push to `main`. A newer push cancels the older run on the same ref.
- **Why:** the repo is on GitHub, and `verify` is already the definition of done; CI makes it a merge gate instead of a habit. Playwright and Storybook browser tests stay out of the required check for now (Chromium install time); add them as a separate job once UI changes need them.
- **Owner step:** require the `verify + build` check on `main` (branch protection).

### T-22 Local backup: `npm run backup`
- **Decision:** `scripts/backup-art.mjs` writes `<ART_BACKUP_DIR>/<timestamp>/` (default `data/backups`) with `art.sqlite` taken through SQLite's online backup API (`better-sqlite3` `db.backup`), so it is consistent even while the CLI or MCP server writes. It also copies the legacy editor's git-ignored `sketches/my/` and uploaded `sketches/assets/<id>/`.
- **Why:** saving art starts before hosting exists, and every saved file was git-ignored with no copy. A plain `cp` of a SQLite file mid-write can capture a torn page; the backup API cannot. Pointing `ART_BACKUP_DIR` at a synced folder gives an off-machine copy with no new account.
- **Verified (2026-10-18):** snapshot of a 3-roll DB lists the same rolls, and `export-roll` from the snapshot is byte-identical to the original PNG.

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

### S-08 Hosting: Cloudflare Workers + D1 + R2 behind Access (70%)
- **Recommendation:** one Worker serves the Vite build as static assets and `/api/*`; D1 holds recipes, revisions, and roll rows (same Drizzle schema); R2 holds roll PNGs and uploads; Cloudflare Access guards every hostname (owner login, service token for CLI/MCP/CI). Workers Paid ($5/month). Plan and evidence: [`plans/deployment.md`](plans/deployment.md).
- **Measured (2026-10-18):** `0000_init.sql` applies unchanged to local D1, generated columns included. `@resvg/resvg-wasm` 2.6.2 renders PNGs byte-identical to `@resvg/resvg-js` 2.6.2 (2,500 and 10,000 items), 2–3× slower (334/730 ms vs 123/363 ms), which is over the Free plan's 10 ms CPU and fine on Paid.
- **Hesitation:** it's a real port: async store with a D1 + R2 backend (D1 has no interactive transactions; rows cap at 2 MB, so PNGs move to R2), resvg-wasm, and a Worker API. Print-size rasters exceed the 128 MB isolate memory and stay in the local CLI.
- **Alternatives:**

| Option | For | Against |
| ------ | --- | ------- |
| **Workers + D1 + R2** (lean) | Owner's preference; per-PR preview URLs, instant rollback, D1 Time Travel (30 days), R2 zero egress, Access built in, ~$5/month | Port work above |
| Fly.io (Node + volume) + Litestream → R2, Cloudflare DNS/Access in front | Runs today's Express + `better-sqlite3` + native resvg unchanged | One machine and volume per env to operate; Litestream to run; not Cloudflare hosting |
| Cloudflare Containers running the Node server | Unchanged code on Cloudflare | Container disk is ephemeral, so the SQLite file still needs D1/R2; no Version URLs for Durable Object-backed Workers |

- **Sources (2026-10-18):** developers.cloudflare.com D1 limits, Workers limits, Pages → Workers migration guide, Version URLs; npm downloads: `wrangler` ~17.3M/wk (4.151), `@resvg/resvg-wasm` ~2.4M/wk, `@cloudflare/vitest-pool-workers` ~1.7M/wk.

### S-09 Environments and release flow (70%)
- **Recommendation:** two Wrangler environments with separate D1/R2 (`art-staging`, `art-production`). Merge to `main` → apply migrations to staging → deploy staging → smoke check. Production is a manual promote of the **same commit** through a GitHub `production` environment with a required reviewer. PRs upload a staging version with `--preview-alias pr-<n>` (no migrations). Deploys run in GitHub Actions (`cloudflare/wrangler-action`) so CI gates them and migrations run before code.
- **Hesitation:** Workers Builds (Cloudflare's Git integration) has less YAML, but it runs outside the GitHub check that gates merges, and migrations would need a second place. PR previews share staging data.

### S-10 Worker HTTP framework: Hono (65%)
- **Recommendation:** Hono 4 (~44.8M/wk) for the Worker API: built on the fetch API, first-class on Workers, typed routes. T-15 (Express) stays for the local legacy server.
- **Hesitation:** two HTTP frameworks in one repo until the legacy server is retired or ported.

## Trade-offs (owner decides)

### X-01 Live preview renderer for `/lab` (45%)
| Option | For | Against |
| ------ | --- | ------- |
| Inline SVG of the engine's output | Same artifact as export; zero new code | Slows past ~50k elements in the DOM |
| Canvas 2D renderer in the browser | Fast at 100k+ items; matches the original | A second renderer to keep identical to SVG |
| Three.js (existing preview) | Path to 3D | Heaviest; current runtime is tied to the legacy model |

Lean: inline SVG first, add Canvas 2D only if counts make it slow.

### X-02 Store scene JSON per roll? (45%)
| Option | For | Against |
| ------ | --- | ------- |
| Store scene JSON | Exact record, survives engine changes | ~1 MB per 10k items |
| Regenerate from recipe + seed + engine version | Tiny rows | Needs the old engine version to reproduce exactly |

Lean: store PNG + recipe revision + seed + engine version (plan D4); store scene JSON only for starred rolls.

### X-03 Where saved art lives once hosted (45%)
| Option | For | Against |
| ------ | --- | ------- |
| Hosted store is the source of truth; CLI/MCP save through `ART_API_URL` | One library for local Cursor, cloud agents, and `/lab`; D1 Time Travel covers every save | Needs network; local renders upload PNGs |
| Local-first `art.sqlite`, `triangle push` to hosted | Works offline; no change to today's flow | Two copies drift; cloud agents still lose unsaved work |

Lean: hosted as the source of truth once slice 5 lands, with the local file kept for offline work and imported with `triangle push`.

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
| `@resvg/resvg-wasm` parity with `resvg-js` | Hosted rolls must match local ones (S-08) | Same-version pairs; slice-1 byte-compare test |
| `npm audit` dev-only leftovers | `braces` DoS (no fixed release) via `shadcn` CLI; old `esbuild` via `drizzle-kit`'s `@esbuild-kit`. Both dev CLIs; the offered fixes are downgrades | `npm audit`; drizzle-kit 1.0 drops `@esbuild-kit` |
| MCP spec / SDK | Next revision after `2026-07-28`; SDK v2 minors | modelcontextprotocol.io changelog, SDK releases |

## Review log

| Date | Reviewer | Changes |
| ---- | -------- | ------- |
| 2026-10-17 | agent | Initial decisions T-01–T-15, suggestions S-01–S-04, trade-offs X-01–X-02, watchlist. |
| 2026-10-17 | agent | Added S-05 from the first `stack:report` run. Implemented T-01–T-09 and T-12 in `packages/triangle-core` (`pure-rand` 8.4, `@resvg/resvg-js` 2.6.2, `commander` 15). Shared `zod` resolved to 4.6.7 (minor; legacy `verify` passes). |
| 2026-10-17 | owner + agent | Owner accepted S-01–S-05 → T-16–T-20. Implemented T-17–T-20 (Node 24, Storybook 10.6, Vitest 5, TS 7 + TS 6 alias, Vitest-only tests, Biome). T-16 lands with storage. T-09 updated to Vitest 5. Added S-06 (Cloud Agent Node 24). |
| 2026-10-18 | agent | Implemented T-16 (store slice): drizzle-orm 0.45.4, drizzle-kit 0.31.11, better-sqlite3 13.0.3. X-02 unchanged (no scene JSON stored yet). |
| 2026-10-18 | agent | T-11 revised: MCP SDK v1 → v2 (`@modelcontextprotocol/server` 2.3.1) to target spec 2026-07-28; legacy clients still served. Added S-07 (contact sheet). `npm audit fix` applied (semver-compatible); dev-only leftovers on the watchlist. |
| 2026-10-18 | agent | Deployment plan: implemented T-21 (CI) and T-22 (`npm run backup`). Added S-08 (Cloudflare Workers + D1 + R2 + Access), S-09 (staging/production release flow), S-10 (Hono), X-03 (hosted vs local source of truth); T-13's "multi-machine sync" trigger is now tracked by X-03. Measured D1 schema compatibility and resvg-wasm PNG parity. |
