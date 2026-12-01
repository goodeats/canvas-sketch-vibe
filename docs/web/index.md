# Docs

Canvas Sketch Vibe makes generative triangle art. You start from a **recipe**
(the rules for a piece), roll it with a random **seed**, and keep the rolls you
like. Everything here happens in the hosted app: no clone, no terminal.

New here? Read [Getting started](/docs/getting-started), then make something.

## Start here

- [Getting started](/docs/getting-started) — sign in, find the Rolls feed, save
  a roll, and install the app on your phone.
- [Tech stack](/docs/tech-stack) — the app shape, the services it uses, and how
  the agent-build loop lands code on staging.
- [Releases](/docs/releases) — what shipped to production, and what each
  engine version added.
- [Lab](/lab) — start from a preset or stored recipe, change the seed, and
  preview before you save.
- [Rolls](/rolls) — every saved roll, newest first. Star a keeper or download
  the PNG or SVG.

## Guides

- [Make your first image in Lab](/guides/first-image) — pick a preset, change
  the palette and scale, roll, star, and export.
- [Connect the MCP server](/guides/connect-mcp) — enable the triangle server in
  Cursor, using the hosted endpoint or a local clone.
- [Export and print](/guides/export-and-print) — 1080 px for the web and a
  print-size PNG from the same saved roll.

## Reference

- [Recipe reference](/docs/recipes) — every schema v1 field, its options, and
  its engine gate.
- [Presets](/docs/presets) — the starting recipes, and when to use each.
- [Lab reference](/docs/lab) — open, preview, save, re-roll, and threads.
- [Rolls reference](/docs/rolls) — the feed, stars, filters, detail, and export.
- [Engine pins](/docs/lab/engines) — why old rolls stay frozen and when to
  upgrade.
- [Images and pixel fill](/docs/lab/images) — attach a PNG, choose a fit, and
  sample its pixels.
- [Tone](/docs/lab/tone) — conditional lightness on fill or stroke.
- [Placement (stub)](/docs/lab/placement) — what is in recipes today and what
  engine 2.4.0 adds.
- [Fields (stub)](/docs/lab/fields) — seeded fields are in engine 2.5.0; Lab
  controls are still coming.

## More

- [MCP server](/docs/mcp) — connect the `triangle` server in Cursor or over the
  hosted endpoint, and see its tools.
- [Sketch editor (legacy)](/docs/sketch-editor) — the older editor at `/new` and
  `/sketches/:id`.
- [Guides](/guides) — step-by-step walkthroughs that end with a real image.
- [Glossary](/docs/glossary) — the words the app uses, in one place.

Only the pages under `docs/web/` are shown in the app. Operator notes, release
runbooks, and internal plans stay in the repository.
