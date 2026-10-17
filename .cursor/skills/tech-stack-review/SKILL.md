---
name: tech-stack-review
description: >-
  Periodic pass over canvas-sketch-vibe's tech stack against the community: outdated or
  unmaintained packages, new releases, better-adopted alternatives, and watchlist triggers.
  Applies the confidence rubric in docs/tech-decisions.md and records results there.
  Use when the user asks for a stack review, monthly, before starting a new subsystem, or when
  choosing a library.
---

# Tech stack review

Source of truth: [`docs/tech-decisions.md`](../../../docs/tech-decisions.md). Read its "How this doc works" section and the owner preferences first.

## When

- The user asks ("review the stack", "anything new we should try?").
- Before starting a new subsystem (storage, MCP, UI): review just that area.
- Roughly monthly, or when a watchlist trigger may have fired.
- Choosing any new library: run steps 2–4 for the candidates only.

## Steps

1. **Baseline.** Read the summary table, "revisit when" triggers, and watchlist in `docs/tech-decisions.md`.
2. **Mechanical report.** Run `node scripts/stack-report.mjs` (add `--only a,b` to narrow it), plus `npm outdated` and `npm audit --omit=dev`. This covers versions, publish dates, downloads, and majors behind. Don't do it by hand.
3. **Research per area, in parallel.** Spawn one subagent per area (for example: runtime + TypeScript, storage, rendering + randomness, testing + lint, MCP + agents, UI). Give each:
   - the area's current entries (IDs and text) from the doc
   - these sources to check: official release notes/changelogs and GitHub releases; npm weekly downloads (`https://api.npmjs.org/downloads/point/last-week/<pkg>`); the Node.js release schedule; State of JS / State of HTML; framework blogs (Vite, Vitest, Playwright, Zod, Drizzle, MCP spec); Hacker News and Reddit (r/javascript, r/node, r/typescript) for adoption signals
   - the instruction to return at most 10 lines: what changed, evidence with links and dates, recommended action with a confidence %
4. **Decide with the rubric.**
   - **> 75%, low risk** (patch/minor upgrades, adding a watchlist item, fixing a stale fact): do it. Upgrade, run `npm run verify` and the relevant E2E, then commit.
   - **> 75%, but changes a decided entry** (swapping a library): make the change on its own branch with proof (`verify` skill), and record the old → new decision.
   - **50–75%:** add or update an `S-nn` entry. No code change.
   - **< 50%:** add or update an `X-nn` trade-off table.
5. **Record.** Update the summary table and the entries you touched, add a review-log row (date, what changed, what was checked and found unchanged), and refresh "Sources (date)" lines.
6. **Report** to the user in a few bullets: what changed, what's suggested and needs their call, and what to watch.

## Judgment rules

- Adoption beats novelty: a new tool needs real usage (downloads, notable users, a stable release) before it replaces a decided entry. Put promising but young tools on the watchlist.
- Respect the owner preferences: an established library beats local code unless the local code is genuinely tiny; E2E coverage beats unit coverage.
- A major upgrade of a core dependency (Zod, Vite, Vitest, TypeScript, the MCP SDK) follows the `versioning` skill if it can change recipes, scenes, or generated output.
- Don't churn: "it's newer" isn't a reason. State the concrete gain (speed, correctness, maintenance risk removed).
