---
name: verify
description: >-
  Prove a change in canvas-sketch-vibe works before declaring done, and self-heal failures:
  which command or artifact proves each area (model, preview, server, recipe engine, docs),
  the fix-and-retry loop, when to stop, and how to encode a repeated mistake as a check.
  Use after any code change, when a check fails, or when an agent's claim of success needs proof.
---

# Verify and self-heal

"It compiles" is not done. Done means the **real artifact** was checked, and the reply says what was run and what came back.

## Baseline (every code change)

```bash
npm run verify   # check:structure → lint → typecheck → test:unit → test:core
```

`check:structure` (`scripts/check-structure.ts`) enforces kebab-case filenames, the headless boundary (`shared/`, `server/`, and `packages/` must not import `three`, React, or client aliases), and the languages/file-types allowlist (TypeScript-only sources; see `docs/languages-and-file-types.md`). Each failure prints a `fix:` line. Follow it.

**Faster local inner loop:** while iterating you may run the full cheap gates (`npm run check:structure && npm run lint && npm run typecheck`) plus a single `npm run test:unit -- <file>` / `npm run test:core -- <file>` / `npm run test:mcp -- <file>` (~16–20s vs ~221s). This is not proof: fall back to full `npm run verify` + `npm run build` before commit when a config/manifest/workflow/unknown path changed, zero tests are selected, a shared/core module has cross-project importers, or `app/`/routes/E2E changed. Timings, missed-test examples, React Router build contract, and the exact fallback table are in [`docs/local-test-selection.md`](../../../docs/local-test-selection.md).

`lint` is Biome (`biome ci .`). Formatting failures: run `npm run lint:fix`. Lint errors: fix the code; don't add `biome-ignore` or relax `biome.json` to get green. Don't add new warnings either (legacy `src/` warnings are tolerated, not a pattern to copy). `typecheck` runs TypeScript 7's `tsc`; `tsc6` exists only to compare when TS 7 behaves unexpectedly.

## Feature map: what proves each area

| You changed | Also prove it with |
| ----------- | ------------------ |
| `shared/sketch/` model, defaults | `npm run test:unit`. If `/new` defaults changed: `npm run sync:default-new-sketch` and commit the golden |
| Preview, inspector, routes (`src/`, `app/`) | `npm run dev`, open the route, screenshot it. Run the matching spec in `e2e/` (`npm run test:e2e -- e2e/<spec>.spec.ts`). Phone shell: `e2e/responsive-shell.spec.ts` (no overflow at 360 and 390, panels toggle). Service worker: `e2e/service-worker.spec.ts` (`/api/*` is never cache-hit) |
| Components with stories, Storybook/Vite config | `npm run test:stories` and `npm run build-storybook` |
| Server routes (`server/`) | `npm run dev` (or `dev:server` for API-only), then `curl` the endpoint and show the JSON. Host contracts: `server/host-contracts.test.ts` (`/healthz`, `/mcp`, `/login` redirect, unknown `/api` JSON 404) |
| React Router host (`app/`, `server/index.ts`) | `npm run build` (`react-router build` → `build/client` + `build/server`). Then `npm run dev` and hit `/`, `/new`, an unknown path (HTTP 404), `/healthz`, `/login` |
| Recipe engine (`packages/triangle-core/`) | `npm run test:core` (CLI E2E + fixture sweep + golden SVGs in `test/__goldens__/`). Then **render a PNG and look at it**: `npm run triangle -- roll packages/triangle-core/fixtures/recipes/v1/<name>.json -n 3 -o rolls` and open the PNGs. A golden changed? Follow the `versioning` skill: regenerate with `npx vitest run -u` in the package only for a deliberate engine bump or a named bug fix |
| Recipe store (`packages/triangle-core/src/store/`) | `npm run test:core` (store E2E incl. schema-vs-migration drift). Then try it on a scratch DB: `npm run triangle -- --db /tmp/t.sqlite roll <fixture> --save -n 2 -f none` and `rolls` |
| MCP server (`packages/triangle-mcp/`) | `npm run test:mcp` (spawns the real stdio server; a client pinned to protocol `2026-07-28` plus a legacy-handshake client; PAT-86 `tool-error-matrix.test.ts` success/`isError` per tool). Hosted Streamable HTTP: `npm run test:unit` (`server/mcp-route.test.ts` through `createApp`: initialize, auth-before-parse, exact Origin, disconnect, explicit `maxRequestBodySize` 413 from `Content-Length` / `Expect: 100-continue` (no body write) plus a tiny-send-buffer write / at-limit `sequence`, `maxToolInputElements` over-limit, same success/`isError` matrix + `RecipeError` → `isError`; `server/mcp-route-resources.test.ts` for resource links/read and URL-format rolls). For a third-party check: `ART_DB_PATH=/tmp/t.sqlite npx @modelcontextprotocol/inspector --cli node_modules/.bin/tsx packages/triangle-mcp/src/server.ts --method tools/list` |
| Sentry SDK (`server/instrument.ts`, `app/entry.client.tsx`, `app/entry.server.tsx`, `src/lib/sentry.ts`) | `npm run test:unit` (`shared/sentry/*.test.ts`, `server/sentry.test.ts`, `server/express-owned.test.ts`: no-op without DSN, `/healthz` unchanged, probe gated, Vite skip list includes `/sentry-config` and `/debug-sentry`). Hosted check: [`docs/ops-sentry.md`](../../../docs/ops-sentry.md) |
| PostHog (`app/entry.client.tsx`, `server/instrument.ts`, `server/posthog.ts`, `shared/posthog/`, Docker/`deploy.yml` build-args) | `npm run test:unit` (`shared/posthog/*.test.ts`: `environment` + client config + funnel attribution; `server/posthog.test.ts`; `server/routes/go-routes.test.ts` for `GET /go/:id` 302/`storefront_click_out`/404; `server/services/publication-service.test.ts` for `order_logged`). Hosted: GitHub Actions + Fly need `POSTHOG_API_KEY` or `VITE_PUBLIC_POSTHOG_PROJECT_TOKEN` (host defaults to US Cloud); after deploy, project 780198 should show `$pageview` / `storefront_click_out` / `order_logged` with `environment=staging`/`production` ([`docs/plans/deployment.md`](../../../docs/plans/deployment.md)) |
| Versioned anything | `versioning` skill checklist |
| Guides (`docs/guides/`) | `npm run test:core` (guides test), run the article's commands against a scratch DB, and look at the images (`write-guide` skill) |
| Docs/skills only | Links and paths resolve (`ls` them); no code check needed |

For art output, "looks right" is a real check. Render the image and open it. Compare it with the target in `docs/plans/assets/headless-recipe-engine/` when one applies.

## Self-heal loop

1. **Run** the checks above. Capture the failing output.
2. **Trace to the root cause.** Reproduce the failure, find the first place it goes wrong, and fix it there. Don't add a guard unless the state it handles is legitimate.
3. **Rerun** the same check. Only that check's result counts as evidence.
4. **Two failed fixes on the same premise?** Stop patching. Write the shared assumption down ("the schema default is applied before migration") and test it directly before trying another fix.
5. **Three attempts without progress:** stop and report what was tried, the evidence, and the premise you now doubt. Don't loop indefinitely, and don't weaken or skip the check to get green.
6. **Never** delete or loosen a failing test, golden, or fixture to pass, unless the `versioning` skill says a regeneration is deliberate.

## Encode repeated mistakes in structure

When the same mistake shows up twice (in your own run or in the logs of earlier agents), fix it at the highest level that works, in this order:

1. **Architecture or types**: make the bad state unrepresentable (Zod schema, discriminated union).
2. **Lint or script**: add a check to `scripts/check-structure.ts` with a clear `fix:` line.
3. **Test**: a fixture or golden that fails on the mistake.
4. **Docs/skill text**: last resort. Keep it short and put it in the narrowest skill.

Record new checks in the table below.

| Rule | Enforced by |
| ---- | ----------- |
| `verify` + `build` pass before merge | CI (`.github/workflows/ci.yml`) shows red; the owner merges only green PRs. Operator-docs-only PRs still report the check green via a lightweight pass-through (not workflow `paths-ignore`, so automerge/rulesets keep a real success). `dev` → `main` release PRs reuse an exact-SHA green `verify + build` from `dev` when present (`scripts/ci-release-reuse-verify.ts`). Deploy reuses a prior green check for the same tree when safe (`scripts/deploy-reuse-verify.ts`). `.github/rulesets/` would block merges but is parked on GitHub Free (`docs/shipping.md`) |
| Frozen engines other than `ENGINE_VERSION`, and existing goldens/fixtures, stay put on PRs into `dev` | `pr-guard` (`.github/workflows/pr-guard.yml`, `scripts/pr-guard.ts`). Additive `does not support` throws and the one-way PAT-118 PNG import retarget (live `../image/png-data-uri.js` → `./png-v1-4-0.js`) are the only edits allowed on an older engine file; the reverse retarget fails. Infra paths warn and block auto-merge until the `infra-reviewed` label |
| Dependabot PRs merge only when green, allowed manifests/lockfile only, and either non-breaking or DeepSeek-approved | `scripts/dependabot-automerge.sh` + `scripts/classify-lockfile-update.ts` + `scripts/review-dependabot-bump.ts` (unit-tested), run by `.github/workflows/dependabot-automerge.yml`. Allowlist: `package-lock.json`, root/`packages/*/package.json`. Required gates via REST (`scripts/required-checks.ts`), not `gh pr checks`. `pr-guard` does not treat that lockfile-only diff as infra |
| Opted-in dev PRs squash-merge themselves when the four gates succeeded | `.github/workflows/dev-automerge.yml` + `scripts/dev-automerge.sh` (label `automerge`). Label trigger is same-repo `pull_request` (not `pull_request_target`; GitHub blocks that on public repos by default). Gates: `verify + build`, `branch flow`, `pr-guard`, `GitGuardian Security Checks`, read from the REST check-runs and status APIs (`scripts/required-checks.ts` ignores a cancelled duplicate when a later non-cancelled run exists). Unreadable checks fail the job. It runs again when one of those workflows or a non-Actions check suite completes; a pre-checkout gate exits when there is no open `automerge`-labeled PR into `dev`, and concurrency is per PR/head. Skipped or neutral on those four does not count. No separate approving review / `DEV_REVIEWER_BOT` required; drafts and PRs labeled `self-heal`, `local-experiment`, or `no-automerge` stay held (body “no automerge” / “hold for owner … review” too); infra still needs `infra-reviewed`. The automerge job is not a gate. `main` is never auto-merged |
| Staging deploy serves this commit and the public contracts | `scripts/staging-smoke.sh` after the staging deploy in `.github/workflows/deploy.yml`, against `https://staging.traingles.com` only (about 3 minutes / 180s). Authenticated MCP (`scripts/mcp-smoke.ts --mode staging`) when `MCP_SMOKE_TOKEN_STAGING` is set; skips with a notice when unset |
| Production deploy serves this commit | Inline prod smoke in `.github/workflows/deploy.yml` polls `https://traingles.com/healthz` for about 3 minutes (18 × 10s; PAT-207), then read-only MCP smoke (`scripts/mcp-smoke.ts --mode prod`) when `MCP_SMOKE_TOKEN_PROD` is set |
| PRs target `dev`; `main` only from `dev` | `branch flow` check (`.github/workflows/branch-flow.yml`) |
| Kebab-case filenames in `src/`, `shared/`, `server/`, `packages/`, `app/` | `check:structure` |
| `shared/`, `server/`, `packages/` stay headless (no `three`/React/client aliases) | `check:structure` |
| Tests use Vitest, never `node:test` (one runner repo-wide) | `check:structure` |
| TypeScript-only hand-written sources; allowed extensions / path allowlist (`docs/languages-and-file-types.md`) | `check:structure` |
| Hosted public host is `traingles.com` (intentional spelling; never the `triangles`+`.com` misspelling) | `check:structure` |
| Formatting and lint rules (Biome, `biome.json`) | `lint` |
| Guide images match the engine version; recipes parse; article shows every image | `packages/triangle-core/test/guides.test.ts` |
| Glossary defines every recipe design, basis/enum value, CLI command, and MCP tool | `packages/triangle-core/test/glossary.test.ts` |
| MCP tools: success/`isError` matrix (stdio + hosted HTTP); `RecipeError` → `isError: true` | `packages/triangle-mcp/test/tool-error-matrix.test.ts`; `server/mcp-route.test.ts` |
| Same recipe + seed → same output; old recipes keep rendering | `packages/triangle-core/test/fixtures.test.ts` goldens |
| Old rolls re-render on their pinned engine; missing versions error | `engine-dispatch.test.ts`, `historical-matrix.test.ts`, CLI/MCP resize E2E |
| Multi-layer recipes (1–8, opacity/blend); 200k item-sum on 1.2.0+ / new art; historical >200k 1.0.0 grids still load/roll/resize; existing goldens unchanged | `multi-layer.test.ts`; `store-pin.test.ts`; `fixtures.test.ts` goldens |
| Per-layer layout frame (percent/pixel, negative/oversized, canvas-clip only); omitted frame matches 1.2.0 | `layout-frame.test.ts`; `fixtures.test.ts` goldens for `offset-grids` / `undersized-centered-grid` |
| Pixel fill/stroke from an embedded PNG (`cover`/`contain`/`fill`, alpha/contain-outside null, size limits); existing goldens unchanged | `pixel-basis.test.ts`; `fixtures.test.ts` goldens; CLI/MCP poster-mosaic parity |
| Tessellate layout (shared edges, row-major `(columns+1)·rows`, size ignored, rotate must be 0 or compass `N`, 200k per-layer cap, frame fill, pixel over full canvas); older engines reject it; CLI/MCP parity | `tessellate.test.ts`; `fixtures.test.ts` goldens; `cli.e2e.test.ts` / MCP `server.e2e.test.ts` tessellate-grout |
| Tessellate seam hairline (engine 2.7.0): stroke-less tiles get same-colour 0.5px stroke without stroke-fit; user strokes and non-tessellate layouts byte-identical to 2.6.0; old 1.5.0/2.6.0 goldens untouched | `engine-2-7-0.test.ts`; `tessellate.test.ts`; `fixtures.test.ts` `*.2-7-0.svg` |
| Framed tessellate clip (engine 2.8.0): SVG `clipPath` per framed tessellate layer; unframed tessellate and non-tessellate layouts byte-identical to 2.7.0; compass `N` accepted; new `tessellate-framed` goldens only | `engine-2-8-0.test.ts`; `fixtures.test.ts` `tessellate-framed.2-8-0.svg` |
| Rotatable tessellate lattice (engine 2.9.0): optional `layout.angle` (degrees or compass, N=0) rotates the mesh about the frame centre; AABB generate + 2.8.0 clipPath; 200k cap on expanded coverage; seam hairline at any angle; omitted/0/N angle and non-angled recipes byte-identical to 2.8.0; older pins reject angle | `engine-2-9-0.test.ts`; `fixtures.test.ts` `tessellate-angle-*.2-9-0.svg` |
| Per-layer rotate transform (engine 2.10.0): optional `layers[].transform.rotate` (degrees or compass, N=0) for any layout; AABB generate + frame clipPath when non-zero; adds to tessellate `layout.angle`; per-item rotate is local in the rotated frame; pixel sample at canvas centres; 200k cap; omitted/0/N byte-identical to 2.9.0; older pins reject | `engine-2-10-0.test.ts`; `fixtures.test.ts` `layer-rotate-*.2-10-0.svg` |
| Stackable fills and strokes (engine 2.11.0): optional `designs.fills` / `designs.strokes` paint lists with per-paint opacity, hidden, and id streams; bottom-to-top draw; item budget and Lab ceiling count visible paints; singular recipes byte-identical to 2.10.0; older pins reject | `engine-2-11-0.test.ts`; `fixtures.test.ts` `paint-stack.2-11-0.svg`; CLI `paint-stack` |
| Stackable design lists (engine 2.12.0): optional `layouts` / `sizes` / `palettes` / `rotates` / `lines` / `tones` / `placements` / `images` with id/label/hidden; topmost visible wins; paints keep stacking; singular recipes byte-identical to 2.11.0; older pins reject | `engine-2-12-0.test.ts`; `fixtures.test.ts` `design-stack.2-12-0.svg`; CLI `design-stack` |
| Weighted palette entries (engine 2.13.0): `#rrggbb` or `{ color, weight }` in singular `palette` and stacked `palettes[].colors`; `palette-random` picks by cumulative weight with one RNG draw; equal-weight / plain-hex recipes byte-identical to 2.12.0; loop/selected ignore weights; older pins reject object entries | `engine-2-13-0.test.ts`; `fixtures.test.ts` `weighted-palette.2-13-0.svg`; CLI `weighted-palette` |
| Per-triangle line width `{min,max}` on `seed:layerN:line` (engine 1.6.0); fixed `width` and 1.0.0–1.5.0 scenes stay byte-identical; older pins reject a range | `line-width-range.test.ts`; `fixtures.test.ts` goldens; CLI/MCP `stroke-width-range` |
| Per-triangle OKLCH fill/stroke `{basis:"range", from, to}` on the existing fill/stroke stream (engine 1.7.0); non-range recipes and 1.0.0–1.6.0 scenes stay byte-identical; older pins reject the basis | `color-range.test.ts`; `fixtures.test.ts` goldens; CLI/MCP `color-range` |
| `match-stroke` copies a `range` stroke onto every triangle (engine 2.0.0); 1.7.0 leaves those interiors empty; discrete strokes still honor `colors`; existing goldens byte-identical | `match-stroke-fill.test.ts`; `fixtures.test.ts` goldens; CLI/MCP `match-stroke-range` |
| Pixel-conditional placement (`designs.placement` skip/retry, shared `PixelCondition`) on engine 2.1.0; absent placement and 1.0.0–2.0.0 scenes stay byte-identical; older pins reject the field | `placement.test.ts`; `fixtures.test.ts` goldens; CLI/MCP `placement-skip-quadrant` |
| Trait lock from `recipe.base` (engine 2.2.0): per-trait lock, ids subset, count mismatch, skip stream rule, older pins reject; roll `scene_json`; sequence `--chain-base` | `trait-lock.test.ts`; CLI/MCP sequence chain |
| Pixel-conditional tone (`designs.tone`) + decoded PNG ≤512 KiB (engine 2.3.0); absent tone and 1.0.0–2.2.0 scenes stay byte-identical; older pins reject tone; oversized PNG on old pins names the engine | `tone.test.ts`; `png-decoded-limit.test.ts`; `fixtures.test.ts` goldens; CLI/MCP `tone-darken-quadrant` |
| Placement sample containment + letterbox alpha 0 (engine 2.4.0); omit `sample` and non-letterbox recipes stay byte-identical; pins before 2.4.0 reject `sample`; validate hints on omitted `maxAttempts` | `placement.test.ts`; `fixtures.test.ts` goldens; CLI/MCP `placement-sample-vertices` |
| `designs.fields` size + rotation + colour + density wiring (engine 2.5.0): size output in size units clamped to `size.min`/`max`, existing format/basis and stroke-fit; rotation output is absolute degrees replacing the rotate draw; colour output is an OKLCH L offset in `tone.amount` units through `applyToneHex` on the fill (C/h kept, null stays null, matching `tone` applies on top); density output is a keep probability clamped to [0,1], culled after placement with one `seed:layerN:field` draw per slot (culled slots still consume placement draws and item-budget slots); locked size/rotation/fill wins, locked position is never culled; colour and density apply under tessellate; `seed:layerN:field` only with fields; recipes without density fields byte-identical to PAT-172; older pins reject fields | `engine-2-5-0.test.ts`; `fields.test.ts`; `fixtures.test.ts` goldens |
| Structured-layout stable indices + `layout.jitter` (engine 2.6.0): grid/tessellate triangle N keeps its cell across frames and at jitter 0 across seeds; jitter is an optional 0..1 seeded blend toward a random point using `seed:layerN:position` only when > 0; size/rotation/colour/fields unchanged; absent jitter byte-identical to 2.5.0; pins before 2.6.0 reject jitter via the shared `ENGINE_FEATURE_GATES` / `assertEngineFeatureGates` layout-jitter row (generate and store save/upgrade); MCP/CLI accept it; Lab default stays `random` | `engine-2-6-0.test.ts`; `store-pin.test.ts` (save/upgrade reject pre-2.6.0 jitter); `fixtures.test.ts` goldens `grid-jitter` / `tessellate-jitter`; MCP `server.e2e.test.ts` |
| Plotter / print-separation SVG (`renderPlotSvg`): outlines only, one Inkscape layer per ink (stroke, else fill), shared-edge dedupe with snap tolerance, straight-first trails + greedy nearest-endpoint ordering, optional `widthIn`/`heightIn`; CLI `roll --plot` / `export-roll --plot`; no hidden-line removal | `plot-svg.test.ts`; `test/__goldens__/plot/plot-tessellate.svg`; CLI/store E2E |
| Unified roll export (`exportRoll`): stored-PNG omit-width, width resize via pin, print, plot; shared `parseExportPixelWidth` (64–4096); `sizeSvg` replaces the old adjacent-attribute regex; CLI/HTTP/MCP call the same helper | `export-roll.test.ts`; CLI/MCP resize E2E; `shared/rolls/feed.test.ts` |
| Frame sequence (`triangle sequence`): PNG directory or optional ffmpeg video/GIF, stable/boil `--seed-mode`, exact `--engine` pin, no DB writes, retry refused, image downscale | `sequence.test.ts`; `seed-mode.test.ts` |
| Parameter sweep (`triangle sweep`): one seed, one JSON path, one PNG per value + labeled contact sheet, invalid path/value fails before writing, no store writes, deterministic contact-sheet hash | `sweep.test.ts` |
| Parameter loop (`triangle loop`): one seed, one exact engine pin, one numeric JSON path walked end-exclusive (seamless periodic loop) or `--no-loop` inclusive; own 3600 cap; `--width` scales PNGs; writes frames + `sequence.json`; warnings over 240 frames / 8.3 MP; no store writes | `loop.test.ts` |
| Sequence encode (`triangle encode`): GIF (pure JS, deterministic golden hash, optional dither) and/or MP4 (optional ffmpeg, even-dimension pad, no partial file on miss); optional `--youtube` (H.264 High 5.1, BT.709, closed GOP keyint divisor, optional silent AAC) and `--loop-hours` / `--loop-repeats` stream-copy loop via concat; optional `--ping-pong` reorders encoder input only; no DB writes; no re-render | `encode.test.ts`; `encode-youtube.test.ts` |
| PNG decode resource bounds (single valid IHDR before inflate, no interlaced, bounded inflate); parseRecipe/validate path | `png-data-uri.test.ts` |
| Frozen RNG/SVG per engine; schema v1 omitted defaults | `engine-freeze.test.ts`; `check:structure` (v*/rng-v*/svg-v* must not import live random/render; each engine has matching rng/svg files) |
| Pre-pinning backfill uses roll/JSON evidence; unresolved is not guessed | `store.e2e.test.ts` + `fixtures/migrations/pre-pinning/` |
| Roll threads: `parent_roll_id` on delete restrict, missing/self/cycle rejected, re-roll child gets a new seed, `engine: current` does not rewrite the parent | `roll-thread.test.ts`; `server.e2e.test.ts`; `roll-feed-service.test.ts`; `e2e/roll-threads.spec.ts` |
| `/new` default sketch golden stays in sync | `default-new-sketch.test.ts` |
| Old recipes keep loading | Fixture test (planned, `versioning` skill) |
| Incident-fix / `self-heal` PRs never auto-merge | `docs/agent-access.md` + `docs/plans/self-healing.md` (owner merges; Cursor Automations may open the PR) |
| Unit tests that need the RR server build never inherit `VITEST` into `npm run build` (that drops the React Router Vite plugin) | `server/test/ensure-react-router-build.ts` (+ unit `globalSetup`); auth/host/origin tests fail if the build is missing or raced |

## Reporting

End the reply with what was verified: the commands, pass/fail, and paths to any screenshots or rendered images. If something couldn't be verified (no browser, missing deps), say so plainly. Don't imply it passed.
