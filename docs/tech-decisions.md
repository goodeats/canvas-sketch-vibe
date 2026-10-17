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
| T-09 | Engine tests | Vitest 4: CLI E2E (spawn the real CLI) + golden SVGs via `toMatchFileSnapshot` + fixture sweep | 80% | S-02 decided |
| T-10 | SQLite driver | `better-sqlite3` | 80% | `node:sqlite` leaves release candidate and Node 24 is pinned (S-03) |
| T-11 | MCP | `@modelcontextprotocol/sdk` (official), stdio transport first | 90% | Remote/HTTP access needed |
| T-12 | Units | Original percent + basis vocabulary; v1 size basis `canvas-width` / `canvas-height` | 80% | Containers or margins arrive |
| T-13 | DB file | `data/art.sqlite`, git-ignored, `ART_DB_PATH` override | 80% | Multi-machine sync needed |
| T-14 | UI E2E | Playwright (already in repo) | 90% | — |
| T-15 | HTTP | Keep Express 5; mount engine routes on it | 80% | Server is rewritten |
| S-01 | DB query + migrations | Drizzle ORM + drizzle-kit | 70% | Decide when storage is built |
| S-02 | One test runner | Move legacy `test:unit` from `node:test` to Vitest | 65% | Owner call |
| S-03 | Node version | Pin Node 24 LTS (`.nvmrc` + `engines`) | 70% | Owner call; environment change |
| S-04 | Lint + format | Biome 2 | 60% | Owner call |
| S-05 | Major upgrades | TypeScript 5.9 → 7, Vitest 4 → 5 | 60% | Owner call; after the engine slice lands |
| X-01 | Live preview in `/lab` | Inline SVG vs Canvas 2D vs Three.js | 45% | Building `/lab` |
| X-02 | Store scenes? | Store scene JSON per roll vs regenerate from recipe + seed + engine | 45% | Building storage |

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
- **Why:** Vitest is the community-standard TS test runner and already installed (`^4.1.7`). File snapshots are mature in Vitest; `node:test` snapshots are still experimental.
- **Note:** the legacy app's `test:unit` stays on `node:test` until S-02 is decided; `check:structure` enforces the split.

### T-10 SQLite driver: better-sqlite3
- **Why:** mature, maintained (13.x, Aug 2026), ~11M/wk, synchronous API (right for a local file), prebuilt binaries. `node:sqlite` is still Release Candidate (Stability 1.2) on Node 24.15+, prints an experimental warning on our Node 22.14, and has open defects.
- **Sources (2026-10-17):** photostructure node-sqlite library comparison; nodejs/node#57445; mako.ai SQLite guide.

### T-11 MCP: official SDK
- **Decision:** `@modelcontextprotocol/sdk` (1.32.x, ~65M/wk), stdio transport for local agent use. Tool input schemas come from the Zod recipe schema.

### T-12 Units: keep the original vocabulary
- **Decision:** `size: { min, max, format: 'percent' | 'pixel', basis: 'canvas-width' | 'canvas-height' }`, `line: { width, format, basis: 'size' | 'canvas-width' | 'canvas-height' }`. `size` is the triangle's side length (circumradius = size / √3), matching the original. When a stroke is drawn, the size shrinks by `lineWidth/2 + 2 × miter overhang` so outlines fit, matching the original.
- **Why:** matches the owner's prior work and the original renderer, so old pieces translate directly. `width`/`height` bases come back when containers exist (an additive change, no schema bump).

### T-13 DB file location
- **Decision:** `data/art.sqlite` (git-ignored), overridable with `ART_DB_PATH`. Portable: copy the file to move everything, images included.

### T-14 Playwright, T-15 Express
- Already in the repo and community standards; no reason to churn.

---

## Suggested (waiting on owner)

### S-01 Drizzle ORM + drizzle-kit for storage (70%)
- **Recommendation:** Drizzle (~28M/wk) for typed queries and generated migrations over `better-sqlite3`. It supports SQLite generated columns (`generatedAlwaysAs`).
- **Hesitation:** Drizzle 1.0 is in beta and changes the migrations format; four tables could also be plain SQL files plus `PRAGMA user_version` (the `versioning` skill describes both).
- **Default if no input:** Drizzle, decided when storage work starts.

### S-02 One test runner: move legacy tests to Vitest (65%)
- **Recommendation:** convert the 170 `node:test` tests to Vitest (mostly `assert.equal` → `expect`), remove the `node:test` rule from `check:structure`, and have one `test` script.
- **Hesitation:** churn in legacy code the spike might retire; two runners work fine for now.

### S-03 Pin Node 24 LTS (70%)
- **Recommendation:** add `.nvmrc` = `24` and `"engines": { "node": ">=24" }`. Node 24 is Active LTS; 22 is in maintenance until April 2027. This also unlocks `node:sqlite` as a future option.
- **Hesitation:** the Cloud Agent environment currently runs 22.14; changing it needs an environment rebuild.

### S-04 Biome 2 for lint + format (60%)
- **Recommendation:** Biome (~18M/wk): one fast tool for lint, format, and import sorting; the repo has no linter today, so there's no migration.
- **Trade-off:** ESLint 9 + typescript-eslint (~134M/wk) has full type-aware rules and the largest plugin ecosystem (React Hooks, a11y, `import/no-cycle`). Biome covers about 75% of typed linting. Oxlint is fastest but lint-only and still maturing on type-aware rules.
- **Sources (2026-10-17):** pkgpulse Biome vs ESLint vs Oxlint 2026; biomejs.dev comparison.

### S-05 Major upgrades: TypeScript 7, Vitest 5 (60%)
- **Found by:** `node scripts/stack-report.mjs` (2026-10-17): `typescript` latest 7.0.2 (2026-07-08), repo `^5.9.2`; `vitest` latest 5.0.5 (2026-10-15), repo `^4.1.7`.
- **Recommendation:** upgrade each on its own branch after the engine slice, run `npm run verify` + `npm run test:e2e`, and check Vite, Storybook, and `@vitest/browser-playwright` compatibility first.
- **Hesitation:** Vitest 5 is two days old; Storybook's Vitest addon may lag. TS 7 changes the compiler implementation, so editor and plugin compatibility needs checking.

---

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

---

## Watchlist

| Item | Why it matters | Check |
| ---- | -------------- | ----- |
| `node:sqlite` stable | Zero-dependency SQLite (T-10) | Node release notes |
| `@resvg/resvg-js` 2.7 stable | PNG renderer health (T-07) | GitHub releases |
| Drizzle 1.0 | Migration format (S-01) | Drizzle blog/releases |
| TypeScript 7 (native `tsgo`, shipped July 2026) | ~10× faster typecheck; repo is on 5.9 | TS release notes, Vite/Vitest compatibility |
| Oxlint type-aware rules (via tsgo) | Could change S-04 | OXC releases |
| `simplex-noise`, `ulam-prng` | Noise and position-based bases (size by y, fades) | npm downloads, releases |
| `@napi-rs/canvas` | Fallback rasterizer / Canvas 2D in Node | npm, releases |

## Review log

| Date | Reviewer | Changes |
| ---- | -------- | ------- |
| 2026-10-17 | agent | Initial decisions T-01–T-15, suggestions S-01–S-04, trade-offs X-01–X-02, watchlist. |
| 2026-10-17 | agent | Added S-05 from the first `stack:report` run. Implemented T-01–T-09 and T-12 in `packages/triangle-core` (`pure-rand` 8.4, `@resvg/resvg-js` 2.6.2, `commander` 15). Shared `zod` resolved to 4.6.7 (minor; legacy `verify` passes). |
