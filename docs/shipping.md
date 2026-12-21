# Shipping: branches, PRs, checks

```text
feature branch ──PR (CI green)──► dev ──PR "Release" (CI green)──► main
                                   │                                 │
                                   └─ deploys to staging             └─ deploys to production
```

Deploys arrive with the hosting slice ([`plans/deployment.md`](plans/deployment.md)); the branch flow and checks below apply now.

## Rules

The repo is public. Required-check rulesets and native auto-merge are still parked (separate follow-up); until they are imported, the merge button can stay clickable on red. The checks still run on every PR, and anything that would ship broken is stopped at deploy time instead.

| Rule | Why | Enforced by (Free) |
| ---- | --- | ------------------ |
| Every PR targets `dev` | A PR based on another feature branch is **closed** when that branch is deleted after its own merge (this closed [#15](https://github.com/goodeats/canvas-sketch-vibe/pull/15)) | `branch flow` check goes red (`.github/workflows/branch-flow.yml`); agents follow the `create-pr` skill |
| `main` only takes PRs from `dev` | Production is always a commit that was on staging first | `branch flow` check goes red. The production deploy refuses any `main` commit that isn't on `dev` or a merge of `dev` |
| `verify + build` must pass | Tests are the gate, not a habit | `ci.yml` goes red on the PR (operator-docs-only PRs still report the check green via a lightweight pass-through; in-app `docs/web` / `docs/guides` and glossary/recipes always run the full job). Deploy skips a duplicate `verify` + `build` only when this commit's tree already has a green check (same SHA, or a same-tree associated PR head); otherwise it runs them and deploys nothing if they fail. `branch flow` / `pr-guard` cancel an in-progress run on the same ref when a newer one starts |
| Frozen engines and existing goldens stay put; `dev` merges are squashes | The engine-PR diff check should not be a person | `pr-guard` goes red on those edits. Infra files warn and block the `automerge` label until `infra-reviewed` |
| No direct pushes or deletes on `dev`/`main` | History and deploys stay reproducible | `dev` is the default branch, so GitHub won't delete it. The rest is habit; see the optional local hook in *Your habits* |
| Release PRs (`dev` → `main`) use **merge commits** | Squashing would give `main` commits that `dev` doesn't have, and the next release would conflict | The production deploy fails on a squash release |

## Day to day

1. `git switch dev && git pull`, then branch: `git switch -c <prefix>/<topic>`.
2. Commit in logical steps; `npm run verify` before pushing.
3. Open the PR **into `dev`** with `Fixes PAT-xxx` in the body (Linear closes the issue on merge). When a GitHub issue exists for the same work, also include `Closes #<github issue>` so GitHub auto-closes it on merge to `dev` (the default branch). `.github/workflows/close-linked-issue.yml` is the backup for PRs that only have `Source issue: #N` or a `PAT-XXX` title match. Routine PRs opt into squash auto-merge: add the `automerge` label, or `gh pr merge --auto --squash` once *Allow auto-merge* is on. The label path merges when `verify + build`, `branch flow`, `pr-guard`, and `GitGuardian Security Checks` are success. Skipped or neutral on those four does not count. Into `dev`, **squash**.
4. Release: open a PR `dev` → `main` titled `Release: <what changed>`, wait for green, and choose **Create a merge commit**. Releases are never auto-merged. Before or with that PR, add a plain-English entry under **Production releases** in [`docs/web/releases.md`](web/releases.md) (date, release PR or merge SHA, notes). New engine versions get a row under **Engine and library** when they freeze.
5. If something breaks in production, fix it on a branch from `dev`, PR into `dev`, then release. There is no direct-to-`main` path.

**Work that depends on an unmerged PR:** don't stack. Either put both changes in one PR as separate commits, or wait until the first merges into `dev` and branch from the new `dev`. Independent PRs should touch different lines so they merge in any order.

**Deleting branches:** never delete `dev` or `main`. Before deleting any branch, check nothing targets it: `gh pr list --base <branch>` must be empty.

## Dependabot

Dependabot PRs into `dev` need no clicks when they are boring. `.github/workflows/dependabot-automerge.yml` runs after `CI` finishes, and `scripts/dependabot-automerge.sh` squash-merges the PR then starts the staging deploy, if all of these hold (rationale: T-24 in [`tech-decisions.md`](tech-decisions.md)):

- the four merge gates (`verify + build`, `branch flow`, `pr-guard`, `GitGuardian Security Checks`) are success on that head SHA, and the last `dev` deploy didn't fail. Gates are read from the REST check-runs / commit-status APIs (same path as *Auto-merge into dev*), not `gh pr checks`;
- every commit is a signed Dependabot commit, so a human push to the branch (even *Update branch*) leaves it for you;
- only a non-empty subset of `package-lock.json`, root `package.json`, and `packages/*/package.json` changed, so GitHub Actions bumps stay manual;
- `scripts/classify-lockfile-update.ts` finds only patch/minor bumps (**$0 fast path**, no LLM), **or** it flags a breaking bump and `scripts/review-dependabot-bump.ts` gets a DeepSeek `merge` verdict after those deterministic gates pass. DeepSeek is fail-closed (missing `DEEPSEEK_API_KEY`, HTTP/timeout, bad JSON, or any non-`merge` decision → hold + PR comment). Transitive / tooling bumps can merge; direct runtime majors stay for you.

Production is unchanged: `dev` → `main` is still a release PR you or a release task opens.

To see why a PR was or wasn't merged, open the *Dependabot automerge* run for its CI run; the reason is in the log (and on a DeepSeek hold, a PR comment keyed to the head SHA). To dry-run locally: `GH_REPO=goodeats/canvas-sketch-vibe PR_NUMBER=<n> HEAD_SHA=<head sha> DRY_RUN=1 scripts/dependabot-automerge.sh`. To pause it, set the repository variable `DEPENDABOT_AUTOMERGE=off` (*Settings → Secrets and variables → Actions → Variables*). If a merged update breaks staging, `git revert` it on a branch into `dev`; the failed deploy also pauses further automerges until `dev` deploys green.

## Auto-merge into dev

Routine PRs into `dev` (engine work, docs, UI) opt in. Agents do not hand-merge them. Pat still merges infra PRs by hand. `dev` → `main` never takes this path.

1. The PR body contains `Fixes PAT-xxx`. When a GitHub issue exists, it also contains `Closes #<github issue>`.
2. The author adds the label `automerge` (`gh pr edit <n> --add-label automerge`). `.github/workflows/dev-automerge.yml` runs on that label (`pull_request`, same-repo only — not `pull_request_target`, which GitHub blocks by default on public repos since Dec 2026), checks out `dev` (never the PR head), and squash-merges when `verify + build`, `branch flow`, `pr-guard`, and `GitGuardian Security Checks` are success. Skipped or neutral on those four does not count. A cancelled duplicate of a required check (left by cancel-in-progress) is ignored when a later non-cancelled run exists. Other checks, including the automerge job itself, are ignored. Those four are read from the REST check-runs and commit-status APIs. If that read still fails after three attempts over about two minutes, the job fails instead of exiting green. A label added before the gates finish is picked up when CI, branch flow, pr-guard, a non-Actions check suite (GitGuardian), or a commit status completes. The last staging deploy must not be red. Then it starts Deploy. A `GITHUB_TOKEN` merge does not start Deploy by itself.
3. Use only the label workflow for automatic merges into dev. Native GitHub auto-merge would bypass the scripted review gate. When approval comes after CI, a same-repository GitHub approval triggers another evaluation. Dismissing a review also triggers a recheck. Events created with GITHUB_TOKEN can be suppressed, so reapply the label if an evaluation is missing.
4. The trusted dev script checks the [review route](agent-build.md#advisory-review-routing) after CI. Routine changes can proceed with green gates. Protected changes require Pat to merge manually even with `infra-reviewed`. Other application changes require a formal GitHub approval on the exact head from the dedicated reviewer App or a different GitHub user with current write access. A new head needs a fresh approval. Shared author credentials, comments and labels cannot supply approval. Resolve outstanding change requests with a later approval from that reviewer or a dismissal. Drafts, self-heal and local experiments stay on hold.

**Solo reviewer setup.** Leave the repository Actions variable `DEV_REVIEWER_BOT` unset until a dedicated GitHub App is ready. Install it only on this repo with contents read and pull requests write. Keep the private key and installation tokens in the isolated reviewer service, inaccessible to builders and PR workflows. Never use a shared builder App. The service must independently fetch the diff, verify a separate reviewer session and submit a GitHub PR review with `event=APPROVE` and the reviewed full `commit_id`. It must refuse a caller-supplied verdict. GitHub authenticates the App account. The gate cannot inspect who operated it.

Pat verifies the App and sets the variable to the bot user ID and exact login, for example `123456:solo-review[bot]`. Read these from GitHub's user record for the verified bot login. App and installation IDs are different. This public identifier grants no credentials. Test a harmless application PR with approval after CI, then push a new commit before enabling the label and confirm the old approval is rejected. Remove the variable to disable the App path and cancel any in-flight merge jobs. This workflow does not launch a reviewer or provision an App.

`pr-guard` (`.github/workflows/pr-guard.yml`) fails the PR when an older frozen engine file changes (other than an additive `does not support` throw, or the one-way PAT-118 PNG import retarget from the live `../image/png-data-uri.js` to `./png-v1-4-0.js`) or an existing golden or fixture is modified, deleted, or renamed. New goldens and new engine files are fine. A lockfile, `Dockerfile`, `fly.toml`, `.github/workflows/**`, or `reference/**` change does not fail the check; it warns, and auto-merge refuses the PR until someone adds `infra-reviewed`. Dependabot's own lockfile-only PRs are exempt so they keep merging themselves. Only Pat or a PM adds `infra-reviewed`. Agents do not.

Create the two labels if they are missing: *Settings → Labels → New label*, names `automerge` and `infra-reviewed`.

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
   - Turn on Dependabot alerts ✓ and Dependabot security updates ✓ (available on this public repo).
   - Version updates come from `.github/dependabot.yml` (weekly, grouped, into `dev`, majors excluded). Green ones merge themselves; see *Dependabot* below.
   - The GitGuardian app already scans PRs for secrets.
5. **Old PRs:** retarget [#8](https://github.com/goodeats/canvas-sketch-vibe/pull/8) to `dev`, or close it.
6. **When hosting lands:** add the repository secret `FLY_API_TOKEN` (*Settings → Secrets and variables → Actions*). See [`plans/deployment.md`](plans/deployment.md).

### Your habits (what a paid plan would enforce)

- **Merge only when green.** The merge button stays clickable on red, so treat a red or pending check as "not mergeable".
- **Pick the merge method by base:** use **Create a merge commit** into `main`. Into `dev`, squash.
- **Never push to `dev` or `main` from your machine.** Optionally install a local guard once per clone. It only blocks your own pushes; merges through GitHub are unaffected:
  ```bash
  printf '#!/bin/sh\nwhile read -r _ _ ref _; do case "$ref" in refs/heads/main|refs/heads/dev) echo "push to ${ref#refs/heads/} through a PR"; exit 1;; esac; done\n' > .git/hooks/pre-push && chmod +x .git/hooks/pre-push
  ```
- **Before deleting a branch by hand,** run `gh pr list --base <branch>`.

### Parked: rulesets and native auto-merge

`.github/rulesets/dev.json` and `main.json` are kept, ready to import. They make the habits above hard rules:
- Required checks block the merge button: `verify + build`, `branch flow`, `pr-guard`, and `GitGuardian Security Checks` (GitGuardian app id `46505`, from the check on PR 79).
- No deletion or force push on `dev`/`main`.
- Squash only into `dev`. Merge commits only into `main`.

The repo is public (as of the Nov 2026 readiness work), so the old Free-private `403` on rulesets no longer applies. Importing the rulesets and turning on native auto-merge is still a separate follow-up; do not invent a second bot to imitate a ruleset. `allow_auto_merge` stays false until someone turns it on in settings. The `automerge` label workflow above is the substitute that works today.

To un-park:
1. *Settings → General → Pull Requests*: Allow auto-merge on. Keep allow merge commits on (main releases) and allow squash merging on. Leave rebase off.
2. Import both files: *Settings → Rules → Rulesets → New ruleset → Import a ruleset*, or `gh api -X POST repos/goodeats/canvas-sketch-vibe/rulesets --input .github/rulesets/<file>.json`. If GitGuardian's check does not bind, pick `GitGuardian Security Checks` in the ruleset UI.
3. Optionally add environments `staging`/`production` and a `required_deployments: ["staging"]` rule on `main`.
4. Check by opening a throwaway PR from a feature branch into `main`. `branch flow` fails, and the merge button is blocked.
