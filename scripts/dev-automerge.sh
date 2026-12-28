#!/usr/bin/env bash
# Squash-merge one opted-in PR into dev, or explain why it stays.
# Called by .github/workflows/dev-automerge.yml from the default branch. It never
# checks out the PR. Production (base main) is never merged here.
#
#   GH_REPO=owner/name PR_NUMBER=44 HEAD_SHA=<sha> [DRY_RUN=1] scripts/dev-automerge.sh
#   HEAD_SHA is required. PR_NUMBER may be empty; the commit's open PR into dev is used.
#
# Eligible: label `automerge`, base dev, head in this repo, head still HEAD_SHA,
# non-draft, not self-heal/local-experiment, trusted pr-guard merge-gate
# (frozen engines, goldens, infra without `infra-reviewed`), the four named
# gates in success (not this job, and not a skipped or neutral result), last
# staging deploy not red. No GitHub approving review is required.
#
# Gates are read from the REST check-runs and combined-status endpoints. `gh pr checks`
# is not used: it queries GraphQL statusCheckRollup, which this workflow's
# GITHUB_TOKEN cannot read. An empty result used to exit 0. Unreadable checks now
# retry (CHECK_READ_DELAYS, default "0 30 90") and then fail the job.

set -euo pipefail

: "${GH_REPO:?}" "${HEAD_SHA:?}"
PR_NUMBER="${PR_NUMBER:-}"
DRY_RUN="${DRY_RUN:-}"
CHECK_READ_DELAYS="${CHECK_READ_DELAYS:-0 30 90}"
here="$(cd "$(dirname "$0")" && pwd)"

skip() {
  echo "::notice::PR #${PR_NUMBER} not auto-merged: $1"
  exit 0
}

if [ -z "$PR_NUMBER" ]; then
  found="$(gh api "repos/${GH_REPO}/commits/${HEAD_SHA}/pulls" \
    --jq '[.[] | select(.state == "open" and .base.ref == "dev") | .number]')"
  count="$(jq 'length' <<<"$found")"
  if [ "$count" -eq 0 ]; then
    echo "::notice::commit ${HEAD_SHA} has no open pull request into dev; nothing to merge"
    exit 0
  fi
  if [ "$count" -gt 1 ]; then
    echo "::error::commit ${HEAD_SHA} is in ${count} open pull requests into dev; refusing to guess"
    exit 1
  fi
  PR_NUMBER="$(jq -r '.[0]' <<<"$found")"
fi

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
last_deploy="$(gh run list --workflow deploy.yml --branch dev --limit 1 --json conclusion --jq '.[0].conclusion // ""')"
[ "$last_deploy" != failure ] || skip "the last staging deploy failed; fix dev first"

# One successful read of both REST payloads. Prints the classifier line. set -e is
# off for the caller (`if ! line=$(...)`), so every failure returns 1 explicitly.
read_checks() {
  local attempt=0 delay body page combined total count line err
  err="$(mktemp)"
  for delay in $CHECK_READ_DELAYS; do
    attempt=$((attempt + 1))
    if [ "$delay" -gt 0 ]; then
      sleep "$delay"
    fi
    page=1
    combined='[]'
    total=0
    local failed=0
    while [ "$page" -le 10 ]; do
      if ! body="$(gh api "repos/${GH_REPO}/commits/${HEAD_SHA}/check-runs?per_page=100&page=${page}" 2>"$err")"; then
        echo "::warning::check-runs read failed (attempt ${attempt}): $(tr '\n' ' ' <"$err")" >&2
        failed=1
        break
      fi
      if ! printf '%s' "$body" | jq -e 'type == "object" and (.check_runs | type == "array") and (.total_count | type == "number")' >/dev/null; then
        echo "::warning::check-runs response was not a check run list (attempt ${attempt})" >&2
        failed=1
        break
      fi
      total="$(printf '%s' "$body" | jq '.total_count')"
      combined="$(jq -s '.[0] + .[1].check_runs' <(printf '%s' "$combined") <(printf '%s' "$body"))" || {
        echo "::warning::could not merge check-runs pages (attempt ${attempt})" >&2
        failed=1
        break
      }
      count="$(printf '%s' "$combined" | jq 'length')"
      if [ "$count" -ge "$total" ]; then
        break
      fi
      page=$((page + 1))
    done
    if [ "$failed" -ne 0 ]; then
      continue
    fi
    if [ "$count" -lt "$total" ]; then
      echo "::warning::check-runs list was incomplete (${count} of ${total}) (attempt ${attempt})" >&2
      continue
    fi
    if ! body="$(gh api "repos/${GH_REPO}/commits/${HEAD_SHA}/status" 2>"$err")"; then
      echo "::warning::commit status read failed (attempt ${attempt}): $(tr '\n' ' ' <"$err")" >&2
      continue
    fi
    if ! printf '%s' "$body" | jq -e 'type == "object" and (.statuses | type == "array")' >/dev/null; then
      echo "::warning::commit status response was not a status list (attempt ${attempt})" >&2
      continue
    fi
    if ! jq -n --argjson runs "$combined" --argjson total "$total" '{total_count: $total, check_runs: $runs}' >"$work/check-runs.json"; then
      echo "::warning::could not write check-runs payload (attempt ${attempt})" >&2
      continue
    fi
    printf '%s' "$body" >"$work/status.json"
    if ! line="$(node --experimental-strip-types "$here/required-checks.ts" --check-runs "$work/check-runs.json" --status "$work/status.json" 2>"$err")"; then
      echo "::warning::could not classify checks (attempt ${attempt}): $(tr '\n' ' ' <"$err")" >&2
      continue
    fi
    printf '%s' "$line"
    rm -f "$err"
    return 0
  done
  rm -f "$err"
  return 1
}

if ! line="$(read_checks)"; then
  echo "::error::Could not read checks for ${HEAD_SHA} after retries. Refusing to exit 0 without merging. The job token needs checks: read and statuses: read."
  exit 1
fi
status="${line%%$'\t'*}"
detail="${line#*$'\t'}"
if [ "$status" = "$detail" ]; then
  detail=""
fi
if [ "$status" = wait ]; then
  echo "::notice::PR #${PR_NUMBER} not auto-merged yet: ${detail}. Another run starts when a required check completes."
  exit 0
fi
if [ "$status" = blocked ]; then
  skip "required checks not passed: ${detail}"
fi
if [ "$status" != pass ]; then
  echo "::error::unexpected check result '${status}' for ${HEAD_SHA}"
  exit 1
fi

raw='Accept: application/vnd.github.raw+json'
gh api -H "$raw" "repos/${GH_REPO}/contents/packages/triangle-core/src/version.ts?ref=${HEAD_SHA}" >"$work/version.ts"
gh api --paginate "repos/${GH_REPO}/pulls/${PR_NUMBER}/files?per_page=100" --slurp >"$work/pages.json"
jq '[.[][]] | map({filename, status, previous_filename, patch})' "$work/pages.json" >"$work/files.json"

# A check read may have retried for minutes. Reject any intervening head, base or label change.
gh api "repos/${GH_REPO}/pulls/${PR_NUMBER}" >"$work/pr.json"
snapshot='. | [.state,.base.ref,.base.sha,.head.sha,.head.repo.full_name,.labels,.draft,.changed_files]'
[ "$(jq -c "$snapshot" "$work/pr.json")" = "$(field "$snapshot" | jq -c .)" ] || skip "PR changed during checks"
labels="$(jq -r '[.labels[].name | select(contains(",") | not)] | join(",")' <<<"$pr")"
author="$(field .user.login)"
set +e
# No npm ci in this workflow; Node strip-types runs the TypeScript gate.
node --experimental-strip-types "$here/pr-guard.ts" --files-json "$work/files.json" --mode merge-gate \
  --review-pr "$work/pr.json" --labels "$labels" --author "$author" --version-file "$work/version.ts"
guard_rc=$?
set -e
[ "$guard_rc" -eq 0 ] || skip "pr-guard blocked it (see guard output above)"

if [ -n "$DRY_RUN" ]; then
  echo "DRY RUN: PR #${PR_NUMBER} would be squash-merged into dev and staging deployed"
  exit 0
fi

gh pr merge "$PR_NUMBER" --squash --match-head-commit "$HEAD_SHA"
printf "%s" "$pr" | node --experimental-strip-types "$here/delete-merged-head.ts" || echo "::warning::PR #${PR_NUMBER} merged but head branch cleanup failed"
# A merge made with GITHUB_TOKEN does not start the push-based Deploy workflow.
gh workflow run deploy.yml --ref dev
# GITHUB_TOKEN squash merges do not emit pull_request: closed, so close-linked-issue.yml
# never runs. Invoke the same helper directly (failures are warnings only — merge already happened).
if ! PR_NUMBER="$PR_NUMBER" PR_MERGED=true node --experimental-strip-types "$here/close-linked-issue.ts"; then
  echo "::warning::PR #${PR_NUMBER} merged but closing linked issues failed (see log above)"
fi
echo "Merged PR #${PR_NUMBER} and started the staging deploy"
