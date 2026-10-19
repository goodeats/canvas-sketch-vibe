# Deployment: Fly.io staging + production, SQLite on a volume, Litestream to Tigris

Merges to `dev` deploy **staging**; release PRs `dev` → `main` deploy **production** ([`../shipping.md`](../shipping.md)). Both run the same image on Fly.io: the current Express server, the Vite build, the triangle CLI, and `data/art.sqlite`, unchanged, on a volume. Litestream streams the SQLite store to Tigris (Fly's S3-compatible storage) every second, so a lost machine or volume restores itself on the next boot.

```text
 browser ── HTTPS + Basic auth ──► Fly machine (1 per app, auto-stop)
                                   ├─ node server/index.ts   (Express: API + dist/)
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
- `/healthz` answers 200 without auth. With no or wrong credentials the app returns 401. With credentials, the SPA and `/api/sketches` work. Production refuses to start without `BASIC_AUTH_PASSWORD`. `server/app.test.ts` covers all of this.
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
5. **Set the app secrets yourself.** In the [Fly dashboard](https://fly.io/dashboard), open each app's *Secrets* page and add:
   - `BASIC_AUTH_PASSWORD` (required), using a different password per app.
   - `BASIC_AUTH_USER` (optional; the default is `owner`).
   - `HF_TOKEN` (optional; used by the Prompts workspace).

   Or from your own terminal: `fly secrets set --stage BASIC_AUTH_PASSWORD='<your password>' --app <app>`. Pick a password you'll remember, or save it in your password manager first. Setting the secret again replaces it (this is how to reset a forgotten password); the new value applies on the next deploy or machine restart.
6. **Give GitHub one deploy token.** Create it and copy it in one step, so no line breaks get in:
   ```bash
   fly tokens create org --name github-deploy --expiry 8760h | tr -d '\n' | pbcopy   # macOS; or pipe to: gh secret set FLY_API_TOKEN
   ```
   Then go to *Settings → Secrets and variables → Actions → New repository secret*, name it `FLY_API_TOKEN`, and paste. It covers both apps, as in Epic Stack. Repository secrets are free on private repos; environment secrets are not. `invalid header field value for "Authorization"` in the deploy log means the pasted token was broken across lines.
7. **First deploy.** Merge any PR into `dev`, or run *Actions → Deploy → Run workflow* on `dev`. Then open https://canvas-sketch-vibe-staging.fly.dev.

Until steps 5–6 are done, the deploy job fails. Without `FLY_API_TOKEN` it can't deploy. Without `BASIC_AUTH_PASSWORD` the machine refuses to start, by design.

### Setup from a cloud agent

The agent runs `fly auth login` in a terminal on its VM and posts the `https://fly.io/app/auth/cli/...` link. You open it, approve, and the agent runs steps 2–4 and checks the result. Don't paste passwords or tokens into chat; set them yourself with steps 5–6. When setup is done, the agent runs `fly auth logout`.

To let future agents run `fly` without the login link, add a Fly token as `FLY_API_TOKEN` in *Cursor Dashboard → Cloud Agents → Secrets*. It's injected into new agent VMs. That gives agents full access to your Fly org, so prefer a token with an expiry, and revoke it when you're done.

## Day to day

- **Use it:** open the staging or production URL and log in with that app's Basic auth user and password.
- **Engine CLI on the hosted store:** run `fly ssh console --app canvas-sketch-vibe -C "sh -c 'cd /app && npm run triangle -- rolls --starred'"`. Wake the machine first by opening the URL; it auto-stops when idle. Hosted `/lab` and remote MCP are the next slices; until they land, saving art from Cursor writes to your local `data/art.sqlite`, so keep running `npm run backup`.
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
- Basic auth is one shared login per app. Move to real sessions (or Cloudflare Access in front of a custom domain) if anyone else gets access.

## Decision log

| Date | Decision |
| ---- | -------- |
| 2026-10-18 | First plan (closed PR #15) leaned Cloudflare Workers + D1 + R2. Revised the same day: the owner prefers Fly.io, so Fly + volume + Litestream → Tigris ships now with no port. Staging deploys from `dev`, production from `main`; Basic auth gate; `/healthz`. Cloudflare measurements kept for reference above. |
| 2026-10-18 | Owner stays on GitHub Free. GitHub environments were dropped for one repo-level `FLY_API_TOKEN` (Epic Stack's setup). Production deploys now check that `main`'s commit came from `dev`. Setup steps renumbered to match Epic Stack. Secrets are set by the owner in the Fly and GitHub UIs, never through chat. |
