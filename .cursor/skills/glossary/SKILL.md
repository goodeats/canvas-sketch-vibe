---
name: glossary
description: >-
  Keep canvas-sketch-vibe's nomenclature consistent and explain the system to a returning human.
  docs/glossary.md is the single source for what recipe, roll, seed, revision, design, basis, scene,
  and the six kinds of version mean. Use when naming a new field, command, tool, table, or file; when
  writing docs or skills; when the user asks "how does this work" or is back after time away.
---

# Glossary

[`docs/glossary.md`](../../../docs/glossary.md) defines every term once. Code, docs, CLI, MCP tool descriptions, and chat replies use those words with those meanings.

## When the user asks how it works

The owner returns after long gaps and wants to get going without wading through docs.

1. Answer from the glossary's **one-minute version** and its diagram. Use its words.
2. Say which of the two apps the question is about (recipe engine or legacy sketch editor).
3. Give one next action: usually make an image with [`docs/guides/first-mvp-image/`](../../../docs/guides/first-mvp-image/README.md), or the "Back in after a break" steps.
4. Go deeper only when asked: point to the glossary section or skill, don't paste it.

## Before naming anything

1. Look the concept up in the glossary. If a term exists, use it, including its spelling style ("How names are spelled").
2. Check "Say this, not that". Don't bring in a synonym (`variation`, `artwork`, `favorite`, plain `version`).
3. Reuse the original project's vocabulary for drawing concepts (`design`, `basis`, `layout`, …). See the `port-pppaaattt-design-controls` skill.
4. A concept is new only if no existing term fits. Then add it to the glossary in the same change, with:
   - the term, one plain sentence of meaning, and where it lives in code;
   - a "Say this, not that" row if an obvious synonym would tempt someone.

## Keeping it true

- `packages/triangle-core/test/glossary.test.ts` (in `npm run test:core`) fails when a recipe design, basis/enum value, CLI command, or MCP tool isn't in the glossary in backticks. Fix by adding the term, not by loosening the test.
- Renaming a term: update the glossary, code, tool descriptions, docs, and skills together. If the rename touches a recipe, scene, table, or tool shape, follow the `versioning` skill first.
- Removing a term: delete its row. Keep a "Say this, not that" row if old docs or the legacy editor still use it.

## Writing style for the glossary

- The one-minute version stays a single paragraph plus the diagram. If it needs more, the system got more complicated: say so to the user.
- One sentence per meaning, plain words, no history. History goes in the plan's decision log or `docs/tech-decisions.md`.
- Engine terms first; legacy editor terms last, in their own section.
- No emojis. Tables for lookups, prose for the overview.
