# Deployment: Fly.io staging + production, SQLite on a volume, Litestream to Tigris

Merges to `dev` deploy **staging**; release PRs `dev` → `main` deploy **production** ([`../shipping.md`](../shipping.md)). Both run the same image on Fly.io: the current Express server, the Vite build, the triangle CLI, and `data/art.sqlite`, unchanged, on a volume. Litestream streams the SQLite store to Tigris (Fly's S3-compatible storage) every second, so a lost machine or volume restores itself on the next boot.

```text
 browser ── HTTPS + PIN page ────► Fly machine (1 per app, auto-stop)
 MCP client ── HTTPS + Bearer ───► POST /mcp (triangle tools, same art.sqlite)
                                   ├─ node server/index.ts   (Express: API + dist/ + /mcp)
                                   ├─ litestream replicate   ──► Tigris bucket (per app)
                                   └─ /data volume: art.sqlite, sketches/my, sketches/assets, prompts
```

| | Staging | Production |
| --- | --- | --- |
| Fly app | `canvas-sketch-vibe-staging` | `canvas-sketch-vibe` |
| Deploys on | push to `dev` (every merged PR) | push to `main` (release PR from `dev`) |
| URL | https://canvas-sketch-vibe-staging.fly.dev | https://canvas-sketch-vibe.fly.dev |
| Data | own volume + own Tigris bucket | own volume + own Tigris bucket |

`.github/workflows/deploy.yml` follows Epic Stack's workflow:
1. It runs `verify` + `build`.
2. It runs `flyctl deploy --remote-only` to the matching app, using one repo secret, `FLY_API_TOKEN`.
3. It waits until `/healthz` reports the deployed commit.

Fly's own health check (`/healthz`) gates the machine swap.

**Free-plan enforcement.** Rulesets and GitHub environments need a paid plan on a private repo (parked, [`../shipping.md`](../shipping.md)), so the deploy workflow is the gate:
- A red `verify` never reaches staging or production.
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
- `/healthz` answers 200 without auth. With no or wrong credentials the app returns 401. With credentials, the SPA and `/api/sketches` work. Production refuses to start without credentials configured. `server/app.test.ts` covers all of this. (Verified with the original Basic auth gate; the PIN page replaced it on 2026-10-26, see *Access*.)
- Duplicating a sketch through the API writes `/data/sketches/my/hosted-test-copy.json` on the volume.
- `triangle roll --save` inside the container creates `/data/art.sqlite`; Litestream picks it up and uploads LTX files.
- **Disaster test:** stop the container (SIGTERM and SIGINT), **delete the volume**, boot a new container on an empty volume. Litestream restores the store, `PRAGMA integrity_check` returns `ok`, all rolls are listed, and a roll's PNG is **byte-identical** to the one exported before the wipe. A roll saved right before SIGINT survived.
- **Point-in-time restore:** `litestream restore -timestamp` returned the earlier roll count; restoring to latest returned all rolls.

## Owner setup (one time)

These are the same steps as [Epic Stack's deployment guide](https://github.com/epicweb-dev/epic-stack/blob/main/docs/deployment.md), minus LiteFS and Consul: Litestream replaces them, and it needs no `fly consul attach`. Steps 1–4 have no secrets in them, so a Cursor cloud agent can run them for you (see *Setup from a cloud agent*).

1. **Log in.** Run `fly auth login`, then `fly auth whoami`. The email must match the account you use in the browser.
2. **Create the apps.** The names must match `fly.toml` (`app`) and `deploy.yml` (`-staging`):
   ```bash
   fly apps create canvas-sketch-vibe
   fly apps create canvas-sketch-vibe-staging
   ```
3. **Create the volumes.** If `iad` isn't near you, change the region here and in `primary_region` in `fly.toml`.
   ```bash
   fly volumes create data --region iad --size 1 --yes --app canvas-sketch-vibe
   fly volumes create data --region iad --size 1 --yes --app canvas-sketch-vibe-staging
   ```
4. **Create Tigris storage**, one bucket per app. This also sets `BUCKET_NAME` and the `AWS_*` secrets on the app:
   ```bash
   fly storage create --app canvas-sketch-vibe --name canvas-sketch-vibe-store --yes
   fly storage create --app canvas-sketch-vibe-staging --name canvas-sketch-vibe-staging-store --yes
   ```
5. **Set the app secrets.** Set these in the [Fly dashboard](https://fly.io/dashboard), on each app's *Secrets* page, or from a terminal:
   - `ACCESS_PIN` (required): **you** pick it, 4 to 8 digits, and should use a different one per app. It's what you type on the login page.
   - `SESSION_SECRET` (required): a random value that nobody types. An agent may set it: `fly secrets set --stage SESSION_SECRET=$(openssl rand -hex 32) --app <app>`.
   - `MCP_BEARER_TOKEN` (optional, required for remote MCP): a long random value nobody types. `fly secrets set MCP_BEARER_TOKEN=$(openssl rand -hex 32) --app <app>`. The app boots without it; `POST /mcp` then returns 503 until you set one.
   - `MCP_ALLOWED_ORIGINS` (optional): comma-separated origins (`https://host[:port]`) allowed when a request sends `Origin`. Compared as canonical scheme+host+port, not hostnames. Same-origin and clients with no `Origin` are already allowed.
   - `HF_TOKEN` (optional): used by the Prompts workspace.

   From a terminal: `fly secrets set --stage ACCESS_PIN=<digits> --app <app>`. `--stage` applies it on the next deploy. Without `--stage` the machine restarts with it right away. Setting the PIN again replaces it (this is how to reset a forgotten one) and signs out every browser.
6. **Give GitHub one deploy token.** Create it and copy it in one step, so no line breaks get in:
   ```bash
   fly tokens create org --name github-deploy --expiry 8760h | tr -d '\n' | pbcopy   # macOS; or pipe to: gh secret set FLY_API_TOKEN
   ```
   Then go to *Settings → Secrets and variables → Actions → New repository secret*, name it `FLY_API_TOKEN`, and paste. It covers both apps, as in Epic Stack. Repository secrets are free on private repos; environment secrets are not. `invalid header field value for "Authorization"` in the deploy log means the pasted token was broken across lines.
7. **First deploy.** Merge any PR into `dev`, or run *Actions → Deploy → Run workflow* on `dev`. Then open https://canvas-sketch-vibe-staging.fly.dev.

Until steps 5–6 are done, the deploy job fails. Without `FLY_API_TOKEN` it can't deploy. Without `ACCESS_PIN` and `SESSION_SECRET`, the deploy job stops before touching the running machine. The server would refuse to start without them anyway, by design.

### Setup from a cloud agent

The agent runs `fly auth login` in a terminal on its VM and posts the `https://fly.io/app/auth/cli/...` link. You open it, approve, and the agent runs steps 2–4 and checks the result. Don't paste passwords or tokens into chat; set them yourself with steps 5–6. When setup is done, the agent runs `fly auth logout`.

To let future agents run `fly` without the login link, add a Fly token as `FLY_API_TOKEN` in *Cursor Dashboard → Cloud Agents → Secrets*. It's injected into new agent VMs. That gives agents full access to your Fly org, so prefer a token with an expiry, and revoke it when you're done.

## Day to day

- **Use it:** open the staging or production URL and enter that app's PIN. The session lasts 30 days per browser. To sign out, send `POST /logout`.
- **Engine CLI on the hosted store:** run `fly ssh console --app canvas-sketch-vibe -C "sh -c 'cd /app && npm run triangle -- rolls --starred'"`. Wake the machine first by opening the URL; it auto-stops when idle.
- **Remote MCP:** point a Streamable HTTP client at `https://<app>.fly.dev/mcp` with `Authorization: Bearer <MCP_BEARER_TOKEN>`. Same tools as local stdio, against `/data/art.sqlite`. See [`../recipes.md`](../recipes.md). Hosted `/lab` is the next slice.
- **Logs:** `fly logs --app <app>`. **Status:** `fly status --app <app>`.

## Backups and restore

| What | Protected by | Restore |
| ---- | ------------ | ------- |
| `art.sqlite` (recipes, revisions, rolls) | Litestream → Tigris, about 1 s behind; hourly snapshots kept 7 days | Automatic when the volume is empty. Point in time: `fly ssh console -C "litestream restore -config /app/litestream.yml -timestamp <RFC3339> -o /data/restored.sqlite /data/art.sqlite"`, then stop the app, swap the files, and start it |
| Legacy editor files (`sketches/my`, uploads, `prompts`) | Fly volume snapshots, daily, kept 14 days (`snapshot_retention`) | `fly volumes snapshots list <volume-id>`, then `fly volumes create data --snapshot-id <id>` |
| A local copy of the hosted store | You | `fly ssh console -C "sqlite3 /data/art.sqlite '.backup /tmp/art.sqlite'"`, then `fly ssh sftp get /tmp/art.sqlite` |

## Risks and limits

- One machine per app, so there's a few seconds of downtime per deploy and a cold start after auto-stop. That's fine for one user. Don't scale to two machines: they would each have their own volume and SQLite file.
- Litestream is asynchronous: a hard crash can lose up to about the last second of writes. A normal stop syncs first (`kill_timeout = 30`).
- Each app replicates to its own bucket. Never point two apps at the same bucket and path (Litestream warns that this corrupts the replica).
- The image keeps dev dependencies because the server and CLI run TypeScript through `tsx` (T-02). Slimming it down (prune, or bundle the server) is an optimization, not a blocker.
- The PIN is one shared secret per app, for one owner. See *Access* for what keeps a short PIN safe. Move to real accounts if anyone else gets access.

## Access: the PIN page

`server/middleware/pin-gate.ts` gates everything except `/healthz` and `/mcp`:
- **Pages** redirect to `/login?next=<path>`, a full page with one field per digit. It submits when the last digit is typed and works with password managers.
- **The API** answers `401 {"error":"PIN required"}`.
- **After the right PIN**, the server sets a signed, `HttpOnly`, `Secure`, `SameSite=Lax` cookie (`cookie-session`, keyed by `SESSION_SECRET`) that lasts 30 days. Changing `ACCESS_PIN` invalidates every cookie.

A 4-digit PIN has 10,000 values, so lockouts do the real work (`express-rate-limit`, counting wrong PINs only):

| Limit | Window | Scope |
| ----- | ------ | ----- |
| 5 wrong | 15 min | One client IP, as reported by Fly's proxy (`trust proxy` = 1 hop, so a client can't spoof it) |
| 10 wrong | 1 hour | All clients together |
| 30 wrong | 1 day | All clients together |

The daily cap means guessing a 4-digit PIN takes months on average. The global caps also mean an attacker can lock you out. If that happens:
- Change `ACCESS_PIN`, or restart the machine (`fly machine restart`); the counts live in memory.
- Look for the attempts with `fly logs | grep pin-gate`.
- For more margin, use 6 digits.

Agents sign in the same way: `curl -c jar -d "pin=$STAGING_ACCESS_PIN" https://canvas-sketch-vibe-staging.fly.dev/login`, then `curl -b jar …`.

`POST /mcp` is **not** the PIN. Origin and Bearer checks run before the body is read. Auth is `Authorization: Bearer` against `MCP_BEARER_TOKEN` (`crypto.timingSafeEqual` on SHA-256 digests, same length-safe posture as the PIN). GET/DELETE `/mcp` return 405. The SDK response body is streamed with backpressure; a client disconnect aborts the handler. SIGINT/SIGTERM call `handler.close()` then `server.close()`. OAuth 2.1 + RFC 9728 resource metadata is a later slice (PAT-82); the `WWW-Authenticate: Bearer` challenge is shaped so `resource_metadata=` can be added then.

## Decision log

| Date | Decision |
| ---- | -------- |
| 2026-10-18 | First plan (closed PR #15) leaned Cloudflare Workers + D1 + R2. Revised the same day: the owner prefers Fly.io, so Fly + volume + Litestream → Tigris ships now with no port. Staging deploys from `dev`, production from `main`; Basic auth gate; `/healthz`. Cloudflare measurements kept for reference above. |
| 2026-10-18 | Owner stays on GitHub Free. GitHub environments were dropped for one repo-level `FLY_API_TOKEN` (Epic Stack's setup). Production deploys now check that `main`'s commit came from `dev`. Setup steps renumbered to match Epic Stack. Secrets are set by the owner in the Fly and GitHub UIs, never through chat. |
| 2026-10-26 | The owner found the Basic auth browser dialog too crude. It was replaced by a full-page PIN login (`ACCESS_PIN`, 4 to 8 digits) with a 30-day signed cookie and per-client and global lockouts. `SESSION_SECRET` is now required. The deploy checks both secrets exist before replacing the machine. `basic-auth` was removed. |
| 2026-11-07 | Hosted triangle MCP over Streamable HTTP at `POST /mcp` (PAT-80 / #49): SDK v2 `createMcpHandler` wrapping `createServer`, stateless, Bearer `MCP_BEARER_TOKEN`, Origin allowlist. Mounted after `/healthz` and before the PIN gate. Unset token fails closed (503) without crashing the app. Full OAuth deferred to PAT-82. |
| 2026-11-07 | Spec review of #57: stream the SDK body with backpressure and AbortSignal on disconnect; compare canonical origins (scheme+host+port); auth and origin before body parse so unauthenticated junk is 401 and the SDK owns JSON-RPC parse errors; tighter Bearer regex; `handler.close()` on SIGINT/SIGTERM. |
