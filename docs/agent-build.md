# Agent-build workflow (stage 1)

Labeled GitHub Actions loop: OpenCode + DeepSeek V4.1 Flash runs a capped Ralph loop, evaluates with the same checks CI uses (`npm run verify` + `npm run build`), then opens a PR into `dev` with the `automerge` label.

Parent roadmap: [PAT-140](https://linear.app/patndev/issue/PAT-140). This stage: [PAT-141](https://linear.app/patndev/issue/PAT-141).

## How to trigger

1. Open a well-specified GitHub issue (or same-repo PR) whose title preferably includes a Linear id like `PAT-139`.
2. Add the label `agent-build`.
3. Or run **Actions → Agent build → Run workflow** and pass the issue number (`workflow_dispatch`).

No schedule / cron. Only one run per ticket at a time (`concurrency` group).

## What runs

| Piece | Detail |
| ----- | ------ |
| Config | [`opencode.json`](../opencode.json) → provider `deepseek`, model `deepseek/deepseek-flash` (`modelID` `deepseek-flash`), base URL `https://api.deepseek.com` |
| CLI | `@opencode/cli@2.3.2` via `opencode run --standalone --auto --archived --format json` |
| Loop | [`scripts/agent-loop.sh`](../scripts/agent-loop.sh) → [`scripts/agent-loop.mjs`](../scripts/agent-loop.mjs) |
| Branch | `agent/<ticket>` (e.g. `agent/PAT-139`) from a fresh `origin/dev` checkout each run |
| Success | Push branch, open or update the PR to `dev`, add `automerge` |
| Log | JSON artifact `agent-build-summary-*` plus the job summary (iterations, tokens, estimated USD, result) |

## PR title and body

Helpers in [`scripts/agent-loop.mjs`](../scripts/agent-loop.mjs) (`formatAgentPrTitle`, `summarizeAgentPrChange`, `buildAgentPrBody`):

| Piece | Rule |
| ----- | ---- |
| Title | `{ticket}: {issue title}`, but if the issue title already starts with `{ticket}:`, do not prefix again (avoids `PAT-150: PAT-150: Foo`) |
| `## What this does` | 1–3 plain-English sentences. Prefer the model's final OpenCode text; else the issue's first paragraph plus `git diff --stat`; else the issue title. Never empty |
| Links | `Linear: [PAT-n](https://linear.app/patndev/issue/PAT-n)` when the ticket is a Linear id; `Source issue: #<n>` for the GitHub issue/PR number |
| Closing | `Fixes <ticket>` (Linear closes on merge) |
| Details | Loop stats (iterations, tokens, estimated USD, Actions run URL) and the test plan sit in a collapsed `<details><summary>Agent-build details</summary>` block |

## Re-runs on the same ticket

Each run starts fresh from `dev` (`git checkout -B agent/<ticket> origin/dev`). Publish logic keeps **one open PR per ticket**:

| Remote state for `agent/<ticket>` | What happens |
| --------------------------------- | ------------ |
| No remote branch | `git push` + `gh pr create` + `automerge` |
| Branch exists, **no** open PR (e.g. push succeeded then `gh pr create` failed) | `git push --force-with-lease` against the fetched remote SHA, then create the PR + `automerge` |
| Open PR already exists for that head | Force-with-lease push, **update** that PR's title/body (no second `gh pr create`), ensure `automerge` |
| Head already has a **merged** PR | Do not reuse the branch; push `agent/<ticket>-<run_id>` and open a new PR |

`--force-with-lease` (not bare `--force`) refuses to overwrite if someone else advanced the remote tip after the job listed it.

## Caps

| Cap | Value |
| --- | ----- |
| Iterations | 8 |
| Estimated spend | $2 |
| Job timeout | 90 minutes |
| Same-check streak | stop after 2 consecutive failures on the same check (`typecheck`, `lint`, …) |

Estimated USD uses OpenCode `step_finish.cost` when present; otherwise DeepSeek Flash **peak** rates (cache-miss input $0.30 / cache-hit $0.006 / output $1.20 per 1M tokens) so the cap stays conservative during peak hours.

## Escalation

When the loop stops on two consecutive same-check failures (or a hard cap), it comments on the issue/PR and exits non-zero. Pat takes over (Cursor Auto from the weekly pool is fine). Re-label `agent-build` only after the stuck check is understood.

## Secrets and safety

| Name | Who sets it | Purpose |
| ---- | ----------- | ------- |
| `DEEPSEEK_API_KEY` | Pat (repo Actions secret) | DeepSeek API only. Never commit or print it. |
| `AGENT_BUILD_GITHUB_TOKEN` | Optional | Fine-grained PAT with contents + pull requests + issues write if the default `GITHUB_TOKEN` cannot open PRs (repo setting *Allow GitHub Actions to create and approve pull requests* is off). |

The job refuses non-collaborators (needs `write` / `maintain` / `admin`). Fork PR label events are ignored (`head.repo` must be this repository). The workflow never checks out untrusted fork code with secrets.

Workflow / lockfile PRs still need Pat’s `infra-reviewed` before `automerge` can land ([`shipping.md`](shipping.md)). Agents never add `infra-reviewed`.

## Local smoke (no API key)

```bash
node --test  # not used; unit project:
npm run test:unit -- scripts/agent-loop.test.mjs
scripts/agent-loop.sh --dry-run --ticket PAT-0 --title "dry run" --body-file /dev/null --skip-pr --summary-out /tmp/summary.json
```
