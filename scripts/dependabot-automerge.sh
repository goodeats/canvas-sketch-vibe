#!/usr/bin/env bash
# Merge one green Dependabot PR into dev, or explain why it stays for the owner.
# Called by .github/workflows/dependabot-automerge.yml; run it locally with DRY_RUN=1 to see a decision.
#
#   GH_REPO=owner/name PR_NUMBER=44 HEAD_SHA=<tested sha> [DRY_RUN=1] scripts/dependabot-automerge.sh
#
# Eligible: opened by Dependabot into dev, every commit signed and by Dependabot, only allowed
# package.json / package-lock.json files changed, every required check green (REST, same four
# gates as dev-automerge), and the last staging deploy not red. Patch/minor lockfile bumps merge
# with zero LLM calls. Breaking bumps get a fail-closed DeepSeek second opinion
# (scripts/review-dependabot-bump.ts) only after those deterministic gates pass. Everything else
# exits 0 with a notice; only a real failure (API error, failed merge, unreadable checks) exits
# non-zero.

set -euo pipefail

: "${GH_REPO:?}" "${PR_NUMBER:?}" "${HEAD_SHA:?}"
DRY_RUN="${DRY_RUN:-}"
CHECK_READ_DELAYS="${CHECK_READ_DELAYS:-0 30 90}"
here="$(cd "$(dirname "$0")" && pwd)"
repo_root="$(cd "$here/.." && pwd)"

skip() {
  echo "::notice::PR #${PR_NUMBER} left for the owner: $1"
  exit 0
}

is_allowed_dependabot_path() {
  local file="$1"
  case "$file" in
    package-lock.json|package.json) return 0 ;;
  esac
  [[ "$file" =~ ^packages/[^/]+/package\.json$ ]]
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

mapfile -t changed_files < <(gh api --paginate "repos/${GH_REPO}/pulls/${PR_NUMBER}/files" --jq '.[].filename' | sort -u)
[ "${#changed_files[@]}" -gt 0 ] || skip "no files changed"
for file in "${changed_files[@]}"; do
  is_allowed_dependabot_path "$file" || skip "changes disallowed file: ${file}"
done

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
raw='Accept: application/vnd.github.raw+json'
gh api -H "$raw" "repos/${GH_REPO}/contents/package-lock.json?ref=$(field .base.sha)" >"$work/base.json"
gh api -H "$raw" "repos/${GH_REPO}/contents/package-lock.json?ref=${HEAD_SHA}" >"$work/head.json"

# setup-node only (no npm ci); Node strip-types runs the TypeScript classifier.
need_review=0
set +e
node --experimental-strip-types "$here/classify-lockfile-update.ts" \
  "$work/base.json" "$work/head.json" --json-out "$work/classify.json" | tee "$work/classify.txt"
classify_rc=$?
set -e
if [ "$classify_rc" -eq 0 ]; then
  need_review=0
elif [ "$classify_rc" -eq 1 ] && [ -f "$work/classify.json" ]; then
  breaking_count="$(jq '.breaking | length' "$work/classify.json")"
  change_count="$(jq '.changes | length' "$work/classify.json")"
  if [ "$change_count" -gt 0 ] && [ "$breaking_count" -gt 0 ]; then
    need_review=1
  else
    skip "no safe version changes to merge"
  fi
else
  skip "breaking version bump, review it and the changelog"
fi

last_deploy="$(gh run list --workflow deploy.yml --branch dev --limit 1 --json conclusion --jq '.[0].conclusion // ""')"
[ "$last_deploy" != failure ] || skip "the last staging deploy failed; fix dev first"

# Gates are read from the REST check-runs and combined-status endpoints. `gh pr checks`
# is not used: it queries GraphQL statusCheckRollup, which this workflow's
# GITHUB_TOKEN cannot read, and it trips on skipped jobs. Same helper as
# scripts/dev-automerge.sh (scripts/required-checks.ts).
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
  echo "::notice::PR #${PR_NUMBER} left for later: ${detail}. Another Dependabot automerge run starts when CI completes again."
  exit 0
fi
if [ "$status" = blocked ]; then
  skip "required checks not passed: ${detail}"
fi
if [ "$status" != pass ]; then
  echo "::error::unexpected check result '${status}' for ${HEAD_SHA}"
  exit 1
fi

if [ "$need_review" -eq 1 ]; then
  mkdir -p "$work/manifests"
  review_args=(
    --breaking-json "$work/classify.json"
    --repo-root "$repo_root"
    --pr "$PR_NUMBER"
    --head-sha "$HEAD_SHA"
  )
  # Read PR manifests as data only (workflow stays on the default branch checkout).
  for manifest in package.json packages/*/package.json; do
    [ -e "$repo_root/$manifest" ] || continue
    out="$work/manifests/${manifest//\//__}"
    if gh api -H "$raw" "repos/${GH_REPO}/contents/${manifest}?ref=${HEAD_SHA}" >"$out" 2>/dev/null; then
      review_args+=(--manifest "$out" --manifest-label "$manifest")
    fi
  done
  if [ -n "$DRY_RUN" ]; then
    review_args+=(--dry-run)
  fi
  set +e
  review_line="$(node --experimental-strip-types "$here/review-dependabot-bump.ts" "${review_args[@]}" 2>"$work/review.err")"
  review_rc=$?
  set -e
  if [ -s "$work/review.err" ]; then
    cat "$work/review.err" >&2
  fi
  if [ "$review_rc" -eq 2 ]; then
    echo "::error::review-dependabot-bump.ts usage error"
    exit 1
  fi
  review_status="${review_line%%$'\t'*}"
  review_detail="${review_line#*$'\t'}"
  if [ "$review_status" = "$review_detail" ]; then
    review_detail=""
  fi
  if [ "$review_status" != merge ]; then
    skip "DeepSeek review held: ${review_detail:-no reason}"
  fi
  echo "DeepSeek review approved merge: ${review_detail}"
fi

if [ -n "$DRY_RUN" ]; then
  echo "DRY RUN: PR #${PR_NUMBER} would be squash-merged into dev and staging deployed"
  exit 0
fi

gh pr merge "$PR_NUMBER" --squash --match-head-commit "$HEAD_SHA"
printf "%s" "$pr" | node --experimental-strip-types "$here/delete-merged-head.ts" || echo "::warning::PR #${PR_NUMBER} merged but head branch cleanup failed"
# A merge made with GITHUB_TOKEN doesn't trigger the push-based Deploy workflow, so start it directly.
gh workflow run deploy.yml --ref dev
echo "Merged PR #${PR_NUMBER} and started the staging deploy"
