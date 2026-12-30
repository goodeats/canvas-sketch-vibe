# AGENTS.md

**Before any UI work**, every agent lane (Cursor, Codex, DeepSeek, and local) must read the [design taste guide](docs/design-taste.md).

Canvas Sketch Vibe makes generative triangle art from code. Today it's a local React + Express editor over `sketches/*.json` with a Three.js preview. The direction is a **headless recipe engine**: JSON recipe in, scene JSON and SVG/PNG out, stored in SQLite, driven by CLI/MCP, with a thin UI, built **alongside** the current app as a spike. Read [`docs/plans/headless-recipe-engine.md`](docs/plans/headless-recipe-engine.md) before working on that. Terms (recipe, roll, seed, revision, the six kinds of version) are defined once in [`docs/glossary.md`](docs/glossary.md). Use them as defined.

The user wants to think high-level. Work autonomously, verify your own work, and report outcomes with evidence.

## Working agreement: decide by confidence

Applies to every decision (technical, design, product, process), not only library choices. Research first, then rate how sure you are that the option is the best one for this repo now:

| Confidence | Do this |
| ---------- | ------- |
| **> 75%** | Just do it. No question to the user. List it under "Decided" with a one-line reason. |
| **50–75%** | State your suggestion and why, plus what holds you back. Don't do anything irreversible. If work can't wait, proceed on the suggestion and say so. |
| **< 50%** | Lay out the trade-offs (a short table) and your lean. The user decides. |

Report in that order with percentages: **Decided** (bullets), **Suggested** (bullets), **Trade-offs**, then the recommended next step. Lasting technical decisions also go in [`docs/tech-decisions.md`](docs/tech-decisions.md) with stable IDs; other lasting decisions go in the relevant plan's decision log.

## Resume

For Linear operations use the authorized native connector or configured Barndoor gateway. Never bypass a denial. If access is denied or no authorized route is available, report the blocked operation and pause dependent work.

When Pat says “Resume”, preserve local edits, fetch the latest `dev` instructions and read the Canvas Sketch Vibe Linear documents `CURRENT_STATE` and `ORCHESTRATION_RULES`. Follow the [handoff procedure](docs/agent-build.md#resume), including [pending reviews](docs/agent-build.md#pending-reviews) even when no builder is interrupted. If no clear handoff exists, report what is missing without claiming new work.

## Codex ticket pickup

When Pat says “pick up your next ticket” or makes a similar request, start this workflow.

1. Query Linear for workspace `patndev`, team `Patn`, project `Canvas Sketch Vibe`, status `Backlog`, and label `builder:codex`. Page through candidates and consider them in Linear priority order, with unprioritized issues last. Skip issues with an unresolved `blocked by` link or marked “do not build without Pat.” Confirm the current status and eligibility before claiming an issue.
2. Read the full ticket body and apply the 90/75/50 confidence rule for pickup. Above 75%, act. From 50% through 75%, choose a sensible, reversible default and record it and the reason in a Linear comment. Below 50%, or at any confidence if the work touches production, auth, money, or an unapproved new dependency, comment why on the ticket, leave it in Backlog, and try the next eligible issue. If none can be picked up, report why and stop.
3. Follow [claim confirmation and recovery](docs/agent-build.md#claim-confirmation-and-recovery) before implementation. Follow the repo rules below: TypeScript only, real route paths (never `?view=`), and no edits to frozen engines. Update `.cursor/skills/` or `docs/` when relevant. Run `npm run verify` and any applicable checks and tests from the verification skill.
4. Open a PR into `dev` beginning with a plain-English **What this does** summary, a Markdown link to the Linear issue, a separate `Fixes PAT-XXX` line with the real ID, and `Closes #<github issue>` whenever a GitHub issue exists for the work. For ticket pickup, never add `automerge` or otherwise opt into auto-merge when the diff touches infrastructure, workflows, or lockfiles. The other repo shipping rules still apply.
5. Comment on the Linear issue with the PR link and any defaults or notes, then report the PR link and a short summary to Pat.

## Commands

```bash
nvm use                  # Node 24 (.nvmrc); on Cloud Agent VMs prefix PATH with nvm's v24 bin
npm install
npm run dev              # Express hosts Vite + React Router (http://localhost:5173)
npm run verify           # required before done: check:structure + lint + typecheck + test:unit + test:core + test:mcp
npm run lint:fix         # Biome format + safe fixes (lint = `biome ci .`)
npm run test:e2e         # Playwright (UI changes)
npm run test:stories     # Storybook stories in Chromium (component changes)
npm run check:structure  # kebab-case + headless boundary + Vitest-only tests + languages/file-types allowlist
npm run test:core        # recipe engine: CLI E2E + fixture goldens (Vitest)
npm run triangle -- roll packages/triangle-core/fixtures/recipes/v1/green-field.json -n 3 -o rolls
npm run triangle -- roll <file|stored-name> --save   # store rolls in data/art.sqlite (--db / ART_DB_PATH)
npm run triangle -- rolls --starred                  # also: save, recipes, star, export, export-roll
npm run triangle -- sequence <frames-dir> <recipe.json> --engine <semver> --seed <seed>
npm run triangle -- encode <sequence-dir> --gif/--mp4 [-o dir]   # GIF/MP4 from sequence frames
npm run mcp              # triangle MCP server on stdio (Cursor: .cursor/mcp.json); test:mcp = its E2E
npm run agent-bench -- --dry-run  # frozen BENCH-0N scoreboard harness (docs/agent-bench.md)
npm run guide:render -- <guide>   # re-render a docs/guides/<guide> article's images from its manifest
npm run backup           # snapshot art.sqlite + legacy sketches/assets to $ART_BACKUP_DIR (default data/backups)
npm run stack:report     # dependency versions, latest, downloads
```

## Definition of done

1. `npm run verify` passes.
2. The real artifact was checked: route opened, endpoint hit, or image rendered and looked at. See the `verify` skill.
3. **Skills & docs check:** if the change introduces or changes a pattern, route, or architecture choice, add or update the matching `.cursor/skills/` skill and/or `docs/` / `docs/web/` page in the same change. Skip only when nothing explainable changed (pure bugfix, chore, or typo) — say so in the PR.
4. One logical change per commit.

Tests: E2E over unit. Unit tests are fine while developing and can be deleted once E2E covers the behavior. Technical choices follow `docs/tech-decisions.md` (confidence rubric: > 75% decide, 50–75% suggest, < 50% trade-offs).

Test quality (details in `.cursor/rules/testing.mdc`):

- A test must fail if the behavior it names breaks. If you cannot name a one-line regression that turns it red, delete it.
- No tautological tests: do not assert that a constant, enum list, type, or mock equals the literal you just wrote, and do not re-implement the function under test inside the test. Use real inputs and assert real outputs.
- Do not mock the unit under test. Prefer real in-process collaborators and stub only external boundaries (network, clock, filesystem).
- Do not pin values that change on every release or edit. Import `ENGINE_VERSION` instead of hardcoding the current version, and do not copy lists of routes or sections. Golden fixtures are the intended exception.
- Every test needs a real assertion. A test that only saves a screenshot does not count; use `toHaveScreenshot` or assert visibility and behavior.
- Local lane (`agent-local`): add tests only for pure functions with real input/output tables. Never add tests for constants, type shapes, or mocks, and before opening the PR name one concrete breakage each new test would catch.

## Load only what the task needs

Skills live in `.cursor/skills/<name>/SKILL.md`. Read the ones that match. Don't preload the rest.

| Task | Read |
| ---- | ---- |
| "How does this work?", back after a break, naming a field/command/tool/table | `glossary` + `docs/glossary.md` |
| Orient, or anything in the current editor/preview | `canvas-sketch-vibe` |
| Any multi-step task or design choice | `engineering-principles` |
| Proving work, fixing a failing check | `verify` |
| Making or tweaking a piece with the owner (rolls, stars, exports) | `make-art` |
| Tutorials, blog posts, walkthroughs in `docs/guides/` | `write-guide` |
| Recipe/scene shape, generation randomness, SQLite tables, MCP/CLI contracts | `versioning` + the plan doc |
| New sketch type (legacy editor) | `add-sketch-type` |
| New route, page, API endpoint, external service | `add-route-page-api` |
| New signed-in page, phone layout, or panels | `responsive-route` |
| Any UI, component, Storybook, or user-facing copy change | [Design taste guide](docs/design-taste.md) + `ui-anti-slop` |
| PWA, Home Screen install, manifest, service worker, Apple icon | `pwa` |
| Image upload, assets, pixel sampling | `image-upload` |
| Porting controls from the original project | `port-pppaaattt-design-controls` |
| Opening a PR / after merge / releasing to `main` | `create-pr` / `post-merge-cleanup` + `docs/shipping.md` |
| Choosing a library, reviewing the stack | `tech-stack-review` + `docs/tech-decisions.md` |
| Product direction review | `product-review` |
| Adding, rotating, storing, or retiring secrets and credentials | `secrets-and-credentials` |
| Hosting, deploys, backups on Fly | `docs/plans/deployment.md` |
| Sentry exceptions (hosted) | `docs/ops-sentry.md` |
| Sentry, Grafana, incident-fix / self-heal PRs | `docs/plans/self-healing.md` |
| Merging PRs, watching deploys, agent secrets | `docs/agent-access.md` |
| Choosing a build lane (agent-build, Cursor, Codex) or running a labeled DeepSeek build | `docs/agent-build.md` (load-based routing rubric) |
| Agent-loop scoreboard / `eval-bench` | `docs/agent-bench.md` |
| Stress-testing a plan with the user | `grilling` |

## Subagents

Delegate when it keeps the main context small or lets work run in parallel. The parent stays responsible for the result.

| Situation | Subagent |
| --------- | -------- |
| Wide codebase searches | `explore` (say quick/medium/thorough). Ask for a summary with file paths, not file dumps |
| Checking UI behavior: preview, inspector, `/lab` grid | `computerUse`. Ask for screenshots of the specific states |
| 2–3 competing designs or art approaches | `best-of-n-runner`, one worktree each. Compare rendered output |
| Independent slices of a sweep (e.g. migrate N fixtures) | Parallel `generalPurpose`, one slice each |
| A failing CI check | `ci-investigator` |
| Fresh-eyes review of a non-trivial diff | `generalPurpose` with the diff and the relevant skill checklists |

When delegating:
- Name the exact skill files the subagent must read, and nothing else.
- Give it the verification command it must run and report.
- Don't trust a self-report. Re-run the key check in the parent before declaring done.

## Hard rules

- **TypeScript only** for hand-written code: no new `.js` / `.mjs` / `.cjs`, and no other languages (`.py`, new `.sh`, …) outside the explicit allowlist. See [`docs/languages-and-file-types.md`](docs/languages-and-file-types.md); enforced by `check:structure`.
- Kebab-case filenames under `src/`, `shared/`, `server/`, `packages/`, `app/` (enforced by `check:structure`).
- `shared/`, `server/`, `packages/` are headless: no `three`, React, or `@/`/`@features/` imports (enforced).
- Never edit a frozen recipe schema, an applied DB migration, old fixtures, or a frozen engine file. Version instead (`versioning` skill). `pr-guard` enforces that on PRs into `dev`.
- Never loosen or delete a failing check to get green.
- Spike scope: don't make drastic changes to the current editor while building the engine.
- **One nav edge, one controls edge** per page (a "sidebar" is whichever edge holds the controls for the current task). No per-page bespoke sidebars; real routes only, never `?view=`. Detail and the per-page model live in the `responsive-route` skill (T-45).
- Branch from `dev` and open every PR **into `dev`**; never base a PR on another feature branch (it gets closed when that branch is deleted). `main` only takes release PRs from `dev`. Never delete `dev` or `main`. See [`docs/shipping.md`](docs/shipping.md); enforced by the `branch flow` check.
- PR bodies include `Fixes PAT-xxx` so Linear marks the issue done on merge (`create-pr` skill). When a GitHub issue exists, also include `Closes #<github issue>` so GitHub closes it on merge to `dev` (backup: `.github/workflows/close-linked-issue.yml`).
- Owner's standing permission: agents land work on `dev` by opting into squash auto-merge (label `automerge` only; no separate GitHub approving review required) when every check is green. They do not hand-merge. They do not opt in when the diff touches a lockfile, `Dockerfile`, `fly.toml`, `.github/workflows/`, or `reference/` unless Pat has added `infra-reviewed`, and they never add that label themselves. Incident-fix / `self-heal` PRs (Sentry-triggered) never auto-merge — owner merges only ([`docs/plans/self-healing.md`](docs/plans/self-healing.md)). Merge into `main` only when the task says to release, and only with a merge commit. Never auto-merge `main`. Watch the deploy after every merge. Details: [`docs/agent-access.md`](docs/agent-access.md) and [`docs/shipping.md`](docs/shipping.md).

## Keeping this file useful

If you hit a mistake an earlier agent also made, encode it (type → `check:structure` → test → skill text, in that order) and add it to the enforcement table in the `verify` skill. Keep this file short. Detail belongs in skills.
