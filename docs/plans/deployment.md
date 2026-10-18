# Deployment plan: save art today, host on Cloudflare next

Goal: use the recipe engine (PRs [#10](https://github.com/goodeats/canvas-sketch-vibe/pull/10)–[#14](https://github.com/goodeats/canvas-sketch-vibe/pull/14)) right away, never lose a saved recipe or roll, and then run hosted **staging** and **production** with gated, fast deploys. Technical choices are tracked in [`../tech-decisions.md`](../tech-decisions.md) (T-21, T-22, S-08–S-10, X-03).

## Where things stand (2026-10-18)

- The engine, store, MCP server, guide, and glossary live in a PR stack on top of `main`: #10 → #11 → #12 → #13 → #14 (each based on the one before). `main` has none of the store or MCP yet.
- Saving is local only. Recipes and rolls go to `data/art.sqlite`. The legacy editor writes `sketches/my/*.json` and `sketches/assets/<id>/`. All of these are git-ignored, and none were backed up.
- **Cloud Agent VMs are disposable.** Art saved by a cloud agent is gone when the run ends. Until the hosted store exists, make art from Cursor on your own machine.
- There was no CI. Nothing stopped a red branch from merging.

## Phase 0: today, no hosting needed

1. **Merge the stack in order:** #10, #11, #12, #13, #14, then this PR. Use **Create a merge commit** (the repo's existing style). Squashing a stacked PR rewrites the commits that the next PR is built on, which causes conflicts. Turn on *Settings → General → Automatically delete head branches* so GitHub retargets each next PR to `main` after its parent merges. Then rebase the older [#8](https://github.com/goodeats/canvas-sketch-vibe/pull/8) on the new `main` (or close it).
2. **CI is on** (`.github/workflows/ci.yml`): `npm ci`, `npm run verify`, `npm run build` on every PR and every push to `main`. Then require it under *Settings → Branches → main → Require status checks* (`verify + build`).
3. **Make art** from Cursor chat or the CLI ([`../recipes.md`](../recipes.md), [first-image guide](../guides/first-mvp-image/README.md)).
4. **Back up** with `npm run backup`. It writes a consistent snapshot of `data/art.sqlite`, `sketches/my/`, and uploaded assets to `<ART_BACKUP_DIR>/<timestamp>/`. Set `ART_BACKUP_DIR` to a synced folder (iCloud Drive, Dropbox) in your shell profile, and you have an off-machine copy without any new account. Restore by pointing `ART_DB_PATH` (or `--db`) at a snapshot's `art.sqlite`.
5. **Prepare Cloudflare** (one-time owner setup; see [Owner setup](#owner-setup-for-phase-1)) so Phase 1 can ship as soon as its code merges.

## Phase 1: hosted on Cloudflare

```text
 browser (/lab)   Cursor MCP / CLI (ART_API_URL + Access service token)
        \               /
      Cloudflare Access  (owner login; service token for tools and CI)
              |
  Worker: static assets (Vite dist)  +  /api/* (Hono)
              |                   \
   D1 (recipes, revisions, roll rows)   R2 (roll PNGs, uploaded assets)
```

### Why this shape (measured, not assumed)

| Today (Node) | On Workers | Evidence |
| ------------ | ---------- | -------- |
| `better-sqlite3` (native) | **D1**, the same SQLite with the same Drizzle schema | `migrations/0000_init.sql` applied unchanged to a local D1 (wrangler 4.151). The generated columns `schema_version`, `canvas_width`, `canvas_height` return values from the recipe JSON |
| `@resvg/resvg-js` (native) | **`@resvg/resvg-wasm`** 2.6.2, the same resvg version | **Byte-identical PNGs**: green-field (2,500 items) 837,840 B both ways; 10,000 items at 1080×1350 1,375,066 B both ways. WASM is 2–3× slower: 334 ms vs 123 ms, and 730 ms vs 363 ms |
| PNG BLOB in the `rolls` row | **R2** object `rolls/<roll id>.png`; the row keeps the key | A D1 row or BLOB is capped at 2,000,000 bytes. A 10k-item roll is already 1.4 MB, and print sizes are larger |
| Synchronous `RecipeStore`, `db.transaction` | An async store interface with two backends (Node file, D1 + R2); D1 writes use `db.batch()` | D1 has no interactive transactions |
| Express + `fs` repositories | Hono on the Workers fetch API | The legacy repositories write to disk, so they need new backends either way |

Limits that shape the plan (Cloudflare docs, checked 2026-10-18):

- The Workers **Free** plan allows **10 ms CPU** per request, so server-side rendering needs **Workers Paid** ($5/month: 30 s CPU by default, up to 5 min).
- The **128 MB isolate memory** cap rules out huge rasters: a 4320×5400 RGBA image is about 93 MB before encoding. Print-size exports (`export-roll -w`) stay in the local CLI.
- Workers with static assets is Cloudflare's path for new full-stack apps (versions, rollbacks, Workers Logs, and cron, which Pages lacks).

### Environments

| Env | Worker | Data | Deploys | URL |
| --- | ------ | ---- | ------- | --- |
| local | `npm run dev` (the current app) / `wrangler dev` (the Worker) | `data/art.sqlite`; local D1 and R2 (Miniflare) | on save | `localhost` |
| PR preview | version of `canvas-sketch-vibe-staging` | **staging** D1/R2 (shared) | every PR push: `wrangler versions upload --preview-alias pr-<n>` | `pr-<n>-canvas-sketch-vibe-staging.<sub>.workers.dev` |
| staging | `canvas-sketch-vibe-staging` (`env.staging`) | `art-staging` D1 + R2 | every merge to `main`, after CI | `staging.<domain>` or workers.dev |
| production | `canvas-sketch-vibe` (`env.production`) | `art-production` D1 + R2 | **manual promote** of the commit already on staging; GitHub `production` environment with you as required reviewer | `art.<domain>` or workers.dev |

### Release flow

1. PR → CI (`verify` + `build`) → preview URL posted on the PR. Previews never run migrations.
2. Merge → **deploy-staging**: `wrangler d1 migrations apply art-staging --remote` → `wrangler deploy --env staging` → smoke check (`GET /api/health`, list rolls) using the Access service token.
3. **Promote**: run the *Deploy production* workflow on that same commit SHA, then approve. It records the current Time Travel bookmark (`wrangler d1 time-travel info art-production`) in the job log, applies D1 migrations, deploys, and runs the same smoke check.
4. **Roll back**: code with `wrangler rollback --env production`; data with `wrangler d1 time-travel restore art-production --bookmark <id>` (30 days on Paid).

Migration rules (extend the `versioning` skill): Drizzle stays the source (`db:generate`), wrangler applies `packages/triangle-core/migrations` (`migrations_dir`), migrations are **expand-then-contract** so the previous Worker version keeps working during a rollback, and applied migrations are never edited (already a hard rule).

### Slices (one PR each, in order)

1. **Async store with a D1 + R2 backend.** Same Drizzle schema, plus migration `0001` with a `png_key` column. The store E2E runs against both backends (the D1 backend in `@cloudflare/vitest-pool-workers`). Add a test that compares resvg-wasm and native PNG bytes.
2. **Worker + `wrangler.jsonc`.** Hono `/api/*` (recipes, revisions, rolls, roll PNG, star, roll-with-render); `assets.directory: dist`; `not_found_handling: single-page-application`; `run_worker_first: ["/api/*"]`; `env.staging` and `env.production` bindings; `preview_urls: true`; and Worker-side validation of the `Cf-Access-Jwt-Assertion` header in addition to Access.
3. **`/lab` contact sheet** (S-07) on that API: the first hosted screen to browse and star rolls.
4. **Deploy workflows** (`deploy-staging.yml`, `deploy-production.yml`, the preview job) with `cloudflare/wrangler-action`.
5. **Remote mode for the CLI and MCP**: with `ART_API_URL` and `CF_ACCESS_CLIENT_ID`/`CF_ACCESS_CLIENT_SECRET` set, they save to the hosted store, so local Cursor and cloud agents share one durable library. `triangle push` imports a local `art.sqlite`; it is idempotent because ids are UUIDs and revisions are immutable.
6. **Backups beyond Time Travel**: a nightly GitHub Actions `wrangler d1 export art-production --remote` uploaded to an `art-backups` R2 bucket. PNGs can be regenerated from revision + seed under the same engine version (plan D5); starred originals are mirrored.

The legacy editor stays local during Phase 1 (spike rule: no drastic editor changes). `npm run backup` covers its files. Hosting it later means D1/R2 implementations of `file-sketch-repository`, `file-sketch-asset-repository`, and `file-prompt-library-repository`, plus `wrangler secret put HF_TOKEN`.

### Owner setup for Phase 1

- Cloudflare account on **Workers Paid**. Run `npx wrangler login`.
- Create resources: `wrangler d1 create art-staging`, `wrangler d1 create art-production`, `wrangler r2 bucket create art-staging`, `wrangler r2 bucket create art-production`, and later `wrangler r2 bucket create art-backups`.
- **Zero Trust → Access**: one application covering the staging, production, and preview hostnames, with a policy that allows your email (one-time PIN or GitHub login). Free for up to 50 users. Create a **service token** for the CLI, MCP, and CI smoke checks.
- **GitHub**: repository secrets `CLOUDFLARE_API_TOKEN` (scopes: Workers Scripts edit, D1 edit, R2 edit) and `CLOUDFLARE_ACCOUNT_ID`; an environment `production` with you as required reviewer; branch protection on `main`.
- Optional: put a domain on Cloudflare for `art.<domain>` and `staging.art.<domain>`. workers.dev works without one.

Cost at this scale: the $5/month Workers Paid plan. It includes D1 usage far beyond one artist's library, and R2's free tier (10 GB) holds roughly 12,000 rolls at 850 KB each. Static asset requests and Access (≤ 50 users) are free.

## Phase 2: later

- **Remote MCP** over Streamable HTTP on the same Worker (T-11 revisit trigger), so any MCP client can make and save art without a local checkout.
- Custom domain, Workers Logs alerts, and gradual deployments for risky engine bumps.
- Host the legacy editor (see Phase 1) once the sketch → recipe importer lands.

## Risks

- The async store refactor touches the CLI and MCP. Keep their E2E tests as the contract and change one backend at a time.
- PR previews share staging data, and a preview with a schema change would run against an old staging schema. Previews of migration PRs need the migration applied to staging first, or a local check.
- resvg-wasm parity was measured on two recipes. The slice-1 test makes it a standing check.
- Until slice 5 lands, cloud agents can't save durable art.

## Decision log

| Date | Decision |
| ---- | -------- |
| 2026-10-18 | Plan written. CI (T-21) and `npm run backup` (T-22) shipped. Suggested: Cloudflare Workers + D1 + R2 behind Access (S-08), staging-on-merge and promote-to-production (S-09), Hono for the Worker API (S-10). Trade-off X-03: where saved art lives once hosted. |
