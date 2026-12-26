# Local changed-file test selection (PAT-348)

Evaluation of targeted test runs versus full verification for the local inner loop. The short
answer: **use targeted runs while editing, but `npm run verify` + `npm run build` remain the
only proof before a commit/PR.** No selector is wired into npm scripts, CI, or the agent loop.

## Measured timings

Environment: Linux x86_64, 4 vCPU, 15 GiB RAM, Node `v24.22.3`, warm `node_modules` and
`build/`, one run per command (2026-12-21). Rounding is to the nearest tenth.

### Full verification

| Step | Wall time | Notes |
| ---- | --------- | ----- |
| `npm run check:structure` | 0.3s | Whole repo |
| `npm run lint` | 1.4s | Whole repo, 1,026 files |
| `npm run typecheck` | 12.2s | Whole repo, all five tsconfigs + `react-router typegen` |
| `npm run test:unit` | 29.7s | 27.6s Vitest; 143 files, 942 tests |
| `npm run test:core` | 92.2s | 91.6s Vitest; 55 files, 727 passed + 7 skipped |
| `npm run test:mcp` | 84.9s | 84.3s Vitest; 4 files, 56 tests |
| `npm run verify` (warm) | **221.4s** | Final run; stage sum 220.6s |
| `npm run verify` (no `build/`) | **234.4s** | First run; unit globalSetup runs `npm run build` first (adds ~7s, plus cold caches) |
| `npm run build` | 7.3s | CI/eval runs this after `verify`; not in the `verify` script |

The slow tail is concentrated in a few files (per-file elapsed inside the parallel run, so
files overlap across workers):

- MCP: `packages/triangle-mcp/test/server.e2e.test.ts` — 83.4s; running it alone takes 83.2s.
  It is ~98% of `test:mcp`.
- Core: `store.e2e.test.ts` 70.8s (45.7s alone), `cli.e2e.test.ts` 44.4s,
  `engine-compat.e2e.test.ts` 29.6s, `encode.test.ts` 21.5s, `sweep.test.ts` 15.7s,
  `sequence.test.ts` 15.3s, `sketch-import.e2e.test.ts` 13.9s.
- Unit: the slowest file is `scripts/staging-smoke.test.ts` at 4.5s; the rest are spread
  across server and lab files.

Playwright (`npm run test:e2e`) and Storybook (`npm run test:stories`) could not run in this
container because Chromium is not installed: the one-spec Playwright run failed after 42.5s
(starting web servers) and the story run failed in 3.0s. They are not in `verify` or CI, so
their timings are not part of the baseline. Per the `verify` skill, UI changes still need the
matching E2E/story checks when a browser is available.

### Reproduce the Chromium story check (PAT-350)

After `npm ci`, run `npx playwright install chromium` once. On a fresh Ubuntu runner use
`npx playwright install --with-deps chromium` once for both Storybook and any Playwright
smoke tests in the same job. Time the suite separately with `time npm run test:stories`.

To check failure reporting, start with a passing run. In
`src/components/ui/icon-button.stories.tsx`, temporarily change the Toolbar tooltip
expectation from `New seed` to `Wrong seed`. Run
`npm run test:stories -- src/components/ui/icon-button.stories.tsx` and check for a
nonzero exit with the tooltip assertion failure. Undo that edit and rerun to confirm recovery.

The existing CI classifier can be exercised with
`node scripts/ci-docs-only.ts --files docs/shipping.md` (true) and
`node scripts/ci-docs-only.ts --files src/components/ui/icon-button.tsx` (false).
After verify and build, CI runs Chromium stories for component, TSX, story, CSS/SCSS, Storybook, Vite/Vitest, package and CI workflow changes. Operator docs alone skip Chromium. Merge groups and manual runs include stories. The Actions step records elapsed time.

The PAT-350 sandbox run exited after 9.3 seconds with `listen EPERM` before any stories
ran. Measuring suite runtime and checking the assertion require a host allowing loopback.

### Targeted runs

| Area | Command | Time | What it actually proves |
| ---- | ------- | ---- | ----------------------- |
| UI unit | `npm run test:unit -- src/features/lab/lab-hotkeys.test.ts` | 2.3s | One file (1 test) only |
| UI folder | `npm run test:unit -- src/features/lab` | 4.1s | 7 lab unit files, no typecheck/lint/build/E2E/stories |
| Server unit | `npm run test:unit -- server/routes/go-routes.test.ts` | 3.6s | One file (`go-routes`), not the other `createApp` suites |
| Server folder | `npm run test:unit -- server` | 19.7s | All server unit files, still no core/MCP/static gates |
| Shared unit | `npm run test:unit -- shared/rolls/export.test.ts` | 2.2s | One file; misses server/src consumers |
| Shared folder | `npm run test:unit -- shared` | 7.6s | All shared unit files; misses server/src consumers |
| Core unit | `npm run test:core -- test/tone.test.ts` | 1.1s | One fast core file |
| Core store E2E | `npm run test:core -- test/store.e2e.test.ts` | 45.7s | One slow file, half of all core wall time |
| MCP unit | `npm run test:mcp -- test/tool-error-matrix.test.ts` | 5.7s | One of four MCP files; misses the 83s server E2E |
| Static gates | `npm run check:structure && npm run lint && npm run typecheck` | 14.0s | Same repo-wide gates as `verify` |

A practical inner loop for editing a unit test is therefore
`check:structure` + `lint` + `typecheck` + one Vitest file: about **16–20s**, roughly 90%
shorter than full `verify`. It does not run `test:core`, `test:mcp`, `build`, E2E, or stories,
and it does not catch dependents outside the selected file/folder.

## Missed tests

Counts below come from a static import scan of tracked `*.test.ts` / `*.test.tsx` at `0c733ff`:
the number of test files that directly or transitively import the target. Dynamic imports and
`import.meta.glob` can add more, so these are lower bounds.

| Changed sample | Tests reaching it (core / MCP / root) | Missed by the obvious targeted run |
| -------------- | ------------------------------------- | ---------------------------------- |
| `server/routes/go-routes.ts` | 9 root | Only `go-routes.test.ts` misses 8 other suites that mount `createApp`: `app`, `auth-gate`, `host-contracts`, `mcp-route`, `origin-guard`, `registry-route`, `sentry-hook-routes`, `sentry` |
| `server/services/roll-feed-service.ts` | 5 root | One service test misses `app`, `auth-gate`, `host-contracts`, `origin-guard` |
| `shared/rolls/feed.ts` | 24 root | `shared/rolls/feed.test.ts` misses 23 tests across server (app/host/service), shared, and `src` lab/route-action suites |
| `shared/photo/index.ts` | 13 root | `shared/photo/*` misses `server/services/normalize-photo-service.test.ts` and 12 others (lab tests import it through `lab-draft`) |
| `src/features/lab/lab-draft.ts` | 7 root | `lab-draft.test.ts` misses 6 sibling lab tests (`lab-clipboard`, `lab-design-stacks`, `lab-engine-compatibility`, `lab-history`, `lab-item-estimate`, `lab-layers`) |
| `packages/triangle-core/src/engine-info.ts` | 3 core / 1 MCP / 9 root | Core `engine-info.test.ts` misses 2 other core files, MCP `server.e2e.test.ts` (83s), and 9 root tests including lab + docs/tone |
| `packages/triangle-core/src/store/index.ts` | 4 core / 3 MCP / 24 root | Core store tests miss 3 MCP files and 24 root tests across server stores/routes and route actions |
| `packages/triangle-core/src/index.ts` | 44 core / 4 MCP / 41 root | Any single core file leaves most of the 89 dependents unrun |
| `src/routes/rolls.$rollId.tsx` | 0 | No unit test file covers it (`vitest` exits with "No test files found"). It needs typecheck, build, and E2E/dev route checks |
| `shared/rolls/export-query.ts` | 0 | No unit test reaches it; only the route modules and build/E2E exercise it |

Two extra traps for targeted server/UI runs:

- **React Router build contract for CI and local runs.** Unit global setup runs before workers.
  Each caller acquires the worktree lock before checking the server entry and its completion
  stamp. The stamp hashes paths and contents under app, src, server, shared, package sources,
  public, web docs and guides, plus manifests, lockfile and root TypeScript, Vite and router
  configs. Missing or mismatched files trigger `npm run build`. Only a successful build with
  stable inputs gets a stamp. An entry appearing mid-build cannot release waiting workers.
  Start CI with a clean `build/` and installed locked dependencies. Keep build environment
  and dependencies fixed across warm runs. Run standalone builds separately from tests.
- **No unit tests under `app/`.** The `unit` project includes only `src/**`, `shared/**`,
  `server/**`, and `scripts/**` tests. `app/routes.ts`, root entries, and route modules are
  covered by typecheck/build/E2E, not by selecting "nearby" unit files.

## Configuration and unrecognized paths

These paths must always fall back to full `npm run verify` + `npm run build`; selecting the
nearest test is never sufficient:

| Category | Paths |
| -------- | ----- |
| Manifests / lockfiles | `package.json`, `package-lock.json`, `packages/*/package.json` |
| Test/build/type config | `vite.config.ts`, `packages/*/vitest.config.ts`, `tsconfig*.json`, `packages/*/tsconfig.json`, `react-router.config.ts`, `playwright.config.ts`, `.storybook/**`, `.nvmrc` |
| Lint / structure / agent tooling | `biome.json`, `scripts/check-structure.ts`, `scripts/ci-docs-only.ts`, `scripts/agent-loop.ts`, `scripts/agent-loop.sh`, allowlisted `scripts/*.sh` |
| CI / deploy / infra | `.github/workflows/**`, `Dockerfile`, `fly*.toml`, `litestream.yml`, `.dockerignore` |
| Public / registry / fixtures / goldens | `public/**`, `registry/**`, `packages/triangle-core/fixtures/**`, `packages/triangle-core/test/__goldens__/**`, frozen `packages/triangle-core/src/engines/v*` files |
| In-app docs and guides | `docs/web/**`, `docs/guides/**`, `docs/glossary.md`, `docs/recipes.md` (glossary/guide tests run in core) |
| Unrecognized | `app/**`, `e2e/**`, `.cursor/**`, `.github/**`, new top-level directories or extensions, any path not in the source map below |

Operator docs (`OPERATOR_DOCS_PREFIXES` in `scripts/ci-docs-only.ts`) are the one existing
skip: CI reports the check green and the local Mac wrapper skips `verify`/`build` only when
every changed file is an operator doc. A new doc outside that list still runs full verify.

## Rules for falling back to full verification

1. **Inner loop:** run the whole-repo cheap gates (`check:structure`, `lint`, `typecheck`) and
   the matching single Vitest file/folder while iterating. Never treat that as proof.
2. **Before commit/PR:** run full `npm run verify` and `npm run build` (the CI/eval gates), plus
   E2E/stories when UI changed. This is unchanged by this evaluation.
3. **Fall back to full `npm run verify` immediately** when any of these is true:
   - a changed path is in the configuration, CI, infra, fixture/golden, or unrecognized table
     above;
   - the targeted selector finds **zero** tests or exits "No test files found";
   - the change has importers across projects (`shared/**` reaches `src` + `server`;
     `packages/triangle-core/**` reaches core + MCP + root; `server/app.ts` fans out to most
     server suites);
   - the change touches `app/`, `src/routes/*.tsx`, components with stories, E2E helpers, or
     the React Router build path;
   - a targeted command failed for environment/tooling reasons rather than a test assertion.
4. **When in doubt, run the dependent projects or full verify.** A file extension or folder
   prefix is not a dependency graph; use the table and `grep`/imports to check cross-boundary
   consumers.
5. **Build freshness** is automatic for route source edits. Remove `build/` after changing
   build environment variables or installed dependencies outside the lockfile.
6. **Do not add a naive changed-file shortcut to `verify`, CI, or the agent loop.** There is no
   dependency-graph runner with its own tests yet; if one is added later, it should be a typed
   pure selector with tests, default `false` (full verify), and reuse the operator-docs rule
   rather than widen it.

## Relation to existing agent feedback work

- **Failed-stage attribution (PAT-305, `classifyFailingCheck` in `scripts/agent-loop.ts`, PR
  #374):** the loop names the failing full-verify root stage (`check-structure`, `lint`,
  `typecheck`, `test:unit`, `test:core`, `test:mcp`, `build`) to stop after two consecutive
  failures and report the issue comment. Targeted commands should keep those stage names
  when someone reports them; the loop itself still runs full `verify` + `build`, so its stage
  detection and streak logic need no change.
- **Retry excerpts (PR #375, `stripAnsi` / `extractFailureExcerpt`):** the cleanup that removes
  ANSI and Biome warning noise from failure feedback still reads full-verify logs. Shorter
  targeted output is a local convenience and does not replace the final full-verify failure
  capture.
- **Local and `from-local` lanes:** `docs/local-agent-setup.md` still skips only
  operator-docs-only changes via `scripts/ci-docs-only.ts`; every other change runs the real
  `npm run verify` and `npm run build`. This evaluation leaves that wrapper, the loop, and CI
  intact.
- **Faster generate → verify direction (PAT-143):** the hotspot data above shows the cheapest
  local win is focused unit iteration (2–6s vs ~221s), while full verify is dominated by
  `triangle-mcp/test/server.e2e.test.ts` (~83s) and the core E2E files (`store.e2e`, `cli.e2e`,
  `engine-compat.e2e`). Any future verify speedup should start there; no test was skipped or
  weakened here.

### Reading CI timings

Open the run summary for separate app, Core and MCP tables. Follow **View step** for a failure. Each job installs its own dependencies. App checks, build and selected Storybook tests share one checkout. A failure stops later steps in that job while siblings continue. The required **verify + build** check accepts only successful detection and a successful matrix, or a skipped matrix for operator-docs-only changes or a `dev` → `main` release PR reusing an exact-SHA green check (PAT-411). Local `npm run verify` stays serial.

The summary reads runner outcomes and read-only Actions metadata for this run attempt. A dash indicates unavailable timing or link data. Summary failures cannot change the verification verdict. When changing the verify command, update the workflow steps, outcome order and suite names in `scripts/ci-suite-summary.ts` together. Run `npm run test:unit -- scripts/ci-suite-summary.test.ts` to check alignment.
