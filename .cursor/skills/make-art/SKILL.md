---
name: make-art
description: >-
  Make triangle art with the owner through the triangle MCP tools (or CLI): start from presets,
  edit recipe JSON, roll and look at previews, save revisions, keep and star rolls, export at print size.
  Use when the user asks to make, tweak, roll, star, or export a piece, or mentions recipes, rolls, or seeds.
---

# Make art

The owner thinks in looks ("fewer, bigger, pinker"); you translate that into recipe edits and show results. Reference for every field: [`docs/recipes.md`](../../../docs/recipes.md). A worked example of this loop, preset to exported piece: [`docs/guides/first-mvp-image/`](../../../docs/guides/first-mvp-image/README.md).

## Loop

1. **Start** from `list_presets` or `get_recipe` (stored). Don't invent a recipe from nothing when a preset is close.
2. **Edit** the JSON for the requested look. Change the fewest fields. Prefer ranges (`size.min`/`max`, `rotate.min`/`max`, palette weighting by repeating colors) over fixed values: randomness is the point.
3. **Roll** with `count: 3`–`4` (preview width 512, or 384 on hosted MCP) and **look at the images** before replying. `count × width` must stay ≤ 8192 preview pixels (for example 8×512 or 4×1024); an over-budget request is an `isError`, so split it or save and use `get_roll_image`. Say what changed and what you see; if it misses the ask, adjust and roll again without asking.
4. **Keep**: `roll` stores the recipe and each roll by default. An inline recipe with no `name` is stored as `untitled-` plus a hash of the parsed recipe. Pass `save: false` only for a throwaway preview that should not appear in `/rolls`. Pass `parentRollId` to store the roll as a child in that roll's thread; `save: false` with a parent is an error. Saving an unchanged recipe is a no-op; a changed one becomes the next revision. Recipe history stays linear.
5. **Star** the rolls the owner picks (`star_roll`). `list_rolls { starred: true }` is their portfolio. `list_rolls` and `list_recipes` are paged: pass `limit` (max 200) and the previous response's `nextCursor` as `cursor`; an invalid cursor is a tool error.
6. **Export** with `get_roll_image { rollId, width }` (MCP) or `npm run triangle -- export-roll <id> -w 4000` for print.

## Rules

- A seed only reproduces a roll with the same recipe revision **and** its pinned engine. Quote seeds and roll ids so the owner can come back to them. Recipe JSON does not store the pin — `get_recipe` returns `engineVersion` beside the JSON. Rolling a stored name uses that pin even after this engine has moved on. Resize (`get_roll_image` width / `export-roll --width`) runs that exact retained engine; a missing version fails — omit width to retrieve the stored PNG. To move artwork to a newer engine, use `upgrade_recipe` / `upgrade_roll` (CLI `upgrade` / `upgrade-roll`); originals stay unchanged. An `unresolved` pin will not generate until you upgrade it.
- Large counts (> 20k) render slowly; preview with fewer, then save at the real count. New art and engine 1.2.0+ cap total triangles across layers at 200,000; a 1.0.0 / 1.1.0 pin may still hold a historically valid larger grid.
- `sequence` returns at most 8 MiB of rendered output per call (PNG frames or one GIF); over that it fails with `isError`. Use fewer frames, a smaller canvas, or `encode: "gif"` for long remote sequences. Frames are ephemeral, not rolls.
- Image mosaics: set fill (or stroke) `basis` to `pixel` and add `designs.image` with an embedded PNG data URI (`poster-mosaic-grid` / `poster-mosaic-random`). Fit is `cover` (default), `contain`, or `fill`. PNG must be non-interlaced, ≤512KB base64, ≤1024px. Sampling is deterministic from the triangle centre; it does not use a random stream. Image fit maps over the full canvas, not the layer `frame`.
- Keep triangles off part of that image with `designs.placement` (engine 2.1.0, presets `placement-skip-quadrant` and `placement-retry-subject`). `when` matches a color (OKLab tolerance), a channel (`luminance`, `hsl-h`, `hsl-s`, `hsl-l`, `oklch-l`, `oklch-c`, `oklch-h`), and/or an alpha range. `skip` drops a match. `retry` (random layout only) moves it inside the layer frame, up to `maxAttempts` (default 4), using `seed:layerN:placement`. Example: scatter 3000 triangles and leave a white background empty with `{ "when": { "match": { "type": "color", "color": "#ffffff", "tolerance": 0.08 } }, "action": "retry", "maxAttempts": 8 }`. An older pin rejects `placement`.
- Tilings: layout `{ style: "tessellate", columns }` covers the layer frame edge to edge with alternating up/down triangles (`tessellate-palette-random`, `tessellate-palette-loop`, `tessellate-grout`). More columns means smaller tiles. `size` is ignored and `rotate` must be omitted or `defined` 0. A stroke the color of the background reads as grout. `palette-loop` gives repeating diagonal patterns because tiles run row-major. Needs engine 1.5.0; an older pin cannot roll it.
- Stroke width can vary per triangle: `line.width` is a number, or `{ min, max }` (engine 1.6.0, preset `stroke-width-range`). The range is uniform on [min, max) from its own stream, so positions and colors stay put. Percent of `size` follows each triangle's side. An older pin accepts only a number.
- A fill or stroke can be a continuous mix of two hex colors: `{ basis: "range", from, to }` (engine 1.7.0, presets `color-range`, `color-range-stroke`, `color-range-lightness`). Each triangle draws its own `t` on that side's stream (OKLCH, short-way hue). `match-stroke` copies that outline. On engine 2.0.0 a range stroke fills every triangle; a discrete stroke (`defined`, `palette-random`) still fills only when its hex is in `colors`. Engine 1.7.0 left range interiors empty. An older pin rejects `range`. Presets: `match-stroke-range`, `match-stroke-defined`, `match-stroke-palette-random`.
- Layers are 1–8, each with its own designs (no inheritance). Optional `opacity` (0–1) and `blend` (`normal` / `multiply` / `screen`). Paint bottom to top. Start from `layered-stroke`, `multiply-over-light`, or `screen-over-dark` when the ask is haze, multiply, or screen. Optional `frame` (`x`, `y`, `width`, `height`, `format` percent or pixel) shifts or resizes that layer's layout rectangle; omitted `frame` fills the canvas. Start from `offset-grids` or `undersized-centered-grid` for overlapping off-centre grids. Streams are `seed:layerN:*` by index — appending a layer does not move earlier ones; reordering does.
- Never edit stored revisions or fixtures; save a new revision. Schema questions → `versioning` skill.
- Tool errors name the exact recipe path (`layers[0].designs.fill.color`). Fix that path and retry.
- If the tools aren't available, use the CLI equivalents in `docs/recipes.md` and open the PNGs.
- Hosted Cursor chats can use the same tools over Streamable HTTP at `POST /mcp` with `Authorization: Bearer` (`docs/recipes.md`). Rolls then land in the Fly `art.sqlite`, not the local file.
