#!/usr/bin/env bash
# Thin wrapper so the workflow can call scripts/agent-loop.sh.
# Implementation lives in scripts/agent-loop.ts (unit-tested).
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/.." && pwd)"
exec node --import tsx "$here/agent-loop.ts" "$@"
