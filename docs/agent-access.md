# Cloud agent access: secrets and merge/deploy rules

What Cursor Cloud agents need to merge PRs and operate the Fly apps on their own, and the rules they follow when they do. Shipping flow: [`shipping.md`](shipping.md). Hosting: [`plans/deployment.md`](plans/deployment.md).

Deploys need no agent credentials. A merge into `dev` or `main` triggers `.github/workflows/deploy.yml`, which deploys with the repository secret `FLY_API_TOKEN`. Agents need a GitHub token to **merge**, and optionally a Fly token to **watch, debug, and roll back**.

## Secrets to add

Add these in *Cursor Dashboard → Cloud Agents → Secrets*, scoped to this repo. They are injected as environment variables into **new** agent VMs only, so start a new agent after adding them.

| Name | Required | Value | Lets agents |
| ---- | -------- | ----- | ----------- |
| `GITHUB_MERGE_TOKEN` | To merge | A fine-grained personal access token (see *GitHub token*) | Merge PRs, re-run failed deploys |
| `FLY_API_TOKEN` | Recommended | `fly tokens create org --name cursor-agents --expiry 2160h` (90 days) | `fly logs`, `fly status`, `fly releases`, `fly ssh console` (engine CLI on hosted data), roll back, rotate app secrets. `flyctl` reads this variable automatically |
| `STAGING_ACCESS_PIN` | Unused | Was the staging PIN; GitHub OAuth replaced it (PAT-99) | Leave unset. Agents check staging with `/healthz`; browser APIs need a GitHub session |
| `HF_TOKEN` | Optional | Hugging Face token (see `.env.example`) | Image generation in the Prompts workspace during agent runs |

Don't give agents GitHub OAuth client secrets or `SESSION_SECRET`. Production checks use `/healthz`, which needs no login.

### GitHub token

Cursor's built-in GitHub access is read-only, so merging needs your own token. Create it at *GitHub → Settings → Developer settings → Fine-grained tokens → Generate new token*:
- **Resource owner:** `goodeats`. **Repository access:** only `goodeats/canvas-sketch-vibe`.
- **Expiration:** 90 days. Rotate it when GitHub emails you.
- **Repository permissions:**
  - *Contents:* read and write (merging writes to the base branch).
  - *Pull requests:* read and write.
  - *Issues:* read and write (file follow-up work for other agents).
  - *Actions:* read and write (re-run a failed deploy).
  - *Metadata:* read (added automatically).

On GitHub Free nothing blocks a direct push to `dev` or `main`, and this token could do one. The guards are the rules below, plus the production deploy check that refuses `main` commits that didn't come from `dev`.

### Fly token

Cloud Agent VMs have `fly` and `flyctl` on the default PATH: the environment's install step runs the [Fly installer](https://fly.io/docs/flyctl/install/) and links the binary into `/usr/local/bin`. If `fly` is missing (an agent booted from an older build), run `curl -fsSL https://fly.io/install.sh | sh` and prefix PATH with `$HOME/.fly/bin`.

An org token can touch every app in your Fly org. If this org holds other projects, put these two apps in their own org (`fly orgs create`), and create the token with `--org <that org>`.

## Rules for agents

- **Into `dev` (staging): agents opt into squash auto-merge** when all of these are true:
  - the PR is the agent's own, or the task names it;
  - its base is `dev`;
  - `verify + build`, `branch flow`, `pr-guard`, and `GitGuardian Security Checks` are success (skipped or neutral on those four does not count; other checks, including the automerge job, are ignored);
  - the task's definition of done is met;
  - the diff does not touch a lockfile, `Dockerfile`, `fly.toml`, `.github/workflows/`, or `reference/`, unless Pat has already added `infra-reviewed`. Agents never add `infra-reviewed`.
  - it is **not** an incident-fix / `self-heal` PR (Sentry-triggered). Those merge only on the owner's word, even when green. Plan: [`plans/self-healing.md`](plans/self-healing.md).
  - Add the `automerge` label (the path that works today) or, once *Allow auto-merge* is on, `gh pr merge --auto --squash`. Do not hand-merge.
- **Into `main` (production): only when the task says to release.** Open `Release: <summary>` from `dev`, wait for green, merge with a **merge commit** (`--merge`). Never auto-merge `main`. Then watch the production deploy.
- **Dependabot PRs into `dev` merge themselves** (`dependabot-automerge.yml`, [`shipping.md`](shipping.md#dependabot)). Don't merge them by hand to "help": a PR it left alone (a major, a GitHub Actions bump, a human-touched branch) is waiting for the owner's judgment, not a token.
- Never merge a PR with red or pending checks, never push directly to `dev` or `main`, and never re-run a deploy to work around a failing `verify`.
- After every merge, watch the Deploy run and confirm `/healthz` reports the merged commit. If it fails, report the failing step and fix it forward with a new PR into `dev`.

### Commands

```bash
gh pr checks <n> --watch --fail-fast                        # wait for green (built-in read access)
GH_TOKEN="$GITHUB_MERGE_TOKEN" gh pr edit <n> --add-label automerge   # into dev: squash after checks pass
GH_TOKEN="$GITHUB_MERGE_TOKEN" gh pr merge <n> --auto --squash        # same, once Allow auto-merge is on
GH_TOKEN="$GITHUB_MERGE_TOKEN" gh pr merge <n> --merge      # release into main: merge commit only
gh run list --workflow Deploy --branch dev --limit 1        # find the deploy run
gh run watch <run-id> --exit-status
curl -fsS https://staging.traingles.com/healthz             # {"ok":true,"commit":"<merged sha>"}
GH_TOKEN="$GITHUB_MERGE_TOKEN" gh run rerun <run-id> --failed  # after fixing a secret, not a test
fly releases --image --app canvas-sketch-vibe               # roll back: fly deploy --image <previous image> --app ...
```

Run `GH_TOKEN="$GITHUB_MERGE_TOKEN" gh auth status` once per agent run. It must report the token's account; if it doesn't, stop and tell the owner instead of merging with the built-in access.
