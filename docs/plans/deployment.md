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
| GitHub environment | `staging` | `production` |

`.github/workflows/deploy.yml` runs `verify` + `build`, then `flyctl deploy --remote-only` to the matching app, then waits until `/healthz` reports the deployed commit. Fly's own health check (`/healthz`) gates the machine swap.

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

```bash
fly auth login
for app in canvas-sketch-vibe-staging canvas-sketch-vibe; do
  fly apps create "$app"
  fly volumes create data --app "$app" --region iad --size 1 --yes
  fly storage create --app "$app" --name "$app-store" --yes        # sets BUCKET_NAME + AWS_* secrets
  fly secrets set --app "$app" --stage BASIC_AUTH_USER=owner BASIC_AUTH_PASSWORD='<pick one per app>'
  fly secrets set --app "$app" --stage HF_TOKEN='<optional: Prompts workspace>'
  fly tokens create deploy --app "$app" --expiry 8760h               # paste into GitHub (below)
done
```

- Change `primary_region` in `fly.toml` (and `--region` above) if `iad` isn't near you.
- GitHub: create environments `staging` (deployment branches: `dev`) and `production` (deployment branches: `main`). In each, add the secret `FLY_API_TOKEN` with that app's deploy token. See `docs/shipping.md` step 8.
- First deploy: merge any PR into `dev`, or run *Actions → Deploy → Run workflow* on `dev`.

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
