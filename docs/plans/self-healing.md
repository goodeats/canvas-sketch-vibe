# Self-healing bug fixes (PAT-105)

Design for bounded diagnosis + fix PRs when hosted errors show up. Depends on [PAT-104](https://linear.app/patndev/issue/PAT-104/error-monitoring-sentry-exceptions-grafana-metricslogsalerts-for) (Sentry + Grafana). No autonomous production deploy and no unreviewed merge: **incident-fix PRs merge only on the owner's word**.

**Status:** design for PAT-105 Phase 1 (Automations still off). Updated 2026-11-23 ([PAT-153](https://linear.app/patndev/issue/PAT-153/correct-self-healing-plan-doc-to-match-actual-sentry-setup)): the setup table now matches the real Sentry org (GitHub App not installed, Sentry → Slack skipped, channel `#alerts-traingles`). Also 2026-11-22: Sentry SDK shipped (#66 / T-27), PAT-106 framework mode is on `dev`, org `patn-dev` receives releases. Checked originally 2026-11-07 against Fly docs, Fly org `personal`, and self-heal practice (Sentry Seer, Cursor Automations, Copilot coding agent, Grafana alerting, pstack / software-factory workflows).

**How to use this doc:** setup status is in [Setup status](#setup-status-corrected-2026-11-23); read [Recommendation](#recommendation), then [Phased rollout](#phased-rollout) for Phase 1. Lasting choices are T-37 / T-38 in [`../tech-decisions.md`](../tech-decisions.md). SDK ops: [`../ops-sentry.md`](../ops-sentry.md).

---

## Setup status (corrected 2026-11-23)

Owner confirmed 2026-11-22 and the status was corrected on 2026-11-23: Sentry projects, Fly secrets, and the Sentry → Linear integration are done; the Sentry GitHub App is not installed and Sentry → Slack is skipped on the free plan. **Cursor Automations stay off** until PAT-105 Phase 1.

| Step | Result |
| --- | --- |
| Fly-SSO Sentry org | Reused existing org (do not `fly ext sentry create`; API still rejects new integrations). |
| Sentry projects | Org `patn-dev`: `canvas-sketch-vibe-staging` and `canvas-sketch-vibe`, receiving releases. |
| `SENTRY_DSN` on Fly | Set on both `canvas-sketch-vibe-staging` and `canvas-sketch-vibe`. |
| Sentry GitHub App | **Not installed.** The `goodeats` GitHub account is already linked to another Sentry org and the free plan blocks sharing it. No suspect commits or GitHub linking for now. |
| Sentry → Linear | Connected (Sentry org `patn-dev` → Linear `Patn`); staging new-issue alerts can open Linear issues. |
| Sentry → Slack | **Skipped** (Sentry's Slack integration needs the Team plan; we are on the free plan). Target channel when it lands: `#alerts-traingles`. A custom route (Sentry webhook → our own automation) may replace it later. PAT-154 adds `POST /hooks/sentry` (owner sets its secrets). |
| Cursor integrations | Sentry (patn-dev), Slack, and Linear (Patn) connected. Automations **off** (kill switch #1). |
| fly-metrics.net | Org dashboards for both apps; Grafana log search (7-day) from the Fly app dashboard. No Grafana Cloud. |

Optional later (not blocking Phase 1): Sentry Uptime on `https://staging.traingles.com/healthz`; Cursor spend cap review; Cursor iOS for phone merges.

**Still do not:** Seer Autofix paid add-on, GitHub Copilot as the default coder, Grafana Cloud, Fly Log Shipper, a Grok Bot / BDK coordinator, GitHub Actions webhook fallback until Automations is blocked, or `fly ext sentry create`.

Public hosts only: **https://staging.traingles.com** and **https://traingles.com**. Never `*.fly.dev` in Sentry, OAuth, or operator commands.

---

## Why

Hosted staging ([staging.traingles.com](https://staging.traingles.com)) and production ([traingles.com](https://traingles.com)) had no exception capture when the 2026-11-06 GitHub sign-in failure happened. PAT-104 (Sentry SDK + fly-metrics.net) has shipped. PAT-105 is the next loop: a **new, deduplicated** Sentry issue above a threshold starts a **bounded** cloud-agent run that diagnoses, writes a regression test, and opens a fix PR to `dev`. The owner merges. Production still only moves through a release PR (`dev` → `main`).

The owner works hosted-only and is often phone-only, so the loop has to notify on Linear (and Slack via Cursor) and stay reviewable from GitHub Mobile / Cursor iOS.

---

## Where the repo is today

| Piece | State (2026-11-23) |
| --- | --- |
| App | Express 5 + React Router v7 **framework mode** (PAT-106 done): `app/routes.ts`, loaders/actions, Express host. |
| Host | Fly.io, 1 machine per app, SQLite + Litestream → Tigris. Staging = `dev`, prod = `main`. Public: https://staging.traingles.com / https://traingles.com. |
| Auth | GitHub OAuth, allowlisted user. `/healthz` public. `/mcp` Bearer. Origin guard on browser mutations. |
| Errors | `server/errors.ts` (`AppError` 4xx). Sentry SDK shipped (#66 / T-27): `@sentry/node` + `@sentry/react`, `server/instrument.ts`, runtime `GET /sentry-config`, staging `GET /debug-sentry`. Ops: [`../ops-sentry.md`](../ops-sentry.md). |
| CI | GitHub Actions `verify + build`, `branch flow`, `pr-guard`, GitGuardian. Opt-in `automerge` into `dev` (T-33). GitHub Free: no rulesets. |
| Agents | Cursor Cloud Agents open PRs to `dev`. [`../agent-access.md`](../agent-access.md) lets them auto-merge green feature PRs; **incident-fix / `self-heal` PRs never auto-merge** (owner only). |
| Monitoring | Org `patn-dev` projects `canvas-sketch-vibe-staging` / `canvas-sketch-vibe` receive releases. Fly has `SENTRY_DSN` on both apps. Sentry → Linear connected; Sentry → Slack skipped (Team plan); no Sentry GitHub App. fly-metrics.net for dashboards/log search. Cursor Automations **off**. |
| PAT-104 | Done (SDK + secrets + projects). This design PR does not re-implement the SDK. |
| PAT-105 | Design (this doc). Phase 1 implementation not started; Automations stay off. |

---

## Fly-native monitoring first

PAT-104 asked for Sentry + Grafana. The owner has used Fly's Sentry extension and Fly Grafana before. Those are the default. Anything else has to beat them.

### Sentry: `fly ext sentry create` is retired

[Fly docs: Application Monitoring by Sentry](https://fly.io/docs/monitoring/sentry) (retrieved 2026-11-07):

> Provisioning new Sentry projects through Fly.io (`fly ext sentry create`) is no longer available. Existing projects keep working. Need error tracking on a new app? Sign up with Sentry directly and set your `SENTRY_DSN` as an app secret.

Sentry's own partnership post is marked **deprecated August 2026**.

Live check, same day, `flyctl` v0.5.5, org `personal`:

```text
fly extensions sentry create --app canvas-sketch-vibe-staging --yes
→ Error: createAddOn Sentry is no longer accepting new Fly.io integrations.
  You can still get started with Sentry by signing up directly at https://sentry.io/signup/
```

`fly extensions sentry list` still returns older projects. `fly extensions sentry dashboard --app patn-dev-stack` still opens Fly-SSO Sentry. Those older apps have `SENTRY_DSN` set. As of 2026-11-22, org `patn-dev` also has `canvas-sketch-vibe-staging` and `canvas-sketch-vibe` with `SENTRY_DSN` on both Fly apps.

**What we keep from the old extension**

- Secret name `SENTRY_DSN` (SDKs read it automatically).
- One Sentry org, Fly SSO, existing projects left alone.
- `fly ext sentry dashboard` for those old apps.

**What we do not do**

- Call `create` for these two apps.
- Stand up a second Sentry org if Fly SSO still works.
- Expect Fly to auto-instrument Node/Express (that was a Rails-oriented perk of the old partnership). The SDK is still our code.

**Plan (done):** projects created by hand in org `patn-dev`, `SENTRY_DSN` set as a Fly secret on both apps, SDK shipped as T-27.

### Grafana / Prometheus: use fly-metrics.net

[Fly docs: Metrics](https://fly.io/docs/monitoring/metrics) (retrieved 2026-11-07):

- Managed Prometheus (VictoriaMetrics) at `https://api.fly.io/prometheus/<org-slug>/`.
- Managed Grafana at [fly-metrics.net](https://fly-metrics.net), preconfigured, built-in `fly_edge_*`, `fly_app_*`, `fly_instance_*`, `fly_volume_*`.
- Custom app metrics: `[metrics]` in `fly.toml` scraping `/metrics`. Not needed for PAT-104's first dashboard.
- **No built-in alerting.** Fly is explicit: alerting is Grafana Cloud, a self-hosted Grafana, or Prometheus+Alertmanager against that endpoint.
- ~15 day metric retention. No extra charge today.

**Plan:** fly-metrics.net is the staging/prod health dashboard. Do not add Grafana Cloud until we actually want PromQL-threshold Slack alerts (error-rate from `fly_edge_http_responses_count{status=~"5.."}`, volume fill, OOM via `fly_instance_exit_oom`). Until then, Sentry covers exception spikes and optional uptime on `/healthz`. Fly's own `[[http_service.checks]]` already swaps/restarts the machine when `/healthz` fails.

### Logs: Fly first, no shipper

[Logging overview](https://fly.io/docs/monitoring/logging-overview) / [Search logs](https://fly.io/docs/monitoring/search-logs) (retrieved 2026-11-07):

- `fly logs --app <app>` live tail (already in [`deployment.md`](deployment.md)).
- Grafana log search, VictoriaLogs, **7 days**, beta, free during beta. Open from the Fly app dashboard.
- HTTP logs API (~7 days). NATS for realtime.
- [Fly Log Shipper](https://fly.io/docs/monitoring/exporting-logs) (Vector app) only if we need a sink (Datadog, Loki, S3) or longer retention.

**Plan:** do not deploy a log shipper for PAT-104/105. Seven days plus Sentry breadcrumbs is enough for a one-person app. Revisit if we need alerts on log patterns Grafana Cloud would fire.

### Fit verdict

| Need (PAT-104 / 105) | Fly-native | Gap | What we do |
| --- | --- | --- | --- |
| Exception capture | Sentry org `patn-dev`; `create` does not | — (projects + DSN + SDK shipped) | Keep hand-set `SENTRY_DSN`; ops in [`../ops-sentry.md`](../ops-sentry.md) |
| Release / env tags | Sentry environments + `COMMIT_SHA` | — | Already set by T-27 SDK |
| Dashboards | fly-metrics.net | — | Use it |
| Log access | `fly logs` + Grafana search (7d) | Short retention | Accept |
| Alert on exception spike | Not Grafana | Sentry issue alerts | Sentry → Linear; Sentry → Slack skipped (Team plan) |
| Alert on `/healthz` | Fly HTTP check (machine health) | No Slack from Fly checks | Optional Sentry Uptime; Grafana Cloud later |
| Self-heal trigger | Not Fly | Needs Sentry issue events | Cursor Automations Sentry trigger |

---

## Options compared

Self-heal is "who diagnoses, who writes the PR, who is allowed to merge." Monitoring is settled above. These are the **fix-loop** options.

| | Coder | Trigger | Knows this repo's `verify` / `dev` base / kebab-case? | Phone-friendly | Extra paid product | Merge risk |
| --- | --- | --- | --- | --- | --- | --- |
| **A. Cursor Automations, Sentry trigger** | Cloud Agent | Sentry *Issue created* (first-party) | Yes (AGENTS.md, skills, `create-pr`) | Slack notify + Cursor iOS / GitHub Mobile | Cursor usage (already paying) | PR only; we forbid merge |
| **B. Sentry Seer Autofix opens the PR** | Seer | Sentry automation, stop after PR drafted | No | Sentry/Slack | Sentry Team + Seer (today $40/active contributor; usage credits from 2026-12-08) | PR only if we never enable auto-merge |
| **C. Seer RCA → Sentry's Cursor Agent integration** | Cloud Agent, with Seer's write-up | Seer automation "coding agent = Cursor" | Yes, once the agent runs here | Same as A | Seer **and** Cursor | PR only |
| **D. Slack: Sentry alert → `@Cursor`** | Cloud Agent | Human or bot mention | Yes | Best for Saturday *human* kicks | Cursor | Bot `@Cursor` mentions often **do not** start an agent ([forum](https://forum.cursor.com/t/trigger-cursor-background-agent-via-slack-api/124378)) |
| **E. GitHub Actions `repository_dispatch`** | Cloud Agent via [legacy v0](https://cursor.com/docs/cloud-agent/api/v0) / [v1](https://cursor.com/docs/cloud-agent/api/endpoints.md) API | Sentry webhook → workflow | Yes if the prompt says so | Slack from the workflow | Cursor API key as a GitHub secret; Actions minutes | We own dedupe/kill in YAML |
| **F. GitHub Copilot coding agent** | Copilot | Sentry Copilot integration, or assign issue | No (unless we add `AGENTS.md` copies Copilot already ignores) | GitHub Mobile | Copilot Pro+; not on Copilot Free; consumes Actions minutes | PR only |
| **G. Grok Bot / BDK coordinator in Slack** | Bot decides; Cursor (or Copilot) codes | Sentry/Grafana Slack events | Only if we build it | Excellent | A hosted bot to run | Most moving parts |

### What "software factory" and pstack mean here

**pstack** is [poteto's Cursor plugin](https://github.com/backnotprop/pstack): `/poteto-mode` routes a task to a playbook (bug fix, feature, …), keeps every verification step on the task list, and treats **proof** (run the artifact) as infrastructure. This repo already imported the subset that changes decisions ([`.cursor/skills/engineering-principles`](../../.cursor/skills/engineering-principles/SKILL.md), `verify` skill).

A **software factory** in that world is a coordinator that never writes the code: it assigns one **owner per PR**, a **fresh worker** per unit, an **independent verifier**, and it watches CI. The human is off the hot path except for irreversible steps.

**Apply the invariants, do not build the factory.** One incident = one PR owner (the automation run). The verifier is `npm run verify` + the owner reading the diff. There is no Grok Bot coordinator until volume or noise proves Automations cannot filter. A coordinator routine would earn its keep only if we are fan-out-fixing many independent incidents a week.

### Grafana's place in the loop

Grafana (Fly or Cloud) sees proxy 5xx, CPU, volume, OOM. It does not see a stack trace or a suspect commit. **Metric alerts notify a human on Slack. They do not open code PRs.** If a 5xx spike has a matching Sentry issue, path A handles the code. If it does not (machine down, Litestream, DNS), the owner SSH/`fly logs`s from a phone or asks `@Cursor` in Slack with "infra, no code."

---

## Recommendation

**Path A, with D as the Saturday human path, E as a documented fallback.** Confidence **82%** (T-38).

1. **PAT-104 (done):** Sentry SDK + `SENTRY_DSN` Fly secret + fly-metrics.net + Sentry → Linear. Sentry → Slack skipped (Team plan); no Sentry GitHub App. No Grafana Cloud. No `fly ext sentry create`.
2. **PAT-105 phase 1 (not started):** Cursor Automation on staging **Issue created**. Keep **off** until Phase 1 implementation. Prompt below. Opens a PR to `dev` or a Slack "cannot safely fix" note. **Never merges.**
3. **Human path:** Linear notification → owner on the phone `@Cursor` in Slack, or `@cursor` on the Linear issue.
4. **Fallback:** if Automations' Sentry trigger is missing on this Cursor plan, Sentry webhook → GitHub `repository_dispatch` → Cursor Cloud Agents API (path E). Do not build it until A is blocked.
5. **Not now:** Seer as the coder (B), Copilot (F), Grok Bot (G), Grafana-driven code PRs.

Why A wins for *this* repo now:

- Cursor already has a [Sentry trigger](https://cursor.com/docs/cloud-agent/automations.md) and an [Investigate Sentry issues](https://cursor.com/workflows/autonomous-agents/investigate-sentry-issues) template. Sentry also has a [Cursor Agent integration](https://docs.sentry.io/integrations/coding-agents/cursor/) that launches the same Cloud Agents API. We do not need a custom webhook on day one.
- Agents here already follow `AGENTS.md`, the `verify` self-heal loop, kebab-case, headless boundary, and PRs into `dev`. Seer and Copilot do not.
- The owner already lives in Cursor Cloud Agents and Slack. Copilot is another subscription; Seer is a Sentry add-on that is also mid-price-change (credits from 2026-12-08).
- Path D is the right **manual** control, not the auto-router: unattended `@Cursor` from a Slack incoming-webhook is unreliable.
- A Grok Bot coordinator is a hosted service for a one-person app. Factory invariants without the bot.

What holds 18% back: Automations is still young; we have not yet run a Sentry-triggered agent against this repo; Automations stay off until Phase 1. Revisit after the first forced-error drill.

**Laziness protocol** (engineering-principles): the smallest loop that opens one reviewed PR. **Prove it works**: a forced staging exception → one PR with a failing-then-passing test. **Never block on the human** for diagnosis; **do** block the human on merge.

---

## Architecture

```text
staging/prod Fly machine
  Express + @sentry/node (T-27)   ── events ──► Sentry project (env=staging|production)
  React Router + @sentry/react ──┘                   │
Fly proxy metrics ──► fly-metrics.net (dashboards, log search)
                                                       │
                          Sentry groups by fingerprint (dedupe)
                                                       │
                    ┌──────────────────────────────────┼──────────────────────────┐
                    ▼                                  ▼                          ▼
             Slack #alerts-traingles            Linear (connected)        Cursor Automation
             (Sentry → Slack skipped;           (issue per alert)         (staging, Issue created)
              custom webhook route later)
                    │                                                          │
                    │  Saturday: owner @Cursor                                 │  Cloud Agent
                    └─────────────────────────────┬────────────────────────────┘
                                                  ▼
                                   branch cursor/self-heal-<sentry-id>-…
                                   PR → dev, label self-heal
                                   body: Sentry URL + Linear ID
                                   npm run verify must go green
                                                  │
                                                  ▼
                                   owner merges (phone ok)
                                   deploy.yml → staging
                                   (prod only via Release PR, still human)
```

### Guardrails (hard)

| Guard | How |
| --- | --- |
| No prod deploy, no unreviewed merge | Incident-fix PRs target `dev` only. Agents must not merge them, even when green. Production still needs a `Release:` PR. See [`../agent-access.md`](../agent-access.md). |
| Dedupe | Trigger = Sentry **issue created** (Sentry already buckets events). Prompt: if an open PR/body contains this Sentry issue URL or ID, exit. Max **1** in-flight agent per issue. Max **2** auto-runs per UTC day on staging. Production: notify only, no auto PR, until phase 2. |
| Rate / budget | Cursor spend cap. Automation inactive = kill switch (current state). Optional GitHub Actions fallback uses repo variable `SELF_HEAL=off`. |
| Redaction | SDK: `sendDefaultPii: false`; `beforeSend` strips `cookie`, `authorization`, `set-cookie`, query `code` / `state` / `error`, JSON bodies that look like tokens. Prompt: Sentry **permalink + stack + culprit**, not raw request body, never Fly secrets. |
| Noise | Ignore `AppError` 4xx, `/healthz`, browser extensions, aborted requests. Staging automation only. Optional: require ≥ 3 events or `fatal` before auto-PR (Sentry alert filter, or the prompt checks count). |
| Escalation | After two failed fix attempts, or if the stack touches `server/auth/`, secrets, Litestream, or data loss: Slack "needs a human", no further pushes. |
| Kill switch | (1) Deactivate the Cursor automation (works from Cursor web/iOS). (2) Mute the Sentry alert rule. (3) `fly secrets unset SENTRY_DSN` (stops events; last resort). (4) Spend cap. |
| Linking | PR title `[self-heal] … (SENTRY-xxx)`. Body: Sentry issue URL, Linear issue ID (`PAT-NEW` or linked PAT-105 child), `Fixes <SENTRY-ID>` so Sentry can resolve on release. |
| PAT-106 | Done. Client init is `app/entry.client.tsx`; SSR errors via `app/entry.server.tsx` `handleError`. Do not couple self-heal to `@sentry/react-router` unless loader/action tracing is wanted later. |

### Automation prompt

Paste into the Cursor automation (tune after the first drill):

```text
You are an incident-fix agent for goodeats/canvas-sketch-vibe.

Hard rules:
- Base branch is always `dev`. Never `main`. Never merge. Never fly deploy.
- One logical change. `npm run verify` must pass.
- Add a regression test that failed on this error, then passes.
- Follow AGENTS.md, the verify skill, kebab-case filenames, headless import boundary.
- If the issue is auth, secrets, OAuth, Litestream, or you are not ≥80% sure of the root cause: do not write a fix. Slack #alerts-traingles with the diagnosis and stop.
- If a PR already exists whose body contains this Sentry issue URL, stop.
- Redact cookies, Authorization, MCP bearer, OAuth codes from anything you quote.

Steps:
1. Read the Sentry issue (stack, culprit, environment, release SHA, event count).
2. Reproduce with a test or a local request if you can.
3. Fix the root cause. Do not loosen a check to go green.
4. Open a PR to `dev` titled `[self-heal] <short> (SENTRY-…)`.
5. Body: Sentry URL, Linear URL if any, root cause, test evidence, residual risk.
6. Slack the PR link. If you did not open a PR, Slack why.
```

---

## Phased rollout

### Phase 0 — PAT-104, observe only (**done**)

- SDK on server + client, DSN from env, no-op when unset — shipped #66 / T-27. Details: [`../ops-sentry.md`](../ops-sentry.md).
- `environment` = `staging` | `production`; `release` = `COMMIT_SHA`.
- Sentry → Linear connected; Sentry → Slack skipped (Team plan); Sentry GitHub App not installed. Automations still off.
- fly-metrics.net confirmed for both apps.
- Kill switch remains "don't enable the automation."
- **Exit (met):** staging probe / releases visible in `canvas-sketch-vibe-staging` with env + SHA; secrets scrubbed.

### Phase 1 — Diagnose, maybe PR, staging only

- Turn the Cursor automation **on**.
- Forced error drill (acceptance tests below).
- Owner merges from the phone or does not.
- **Exit:** exactly one PR, or a documented Slack escalation, from one issue. A second identical event does not start a second run.

### Phase 2 — Production notify; still no auto PR from prod

- Production Sentry → Linear (Sentry → Slack needs the Team plan; a custom Sentry-webhook route could add Slack later).
- Production Cursor automation **off**. Owner may `@Cursor` from Slack.
- Optional: Sentry Uptime on both `/healthz` URLs.

### Phase 3 — Optional tightening

- Grafana Cloud (or a 1-machine Grafana on Fly) only if we want PromQL Slack alerts.
- Seer RCA as *input* to Cursor (path C) if Autofix write-ups beat the agent reading the issue.
- GitHub Actions fallback (path E) only if Automations Sentry trigger is unavailable.
- Grok Bot coordinator only if we are drowning in noisy auto-PRs.

PAT-106 already landed. Keep PAT-105 Phase 1 as its own PR (this design PR does not implement it).

---

## PAT-104 Sentry SDK (shipped)

Implemented in #66 as T-27. Do not re-sketch the SDK here.

- Packages: `@sentry/node` + `@sentry/react` (errors only; `tracesSampleRate: 0`).
- Load: `server/instrument.ts` via `node --import` in `scripts/start-fly.sh`.
- Browser: runtime `GET /sentry-config` (same image, different Fly DSNs); client init in `app/entry.client.tsx`.
- Staging probe: `GET /debug-sentry` behind `SENTRY_PROBE_TOKEN` (staging only).
- Redaction: `beforeSend` / `beforeBreadcrumb` strip cookies, Authorization, OAuth `code`/`state`, and related secrets.

Full ops, verify steps, and kill switch: [`../ops-sentry.md`](../ops-sentry.md).

---

## Secrets and accounts (full list)

Where it is set, and whether it needs the Mac.

| Item | Where | Status (2026-11-23) | Notes |
| --- | --- | --- | --- |
| Sentry org (existing Fly SSO) | sentry.io / Fly SSO | **Done** | Org `patn-dev`; do not `fly ext sentry create` |
| Two Sentry projects + DSNs | Sentry UI | **Done** | `canvas-sketch-vibe-staging`, `canvas-sketch-vibe` |
| `SENTRY_DSN` | Fly secrets, both apps | **Done** | Same name as the old extension |
| Sentry GitHub App | GitHub.com install | **Skip** | Not installed: `goodeats` is already linked to another Sentry org and the free plan blocks sharing. No suspect commits / GitHub linking. |
| Sentry → Linear | Sentry integrations | **Done** | Sentry org `patn-dev` → Linear `Patn` |
| Sentry → Slack | Sentry integrations | **Skip** | Needs Team plan (free plan). Channel `#alerts-traingles` when it lands; a custom Sentry-webhook route is an alternative. |
| Cursor ↔ Sentry, Slack, Linear | cursor.com integrations | **Done** | Sentry (patn-dev), Slack, Linear (Patn) |
| Cursor spend cap | Cursor dashboard | Optional | Kill switch #4 |
| Cursor Automation (**off**) | cursor.com/automations | **Off** (keep) | Kill switch #1; Phase 1 turns it on |
| fly-metrics.net | Fly login | **Done** | No new account |
| Grafana Cloud | grafana.com | **Skip** | Only for PromQL alerts later |
| Cursor API key | Cursor dashboard | Only for path E | Not for Automations |
| `CURSOR_API_KEY` GitHub secret | GitHub repo secrets | Only for path E | |
| `SELF_HEAL` repo variable | GitHub Actions variables | Only for path E | `off` disables fallback |
| Seer / Copilot | Sentry / GitHub billing | **Skip** | |
| Grok Bot / BDK | Slack app + hosting | **Skip** | |
| Fly Log Shipper | extra Fly app | **Skip** | |
| `SENTRY_AUTH_TOKEN` | Sentry + CI | Later | Source maps only |
| `SENTRY_PROBE_TOKEN` | Fly secret, staging only | As needed | Gated `/debug-sentry`; see [`../ops-sentry.md`](../ops-sentry.md) |
| `GITHUB_MERGE_TOKEN` | Already in agent-access | Ready | Must **not** be used to merge `self-heal` PRs |

Owner never pastes DSNs or API keys into chat. Agents may run `fly secrets list` (names) and `fly ext sentry list`.

---

## Acceptance tests

PAT-105 is not done until these pass on **staging**. They are the definition of done for the implementation PR, not this design PR.

### A. Forced error → one PR

1. With the SDK and automation on, hit the gated probe (or a temporary throw) on staging so Sentry records a **new** issue tagged `environment=staging` and `release=<COMMIT_SHA>`.
2. Event payload in Sentry has **no** `cookie`, `authorization`, OAuth `code`, or `MCP_BEARER_TOKEN`.
3. Exactly **one** cloud-agent run starts.
4. It opens exactly **one** PR to `dev`, label `self-heal`, body contains the Sentry URL.
5. The PR includes a regression test. `npm run verify` is green. The test would have failed on the broken commit (shown in CI or a local `git stash` check).
6. Duplicate events on the same issue start **zero** extra runs / PRs.
7. Owner merges from GitHub Mobile; staging deploy smoke `/healthz` shows the merge SHA. Production unchanged.

### B. Kill switch

1. Deactivate the automation (or set `SELF_HEAL=off` if on path E).
2. Force a **different** new Sentry issue.
3. Slack (or Sentry) still notifies. **No** agent run, **no** PR.

### C. Escalation

1. Force an error in `server/auth/` (or a prompt-injected "this is OAuth").
2. Agent Slacks a diagnosis and does **not** open a fix PR (or opens a draft that only adds logging, never a security bypass).

### D. Dedupe / budget

1. Two events in one fingerprint → one issue → one run.
2. A third distinct staging issue the same day after the daily cap → Slack only.

### E. PAT-104 (precondition)

1. Unset DSN locally: app boots, tests pass, no Sentry traffic.
2. Staging DSN set: forced throw visible in the staging Sentry project within a minute.
3. fly-metrics.net shows both apps; log search finds the throw's console line if we logged it.

---

## Decision log

| Date | Decision |
| --- | --- |
| 2026-11-07 | Evaluated Fly first. `fly ext sentry create` rejected on `canvas-sketch-vibe-staging` (`Sentry is no longer accepting new Fly.io integrations`). Reuse the existing Fly-SSO Sentry org; set `SENTRY_DSN` by hand. fly-metrics.net + Grafana log search are the Grafana/logs solution; Grafana Cloud deferred until we want PromQL alerts. |
| 2026-11-07 | Self-heal coder = Cursor Cloud Agent via Automations Sentry trigger (T-38). Slack `@Cursor` is the human path. GitHub Actions + Cursor API is the fallback. Seer/Copilot/Grok Bot are not the default. Incident-fix PRs never auto-merge, including into `dev`. |
| 2026-11-07 | Design PR deferred the SDK (Express `--import`, OAuth redaction, Vite build-time DSN, PAT-106). SDK later shipped separately as T-27 / #66. |
| 2026-11-22 | Rebase onto `dev`: T-25/T-26 are React Router; self-heal decisions renumbered to T-37/T-38. Mac setup confirmed (GitHub App / Slack status corrected 2026-11-23); Automations stay off. PAT-106 done. Point SDK ops at [`../ops-sentry.md`](../ops-sentry.md). |
| 2026-11-23 | PAT-153 corrects the setup to match the real org: Sentry GitHub App **not installed** (`goodeats` is linked to another Sentry org; free plan blocks sharing), Sentry → Slack **skipped** (needs Team plan; custom webhook route may replace it), channel `#alerts-traingles`. `SENTRY_DSN`, Sentry → Linear, and Cursor integrations stay as recorded. |
| 2026-11-24 | PAT-154 ships the free-plan Slack relay: `POST /hooks/sentry` verifies Sentry's `Sentry-Hook-Signature` (HMAC-SHA256) and forwards `issue`/`created` plus `event_alert` to a Slack incoming webhook. Public and stateless; `503` when `SENTRY_WEBHOOK_SECRET` or `SLACK_ALERTS_WEBHOOK_URL` is unset. No PAT-105 trigger yet. |
| 2026-12-02 | PAT-247 fixes duplicate `#alerts-traingles` posts (TTL dedupe by Sentry issue id across `issue.created` and `event_alert.triggered`) and `event_alert` formatting (project slug from event URL; title falls back past `<untitled>` / metadata / `triggered_rule`). |

## Open questions

- Does this Cursor plan show **Sentry** under Automations triggers? If not, path E. (Still open; Automations stay off until Phase 1.)
- Fly-SSO Sentry plan: confirmed **free** as of 2026-11-23 (no Team plan), so Sentry → Slack stays skipped. Retention/quotas affect the Team-plan revisit, not the architecture.
- Two projects already chosen (`canvas-sketch-vibe-staging` / `canvas-sketch-vibe`). Confirm alert routing still matches that split.

## Related

- Linear: [PAT-105](https://linear.app/patndev/issue/PAT-105/self-healing-bug-fixes-sentry-incidents-trigger-bounded-diagnosis-fix), [PAT-104](https://linear.app/patndev/issue/PAT-104/error-monitoring-sentry-exceptions-grafana-metricslogsalerts-for), [PAT-106](https://linear.app/patndev/issue/PAT-106/adopt-react-router-v7-framework-mode-with-explicit-approutests-config), [PAT-153](https://linear.app/patndev/issue/PAT-153/correct-self-healing-plan-doc-to-match-actual-sentry-setup)
- Fly: [Sentry extension](https://fly.io/docs/monitoring/sentry), [Metrics](https://fly.io/docs/monitoring/metrics), [Search logs](https://fly.io/docs/monitoring/search-logs), [Export logs](https://fly.io/docs/monitoring/exporting-logs)
- Cursor: [Automations](https://cursor.com/docs/cloud-agent/automations.md), [Investigate Sentry issues](https://cursor.com/workflows/autonomous-agents/investigate-sentry-issues), [Slack](https://cursor.com/docs/integrations/slack), [Cloud Agents API](https://cursor.com/docs/cloud-agent/api/endpoints.md)
- Sentry: [Cursor Agent](https://docs.sentry.io/integrations/coding-agents/cursor/), [Seer Autofix](https://docs.sentry.io/product/ai-in-sentry/seer/autofix/), [GitHub](https://docs.sentry.io/integrations/source-code-mgmt/github/), [Linear](https://linear.app/docs/sentry), [Copilot](https://docs.sentry.io/integrations/coding-agents/copilot/)
- Repo: [`deployment.md`](deployment.md), [`../ops-sentry.md`](../ops-sentry.md), [`../agent-access.md`](../agent-access.md), [`../shipping.md`](../shipping.md), [`../tech-decisions.md`](../tech-decisions.md) (T-37 / T-38)
