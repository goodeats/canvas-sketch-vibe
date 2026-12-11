#!/usr/bin/env bash
# Thin wrapper so Actions can call scripts/agent-bench.sh.
# Implementation lives in scripts/agent-bench.ts (unit-tested).
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
exec node --import tsx "$here/agent-bench.ts" "$@"
