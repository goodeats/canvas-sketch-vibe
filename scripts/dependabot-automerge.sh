#!/usr/bin/env bash
# Merge one green Dependabot PR into dev, or explain why it stays for the owner.
# Called by .github/workflows/dependabot-automerge.yml; run it locally with DRY_RUN=1 to see a decision.
#
#   GH_REPO=owner/name PR_NUMBER=44 HEAD_SHA=<tested sha> [DRY_RUN=1] scripts/dependabot-automerge.sh
#
# Eligible: opened by Dependabot into dev, every commit signed and by Dependabot, only the root
# package.json / package-lock.json changed, no breaking version bump (classify-lockfile-update.ts),
# every check green, and the last staging deploy not red. Everything else exits 0 with a notice;
# only a real failure (API error, failed merge) exits non-zero.

set -euo pipefail

: "${GH_REPO:?}" "${PR_NUMBER:?}" "${HEAD_SHA:?}"
DRY_RUN="${DRY_RUN:-}"
here="$(cd "$(dirname "$0")" && pwd)"

skip() {
  echo "::notice::PR #${PR_NUMBER} left for the owner: $1"
  exit 0
}

pr="$(gh api "repos/${GH_REPO}/pulls/${PR_NUMBER}")"
field() { jq -r "$1" <<<"$pr"; }

[ "$(field .state)" = open ] || skip "not open"
[ "$(field .user.login)" = 'dependabot[bot]' ] || skip "not opened by Dependabot"
[ "$(field .base.ref)" = dev ] || skip "base is $(field .base.ref), not dev"
[ "$(field .head.repo.full_name)" = "$GH_REPO" ] || skip "head is not in this repository"
[ "$(field .head.sha)" = "$HEAD_SHA" ] || skip "head moved since CI ran; the next CI run decides"

bad_commits="$(gh api --paginate "repos/${GH_REPO}/pulls/${PR_NUMBER}/commits" \
  --jq '.[] | select(.author.login != "dependabot[bot]" or .commit.verification.verified != true) | .sha')"
[ -z "$bad_commits" ] || skip "has commits that are not signed Dependabot commits"

files="$(gh api --paginate "repos/${GH_REPO}/pulls/${PR_NUMBER}/files" --jq '.[].filename' | sort)"
[ "$files" = "$(printf 'package-lock.json\npackage.json')" ] || [ "$files" = package-lock.json ] \
  || skip "changes more than the root package.json and package-lock.json"

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
raw='Accept: application/vnd.github.raw+json'
gh api -H "$raw" "repos/${GH_REPO}/contents/package-lock.json?ref=$(field .base.sha)" >"$work/base.json"
gh api -H "$raw" "repos/${GH_REPO}/contents/package-lock.json?ref=${HEAD_SHA}" >"$work/head.json"
# setup-node only (no npm ci); Node strip-types runs the TypeScript classifier.
if ! node --experimental-strip-types "$here/classify-lockfile-update.ts" "$work/base.json" "$work/head.json" | tee "$work/classify.txt"; then
  skip "breaking version bump, review it and the changelog"
fi

last_deploy="$(gh run list --workflow deploy.yml --branch dev --limit 1 --json conclusion --jq '.[0].conclusion // ""')"
[ "$last_deploy" != failure ] || skip "the last staging deploy failed; fix dev first"

if [ -n "$DRY_RUN" ]; then
  gh pr checks "$PR_NUMBER" || true
else
  timeout 600 gh pr checks "$PR_NUMBER" --watch --interval 10 >/dev/null || true
fi
not_green="$(gh pr checks "$PR_NUMBER" --json name,bucket --jq '[.[] | select(.bucket != "pass") | .name] | join(", ")')"
[ -z "$not_green" ] || skip "checks not green: ${not_green}"

if [ -n "$DRY_RUN" ]; then
  echo "DRY RUN: PR #${PR_NUMBER} would be squash-merged into dev and staging deployed"
  exit 0
fi

gh pr merge "$PR_NUMBER" --squash --match-head-commit "$HEAD_SHA"
# A merge made with GITHUB_TOKEN doesn't trigger the push-based Deploy workflow, so start it directly.
gh workflow run deploy.yml --ref dev
echo "Merged PR #${PR_NUMBER} and started the staging deploy"
