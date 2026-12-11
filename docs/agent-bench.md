# Agent-bench scoreboard (stage 2)

Fixed, machine-checkable yardstick for the agent-build Ralph loop. Agents (and Pat) compare a run or harness change against a pinned DeepSeek Flash baseline.

Parent roadmap: [PAT-140](https://linear.app/patndev/issue/PAT-140). This stage: [PAT-142](https://linear.app/patndev/issue/PAT-142). Stage 1 runbook: [`agent-build.md`](agent-build.md).

## What is frozen

| Piece | Path |
| ----- | ---- |
| Manifest + caps | [`evals/agent-bench/manifest.json`](../evals/agent-bench/manifest.json) |
| Tickets (prompt + broken starter + pass command) | [`evals/agent-bench/tickets/`](../evals/agent-bench/tickets/) |
| Subjects (correct on `dev`) | [`evals/agent-bench/subjects/`](../evals/agent-bench/subjects/) |
| Append-only scoreboard | [`evals/agent-bench/results/scoreboard.jsonl`](../evals/agent-bench/results/scoreboard.jsonl) |
| Pinned baseline | [`evals/agent-bench/results/baseline.jsonl`](../evals/agent-bench/results/baseline.jsonl) |
| Runner | [`scripts/agent-bench.ts`](../scripts/agent-bench.ts) (wrapper [`scripts/agent-bench.sh`](../scripts/agent-bench.sh)) |
| Schema helpers | [`scripts/agent-scoreboard.ts`](../scripts/agent-scoreboard.ts) |

Tickets are synthetic `BENCH-0N` tasks. They never touch engines `1.0.0`–`2.1.0`, production hosts, or deploy workflows. Each ticket’s pass/fail is a Vitest fixture on its subject file.

## Scoreboard columns

JSONL (and the TSV artifact) always include:

`run_id`, `time`, `git_sha`, `ticket_id`, `first_try_ci_pass`, `iterations`, `input_tokens`, `output_tokens`, `usd`, `duration_ms`, `lines_changed`, `coverage_delta`, `regression_count`, `status`

`status` is `pass` | `fail` | `escalate` | `skipped` (or `placeholder` only in the unpinned baseline file). `coverage_delta` is reserved (`null` until coverage is collected in the harness).

## Caps

| Cap | Value |
| --- | ----- |
| Iterations / ticket | 8 |
| USD / ticket | $2 |
| USD / full bench run | **$8** (declared and enforced; override with `--max-usd-bench` / workflow input) |
| USD / UTC calendar month | $10 (summed from `scoreboard.jsonl`; further tickets become `skipped`) |

Same standing guardrails as stage 1. No cron.

## How to trigger

1. Create the GitHub label `eval-bench` once (Pat) if it does not exist.
2. Add `eval-bench` to any issue, **or** run **Actions → Eval bench → Run workflow**.
3. Modes (`workflow_dispatch`):
   - `eval` — run the full set with DeepSeek Flash, append `scoreboard.jsonl`, upload summary artifact
   - `write-baseline` — same paid run, then overwrite `baseline.jsonl` with real rows tied to the job’s git sha
   - `oracle` — harness-only (restore known-good subjects; no API key); does not append scoreboard

No schedule. Nothing deploys production. Bench runs use `--skip-pr` (no automerge).

## Pin the DeepSeek Flash baseline

Baseline rows in git are **PLACEHOLDER** until a paid run pins them. Do not invent metrics.

```bash
# Local (needs DEEPSEEK_API_KEY + OpenCode CLI 2.3.2 on PATH), from repo root:
npm run agent-bench -- --write-baseline --summary-out /tmp/agent-bench-summary.json

# Or: Actions → Eval bench → mode=write-baseline
# Then commit the updated evals/agent-bench/results/baseline.jsonl (git sha is in each row).
```

After pinning, every ticket has a baseline row with non-null `git_sha` and measured USD/iterations.

## Local harness smoke (no API key)

```bash
npm run test:unit -- scripts/agent-scoreboard.test.ts scripts/agent-bench.test.ts
npm run agent-bench -- --dry-run --skip-append --summary-out /tmp/agent-bench-summary.json
npm run agent-bench -- --oracle --skip-append --summary-out /tmp/agent-bench-summary.json
```

`--dry-run` / `--oracle` prove break→assert→restore. They must never be written as the pinned baseline (the runner refuses and keeps PLACEHOLDER rows).

## Reproducibility tolerance

Chosen for PAT-142 and recorded here:

- **±1 bench ticket** on pass count versus the pinned baseline, **or**
- **±15%** relative total USD versus the pinned baseline

`scripts/agent-scoreboard.ts` (`summarizeBenchRun`) applies both and prints them on the summary artifact. A later `eval-bench` run is “reproduced” when it stays inside that band.

## Reading results

1. Download the `agent-bench-<run_id>` Actions artifact (`summary.json`, `scoreboard.tsv`, JSONL copies).
2. Or read `evals/agent-bench/results/scoreboard.jsonl` after a committed append / baseline pin.
3. Compare with `baseline.jsonl` via the summary’s `within_ticket_tolerance` / `within_usd_tolerance` flags.

## Safety

- Collaborators with `write`+ only; fork/label abuse refused the same way as agent-build.
- Workflow / lockfile PRs that change this file still need Pat’s `infra-reviewed` before automerge ([`shipping.md`](shipping.md)). Agents never add that label.
- Monthly and per-bench USD caps are hard stops (`skipped` rows), not soft warnings.
