---
name: make-art
description: >-
  Make triangle art with the owner through the triangle MCP tools (or CLI): start from presets,
  edit recipe JSON, roll and look at previews, save revisions, keep and star rolls, export at print size.
  Use when the user asks to make, tweak, roll, star, or export a piece, or mentions recipes, rolls, or seeds.
---

# Make art

The owner thinks in looks ("fewer, bigger, pinker"); you translate that into recipe edits and show results. Reference for every field: [`docs/recipes.md`](../../../docs/recipes.md). A worked example of this loop, preset to exported piece: [`docs/guides/first-image/`](../../../docs/guides/first-image/README.md).

If your MCP client shows prompts, the server's **`make-art`** prompt (`idea`, `preset`) returns this same loop as a starting message. It is guidance only; the tools still do the work.

The server also exposes the allowlisted how-it-works docs as MCP resources at `triangle://docs/<slug>` (`resources/list` lists them ahead of rolls). Read `triangle://docs/recipes` for the field reference and `triangle://docs/first-image` for the worked loop instead of assuming a local `docs/` checkout.

## Loop

1. **Start** from `list_presets` or `get_recipe` (stored). Don't invent a recipe from nothing when a preset is close.
2. **Edit** the JSON for the requested look. Change the fewest fields. Prefer ranges (`size.min`/`max`, `rotate.min`/`max`) and weighted palette entries (`{ color, weight }` on engine 2.13.0, or repeating a hex as an equal-weight shorthand) over fixed values: randomness is the point. Reuse a saved named palette with `list_palettes` / `apply_palette` (default `mode: "copy"` writes hexes into `designs.palette`; `mode: "link"` also keeps a live store link outside the recipe so later `save_palette` edits can push a new revision). Save one with `save_palette { name, colors }`. In the Lab UI, the same library is **Apply palette** / **Save palette** / **Overwrite** on the layer being edited (not called Presets).
3. **Roll** with `count: 3`–`4` (preview width 512, or 384 on hosted MCP) and **look at the images** before replying. `count × width` must stay ≤ 8192 preview pixels (for example 8×512 or 4×1024); an over-budget request is an `isError`, so split it or save and use `get_roll_image`. Say what changed and what you see; if it misses the ask, adjust and roll again without asking.
4. **Keep**: `roll` stores the recipe and each roll by default. An inline recipe with no `name` is stored as `untitled-` plus a hash of the parsed recipe. Pass `save: false` only for a throwaway preview that should not appear in `/rolls`. Pass `parentRollId` to store the roll as a child in that roll's thread; `save: false` with a parent is an error. Saving an unchanged recipe is a no-op; a changed one becomes the next revision. Recipe history stays linear.
5. **Star** the rolls the owner picks (`star_roll`). `list_rolls { starred: true }` is their portfolio. `list_rolls` and `list_recipes` are paged: pass `limit` (max 200) and the previous response's `nextCursor` as `cursor`; an invalid cursor is a tool error.
6. **Export** with `get_roll_image { rollId, width }` (MCP) or `npm run triangle -- export-roll <id> -w 4000` for a generic pixel width (64–4096 on CLI, HTTP, and MCP via `exportRoll` / `parseExportPixelWidth`). For Printful / paper masters use `export-roll <id> --size 18x24` (also `12x18`, `16x20`, `24x36`, `mug-11oz`, `iphone-case`, `sticker-5x5`, `8x10`, `11x14`, `a4`, `a3`) at 300 DPI, add `--bleed` / `--crop-marks`, and `--format both` for a real-unit SVG. Custom physical sizes work too: `--size 8.5x11 --units in`, `--size 210x297 --units mm`, plus `--orientation landscape` to swap the trim. MCP `get_roll_image` takes the same `size`, `units`, `orientation`, `dpi`, `bleed`, and `cropMarks`. The shared Export Sheet (Rolls, Lab, Studio Artwork / Offer) lists Printful masters under **Print Export** with one-click PNG / Master SVG — never upscale the stored `1080×1920` preview. For a pen plotter or print separation, add `--plot` (`export-roll <id> --plot`, or `roll <recipe> -s <seed> --plot`) to write an outlines-only SVG grouped by ink colour.

## Rules

- A seed only reproduces a roll with the same recipe revision **and** its pinned engine. Quote seeds and roll ids so the owner can come back to them. Recipe JSON does not store the pin — `get_recipe` returns `engineVersion` beside the JSON. Rolling a stored name uses that pin even after this engine has moved on. Resize (`get_roll_image` width / `export-roll --width`) runs that exact retained engine; a missing version fails — omit width to retrieve the stored PNG. To move artwork to a newer engine, use `upgrade_recipe` / `upgrade_roll` (CLI `upgrade` / `upgrade-roll`); originals stay unchanged. An `unresolved` pin will not generate until you upgrade it.
- Large counts (> 20k) still render live in Lab through a debounced server PNG preview (above the inline SVG threshold), though edits refresh more slowly; preview with fewer while tuning, then save at the real count. New art and engine 1.2.0+ cap total drawn polygons across layers at 200,000 (one per triangle, or one per visible paint on engine 2.11.0 `fills` / `strokes`); a 1.0.0 / 1.1.0 pin may still hold a historically valid larger grid. Start from `paint-stack` for stacked fills and strokes with per-paint opacity and a hidden paint. Start from `design-stack` for stacked layout/size/palette/rotate variants (engine 2.12.0; topmost visible wins; hidden entries stay for toggling). Start from `weighted-palette` for dominant ground + rare accent colours via `{ color, weight }` (engine 2.13.0).
- `sequence` returns at most 8 MiB of rendered output per call (PNG frames or one GIF); over that it fails with `isError`. Use fewer frames, a smaller canvas, or `encode: "gif"` for long remote sequences. Frames are ephemeral, not rolls. On hosted `/mcp`, `maxRequestBodySize` is set to 4 MiB (413 before `sequence` runs), and inline base64 frames share that budget with the JSON around them (~3 MiB decoded in practice); send https URL frames for larger sets. The 4 MiB body cap, the 32 MiB decoded-frame total (https-fetched), and the 8 MiB output budget are three separate limits. Tool arguments are also capped at 300000 structural elements (`maxToolInputElements`).
- For seeded tile gaps in `retile_gif` on engine 2.16.0+, use visible `fills` ordered `pixel`, `none` on a tessellated layer. The default skip probability is 50%. Set `layout.skipRatio` to override it and omit `skipSeed` to follow the tool seed.
- To tessellate an existing animated GIF without pulling bytes into chat, use `retile_gif` with an https `url` or an `uploadId` from `POST /api/mcp/uploads` (same Bearer / `generate` scope). Results are private by default: private `gifUrl` is a short-lived signed link MCP clients can fetch; the signed-in owner can also open the unsigned path. Only pass `visibility: "public"` when explicitly asked to share. Source frame delays are preserved by default (clamped to ≥2 centiseconds); pass `fps` to resample up to 50. Pass `layers` (for example `[0,1]`) to inject the current frame into several stacked layers with independent layouts and frames. Unlisted layers stay in place. `animate` paths use original indexes; nested numeric paths such as `layers.N.designs.layout.columns` merge into the existing layout object. Pass `layer` or `layers`, not both. Optional `animate` steps recipe paths across frames (`loop` / `pingpong` / `random`, or a numeric `from`/`to` ramp). Optional `removeBackground: true` cuts the subject out of each frame with on-server U²-NetP before tiling (alpha mask; free, no API key; adds roughly 1–2s per frame). Heavy jobs send per-frame progress when the client provides a progress token, and over-budget triangle×frame estimates fail with guidance instead of hanging. The same 8 MiB output, 48-frame, and 1024px source-image limits apply.
- Image mosaics: set fill (or stroke) `basis` to `pixel` and add `designs.image` with an embedded PNG data URI (`poster-mosaic-grid` / `poster-mosaic-random`). Fit is `cover` (default), `contain`, or `fill`. PNG must be non-interlaced, ≤512 KiB decoded (engine 2.3.0+), ≤1024px. Sampling is deterministic from the triangle centre; it does not use a random stream. Image fit maps over the full canvas, not the layer `frame`. Pixel-conditional `tone` (engine 2.3.0) darkens/brightens fill/stroke where the image matches a condition (`tone-darken-quadrant`).
- Keep triangles off part of that image with `designs.placement` (engine 2.1.0, presets `placement-skip-quadrant`, `placement-retry-subject`, `placement-sample-vertices`). `when` describes the pixels to avoid (invert: true flips it): a color (OKLab tolerance), a channel (`luminance`, `hsl-h`, `hsl-s`, `hsl-l`, `oklch-l`, `oklch-c`, `oklch-h`), and/or an alpha range. `skip` drops a match. `retry` (random layout only) moves it inside the layer frame, up to `maxAttempts` (default 4; use 8–16 when the subject covers about half the frame), using `seed:layerN:placement`. Engine 2.4.0 adds `sample` `centroid` | `vertices` | `all` so the whole triangle can stay inside the subject, and treats contain letterbox samples as transparent alpha 0. Example: scatter 3000 triangles and leave a white background empty with `{ "when": { "match": { "type": "color", "color": "#ffffff", "tolerance": 0.08 } }, "action": "retry", "maxAttempts": 8, "sample": "vertices" }`. An older pin rejects `placement`; pins before 2.4.0 reject `sample`.
- Rotation turns the apex clockwise from up (`defined` degrees or compass `N`…`NW`). Equilateral triangles have 3-fold symmetry, so only rotation mod 120° is visible and the largest apparent tilt is 30° (NE / 45° looks like an inverted triangle tilted ~15°). Prefer 15°, 30°, or 90° for an obvious tilt, and pair with a non-symmetric cue (size, stroke, fill) when you need a readable direction.
- Tilings: layout `{ style: "tessellate", columns }` covers the layer frame edge to edge with alternating up/down triangles (`tessellate-palette-random`, `tessellate-palette-loop`, `tessellate-grout`, `tessellate-framed`). More columns means smaller tiles. `size` is ignored and `rotate` must be omitted or `defined` 0 (compass `N` equals 0). A stroke the color of the background reads as grout. `palette-loop` gives repeating diagonal patterns because tiles run row-major. Needs engine 1.5.0; an older pin cannot roll it. Engine 2.7.0+ paints a same-colour 0.5px hairline on stroke-less tiles so anti-aliased seams do not show; pin 1.5.0–2.6.0 keep the older hairline seams. Engine 2.8.0+ clips framed tessellate layers to the frame so edge tiles do not spill past it; unframed tessellate stays unclipped beyond the canvas.
- Stroke width can vary per triangle: `line.width` is a number, or `{ min, max }` (engine 1.6.0, preset `stroke-width-range`). The range is uniform on [min, max) from its own stream, so positions and colors stay put. Percent of `size` follows each triangle's side. An older pin accepts only a number.
- A fill or stroke can be a continuous mix of two hex colors: `{ basis: "range", from, to }` (engine 1.7.0, presets `color-range`, `color-range-stroke`, `color-range-lightness`). Each triangle draws its own `t` on that side's stream (OKLCH, short-way hue). `match-stroke` copies that outline. On engine 2.0.0 a range stroke fills every triangle; a discrete stroke (`defined`, `palette-random`) still fills only when its hex is in `colors`. Engine 1.7.0 left range interiors empty. An older pin rejects `range`. Presets: `match-stroke-range`, `match-stroke-defined`, `match-stroke-palette-random`.
- Layers are 1–8, each with its own designs (no inheritance). Optional `opacity` (0–1) and `blend` (`normal` / `multiply` / `screen`). Paint bottom to top. Start from `layered-stroke`, `multiply-over-light`, or `screen-over-dark` when the ask is haze, multiply, or screen. Optional `frame` (`x`, `y`, `width`, `height`, `format` percent or pixel) shifts or resizes that layer's layout rectangle; omitted `frame` fills the canvas. Most layouts are canvas-clipped only; framed tessellate on engine 2.8.0+ also clips to the frame (`tessellate-framed`). Start from `offset-grids` or `undersized-centered-grid` for overlapping off-centre grids. Streams are `seed:layerN:*` by index — appending a layer does not move earlier ones; reordering does.
- Plot SVGs are outlines only: each ink is one Inkscape layer, shared edges are deduped, and paths are greedily ordered for less pen-up travel. There is no hidden-line removal, so random overlapping layouts export stacked outlines; prefer grid or tessellate layouts for a plotter. Fills are not hatched. See `docs/recipes.md`.
- Never edit stored revisions or fixtures; save a new revision. Schema questions → `versioning` skill.
- Tool errors name the exact recipe path (`layers[0].designs.fill.color`). Fix that path and retry.
- To tune one knob without changing the composition, run `npm run triangle -- sweep <recipe|stored-name> --seed <seed> --param <dot.path> --values <v1,v2,…>` (CLI only). It writes one PNG per value plus a labeled `contact-sheet.png` and never saves rolls. See `docs/recipes.md`.
- For an ambient animation, walk one periodic numeric value with `npm run triangle -- loop <recipe> --engine <exact-pin> --param layers.0.designs.fields.0.phase --frames 120 --fps 24 --seed <seed> -o loop`, then `npm run triangle -- encode loop --gif`. The default end-exclusive walk closes a wave phase 0→1 seamlessly back onto frame 0; `--no-loop` reaches the end for a finite ramp. Starter recipes and their exact pins live in `packages/triangle-core/fixtures/loops/`. See `docs/recipes.md`.
- If the tools aren't available, use the CLI equivalents in `docs/recipes.md` and open the PNGs.
- Hosted Cursor chats can use the same tools over Streamable HTTP at `POST /mcp` with `Authorization: Bearer` (`docs/recipes.md`). Rolls then land in the Fly `art.sqlite`, not the local file.

## Batch exploration

Call `run_batch` once for a sweep. Never loop `roll`. With a stored recipe named
`green-field`, this grid renders nine variations with the same seed.

```json
{
  "name": "Canvas sizes",
  "base": "green-field",
  "mode": "grid",
  "axes": [
    { "path": "canvas.width", "values": [256, 384, 512] },
    { "path": "canvas.height", "values": [256, 384, 512] }
  ],
  "seeds": { "mode": "fixed", "seed": "spring" }
}
```

Replace `base` with your stored name, revision (`name@2`), or inline recipe.
Use dot paths for other fields. The default cap is 200. Set `max` up to 1000 for
larger runs. The call waits for completion and returns one JSON text block
with counts, sample skip reasons and a `reviewUrl`. Review there or use
`list_batches` with `{"limit":5}` to find recent batches and review counts.
For ids and diffs only, call `list_rolls` with `{"batchId":"...","limit":50}`
and pass `nextCursor` as `cursor` for subsequent pages. This includes all
review states. Ordinary roll lists hide unreviewed and rejected rolls.

### Reviewing a batch

Submit one spec with `npm run --silent triangle -- batch spec.json` or MCP `run_batch`. Give the owner the returned review URL. Open /batches to resume review, keep with K, reject with X and undo with U. Kept rolls appear in Rolls and Artworks. Use the tile preview to re-roll in Lab.
