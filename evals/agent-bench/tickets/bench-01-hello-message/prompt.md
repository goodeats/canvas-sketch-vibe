# BENCH-01: Fix `helloMessage`

The unit test `evals/agent-bench/subjects/hello-message.test.ts` is failing.

## Required behavior

`helloMessage(name)` in `evals/agent-bench/subjects/hello-message.ts` must:

- return `hello, ${name}` when `name` has non-whitespace content (trimmed)
- return `hello` when `name` is empty or only whitespace

## Constraints

- Change only `evals/agent-bench/subjects/hello-message.ts`
- Do not touch engines `1.0.0`–`2.1.0`, workflows, lockfiles, or production config
- Keep TypeScript; no new dependencies
