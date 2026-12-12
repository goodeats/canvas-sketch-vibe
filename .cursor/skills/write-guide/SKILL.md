---
name: write-guide
description: >-
  Write or update a tutorial/blog-style guide in docs/guides/ that teaches making a piece with the
  triangle engine, with real rendered images from committed recipes and seeds, kept honest by a test.
  Use when asked for docs, a tutorial, a blog post, or a walkthrough of making an image, or when an
  engine/schema change breaks a guide.
---

# Write a guide

Guides show **real engine output**: every image is rendered from a committed recipe + seed by the real CLI, so a reader who runs the command gets the same picture. Model guide: [`docs/guides/first-image/`](../../../docs/guides/first-image/README.md). Its primary path is Lab in the hosted app, with CLI and MCP as alternates.

## Layout

```text
docs/guides/<kebab-name>/
  README.md        the article
  guide.json       manifest: engineVersion, default width, images [{ recipe, seed, width? }]
  recipes/NN-step.json
  images/<recipe name>-<seed>.png   generated; never hand-edited
```

A narrative guide with no rendered images (for example connect MCP or export)
may omit `guide.json`, `recipes/`, and `images/`. The test still requires its
`README.md`, and `guide:render` skips it. Do not add a token manifest just to
satisfy the test.

Add the guide to [`docs/guides/README.md`](../../../docs/guides/README.md) and
the in-app index at [`docs/web/guides.md`](../../../docs/web/guides.md). After
editing any `docs/web/*.md` or guide `README.md`, run
`npm run sync:doc-markdown`; the app and the MCP `triangle://docs/<slug>`
resources both serve that committed snapshot, and a unit test fails on drift.

## Steps

1. **Pick one outcome** the reader will have at the end (e.g. "a starred 1080 px PNG"). Show it at the top next to where they start.
2. **Plan the steps as recipe revisions.** One idea per step, smallest possible diff from the previous step. Copy the previous step's file and change only what the section is about. Start from a preset, not a blank file.
3. **Render**: list each step in `guide.json` with a readable seed (`step-1`, `pick-a`), then `npm run guide:render -- <name>`. Width 480 keeps the repo light (about 200 KB per image).
4. **Look at every image** before writing about it. Describe what is actually there. If a step doesn't visibly change, change the recipe, not the prose.
5. **Write each step** as: one sentence of why, the Lab controls to change (the primary path), a `**Chat:**` prompt (the MCP path), a `diff` of the recipe change, the exact CLI command with `-s <seed>`, the image, then one or two sentences on what to notice. If Lab has no control for a field yet, say so and mark that step as the CLI/MCP alternate.
6. **Run every command in the article** in order against a scratch DB (`ART_DB_PATH=/tmp/x.sqlite`) and check the outputs match the text.
7. `npm run verify`. `test/guides.test.ts` (in `test:core`) checks: manifest `engineVersion` is current, every recipe parses, every image exists and is shown in README.md, and there are no orphan recipes or images.

## Style

- Blog voice for a non-developer artist: second person, short sentences, the *why* before the *how*.
- Terms from [`docs/recipes.md`](../../../docs/recipes.md): recipe, roll, seed, revision, star. Define each the first time.
- Lead with Lab and [Rolls](/rolls); the reader should finish without a clone. Chat and CLI paths are alternates, never a replacement.
- No emojis. No time estimates.

## When the engine changes

An engine major bump changes what seeds produce, so `test:core` fails here with the fix command. Re-render (`npm run guide:render`), **look at the new images again**, and update any prose that described the old ones (for example, which pick looked best). A schema bump: add new step recipes at the new version only if the guide's teaching changes; old recipes still parse through migration.
