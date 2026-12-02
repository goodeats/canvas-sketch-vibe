# Sentry (hosted exceptions)

PAT-104, errors only. Grafana metrics/logs and the self-heal loop are separate. Projects already exist in org `patn-dev`: `canvas-sketch-vibe-staging` and `canvas-sketch-vibe`. Public hosts are **https://staging.traingles.com** and **https://traingles.com** (intentional spelling). Do not use `*.fly.dev` in Sentry, GitHub OAuth, or operator commands.

## What the SDK does

- `@sentry/node` on Express, loaded from `server/instrument.ts` before the app (`scripts/start-fly.sh` uses `node --import tsx --import ./server/instrument.ts`).
- `@sentry/react` in `app/entry.client.tsx` (hydrate, not `createRoot`). The browser reads `{ dsn, environment, release }` from `GET /sentry-config` at runtime (1.5s abort; fetch/init failures never block hydration) so the same Docker image can serve staging and production DSNs. SSR loader/render errors go through `app/entry.server.tsx` `handleError`.
- `SENTRY_DSN` from `process.env` only. Unset (local, tests, CI) → init is skipped; the app behaves as before.
- `environment`: `SENTRY_ENVIRONMENT` if set, else `staging` when `FLY_APP_NAME` ends in `-staging`, else `production` when `FLY_APP_NAME` is set, else `development`.
- `release`: `COMMIT_SHA` when it is a real git SHA (the Docker build-arg). Placeholders `dev` / `unknown` are omitted.
- Tracing sample rate is `0`. No session replay. 4xx (`AppError`) is not captured. `/healthz` events are dropped. `POST /mcp` is unchanged.

Never hardcode a DSN. Never commit one. Fly already has `SENTRY_DSN` as a secret on both apps.

## Secrets

| Name | Where | Notes |
| ---- | ----- | ----- |
| `SENTRY_DSN` | Fly secret, both apps | Staging DSN on the staging app, production DSN on production. `--stage` until the next deploy. |
| `SENTRY_PROBE_TOKEN` | Fly secret, **staging only** | Optional. Enables `GET /debug-sentry` only when `FLY_APP_NAME` is `canvas-sketch-vibe-staging` (or `SENTRY_ENVIRONMENT=staging` off Fly). Do **not** set this on production. |
| `SENTRY_ENVIRONMENT` | optional override | Leave unset on Fly; `FLY_APP_NAME` is enough. |
| `SENTRY_AUTH_TOKEN` | not used yet | Source maps / release registry are a later slice. |
| `SENTRY_WEBHOOK_SECRET` | Fly secret, set by the owner later | HMAC key for `POST /hooks/sentry`. Unset → the route answers `503` and the app still boots. Never commit it. |
| `SLACK_ALERTS_WEBHOOK_URL` | Fly secret, set by the owner later | Slack incoming webhook for `#alerts-traingles`. Unset → `503`. Never commit it. |

## Sentry → Slack webhook (PAT-154, PAT-247)

Free-plan replacement for Sentry's Slack integration: Sentry calls our endpoint, and we post a short message to Slack.

- **Webhook URL:** `https://staging.traingles.com/hooks/sentry` (the same path on production when it is enabled).
- **Internal Integration:** `traingles-alerts` in org `patn-dev`, subscribed to **Issue** webhooks (and used as the Alert Rule action).
- **Issue Alert rules:** `Relay new staging issues to #alerts-traingles` (`#6437474`) and `Relay new prod issues to #alerts-traingles` (`#6437583`) fire `event_alert.triggered` into the same hook.
- **Route:** `POST /hooks/sentry` is public and stateless: it runs before the GitHub auth gate (PAT-99 removed the old PIN guard) and before the origin guard, and it never reads the session.
- **Verification:** the raw body is hashed with HMAC-SHA256 keyed by `SENTRY_WEBHOOK_SECRET` and compared in constant time to `Sentry-Hook-Signature`. Missing or mismatched → `401`. Missing either env var → `503` (logged per request, no boot failure).
- **Relay:** `Sentry-Hook-Resource: issue` with `action=created`, and `event_alert`. The Slack message carries the issue/event title, project, environment, level, and web URL. Issue webhooks usually omit environment (`unknown environment`). For `event_alert`, project is often a numeric id — the handler reads the slug from `data.event.url` (and falls back through metadata / tags / `triggered_rule` for title, including Sentry's `<untitled>` test payloads).
- **Dedupe:** the same new issue typically arrives twice (`issue.created` from the Internal Integration plus `event_alert.triggered` from the alert rule). The handler posts once per Sentry issue id within a 10-minute in-memory TTL (first delivery wins; response `{ ok: true, relayed: false, deduped: true }`). Test notifications still post when they carry a fresh issue id. Restarting the process clears the cache.
- **Ignored:** every other resource and other `issue` actions (`resolved`, `assigned`, …) → `200` with no Slack call. Slack is called fire-and-forget after the `200`; a Slack failure is logged, never returned to Sentry.

Tests: `server/sentry-hook-routes.test.ts` mocks Slack `fetch` and covers real `issue.created`, real `event_alert.triggered`, cross-type dedupe, Sentry test-alert formatting, bad/missing signature, missing env, and an ignored resource.

## Scrubbing

`beforeSend` / `beforeBreadcrumb` plus SDK `dataCollection` strip:

- `Authorization`, `Cookie`, `Set-Cookie`, bearer tokens
- `ACCESS_PIN`, `SESSION_SECRET`, `GITHUB_CLIENT_SECRET`, `MCP_BEARER_TOKEN`, `SENTRY_PROBE_TOKEN`
- OAuth `code` / `state` (and `error`) query params
- Those same secrets when they appear in `message`, exception `value`, or breadcrumb strings

Do not quote those values in Sentry, Slack, or PRs.

## How Pat verifies an event on staging

After this change is deployed to staging (merge to `dev`):

1. Confirm the machine is the new commit: `curl -fsS https://staging.traingles.com/healthz`. The Deploy workflow does this, plus `GET /sentry-config` (environment `staging`, release equal to the commit, DSN not printed).
2. Ensure Fly secret `SENTRY_PROBE_TOKEN` is set **on staging only** if it is not already there (do not set it on production). Token-minting steps are kept privately, not in this repo.
3. Fire one event:

   ```bash
   curl -fsS https://staging.traingles.com/debug-sentry \
     -H "Authorization: Bearer $SENTRY_PROBE_TOKEN"
   ```

   Expected JSON: `{ "ok": true, "flushed": true, "environment": "staging", "release": "<COMMIT_SHA>" }`.
4. In Sentry, open project **canvas-sketch-vibe-staging**. Within about a minute you should see issue **Sentry probe**, tags `environment=staging` and `release=<that SHA>`, with no cookie or `Authorization` header.
5. Production (`https://traingles.com/debug-sentry`) must 404 even if someone copies the token there.

Local / CI: leave `SENTRY_DSN` unset. `GET /sentry-config` returns `"dsn": null`. The probe route 404s.

## Kill switch

`fly secrets unset SENTRY_DSN --app canvas-sketch-vibe-staging` (or production) stops new events. Last resort; prefer muting the Sentry alert rule.

## Related

- Secrets list: [`plans/deployment.md`](plans/deployment.md)
- Tech decision: [`tech-decisions.md`](tech-decisions.md) T-27
- Linear: [PAT-104](https://linear.app/patndev/issue/PAT-104/error-monitoring-sentry-exceptions-grafana-metricslogsalerts-for)
