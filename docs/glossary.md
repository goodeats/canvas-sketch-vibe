# Glossary: how this works, in its own words

Read this first after time away. The top section is the whole system in a minute. The rest is a lookup table: each term means one thing across code, docs, CLI, MCP, and chat. Agents keep it that way with the `glossary` skill.

## The one-minute version

You write a **recipe**: a JSON file that describes a piece without placing a single triangle ("700 triangles, 4–11% of the width, navy and pink, pointing up or down"). You **roll** it: the engine picks a random **seed**, makes every random choice from that seed, and gives you a **scene** (the exact list of triangles), drawn as SVG or PNG. Roll again and you get a new arrangement with the same feel. Keep the good ones: **save** the recipe (each change becomes a new **revision**), save the rolls, **star** your favorite, and **export** it at any size. The same recipe, seed, and pinned engine always rebuild the same piece, so a starred roll can be re-rendered at print size later.

```text
recipe JSON ──roll (seed)──▶ scene ──render──▶ SVG / PNG
     │                         │
   save                     save roll ──▶ star ──▶ export
     ▼                         ▼
 revision 1, 2, 3…       rolls (seed + PNG) in data/art.sqlite
```

You drive it from **Cursor chat** (the `triangle` MCP server) or the **terminal** (`npm run triangle -- …`). Both call the same engine in `packages/triangle-core/`.

## Two apps live in this repo

| | Recipe engine (current direction) | Sketch editor (legacy) |
| - | - | - |
| What | Headless: recipe in, image out | React editor with a Three.js preview |
| Where | `packages/triangle-core/`, `packages/triangle-mcp/` | `src/`, `shared/`, `server/`, `sketches/` |
| Main noun | **recipe** | **sketch** |
| Stored in | `data/art.sqlite` | `sketches/*.json` |
| Use it | `docs/guides/first-image/` | `npm run dev`, `docs/user-guide.md` |

The engine was built alongside the editor as a spike. The editor still works but isn't where new work goes. The two share design ideas (layout, fill, rotate, …), not code.

## Making art

A **region** (engine 2.17.0+) clips a layer in SVG and PNG. Use `inset` for equal percentage margins, `circle` for a round window, `ellipse` for separate radii, `polygon` for three or more points or `band` for a strip along x or y. Set `invert` to show the outside. Coordinates are percentages of the canvas.

| Term | Means | In code |
| ---- | ----- | ------- |
| **recipe** | JSON describing a piece by rules and ranges, not by positions. The thing you edit. | `recipeV1` in `src/recipe/schema-v1.ts`; `parseRecipe()` |
| **canvas** | Recipe's `width`, `height` (pixels), and `background` color. | `recipe.canvas` |
| **layer** | One set of designs drawn over the canvas. v1 allows 1–8 independent layers (no inheritance). Layers paint bottom to top. Optional `opacity` (0–1, default 1), `blend` (`normal`, `multiply`, `screen`, default `normal`), `frame` (layout rectangle), and `transform` (engine 2.10.0 content rotate). Streams are keyed by layer index (`seed:layerN:*`); reordering layers changes those streams. Engine 1.2.0+ caps the sum of drawn polygons across layers at 200,000 (one per triangle, or one per visible paint on engine 2.11.0); older pins keep historically valid grids. | `recipe.layers[]` |
| **design** | One aspect of how a layer's triangles are drawn. A layer has eight: `template`, `layout`, `size`, `palette`, `fill`, `stroke`, `line`, `rotate`, plus optional `image`, optional `placement`, optional `tone`, optional `fields`, optional `fills`, and optional `strokes`. Engine 2.12.0 also accepts optional stacked variants `layouts`, `sizes`, `palettes`, `rotates`, `lines`, `tones`, `placements`, and `images` (topmost visible wins; paints still stack). | `layer.designs` |
| **basis** | Which rule a design uses, e.g. fill `palette-random` vs `defined`. Names come from the original project. | `basis` field |
| `template` | The shape. Only `triangle` (equilateral) today. | `designs.template.shape` |
| `layout` | Where triangles go: `flow` (one shape per advected particle, engine 2.20.0+), `random` (a `count` scattered), `grid` (`rows` × `columns`), or `tessellate` (an edge-sharing tessellation of alternating up/down triangles, `columns` across; fixes side and rotation, so `size` is ignored and `rotate` must stay `defined` 0 or compass `N`; engine 1.5.0+), or `sierpinski` (classic gasket: one frame-fitted equilateral root, depth-first cells, item count `3^depth`, default depth 4; fixes side and rotation the same way; engine 2.15.0+; older pins reject it), inside the layer's **layout frame**. Structured layouts give triangle N a stable cell index: it keeps that cell across frames and, at jitter 0, across seeds. Engine 2.6.0 adds optional `jitter` (0..1): 0 or omitted is exact cell placement, and a positive value blends the cell centre toward a seeded random point (drawn from `seed:layerN:position` only when jitter is above 0) without changing N, colours, size, or rotation. Older pins reject jitter. Engine 2.8.0 clips framed tessellate layers to the frame so edge tiles do not spill past it. Engine 2.9.0 optional tessellate `angle` (degrees or compass, N=0) rotates the whole lattice about the frame centre; tiles generate over the rotated frame AABB then clip. Older pins reject angle. | `designs.layout.style` |
| **layout frame** / `frame` | Optional per-layer rectangle the layout fills, in `percent` of the canvas (default) or `pixel`. Fields: `x`, `y`, `width`, `height`, `format`. Omitted `frame` fills the canvas at (0, 0). Negative and oversized frames are allowed; only the outer canvas clips, except framed tessellate on engine 2.8.0+ and an explicit frame with a non-zero `transform.rotate` on engine 2.10.0+ which also clip to the frame. Size and line percent bases still use the canvas, not the frame. | `layers[].frame` |
| **layer transform** / `transform` | Optional per-layer content transform (engine 2.10.0). `rotate` is degrees clockwise from up, or a compass point (N=0). Rotates the layer's items about the frame centre for any layout. Layouts that fill the frame generate over the rotated frame AABB then clip. **Composition:** adds to tessellate `layout.angle`; per-item `designs.rotate` (or a rotation field) is the local angle in the rotated frame, so final item rotation is `localRotation + transform.rotate`. Omitted / 0 / N matches the unrotated layout. Older pins reject `transform.rotate`. | `layers[].transform.rotate` |
| `size` | Side length range `min`–`max`, in `percent` of `canvas-width`/`canvas-height`, or `pixel`. | `designs.size` |
| `palette` | The list of colors that `palette-*` bases pick from. Each entry is `#rrggbb` (weight 1) or `{ color, weight }` (engine 2.13.0). `palette-random` picks by cumulative weight; loop/selected modes use color order and ignore weights. Repeating a hex remains a valid equal-weight shorthand. | `designs.palette` |
| `fills`, `strokes` | Optional paint lists (engine 2.11.0), 1–8 entries, index 0 on the bottom. Same color bases as `fill` and `stroke`, plus per-paint `opacity` (0–1, default 1), `hidden`, optional `id`, and optional `label` (engine 2.12.0). A list replaces that side (`fill` or `stroke` must be `{basis:"none"}`). Visible fills draw first, then visible strokes, each as its own polygon on one triangle inset by the widest visible stroke. `hidden: true` skips the paint and its random draw. Streams are `seed:layerN:fill:<id|index>` and `seed:layerN:stroke:<id|index>` (line width uses `line:<id|index>`). Omit every `id` to key by array index; set `id` on every paint so a reorder keeps each stream. `match-stroke` copies the topmost visible stroke. `tone` shifts every paint of each targeted role. A colour `field` applies one lightness offset to every fill. `base.lock` `fill` applies only when `fills` is absent; `stroke` and `line` apply only when `strokes` is absent. Pins before 2.11.0 reject the lists. Preset: `paint-stack`. | `designs.fills`, `designs.strokes` |
| `layouts`, `sizes`, `palettes`, `rotates`, `lines`, `tones`, `placements`, `images` | Optional single-valued design lists (engine 2.12.0), 1–8 entries, index 0 on the bottom. Each entry may set `id`, `label`, and `hidden`. The **topmost visible** entry wins and replaces that singular field for generation; hidden entries stay in the recipe for toggling, reordering, and layer duplicate/import and do not change RNG streams or output. When every entry is hidden the singular field is used (`layout` / `size` / `palette` stay required as that fallback). `palettes` entries use `{ colors: (#rrggbb \| { color, weight })[] }` (weights need engine 2.13.0). Paint lists keep bottom-to-top stacking. `fields` stays a multi-target list, not variants. Pins before 2.12.0 reject these lists. Preset: `design-stack`. | `designs.layouts`, `designs.sizes`, `designs.palettes`, `designs.rotates`, `designs.lines`, `designs.tones`, `designs.placements`, `designs.images` |
| `fill`, `stroke` | Color inside and outline color. Bases: `none`, `defined`, `random`, `palette-selected` (first color), `palette-random`, `palette-loop`, `palette-loop-reverse`, `pixel` (sample the layer image at the triangle centre), `range` (`from` and `to` are `#rrggbb`; each triangle samples `t` on the OKLCH segment, short-way hue, engine 1.7.0+). Fill-only: `match-stroke` (copies the sampled stroke and draws no fill `t`. Discrete strokes fill only when that hex is in `colors`, else none. A `range` stroke is copied for every triangle on engine 2.0.0+; engine 1.7.0 left those interiors empty). | `designs.fill`, `designs.stroke` |
| `line` | Outline width. `width` is a fixed number, or `{ min, max }` sampled per triangle on `seed:layerN:line` (engine 1.6.0+; uniform on [min, max), same interval as `size`). `format` is `pixel` or `percent` of `size` (that triangle's sampled side), `canvas-width`, or `canvas-height`. A fixed number draws nothing from the line stream. `{ min, max }` with `min === max` matches that fixed number. Older pins accept only a number. | `designs.line` |
| `rotate` | Per-item angle, in degrees clockwise from pointing up (the apex), or a compass point (`N`, `NE`, `E`, `SE`, `S`, `SW`, `W`, `NW`). Equilateral triangles have 3-fold symmetry, so only rotation mod 120° is visible and the largest apparent tilt is 30° (NE looks like an inverted triangle tilted ~15°). For an obvious tilt use 15°, 30°, or 90°; pair rotation with a non-symmetric cue for a readable direction. Bases: `defined`, `random` (`min`–`max`), `values-random`, `values-loop`, `values-loop-reverse`. On engine 2.10.0+, this is the local angle in the layer's rotated frame: final rotation is `designs.rotate` (or a rotation field) plus `layers[].transform.rotate`. | `designs.rotate` |
| `image` | Optional embedded PNG for the `pixel` basis, `placement`, and `tone`. `source.type` is `data-uri`; `uri` is `data:image/png;base64,…`. `fit` is `cover` (default), `contain`, or `fill`. PNG only, non-interlaced, ≤ 512 KiB **decoded** (engine 2.3.0+; older pins still cap base64 character length at 524288), ≤ 1024×1024 px (one valid IHDR before decode; inflate is bounded). Missing or undecodable image is a hard error. Fit maps over the full canvas. | `designs.image` |
| `placement` | Optional rule for where triangles may land, from `image` (engine 2.1.0). `when` is a pixel condition: `match` a `color` (`#rrggbb` within OKLab tolerance) or a `channel` (`luminance`, `hsl-h`, `hsl-s`, `hsl-l`, `oklch-l`, `oklch-c`, `oklch-h`; hue wraps when min > max), and/or an `alpha` range. Omitted alpha ignores pixels with alpha below 128. The condition describes the pixels to avoid; invert: true flips it, so the triangle matches the described pixels instead. Default sample is the centre. Engine 2.4.0 adds `sample` (`centroid`, `vertices`, or `all`) so the whole triangle can be required inside the subject; engines before 2.4.0 reject `sample`. Engines before 2.4.0: a point outside a `contain` image never matches. Engine 2.4.0+: that point is transparent (alpha 0). `action` `skip` drops a match. `action` `retry` (layout `random` only) draws a new centre in the layer frame from `seed:layerN:placement`, up to `maxAttempts` (default 4), then skips if every attempt matches. Other draws still happen. Presets: `placement-skip-quadrant`, `placement-retry-subject`, `placement-sample-vertices`. Validation warns when a `contain` image letterboxes, and when `retry` omits `maxAttempts`. | `designs.placement` |
| `tone` | Optional pixel-conditional lightness shift on fill and/or stroke (engine 2.3.0). `when` reuses the placement `PixelCondition`, sampled at the triangle centre after colours resolve and after placement. `mode` `shift` (default) adds `amount` to OKLCH L; `proportional` adds `amount·Lp` where `Lp` is the sampled pixel's OKLCH L. `amount` is finite, non-zero, −1..1. `targets` defaults to `["fill"]` (also `stroke`, or both). Null colours stay null. No RNG. `match-stroke` binds against the untoned stroke, then tone applies. Preset: `tone-darken-quadrant`. Engines before 2.3.0 reject tone. | `designs.tone` |
| `field` | Optional per-layer array of position-based modulators (engine 2.5.0). Each entry has `type` `noise`/`radial`/`linear`/`wave`, one unique `target` (`size`, `rotation`, `colour`, `density`), and an output `range` with `min`/`max`. Type params: `scale` + `octaves` (noise), `centre` (radial), `angle` (linear and wave), plus `frequency` and `phase` (wave). Engine 2.14.0 wave fields accept `easing` set to `smootherstep` to slow the approach to peaks and troughs. Samples at the triangle centre in normalized canvas space (`x`,`y` in 0..1, top-left origin; that is `x / canvas.width` and `y / canvas.height` over the full canvas, not canvas pixels and not the layer frame) and always returns a value inside `range`. Engine 2.5.0 applies `target: "size"`: the value is in `size` units, clamped to `size.min`/`size.max`, then converted by the usual `format`/`basis` (stroke-fit still applies); a locked `size` wins. It also applies `target: "rotation"`: the value is the angle in degrees clockwise from up (the same units as `designs.rotate`), sets the angle absolutely, and replaces the rotate draw (`seed:layerN:rotate` is untouched); a locked `rotation` wins. It also applies `target: "colour"`: the value is an OKLCH lightness offset in `tone.amount` units, used as written, and applied through tone's 2.3.0 shift mapping to the fill (tone's default target) after colours and placement resolve; C and h are kept, null fills stay null, a matching `tone` applies on top, and a locked `fill` wins. Hue is unchanged because tone's mapping is lightness-only. It also applies `target: "density"`: the value is a keep probability, clamped to [0, 1] (0 keeps none, 1 keeps all). Each slot draws one uniform from `seed:layerN:field` after the field salts and is culled when the draw is below `1 - keep`; density runs after placement (including retry and `sample` containment), so a culled slot still consumed its position/placement draws and still counts against the declared item count and 200,000 budget. A pinned item with a locked `position` is never culled. Colour and density fields still apply under tessellate, which fixes only size and rotation. One salt per field comes from `seed:layerN:field` (only when fields exist); noise uses it, then a density field draws one per slot from the same stream. Locked traits from `recipe.base` (`base.lock`, PAT-134) always win: locked `size`, `rotation`, or `fill` overrides its field, and a locked `position` is never density-culled. Pins before 2.5.0 reject the field with `requires engine 2.5.0`. Start from `fields-flow-gradient` (all four types and targets) or the focused `fields-noise-size`, `fields-radial-rotation`, `fields-linear-colour`, and `fields-wave-density` presets. | `designs.fields[]`; `evaluateField()` |
| **seed** | A string that fixes every random choice in a roll. Random by default; saved so a roll can be rebuilt. | `generate(recipe, seed)` |
| **stream** | One seeded random sequence per layer and design (`seed:layer0:fill`), so changing fill randomness never moves positions. Frozen per engine. | `createStream()` in `src/engines/rng-v{x}-{y}-{z}.ts` |
| **roll** | One run of a recipe with one seed, and its image. Saved rolls keep the seed, pinned engine version, full-size PNG, and (from engine 2.2.0) the resolved scene JSON. Older rows may have a null scene. The MCP `roll` tool stores each roll unless `save` is false. An inline recipe with no name is stored as `untitled-` plus a short hash of the parsed recipe. Optional `parentRollId` stores the roll as a child of another roll. The hosted feed lists every stored roll, roots and children. | `roll` command/tool; `rolls` table; `/rolls` |
| **sequence** | PNG frames, or a video/GIF via ffmpeg, drawn through one recipe layer at one base seed and one exact engine pin. CLI writes ordered PNG frames and `sequence.json` on disk. `--seed-mode stable` (default) uses one seed for every frame; `--seed-mode boil` derives a deterministic seed per frame. Optional `--chain-base first\|previous` with `--lock` pins traits from frame 0 or the previous frame (engine 2.2.0). The hosted MCP `sequence` tool takes inline base64/data-URI/https frames (caps apply), returns ephemeral PNGs or one GIF, and does not store rolls; it accepts the same `chainBase` / `lock` pair. | `sequence` command/tool |
| **boil vs stable** | The two `sequence` seed modes over the same source frames. **Stable** reuses one seed for every frame, so triangle position, size, and rotation hold still and only pixel sampling changes. **Boil** derives a new deterministic seed per frame from the base seed and frame index, so geometry re-rolls each frame (the classic line-boil look). The same boil command always reproduces the same frames. Boil cannot be combined with `--chain-base` / `--lock`, because locking traits across frames contradicts re-seeding. | `--seed-mode`; `frameSeed()` in `src/sequence/seed-mode.ts` |
| **loop** | A `triangle loop` run walks one numeric recipe path through evenly spaced values at one seed and one exact engine pin, writing `frame-NNNN.png` plus `sequence.json`. By default the end is excluded (`from + (to - from) * i / frames`), so a **periodic** value such as a `wave` field `phase` from 0 to 1 closes seamlessly back onto frame 0; `--no-loop` includes the end for a finite walk. A periodic loop is not **ping-pong** (encode plays a finite sequence forward then backward, endpoints not repeated) and not the parked animation timeline (PAT-113: keyframes and easing). | `loop` command; `loopValues()` in `src/sequence/run-loop.ts` |
| **encode** | Turn a `sequence` directory into `sequence.gif`, `sequence.mp4`, and/or `sequence-youtube.mp4`. GIF is pure JS; MP4 needs ffmpeg. Does not re-render or use the database. `--ping-pong` plays frames forward then backward (endpoints not repeated) by reordering the encoder input only. `--youtube` is opt-in and writes an H.264 High 5.1, BT.709, closed-GOP file with `+faststart`; `--loop-hours` / `--loop-repeats` then make a **stream-copy loop** of it. | `encode`; `chooseKeyint()` in `src/sequence/encode-youtube.ts` |
| **closed GOP** | A group of pictures whose first frame is an IDR keyframe and whose following frames never reference frames before it. `encode --youtube` uses `-g K -keyint_min K -sc_threshold 0` plus `x264-params open-gop=0:scenecut=0`, where `K` divides the loop's output frame count (15 at 30 fps, 12 at 24 fps). The closed grid keeps the last-to-first seam clean without a re-encode. | `chooseKeyint()` in `src/sequence/encode-youtube.ts` |
| **stream-copy loop** | Expand a short encoded loop into a long file by repeating it with ffmpeg's concat demuxer and `-c copy`, so nothing is re-encoded. `encode --loop-hours h` (or `--loop-repeats n`) writes `sequence-youtube-<h>h.mp4` (or `-<n>repeats.mp4`) from `sequence-youtube.mp4`; audio is copied too. `loopSeconds = outputFrameCount / outputFps`, and `repeats = ceil(hours × 3600 / loopSeconds)`. | `encodeYoutubeLongLoop()`; `planLoopRepeats()` |
| **batch** | A named set of recipe variations generated from one spec for review. Each saved roll records the knobs changed from the base. | `batch` command and `runBatch()` in `src/batch/` |
| **sweep** | Hold one seed and vary one recipe JSON path across a comma-separated list of values. Writes one PNG per value plus a labeled contact-sheet PNG on disk. Ephemeral: no rolls are saved. 1D only; accepts a recipe file or a stored recipe (whose pin is used). | `sweep` command; `sweep()` in `src/sweep/` |
| **scene** | The engine's output: canvas plus a list of **items**, one per triangle, with exact `x`, `y`, `size`, `rotation`, `fill`, `stroke`, `lineWidth`. Engine 2.2.0 also stamps a stable `id` (`${seed}:L${layer}:I${index}`). Multi-layer or non-default `opacity`/`blend` also stamps `layers: [{ index, name?, opacity, blend }]`. | `Scene`, `SceneItem` in `src/scene.ts` |
| **base** | Optional recipe field that starts generate from a previous resolved scene and pins chosen **lock** traits per matched item (engine 2.2.0). Shape: `{ scene, lock, ids? }`. Hosted MCP `roll` / `sequence` and `POST /api/rolls` also accept `{ rollId, lock, ids? }`; the boundary loads that stored roll's `scene_json` and passes an inline `scene` to generate (exactly one of `scene` or `rollId`). Match is by item `id` / layer+index slot, never array position alone. Unlocked traits (including pixel sampling) generate as usual. Engines before 2.2.0 reject `base`; rolls saved before 2.2.0 have no stored scene to load. | `recipe.base` in `schema-v1.ts`; CLI `--base` / `--lock`; `resolveRecipeBase` |
| **lock** | The list of traits copied from `base.scene` for matched items: `position`, `size`, `rotation`, `fill`, `stroke`, `line`. A locked trait skips its RNG stream draw for that item (skip rule); streams stay independent per trait. | `recipe.base.lock`; sequence `--lock` |
| **render** | Draw a scene as SVG (`renderSvg`, frozen per `scene.engineVersion`) or PNG (`renderPng`, via resvg). SVG is part of historical identity; PNG bytes follow this lockfile's rasterizer. Rendering never makes random choices. | `src/engines/svg-v*.ts`; `src/render/render-png.ts` |
| **generate** | The pure function `recipe + seed + engineVersion → scene`. Default engine is this build; a stored pin selects a retained implementation. "Roll" is the user-facing word for generate + render. | `src/generate.ts`; `src/engines/` |
| **preset** | A ready-made recipe to start from (`green-field`, `grid-minimal`). | `listPresets()`; `fixtures/recipes/v1/` |
| **import** | Convert a legacy editor sketch (`sketches/*.json`) into a recipe. Legacy-only features are dropped or approximated with named warnings; nothing is stored unless the CLI is given `--save`. | `sketchDocumentToRecipe()`; `triangle import` |

## Keeping art

| Term | Means | In code |
| ---- | ----- | ------- |
| **store** | The SQLite file holding recipes, revisions, rolls, named saved designs, hosted-web `users` / `connections` / `sessions`, and the Studio selling tables. Default `data/art.sqlite`; override with `--db` or `ART_DB_PATH`. Copy it to move everything; `npm run backup` snapshots it. Recipe/roll APIs: `openStore()` / `RecipeStore` in triangle-core. Hosted Studio/auth/share/saved-design APIs: `openAppStore()` / `AppStore` in `server/persistence/` (PAT-245). | `openStore()`, `openAppStore()`, `RecipeStore`, `AppStore`, `AuthStore`, `ArtworkStore`, `SavedDesignStore` |
| **saved design** | A reusable named library entry stored outside recipe JSON. Typed by `kind`. v1 implements only `palette`; later kinds (`design-group`, `layer`, `layer-group`) share the same tables. | `saved_designs`, `SavedDesignStore` (`server/persistence/`) |
| **named palette** | A saved design with `kind: "palette"`: a name plus an ordered `#rrggbb` list. Apply as an unlinked copy (default) or a live link. | `save-palette` / `save_palette`; `designs.palette` still holds the hex snapshot |
| **live link** | A store binding from a recipe layer to a named palette, kept in `saved_design_links` (not in the recipe schema). Later palette edits can push a new recipe revision with updated hexes; already-saved rolls keep their old snapshotted colors. | `saved_design_links`; `apply-palette --link` / `apply_palette` `mode: "link"` |
| **save** | Store a recipe under its `name`. Saving changed JSON adds a revision; saving identical JSON does nothing. | `saveRecipe()`; `save` / `save_recipe` |
| **revision** | One saved state of a recipe, numbered 1, 2, 3… History is a straight line: no branches. Never edited after saving. Each revision is pinned to an exact engine SemVer. | `recipe_revisions` |
| **starred** | A roll you marked as a keeper. Your "grid" is the starred rolls. | `rolls.starred`; `star` / `star_roll` |
| **export** | Write a stored recipe as JSON (`export`) or a roll as PNG/SVG (`export-roll`, `get_roll_image`, `/api/rolls/:id.png|.svg`). Resize uses the roll's pinned engine. Image export goes through one `exportRoll()` orchestrator shared by CLI, HTTP, and MCP. | CLI / MCP / `exportRoll` |
| **print export** | Export-only physical size on an existing roll: preset (`8x10`, `11x14`, `12x18`, `16x20`, `18x24`, `24x36`, `mug-11oz`, `iphone-case`, `sticker-5x5`, `a4`, `a3`) or custom width × height, with `units` (`in`/`mm`) and `orientation` (`portrait`/`landscape`, swapping the trim), × DPI → pixels, optional 0.125 in bleed and crop marks. Printful masters live in `PRINTFUL_EXPORT_PRESETS` (shared Export Sheet on Rolls / Lab / Studio). The SVG root uses real units. Stored recipe, scene, and canvas are unchanged; art is fitted inside the trim (never an upscale of the stored preview). One `resolvePrintSize` normalizer feeds CLI, HTTP, and MCP via `exportRoll`. PNG rasterization is capped at `PRINT_PNG_MAX_PIXELS` so oversized jobs fail clearly; master SVG still downloads. | `PRINT_PRESETS`, `PRINTFUL_EXPORT_PRESETS`, `resolvePrintSize`, `renderPrintSvg`, `exportRoll` |
| **plot SVG** | Outlines-only SVG for pen plotters and print separation. `renderPlotSvg(scene)` groups each triangle edge by ink (stroke, else fill), dedupes shared edges within an ink using a snap tolerance, stitches the rest into trails, and greedily orders them by nearest endpoint. One `<g>` per ink with Inkscape layer attrs; no fills or hatching. No hidden-line/occlusion removal, so overlapping random layouts show stacked outlines; grid and tessellate are the intended audience. CLI `--plot` on `roll` / `export-roll`; optional `widthIn`/`heightIn` switch the SVG size attributes to inches. | `renderPlotSvg` in `src/render/render-plot-svg.ts` |
| **share** | Opt-in unlisted link to one roll at `/s/<slug>`. The slug is the capability: signed-out GETs can read the stored PNG. `includeRecipe` also exposes the seed and recipe JSON on the page. Unpublishing deletes the share row, so the slug 404s; the roll and PNG are never rewritten. No public index. | `roll_shares`; `/shares`; `/s/:slug` |
| **pinned engine** | Exact engine SemVer stored on a revision and on each roll. Not present in portable recipe JSON. Re-render dispatches to that retained implementation; a missing version errors. | `engine_version`; `generate(recipe, seed, engineVersion)` |
| **thread** | The tree of rolls linked by `parentRollId`. A root has no parent. Re-roll adds a child with a new seed. Recipe history stays a straight line of revisions. | `rolls.parent_roll_id`; `GET /api/rolls/:rollId/thread` |
| **flipbook** | Lab playback of a thread's stored PNGs in thread order (root-to-focused ancestors, then the focused roll and its replies). Play/pause, fps, loop, ping-pong, scrub, and step. Ping-pong plays forward then backward for a seamless loop and is disabled for threads with two or fewer frames. It reads `/api/rolls/:id.png`; it never re-rolls, re-renders, or writes a roll. A one-roll thread shows a still. | `ThreadFlipbook` in `src/features/lab/` |
| **child roll** | A roll whose parent is another roll. Same recipe unless a later edit appends a revision. Re-roll on the site, or MCP `roll` with `parentRollId` and save left on. | `parent_roll_id` |
| **unresolved pin** | Backfill sentinel when a pre-pinning revision cannot be pinned: 1.1.0 rolls on a non-`match-stroke` recipe, mixed or unavailable roll engines, or `match-stroke` with non-1.1.0 rolls. Generate/roll errors until an explicit upgrade. | `unresolved`; `UnresolvedEnginePinError` |
| **upgrade** | Opt-in copy of a revision or roll onto a new pin. Originals stay unchanged. An upgraded roll is a child of the source and keeps the source seed. | `upgrade`, `upgrade-roll`; `upgrade_recipe`, `upgrade_roll` |

## Selling (Studio)

A roll is still the artwork. These rows only reference `rolls.id`; none of them copies seed, engine, PNG, or recipe JSON.

| Term | Means | In code |
| ---- | ----- | ------- |
| **artwork** | The sell-side view of one roll at `/artworks` and `/artworks/:rollId`. Provenance is read from the roll row; curation notes live on the roll; variants and selling rows reference it. Not a second artwork table. | `rolls` + `artwork_variants`; `ArtworkStore` (`server/persistence/`) |
| **curation notes** | Free-text selection, authorship, and copyright notes entered by hand for posting or listing. | `rolls.curation_notes` |
| **file variant** | Metadata for a file made from an artwork: label, pixel width/height, aspect ratio, print size, DPI. No second PNG blob. | `artwork_variants` |
| **collection** | A style series; many-to-many with rolls. Carries hand-entered tags and listing SEO keywords. Deleting it never deletes a roll. | `collections` (`tags`, `keywords`), `collection_rolls` |
| **offer** | A sellable pack built from one or more rolls, with format (`digital`/`physical`), license (`personal`/`commercial`), standard size set, optional compliance status, and base price in cents. | `offers`, `offer_rolls` |
| **publication** | One offer or one roll on one channel: type (`sale`/`promo`), channel, URL, status, dates, price/fees/net, visits, favorites, orders, clicks, referral tag, notes. A promo links to the offer it advertises. Entered by hand; no storefront sync. | `publications` |
| **campaign** | A hand-run test of one offer across several creative angles. Holds hypothesis, shared metric label, status (`draft`/`active`/`completed`), optional dates/notes, and an optional declared winner variant. Deleting it never deletes the offer, rolls, or publications. | `campaigns` |
| **creative variant** / **offer angle** | One packaging of a campaign's offer: angle name, channel, copy, optional featured roll (must sit on that offer), optional artwork-variant metadata, manual metric value, result (`pending`/`pass`/`fail`), optional landing slug for the public `/o/:slug` page, and optional links to publications (reference numbers only). | `campaign_variants`, `campaign_variant_publications` |
| **landing** | Public marketing page at `/o/:slug` for one creative variant. Wordmark-only chrome (no signed-in shell). Shows featured artwork, copy, offer facts, and a CTA through `/go/:publicationId`. Live when `landingPublished` and the campaign is `active`/`completed`; drafts 404 signed-out and preview with a banner when signed in. | `/o/:slug`, `/o/:slug/image.png` |
| **Studio dashboard** | `/dashboard` rollups of hand-entered publication fields: net revenue, paid orders, live count, conversion, and offer/collection/referral breakdowns. Never invents numbers; visits 0 shows an empty conversion state. Links to Campaigns; campaign rollups are later work. | `computeDashboardMetrics`, `PublicationsApi.dashboardMetrics` |
| **Studio funnel** | Manual-first analytics loop: attributed `$pageview` → `storefront_click_out` (public `/go/:publicationId`) → `order_logged` (when publication `orders` increases). Shared props omit PII and full destination URLs; breakdown by `publication_id` / `offer_id` / `referral_tag`, not unique-user stitching. | `shared/posthog/funnel.ts`, `server/posthog.ts`, `GET /go/:publicationId` |


## Versions: six different things

Never say just "version". Full rules: `versioning` skill.

| Term | Tracks | Changes when |
| ---- | ------ | ------------ |
| `schemaVersion` | Recipe shape. Inside every recipe (currently `1`). | A recipe field is renamed, removed, or changes meaning. Old recipes are migrated on read, never rewritten. |
| `engineVersion` | What a recipe + seed produces (semver, currently `2.14.0`). Pinned on every revision and roll. | Major: the same seed now draws something different. Existing pins never change. |
| `sceneVersion` | Scene shape (currently `1`). | A scene field is renamed or changes unit. |
| DB migration | SQLite tables. | A table, column, or index changes (Drizzle, `packages/triangle-core/migrations/`). |
| tool contract | CLI / MCP inputs and outputs. | A command or tool's arguments or results change shape. |
| revision | A recipe's content history (above). Not a version of the software. | You save a changed recipe. |

## Ways in

| Term | Means |
| ---- | ----- |
| **CLI** | `npm run triangle -- <command>`. Commands: `engines`, `validate`, `draft`, `tweak`, `import`, `save`, `roll`, `sequence`, `loop`, `sweep`, `batch`, `encode`, `recipes`, `rolls`, `star`, `unstar`, `export`, `export-roll`, `upgrade`, `upgrade-roll`, `palettes`, `palette`, `save-palette`, `rename-palette`, `delete-palette`, `apply-palette`. `engines --json` lists the release catalog. Entry: `packages/triangle-core/src/cli.ts`; commands live under `packages/triangle-core/src/cli/`. |
| **MCP server** | `triangle`, configured in `.cursor/mcp.json` (stdio) or `POST /mcp` on the hosted app (Streamable HTTP, `Authorization: Bearer`). Tools: `list_presets`, `validate_recipe`, `draft_recipe`, `tweak_recipe`, `roll`, `sequence`, `save_recipe`, `list_recipes`, `get_recipe`, `list_rolls`, `star_roll`, `get_roll_image`, `upgrade_recipe`, `upgrade_roll`, `list_palettes`, `get_palette`, `save_palette`, `rename_palette`, `delete_palette`, `apply_palette`. `roll` saves unless `save` is false. An unnamed inline recipe is stored as `untitled-<hash>`. `parentRollId` stores a child roll when save is true. `sequence` is ephemeral (no rolls); requires an exact `engineVersion` pin; optional `encode: "gif"`. Prompt `make-art` mirrors the guide. Roll PNG/SVG are **resources** at the app's `/api/rolls/<id>.png` and `.svg`; `roll` / `get_roll_image` return `resource_link` blocks. Source: `packages/triangle-mcp/src/create-server.ts` (assembler) plus `tools/{recipe,roll,sequence,palette}.ts`. |
| **rolls feed** | Hosted library of every stored roll, newest first, at `/rolls`, with `/rolls/starred` for the starred channel and `/rolls/:rollId` for one roll and its thread. Filters are query params; the channel is the path. | `src/routes/rolls._index.tsx`, `src/routes/rolls.starred.tsx` |
| **shared list** | Signed-in list of live share links at `/shares`. Copy, open, change the recipe/seed opt-in per roll, or unpublish. There is no public version of this list. | `src/routes/shares.tsx`, `src/routes/s.$slug.tsx` |
| **Lab** | The signed-in canvas at `/lab`. Grouped recipe controls, a live SVG preview, Save roll, Save & re-roll, and a thread flipbook. Opening a roll does not change it until one of those writes. | `src/routes/lab.tsx`; inspector shell `src/features/lab/lab-controls.tsx` + focused groups under `src/features/lab/controls/` |
| **session** (hosted web) | A row in `sessions` plus an httpOnly cookie. Not an MCP session. Created after GitHub OAuth as the allowlisted user. `AuthStore` (`server/persistence/`). |
| **connection** | A GitHub identity (`provider_name` + `provider_id`) linked to a `users` row. Epic Stack's word. |
| **guide** | A walkthrough in `docs/guides/<name>/` whose images are real rolls from a manifest (`guide.json`). Re-render with `npm run guide:render`. |

## Proving it works

| Term | Means |
| ---- | ----- |
| **verify** | `npm run verify`: structure check, lint, typecheck, and all test suites. Required before work is done. |
| **SENTRY_DSN** | Fly secret. Hosted Sentry project DSN. Unset locally and in CI so the SDK no-ops. Ops: [`ops-sentry.md`](ops-sentry.md). |
| **incident-fix PR** | A PR a cloud agent opened from a Sentry issue, targeting `dev`, labeled `self-heal`. Never merged without the owner. Plan: [`plans/self-healing.md`](plans/self-healing.md). |
| **fixture** | A recipe kept forever per `schemaVersion` (`fixtures/recipes/v{n}/`) to prove old recipes still load. Never edited or deleted. |
| **golden** | A committed SVG of a fixture rolled with seed `golden` (`test/__goldens__/`). A changed golden is a bug or an engine major bump. |

## Say this, not that

| Say | Not | Why |
| --- | --- | --- |
| recipe | sketch, artwork, draft, config | "Sketch" is the legacy editor's document. |
| Lab | editor, tweak mode | The legacy editor is the Three.js sketch page. Lab is the recipe canvas. |
| revision | version, branch, draft | "Version" already means six things; recipe history has no branches. A roll thread is a separate tree. |
| child roll, thread | branch, reply | Recipe revisions stay linear. A new roll under another roll is a child in a thread. |
| roll | variation, render, generation, output | A roll is recipe + seed. Rendering is only the drawing step. |
| sequence | timeline, keyframes | A sequence is frames in and frames out at one locked seed. A time axis is a different feature. |
| flipbook | animation, timeline | A flipbook loops the stored stills of a roll thread. It makes no new frames and has no keyframes. |
| seed | random state, id | |
| design | attribute, property, setting | Original project's word, and the recipe key. |
| basis | mode, type, strategy | The recipe key. |
| starred | favorite, pinned, liked | Matches the column and command. |
| named palette / saved design | palette preset, swatch library | Store terms; recipe `palette` is still the hex list on the layer. |
| live link | palette reference in recipe JSON | Links stay outside the recipe schema so rolls snapshot hexes. |
| pinned engine | certified pair, compatible engine | Resize runs the exact retained implementation; there is no certified-pair substitution. |
| artwork (Studio only) | artwork (for a piece in creative work) | Studio's sell-side name for one roll. Everywhere else, say roll. |
| `values-random` (engine) | `visible-random` | The original project and legacy editor say `visible-*`. Recipes use `values-*`. |

## How names are spelled

| Where | Style | Example |
| ----- | ----- | ------- |
| Recipe and scene JSON keys | camelCase | `schemaVersion`, `lineWidth` |
| Enum values (bases, formats) | kebab-case | `palette-loop-reverse`, `canvas-width` |
| SQLite tables and columns | snake_case | `recipe_revisions.engine_version` |
| MCP tool names | snake_case verb_noun | `star_roll` |
| CLI commands and flags | kebab-case | `export-roll --width` |
| Files under `src/`, `shared/`, `server/`, `packages/` | kebab-case | `recipe-store.ts` |
| TypeScript exports | PascalCase types, camelCase functions | `RecipeStore`, `openStore`, `AppStore`, `openAppStore` |

## Legacy editor terms

Only needed when working in `src/`, `shared/`, or `server/`. Details: `canvas-sketch-vibe` skill.

| Term | Means |
| ---- | ----- |
| **sketch** | A `SketchDocument` saved as `sketches/{id}.json`. No version field. |
| **sketch type** | A built-in generator, e.g. `triangleField`, `imageTriangleMosaic` (`shared/sketch/constants.ts`). |
| `editorMode` | `form` (inspector fields), `script` (custom code), or `json` (raw document). |
| Focus / Board | The two preview views: one sketch large, or every saved sketch on a pan/zoom board. |
| `sourceImages` | Images attached to a layer in the legacy editor. The engine's equivalent is `designs.image` (embedded PNG data URI). |
| `tone` | Optional layer field in the legacy editor: the same pixel-conditional lightness shift as recipe `designs.tone` (engine 2.3.0+), applied to sampled fill/stroke in the Three.js preview. Cleared when the last source image is removed. |
| `/new` default | `sketches/examples/default-new-sketch.json`, kept in sync with `npm run sync:default-new-sketch`. |

## Back in after a break

1. `nvm use && npm install && npm run verify`
2. Read [`docs/guides/first-image/`](guides/first-image/README.md) and make one image.
3. Check open work: the checklist in [`docs/plans/headless-recipe-engine.md`](plans/headless-recipe-engine.md), the watchlist in [`docs/tech-decisions.md`](tech-decisions.md), and `git log --oneline -15`.
4. Working with an agent: point it at `AGENTS.md`. It routes to the right skill.
