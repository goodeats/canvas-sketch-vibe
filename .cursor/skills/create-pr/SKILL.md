---
name: create-pr
description: >-
  Open a well-scoped GitHub pull request for canvas-sketch-vibe from the current branch.
  Use when the user asks to create a PR, open a pull request, or ship a feature branch.
---

# Create Pull Request

**Base:** always `dev` ([`docs/shipping.md`](../../../docs/shipping.md)). Never another feature branch: a stacked PR is closed when its base branch is deleted. `main` only takes release PRs from `dev` (title `Release: …`, merge commit). The `branch flow` check fails any other base/head pair.

## Before writing the PR

Run in parallel:

```bash
git status
git branch -vv
git fetch origin dev
git log origin/dev..HEAD --oneline
git diff origin/dev...HEAD --stat
```

Read **every** commit in `origin/dev..HEAD`, not only the latest. The summary must cover the full branch delta.

Skim the diff for:
- User-facing behavior (routes, inspector panels, preview/export)
- Shared model changes (`shared/sketch/`, `shared/templates/`)
- Tests added or updated
- **Skills & docs check:** if the change introduces or changes a pattern, route, or architecture choice, add or update the matching `.cursor/skills/` skill and/or `docs/` / `docs/web/` page in this PR (same change if small; note in the test plan if deferred). In the PR body, briefly say whether a skill/doc was added, updated, or why none was needed (e.g. pure bugfix / chore).

Do **not** commit secrets (`.env`, `.env.*` except tracked `.env.example`, `*.pem`, `*.key`). Stop if the working tree has unrelated changes — commit or stash first.

## Title

One line, imperative, reflects the **main outcome** (not every file touched).

Good: `Wire sketch template selection into preview and export`
Avoid: `Update files` or a laundry list of paths.

## Body template

`.github/pull_request_template.md` holds the shared shape, and GitHub fills it in for PRs opened in the UI. `gh pr create` does not apply it, so paste the same sections:

```markdown
## What this does

[Use short bullets, one point each. Keep risks, decisions and test gaps visible. Put optional technical notes last in a collapsed <details> block with <summary>Agent details</summary>.]

## Merge requirements

- **Required labels** — List approval labels (including infra-reviewed when applicable), why, and which are present or missing. Say none if verified.
- **Automerge** — State whether enabled, held or planned and why. Name the automerge opt-in label, checks and blockers. Verify live labels before claiming approval or activation.

## Review needed

[Remove for routine changes. Otherwise name who must decide, the triggering file or unresolved choice, impact, checks and gaps, and the precise action. For infrastructure ask Pat to add `infra-reviewed` only after reviewing the diff.]

## Why

[The problem or motivation.]

## Linear

Linear: [PAT-xxx](https://linear.app/patndev/issue/PAT-xxx)

Fixes PAT-xxx

Closes #<github-issue>

## Skills & docs

[Added/updated: path(s) — or "none needed: <one-line why>"]

## How it was tested

- [ ] `npm run verify` (CI runs it too; the PR can't merge red)
- [ ] [Route or flow to click through]
- [ ] [Preview/export or API check if relevant]
```

`Fixes PAT-xxx` is the line Linear's GitHub integration reads. Verify the resulting Linear status after merge. For partial work use Refs and keep both issues open. Omit it only when the PR has no Linear issue. Keep the id exact (`Fixes PAT-128`).

When a GitHub issue exists for the same work, also include `Closes #<github-issue>` (for example `Closes #84`). `dev` is the default branch, so GitHub auto-closes that issue on merge. The `close-linked-issue` workflow is the backup when a PR only has `Source issue: #N` or a `PAT-XXX` title match. Omit `Closes #…` when there is no GitHub issue.

Keep file paths and inline code exactly as written. Do not cut a sentence at a period inside a path like `scripts/agent-loop.ts`.

## Auto-merge into dev

Routine PRs into `dev` opt in. They are not hand-merged. The `automerge` label wakes `.github/workflows/dev-automerge.yml` via same-repo `pull_request` (GitHub blocks `pull_request_target` on public repos by default). A separate GitHub approving review is not required once the four CI gates are green.

```bash
GH_TOKEN="$GITHUB_MERGE_TOKEN" gh pr edit <n> --add-label automerge
```

Do not opt in when the diff touches a lockfile, `Dockerfile`, `fly.toml`, `.github/workflows/`, or `reference/` unless Pat has already added `infra-reviewed`. Do not add `infra-reviewed` yourself. Never opt in for a PR into `main` (release PRs stay a merge commit, Pat-only). Details: [`docs/shipping.md`](../../../docs/shipping.md).

The labeled `agent-build` loop (OpenCode / DeepSeek) merges latest `origin/dev` into the PR branch **before** it adds `automerge`; a conflict skips the label and comments on the PR instead. Runbook: [`docs/agent-build.md`](../../../docs/agent-build.md).

Tailor test plan to the diff. Drop bullets that do not apply. Add e2e only when the branch touched Playwright specs or fragile UI chrome.

## Ship

Push if the branch is not on origin:

```bash
git push -u origin HEAD
```

Create:

```bash
gh pr create --base dev --title "..." --body "$(cat <<'EOF'
## What this does

...

## Merge requirements

- **Required labels** — List approval labels (including infra-reviewed when applicable), why, and which are present or missing. Say none if verified.
- **Automerge** — State whether enabled, held or planned and why. Name the automerge opt-in label, checks and blockers. Verify live labels before claiming approval or activation.

## Review needed

[Remove for routine changes. Otherwise name who must decide, the triggering file or unresolved choice, impact, checks and gaps, and the precise action. For infrastructure ask Pat to add `infra-reviewed` only after reviewing the diff.]

## Why

...

## Linear

Linear: [PAT-xxx](https://linear.app/patndev/issue/PAT-xxx)

Fixes PAT-xxx

Closes #<github-issue>

## Skills & docs

...

## How it was tested

- [ ] `npm run verify`
- [ ] ...

EOF
)"
```

Return the PR URL to the user.

## canvas-sketch-vibe quick checks

| Area touched | Consider in test plan |
|--------------|----------------------|
| `shared/sketch/` or schemas | `npm run typecheck`; load a sketch JSON |
| Preview / `triangleScene` | Focus + Board preview, export if changed |
| New route (`/…`) | Navigate path route, sidebar + form |
| `server/` or `src/features/sketches/api/` | API call with dev server running |
| Templates / `shared/templates/` | `/templates` example + sketch inspector pick |

## Scope discipline

- One coherent feature per PR when possible. If the branch mixes unrelated work, suggest splitting (see split-to-prs skill) before opening.
- Summary explains **why** the change exists, not a file list.
- Do not push or merge unless the user asked.

## Related

- Merged PR hygiene: [post-merge-cleanup](../post-merge-cleanup/SKILL.md)
- Repo orientation: [canvas-sketch-vibe](../canvas-sketch-vibe/SKILL.md)
