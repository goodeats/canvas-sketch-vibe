# Shipping: branches, PRs, checks

```text
feature branch ──PR (CI green)──► dev ──PR "Release" (CI green)──► main
                                   │                                 │
                                   └─ deploys to staging             └─ deploys to production
```

Deploys arrive with the hosting slice ([`plans/deployment.md`](plans/deployment.md)); the branch flow and checks below apply now.

## Rules

The repo is private on GitHub Free, so GitHub can't block a merge. The checks still run on every PR, and anything that would ship broken is stopped at deploy time instead.

| Rule | Why | Enforced by (Free) |
| ---- | --- | ------------------ |
| Every PR targets `dev` | A PR based on another feature branch is **closed** when that branch is deleted after its own merge (this closed [#15](https://github.com/goodeats/canvas-sketch-vibe/pull/15)) | `branch flow` check goes red (`.github/workflows/branch-flow.yml`); agents follow the `create-pr` skill |
| `main` only takes PRs from `dev` | Production is always a commit that was on staging first | `branch flow` check goes red. The production deploy refuses any `main` commit that isn't on `dev` or a merge of `dev` |
| `verify + build` must pass | Tests are the gate, not a habit | `ci.yml` goes red on the PR. The deploy workflow re-runs `verify` + `build` and deploys nothing if they fail |
| No direct pushes or deletes on `dev`/`main` | History and deploys stay reproducible | `dev` is the default branch, so GitHub won't delete it. The rest is habit; see the optional local hook in *Your habits* |
| Release PRs (`dev` → `main`) use **merge commits** | Squashing would give `main` commits that `dev` doesn't have, and the next release would conflict | The production deploy fails on a squash release |

## Day to day

1. `git switch dev && git pull`, then branch: `git switch -c <prefix>/<topic>`.
2. Commit in logical steps; `npm run verify` before pushing.
3. Open the PR **into `dev`**. Merge only when **every check is green**: `verify + build`, `branch flow`, and GitGuardian. Squash or merge commit are both fine.
4. Release: open a PR `dev` → `main` titled `Release: <what changed>`, wait for green, and choose **Create a merge commit**.
5. If something breaks in production, fix it on a branch from `dev`, PR into `dev`, then release. There is no direct-to-`main` path.

**Work that depends on an unmerged PR:** don't stack. Either put both changes in one PR as separate commits, or wait until the first merges into `dev` and branch from the new `dev`. Independent PRs should touch different lines so they merge in any order.

**Deleting branches:** never delete `dev` or `main`. Before deleting any branch, check nothing targets it: `gh pr list --base <branch>` must be empty.

## Dependabot

Dependabot PRs into `dev` need no clicks when they are boring. `.github/workflows/dependabot-automerge.yml` runs after `CI` finishes, and `scripts/dependabot-automerge.sh` squash-merges the PR then starts the staging deploy, if all of these hold (rationale: T-24 in [`tech-decisions.md`](tech-decisions.md)):

- every check is green and the last `dev` deploy didn't fail;
- every commit is a signed Dependabot commit, so a human push to the branch (even *Update branch*) leaves it for you;
- only the root `package.json` and `package-lock.json` changed, so GitHub Actions bumps and `reference/` bumps stay manual;
- no package takes a major bump, or a 0.x minor bump (`three`, `esbuild`, `@types/three`). Those you review.

Production is unchanged: `dev` → `main` is still a release PR you or a release task opens.

To see why a PR was or wasn't merged, open the *Dependabot automerge* run for its CI run; the reason is in the log. To dry-run locally: `GH_REPO=goodeats/canvas-sketch-vibe PR_NUMBER=<n> HEAD_SHA=<head sha> DRY_RUN=1 scripts/dependabot-automerge.sh`. To pause it, set the repository variable `DEPENDABOT_AUTOMERGE=off` (*Settings → Secrets and variables → Actions → Variables*). If a merged update breaks staging, `git revert` it on a branch into `dev`; the failed deploy also pauses further automerges until `dev` deploys green.

## On GitHub Free

### Settings to apply (free, in this order)

1. **Default branch → `dev`:** *Settings → General → Default branch*.
   - New PRs, Dependabot, and Cursor cloud agents start from `dev` without being told.
   - GitHub never deletes the default branch, which makes step 2's auto-delete safe.
2. **Pull request settings** (*Settings → General → Pull Requests*):
   - Allow merge commits ✓, allow squash merging ✓, allow rebase merging ✗.
   - Always suggest updating pull request branches ✓.
   - Automatically delete head branches ✓. This is safe once step 1 is done: the only long-lived head branch is `dev`, and `main` is never a head branch.
3. **Actions** (*Settings → Actions → General*):
   - Set workflow permissions to *Read repository contents*.
   - Untick *Allow GitHub Actions to create and approve pull requests*.
4. **Security** (*Settings → Code security*):
   - Turn on Dependabot alerts ✓ and Dependabot security updates ✓; both are free on private repos.
   - Version updates come from `.github/dependabot.yml` (weekly, grouped, into `dev`, majors excluded). Green ones merge themselves; see *Dependabot* below.
   - The GitGuardian app already scans PRs for secrets.
5. **Old PRs:** retarget [#8](https://github.com/goodeats/canvas-sketch-vibe/pull/8) to `dev`, or close it.
6. **When hosting lands:** add the repository secret `FLY_API_TOKEN` (*Settings → Secrets and variables → Actions*). See [`plans/deployment.md`](plans/deployment.md).

### Your habits (what a paid plan would enforce)

- **Merge only when green.** The merge button stays clickable on red, so treat a red or pending check as "not mergeable".
- **Pick the merge method by base:** use **Create a merge commit** into `main`. Into `dev`, either merge commit or squash is fine.
- **Never push to `dev` or `main` from your machine.** Optionally install a local guard once per clone. It only blocks your own pushes; merges through GitHub are unaffected:
  ```bash
  printf '#!/bin/sh\nwhile read -r _ _ ref _; do case "$ref" in refs/heads/main|refs/heads/dev) echo "push to ${ref#refs/heads/} through a PR"; exit 1;; esac; done\n' > .git/hooks/pre-push && chmod +x .git/hooks/pre-push
  ```
- **Before deleting a branch by hand,** run `gh pr list --base <branch>`.

### Parked: rulesets and environments (need GitHub Pro or a public repo)

`.github/rulesets/dev.json` and `main.json` are kept, ready to import. They make the habits above hard rules:
- Required checks block the merge button.
- No deletion or force push on `dev`/`main`.
- Merge commits only into `main`.

On a private Free repo the API answers `403: Upgrade to GitHub Pro or make this repository public`. The same goes for GitHub environments (per-environment secrets, deployment branch limits, `required_deployments`) and auto-merge.

To un-park, either upgrade to GitHub Pro or make the repo public (review history for anything private first). Then:
1. Import both files: *Settings → Rules → Rulesets → New ruleset → Import a ruleset*, or `gh api -X POST repos/goodeats/canvas-sketch-vibe/rulesets --input .github/rulesets/<file>.json`.
2. Turn on auto-merge.
3. Optionally add environments `staging`/`production` and a `required_deployments: ["staging"]` rule on `main`.
4. Check by opening a throwaway PR from a feature branch into `main`. `branch flow` fails, and the merge button is blocked.
