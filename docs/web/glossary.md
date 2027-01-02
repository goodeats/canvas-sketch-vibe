# Glossary

The words Canvas Sketch Vibe uses, each meaning one thing across the app, the
CLI, and MCP. The one-minute version explains the whole system; the tables are a
lookup.

## The one-minute version

You start with a **recipe**: a description of a piece by rules and ranges, not
by placing a single triangle ("700 triangles, 4–11% of the width, navy and pink,
pointing up or down"). You **roll** it: the engine picks a random **seed**, makes
every random choice from that seed, and gives you a **scene** (the exact list of
triangles), drawn as SVG or PNG. Roll again and you get a new arrangement with
the same feel.

In the app, [Lab](/lab) is where you edit the recipe and roll it. Keep the good
ones: **save** the roll (recipe, seed, pinned engine, and PNG), **star** your
favorite, and **export** it at any size. The same recipe, seed, and pinned engine
always rebuild the same piece, so a starred roll can be re-rendered at print size
later.

```text
recipe JSON ──roll (seed)──▶ scene ──render──▶ SVG / PNG
     │                         │
   save                     save roll ──▶ star ──▶ export
     ▼                         ▼
 revision 1, 2, 3…       rolls in the hosted library
```

You can also drive the same engine from an agent through the **MCP server** or
from the terminal with `npm run triangle -- …`. The app, MCP, and CLI all call
the engine in `packages/triangle-core/`.

## Making art

| Term | Means | In code |
| ---- | ----- | ------- |
| **recipe** | JSON describing a piece by rules and ranges, not by positions. The thing you edit. | `recipeV1` in `src/recipe/schema-v1.ts`; `parseRecipe()` |
| **canvas** | Recipe's `width`, `height` (pixels), and `background` color. | `recipe.canvas` |
| **layer** | One set of designs drawn over the canvas. v1 allows 1–8 independent layers (no inheritance). Layers paint bottom to top. Optional `opacity` (0–1, default 1), `blend` (`normal`, `multiply`, `screen`, default `normal`), and `frame` (layout rectangle). Streams are keyed by layer index (`seed:layerN:*`); reordering layers changes those streams. Engine 1.2.0+ caps the sum of drawn polygons across layers at 200,000 (one per triangle, or one per visible paint on engine 2.11.0); older pins keep historically valid grids. | `recipe.layers[]` |
| **design** | One aspect of how a layer's triangles are drawn. A layer has eight: `template`, `layout`, `size`, `palette`, `fill`, `stroke`, `line`, `rotate`, plus optional `image`, optional `placement`, optional `tone`, optional `fields`, optional `fills`, and optional `strokes`. Engine 2.12.0 also accepts optional stacked variants `layouts`, `sizes`, `palettes`, `rotates`, `lines`, `tones`, `placements`, and `images` (topmost visible wins; paints still stack). | `layer.designs` |
| **basis** | Which rule a design uses, e.g. fill `palette-random` vs `defined`. Names come from the original project. | `basis` field |
| `template` | The shape. Only `triangle` (equilateral) today. | `designs.template.shape` |
| `layout` | Where triangles go: `random` (a `count` scattered), `grid` (`rows` × `columns`), or `tessellate` (an edge-sharing tessellation of alternating up/down triangles, `columns` across; fixes side and rotation, so `size` is ignored and `rotate` must stay `defined` 0 or compass `N`; engine 1.5.0+), or `sierpinski` (classic gasket: one frame-fitted equilateral root, depth-first cells, item count `3^depth`, default depth 4; fixes side and rotation the same way; engine 2.15.0+; older pins reject it), inside the layer's **layout frame**. Structured layouts give triangle N a stable cell index: it keeps that cell across frames and, at jitter 0, across seeds. Engine 2.6.0 adds optional `jitter` (0..1): 0 or omitted is exact cell placement, and a positive value blends the cell centre toward a seeded random point (drawn from `seed:layerN:position` only when jitter is above 0) without changing N, colours, size, or rotation. Older pins reject jitter. Engine 2.8.0 clips framed tessellate layers to the frame so edge tiles do not spill past it. Engine 2.9.0 optional tessellate `angle` (degrees or compass, N=0) rotates the whole lattice about the frame centre; tiles generate over the rotated frame AABB then clip. Older pins reject angle. | `designs.layout.style` |
| **layout frame** / `frame` | Optional per-layer rectangle the layout fills, in `percent` of the canvas (default) or `pixel`. Fields: `x`, `y`, `width`, `height`, `format`. Omitted `frame` fills the canvas at (0, 0). Negative and oversized frames are allowed; only the outer canvas clips, except framed tessellate on engine 2.8.0+ which also clips to the frame. Size and line percent bases still use the canvas, not the frame. | `layers[].frame` |
| `size` | Side length range `min`–`max`, in `percent` of `canvas-width`/`canvas-height`, or `pixel`. | `designs.size` |
| `palette` | The list of colors that `palette-*` bases pick from. Each entry is `#rrggbb` (weight 1) or `{ color, weight }` (engine 2.13.0). `palette-random` picks by cumulative weight; loop/selected modes use color order and ignore weights. Repeating a hex remains a valid equal-weight shorthand. | `designs.palette` |
| `fill`, `stroke` | Color inside and outline color. Bases: `none`, `defined`, `random`, `palette-selected` (first color), `palette-random`, `palette-loop`, `palette-loop-reverse`, `pixel` (sample the layer image at the triangle centre), `range` (`from` and `to` are `#rrggbb`; each triangle samples `t` on the OKLCH segment, short-way hue, engine 1.7.0+). Fill-only: `match-stroke` (copies the sampled stroke and draws no fill `t`. Discrete strokes fill only when that hex is in `colors`, else none. A `range` stroke is copied for every triangle on engine 2.0.0+; engine 1.7.0 left those interiors empty). | `designs.fill`, `designs.stroke` |
| `fills`, `strokes` | Optional paint lists (engine 2.11.0), 1–8 entries, index 0 on the bottom. Same color bases as `fill` and `stroke`, plus per-paint `opacity` (0–1, default 1), `hidden`, optional `id`, and optional `label` (engine 2.12.0). A list replaces that side (`fill` or `stroke` must be `{basis:"none"}`). Visible fills draw first, then visible strokes, each as its own polygon on one triangle inset by the widest visible stroke. Streams are `seed:layerN:fill:<id|index>` and `seed:layerN:stroke:<id|index>`. Omit every `id` to key by array index; set `id` on every paint so a reorder keeps each stream. `match-stroke` copies the topmost visible stroke. `tone` shifts every paint of each targeted role. A colour `field` applies one lightness offset to every fill. Pins before 2.11.0 reject the lists. Preset: `paint-stack`. | `designs.fills`, `designs.strokes` |
| `layouts`, `sizes`, `palettes`, `rotates`, `lines`, `tones`, `placements`, `images` | Optional single-valued design lists (engine 2.12.0), 1–8 entries, index 0 on the bottom. Each entry may set `id`, `label`, and `hidden`. The **topmost visible** entry wins and replaces that singular field for generation; hidden entries stay in the recipe for toggling, reordering, and layer duplicate/import and do not change RNG streams or output. When every entry is hidden the singular field is used (`layout` / `size` / `palette` stay required as that fallback). `palettes` entries use `{ colors: (#rrggbb \| { color, weight })[] }` (weights need engine 2.13.0). Paint lists keep bottom-to-top stacking. `fields` stays a multi-target list, not variants. Pins before 2.12.0 reject these lists. Preset: `design-stack`. | `designs.layouts`, `designs.sizes`, `designs.palettes`, `designs.rotates`, `designs.lines`, `designs.tones`, `designs.placements`, `designs.images` |
| `line` | Outline width. `width` is a fixed number, or `{ min, max }` sampled per triangle on `seed:layerN:line` (engine 1.6.0+; uniform on [min, max), same interval as `size`). `format` is `pixel` or `percent` of `size` (that triangle's sampled side), `canvas-width`, or `canvas-height`. A fixed number draws nothing from the line stream. `{ min, max }` with `min === max` matches that fixed number. Older pins accept only a number. | `designs.line` |
| `rotate` | Angle, in degrees clockwise from pointing up (the apex), or a compass point (`N`, `NE`, `E`, `SE`, `S`, `SW`, `W`, `NW`). Equilateral triangles have 3-fold symmetry, so only rotation mod 120° is visible and the largest apparent tilt is 30° (NE looks like an inverted triangle tilted ~15°). For an obvious tilt use 15°, 30°, or 90°; pair rotation with a non-symmetric cue for a readable direction. Bases: `defined`, `random` (`min`–`max`), `values-random`, `values-loop`, `values-loop-reverse`. | `designs.rotate` |
| `image` | Optional embedded PNG for the `pixel` basis, `placement`, and `tone`. `source.type` is `data-uri`; `uri` is `data:image/png;base64,…`. `fit` is `cover` (default), `contain`, or `fill`. PNG only, non-interlaced, ≤ 512 KiB **decoded** (engine 2.3.0+; older pins still cap base64 character length at 524288), ≤ 1024×1024 px (one valid IHDR before decode; inflate is bounded). Missing or undecodable image is a hard error. Fit maps over the full canvas. | `designs.image` |
| `placement` | Optional rule for where triangles may land, from `image` (engine 2.1.0). `when` is a pixel condition: `match` a `color` (`#rrggbb` within OKLab tolerance) or a `channel` (`luminance`, `hsl-h`, `hsl-s`, `hsl-l`, `oklch-l`, `oklch-c`, `oklch-h`; hue wraps when min > max), and/or an `alpha` range. Omitted alpha ignores pixels with alpha below 128. The condition describes the pixels to avoid; invert: true flips it, so the triangle matches the described pixels instead. Default sample is the centre. Engine 2.4.0 adds `sample` (`centroid`, `vertices`, or `all`) so the whole triangle can be required inside the subject; engines before 2.4.0 reject `sample`. Engines before 2.4.0: a point outside a `contain` image never matches. Engine 2.4.0+: that point is transparent (alpha 0). `action` `skip` drops a match. `action` `retry` (layout `random` only) draws a new centre in the layer frame from `seed:layerN:placement`, up to `maxAttempts` (default 4), then skips if every attempt matches. Other draws still happen. Presets: `placement-skip-quadrant`, `placement-retry-subject`, `placement-sample-vertices`. Validation warns when a `contain` image letterboxes, and when `retry` omits `maxAttempts`. | `designs.placement` |
| `tone` | Optional pixel-conditional lightness shift on fill and/or stroke (engine 2.3.0). `when` reuses the placement `PixelCondition`, sampled at the triangle centre after colours resolve and after placement. `mode` `shift` (default) adds `amount` to OKLCH L; `proportional` adds `amount·Lp` where `Lp` is the sampled pixel's OKLCH L. `amount` is finite, non-zero, −1..1. `targets` defaults to `["fill"]` (also `stroke`, or both). Null colours stay null. No RNG. `match-stroke` binds against the untoned stroke, then tone applies. Preset: `tone-darken-quadrant`. Engines before 2.3.0 reject tone. | `designs.tone` |
| `fields` | Optional per-layer array of position-based modulators (engine 2.5.0). Each entry has `type` `noise`/`radial`/`linear`/`wave`, one unique `target` (`size`, `rotation`, `colour`, `density`), and an output `range` with `min`/`max`. Type params: `scale` + `octaves` (noise), `centre` (radial), `angle` (linear and wave), plus `frequency` and `phase` (wave). In engine 2.14.0 and later, a wave can set `easing` to `smootherstep` to slow down near its peaks and troughs. Samples at the triangle centre in normalized canvas space (`x`,`y` in 0..1, top-left origin; that is `x / canvas.width` and `y / canvas.height` over the full canvas, not canvas pixels and not the layer frame) and always returns a value inside `range`. One salt per field comes from `seed:layerN:field` (only when fields exist); noise uses it, then a density field draws one per slot from the same stream. Target `size`: the value is in `size` units, clamped to `size.min`/`size.max`, then converted by the usual `format`/`basis` (stroke-fit still applies). Target `rotation`: the value is the absolute angle in degrees clockwise from up (the same units as `designs.rotate`) and replaces the rotate draw (`seed:layerN:rotate` is untouched). Target `colour`: the value is an OKLCH lightness offset in `tone.amount` units, used as written, and applied through tone's 2.3.0 shift mapping to the fill after colours and placement resolve; C and h are kept, null fills stay null, and a matching `tone` applies on top. Target `density`: the value is a keep probability clamped to [0, 1] (0 keeps none, 1 keeps all); each slot draws one uniform from `seed:layerN:field` after the field salts and is culled when the draw is below `1 - keep`. Density runs after placement (including retry and `sample` containment), so culled slots still consume position/placement draws and count against the declared item count and 200,000 budget. Colour and density fields still apply under tessellate, which fixes only size and rotation. The evaluator is pure and deterministic (frozen into the 2.5.0 engine); noise is vendored in-repo. Locked traits from `recipe.base` (`base.lock`, PAT-134) always win: locked `size`, `rotation`, or `fill` overrides its field, and a locked `position` is never density-culled. Pins before 2.5.0 reject fields with `requires engine 2.5.0`. Start from `fields-flow-gradient` (all four types and targets) or the focused `fields-noise-size`, `fields-radial-rotation`, `fields-linear-colour`, and `fields-wave-density` presets. | `designs.fields[]`; `evaluateField()` |
| **seed** | A string that fixes every random choice in a roll. Random by default; saved so a roll can be rebuilt. | `generate(recipe, seed)` |
| **stream** | One seeded random sequence per layer and design (`seed:layer0:fill`), so changing fill randomness never moves positions. Frozen per engine. | `createStream()` in `src/engines/rng-v{x}-{y}-{z}.ts` |
| **roll** | One run of a recipe with one seed, and its image. Saved rolls keep the seed, pinned engine version, full-size PNG, and (from engine 2.2.0) the resolved scene JSON. Older rows may have a null scene. The MCP `roll` tool stores each roll unless `save` is false. An inline recipe with no name is stored as `untitled-` plus a short hash of the parsed recipe. Optional `parentRollId` stores the roll as a child of another roll. The hosted feed lists every stored roll, roots and children. | `roll` command/tool; `rolls` table; `/rolls` |
| **sequence** | PNG frames, or a video/GIF via ffmpeg, drawn through one recipe layer at one seed and one exact engine pin. CLI writes ordered PNG frames and `sequence.json` on disk. Optional `--chain-base first\|previous` with `--lock` pins traits from frame 0 or the previous frame (engine 2.2.0). The hosted MCP `sequence` tool takes inline base64/data-URI/https frames (caps apply), returns ephemeral PNGs or one GIF, and does not store rolls; it accepts the same `chainBase` / `lock` pair. | `sequence` command/tool |
| **retile_gif** | Hosted MCP tool that decodes an animated GIF (`url` or `uploadId`), renders each frame through one recipe + seed, and returns GIF/PNG URLs only (never base64). Private by default with a short-lived signed `gifUrl`; set `visibility: "public"` to publish. https fetches send a descriptive User-Agent; inline recipes may omit `designs.image` (placeholder filled before frame injection). Optional `layers` injects the frame into several stacked layers. Optional `animate` steps recipe paths across frames; nested numeric paths merge into existing objects. | `retile_gif` tool |
| **encode** | Turn a `sequence` directory into `sequence.gif`, `sequence.mp4`, and/or `sequence-youtube.mp4`. GIF is pure JS; MP4 needs ffmpeg. Does not re-render or use the database. `--youtube` is opt-in (H.264 High 5.1, BT.709, closed GOP, `+faststart`); `--loop-hours` / `--loop-repeats` make a stream-copy loop of it. | `encode` |
| **closed GOP** | A group of pictures that never references a frame before its opening keyframe. `encode --youtube` uses `-g K -keyint_min K -sc_threshold 0` and `open-gop=0:scenecut=0`, with `K` dividing the output frame count so the loop seam stays clean. | `chooseKeyint()` in `src/sequence/encode-youtube.ts` |
| **stream-copy loop** | Repeating an encoded loop into a longer file with ffmpeg's concat demuxer and `-c copy`, without re-encoding. `encode --loop-hours h` / `--loop-repeats n` writes `sequence-youtube-<h>h.mp4` / `-<n>repeats.mp4`; audio copies too. | `encodeYoutubeLongLoop()`; `planLoopRepeats()` |
| **loop** | Walk one numeric recipe path through evenly spaced values at one seed and one exact engine pin, writing `frame-NNNN.png` plus `sequence.json` for `encode`. The default end-exclusive walk (`from + (to - from) * i / frames`) closes a periodic value such as a wave `phase` from 0 to 1 seamlessly back onto frame 0; `--no-loop` includes the end for a finite walk. A periodic loop is not ping-pong (a finite sequence played forward then backward) and not the parked animation timeline (PAT-113: keyframes and easing). | `loop` command; `loopValues()` in `src/sequence/run-loop.ts` |
| **sweep** | Hold one seed and vary one recipe JSON path across a list of values. Writes one PNG per value plus a labeled contact-sheet PNG. Ephemeral: no rolls are saved. 1D only; the CLI uses a stored recipe's pin when one is named. | `sweep` command; `sweep()` in `src/sweep/` |
| **scene** | The engine's output: canvas plus a list of **items**, one per triangle, with exact `x`, `y`, `size`, `rotation`, `fill`, `stroke`, `lineWidth`. Engine 2.2.0 also stamps a stable `id` (`${seed}:L${layer}:I${index}`). Multi-layer or non-default `opacity`/`blend` also stamps `layers: [{ index, name?, opacity, blend }]`. | `Scene`, `SceneItem` in `src/scene.ts` |
| **base** | Optional recipe field that starts generate from a previous resolved scene and pins chosen **lock** traits per matched item (engine 2.2.0). Shape: `{ scene, lock, ids? }`. Hosted MCP `roll` / `sequence` and `POST /api/rolls` also accept `{ rollId, lock, ids? }`; the boundary loads that stored roll's `scene_json` and passes an inline `scene` to generate (exactly one of `scene` or `rollId`). Match is by item `id` / layer+index slot, never array position alone. Unlocked traits (including pixel sampling) generate as usual. Engines before 2.2.0 reject `base`; rolls saved before 2.2.0 have no stored scene to load. | `recipe.base` in `schema-v1.ts`; CLI `--base` / `--lock`; `resolveRecipeBase` |
| **lock** | The list of traits copied from `base.scene` for matched items: `position`, `size`, `rotation`, `fill`, `stroke`, `line`. A locked trait skips its RNG stream draw for that item (skip rule); streams stay independent per trait. | `recipe.base.lock`; sequence `--lock` |
| **render** | Draw a scene as SVG (`renderSvg`, frozen per `scene.engineVersion`) or PNG (`renderPng`, via resvg). SVG is part of historical identity; PNG bytes follow this lockfile's rasterizer. Rendering never makes random choices. | `src/engines/svg-v*.ts`; `src/render/render-png.ts` |
| **generate** | The pure function `recipe + seed + engineVersion → scene`. Default engine is this build; a stored pin selects a retained implementation. "Roll" is the user-facing word for generate + render. | `src/generate.ts`; `src/engines/` |
| **preset** | A ready-made recipe to start from (`green-field`, `grid-minimal`). | `listPresets()`; `fixtures/recipes/v1/` |

## Keeping art

| Term | Means | In code |
| ---- | ----- | ------- |
| **store** | The SQLite file holding recipes, revisions, rolls, named saved designs, and hosted-web users and sessions. The hosted app uses one; locally the default is `data/art.sqlite`, override with `--db` or `ART_DB_PATH`. Copy it to move everything; `npm run backup` snapshots it. Recipe/roll: `openStore()` / `RecipeStore`. Hosted Studio/auth/share/saved-design: `openAppStore()` / `AppStore` in `server/persistence/`. | `openStore()`, `openAppStore()`, `RecipeStore`, `AppStore`, `AuthStore`, `SavedDesignStore` |
| **saved design** | A reusable named library entry stored outside recipe JSON. Typed by `kind`. v1 implements only `palette`. | `saved_designs`, `SavedDesignStore` (`server/persistence/`) |
| **named palette** | A saved design with `kind: "palette"`: a name plus an ordered `#rrggbb` list. | `save-palette` / `save_palette` |
| **live link** | A store binding from a recipe layer to a named palette (`saved_design_links`), outside the recipe schema. | `apply-palette --link` / `apply_palette` `mode: "link"` |
| **save** | Store a recipe under its `name`. Saving changed JSON adds a revision; saving identical JSON does nothing. | `saveRecipe()`; `save` / `save_recipe` |
| **revision** | One saved state of a recipe, numbered 1, 2, 3… History is a straight line: no branches. Never edited after saving. Each revision is pinned to an exact engine SemVer. | `recipe_revisions` |
| **starred** | A roll you marked as a keeper. Your "grid" is the starred rolls. | `rolls.starred`; `star` / `star_roll` |
| **export** | Write a stored recipe as JSON (`export`) or a roll as PNG/SVG (`export-roll`, `get_roll_image`, `/api/rolls/:id.png|.svg`). Resize uses the roll's pinned engine. Image export goes through one `exportRoll()` orchestrator shared by CLI, HTTP, and MCP. | CLI / MCP / `exportRoll` |
| **print export** | Export-only physical size on an existing roll: preset (`8x10`, `11x14`, `12x18`, `16x20`, `18x24`, `24x36`, `mug-11oz`, `iphone-case`, `sticker-5x5`, `a4`, `a3`) or custom width × height, with `units` (`in`/`mm`) and `orientation` (`portrait`/`landscape`, swapping the trim), × DPI → pixels, optional 0.125 in bleed and crop marks. Printful masters live in `PRINTFUL_EXPORT_PRESETS` (shared Export Sheet on Rolls / Lab / Studio). The SVG root uses real units. Stored recipe, scene, and canvas are unchanged; art is fitted inside the trim (never an upscale of the stored preview). One `resolvePrintSize` normalizer feeds CLI, HTTP, and MCP via `exportRoll`. PNG rasterization is capped at `PRINT_PNG_MAX_PIXELS` so oversized jobs fail clearly; master SVG still downloads. | `PRINT_PRESETS`, `PRINTFUL_EXPORT_PRESETS`, `resolvePrintSize`, `renderPrintSvg`, `exportRoll` |
| **pinned engine** | Exact engine SemVer stored on a revision and on each roll. Not present in portable recipe JSON. Re-render dispatches to that retained implementation; a missing version errors. | `engine_version`; `generate(recipe, seed, engineVersion)` |
| **thread** | The tree of rolls linked by `parentRollId`. A root has no parent. Re-roll adds a child with a new seed. Recipe history stays a straight line of revisions. | `rolls.parent_roll_id`; `GET /api/rolls/:rollId/thread` |
| **flipbook** | Lab playback of a thread's stored frames. Optional Smooth motion can draw temporary in-between stills in the player; it does not write rolls. | `ThreadFlipbook` in `src/features/lab/` |
| **child roll** | A roll whose parent is another roll. Same recipe unless a later edit appends a revision. Re-roll on the site, or MCP `roll` with `parentRollId` and save left on. | `parent_roll_id` |
| **unresolved pin** | Backfill sentinel when a pre-pinning revision cannot be pinned: 1.1.0 rolls on a non-`match-stroke` recipe, mixed or unavailable roll engines, or `match-stroke` with non-1.1.0 rolls. Generate/roll errors until an explicit upgrade. | `unresolved`; `UnresolvedEnginePinError` |
| **upgrade** | Opt-in copy of a revision or roll onto a new pin. Originals stay unchanged. An upgraded roll is a child of the source and keeps the source seed. | `upgrade`, `upgrade-roll`; `upgrade_recipe`, `upgrade_roll` |

## Versions: six different things

Never say just "version".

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
| **Lab** | The signed-in canvas at [`/lab`](/lab). Grouped recipe controls, a live SVG preview, **Save roll**, and **Save & re-roll**. Opening a roll does not change it until one of those writes. |
| **rolls feed** | Hosted library of every stored roll, newest first, at [`/rolls`](/rolls), with `/rolls/starred` for the starred channel and `/rolls/:rollId` for one roll and its thread. Filters are query params; the channel is the path. |
| **MCP server** | `triangle`, configured in `.cursor/mcp.json` (stdio) or `POST /mcp` on the hosted app (Streamable HTTP, `Authorization: Bearer`). Tools: `list_presets`, `validate_recipe`, `roll`, `sequence`, `retile_gif`, `save_recipe`, `list_recipes`, `get_recipe`, `list_rolls`, `star_roll`, `get_roll_image`, `upgrade_recipe`, `upgrade_roll`, `list_palettes`, `get_palette`, `save_palette`, `rename_palette`, `delete_palette`, `apply_palette`. `roll` saves unless `save` is false. An unnamed inline recipe is stored as `untitled-<hash>`. `parentRollId` stores a child roll when save is true. `sequence` is ephemeral (no rolls); requires an exact `engineVersion` pin; optional `encode: "gif"`. Prompt `make-art` mirrors the guide. Roll PNG/SVG are **resources** at the app's `/api/rolls/<id>.png` and `.svg`; `roll` / `get_roll_image` return `resource_link` blocks. Source: `packages/triangle-mcp/src/create-server.ts` (assembler) plus `tools/{recipe,roll,sequence,retile-gif,palette}.ts`. |
| **CLI** | `npm run triangle -- <command>`. Commands: `engines`, `validate`, `save`, `roll`, `sequence`, `loop`, `sweep`, `encode`, `recipes`, `rolls`, `star`, `unstar`, `export`, `export-roll`, `upgrade`, `upgrade-roll`, `palettes`, `palette`, `save-palette`, `rename-palette`, `delete-palette`, `apply-palette`. `engines --json` lists the release catalog. Entry: `packages/triangle-core/src/cli.ts`; commands live under `packages/triangle-core/src/cli/`. |
| **session** (hosted web) | A row in `sessions` plus an httpOnly cookie. Not an MCP session. Created after GitHub OAuth as the allowlisted user. |
| **connection** | A GitHub identity (`provider_name` + `provider_id`) linked to a `users` row. Epic Stack's word. |
| **guide** | A walkthrough in `docs/guides/<name>/` whose images are real rolls from a manifest (`guide.json`). Re-render with `npm run guide:render`. |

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

## Say this, not that

| Say | Not | Why |
| --- | --- | --- |
| recipe | sketch, artwork, draft, config | "Sketch" is the legacy editor's document. |
| Lab | editor, tweak mode | The legacy editor is the Three.js sketch page. Lab is the recipe canvas. |
| revision | version, branch, draft | "Version" already means six things; recipe history has no branches. A roll thread is a separate tree. |
| child roll, thread | branch, reply | Recipe revisions stay linear. A new roll under another roll is a child in a thread. |
| roll | variation, render, generation, output | A roll is recipe + seed. Rendering is only the drawing step. |
| sequence | timeline, keyframes | A sequence is frames in and frames out at one locked seed. A time axis is a different feature. |
| seed | random state, id | |
| design | attribute, property, setting | Original project's word, and the recipe key. |
| basis | mode, type, strategy | The recipe key. |
| starred | favorite, pinned, liked | Matches the column and command. |
| pinned engine | certified pair, compatible engine | Resize runs the exact retained implementation; there is no certified-pair substitution. |
| `values-random` (engine) | `visible-random` | The original project and legacy editor say `visible-*`. Recipes use `values-*`. |
