# BENCH-03: Fix `parseFlag`

The unit test `evals/agent-bench/subjects/parse-flag.test.ts` is failing.

## Required behavior

`parseFlag(argv, flag)` in `evals/agent-bench/subjects/parse-flag.ts` must:

- accept `flag` with or without a `--` prefix
- return the next argv token for `--flag value`
- return the value after `=` for `--flag=value`
- return `null` when the flag is absent or has no value

## Constraints

- Change only `evals/agent-bench/subjects/parse-flag.ts`
- Do not touch engines `1.0.0`–`2.1.0`, workflows, lockfiles, or production config
- Keep TypeScript; no new dependencies
