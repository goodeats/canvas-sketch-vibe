# Shipping: branches, PRs, checks

```text
feature branch ──PR (CI green)──► dev ──PR "Release" (CI green)──► main
                                   │                                 │
                                   └─ deploys to staging             └─ deploys to production
```

Deploys arrive with the hosting slice ([`plans/deployment.md`](plans/deployment.md)); the branch flow and checks below apply now.

## Rules

| Rule | Why | Enforced by |
| ---- | --- | ----------- |
| Every PR targets `dev` | A PR based on another feature branch is **closed** when that branch is deleted after its own merge (this closed [#15](https://github.com/goodeats/canvas-sketch-vibe/pull/15)) | `branch flow` check (`.github/workflows/branch-flow.yml`) |
| `main` only takes PRs from `dev` | Production is always a commit that was on staging first | `branch flow` check + `main` ruleset |
| `verify + build` must pass to merge | Tests are the gate, not a habit | `.github/workflows/ci.yml` + both rulesets |
| No direct pushes, force pushes, or deletes on `dev`/`main` | History and deploys stay reproducible; `dev` survives "delete head branch" after a release | Rulesets (`deletion`, `non_fast_forward`, `pull_request`) |
| Release PRs (`dev` → `main`) use **merge commits** | Squashing would give `main` commits that `dev` doesn't have, and the next release would conflict | `main` ruleset (`allowed_merge_methods: merge`) |

## Day to day

1. `git switch dev && git pull`, then branch: `git switch -c <prefix>/<topic>`.
2. Commit in logical steps; `npm run verify` before pushing.
3. Open the PR **into `dev`**. Merge when CI is green (squash or merge commit both fine).
4. Release: open a PR `dev` → `main` titled `Release: <what changed>`, wait for CI, **Create a merge commit**.
5. Something broke in production: fix on a branch from `dev`, PR into `dev`, then release. There is no direct-to-`main` path.

**Work that depends on an unmerged PR:** don't stack. Either put both changes in one PR as separate commits, or wait until the first merges into `dev` and branch from the new `dev`. Independent PRs should touch different lines so they merge in any order.

**Deleting branches:** never delete `dev` or `main`. Before deleting any branch, check nothing targets it: `gh pr list --base <branch>` must be empty.

## GitHub settings to apply (owner, in this order)

1. **Unlock rulesets.** This repo is private on GitHub Free, and the API answers `403: Upgrade to GitHub Pro or make this repository public` for rulesets and branch protection. Nothing above is enforced until you pick one:
   - **GitHub Pro** ($4/month, keeps the repo private), or
   - **make the repo public** (free rulesets and secret scanning; `.env` and `data/` are git-ignored, but review history for anything private first).
2. **Default branch → `dev`:** *Settings → General → Default branch*. New PRs, Dependabot, and Cursor cloud agents then start from `dev` without being told.
3. **Import the rulesets:** *Settings → Rules → Rulesets → New ruleset → Import a ruleset*, pick `.github/rulesets/dev.json`, save; repeat with `.github/rulesets/main.json`. Or from a terminal with your own `gh` login:
   ```bash
   gh api -X POST repos/goodeats/canvas-sketch-vibe/rulesets --input .github/rulesets/dev.json
   gh api -X POST repos/goodeats/canvas-sketch-vibe/rulesets --input .github/rulesets/main.json
   ```
4. **Pull request settings** (*Settings → General → Pull Requests*): allow merge commits ✓, allow squash merging ✓, allow rebase merging ✗, always suggest updating pull request branches ✓, allow auto-merge ✓ (merge-when-green), automatically delete head branches ✓. Turn auto-delete on **only after step 3**: without the `deletion` rule it would delete `dev` when a release PR merges.
5. **Actions** (*Settings → Actions → General*): workflow permissions = *Read repository contents*; untick *Allow GitHub Actions to create and approve pull requests*.
6. **Security** (*Settings → Code security*): Dependabot alerts ✓ and Dependabot security updates ✓. Version updates come from `.github/dependabot.yml` (weekly, grouped, into `dev`, majors excluded). On a public repo also enable secret scanning push protection.
7. **Old PRs:** retarget [#8](https://github.com/goodeats/canvas-sketch-vibe/pull/8) to `dev` (or close it).
8. **When hosting lands:** environments `staging` (deployment branches: `dev`) and `production` (deployment branches: `main`), each with its deploy secret; then add `{ "type": "required_deployments", "parameters": { "required_deployment_environments": ["staging"] } }` to the `main` ruleset so a release can't merge unless staging deployed.

Check after step 3: open a throwaway PR from a branch into `main`. `branch flow` fails and the merge button is blocked.
