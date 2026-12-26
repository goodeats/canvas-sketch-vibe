#!/usr/bin/env bash
# Post-deploy contract check for staging. Talks only to https://staging.traingles.com
# (never *.fly.dev). Waits until /healthz reports STAGING_SMOKE_SHA, up to about 3
# minutes, then fails the run immediately if that commit breaks a contract.
# Never prints the Sentry DSN or MCP_SMOKE_TOKEN_STAGING.
#
# When MCP_SMOKE_TOKEN_STAGING is set, also runs scripts/mcp-smoke.ts (authenticated
# draft_recipe → validate_recipe → tiny run_batch). When unset, logs a notice and skips.
#
#   STAGING_SMOKE_SHA=<40-hex> scripts/staging-smoke.sh
# Tests point STAGING_SMOKE_URL at a local server and set STAGING_SMOKE_ALLOW_ANY_HOST=1.

set -euo pipefail

URL="${STAGING_SMOKE_URL:-https://staging.traingles.com}"
URL="${URL%/}"
SHA="${STAGING_SMOKE_SHA:?STAGING_SMOKE_SHA is required}"
DEADLINE="${STAGING_SMOKE_DEADLINE_SEC:-180}"
INTERVAL="${STAGING_SMOKE_INTERVAL_SEC:-10}"

host="${URL#https://}"
host="${host#http://}"
host="${host%%/*}"
host="${host%%:*}"

if [[ "$host" == *.fly.dev || "$host" == fly.dev ]]; then
  echo "::error::staging smoke refuses *.fly.dev; use https://staging.traingles.com"
  exit 1
fi
if [[ "${STAGING_SMOKE_ALLOW_ANY_HOST:-}" != 1 && "$URL" != https://staging.traingles.com ]]; then
  echo "::error::staging smoke only calls https://staging.traingles.com"
  exit 1
fi

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

HTTP_CODE=""

curl_to() {
  local method="$1" path="$2"
  shift 2
  HTTP_CODE="$(curl -sS --max-time 20 --max-redirs 0 -o "$work/body" -D "$work/hdr" -w '%{http_code}' -X "$method" "$@" "${URL}${path}" || true)"
  if [[ -z "${HTTP_CODE}" || "${HTTP_CODE}" == "000" ]]; then
    HTTP_CODE="000"
  fi
}

header_value() {
  { grep -i "^${1}:" "$work/hdr" || true; } | head -1 | cut -d: -f2- | tr -d '\r' | sed 's/^[[:space:]]*//'
}

# Prints match, mismatch, or unready. Does not print the body.
commit_state() {
  if [[ "$HTTP_CODE" != 200 ]]; then
    echo unready
    return 0
  fi
  local rc=0
  node --input-type=module -e '
    import { readFileSync } from "node:fs";
    let body;
    try { body = JSON.parse(readFileSync(process.argv[1], "utf8")); }
    catch { process.exit(2); }
    if (body && body.commit === process.argv[2]) process.exit(0);
    process.exit(3);
  ' "$work/body" "$SHA" >/dev/null || rc=$?
  if [[ $rc -eq 0 ]]; then
    echo match
  elif [[ $rc -eq 3 ]]; then
    echo mismatch
  else
    echo unready
  fi
}

check_login() {
  curl_to GET /login -H 'Accept: text/html'
  local loc
  loc="$(header_value location)"
  local csp
  csp="$(header_value content-security-policy)"
  if [[ "$HTTP_CODE" != 200 || -n "$loc" || -z "$csp" ]]; then
    echo "::error::GET /login expected 200, no redirect, and a Content-Security-Policy header, got ${HTTP_CODE}"
    return 1
  fi
  echo "GET /login 200"
}

check_mcp() {
  curl_to POST /mcp \
    -H 'content-type: application/json' \
    -H 'accept: application/json, text/event-stream' \
    --data '{"jsonrpc":"2.0","id":1,"method":"ping"}'
  local auth
  auth="$(header_value www-authenticate)"
  if [[ "$HTTP_CODE" != 401 || ! "$auth" =~ ^[Bb]earer($|[[:space:]]) ]]; then
    echo "::error::POST /mcp expected 401 with WWW-Authenticate Bearer, got ${HTTP_CODE}"
    return 1
  fi
  echo "POST /mcp 401"
}

# Authenticated MCP contract (PAT-409). Skips cleanly when MCP_SMOKE_TOKEN_STAGING is unset.
# Implementation is TypeScript (scripts/mcp-smoke.ts); never prints the token.
check_mcp_authenticated() {
  local here
  here="$(cd "$(dirname "$0")" && pwd)"
  MCP_SMOKE_URL="$URL" node --experimental-strip-types "$here/mcp-smoke.ts" --mode staging
}

check_sentry() {
  curl_to GET /sentry-config
  if [[ "$HTTP_CODE" != 200 ]]; then
    echo "::error::GET /sentry-config expected 200, got ${HTTP_CODE}"
    return 1
  fi
  node --input-type=module -e '
    import { readFileSync } from "node:fs";
    let body;
    try { body = JSON.parse(readFileSync(process.argv[1], "utf8")); }
    catch {
      console.error("::error::GET /sentry-config was not JSON");
      process.exit(1);
    }
    const environment = typeof body.environment === "string" ? body.environment : "";
    const release = typeof body.release === "string" ? body.release : "";
    if (environment !== "staging" || release !== process.argv[2]) {
      console.error(`::error::GET /sentry-config environment=${environment} release=${release}`);
      process.exit(1);
    }
    console.log(`GET /sentry-config environment=staging release=${process.argv[2]}`);
  ' "$work/body" "$SHA"
}

check_debug() {
  curl_to GET /debug-sentry
  if [[ "$HTTP_CODE" != 404 ]]; then
    echo "::error::GET /debug-sentry expected 404, got ${HTTP_CODE}"
    return 1
  fi
  echo "GET /debug-sentry 404"
}

check_origin() {
  curl_to POST /api/sketches \
    -H 'Origin: https://evil.example' \
    -H 'content-type: application/json' \
    -H 'Accept: application/json' \
    --data ''
  if [[ "$HTTP_CODE" != 403 ]]; then
    echo "::error::POST /api/sketches from https://evil.example expected 403, got ${HTTP_CODE}"
    return 1
  fi
  if grep -qi '^set-cookie:' "$work/hdr"; then
    echo "::error::POST /api/sketches from https://evil.example set a cookie"
    return 1
  fi
  echo "POST /api/sketches cross-site 403"
}

check_pages() {
  local path loc
  for path in / /rolls; do
    curl_to GET "$path" -H 'Accept: text/html'
    loc="$(header_value location)"
    case "$HTTP_CODE" in
      301|302|303|307|308) ;;
      *)
        echo "::error::GET ${path} expected a redirect to /login, got ${HTTP_CODE}"
        return 1
        ;;
    esac
    case "$loc" in
      /login|/login\?*) ;;
      *)
        echo "::error::GET ${path} expected a redirect to /login"
        return 1
        ;;
    esac
    echo "GET ${path} ${HTTP_CODE} -> /login"
  done
}

check_api_rolls() {
  curl_to GET /api/rolls -H 'Accept: application/json'
  if [[ "$HTTP_CODE" != 401 ]]; then
    echo "::error::GET /api/rolls expected 401, got ${HTTP_CODE}"
    return 1
  fi
  echo "GET /api/rolls 401"
}

# Install assets stay public (no session). A redirect to /login means the gate swallowed them.
check_pwa() {
  local loc
  curl_to GET /sw.js -H 'Accept: */*'
  loc="$(header_value location)"
  if [[ "$HTTP_CODE" != 200 || -n "$loc" ]] || ! grep -q 'traingles-shell' "$work/body"; then
    echo "::error::GET /sw.js expected 200 and the shell worker, got ${HTTP_CODE}"
    return 1
  fi
  echo "GET /sw.js 200"
  curl_to GET /manifest.webmanifest -H 'Accept: */*'
  loc="$(header_value location)"
  if [[ "$HTTP_CODE" != 200 || -n "$loc" ]]; then
    echo "::error::GET /manifest.webmanifest expected 200 with no redirect, got ${HTTP_CODE}"
    return 1
  fi
  node --input-type=module -e '
    import { readFileSync } from "node:fs";
    let body;
    try { body = JSON.parse(readFileSync(process.argv[1], "utf8")); }
    catch {
      console.error("::error::GET /manifest.webmanifest was not JSON");
      process.exit(1);
    }
    if (body.name !== "trAIngles" || body.start_url !== "/") {
      console.error("::error::GET /manifest.webmanifest name or start_url is wrong");
      process.exit(1);
    }
    console.log("GET /manifest.webmanifest 200");
  ' "$work/body"
}

# Returns 0 pass, 10 retry (commit not up yet), 1 contract failed on the target commit.
run_once() {
  local state
  curl_to GET /healthz
  state="$(commit_state)"
  if [[ "$state" != match ]]; then
    echo "GET /healthz is not serving ${SHA} yet (http ${HTTP_CODE})"
    return 10
  fi
  echo "GET /healthz 200 commit ${SHA}"
  check_login || return 1
  check_mcp || return 1
  check_mcp_authenticated || return 1
  check_sentry || return 1
  check_debug || return 1
  check_origin || return 1
  check_pages || return 1
  check_api_rolls || return 1
  check_pwa || return 1
}

end=$(( $(date +%s) + DEADLINE ))
attempt=0
while true; do
  attempt=$((attempt + 1))
  echo "staging smoke attempt ${attempt}"
  set +e
  run_once
  rc=$?
  set -e
  if [[ $rc -eq 0 ]]; then
    echo "staging smoke passed for ${SHA}"
    exit 0
  fi
  if [[ $rc -ne 10 ]]; then
    exit 1
  fi
  now=$(date +%s)
  if (( now >= end )); then
    echo "::error::staging smoke did not see ${SHA} on ${URL}/healthz within ${DEADLINE}s"
    exit 1
  fi
  sleep "$INTERVAL"
done
