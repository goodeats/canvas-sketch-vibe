#!/usr/bin/env bash
# Squash-merge one opted-in PR into dev, or explain why it stays.
# Called by .github/workflows/dev-automerge.yml from the default branch. It never
# checks out the PR. Production (base main) is never merged here.
#
#   GH_REPO=owner/name PR_NUMBER=44 HEAD_SHA=<sha> [DRY_RUN=1] scripts/dev-automerge.sh
#
# Eligible: label `automerge`, base dev, head in this repo, head still HEAD_SHA,
# trusted pr-guard merge-gate (frozen engines, goldens, infra without
# `infra-reviewed`), the four named gates in success (not this job, and not a
# skipped or neutral result), last staging deploy not red.

set -euo pipefail

: "${GH_REPO:?}" "${PR_NUMBER:?}" "${HEAD_SHA:?}"
DRY_RUN="${DRY_RUN:-}"
here="$(cd "$(dirname "$0")" && pwd)"

skip() {
  echo "::notice::PR #${PR_NUMBER} not auto-merged: $1"
  exit 0
}

pr="$(gh api "repos/${GH_REPO}/pulls/${PR_NUMBER}")"
field() { jq -r "$1" <<<"$pr"; }

[ "$(field .state)" = open ] || skip "not open"
[ "$(field .base.ref)" = dev ] || skip "base is $(field .base.ref), not dev"
[ "$(field .head.repo.full_name)" = "$GH_REPO" ] || skip "head is not in this repository"
[ "$(field .head.sha)" = "$HEAD_SHA" ] || skip "head moved; the next run decides"

has_label() { jq -e --arg name "$1" '.labels[].name | select(. == $name)' <<<"$pr" >/dev/null; }
has_label automerge || skip "no automerge label"

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
raw='Accept: application/vnd.github.raw+json'
gh api -H "$raw" "repos/${GH_REPO}/contents/packages/triangle-core/src/version.ts?ref=${HEAD_SHA}" >"$work/version.ts"
gh api --paginate "repos/${GH_REPO}/pulls/${PR_NUMBER}/files?per_page=100" --slurp >"$work/pages.json"
jq '[.[][]] | map({filename, status, previous_filename, patch})' "$work/pages.json" >"$work/files.json"

labels="$(jq -r '[.labels[].name] | join(",")' <<<"$pr")"
author="$(field .user.login)"
set +e
node "$here/pr-guard.mjs" --files-json "$work/files.json" --mode merge-gate \
  --labels "$labels" --author "$author" --version-file "$work/version.ts"
guard_rc=$?
set -e
[ "$guard_rc" -eq 0 ] || skip "pr-guard blocked it (frozen engine, golden/fixture, or infra without infra-reviewed)"

last_deploy="$(gh run list --workflow deploy.yml --branch dev --limit 1 --json conclusion --jq '.[0].conclusion // ""')"
[ "$last_deploy" != failure ] || skip "the last staging deploy failed; fix dev first"

# Wait on the four gates only. `gh pr checks --watch` also waits for this job.
deadline=$(( $(date +%s) + 600 ))
while true; do
  checks_json="$(gh pr checks "$PR_NUMBER" --json name,state,bucket 2>/dev/null || true)"
  if [ -z "$checks_json" ]; then
    status=wait
    detail="checks unavailable"
  else
    line="$(printf '%s' "$checks_json" | node "$here/required-checks.mjs")"
    status="${line%%$'\t'*}"
    detail="${line#*$'\t'}"
    if [ "$status" = "$detail" ]; then
      detail=""
    fi
  fi
  if [ "$status" = pass ]; then
    break
  fi
  if [ "$status" = blocked ]; then
    skip "required checks not passed: ${detail}"
  fi
  if [ -n "$DRY_RUN" ]; then
    skip "required checks not passed yet: ${detail}"
  fi
  now=$(date +%s)
  if (( now >= deadline )); then
    skip "required checks not passed within 600s: ${detail}"
  fi
  sleep 10
done

if [ -n "$DRY_RUN" ]; then
  echo "DRY RUN: PR #${PR_NUMBER} would be squash-merged into dev and staging deployed"
  exit 0
fi

gh pr merge "$PR_NUMBER" --squash --match-head-commit "$HEAD_SHA"
# A merge made with GITHUB_TOKEN does not start the push-based Deploy workflow.
gh workflow run deploy.yml --ref dev
echo "Merged PR #${PR_NUMBER} and started the staging deploy"
