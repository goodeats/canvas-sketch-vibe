#!/usr/bin/env bash
# Thin wrapper so the workflow can call scripts/agent-loop.sh.
# Implementation lives in scripts/agent-loop.mjs (unit-tested).
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
exec node "$here/agent-loop.mjs" "$@"
