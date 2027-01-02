# Deployment: Fly.io staging + production, SQLite on a volume, Litestream to Tigris

Merges to `dev` deploy **staging**; release PRs `dev` → `main` deploy **production** ([`../shipping.md`](../shipping.md)). Both run the same image on Fly.io: the Express server hosting React Router (`react-router build` → `build/client` + `build/server`), the triangle CLI, and `data/art.sqlite`, unchanged, on a volume. Litestream streams the SQLite store to Tigris (Fly's S3-compatible storage) every second, so a lost machine or volume restores itself on the next boot.

```text
 browser ── HTTPS + GitHub login ─► Fly machine (1 per app; staging auto-stops, prod stays warm)
 MCP client ── HTTPS + Bearer ───► POST /mcp (triangle tools, same art.sqlite)
 shadcn CLI ── HTTPS + Bearer ───► GET /r/*.json (private @traingles registry)
                                   ├─ node server/index.ts   (Express: /healthz, /mcp, /r, /api, React Router, build/client)
                                   ├─ litestream replicate   ──► Tigris bucket (per app)
                                   └─ /data volume: art.sqlite, sketches/my, sketches/assets, prompts
```

| | Staging | Production |
| --- | --- | --- |
| Fly app | `canvas-sketch-vibe-staging` | `canvas-sketch-vibe` |
| Fly config | `fly.staging.toml` | `fly.toml` |
| Deploys on | push to `dev` (every merged PR) | push to `main` (release PR from `dev`) |
| Public URL | https://staging.traingles.com | https://traingles.com |
| Fly hostname | https://canvas-sketch-vibe-staging.fly.dev | https://canvas-sketch-vibe.fly.dev |
| Data | own volume + own Tigris bucket | own volume + own Tigris bucket |
| Machines | `min_machines_running = 0`, `auto_stop_machines = "stop"` (scale to zero when idle) | `min_machines_running = 1` (one machine always warm; avoids ~17s cold starts) |

`.github/workflows/deploy.yml` follows Epic Stack's workflow:
1. It runs `verify` + `build`, unless this commit's tree already has a green `verify + build` (same SHA, or a same-tree associated PR head — the usual squash onto `dev`). `scripts/deploy-reuse-verify.ts` decides; on any doubt it runs verify. Production still always checks that `main` only takes commits from `dev`.
2. It runs `flyctl deploy --remote-only --config <fly.toml|fly.staging.toml>` to the matching app (`fly.toml` on `main` / production with `min_machines_running = 1`; `fly.staging.toml` on `dev` / staging with `min_machines_running = 0`), using repo secrets `FLY_API_TOKEN` and a PostHog project token (`POSTHOG_API_KEY` or `VITE_PUBLIC_POSTHOG_PROJECT_TOKEN`; host defaults to `https://us.i.posthog.com`). The resolved token/host are Docker `--build-arg`s so Vite can inline them.
3. Staging then runs `scripts/staging-smoke.sh` against **https://staging.traingles.com** (never `*.fly.dev`) until `/healthz` reports the deployed commit (about 3 minutes / 180s), then checks login (including its Content-Security-Policy header), unauthenticated MCP (401), **authenticated MCP** via `scripts/mcp-smoke.ts` when repository secret `MCP_SMOKE_TOKEN_STAGING` is set (`initialize` → `tools/list` → `draft_recipe` → `validate_recipe` → tiny `run_batch`), Sentry config, the debug probe, the cross-site POST, signed-out redirects, and the public service worker and manifest. If that secret is unset, the authenticated portion logs a notice and skips (deploys still pass). Production polls `https://traingles.com/healthz` for the commit for about 3 minutes (18 attempts × 10s; PAT-207), then runs the same helper in **read-only** `--mode prod` when `MCP_SMOKE_TOKEN_PROD` is set (`initialize`, `tools/list` verifying `draft_recipe` / `tweak_recipe` / `run_batch`, and `validate_recipe` on a tiny inline fixture — no DB writes, no DeepSeek). Production serves `/sw.js` with `Cache-Control: no-cache`.

Fly's own health check (`/healthz`) gates the machine swap.

**Free-plan enforcement.** Rulesets and GitHub environments need a paid plan on a private repo (parked, [`../shipping.md`](../shipping.md)), so the deploy workflow is the gate:
- A red `verify` never reaches staging or production. Skipping verify only happens after a prior green check for the same tree.
- Production deploys only if the `main` commit is on `dev`, or is a merge commit of `dev`. A squash release, a feature merged straight into `main`, or a direct push fails before deploy.

## Why Fly (and not Cloudflare, LiteFS, Turso, or Trigger.dev)

| Option | Verdict | Reason |
| ------ | ------- | ------ |
| **Fly.io + volume + Litestream → Tigris** | **Chosen** | Runs today's code as-is (`better-sqlite3`, native resvg, Express, the CLI). The owner already ships Epic Stack apps on Fly with this exact `dev` → staging / `main` → production flow. |
| Cloudflare Workers + D1 + R2 | Later, if ever | Measured 2026-10-18: the schema ports to D1 and resvg-wasm matches native PNGs byte for byte. But it needs an async store, a D1/R2 backend, and a Worker API before the first deploy, and D1 caps rows at 2 MB (PNGs would move to R2). |
| LiteFS (Epic Stack's choice) | No | Fly's docs now say "We are not able to provide support or guidance for this product" and warn against combining it with autostop. LiteFS Cloud was shut down. We run one machine, so we don't need its replication anyway. |
| Litestream | Yes | Actively maintained (v0.5.17, 2026-08-31). Detects Tigris endpoints and applies the right settings. One machine writes, so there are no lease or failover issues. |
| Turso (hosted libSQL) | Not now | Gives a managed DB that many machines can share, plus database branching for previews. The cost is the same async-store refactor as D1. Revisit for multi-region or per-PR preview databases. |
| Trigger.dev | Not now | A roll renders in under 1 s (2,500 items) inside the request. Revisit for long jobs: batches of variations, print-size exports, scheduled posting. |

## What was verified (2026-10-18, Docker on the agent VM, rclone's S3 server standing in for Tigris)

- The image builds (`node:24-bookworm-slim`, Litestream 0.5.17): 1.23 GB on disk, 263 MB compressed.
- `/healthz` answers 200 without auth. With no session the app returns 401 (API) or redirects to `/login` (pages). After GitHub OAuth as the allowlisted user, the SPA and `/api/sketches` work. Production refuses to start without GitHub OAuth secrets. `server/auth-gate.test.ts` covers this.
- Duplicating a sketch through the API writes `/data/sketches/my/hosted-test-copy.json` on the volume.
- `triangle roll --save` inside the container creates `/data/art.sqlite`; Litestream picks it up and uploads LTX files.
- **Disaster test:** stop the container (SIGTERM and SIGINT), **delete the volume**, boot a new container on an empty volume. Litestream restores the store, `PRAGMA integrity_check` returns `ok`, all rolls are listed, and a roll's PNG is **byte-identical** to the one exported before the wipe. A roll saved right before SIGINT survived.
- **Point-in-time restore:** `litestream restore -timestamp` returned the earlier roll count; restoring to latest returned all rolls.

## Owner setup (one time)

These are the same steps as [Epic Stack's deployment guide](https://github.com/epicweb-dev/epic-stack/blob/main/docs/deployment.md), minus LiteFS and Consul: Litestream replaces them, and it needs no `fly consul attach`. Steps 1–4 have no secrets in them, so a Cursor cloud agent can run them for you (see *Setup from a cloud agent*).

1. **Log in.** Run `fly auth login`, then `fly auth whoami`. The email must match the account you use in the browser.
2. **Create the apps.** The names must match `fly.toml` / `fly.staging.toml` (`app`) and `deploy.yml`:
   ```bash
   fly apps create canvas-sketch-vibe
   fly apps create canvas-sketch-vibe-staging
   ```
3. **Create the volumes.** If `iad` isn't near you, change the region here and in `primary_region` in both Fly config files.
   ```bash
   fly volumes create data --region iad --size 1 --yes --app canvas-sketch-vibe
   fly volumes create data --region iad --size 1 --yes --app canvas-sketch-vibe-staging
   ```
4. **Create Tigris storage**, one bucket per app. This also sets `BUCKET_NAME` and the `AWS_*` secrets on the app:
   ```bash
   fly storage create --app canvas-sketch-vibe --name canvas-sketch-vibe-store --yes
   fly storage create --app canvas-sketch-vibe-staging --name canvas-sketch-vibe-staging-store --yes
   ```
5. **Set the app secrets.** Set these in the [Fly dashboard](https://fly.io/dashboard), on each app's *Secrets* page, or from a terminal. GitHub OAuth setup is in *Access* below — create the OAuth apps **before** setting these, and set them on **both** Fly apps **before** merging a PR that requires them (use `--stage` so the running PIN-gated machines are not restarted). Token-minting and secret-creation steps are kept privately, not in this repo.
   - `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` (required): from that environment's GitHub OAuth app.
   - `ALLOWED_GITHUB_USER_ID` (required): the numeric GitHub user id of `goodeats` (not the login string). See *Access*.
   - `SESSION_SECRET` (required): a random value that nobody types. Already set on the apps. Rotating it signs every browser out.
   - `MCP_BEARER_TOKEN` (optional, required for remote MCP): a long random value nobody types. The app boots without it; `POST /mcp` then returns 503 until you set one.
   - `MCP_ALLOWED_ORIGINS` (optional): comma-separated origins (`https://host[:port]`) allowed when a request sends `Origin`. Compared as canonical scheme+host+port, not hostnames. Same-origin and clients with no `Origin` are already allowed.
   - `REGISTRY_TOKEN` (optional, required for the private `@traingles` shadcn registry): a long random value nobody types. Pat sets it as a Fly secret himself. Never commit. Unset or wrong → `GET /r/*.json` is 401 JSON. See [`../registry.md`](../registry.md).
   - `APP_ORIGIN` (optional): canonical origin for OAuth `redirect_uri` and the browser mutation allowlist (`https://traingles.com` or `https://staging.traingles.com`). If unset, staging/production Fly app names map to those URLs; local default is `http://localhost:5173`. Never taken from the `Host` header.
   - `HF_TOKEN` (optional): used by the Prompts workspace.
   - `SENTRY_DSN` (optional until the Sentry SDK ships, then required for events): per-app DSN from Sentry org `patn-dev`. Staging DSN on `canvas-sketch-vibe-staging`, production DSN on `canvas-sketch-vibe`. Unset = SDK no-op. Do not use `fly ext sentry create` (retired). See [`../ops-sentry.md`](../ops-sentry.md) and [`self-healing.md`](self-healing.md).
   - `SENTRY_PROBE_TOKEN` (optional, **staging only**): Bearer token for `GET /debug-sentry`. Do not set on production.
   - `STAGING_TEST_LOGIN_TOKEN` (optional, **staging only**, PAT-440): Bearer token for `GET`/`POST /auth/staging-test-login`. Seeds a non-owner tester with an isolated art SQLite file beside `ART_DB_PATH`. Pat sets this on the staging Fly app himself; never set it on production. Unset or wrong → 404 / 401. The token must never appear in the client bundle, URLs, or logs.
   - `POSTHOG_API_KEY` (required for PostHog; `VITE_PUBLIC_POSTHOG_PROJECT_TOKEN` is an accepted alias): public project token for shared PostHog project **780198**. Already set on both Fly apps under `POSTHOG_API_KEY` — do **not** duplicate it as a second Fly secret. Runtime env for `server/instrument.ts` OTEL lifecycle logs (`server_listening`, `server_listen_failed`, `server_shutdown_started` under `service.name=canvas-sketch-vibe-server`) and for `posthog-node` Studio funnel events (`storefront_click_out` on public `GET /go/:publicationId`, `order_logged` when a publication's `orders` increases — see `server/posthog.ts` / `shared/posthog/funnel.ts`). Fly secrets alone do **not** fix the browser client — Vite inlines `VITE_*` at image **build** time (step 6). Optional `VITE_PUBLIC_POSTHOG_HOST` defaults to `https://us.i.posthog.com`. Staging and production share one project; filter by the `environment` super property (`staging` | `production` | `development`), derived like Sentry from `FLY_APP_NAME` on the server and from hostname on the client (`shared/posthog/environment.ts`). Do not create a second PostHog project.

   `--stage` applies secrets on the next deploy. Without `--stage` the machine restarts with them right away. `ACCESS_PIN` is unused after the GitHub gate ships; leave it until the new deploy is healthy, then `fly secrets unset ACCESS_PIN --app <app>`.
6. **Give GitHub the deploy token and PostHog build secret.** Create a Fly org token and store it as the repository secret `FLY_API_TOKEN` (*Settings → Secrets and variables → Actions*). Also set repository secret `POSTHOG_API_KEY` (preferred; same public project token already on Fly) **or** `VITE_PUBLIC_POSTHOG_PROJECT_TOKEN`. Optional `VITE_PUBLIC_POSTHOG_HOST` — if unset, deploy defaults to `https://us.i.posthog.com`. The Deploy workflow passes the resolved token/host as Docker `--build-arg`s so `posthog-js` in `app/entry.client.tsx` is initialized in the client bundle; without a token the browser silently ships with no analytics. Token-minting steps are kept privately, not in this repo. `FLY_API_TOKEN` covers both apps, as in Epic Stack. Repository secrets are free on private repos; environment secrets are not. `invalid header field value for "Authorization"` in the deploy log means the pasted token was broken across lines.
   - **Recipe inference (PAT-405)** — Pat sets Fly secrets separately on each app. Use the appropriate local environment values for each command. Keep `HF_ROUTING_ENABLED=false` in production until staging telemetry justifies wider use. An owner demo can still use HF when its token is present.

     ```sh
     fly secrets set --app canvas-sketch-vibe-staging DEEPSEEK_API_KEY="$DEEPSEEK_API_KEY" DEEPSEEK_MODEL=deepseek-chat HF_TOKEN="$HF_TOKEN" HF_ROUTING_ENABLED=true
     fly secrets set --app canvas-sketch-vibe DEEPSEEK_API_KEY="$DEEPSEEK_API_KEY" DEEPSEEK_MODEL=deepseek-chat HF_TOKEN="$HF_TOKEN" HF_ROUTING_ENABLED=false
     ```

     Pat can override defaults with the same command. HF shares the image generation token. `HF_MODEL` includes the provider suffix (default `Qwen/Qwen2.5-72B-Instruct:cheapest`). `HF_DAILY_REQUEST_CAP` defaults to 100 attempts per rolling 24 hours (maximum 1000) in the adjacent `.hf.sqlite` database. `HF_MAX_TOKENS` defaults to 8192 (maximum 8192). Zero or invalid limits disable HF requests. There is no daily USD cap.

     Compare `inference_call` in Fly stderr or PostHog by environment, tool, provider and model. Each validation retry gets a new event. Attempts count network dispatches including fallback. Provider and model identify the final route, even on failure (status 0 means no response). Check fallback_reason and demo_override before comparing totals. For successful calls, estimated_usd uses numeric usage.cost or token counts multiplied by Pat’s optional Fly rates per million tokens, `HF_INPUT_USD_PER_MILLION` and `HF_OUTPUT_USD_PER_MILLION` or `DEEPSEEK_INPUT_USD_PER_MILLION` and `DEEPSEEK_OUTPUT_USD_PER_MILLION`. Update rates when models change. Missing estimates represent unknown spend. Estimates exclude failed attempts and may differ from bills due to caching or dynamic routing.

   - **DeepSeek limits (optional Fly environment settings, PAT-428)** — `DEEPSEEK_DAILY_REQUEST_CAP` defaults to 100 attempts per rolling 24 hours (maximum 1000). Drafts, tweaks, batch prompts, validation retries and HF fallbacks reserve before dispatch, including failures. Workers sharing the same `ART_DB_PATH` share the adjacent `.deepseek.sqlite` counter. Separate volumes have independent budgets. `DEEPSEEK_CONCURRENCY_CAP` defaults to 2 in-flight requests per process (maximum 10). `DEEPSEEK_MAX_TOKENS` defaults to 4096 output tokens per request (maximum 8192). Zero or invalid settings disable direct calls. These limits bound calls and output tokens, not dollar cost.
   - **MCP smoke secrets (PAT-409, optional until set):** `MCP_SMOKE_TOKEN_STAGING` and `MCP_SMOKE_TOKEN_PROD`. Each should be a Bearer that `/mcp` accepts on that environment — either that app’s Fly `MCP_BEARER_TOKEN` (operator) or a personal MCP token from `/settings/mcp`. Staging needs scopes that cover `draft_recipe` / `validate_recipe` / `run_batch` (`read` + `generate` + `batch`, or operator). Prod should be **read-only** (`read` is enough). Staging also needs Fly `DEEPSEEK_API_KEY` for `draft_recipe`. Never commit these values; the smoke helper never prints them. Until set, deploy smoke skips the authenticated checks with a notice.
7. **First deploy.** Merge any PR into `dev`, or run *Actions → Deploy → Run workflow* on `dev`. Then open https://staging.traingles.com.

Until steps 5–6 are done, the deploy job fails. Without `FLY_API_TOKEN` it can't deploy. Without `POSTHOG_API_KEY` or `VITE_PUBLIC_POSTHOG_PROJECT_TOKEN` as a GitHub Actions secret, the Docker build would ship a no-op PostHog client. Without `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `ALLOWED_GITHUB_USER_ID`, `SESSION_SECRET`, and a PostHog token Fly secret (`POSTHOG_API_KEY` or `VITE_PUBLIC_POSTHOG_PROJECT_TOKEN`), the deploy job stops before touching the running machine. The server would refuse to start without the GitHub gate secrets anyway, by design.

### Setup from a cloud agent

The agent runs `fly auth login` in a terminal on its VM and posts the `https://fly.io/app/auth/cli/...` link. You open it, approve, and the agent runs steps 2–4 and checks the result. Don't paste passwords or tokens into chat; set them yourself with steps 5–6. When setup is done, the agent runs `fly auth logout`.

To let future agents run `fly` without the login link, add a Fly token as `FLY_API_TOKEN` in *Cursor Dashboard → Cloud Agents → Secrets*. It's injected into new agent VMs. Token-minting steps are kept privately, not in this repo. That gives agents full access to your Fly org, so prefer a token with an expiry, and revoke it when you're done.

## Day to day

- **Use it:** open https://staging.traingles.com or https://traingles.com and click **Sign in with GitHub**. Only the allowlisted GitHub user (`goodeats`) can get a session. The session lasts 30 days per browser. To sign out, send `POST /logout` (this browser) or `POST /logout-everywhere` (every browser). The public hostnames are spelled **traingles.com** (intentional).
- **Engine CLI on the hosted store:** run `fly ssh console --app canvas-sketch-vibe -C "sh -c 'cd /app && npm run triangle -- rolls --starred'"`. Production keeps one machine warm (`min_machines_running = 1`). Staging still auto-stops when idle — open https://staging.traingles.com first if the console hangs on a cold start.
- **Remote MCP:** point a Streamable HTTP client at `https://<app>.fly.dev/mcp` with `Authorization: Bearer <MCP_BEARER_TOKEN>`. Same tools as local stdio, against `/data/art.sqlite`. See [`../recipes.md`](../recipes.md). Hosted `/lab` is the next slice.
- **Logs:** `fly logs --app <app>`. **Status:** `fly status --app <app>`. **Metrics / log search:** [fly-metrics.net](https://fly-metrics.net) (Fly Grafana + Prometheus; 7-day Grafana log search from the app dashboard). **Exceptions:** Sentry (`docs/ops-sentry.md`); staging project `canvas-sketch-vibe-staging`, prod `canvas-sketch-vibe`. Verify ingestion: `curl -fsS https://staging.traingles.com/debug-sentry -H "Authorization: Bearer $SENTRY_PROBE_TOKEN"`. **Product analytics:** PostHog project 780198 (US Cloud). After deploy, a signed-in visit should produce `$pageview` / `$identify` with `environment=staging` or `environment=production`. Server lifecycle logs appear under PostHog Logs (`service.name=canvas-sketch-vibe-server`) when the Fly runtime secrets above are set. Self-heal PRs: [`self-healing.md`](self-healing.md).

## Backups and restore

| What | Protected by | Restore |
| ---- | ------------ | ------- |
| `art.sqlite` (recipes, revisions, rolls) | Litestream → Tigris, about 1 s behind; hourly snapshots kept 7 days | Automatic when the volume is empty. Point in time: `fly ssh console -C "litestream restore -config /app/litestream.yml -timestamp <RFC3339> -o /data/restored.sqlite /data/art.sqlite"`, then stop the app, swap the files, and start it |
| Legacy editor files (`sketches/my`, uploads, `prompts`) | Fly volume snapshots, daily, kept 14 days (`snapshot_retention`) | `fly volumes snapshots list <volume-id>`, then `fly volumes create data --snapshot-id <id>` |
| Pre-migration state | Five timestamped `art.sqlite.bak-…` files beside the database | Validate a copy as below before offline replacement |
| Independent download | Signed-in GitHub owner | Open `/api/backup/art.sqlite` on the target app (GET). Auth-disabled servers refuse downloads. |

Before pending migrations on an existing store, SQLite runs `VACUUM INTO` to include committed WAL writes. Snapshot failure stops migration. Allow room for a sixth copy before rotation. These files share the volume's failure domain. Litestream remains the off-volume backup. Downloads include private account and session data. Store them encrypted and keep them out of source control.

### Monthly restore drill

On the first business day each month, download a fresh copy from each app. From the download directory, restore into a private temporary directory on a trusted machine with SQLite installed.

```sh
drill=$(mktemp -d)
sqlite3 -readonly art.sqlite ".backup '$drill/restored.sqlite'"
sqlite3 -readonly "$drill/restored.sqlite" 'PRAGMA integrity_check; SELECT count(*) FROM rolls;'
```

Record date, app, integrity result and count. Require `ok` and compare the count with the expected library size and previous drill. Investigate unexpected drops before trusting the backup. Remove the temporary copy after inspection.

### Bad write within retention

Pause edits and download the current state first. Choose a UTC instant just before the write. Without SSH, use a trusted workstation with the image's Litestream version, the target app's existing Tigris read access and environment for `litestream.yml` (including `ART_DB_PATH=/data/art.sqlite`). From the repository root, set `BEFORE` to that RFC3339 timestamp and run:

```sh
drill=$(mktemp -d)
litestream restore -config litestream.yml -timestamp "$BEFORE" -o "$drill/before.sqlite" /data/art.sqlite
sqlite3 -readonly "$drill/before.sqlite" 'PRAGMA integrity_check; SELECT count(*) FROM rolls;'
```

Check affected rows too (unstarring leaves the count unchanged). Without bucket access use the Fly command above. Browser downloads capture only the present. Replacing hosted data still requires volume access. Stop writers and replication, preserve the original database together with its WAL and SHM, and install the validated copy without stale sidecars. Restart, check the affected rows and confirm replication resumed. A full rollback loses subsequent changes and may revive old sessions. Invalidate sessions after recovery.

## Risks and limits

- One machine per app, so there's a few seconds of downtime per deploy. Production stays warm (`min_machines_running = 1` in `fly.toml`). Staging scales to zero (`min_machines_running = 0` in `fly.staging.toml`) and pays a cold start after idle — fine for one user. Don't scale to two machines: they would each have their own volume and SQLite file.
- Litestream is asynchronous: a hard crash can lose up to about the last second of writes. A normal stop syncs first (`kill_timeout = 30`).
- Each app replicates to its own bucket. Never point two apps at the same bucket and path (Litestream warns that this corrupts the replica).
- The runtime image keeps `tsx` (T-02) after `npm prune --omit=dev` so Express, MCP, and the triangle CLI still run TypeScript sources. Playwright, Storybook, Vitest, Biome, and other build/test tools are pruned (T-46). Bundling the server to drop `tsx` entirely remains a later optimization.
- Browser access is the GitHub account of one owner. See *Access*. Anyone else who authorizes the OAuth app gets a 403 and no row in `users`. Remote MCP stays on a Bearer secret until PAT-82.

## Access: GitHub OAuth (owner only)

`server/middleware/auth-gate.ts` gates everything except `/healthz` and `/mcp`:
- **Pages** redirect to `/login?next=<path>`, a full page with **Sign in with GitHub**.
- **The API** answers `401 {"error":"Sign in required"}`.
- **After GitHub OAuth** as the allowlisted numeric user id, the server creates (or reuses) a `users` + `connections` row, inserts a `sessions` row, and sets a signed, `HttpOnly`, `Secure` (in production), `SameSite=Lax` cookie that holds the session id. The session lasts 30 days. `POST /logout` deletes that row; `POST /logout-everywhere` deletes every session for that user.
- **Anyone else** who completes GitHub OAuth gets a 403 page. No account is created. Signups are off.
- OAuth uses `state` plus PKCE (`S256`). State and the PKCE verifier sit in `oauth_attempts` (10-minute TTL, single-use); the cookie holds only an opaque id. Browser mutations (route actions, `/api` writes, auth POSTs) are origin-checked (`Sec-Fetch-Site` + this deploy’s canonical `Origin`/`Referer`; staging is not trusted on production). Logout is POST-only. Login has a honeypot. Auth routes are rate-limited (20 unsuccessful attempts / 15 min / IP). `POST /mcp` and `/healthz` are not origin-guarded this way.
- Hosted POST limits use independent 60-second windows per process. MCP allows 120 requests per authenticated token and 240 per IP. Batch creation (browser and MCP combined) and HF image generation each allow 10 per user or token and 30 per IP. Anonymous local browser calls use the socket IP. OAuth registration allows 10 per IP, token and revoke each allow 30 per IP. Each store caps tracked keys at 10,000 plus shared overflow counters. Restarting resets the counters. HTTP 429 includes Retry-After in seconds. MCP run_batch reports status 429 and retryAfter in seconds in structuredContent.

Locally, leave the GitHub env vars unset and the editor stays open. Production (`NODE_ENV=production`) refuses to boot if `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `ALLOWED_GITHUB_USER_ID`, or `SESSION_SECRET` is missing.

`POST /mcp` is **not** the browser session. Origin and Bearer checks run before the body is read. Auth is `Authorization: Bearer` against `MCP_BEARER_TOKEN` (`crypto.timingSafeEqual` on SHA-256 digests). GET/DELETE `/mcp` return 405. The SDK response body is streamed with backpressure; a client disconnect aborts the handler. SIGINT/SIGTERM call `handler.close()` then `server.close()`. OAuth 2.1 + RFC 9728 resource metadata is a later slice (PAT-82); the `WWW-Authenticate: Bearer` challenge is shaped so `resource_metadata=` can be added then.

### Create the GitHub OAuth apps (you, once per environment)

Make **two** OAuth apps (staging and production) while signed in as `goodeats`. GitHub OAuth apps allow [up to 10 callback URLs](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/creating-an-oauth-app); we register **one** per app — that environment's custom domain. Sign in at the custom domain; the server sends GitHub `redirect_uri` from the canonical origin (`APP_ORIGIN`, else the Fly app name), never the request `Host`.

Public host is **traingles.com** (intentional spelling). Each OAuth app needs:

| | Staging | Production |
| --- | --- | --- |
| Application name | Canvas Sketch Vibe (staging) | Canvas Sketch Vibe |
| Homepage URL | https://staging.traingles.com | https://traingles.com |
| Authorization callback URL | `https://staging.traingles.com/auth/github/callback` | `https://traingles.com/auth/github/callback` |

Leave extra callback slots empty. Do not enable wildcard matching on the callback URL.

Client-secret creation and staging of `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, and `ALLOWED_GITHUB_USER_ID` on each Fly app are kept privately, not in this repo. Confirm your numeric GitHub user id yourself (`curl -s https://api.github.com/users/goodeats | jq .id`; currently `3760184`) before setting `ALLOWED_GITHUB_USER_ID`. `SESSION_SECRET` is already on both apps. If the deploy job says a secret is missing, set it and re-run Deploy — it fails *before* replacing the running machine.

Agents checking pages: `/healthz` stays public. Browser APIs need a real GitHub session cookie (OAuth cannot be completed with `curl` alone).

If **Sign in with GitHub** fails, `fly logs --app canvas-sketch-vibe-staging` shows a JSON line `{ msg: "auth-gate", event, reason, ... }` or `{ msg: "origin-guard", event: "blocked", ... }` with no secrets. Origin-guard logs only a sanitized scheme+host, never a Referer/Origin query. `origin-guard` `blocked` means `Sec-Fetch-Site` was `cross-site`, or `Origin`/`Referer` was not this deploy’s origin and `Sec-Fetch-Site` was not `same-origin`. `Origin: null` with `Sec-Fetch-Site: same-origin` is allowed (plain HTML login form POST). `oauth_start_rejected` with `honeypot` means the hidden login field was filled. `oauth_callback_rejected` is the return from GitHub: `missing_cookie` (no `csv_session` on the callback), `cookie_unreadable` (present but expired or bad signature), `missing_oauth_state` (cookie decoded but no unused attempt row), `state_mismatch`, or `github_exchange_failed`. OAuth `state` and PKCE live in `oauth_attempts`, keyed by an opaque id on the cookie. The cookie is host-only, `SameSite=Lax` (Strict would drop it on GitHub's redirect), `Secure` in production, `Path=/`. Sign in at the custom domain so the allowlisted origin matches the registered callback.

Trust proxy is on in production so `Secure` cookies, `https://` `redirect_uri`, and `req.ip` (not the Fly edge) work behind Fly.

## Decision log

| Date | Decision |
| ---- | -------- |
| 2026-10-18 | First plan (closed PR #15) leaned Cloudflare Workers + D1 + R2. Revised the same day: the owner prefers Fly.io, so Fly + volume + Litestream → Tigris ships now with no port. Staging deploys from `dev`, production from `main`; Basic auth gate; `/healthz`. Cloudflare measurements kept for reference above. |
| 2026-10-18 | Owner stays on GitHub Free. GitHub environments were dropped for one repo-level `FLY_API_TOKEN` (Epic Stack's setup). Production deploys now check that `main`'s commit came from `dev`. Setup steps renumbered to match Epic Stack. Secrets are set by the owner in the Fly and GitHub UIs, never through chat. |
| 2026-10-26 | The owner found the Basic auth browser dialog too crude. It was replaced by a full-page PIN login (`ACCESS_PIN`, 4 to 8 digits) with a 30-day signed cookie and per-client and global lockouts. `SESSION_SECRET` is now required. The deploy checks both secrets exist before replacing the machine. `basic-auth` was removed. |
| 2026-11-07 | Hosted triangle MCP over Streamable HTTP at `POST /mcp` (PAT-80 / #49): SDK v2 `createMcpHandler` wrapping `createServer`, stateless, Bearer `MCP_BEARER_TOKEN`, Origin allowlist. Mounted after `/healthz` and before the browser gate. Unset token fails closed (503) without crashing the app. Full OAuth deferred to PAT-82. |
| 2026-11-07 | PAT-99: PIN gate replaced by GitHub OAuth restricted to `ALLOWED_GITHUB_USER_ID`. Epic-style `users` / `connections` / `sessions` tables in `art.sqlite`. `/healthz` public; `/mcp` still Bearer. Public hostnames are `traingles.com` / `staging.traingles.com` (intentional spelling). Each OAuth app gets that environment's homepage and a single custom-domain callback. GitHub allows up to 10 callbacks; we register one. |
| 2026-11-07 | Spec review of #57: stream the SDK body with backpressure and AbortSignal on disconnect; compare canonical origins (scheme+host+port); auth and origin before body parse so unauthenticated junk is 401 and the SDK owns JSON-RPC parse errors; tighter Bearer regex; `handler.close()` on SIGINT/SIGTERM. |
| 2026-11-07 | PAT-104 Sentry SDK: `@sentry/node` + `@sentry/react`, DSN from `SENTRY_DSN`, no-op when unset, runtime `/sentry-config` for the browser, staging-only `/debug-sentry`. Ops: [`../ops-sentry.md`](../ops-sentry.md). |
| 2026-11-07 | PAT-110: Epic Stack 035 CSRF. SameSite=Lax cookies, no mutating GET, origin allowlist middleware on browser mutations, login honeypot, OAuth state/PKCE in AuthStore, `redirect_uri` from canonical origin. |
| 2026-11-07 | Monitoring (PAT-104/105 design): `fly ext sentry create` is retired (live API error on `canvas-sketch-vibe-staging`). Reuse the Fly-SSO Sentry org and set `SENTRY_DSN` by hand. Dashboards stay on fly-metrics.net. Plan: [`self-healing.md`](self-healing.md). |
| 2026-11-22 | PAT-138: origin guard allows `Sec-Fetch-Site: same-origin` with `Origin: null` (login form POST); auth pages `Referrer-Policy: same-origin`. |
| 2026-12-01 | PAT-208 (T-46): slim the Fly runtime image — BuildKit npm cache mount, `npm prune --omit=dev` plus keep `tsx`, copy pruned `node_modules` separately from app/engine paths, tighten `.dockerignore` (still ship `docs/web` + guide images into the build stage). |
| 2026-12-01 | PAT-229: wire PostHog public token/host as Docker build-args (GitHub Actions secrets) and Fly runtime secrets so `posthog-js` and server OTEL logs ingest into shared project 780198; `environment` super property from `shared/posthog/environment.ts`. Accept Fly-native `POSTHOG_API_KEY` as token alias; host defaults to US Cloud. |
| 2026-12-02 | PAT-230: Studio funnel v1 — client `$pageview` query-param attribution, public `GET /go/:publicationId` → `storefront_click_out`, `order_logged` from PublicationsApi via `posthog-node` (`server/posthog.ts`). No new tables. |
| 2026-12-20 | PAT-312: split Fly configs — `fly.toml` (production) keeps `min_machines_running = 1` so traingles.com stays warm; `fly.staging.toml` keeps `min_machines_running = 0` + `auto_stop_machines = "stop"`. Deploy selects `--config` by branch. |
| 2026-12-26 | PAT-409: post-deploy MCP smoke. Staging (`scripts/staging-smoke.sh` → `scripts/mcp-smoke.ts --mode staging`) calls authenticated `draft_recipe` → `validate_recipe` → tiny `run_batch` when GitHub secret `MCP_SMOKE_TOKEN_STAGING` is set. Production adds read-only `initialize` / `tools/list` / `validate_recipe` when `MCP_SMOKE_TOKEN_PROD` is set. Missing secrets skip with a notice (no deploy fail). Tokens never logged. |
