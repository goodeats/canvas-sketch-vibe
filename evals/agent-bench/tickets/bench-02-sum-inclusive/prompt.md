# BENCH-02: Fix `sumInclusive`

The unit test `evals/agent-bench/subjects/sum-inclusive.test.ts` is failing.

## Required behavior

`sumInclusive(from, to)` in `evals/agent-bench/subjects/sum-inclusive.ts` must:

- sum every integer from `from` through `to` inclusive (`sumInclusive(1, 3) === 6`)
- return `0` when `to < from`
- throw `TypeError` when either bound is non-finite

## Constraints

- Change only `evals/agent-bench/subjects/sum-inclusive.ts`
- Do not touch engines `1.0.0`–`2.1.0`, workflows, lockfiles, or production config
- Keep TypeScript; no new dependencies
