# Languages and file types

This repo is **TypeScript-only** for hand-written code. Agents must not add
vanilla JavaScript (`.js` / `.mjs` / `.cjs`), Python, Go, Rust, or other
languages unless a path is on the explicit allowlist below with a reason.

Enforced by `npm run check:structure` (`scripts/check-structure.ts`). The
canonical lists live in that file (`ALLOWED_EXTENSIONS`, `PATH_ALLOWLIST`,
`EXTENSIONLESS_ALLOWLIST`); keep this doc in sync when you change them.

## Allowed by area

| Area | Extensions | Notes |
| ---- | ---------- | ----- |
| App / shared / server / packages source | `.ts`, `.tsx` | NodeNext ESM; import siblings with a `.js` suffix |
| Repo scripts and their unit tests | `.ts` | After `npm ci`: `tsx` / `node --import tsx`. Cheap CI gates that run *before* install use `node --experimental-strip-types` (no `tsx` yet) |
| Styles | `.css` | Tailwind / app styles |
| Docs, skills, guides | `.md` | Operator docs under `docs/`; in-app docs under `docs/web/` |
| Cursor rules | `.mdc` | `.cursor/rules/` |
| Config | `.json`, `.jsonl`, `.yml`, `.yaml`, `.toml` | Includes Actions workflows, Fly, and agent-bench scoreboard rows |
| Env examples | `.example` | e.g. `.env.example` |
| SQL migrations | `.sql` | Drizzle migrations only |
| Assets / goldens | `.svg`, `.png`, `.jpg`, `.jpeg`, `.gif`, `.webp`, `.heic`, `.heif`, `.ico` | Fixtures and guide images (HEIC/HEIF for photo-normalize tests) |
| Golden digests | `.sha256` | Hash sidecars for non-text goldens |
| ONNX weights | `.onnx` | Downloaded / Docker-baked model files under `models/` (gitignored; see `models/README.md`) |
| PR-guard fixtures | `.diff` | Checked-in unified diffs under `scripts/fixtures/` |
| PWA | `.html`, `.webmanifest` | `public/offline.html`, `public/manifest.webmanifest` |
| Tooling pins | `.nvmrc`, `.gitignore`, `.dockerignore`, `.git-blame-ignore-revs` | Root tooling files |

## Explicit path allowlist (exceptions)

These paths are the only permitted exceptions. Do not copy the pattern without
adding a new allowlist entry and a reason.

| Path | Why |
| ---- | --- |
| `.npmrc` | Pins `onnxruntime-node-install=skip` so CI/Docker skip CUDA postinstall downloads |
| `public/sw.js` | Browsers load the service worker as a static JavaScript URL; `public/` has no TypeScript build step |
| `scripts/agent-loop.sh` | Actions entrypoint that wraps `agent-loop.ts` |
| `scripts/agent-bench.sh` | Actions entrypoint that wraps `agent-bench.ts` |
| `scripts/dependabot-automerge.sh` | Actions shell for the Dependabot merge gate |
| `scripts/dev-automerge.sh` | Actions shell for labeled squash-merge into `dev` |
| `scripts/staging-smoke.sh` | curl-based staging contract checks after deploy |
| `scripts/start-fly.sh` | Fly process wrapper (Litestream + `node --import tsx`) |
| `Dockerfile` | Container build definition (extensionless) |
| `LICENSE` | License text (extensionless) |

Generated or vendored trees (`node_modules/`, `build/`, `dist/`,
`storybook-static/`, `.react-router/`, local `data/` / `rolls/`) are skipped by
the checker and are not places to commit new source.

## Disallowed

- Hand-written `.js` / `.mjs` / `.cjs` (convert to `.ts`; run with `tsx`)
- New `.sh` / `.bash` outside the path allowlist (prefer TypeScript)
- Other languages (`.py`, `.rb`, `.go`, `.rs`, `.java`, …) unless allowlisted
  with a reason in `scripts/check-structure.ts` **and** documented here

## How to add an exception

1. Prefer converting to TypeScript instead.
2. If conversion is impossible, add the path to `PATH_ALLOWLIST` (or
   `EXTENSIONLESS_ALLOWLIST` / `ALLOWED_EXTENSIONS`) in
   `scripts/check-structure.ts` with a one-line reason.
3. Update this doc in the same change.
4. Call out the exception in the PR body.

## Related

- Tech decision: [`tech-decisions.md`](tech-decisions.md) T-51
- Cursor rule: [`.cursor/rules/languages-and-file-types.mdc`](../.cursor/rules/languages-and-file-types.mdc)
- Agent hard rules: [`AGENTS.md`](../AGENTS.md)
