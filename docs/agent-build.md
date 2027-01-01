# Agent-build workflow (stage 1)

Labeled GitHub Actions loop: OpenCode + DeepSeek V4.1 Flash runs a capped Ralph loop, evaluates with the same checks CI uses (`npm run verify` + `npm run build`), then opens a PR into `dev` with the `automerge` label.

Cold-start overview (services, six-step loop, flowchart): in-app [`/docs/tech-stack`](../docs/web/tech-stack.md). This file is the operator runbook.

Parent roadmap: [PAT-140](https://linear.app/patndev/issue/PAT-140). This stage: [PAT-141](https://linear.app/patndev/issue/PAT-141).

**Stage 2 scoreboard:** fixed bench tickets + JSONL results live in [`docs/agent-bench.md`](agent-bench.md) (`evals/agent-bench/`, label `eval-bench`). Use that yardstick to tell whether a harness change is actually better.

## Codex Cloud

Use OpenAI Codex Cloud for heavier UX, feature, and refactor work routed to `builder:codex`. When Pat asks Codex to pick up its next ticket, follow [Codex ticket pickup](../AGENTS.md#codex-ticket-pickup). For an explicit GitHub handoff, use the steps below.

1. Start a task in the `canvas-sketch-vibe` environment. Use Node 24 and branch from the latest `dev`.
2. Read the ticket using the [Linear access rules](../AGENTS.md#resume). Keep the ticket link from the GitHub handoff for the PR.
3. Open the PR against `dev` and follow the same [shipping rules](shipping.md) as the other lanes. Start the PR body with a plain-English **What this does** summary, followed by a Markdown link to the Linear ticket, the line `Fixes PAT-XXX` with the actual ticket ID, and `Closes #<github issue>` whenever a GitHub source issue exists.

## Load-based routing

Split work across the build lanes by expected load and risk so the shared Cursor/Grok weekly pool does not run out mid-week. Well-scoped, low-risk tickets default to `builder:deepseek`; `builder:cursor` is reserved for work that actually needs it. Assign one Linear Builder label per ticket. The GitHub `agent-build` label still triggers the DeepSeek workflow.

| Builder label | Use it when |
| ------------- | ----------- |
| `builder:deepseek` | A small, well-scoped, low-risk bug, docs change, test, or bounded edit fits the [agent-build caps](#caps) and involves no infrastructure, auth, or new dependency. |
| `builder:codex` | Heavier or multi-file UX or feature work, refactors, and other work that benefits from stronger reasoning without infrastructure or auth changes. Prefer Codex when both Codex and Cursor fit. |
| `builder:cursor` | Auth, security, infrastructure, complex new engine versions, or work specifically requiring Cursor. Includes escalations from [agent-build](#escalation). |
| `builder:local` | A truly tiny, self-contained chore or docs edit. |

**One lane per ticket.** Never put `agent-build` and Codex on the same ticket.

### Decision rule

Pat and PM Bot apply this in order:

1. **Risk gate → `builder:cursor`.** New engine version, auth or security change, or ambiguous/cross-cutting architecture. Do not send these to `builder:deepseek`.
2. **Escalation gate → `builder:cursor`.** `agent-build` already stopped on two consecutive failures on the same check, or hit a hard cap.
3. **Size gate → `builder:deepseek`.** Docs, tests, a small bug with a clear repro, a mechanical or bounded edit, or a well-specified ticket that fits the 8-iteration / $2 cap. Truly tiny chores can use `builder:local` instead (see [`local-agent-setup.md`](local-agent-setup.md)).
4. **Availability gate → `builder:codex`.** Cursor Cloud or Grok Bot is down or out of usage, or the ticket is heavy enough to need a dedicated environment (Pat's ChatGPT Plus allowance).
5. **Already routed to Codex in Linear.** Keep it in that queue and check for active work before starting a session.
6. Otherwise ask Pat; don't guess between lanes.

### Resume

After the Cloud environment is ready, a session starting in `/workspace` can read the latest instructions even if the checkout is behind `dev`. Run this as one block:

```bash
(
  cd /workspace/canvas-sketch-vibe &&
    git fetch origin dev &&
    git show FETCH_HEAD:AGENTS.md &&
    git show FETCH_HEAD:docs/agent-build.md
)
```

The subshell and Git commands preserve the current branch, index and working tree. If the checkout is missing, the fetch fails or a required file cannot be read, report the failing step and stop dependent recovery. An earlier fetch may have left `FETCH_HEAD` behind, so only use it after the fetch in this block succeeds.

1. Read [CURRENT_STATE](https://linear.app/patndev/document/current-state-135d82fcf206), [ORCHESTRATION_RULES](https://linear.app/patndev/document/orchestration-rules-aa60f424a5c6) and the relevant Linear ticket comments using the access rules in [AGENTS.md](../AGENTS.md#resume). Check In Progress tickets against live GitHub evidence, including merged PRs and `dev` history. Verify acceptance criteria before treating a merged ticket as complete.
2. Compare the last checkpoint with remote branches, open PRs, active runs and checks. Inspect any commits pushed since the checkpoint. If ownership is unclear, work diverged or a branch is missing, pause that ticket and report the gap. Continue the existing branch only after confirming the prior builder stopped or released it.
3. Check [pending reviews](#pending-reviews) even when the checkout is clean. Report the reconciled state, any blockers and the recommended next action. For orientation alone, skip builds, previews, browser automation, installs, tests, ticket claims and external writes. Use [manual pickup](#manual-codex-pickup) when Pat authorizes new work and the repository's verification workflow when implementing a change.

During authorized work, verify the pushed SHA at each milestone and append a Linear ticket comment with the builder, time, branch, remote SHA, PR, checks and tested SHA, next action and ownership (active or released). Flag any unpushed work. Only the designated summary writer updates `CURRENT_STATE`, patching the revision and changes together. On conflict, reread and reconcile.

### Advisory review routing

The existing pr-guard CI job reports a suggestion, the PR event head SHA and file count. The active orchestrator (Grok or Codex) checks the actual diff and the pending reviews checklist below. The PR checkout can change its own report. Missing evidence, a stale head or a large change needs manual assessment.

- **Protected** flags infrastructure, scripts, manifests, repository policy and sensitive path names on either side of a rename. Apply existing Pat approval rules and Dependabot exceptions.
- **Independent** covers application changes, unknown scope and explicit `needs-review`. Route to an independent stronger reviewer and verify their verdict against the exact head.
- **Routine** suggests up to three added or modified Markdown docs or TypeScript unit tests in known directories. File count says nothing about line count or behavior.
- **Hold** signals `local-experiment`. The hold still applies when a protected path takes precedence.

CI remains advisory and never dispatches reviewers or changes labels. The [dev auto-merge workflow](shipping.md) does **not** require a GitHub approving review or `DEV_REVIEWER_BOT`. It squash-merges when `automerge` is set, the PR is non-draft, CI is green on the head, and `pr-guard` merge-gate passes (frozen engines/goldens intact; infra needs `infra-reviewed`). Protected and independent routes still guide Resume reporting; they do not block the label path. A local experiment or `self-heal` PR stays on hold.

### Pending reviews

**Resume is read-only.** Page through every open PR targeting `dev` on GitHub, including drafts and unlabeled PRs. Reconcile against Linear ticket comments, ORCHESTRATION_RULES and CURRENT_STATE. A previous orchestrator may have stopped before checkpointing. Report missing access or incomplete results explicitly. Never infer an empty queue from a failed lookup.

- Inspect the current head SHA, changed paths, author, labels, checks and linked ticket. Review UI, complex logic and higher-risk work even without a `needs-review` label. Treat `local-experiment` as a builder hold. Flag premature `automerge` for immediate attention. Keep routine chores and the existing Dependabot process separate.
- For each outstanding PR report its link, ticket, head, owner, checks, review evidence and next action. Distinguish **waiting for Pat** (including protected infrastructure and lockfiles under the existing approval rules), **builder or reviewer active**, **needs review**, and **review passed, awaiting checks or merge**. Report every applicable blocker. Drafts and disputed ownership stay on hold.
- Match the latest independent verdict and supporting evidence to the exact PR and full head SHA. A new push invalidates approval. Green CI or a label alone cannot prove review. Flag later change requests, missing interaction evidence and uncertain ownership. Report only during Resume, without claiming, dispatching, changing labels or merging.

**After Pat authorizes review**, the active orchestrator checks the writer and [claim procedure](#claim-confirmation-and-recovery). Confirm the builder released the work and no reviewer is active. Record a session-specific claim in Linear and reread it before acting. If the orchestrator built the change, route to an independent reviewer or leave it pending. An outage alone never releases ownership.

Use the PR URL and full head SHA as the review key. Append a ticket comment at claim, handoff and verdict, for example
`REVIEW · PR URL · SHA · reviewer/session · ET time · active/released · pending/pass/changes requested · evidence · next action`.
Recheck the head and claims after fixes and before enabling auto-merge. Follow all existing approval gates. Hold changed heads for fresh review. Future event-driven dispatch should consult the same records and skip active or completed reviews for the same key.

### Manual Codex pickup

Start Codex manually for this pilot. Use **Resume** for interrupted work or [pick up your next ticket](../AGENTS.md#codex-ticket-pickup) for fresh work. The legacy Linear integration rejected task creation in the smoke test. A delegate field or mention alone does not confirm a running task.

Linear Code is a separate paid option. This pilot uses the existing Codex subscription.

### Claim confirmation and recovery

1. Check the ticket, recent comments, remote branches, PRs and latest `dev` for overlapping work, including other ticket IDs. For eligible fresh work, append a Linear comment before the first push, for example `CHECKPOINT · Codex/session-A · 09:00 ET · active · scope · planned branch · no remote SHA or PR yet · checks pending · next: confirm claim`. Move the ticket to In Progress.
2. Before implementing and again before pushing, reread ticket status and comments and recheck branches and PRs. Confirm your session is the sole active builder. Start fresh work from latest `dev`. Comments cannot lock a ticket. If claims conflict, both builders pause, preserve edits and refer the conflict to the active orchestrator named in CURRENT_STATE.
3. Only the active orchestrator may authorize reassignment after confirming release or stop (explicit builder confirmation or a terminal run matching that builder session) and reconciling the work. Check for unpushed edits, compare the checkpoint with the remote tip, inspect newer commits, PR, checks and merges into `dev`. A stale timestamp, quiet CI or a coordinator change proves nothing about builder activity.
4. If ownership or work is unclear, including an unreachable builder without a confirmed branch, record missing evidence in Linear and wait for Pat’s explicit resolution. Otherwise record the evidence, released session and authorized successor in the ticket. The successor posts an active checkpoint and repeats the readback before continuing the existing branch at its verified current SHA with the same PR. If already merged, check acceptance before starting anything else.

### Pacing guardrails for Cursor Auto

- One Cursor run at a time per repo.
- Timebox each run to 30–45 minutes.
- No second long Auto run on the same day as an hour-plus session.
- No overlapping Cursor and Grok Bot specialist work on the same PR or task.

### Handoffs

- **`agent-build` → Cursor:** after the loop stops itself (two consecutive same-check failures or a hard cap), move the ticket to Cursor Auto / Cloud Agent. Re-label `agent-build` only after the stuck check is understood.
- **Cursor → `agent-build`:** bounded follow-up work found during a Cursor run becomes a new ticket with the `agent-build` label. Do not run both lanes on the same ticket.
- **Into a PR:** every lane still follows [shipping.md](shipping.md). Confirm a PR exists before reporting one. A task link alone is insufficient.

### Keeping the rubric current

This is a starting policy. Once the stage 2 scoreboard is live ([PAT-142](https://linear.app/patndev/issue/PAT-142/stage-2-agent-loop-scoreboard-and-fixed-benchmark-ticket-set)), use its per-lane success and cost data to set the thresholds here. [PAT-143](https://linear.app/patndev/issue/PAT-143/stage-3-tighter-leash-and-faster-generate-verify-small-diffs-ci-as) tightens the leash with smaller diffs, explicit verification-gate checks before publish, and early escalation (see [Escalation](#escalation)). The rule still routes by load and risk; it does not add a reviewer-approval gate for normal `dev` PRs.

Local changed-file test selection was evaluated separately ([`docs/local-test-selection.md`](local-test-selection.md), PAT-348). Targeted runs are only a local inner-loop shortcut: the loop, CI, and the local wrapper still gate on full `npm run verify` + `npm run build` (operator docs only remains the single skip via `scripts/ci-docs-only.ts`).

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
| Loop | [`scripts/agent-loop.sh`](../scripts/agent-loop.sh) → [`scripts/agent-loop.ts`](../scripts/agent-loop.ts) |
| Branch | `agent/<ticket>` (e.g. `agent/PAT-139`) from a fresh `origin/dev` checkout each run (unless [from-local resume](#from-local-resume)) |
| Success | Push branch, open or update the PR to `dev`, **merge latest `origin/dev` into the PR branch**, then add `automerge` (skipped when the issue has `local-experiment`) |
| Log | JSON artifact `agent-build-summary-*` plus the job summary (iterations, tokens, estimated USD, result) |

## from-local resume

When a PatBook / `agent-local` run leaves a pushed `agent/<ticket>` branch that still fails checks, hand it to DeepSeek:

1. Complete the [Mac checkpoint](local-agent-setup.md#required-checkpoint-before-pickup), including remote SHA verification and builder release. Stop if any prerequisite is unmet.
2. Apply **`from-local` before `agent-build`**. The workflow triggers on the `agent-build` label, so `from-local` must already be present on that event.
3. Optional: post a failure comment that starts with the exact marker `<!-- agent-local-failure -->` (author must be `goodeats` — the Mac worker posts as that account). Only the newest matching comment is passed to the model; other comments are ignored (public-repo prompt-injection guard).

The prepare-branch step then:

1. `git fetch origin agent/<slug>`, then checks out that tip instead of `origin/dev`.
2. If the remote branch is still missing after fetch: **escalate** (issue comment), clear `from-local` + `agent-build`, and **do not** rebuild from `dev`.
3. On a real resume: passes `--resume --max-iterations 2 --max-usd 0.10 --max-diff-lines 40` plus `--failure-file` (filtered comment body only — never shell-interpolated) and `--issue-labels-file`.
4. The loop checks the inherited branch against the overall limit before running `npm run verify` (+ `build`). Green → publish with **no** model call. Red → `buildFixPrompt` fix-only rounds; after each round it `git add -A` and measures `git diff --cached --shortstat` vs the handoff SHA (untracked files count) and escalates past `--max-diff-lines`.
5. On finish (success, fail, or missing-branch escalate), removes `from-local` and `agent-build`. Never adds `agent-local`.

Operator notes for the Mac side: [`docs/local-agent-setup.md`](local-agent-setup.md#handoff-to-deepseek).

## PR title and body

Human PRs use [`.github/pull_request_template.md`](../.github/pull_request_template.md): short **What this does**, **Why**, **Linear**, and **How it was tested** sections. GitHub applies it to PRs opened in the UI; `gh pr create` and the API do not, so the loop fills the same file itself.

Helpers in [`scripts/agent-loop.ts`](../scripts/agent-loop.ts) (`formatAgentPrTitle`, `readPrTemplate`, `parseFilledPrSections`, `buildPrBodyPrompt`, `buildAgentPrBody`, `buildGhPrCreateArgs`, `buildGhPrEditArgs`):

| Piece | Rule |
| ----- | ---- |
| Title | `{ticket}: {issue title}`, but if the issue title already starts with `{ticket}:`, do not prefix again (avoids `PAT-150: PAT-150: Foo`). Backticks stay intact (`when`, `invert: true`) |
| Title input | Workflow writes the issue title to `/tmp/ticket-title.txt` and passes `--title-file`. Never paste the title into a bash `"${{ … }}"` string — that ran backticks as command substitution and turned PR #121's title into `placement  describes … ( flips it)` |
| Template | `readPrTemplate` reads `.github/pull_request_template.md`; a built-in copy keeps the loop working if the file is missing |
| `## What this does` | One extra model call after checks pass fills the template from the diff and issue: 2-4 complete sentences in plain English. Paths (`scripts/agent-loop.ts`) and inline code (`npm run verify`) stay exact, and nothing is cut at a period |
| `## Why` | Filled by the same call, or "Addresses the problem described in the linked issue." |
| `## Linear` | Linear link and `Source issue: #<n>`; `Fixes <ticket>` and `Closes #<n>` (when a GitHub source issue exists) stay above the collapsed details block so merge to `dev` closes both Linear and GitHub |
| `## How it was tested` | Filled by the same call (the checks that passed); defaults to checked `npm run verify` / `npm run build` |
| Fallback | If the filled sections are empty (or the fill call fails), the issue's first paragraph + last `git diff --stat` line, then the issue title. Never empty. Never lift the model's final "done" report |
| Publish | `gh pr create` / `gh pr edit` use `--body-file` (and argv `--title`) via `spawnSync`, so body backticks and newlines do not go through a shell word |
| Details | Loop stats (iterations, tokens, estimated USD, files touched, Actions run URL) sit in a collapsed `<details><summary>Agent details</summary>` block; the rest of the PR body format stays intact |
| Publish gate | The loop refuses to open a PR unless every existing verification gate is recorded as `passed` (`check:structure`, `lint`, `typecheck`, `test:unit`, `test:core`, `test:mcp`, `build`). A skipped gate or a missing required test refuses publication |
| Cost | The template fill is the only extra model call per run; its tokens are added to the run summary |

The old first-sentence/period truncation and the `npm run verify` noise stripping are gone — they turned `scripts/agent-loop.ts` and inline code into empty backticks.

## Re-runs on the same ticket

Each run starts fresh from `dev` (`git checkout -B agent/<ticket> origin/dev`). Publish logic keeps **one open PR per ticket**:

| Remote state for `agent/<ticket>` | What happens |
| --------------------------------- | ------------ |
| No remote branch | `git push` + `gh pr create`, then merge-dev → `automerge` |
| Branch exists, **no** open PR (e.g. push succeeded then `gh pr create` failed) | `git push --force-with-lease` against the fetched remote SHA, create the PR, then merge-dev → `automerge` |
| Open PR already exists for that head | Force-with-lease push, **update** that PR's title/body (no second `gh pr create`), then merge-dev → `automerge` |
| Head already has a **merged** PR | Do not reuse the branch; push `agent/<ticket>-<run_id>` and open a new PR |

`--force-with-lease` (not bare `--force`) refuses to overwrite if someone else advanced the remote tip after the job listed it.

### Merge latest `dev` before `automerge` (PAT-210)

After the PR is opened or updated, and **immediately before** adding the `automerge` label, the loop:

1. `git fetch origin dev`
2. Merges `origin/dev` into the PR branch with a normal merge commit (not a rebase / force-push)
3. Pushes that merge when `dev` had moved
4. Only then runs `gh pr edit … --add-label automerge`

If the merge hits a conflict (or otherwise fails), the loop **does not** add `automerge`. It comments on the PR with the merge output, prints `::error::` in the workflow log, and exits non-zero so concurrent automerges no longer race the label onto a stale head.

### Bounded conflict resolver (DeepSeek Flash)

Before giving up on PAT-210 merge conflicts, agent-build (and the optional label workflow below) runs a **bounded** OpenCode pass via [`scripts/merge-conflict-resolver.ts`](../scripts/merge-conflict-resolver.ts):

| Guard / cap | Behavior |
| ----------- | -------- |
| Protected paths | **Refuse immediately** (abort merge, PR comment, non-zero exit) if any conflict touches a lockfile (`package-lock.json`, `pnpm-lock.yaml`, `yarn.lock`), `package.json`, `Dockerfile`, `fly.toml`, or `.github/workflows/*`. |
| Iterations | At most **2** model passes (`--max-conflict-iterations`, default 2). |
| Spend | At most **$0.10** estimated USD (`--max-conflict-usd`, default 0.10). |
| Model job | Resolve conflict markers only; keep both `dev` and the PR’s intent; do not edit lockfiles or workflows. |
| Verify | After a clean merge commit, run `npm run verify` + `npm run build`; push to the PR branch only when green. |

On success, agent-build continues to add `automerge` (unless `local-experiment`). On failure, it never adds `automerge`.

#### `resolve-conflicts` label

Add the label **`resolve-conflicts`** to an open **same-repo** PR to run the same bounded resolver without a full agent-build loop (workflow [`.github/workflows/resolve-conflicts.yml`](../.github/workflows/resolve-conflicts.yml)):

- Same collaborator and fork guards as agent-build (`write`+ only; no fork heads).
- Checks out the PR head branch, merges `origin/dev`, runs the resolver, pushes when checks pass.
- **Does not** add `automerge` (infra/lockfile PRs still need Pat’s `infra-reviewed` before automerge can land).
- Removes the `resolve-conflicts` label when the job finishes (success or failure) so it does not retrigger in a loop.

## Caps

| Cap | Value |
| --- | ----- |
| Iterations | 8 |
| Estimated spend | $2 per run |
| Monthly spend | $10 per UTC month standing guardrail (`maxUsdPerMonth` in `agent-bench`); unchanged |
| Job timeout | 90 minutes |
| Same-check streak | stop after 2 consecutive failures on the same check (`typecheck`, `lint`, …) |
| CI failures | stop and escalate after 2 failed verification/CI checks in one run, even when the failing check changes |
| Diff lines | 1000 additions plus deletions from the merge base with `origin/dev` across all commits, including inherited changes (`AGENT_MAX_DIFF_LINES`). On resume, `--max-diff-lines` limits only the cumulative repair since handoff (default 40). On ordinary runs it overrides the branch limit. |

Estimated USD uses OpenCode `step_finish.cost` when present; otherwise DeepSeek Flash **peak** rates (cache-miss input $0.30 / cache-hit $0.006 / output $1.20 per 1M tokens) so the cap stays conservative during peak hours.

Override the diff line cap with `AGENT_MAX_DIFF_LINES` or pass `--max-diff-lines <count>` to `scripts/agent-loop.ts`. The flag takes precedence. The cap accepts non-negative whole numbers, and a diff exactly at the cap can proceed. The loop checks the diff after each model edit and before verification. An oversized diff escalates the run before PR creation, reports file and line counts in the job summary and escalation comment, and exits with code 2. Iteration and USD cap stops escalate the same way instead of opening a PR.

## Escalation

The loop escalates and exits non-zero (code 2, no PR) when:

- two consecutive failures land on the same check, or two verification/CI checks fail in one run (even on different checks);
- the branch diff exceeds the line cap, or the resume repair diff exceeds its cap;
- the iteration or USD cap is reached;
- the ticket or changed files are out of scope: new engine versions (`packages/triangle-core/src/engines/` and engine-version wiring), auth/oauth/login/session files or titles, or security/secrets/credentials files or titles. A ticket with an explicit `out-of-scope` label also escalates. Out-of-scope tickets stop before the model call; out-of-scope changes stop before verification/publish.

On any of these, `scripts/agent-loop.ts` comments on the issue or PR (when a comment target is available), records the reason in `agent-build-summary-*`, and exits non-zero. Pat takes over; **Cursor Auto** / Cloud Agent from the weekly pool is fine. Move the ticket to `builder:cursor`, fix the stuck check or confirm scope, then re-label `agent-build` only after the cause is understood. Normal `dev` PRs do not add a reviewer-approval gate; existing `automerge`/required-check behavior is unchanged.

The loop tracks verification failures and CI-equivalent check outcomes through reusable script logic (`decideLoopAction` with `ciFailures`, and the publish-gate guard in `scripts/agent-loop.ts`). Watching live post-PR workflow check runs and feeding their failures back into this guard would still need a workflow change; until then, two failed loop verification checks in one run hit the same escalation.

## Secrets and safety

Token-minting and secret-creation steps are kept privately, not in this repo.

| Name | Who sets it | Purpose |
| ---- | ----------- | ------- |
| `DEEPSEEK_API_KEY` | Pat (repo Actions secret) | DeepSeek API only. Never commit or print it. |
| `AGENT_BUILD_GITHUB_TOKEN` | Optional | Fine-grained PAT (contents + pull requests + issues write) if the default `GITHUB_TOKEN` cannot open PRs (repo setting *Allow GitHub Actions to create and approve pull requests* is off). |

The job refuses non-collaborators (needs `write` / `maintain` / `admin`). Fork PR label events are ignored (`head.repo` must be this repository). The workflow never checks out untrusted fork code with secrets.

Workflow / lockfile PRs still need Pat’s `infra-reviewed` before `automerge` can land ([`shipping.md`](shipping.md)). Agents never add `infra-reviewed`.

## Local smoke (no API key)

```bash
node --test  # not used; unit project:
npm run test:unit -- scripts/agent-loop.test.ts
printf 'dry run\n' > /tmp/ticket-title.txt
scripts/agent-loop.sh --dry-run --ticket PAT-0 --title-file /tmp/ticket-title.txt --body-file /dev/null --skip-pr --summary-out /tmp/summary.json
```

## Local agent setup

For a repeatable local Mac setup, see [`docs/local-agent-setup.md`](local-agent-setup.md).

## Batch exploration

Submit one spec with `npm run --silent triangle -- batch spec.json` or pipe JSON to `batch -`. Start with `--dry-run` to check counts and sample diffs. This example assumes a stored recipe with a random rotation range and a defined fill color on its first layer.

```json
{
  "name": "size-vs-rotation-night1",
  "notes": "Compare size and angle at a fixed seed",
  "base": "my-recipe",
  "axes": [
    { "path": "layers.0.designs.size.max", "values": [20, 40, 80] },
    { "path": "layers.0.designs.rotate.max", "range": { "from": 0, "to": 90, "steps": 4 } },
    { "path": "layers.0.designs.fill.color", "values": ["#ffffff", "#ff6600"] }
  ],
  "mode": "grid",
  "seeds": { "mode": "fixed", "seed": "abc" },
  "overrides": [{ "layers.0.designs.size.max": 60, "canvas.width": 1200 }],
  "max": 300
}
```

The grid produces 24 combinations followed by one explicit variant of the base. For seeded sampling, change `mode` to `"random"` and add `"randomSample": { "count": 200, "seed": "s1" }`. Share the returned `reviewUrl` and counts. The command saves unreviewed rolls and prints one JSON line without images.

See [Batch exploration in the CLI guide](recipes.md#batch-exploration) for seed policies, limits and local scripts.

## Batch review HTTP API

Use the signed-in session and same-origin requests. GET `/api/batches` and
`/api/batches/:batchId/rolls` accept `limit` (default 50, maximum 500) and the
previous page's `nextCursor` as `cursor`. The latter accepts `triage=all` (default),
`unreviewed`, `kept`, or `rejected` and returns lightweight rows. GET
`/api/batches/:batchId` returns metadata, the stored spec and counts.

POST `/api/batches/:batchId/triage` with action `reject-unreviewed`,
`keep-starred-reject-rest`, or `set` with 1–500 batch roll IDs in `rollIds` and a
`status` of `unreviewed`, `kept`, or `rejected`. The optional boolean `starred` on `set` updates the star in the same write. The response contains updated counts.
POST `/api/rolls/:rollId/triage` accepts the same status or null to restore normal
visibility. Linked offers, collections and publications prevent rejection (409).

For review tiles use GET `/api/rolls/:rollId.thumb.webp?w=320` (160, 240, 320 or
480 pixels wide, default 320). These private immutable images are for the UI.
Agents should return the review URL without fetching thumbnails.

### Morning review

Open the returned reviewUrl or choose a run in /batches. Compact density uses windowed thumbnails. Select a tile to inspect the seed and all changes. Arrows move, K or S keeps and stars, X or R rejects, U restores the last decision and Enter opens the roll. Press ? for shortcuts. Confirm bulk rejection after checking the remaining count. Keep starred & reject the rest applies to the entire batch. Kept rolls appear in /rolls and /artworks. Show rejected in Recent to restore discarded rolls.

## Ticket triage preview

Run `node --import tsx scripts/triage-ticket.ts --demo` for fixtures or replace
`--demo` with a JSON file containing `title`, optional `description`, `targetPaths`
(string array) and `acceptanceCriteria` (string or string array). A Markdown
Acceptance Criteria section also works. The CLI prints JSON recommendations only.

Rules run offline by default. Only unclear scope can invoke a model. Set
`TRIAGE_LLM_ENABLED=true` and `TRIAGE_MODEL`, then choose one backend.

- Set `LOCAL_TRIAGE_BASE_URL=http://127.0.0.1:11434/v1` for loopback inference.
- Otherwise supply `HF_TOKEN` and `TRIAGE_MAX_USD_PER_MILLION`, an upper bound
  covering both input and output rates for the model. The router uses `:cheapest`.

Requests exceeding 2,048 estimated tokens or $0.001 at the configured rate
are skipped. Output is capped at 32 tokens. The estimate includes failed attempts.
Actual billing depends on provider pricing and tokenization.
