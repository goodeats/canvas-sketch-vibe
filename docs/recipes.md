# Making art with recipes

A **recipe** is JSON that describes a triangle piece: the canvas plus one to eight layers of design rules with ranges. Every **roll** re-randomizes positions, sizes, colors, and rotations inside those ranges. A roll's **seed** reproduces it exactly with the same pinned engine. Keep the rolls you like by saving and starring them.

New here? Follow the walkthrough first: [Make your first image in Lab](guides/first-image/README.md). Plan and reasoning: [`plans/headless-recipe-engine.md`](plans/headless-recipe-engine.md).

## Setup (once)

```bash
nvm use          # Node 24
npm install
```

Everything is stored in `data/art.sqlite` (git-ignored): recipes, revisions, and roll PNGs. Back it up with `npm run backup`, which writes a consistent snapshot to `$ART_BACKUP_DIR/<timestamp>/` (default `data/backups`). Set `ART_BACKUP_DIR` to a synced folder (iCloud Drive, Dropbox) so the copy also lives off this machine. Restore by pointing `--db` or `ART_DB_PATH` at a snapshot's `art.sqlite`.

## In Cursor (MCP)

The repo ships `.cursor/mcp.json`, so the **triangle** server appears under Customize → MCP. Enable it, then ask in chat, for example:

- "Show me the triangle presets, then roll green-field 4 times." Those rolls are stored. Pass `save: false` on the `roll` tool for a throwaway preview.
- "Make it pink on navy with fewer, bigger triangles. Roll 4."
- "Save that recipe as `navy-pink` and save 6 rolls." → "Star the second and fifth."
- "Show my starred rolls." / "Give me roll `<id>` at 3000px."

`draft_recipe` takes `prompt`, `width` and `height` in pixels. Optionally provide a `palette` of `#rrggbb` strings or a `referenceRollId`. The server sends these instructions and the referenced recipe (including embedded images) to DeepSeek using its `DEEPSEEK_API_KEY`. It makes up to three attempts and returns `{ recipe, warnings }` without saving. Failures include `error.code`, `error.message` and `error.attempts`.

Both `draft_recipe` and `tweak_recipe` default to `deepseek-chat`. Set `DEEPSEEK_MODEL` on the server to override it. Truncated responses trigger a request for a smaller recipe. JSON errors include the finish reason, response length and up to 120 characters of model output.

`tweak_recipe` takes an `instruction` such as “widen the margins” and exactly one of `recipe` or `rollId`. It sends the inline recipe or the roll’s original revision (including embedded images) and instruction to DeepSeek with the same retry limit. It returns `{ recipe, summary, warnings }` without saving.

Tools: `list_presets`, `validate_recipe`, `draft_recipe`, `tweak_recipe`, `roll`, `sequence`, `retile_gif`, `save_recipe`, `list_recipes`, `get_recipe`, `list_rolls`, `star_roll`, `get_roll_image`, `upgrade_recipe`, `upgrade_roll`. `validate_recipe` returns `{ ok: true, schemaVersion, name, warnings }`; warnings flag footguns the schema allows (today: a `contain` image that letterboxes under `placement`). `roll` saves the revision and the rolls unless `save` is false. An inline recipe with no `name` is stored as `untitled-` plus a short hash of the parsed recipe, so the roll still shows up in the feed. `parentRollId` stores a child of that roll when save stays true. `upgrade_roll` keeps the source seed and sets `parentRollId` to the source. `roll` and `sequence` also accept `recipe.base: { rollId, lock, ids? }` instead of an inline `scene`: the hosted boundary loads that stored roll's saved scene before generate. Rolls saved before engine 2.2.0 have no stored scene; pinned engines before 2.2.0 reject `base`. `sequence` rotoscopes source frames through one layer at one seed and an exact required `engineVersion` (no latest-engine fallback); frames are ephemeral (not saved as rolls). `retile_gif` takes a GIF via https `url` or `uploadId` from `POST /api/mcp/uploads` (same `generate` scope), retiles every frame with one recipe+seed, and returns only roll/GIF ids plus shareable URLs (never base64). Pass `frames` as base64 PNG/JPEG, data URIs, or https URLs (hosted decoded caps: 48 frames, 2 MB per frame, 32 MB total). The hosted HTTP request body is capped separately at 4 MiB, and inline base64 shares it with the JSON around it, so prefer https URL frames for larger sets: the server fetches them and the decoded caps still apply. `encode: "gif"` returns one GIF via `gifenc`; there is no hosted MP4. Recipes with `placement.action: "retry"` are refused. `list_recipes` and `list_rolls` are paged: pass `limit` (default 20, max 200) and the previous response's opaque `nextCursor` as `cursor`; the same cursors work over stdio and hosted HTTP, and an invalid or tampered cursor returns a tool error. `roll` has a response budget of `count × width` ≤ 8192 preview pixels (for example 8×512 or 4×1024); larger requests fail with `isError` — split them or save and use `get_roll_image`. Local previews default to 512px, remote (hosted) previews to 384px. `sequence` may return at most 8 MiB of rendered output per call (PNG frames or one GIF); over that it fails with `isError`, so use fewer frames, a smaller canvas, or `encode: "gif"` for long remote sequences. Previews come back as images in chat. Saved rolls are stored at full canvas size and show up at [https://traingles.com/rolls](https://traingles.com/rolls) and [https://staging.traingles.com/rolls](https://staging.traingles.com/rolls). Resize uses the roll's pinned engine; omit width if that engine is not retained.

Recipe JSON is portable (`schemaVersion`, canvas, layers) and does **not** include `engineVersion`. The pin is store metadata on the revision and each roll (`get_recipe` returns it next to the JSON). Rolling a stored **name** uses that revision's pin, including after this binary's engine has moved on. Exporting JSON and `save`/`save_recipe` on another machine pins **that** host's current engine — use `upgrade_recipe` / `upgrade` to copy a stored pin forward. A revision whose pin could not be inferred from history is `unresolved` (for example a non-`match-stroke` recipe that already has 1.1.0 rolls) and will not generate until you upgrade it. Pre-pinning rows with no 1.1.0-only features and no 1.1.0 rolls backfill to 1.0.0 because #70 is not deployed without this pin.

Other MCP clients: run `npm run mcp` (stdio). It speaks MCP protocol `2026-07-28` and still serves clients on the older `initialize` handshake. Set `ART_DB_PATH` to choose the database file.

The MCP server also advertises the `make-art` prompt (`idea`, `preset`) for the guided loop, and roll images as resources at the app's own HTTPS paths, `/api/rolls/<rollId>.png` and `.svg`. A saved `roll` or `get_roll_image` result includes `resource_link` blocks for both; pass either URI to `resources/read` for the bytes. See [MCP server](web/mcp.md).

## Flow layout

Use engine 2.20.0 with schemaVersion 1. Try this `designs.layout` in MCP
`validate_recipe` or `roll` and omit `designs.rotate` to follow the current.

```json
{ "style": "flow", "count": 500, "field": { "type": "noise", "scale": 3, "octaves": 3 }, "alignToTangent": true }
```

Each particle starts in the layer frame from `seed:layerN:flow` and keeps its
start index. Only its final position draws. Steps follow the normalized
perpendicular to the scalar gradient, wrap at frame edges and point east
on flat fields. Rotation stays unchanged unless alignment is enabled.
Rotation locks, rotation fields and explicit rotate designs take precedence.

| Input | Range | Default |
| --- | --- | --- |
| count | 1–200,000 integer, subject to the total item budget | 500 |
| steps | 1–64 integer | 12 |
| stepSize | 0–0.1 in normalized frame units | 0.01 |
| strength | 0–4 multiplier on stepSize | 1 |
| alignToTangent | boolean | false |
| field.type | noise, linear, wave, radial | noise |
| field.scale | 0.01–100, noise frequency or wave cycles. Uniform scaling leaves normalized linear and radial directions unchanged | 3 |
| noise octaves | 1–8 integer | 3 |
| linear or wave angle | −360 to 360 degrees clockwise from up | 0 |
| radial center | x and y each 0–1 | both 0.5 |

## Remote MCP (hosted)

The Fly app exposes the same triangle server over Streamable HTTP (protocol `2026-07-28`, POST-only, stateless) at `/mcp`. It shares `/data/art.sqlite` with the hosted CLI. The browser GitHub session does not apply; send a Bearer token instead.

```json
{
  "mcpServers": {
    "triangle-hosted": {
      "url": "https://staging.traingles.com/mcp",
      "headers": {
        "Authorization": "Bearer ${env:MCP_TOKEN}"
      }
    }
  }
}
```

Open [MCP access](/settings/mcp) as the owner and generate a scoped personal token. Store it in the client’s secure token field or local `MCP_TOKEN`. The optional Fly `MCP_BEARER_TOKEN` is a separate unrestricted operator credential.

For owner OAuth testing on staging or locally with GitHub login enabled, use public client `triangle-test` with exact redirect `http://127.0.0.1:8765/callback`. Open `/oauth/authorize` with `response_type=code`, client ID, redirect URI, state, space-separated scopes including `read`, an S256 PKCE challenge and the advertised MCP resource. Within 60 seconds, form-post the code, `grant_type=authorization_code`, `code_verifier`, `client_id`, `redirect_uri` and identical `resource` to `/oauth/token`. Use the returned access token as a bearer for one hour. Refresh exchange is deferred to the next release.

If neither owner authentication nor an operator secret is configured, `/mcp` answers `503` with `WWW-Authenticate: Bearer` and the rest of the app still boots. Missing or wrong tokens are `401` with the same challenge. Browser requests whose `Origin` is not this app's exact origin (scheme+host+port) or an origin in `MCP_ALLOWED_ORIGINS` get `403`. Clients that send no `Origin` (Cursor, curl) are allowed.

## From the terminal (CLI)

```bash
npm run triangle -- roll packages/triangle-core/fixtures/recipes/v1/green-field.json -n 4   # files in rolls/
npm run triangle -- save my-piece.json                    # new revision only if it changed
npm run triangle -- roll my-piece --save -n 6 -f none     # roll a stored recipe, keep the rolls
npm run triangle -- rolls my-piece                        # list (JSON lines)
npm run triangle -- star <rollId>
npm run triangle -- export-roll <rollId> -w 4000 -o out   # print size; re-renders with the roll's pinned engine
npm run triangle -- export-roll <rollId> --size 18x24 -o out        # 5400 × 7200 px at 300 DPI, plus real-unit SVG
npm run triangle -- export-roll <rollId> --size a4 --bleed --crop-marks --format both -o out
npm run triangle -- export-roll <rollId> --plot -o out    # plotter SVG: outlines grouped by ink colour
npm run triangle -- upgrade my-piece --to 1.1.0           # new revision at that engine; original unchanged
npm run triangle -- upgrade-roll <rollId> --to 1.1.0      # new roll at that engine; original unchanged
npm run triangle -- export my-piece -r 1                  # recipe JSON exactly as saved
npm run triangle -- save-palette Sunset --colors '#e85d4c,#f4a261,#1b2a4a'
npm run triangle -- apply-palette Sunset my-piece --layer 0          # unlinked copy into designs.palette
npm run triangle -- apply-palette Sunset my-piece --layer 0 --link   # also keep a live store link
npm run triangle -- palettes
```

`npm run triangle -- --help` lists every command and option. Add `--db <file>` to use another database.

Named palettes are saved designs (`kind: "palette"`) in SQLite. Apply always snapshots the hex list into the layer's `designs.palette` (so rolls stay reproducible). `--link` / MCP `mode: "link"` also stores a live binding outside the recipe schema; later `save-palette` overwrites can push a new revision onto linked recipes without rewriting already-saved rolls. HTTP: `/api/saved-designs` POST creates only and returns 409 on a name conflict; PATCH with `colors` is the explicit overwrite that propagates. Lab exposes Save / Apply / Overwrite on the layer being edited (unlinked copy is the default apply mode); Save as never overwrites. Rename and delete live on `/saved-designs` and `/saved-designs/:id` (not Presets).

### Print sizes

`export-roll --size` maps a physical preset to real pixels at 300 DPI (override with `--dpi`):

| Preset | Trim | 300 DPI pixels |
| ------ | ---- | -------------- |
| `8x10` | 8 × 10 in | 2400 × 3000 |
| `11x14` | 11 × 14 in | 3300 × 4200 |
| `12x18` | 12 × 18 in | 3600 × 5400 |
| `16x20` | 16 × 20 in | 4800 × 6000 |
| `18x24` | 18 × 24 in | 5400 × 7200 |
| `24x36` | 24 × 36 in | 7200 × 10800 |
| `mug-11oz` | 9 × 3.67 in (11 oz wrap) | 2700 × 1100 |
| `iphone-case` | 6 × 10.67 in | 1800 × 3200 |
| `sticker-5x5` | 5 × 5 in | 1500 × 1500 |
| `a4` | 210 × 297 mm | 2480 × 3508 |
| `a3` | 297 × 420 mm | 3508 × 4961 |

`--format png` (default) writes the PNG, `svg` writes an SVG whose root uses real units (`width="18in" height="24in"`), and `both` writes each. `--bleed` extends the recipe background 0.125 in past trim on every side; `--crop-marks` draws marks in that margin. The art is fitted (contain) inside the trim and the background fills the rest, so a 9:16 canvas on 3:4 paper keeps its composition with background bands. Print exports use the roll's pinned engine and are capped at the recipe canvas maximum (20,000 px per side); a too-high `--dpi` fails with a message naming the requested pixels and the cap. In-process PNG rasterization is also capped at `PRINT_PNG_MAX_PIXELS` (~80 MP on the 1 GB Fly host) so an oversized job fails clearly; download the master SVG instead. Nothing about the stored recipe, scene, or canvas changes — and nothing upscales the stored `1080×1920` preview.

In the app, open **Export** on a roll, Lab preview, Studio artwork, or an offer's assigned artwork. **Print Export** lists Printful masters (posters, mug, case, sticker) with one-click PNG / Master SVG. The API query is `?size=18x24&dpi=300&bleed=1&crop=1` on `/api/rolls/:id.png` and `.svg`; `width` and `size` are mutually exclusive.

## Importing legacy sketches

`triangle import` converts a saved legacy editor sketch (`sketches/*.json`) into a recipe so old work can be rolled, starred, and viewed in Lab. It is also a pure function, `sketchDocumentToRecipe(doc)`, exported from `packages/triangle-core/src/index.ts`.

```bash
npm run triangle -- import sketches/examples/triangle-field-v1.json          # print one recipe
npm run triangle -- import sketches/examples --out-dir imported             # report + one <name>.recipe.json per sketch
npm run triangle -- import sketches/my --save                               # store revisions in art.sqlite
```

`<path>` is one sketch file or a directory (walked recursively, `*.json` only, sorted). A single file prints `{ file, ok, name, recipe, warnings }`. A directory prints `{ total, imported, skipped, failed, sketches, warningSummary }`; `warningSummary` counts every warning code so you can see what did not map. Nothing is written to the database unless `--save` is passed, and `--out-dir` writes recipes to disk without touching the DB. `--name` overrides the stored/printed name for a single file only. A skipped sketch (for example an unknown `type`) is reported, not an error; the command exits non-zero only when the path is unreadable or a directory has no JSON files.

Known legacy triangle generators (`triangleField`, `layeredTriangleField`, `burstTriangleField`, `bandsTriangleField`, `imageTriangleMosaic`) all import. Each layer becomes a recipe layer (up to the schema cap of 8). The document's `designRows` win over flat `params` when a visible row exists, and a layer's `overrides` select its own params for that row.

| Legacy | Recipe | Notes |
| ------ | ------ | ----- |
| `canvasWidth` / `canvasHeight` | `canvas.width` / `canvas.height` | Clamped to 1–20,000; invalid values warn and fall back to 1080×1920. |
| `backgroundTop` / `backgroundBottom` | `canvas.background` | A recipe background is flat. `backgroundTop` wins; a differing bottom warns `gradient-background-flattened`. |
| `layoutStyle: random` + `triangleCount` | `layout: { style: "random", count }` | `triangleCount` clamps at the 200,000 item budget or what the earlier layers leave (`clamped-triangle-count`). |
| `layoutStyle: grid` + `layoutRows` / `layoutColumns` | `layout: { style: "grid", rows, columns }` | The grid count is rows × columns; a differing `triangleCount` warns `unmapped-param`. Other styles warn `unsupported-layout-style` and fall back to `random`. |
| `sizeMin` / `sizeMax` | `size.min` / `size.max` | |
| `sizeFormat` | `size.format` | Missing `sizeFormat` on pre-format sketches means `pixel`, matching the editor. |
| `sizeBasis: canvasWidth` / `canvasHeight` | `canvas-width` / `canvas-height` | Layer `width` / `height` bases warn `unmapped-basis` and map to the closest canvas basis. |
| `palette` (hex strings or `{ id, color, visible }`) | `palette` | Only `visible !== false` entries survive. No valid color warns `empty-palette` and falls back to `#ffffff`. |
| `fillBasis` / `fillColor` | `fill` | `paletteSelected` → `palette-selected`, `paletteRandom` → `palette-random`, `paletteLoop` → `palette-loop`, `paletteLoopReverse` → `palette-loop-reverse`. |
| `strokeBasis` / `strokeColor` | `stroke` | Same basis names as fill. `pixel` warns `pixel-basis-not-embedded` and falls back. |
| `lineWidth` / `lineFormat` / `lineBasis` | `line` | `width` / `height` bases warn `unmapped-basis`. |
| `rotateBasis: defined` / compass | `rotate: { basis: "defined", value }` | |
| `rotateBasis: random` + `rotationRange` | `rotate: { basis: "random", min: 0, max }` | |
| `visibleRandom` / `visibleLoop` / `visibleLoopReverse` + `rotations` | `values-random` / `values-loop` / `values-loop-reverse` | Recipe names use `values-*`; the glossary notes the rename. |
| `frameX` / `frameY` / `frameWidth` / `frameHeight` | `layer.frame` (`percent`) | Preserved when a layer has a frame. |
| `depthMin`, `opacityMin`, lighting, fog, `driftSpeed`, … | — | 3D preview only; one `dropped-3d-param` per key. |
| `spread`, `placementMode` (non-scatter), `bandCount` (bands) | — | Warn `dropped-param`; the recipe scatters inside the layout. |
| `editorMode: script` / `json` | form `params` only | Warns `dropped-script`. A form-mode sketch's generated script is ignored silently. |
| `layers[].sourceImage` / `sourceImages` / `tone` | plain triangle layer | Warns `image-layer-not-embedded` (and `dropped-image-tone` for tone). Pixel import is PAT-76. |
| More than 8 layers | first 8 | One `dropped-layer` warning per layer over the cap. |
| Unsupported `type`, non-object, missing `params` | — | `ok: false` with a reason; never throws. |

Warning codes are stable: `mapped-sketch-type`, `dropped-script`, `dropped-3d-param`, `dropped-param`, `dropped-layer`, `dropped-image-tone`, `image-layer-not-embedded`, `pixel-basis-not-embedded`, `gradient-background-flattened`, `clamped-triangle-count`, `unsupported-layout-style`, `unsupported-basis`, `unmapped-param`, `unmapped-basis`, `empty-palette`, `invalid-value`, `no-visible-layers`.

Every imported recipe is validated before it is returned, so it passes `triangle validate` and renders. The import never pins an engine: `--save` pins this host's current engine like `triangle save` does.

## Plotter / print separation (SVG)

`--plot` writes an outlines-only SVG for pen plotters and print separation instead of a screenshot. `renderPlotSvg(scene, options)` is the library entry point; the CLI exposes it from a stored roll (`export-roll --plot`) or a recipe + seed (`roll --plot`, including `--format none`). `--plot` is mutually exclusive with `--size` / `--width`.

```bash
npm run triangle -- roll my-piece.json -s keep-me -f none --plot   # my-piece-keep-me.plot.svg
npm run triangle -- export-roll <rollId> --plot -o out            # out/<recipe>-r<n>-<seed>.plot.svg
```

How the output is built:

- **One `<g>` per ink colour**, sorted by hex, with `inkscape:groupmode="layer"` and `inkscape:label`. The ink is the triangle's `stroke`, falling back to its `fill` when there is no stroke. Null-silhouette items are skipped.
- **Outlines only.** V1 does not hatch or fill; a filled triangle contributes only its boundary. `lineWidth` from the scene is not preserved — the group uses `strokeWidth` (default `1` user unit).
- **Shared-edge dedupe** within each ink, snapped by `tolerance` (default `0.01` canvas pixels). Neighbours that meet edge-to-edge — tessellation, and grids built without a grout gap — are drawn once.
- **Greedy pen ordering:** edges are stitched into trails (preferring straight continuations), then trails are ordered by nearest endpoint. Either end of a trail can be the next start.
- **Pixel units by default.** Pass `widthIn` / `heightIn` to `renderPlotSvg` for physical `in` attributes while the `viewBox` stays in canvas pixels. Paper-size PNG/SVG print export is separate (`export-roll --size`).

**Limitation: no hidden-line / occlusion removal.** Overlapping triangles keep every outline, so random layouts can show stacked edges from triangles that a filled preview would cover. Grid and tessellate layouts are the intended first audience. Compare a plot export with the regular preview before sending it to a plotter.

## Frame sequence (rotoscope)

`sequence` draws one frame after another through a single layer, at one exact engine pin. With the default `--seed-mode stable`, every frame shares one seed (each stream is `seed:layerN:<attr>`, read by triangle index), so positions stay put and only the sampled image changes. `--seed-mode boil` derives a deterministic new seed per frame, so the triangles re-roll position, size, and rotation every frame for the classic line-boil look. The CLI writes local PNG files plus `sequence.json`. The hosted MCP `sequence` tool returns the same manifest shape plus frame PNGs (or one GIF) in the tool result and does not save rolls. Neither path opens the database for frames.

```bash
npm run triangle -- sequence frames/ my-piece.json --engine 2.2.0 --seed lock --fps 12 --out sequence
npm run triangle -- sequence clip.mp4 my-piece.json --engine 2.2.0 --seed lock --max-frames 120
npm run triangle -- sequence frames/ my-piece.json --engine 2.2.0 --seed lock --chain-base first --lock position,size
```

Compare stable and boil from the same source frames, then encode each one:

```bash
npm run triangle -- sequence frames/ my-piece.json --engine 2.2.0 --seed lock --seed-mode stable --out sequence-stable
npm run triangle -- sequence frames/ my-piece.json --engine 2.2.0 --seed lock --seed-mode boil --out sequence-boil
npm run triangle -- encode sequence-stable --gif
npm run triangle -- encode sequence-boil --gif
```

Both runs use the same base `--seed` and the same engine pin. Stable holds the geometry still; boil re-rolls it every frame. Running the same boil command twice produces identical frames and `sequence.json`.

| Flag | Default | Meaning |
| ---- | ------- | ------- |
| `<frames>` | | A directory of PNG files (non-PNG names are ignored; order is numeric filename order, `en`), or a `.gif` / `.mp4` / `.webm` / `.mov` / `.mkv` / `.avi` / `.m4v` file. |
| `<recipe>` | | Base recipe JSON. `fill` or `stroke` `pixel` is what makes each frame change color. The command replaces `--layer`'s `designs.image` and keeps that layer's `fit` (`cover` when the layer had no image). |
| `--engine` | required | Exact retained engine SemVer, passed to `generate` as-is. Portable recipe JSON has no pin, and this command does not read the store, so it will not use the latest engine when the flag is omitted or the version is not retained. |
| `--seed` | one fresh seed | Base seed for the sequence. Stable uses it unchanged on every frame; boil derives each frame's seed from it. |
| `--seed-mode` | `stable` | `stable`: one seed for every frame, so geometry holds still. `boil`: a deterministic new seed per frame, so position, size, and rotation re-roll each frame. Cannot be combined with `--chain-base` / `--lock`. |
| `--layer` | `0` | The only layer that receives the frame image. |
| `--fps` | `12` | Stored on every manifest row. ffmpeg samples video and GIF input at this rate. A PNG directory is not resampled; the number is for a later encoder. |
| `--max-frames` | `240` | How many frames to render. Integers 1–240 only. A longer PNG directory keeps the first N in filename order and sets `truncated` on the manifest. Video input stops at this count via ffmpeg. |
| `--chain-base` | off | `first` or `previous` (engine 2.2.0). Frame 0 rolls normally; later frames set `recipe.base.scene` from frame 0 or the previous frame. Requires `--lock`. |
| `--lock` | | Comma-separated traits for `--chain-base`: `position`, `size`, `rotation`, `fill`, `stroke`, `line`. |
| `--out` | `sequence` | `frame-0000.png` … and `sequence.json`. |

`sequence.json` records the base `seed`, `engineVersion`, `fps`, `layer`, and one row per frame: `index`, `seed` (the seed actually used for that frame), `engineVersion`, `fps`, and `sourceFrameHash` (sha256 hex of the source file bytes, before downscale). A boil manifest also records `seedMode: "boil"`; stable output omits the field so it stays byte-identical to earlier versions.

Each frame is fitted to the embedded-image limits before it is injected: at most 1024 px on the long edge, and at most 512 KiB **decoded** PNG bytes (engine 2.3.0+ / PAT-118). A frame that already fits is left byte-for-byte.

On the hosted MCP endpoint, one more limit applies before the tool is called: the handler sets `maxRequestBodySize` to 4 MiB, rejects any larger `POST /mcp` body with a 413 (including a declared `Content-Length` over that cap, before the body is read), and `sequence` never runs. Inline base64 frames and the recipe JSON share that 4 MiB body budget (base64 is about 4/3 the decoded size), so inline frames are realistically about 3 MiB decoded — a single 2 MB frame already takes roughly 2.7 MB of the body. That is **not** the same limit as the 32 MB decoded-frame total (which applies to https URL frames fetched outside the body) or the 8 MiB rendered-output budget. For larger frame sets, pass https URLs instead of inline base64: the server fetches them with SSRF guards, they stay outside the request body, and the per-frame, total, and output budgets still apply. Stored frame references are planned in PAT-88. The server also caps tool-argument structure at 300000 array elements + object keys (`maxToolInputElements`), above an inline `base.scene` that still fits the body.

ffmpeg is optional. A PNG directory works when ffmpeg is not installed. A video or GIF fails with `ffmpeg is not on PATH` and does not write frames.

`placement.action: "retry"` on any layer is an error. Retry draws new positions from the image, so frames would flicker. `skip` is stable when the matched pixels do not move.

## Parameter sweep (one seed, one knob)

`sweep` holds the seed and replaces one dot-separated recipe path with each value in a list. It writes one PNG per value plus a labeled `contact-sheet.png`, so you can compare sizes, counts, or colors without a fresh multi-seed batch. It is ephemeral: it never saves a roll or creates a revision. A stored recipe name is read (and its pinned engine used) but not changed.

```bash
npm run triangle -- sweep my-piece.json --seed tune --param layers.0.designs.size.max --values 2,3,4,6
npm run triangle -- sweep my-recipe --seed tune --param layers.0.designs.palette.0 --values '#ff0000,#00ff00' --out sweeps/red-green
```

| Flag | Default | Meaning |
| ---- | ------- | ------- |
| `<recipe>` | | Recipe JSON file, or the name/id of a stored recipe. |
| `--seed` | one fresh seed, held for every value | Same seed on every frame. |
| `--param` | required | Dot-separated path to replace, including array indexes (`layers.0.designs.size.max`). It must point at a number, string, or boolean. |
| `--values` | required | Comma-separated replacement values. They are coerced to the existing recipe value's type: a number path needs finite numbers, a boolean path needs `true`/`false`, and a string path takes the literal text. |
| `--out` | `sweeps` | `sweep-0000-<value>.png` … plus `contact-sheet.png`. |
| `--columns` | `4` (capped at the value count) | Contact-sheet columns. Thumbnails are at most 320 px wide. |

One parameter at a time (1D). An invalid path or value fails before the output directory is created. The command prints one JSON line with the seed, engine, contact-sheet path, and each frame's value and path.

## Parameter loops (ambient animation)

`loop` holds one recipe, one seed, and one exact engine pin, then walks one numeric recipe path through evenly spaced values. It writes `frame-NNNN.png` files plus a `sequence.json` that `encode` already understands, so a loop is just a sequence with a computed value per frame.

The breathing-grid recipe uses engine 2.14.0 wave easing to grow and shrink triangles on a fixed grid. [Recipe JSON](../packages/triangle-core/fixtures/loops/breathing-grid.json)

By default the walk is **end-exclusive**: `value_i = from + (to - from) * i / frames` for `i` in `0..frames-1`. For a periodic value such as a `wave` field's `phase` (0..1), that makes the next step (`to`, the same phase as `from`) equal frame 0, so the GIF closes seamlessly: the last frame is at `(frames-1)/frames` and the cycle wraps. `--no-loop` includes the end instead (`... * i / (frames - 1)`) for a finite ramp that should reach `to`.

```bash
npm run triangle -- loop packages/triangle-core/fixtures/loops/breathing-grid.json \
  --engine 2.14.0 --param layers.0.designs.fields.0.phase \
  --frames 120 --fps 24 --seed ambient -o breathing-grid
npm run triangle -- encode breathing-grid --gif

npm run triangle -- loop my-piece.json --engine 2.5.0 --param layers.0.designs.fields.0.phase \
  --from 0 --to 1 --frames 240 --width 3840 -o loop-4k        # 4K PNGs, aspect preserved
npm run triangle -- loop my-piece.json --engine 2.5.0 --param layers.0.designs.size.max \
  --from 2 --to 8 --frames 60 --no-loop -o ramp               # finite walk that reaches 8
```

| Flag | Default | Meaning |
| ---- | ------- | ------- |
| `<recipe>` | | Recipe JSON file. |
| `--engine` | required | Exact retained engine SemVer. There is no latest-engine fallback (same rule as `sequence`). |
| `--param` | required | Dot-separated path to a **number**, for example `layers.0.designs.fields.0.phase`. |
| `--from` | `0` | First value. |
| `--to` | `1` | Value to walk toward. Excluded by default; included with `--no-loop`. |
| `--frames` | `120` | Number of frames, integers 1–3600 (`loop`'s own cap). |
| `--fps` | `24` | Stored on every frame and the manifest for `encode`. |
| `--seed` | one fresh seed | Held for every frame, so only the walked value changes. |
| `--width` | recipe canvas width | Render each PNG at this pixel width; height follows the aspect ratio. `--width 3840` gives 4K from the 1920×1080 starter recipes. |
| `--no-loop` | off | Include the end value and render a finite walk instead of closing the cycle. |
| `--out` | `loop` | `frame-0000.png` … plus `sequence.json`. |

Starter recipes live in [`packages/triangle-core/fixtures/loops/`](../packages/triangle-core/fixtures/loops/README.md) with their exact `--engine` and `--param`. They are separate from `fixtures/recipes/v1/` so they do not appear as presets or change fixture goldens. A loop over 240 frames or over 3840×2160 (about 8.3 MP) still runs, but prints a time/memory warning to stderr and includes it in the JSON `warnings` array. Output is deterministic: the same recipe, seed, engine, param, range, and flags produce byte-identical frames and `sequence.json`.

## Encode a sequence (GIF / MP4 / YouTube)

`encode` turns a directory already written by `sequence` or `loop` (`frame-NNNN.png` plus `sequence.json`) into a loopable GIF, a plain MP4, and/or a YouTube-ready MP4. It does not re-render frames and does not touch the database.

```bash
npm run triangle -- encode sequence/ --gif
npm run triangle -- encode sequence/ --mp4
npm run triangle -- encode sequence/ --gif --mp4 -o out/

# YouTube-ready 4K upload: a short loop, or a multi-hour stream-copy of it
npm run triangle -- encode loop-4k/ --youtube
npm run triangle -- encode loop-4k/ --youtube --loop-hours 8
npm run triangle -- encode loop-4k/ --youtube --loop-repeats 1000 --silent-audio
```

| Flag | Default | Meaning |
| ---- | ------- | ------- |
| `<sequence-dir>` | | Directory with `sequence.json` and the PNG files it lists. |
| `--gif` | off | Write `sequence.gif` with the pure-JS encoder (`gifenc`). No ffmpeg. |
| `--mp4` | off | Write `sequence.mp4` via ffmpeg (`yuv420p`, `+faststart`). Odd width/height are padded by 1 px (not scaled). Unchanged by `--youtube`. |
| `--youtube` | off | Write `sequence-youtube.mp4` with H.264 High profile, level 5.1, `yuv420p`, BT.709 tags, a closed GOP, and `+faststart`. Requires ffmpeg with `libx264`. |
| `--loop-hours <h>` | off | Stream-copy the YouTube MP4 until it is at least `h` hours long (`0 < h <= 12`). Implies `--youtube`. |
| `--loop-repeats <n>` | off | Stream-copy the YouTube MP4 exactly `n` times (`1..100000`). Implies `--youtube`. Mutually exclusive with `--loop-hours`. |
| `--silent-audio` | off | Add a silent AAC-LC stereo 48 kHz track to the YouTube MP4 (and its long loop). |
| `--dither` | off | Floyd–Steinberg dither when mapping GIF pixels onto the palette. |
| `--ping-pong` | off | Play frames forward then backward (endpoints not repeated) for a seamless loop. Only reorders the encoder input; `sequence.json` and the PNGs are unchanged. |
| `--fps` | manifest `fps` | Encoder timing only. Does not rewrite `sequence.json`. |
| `-o` / `--out` | the sequence directory | Where outputs are written. |

At least one of `--gif`, `--mp4`, or `--youtube` is required. GIFs loop forever. The same frames + fps + dither flag produce a byte-identical GIF. `--ping-pong` removes the hard jump from the last frame back to the first: a 4-frame sequence plays 0,1,2,3,2,1. Without it, output is unchanged. ffmpeg is optional: missing ffmpeg fails `--mp4` / `--youtube` with a clear error and leaves no partial file; `--gif` still works.

### YouTube preset and closed GOP

`--youtube` is opt-in, so `--mp4` stays exactly as it was. The YouTube path writes `sequence-youtube.mp4` with `libx264`, `-profile:v high -level 5.1`, `-pix_fmt yuv420p`, BT.709 tags (`-colorspace`, `-color_primaries`, `-color_trc`) with matching `colorprim=bt709:transfer=bt709:colormatrix=bt709` x264 params so the H.264 stream itself is tagged, and `scale=out_color_matrix=bt709` so the RGB frames are converted with the BT.709 matrix rather than the sRGB default. It uses `-movflags +faststart`, two B-frames, CRF 18 capped at `-maxrate 45M -bufsize 90M`, and a closed GOP (`-g K -keyint_min K -sc_threshold 0`, `x264-params open-gop=0:scenecut=0`).

`K` is the keyframe interval. `chooseKeyint(frameCount, fps)` picks the largest divisor of the **output** frame count that is at most `round(fps / 2)` — 15 at 30 fps, 12 at 24 fps. A divisor means the keyframe grid closes exactly at the loop seam. If a loop is too short or prime to give `K >= 4`, encoding still runs but the result warns that keyframes are dense and bitrate will rise.

### fps handling

24–60 fps pass straight through. Below 24 fps, frames are held to 24 fps when `24 % fps === 0` (for example 12 fps becomes 24 fps with each frame twice) and keyint/loop duration are computed from the 24 fps output count. Any other low rate (10, 16, 18, …) is an error that asks for `--fps 24` or a re-authored loop. Above 30 fps is only a warning: YouTube's 4K level 5.1 limit is 30 fps.

### Long loops without re-encoding

`--loop-hours` and `--loop-repeats` first build the base YouTube MP4, then write `sequence-youtube-<h>h.mp4` (or `sequence-youtube-<n>repeats.mp4`) with ffmpeg's concat demuxer: a temp list repeats the base file, `-f concat -safe 0 -c copy -movflags +faststart` joins it, and `.partial` is renamed into place. There is no re-encode, so the short loop becomes a multi-hour upload in seconds and keeps the same GOP and optional audio. `repeats = ceil(hours × 3600 / loopSeconds)`, where `loopSeconds = outputFrameCount / outputFps`; `--loop-repeats` uses the count directly. The CLI result adds `longLoop: { path, repeats, loopSeconds, durationSeconds, estimatedBytes }`; `estimatedBytes` is base file size × repeats, and a result warning appears above about 50 GB.

### 4K

A recipe canvas up to 20,000 px on a side is valid, so `canvas: { width: 3840, height: 2160 }` is a legal recipe. From the 1920×1080 starter recipes, the CLI-only way to render 4K frames is `triangle loop <recipe> --width 3840` (PAT-225), then `triangle encode loop-4k/ --youtube --loop-hours 8`. Rendering and encoding 4K frames is slow and memory hungry; `encode --youtube` adds a heads-up warning when `width × height × frames` is over about 2 billion pixels (roughly 240 frames at 4K). It is a warning, not a cap.

WebM is deferred.


## Recipe reference (schemaVersion 1)

```json
{
  "schemaVersion": 1,
  "name": "green-field",
  "canvas": { "width": 1080, "height": 1080, "background": "#2e7d32" },
  "layers": [
    {
      "designs": {
        "layout": { "style": "random", "count": 2500 },
        "size": { "min": 1.5, "max": 5, "format": "percent", "basis": "canvas-width" },
        "palette": ["#2e7d32", "#2e7d32", "#2e7d32", "#e9877f"],
        "fill": { "basis": "palette-random" },
        "stroke": { "basis": "defined", "color": "#ffffff" },
        "line": { "width": 5, "format": "percent", "basis": "size" },
        "rotate": { "basis": "random" }
      }
    }
  ]
}
```

| Field | Options | Notes |
| ----- | ------- | ----- |
| `canvas` | `width`, `height` (px), `background` (`#rrggbb`) | |
| `layers` | 1–8, each self-contained (no inheritance) | optional `name`; optional `opacity` (0–1, default 1); optional `blend` (`normal`, `multiply`, `screen`, default `normal`); optional `frame` (layout rectangle); optional `transform` (engine 2.10.0). Paint bottom to top. Streams are `seed:layerN:*` by **index**, so appending a layer never reshuffles earlier ones; reordering layers does. Engine 1.2.0 and later (new art, `validate`, save/upgrade onto those pins) cap the sum of drawn polygons across layers at 200,000. A singular fill and stroke is one polygon per triangle. On engine 2.11.0 each visible paint in `fills` or `strokes` adds a polygon, and Lab's 20,000-item inline-SVG threshold uses the same count; above it Lab previews a server PNG up to the 200,000 budget. Pinned 1.0.0 / 1.1.0 revisions still load, roll, and resize historically valid grids (up to 1000×1000). |
| `frame` | `{ x, y, width, height, format }` | optional. Layout fills this rectangle instead of the canvas. `format` is `percent` (default, of canvas width/height) or `pixel`. Defaults: `x`/`y` 0, `width`/`height` 100. Negative and oversized values are allowed; a frame entirely off-canvas is valid and draws nothing visible. Only the outer canvas clips for most layouts — framed tessellate on engine 2.8.0+ and an explicit frame with a non-zero `transform.rotate` on engine 2.10.0+ also clip to the frame. Size and line percent bases still use the canvas. Engine 1.3.0. |
| `transform` | `{ rotate }` | optional, engine 2.10.0. `rotate` is degrees clockwise from up, or a compass point (N=0). Rotates the layer content about the frame centre for any layout. Filling layouts generate over the rotated frame AABB then clip. **Adds** to tessellate `layout.angle`. Per-item `designs.rotate` (or a rotation field) is local in the rotated frame: final rotation is `localRotation + transform.rotate`. Omitted / 0 / N matches the unrotated layout. Older pins reject `transform.rotate`. Start from `layer-rotate-grid-45`, `layer-rotate-tessellate-45`, or `layer-rotate-scatter-45`. |
| `layout` | [`{ style: "flow", ... }`](#flow-layout), `{ style: "random", count }`, `{ style: "grid", rows, columns }`, `{ style: "tessellate", columns, angle? }` (2–1000), or `{ style: "sierpinski", depth? }` | grid outer points lie on the layer's layout-frame edges; random points fill the frame. Omitted `frame` is the full canvas. `tessellate` (engine 1.5.0) tiles the frame edge to edge with alternating up/down equilateral triangles: side `s = 2 × frame width / columns`, rows `ceil(frame height / (s·√3/2))`, `(columns + 1) × rows` items in row-major order (≤ 200,000 per layer, validated). Edge tiles overhang the frame; engine 2.8.0+ clips framed tessellate to the frame (SVG `clipPath`), while unframed tessellate and other layouts stay canvas-clipped only. Engine 2.9.0 optional `angle` (degrees or compass, N=0) rotates the whole lattice about the frame centre; tiles generate over the rotated frame AABB then clip. It fixes side and rotation: `size` is ignored and `rotate` must be omitted or `{ basis: "defined", value: 0 }` (compass `N` equals 0). With stroke `none` it is gap-free; a stroke shrinks each tile (stroke-fit) and leaves grout. Positions use no random draws. Start from `tessellate-palette-random`, `tessellate-palette-loop`, `tessellate-grout`, `tessellate-framed`, `tessellate-angle-ne`, or `plot-tessellate` (one ink, line width 0, shared edges for `--plot`). `sierpinski` (engine 2.15.0) is a classic gasket fitted to the frame: depth-first cells, item count `3^depth` (default 4; depth above 11 exceeds 200k); fixes side and rotation like tessellate; older pins reject it. Start from `sierpinski-depth-0`, `sierpinski-depth-3`, or `sierpinski-palette-loop` |
| `size` | `min`, `max`; `format` `percent` (default) or `pixel`; `basis` `canvas-width` (default) or `canvas-height` | side length of the triangle; random between min and max. Still required and validated under `tessellate` and `sierpinski`, but ignored there |
| `palette` | list of `#rrggbb` or `{ color, weight }` | plain hex counts as weight 1; `{ color, weight }` (positive finite weight, engine 2.13.0) lets `palette-random` favour ground colours without repeating hex; `palette-selected` / `palette-loop*` use color order and ignore weights; pins before 2.13.0 reject object entries; repeating a hex remains a valid equal-weight shorthand |
| `fill`, `stroke` | `basis`: `none`, `defined` (+`color`), `random`, `palette-selected` (first color), `palette-random`, `palette-loop`, `palette-loop-reverse`, `pixel`, `range` (+`from`, `to`); fill also `match-stroke` (+`colors`) | `stroke` defaults to `none`. `match-stroke` fills with the sampled outline when that hex is in `colors`, else `fill="none"` (no extra draw). A `range` stroke is copied onto the fill for every triangle (engine 2.0.0); engine 1.7.0 applied the `colors` list to those interpolated hexes and left the interiors empty. `pixel` samples the layer `image` at the triangle centre (nearest pixel, edge clamp; `contain` outside and alpha < 128 are none). `range` (engine 1.7.0) draws one `t` uniform on [0, 1) from `seed:layerN:fill` or `seed:layerN:stroke` only when that side uses it, and mixes `from`→`to` in OKLCH (short-way hue; chroma below `1e-4` uses the other endpoint's hue). Gamut: linear sRGB clip to [0, 1], nearest 8-bit lowercase hex. `t=0` is `from`, `t=1` is `to`, and equal endpoints stay that color. Engines 1.0.0–1.6.0 reject it. Start from `color-range`, `color-range-stroke`, or `color-range-lightness` |
| `fills`, `strokes` | arrays of the same bases as `fill` and `stroke` (1–8); each paint may set `opacity` (0–1, default 1), `hidden`, `id`, and `label` (2.12.0); a stroke paint may also set `line` | optional, engine 2.11.0. Index 0 is the bottom paint. Visible fills draw first, then visible strokes, each as its own polygon on one triangle inset by the widest visible stroke. `hidden: true` and `basis: "none"` are skipped and do not draw a random number. A list replaces that side, so set `fill` or `stroke` to `{basis:"none"}`. Omit every `id` to key streams by array index (`seed:layerN:fill:0`); set `id` on every paint (unique, `[A-Za-z0-9_-]`, 1–64) so a reorder keeps each stream. A one-element list is not the singular slot. `match-stroke` copies the topmost visible stroke only, including a pixel miss. `tone` shifts every paint of each targeted role after placement. A colour `field` applies one lightness offset, sampled once, to every fill. `base.lock` of `fill` applies only when `fills` is absent; `stroke` and `line` apply only when `strokes` is absent. Pins before 2.11.0 reject the fields. Start from `paint-stack` |
| `layouts`, `sizes`, `palettes`, `rotates`, `lines`, `tones`, `placements`, `images` | arrays (1–8) of the same shapes as the singular fields; each entry may set `id`, `label`, and `hidden`; `palettes` entries use `{ colors: (#rrggbb \| { color, weight })[] }` (weights need engine 2.13.0) | optional, engine 2.12.0. Index 0 is the bottom of the stack (same as paints). The **topmost visible** entry wins and replaces that singular field for generation; hidden entries stay stored for toggling and import/duplicate and do not change RNG streams or output. When every entry is hidden the singular field is used (`layout` / `size` / `palette` stay required as that fallback). Paint lists keep bottom-to-top stacking. `fields` stays a multi-target list, not variants. Pins before 2.12.0 reject these lists. Start from `design-stack` |
| `image` | `{ source: { type: "data-uri", uri }, fit }` | optional. Required when fill, stroke, or a paint in `fills` / `strokes` is `pixel`, and when `placement` or `tone` is set. `uri` is a PNG `data:image/png;base64,…` (≤ 512 KiB **decoded** on engine 2.3.0+; older pins still cap base64 character length at 524288; ≤ 1024×1024 px, non-interlaced). A single valid IHDR (spec bit depth and colour type) is checked before decode; inflate output is bounded. `fit` is `cover` (default), `contain`, or `fill`. Maps over the full canvas. |
| `placement` | `{ when, action, maxAttempts?, sample? }` | optional, engine 2.1.0. Samples `image` (same fit as `pixel`). `when` describes the pixels to avoid: a triangle whose sampled points match is skipped or retried, not drawn as described. `when.match` is `{ type: "color", color, tolerance }` (OKLab ΔE ≤ tolerance, tolerance 0..1) or `{ type: "channel", channel, min, max }`. Channels: `luminance`, `hsl-h`, `hsl-s`, `hsl-l`, `oklch-l`, `oklch-c`, `oklch-h`. Hue wraps when min > max (330..30); 0 and 360 are the same hue. `when.alpha` is `{ min, max }` in 0..255. Omitted alpha skips the match when alpha < 128. `when.invert` defaults to false; invert: true flips it, so the triangle matches the described pixels instead. Default sample is the triangle centre. Engine 2.4.0 adds `sample`: `centroid` (default when omitted), `vertices` (three corners), or `all` (centre + corners); a triangle matches when any sampled point matches `when`. Engines before 2.4.0 reject `sample`. Engines before 2.4.0: a `contain` sample outside the image never matches. Engine 2.4.0+: outside the image is transparent (alpha 0). `action` `skip` drops a match. `action` `retry` (only layout `random`) draws `fx + range(0, fw), fy + range(0, fh)` from `seed:layerN:placement`, up to `maxAttempts` (default 4, range 1..16), and drops the triangle if every attempt matches. Subjects that cover about half the frame often need `maxAttempts` 8–16. Size, rotation, and line stay; a `pixel` fill or stroke is sampled again at the final centre. Engines before 2.1.0 reject the field. `validate_recipe` and `triangle validate` warn (without failing) when `fit` is `contain` and the image aspect differs from the canvas, and when `retry` omits `maxAttempts`. Start from `placement-skip-quadrant`, `placement-retry-subject`, or `placement-sample-vertices`. |
| `tone` | `{ when, targets?, mode?, amount }` | optional, engine 2.3.0. After colours resolve (and after `placement`), samples `image` at the triangle centre with the same `PixelCondition` grammar as `placement`. When the condition matches, shifts OKLCH lightness on each targeted non-null colour (`targets` defaults to `["fill"]`; also `stroke` or both). `mode` `shift` (default): `L' = clamp(L + amount, 0, 1)`. `proportional`: `L' = clamp(L + amount·Lp, 0, 1)` where `Lp` is the sampled pixel's OKLCH L. `amount` is finite, non-zero, −1..1. C and h are kept; back to sRGB via linear→gamma, per-channel clip, round to `#rrggbb`. Null colours stay null. No RNG. `match-stroke` binds against the untoned stroke, then tone applies. Engines before 2.3.0 reject the field. Start from `tone-darken-quadrant`. |
| `fields` | non-empty array (max 8) of `{ type, target, range, ... }`; `type` is `noise`, `radial`, `linear`, or `wave`; `target` is `size`, `rotation`, `colour`, or `density`; `range` is `{ min, max }` with `max >= min` | optional, engine 2.5.0. Samples one scalar per triangle at its normalized centre (`x`,`y` in 0..1, top-left origin) to modulate a design target. The evaluator uses the full canvas (`x / canvas.width`, `y / canvas.height`), not canvas pixels and not the layer's layout frame. `noise` adds `scale` (positive, ≤ 1000) and `octaves` (integer 1..8). `radial` adds `centre` (`x`,`y` in 0..1, default the middle) and maps distance-to-centre over the farthest corner. `linear` and `wave` add `angle` (degrees clockwise from up, like `rotate`); `wave` also takes `frequency` (cycles across the span, positive, default 1) and `phase` (0..1 turns, default 0). Targets must be unique per layer. Engine 2.5.0 wires `target: "size"`: the sampled value is in `size` units, clamped to `size.min`/`size.max`, then the usual `format`/`basis` conversion applies and stroke-fit still shrinks the drawn side. A locked `size` from `base` wins over the field. It also wires `target: "rotation"`: the sampled value is the angle in degrees clockwise from up (the same units as `rotate`), sets the angle absolutely, and replaces the rotate draw (no draw from `seed:layerN:rotate`); a locked `rotation` from `base` wins. The value is used as-is, so a range like `-180`..`180` points as written. It also wires `target: "colour"`: the sampled value is an OKLCH lightness offset in the same units as `tone.amount`, used as written (`L' = clamp(L + value, 0, 1)`, C and h kept). It applies tone's 2.3.0 shift mapping to the fill (tone's default target) after colours and placement resolve; null fills stay null, and a matching `tone` then applies on top. Hue is unchanged because tone's mapping is lightness-only. A locked `fill` from `base` wins over the field. It also wires `target: "density"`: the sampled value is a keep probability, clamped to [0, 1] (0 keeps none, 1 keeps all). Each slot draws one uniform from `seed:layerN:field` after the field salts and is culled when the draw is below `1 - keep`; density runs after placement (including retry and `sample` containment), so a culled slot still consumed its position/placement draws and still counts against the declared item count and 200,000 budget. A pinned item with a locked `position` from `base` is never culled. Colour and density fields still apply under tessellate, which fixes only size and rotation. Each field takes one salt from `seed:layerN:field` at layer start, only when the layer has fields; noise uses the salt so layers and fields do not share a lattice. The evaluator is pure and deterministic (frozen into the 2.5.0 engine); noise is vendored in-repo. Locked traits from `recipe.base` (`base.lock`, PAT-134) always win: a locked `size`, `rotation`, or `fill` overrides its field, and a locked `position` is never density-culled. Pins before 2.5.0 reject fields with `requires engine 2.5.0`. Start from `fields-flow-gradient` (all four types and targets) or the focused `fields-noise-size`, `fields-radial-rotation`, `fields-linear-colour`, and `fields-wave-density` presets. |
| `base` | `{ scene, lock, ids? }` or hosted `{ rollId, lock, ids? }` | optional, engine 2.2.0. Inline resolved scene used as a generate base. `lock` is a non-empty list of `position`, `size`, `rotation`, `fill`, `stroke`, `line`. Matched items copy locked traits; unlocked traits generate as usual (including pixel sampling from a new `designs.image`). Match by stable item `id` / `L${layer}:I${index}` slot (generation index), never array position alone. Base items beyond the new count are dropped; slots beyond the base generate fresh. Optional `ids` locks only those base item ids. **Stream rule (skip):** a locked trait does not call its RNG stream for that item; streams stay independent per trait. CLI: `roll --base scene.json --lock position,size` and `--scene-out file`. Hosted MCP `roll` / `sequence` and `POST /api/rolls` accept `{ rollId, lock, ids? }` instead of `scene` and load the roll's `scene_json` at the boundary (exactly one of `scene` or `rollId`; rolls saved before 2.2.0 have none). Saved rolls persist the resolved scene in `rolls.scene_json`. Engines before 2.2.0 reject `base`. |
| `line` | `width` (a number, or `{ min, max }`); `format` `pixel` (default) or `percent`; `basis` `size` (default), `canvas-width`, `canvas-height` | stroke width; triangles shrink so outlines fit. `{ min, max }` (engine 1.6.0) samples each triangle uniformly on [min, max) from `seed:layerN:line` and does not move position, size, color, or rotation draws. `min` and `max` are finite, `min >= 0`, `max >= min`. `min === max` matches a fixed `width` of that number. Percent of `size` uses that triangle's sampled side. A fixed number draws nothing from the line stream. Engines 1.0.0–1.5.0 reject a range. Start from `stroke-width-range` (0.5%–2% of canvas width) |
| `rotate` | `defined` (+`value`), `random` (`min`=0, `max`=360), `values-random` / `values-loop` / `values-loop-reverse` (+`values`) | per-item degrees clockwise from pointing up (the apex), or `N`, `NE`, … `NW`. Equilateral triangles have 3-fold symmetry, so only rotation mod 120° is visible and the largest apparent tilt is 30° (NE looks like an inverted triangle tilted ~15°). For an obvious tilt use 15°, 30°, or 90°; pair rotation with a non-symmetric cue for a readable direction. On engine 2.10.0+ this is local in the layer's rotated frame (`+ layers[].transform.rotate`). |
| `template` | `{ "shape": "triangle" }` (default) | |

Two-layer example (fill field, then a stroke haze). Streams stay `seed:layer0:*` / `seed:layer1:*`, so editing the top layer never moves the base:

```json
{
  "schemaVersion": 1,
  "name": "layered-stroke",
  "canvas": { "width": 1080, "height": 1080, "background": "#e85d4c" },
  "layers": [
    {
      "name": "fill",
      "designs": {
        "layout": { "style": "random", "count": 420 },
        "size": { "min": 3, "max": 9 },
        "palette": ["#e85d4c", "#1b2a4a", "#f4a261", "#2a9d8f"],
        "fill": { "basis": "palette-random" }
      }
    },
    {
      "name": "stroke",
      "opacity": 0.6,
      "blend": "normal",
      "designs": {
        "layout": { "style": "random", "count": 380 },
        "size": { "min": 4, "max": 11 },
        "palette": ["#ffffff", "#1b2a4a"],
        "fill": { "basis": "none" },
        "stroke": { "basis": "palette-random" },
        "line": { "width": 8, "format": "percent", "basis": "size" }
      }
    }
  ]
}
```

Two oversized grids shifted apart (the top lattice is the same grid moved right 3% and down 2%; both bleed past the canvas and clip):

```json
{
  "schemaVersion": 1,
  "name": "offset-grids",
  "canvas": { "width": 1440, "height": 3120, "background": "#101014" },
  "layers": [
    {
      "name": "base",
      "frame": { "x": -5, "y": -3, "width": 110, "height": 106 },
      "designs": {
        "layout": { "style": "grid", "rows": 26, "columns": 12 },
        "size": { "min": 6, "max": 6 },
        "palette": ["#f2c14e", "#f78154", "#4d9078"],
        "fill": { "basis": "palette-loop" }
      }
    },
    {
      "name": "offset-outline",
      "frame": { "x": -2, "y": -1, "width": 110, "height": 106 },
      "designs": {
        "layout": { "style": "grid", "rows": 26, "columns": 12 },
        "size": { "min": 6, "max": 6 },
        "palette": ["#ffffff"],
        "fill": { "basis": "none" },
        "stroke": { "basis": "defined", "color": "#ffffff" },
        "line": { "width": 2, "format": "pixel" }
      }
    }
  ]
}
```

Unknown keys are rejected, so typos surface immediately (`validate_recipe` or `npm run triangle -- validate <file>` names the exact path).

Presets to start from live in `packages/triangle-core/fixtures/recipes/v1/` (`list_presets` over MCP).

## Batch exploration

Submit one spec with `npm run --silent triangle -- batch spec.json` or pipe JSON to `batch -`. Start with `--dry-run` to check counts and sample diffs. This example assumes a stored recipe with a random rotation range and a defined fill color on its first layer.

```json
{
  "name": "size-vs-rotation-night1",
  "notes": "Compare size and angle at a fixed seed",
  "base": "my-recipe",
  "axes": [
    { "path": "layers.0.designs.size.max", "values": [20, 40, 80] },
    { "path": "layers.0.designs.rotate.max", "range": { "from": 0, "to": 90, "steps": 4 } },
    { "path": "layers.0.designs.fill.color", "values": ["#ffffff", "#ff6600"] }
  ],
  "mode": "grid",
  "seeds": { "mode": "fixed", "seed": "abc" },
  "overrides": [{ "layers.0.designs.size.max": 60, "canvas.width": 1200 }],
  "max": 300
}
```

The grid produces 24 combinations followed by one explicit variant of the base. For seeded sampling, change `mode` to `"random"` and add `"randomSample": { "count": 200, "seed": "s1" }`. Share the returned `reviewUrl` and counts. The command saves unreviewed rolls and prints one JSON line without images.

- Use a stored name, ID, revision such as `my-recipe@3`, or an inline recipe as `base`. Each path must already point to a scalar. Variants are saved as revisions of a separate recipe named `batch-<id>`.
- `zip` pairs equal-length axes. Ranges include both endpoints for two or more steps. Random draws use replacement. Explicit overrides count toward the limit in every mode.
- `{"mode":"list","values":["a","b"]}` cycles seeds by variant index. `{"mode":"perVariant"}` appends the index to an optional seed, falling back to the sampling seed or batch name.
- `--name` and `--max` override the spec. The default limit is 200 and the maximum is 1000. Oversized runs fail before rendering. Invalid combinations are skipped with up to five reasons in the saved run summary.
- `--ephemeral` writes numbered PNGs and a labeled contact sheet to a fresh directory. It opens the store only to read a stored base and prints the directory and count.

From a TypeScript script at the repo root, run against local SQLite with the same spec.

```ts
import { readFileSync } from 'node:fs';
import { runBatch } from '@canvas-sketch-vibe/triangle-core/batch';
import { openAppStore } from './server/persistence/index.js';

const store = openAppStore('data/art.sqlite');
try {
  const spec = JSON.parse(readFileSync('spec.json', 'utf8'));
  console.log(JSON.stringify(await runBatch(store, spec, { source: 'script' })));
} finally {
  store.close();
}
```

### Reviewing a batch

Submit one spec with `npm run --silent triangle -- batch spec.json` or MCP `run_batch`. Give the owner the returned review URL. Open /batches to resume review, keep with K, reject with X and undo with U. Kept rolls appear in Rolls and Artworks. Use the tile preview to re-roll in Lab.
