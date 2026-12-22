# BENCH-04: Fix `clampUnit`

The unit test `evals/agent-bench/subjects/clamp-unit.test.ts` is failing.

## Required behavior

`clampUnit(value)` in `evals/agent-bench/subjects/clamp-unit.ts` must:

- return `0` for non-finite input
- clamp into the closed interval `[0, 1]`
- leave values already in range unchanged

## Constraints

- Change only `evals/agent-bench/subjects/clamp-unit.ts`
- Do not touch engines `1.0.0`–`2.1.0`, workflows, lockfiles, or production config
- Keep TypeScript; no new dependencies
