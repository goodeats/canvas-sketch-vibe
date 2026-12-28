---
name: post-merge-cleanup
description: >-
  Switch to dev and delete a merged feature branch after a GitHub PR merge. Use when the user
  says post-merge cleanup, delete feature branch, switch to dev/main after merge, or branch is merged.
---

# Post-Merge Cleanup

Run after a PR is **merged on GitHub** and the user wants a clean local `dev` without the feature branch.

**Integration branch:** `dev`. Feature PRs merge into `dev`; `main` only takes release PRs from `dev` ([`docs/shipping.md`](../../../docs/shipping.md)).

## Checklist

1. **Confirm merge** — prefer `gh` over `git branch --merged` (squash merges may not show as merged locally).

   ```bash
   gh pr view <number-or-branch> --json state,mergedAt,headRefName
   # or
   gh pr list --head <branch> --state merged
   ```

2. **Working tree** — if dirty, stop and ask (stash/commit/discard). Do not switch branches with uncommitted work unless the user approves.

3. **Worktrees** — if the branch is checked out elsewhere:

   ```bash
   git worktree list
   ```

   Remove or switch those worktrees before deleting the branch.

4. **Update dev**

   ```bash
   git checkout dev
   git pull origin dev
   ```

5. **Delete local feature branch**

   ```bash
   git branch -d <branch>
   ```

   Use `-D` only when `gh` confirms the PR is merged but `-d` refuses (common after squash merge).

6. **Prune stale remote refs**

   ```bash
   git fetch --prune
   ```

7. **Optional — delete remote branch** if it still exists after merge. Both dev and Dependabot automerge attempt to delete the same-repository remote head after a successful squash merge. Local branches still need cleanup. Before manual remote deletion, first make sure no open PR targets it (deleting a PR's base branch **closes** that PR):

   ```bash
   gh pr list --base <branch> --state open   # must be empty
   git push origin --delete <branch>
   ```

   Skip if GitHub already removed it, the user did not ask, or the list above is not empty (retarget those PRs to `dev` first).

8. **Report** — branch deleted, current branch, latest commit on `dev`, any worktrees still using the old branch.

## Protected branches (never delete)

- `main`
- `dev`
- `patndev`
- Any branch the user names as protected

## Single-branch example

PR #2 merged into `dev`, currently on `cursor/5fe4f32d`:

```bash
git checkout dev
git pull origin dev
git branch -d cursor/5fe4f32d
git fetch --prune
```

## Safety

- Never force-push `main` or `dev`.
- Never run `git reset --hard` without explicit user approval.
- Prefer `-d` over `-D`; use `-D` only with merge confirmation.
- Do not delete branches that have open PRs or unpushed commits the user may still want.

## Related community patterns

Broader multi-branch hygiene (rebase stragglers, bulk cleanup): git-workflow, `/clean-up`, git-clean-gone. This skill is intentionally minimal — one merged PR, one branch.
