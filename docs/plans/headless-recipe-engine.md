# Headless Recipe Engine (spike plan)

Rethink of how canvas-sketch-vibe makes art: a **headless, JSON-in / JSON-out triangle engine** with SQLite storage, an MCP server, and a thin UI. This doc captures the decisions from the planning conversation (Oct 2026) so any agent can pick the work up async.

**Scope:** spike. Add alongside the existing app; do **not** make drastic changes to the current editor, preview, or `sketches/*.json` flow.

**How to use this doc:** read [Decisions](#decisions), then [First slice](#first-slice-progress-checklist). Check boxes as you go and append to [Decision log](#decision-log) when something changes. Unresolved items live in [Open questions](#open-questions).

**Agent guidance:** [`AGENTS.md`](../../AGENTS.md) routes tasks to skills. For this plan: `versioning` (when to bump schema/engine/scene/DB/tool versions), `verify` (proof + self-heal loop), and `engineering-principles` (pstack principles mapped to this repo).

---

## Why

- The UI (inspector, design rows, overrides) is the hardest part to get right and the main source of friction. The creative power should live in a **recipe**, not in form chrome.
- The current model stores the same values three ways (`params`, `designRows`, `layers[].overrides`) and mixes in 3D-only fields (`fogNear`, `ambientLight`, `depthMin`). See `sketches/examples/default-new-sketch.json`.
- Generation lives in `src/features/preview/runtime/` and imports `three`, so only the browser can produce a piece.
- Schema drift during development has repeatedly **broken earlier draft recipes**. Major pain point.
- The target output is flat 2D art: see [Inspiration](#inspiration).

## Inspiration

Instagram grids of the owner's past work (saved in `docs/plans/assets/headless-recipe-engine/`):

| File | What it shows |
| ---- | ------------- |
| `ig-grid-random-fields.jpg` | **Primary v1 target.** Single-layer random fields: thousands of filled triangles with a stroke, palette-random fill, random rotation. Several fade small→large top→bottom (size by y). |
| `ig-grid-layered-stroke.jpg` | Stroke-only and mixed fill/stroke layers, nested/concentric triangles, transparency/haze, grid layouts. |
| `ig-grid-patterns.jpg` | Grid patterns, chevrons/zigzag paths, and one image-sampled (pixel color) photo mosaic. |

**First acceptance target:** recreate the top-left piece of `ig-grid-random-fields.jpg` (green background, pink/white palette-random fill, white stroke, random positions/rotation) and get convincing new variations on each refresh.

## Lessons from the original project

The original is [goodeats/epic-pppaaattt](https://github.com/goodeats/epic-pppaaattt) (Remix + Prisma + SQLite). This repo was an attempt to rebuild it; the headless approach is meant to be easier to stick with than a frontend-heavy rebuild. Remaining ideas (linked-list rows, watermark, print units) are in [`docs/reference-inspiration.md`](../reference-inspiration.md). Paths below are in that upstream repo.

- **Pipeline** (`app/services/canvas/draw.service.ts`): load assets → background → build layers → draw layers → watermark. For each item `0..count`, independently pick position, size, fill, stroke, line, rotate, template (`layer/build/build-draw-layers.layer.items.service.ts`), then draw to a 2D canvas.
- **Design vocabulary** (keep it): `layout`, `template`, `size`, `palette`, `fill`, `stroke`, `line`, `rotate`. Each has a `basis`:
  - fill/stroke: `defined`, `random`, `palette-selected`, `palette-random`, `palette-loop`, `palette-loop-reverse`, `pixel` (`app/schema/fill.ts`, `stroke.ts`)
  - rotate: `defined`, `random`, compass `N..NW`, `visible-random`, `visible-loop`, `visible-loop-reverse` (`app/schema/rotate.ts`)
  - layout: `random` (count) or `grid` (rows × columns) (`app/schema/layout.ts`)
  - size/line: `format` percent|pixel, `basis` width|height|canvas-width|canvas-height (line also `size`)
- **Randomness** was unseeded `Math.random()` (`app/utils/random.utils.ts`): refresh = new arrangement, but a great roll could never be recovered.
- **Size** was a single value, not a range.
- **Inheritance**: layers inherited artwork-version designs and overrode per type (`app/services/artwork/version/generator/build.layers.service.ts`).
- **Storage** started as one table per design type; the June 2024 migrations added an `attributes` JSON string to `Design` and moved values into it (`prisma/data-migrations/populate-design-attributes-by-type.ts`). It was already drifting toward JSON blobs.
- **Too much ceremony**: artwork branches, merge requests, linked-list ordering, and a heavy UI around a simple core. Don't repeat that.

---

## Decisions

### D1. Architecture: pure engine, everything else is a wrapper

- `generate(recipe, seed) → scene` is pure TypeScript: no `three`, no DOM.
- Renderers consume the scene: **SVG** (string, vector, print-crisp, diffable) and **PNG** (from SVG via resvg). Three.js becomes an optional future renderer, not the source of truth.
- Surfaces are thin wrappers over the same functions: **CLI**, **HTTP API**, **MCP server**, and a minimal **UI**. Headless-first.
- Image sampling (`pixel` basis) is in engine 1.4.0: embedded PNG data URI, `pngjs` decode, cover/contain/fill, nearest centre sample. Hosted assets/`sharp` remain later.

### D2. Randomness: random by default, seed saved per roll

Randomness within allowed ranges is **the point** (refresh 10,000 triangles → same feel, all-new positions/colors/sizes). Determinism is only for keeping a roll:

- Each refresh draws a **fresh random seed**; the seed is saved with the result.
- Same recipe + seed + engine version → same output. Lets you re-render a favorite at print size, or tweak palette while keeping composition.
- **Separate seeded streams per layer and design type** (e.g. `seed:layer0:position`, `seed:layer0:fill`) so enabling random stroke doesn't reshuffle positions.

### D3. Recipe v1: one canvas, one layer, design vocabulary from the original

Name the drawing attributes **designs** (original vocabulary). A recipe is a **canvas** plus **layers**; each layer has a set of designs.

```json
{
  "schemaVersion": 1,
  "canvas": { "width": 1080, "height": 1350, "background": "#2e7d32" },
  "layers": [
    {
      "name": "field",
      "designs": {
        "template": { "shape": "triangle" },
        "layout":   { "style": "random", "count": 10000 },
        "size":     { "min": 0.5, "max": 3, "format": "percent", "basis": "canvas-width" },
        "palette":  ["#2e7d32", "#f08080", "#ffffff"],
        "fill":     { "basis": "palette-random" },
        "stroke":   { "basis": "defined", "color": "#ffffff" },
        "line":     { "width": 0.08, "format": "percent", "basis": "size" },
        "rotate":   { "basis": "random", "min": 0, "max": 360 }
      }
    }
  ]
}
```

- `layers` is an **array from day one**. Engine 1.2.0 lifted the one-layer cap: 1–8 independent layers, optional per-layer `opacity` / `blend`, still `schemaVersion` 1.
- **Ranges** (`min`/`max`) are the main upgrade over the original's single-value size.
- Bases carry over by name from the original so old ideas map straight across.
- Scene output item shape: `{ shape, x, y, size, rotation, fill, stroke, lineWidth }`.

### D4. Storage: SQLite, JSON blob as source of truth

- One portable `.sqlite` file, images included as BLOBs. Use `node:sqlite` or `better-sqlite3` (not Prisma).
- **Rule:** anything derivable from the recipe stays in the JSON. Columns are either metadata (name, starred, timestamps) or **generated** from the blob via `json_extract`.
- **History is linear revisions only.** No branches or merge requests. Roll threads (`parent_roll_id`) are a separate tree and do not branch a recipe.
- **Rolls** model the actual workflow: an IG grid is a set of starred rolls (revision + seed).
- `recipe export` writes plain JSON for git/sharing.

```sql
CREATE TABLE recipes (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TEXT, updated_at TEXT
);

CREATE TABLE recipe_revisions (
  id TEXT PRIMARY KEY,
  recipe_id TEXT REFERENCES recipes(id),
  revision INTEGER NOT NULL,
  recipe_json TEXT NOT NULL,
  schema_version INTEGER GENERATED ALWAYS AS (json_extract(recipe_json, '$.schemaVersion')) STORED,
  width INTEGER GENERATED ALWAYS AS (json_extract(recipe_json, '$.canvas.width')) VIRTUAL,
  created_at TEXT
);

CREATE TABLE rolls (
  id TEXT PRIMARY KEY,
  revision_id TEXT REFERENCES recipe_revisions(id),
  seed TEXT NOT NULL,
  engine_version TEXT NOT NULL,
  starred INTEGER DEFAULT 0,
  png BLOB,
  created_at TEXT
);

CREATE TABLE assets (id TEXT PRIMARY KEY, name TEXT, mime TEXT, bytes BLOB);
```

### D5. Versioning: old drafts must never break

- Every recipe carries `schemaVersion`. Core ships migrations as pure functions (`v1 → v2 → …`); reads always migrate up to current.
- **Stored revisions are never rewritten in place.** Saving after a migration creates a new revision.
- **Permanent fixtures:** a folder of recipes from every schema version; a test asserts each still validates and renders. Breaking an old draft fails the build.
- Each revision and roll records an exact `engine_version`. Generate/re-render dispatches to that retained implementation. A missing version errors (stored PNG still returned when width is omitted). Opt-in upgrade creates a new revision/roll; originals stay unchanged. `schemaVersion` is a separate track.

### D6. 3D is months out: leave room, don't build it

- Renderers are separate from generation, so a Three.js renderer can consume the same scene.
- 3D arrives via a **schema migration**: a `depth` design type defaulting to `z: 0`, `template.shape` gaining e.g. `"tetrahedron"`. A v1 recipe in the 3D renderer is a flat plane. This doubles as the first real test of D5.

### D7. UI: a viewer, not an editor

- Recipe JSON pane + live SVG preview with inline schema errors (forms, if ever, generated from the schema).
- **Contact sheet** of rolls/variations (like the IG grids); click to star/promote.
- Later: compare two recipes (visual + JSON diff).

### D8. MCP tools (initial)

- `validate_recipe`: schema errors a model can act on
- `roll` / `generate`: recipe (+ optional seed) → scene JSON + seed
- `render`: returns a PNG so the model can see what it made
- `variations(recipe, n, mutate)`: n seeded variations as recipes + thumbnails — **stays deferred** (PAT-86). Compose with edit recipe JSON → `roll` with `count` 3–4 (the `make-art` loop). Revisit only with a new ticket if a dedicated mutate-and-thumbnails tool is still needed.
- `list_presets`

---

## First slice (progress checklist)

- [x] `packages/triangle-core/`: v1 Zod schema, seeded random with per-design streams, `generate(recipe, seed) → scene` (one layer; `random` + `grid` layouts; bases above)
- [x] `render-svg` + PNG via resvg
- [x] Fixture folder `fixtures/recipes/v1/` + "all fixtures validate and render" test (golden SVGs in `test/__goldens__/`)
- [x] CLI `roll <recipe> [--seed] [--count] [--format] [--width] [--scene]` and `validate` (`npm run triangle -- …`)
- [x] SQLite store (tables in D4) + CLI: `save`, `roll --save` / `roll <stored name>`, `recipes`, `rolls`, `star`/`unstar`, `export`, `export-roll` (`assets` table deferred until images arrive)
- [x] MCP server `packages/triangle-mcp/` (protocol `2026-07-28`, SDK v2 `serveStdio` + hosted `POST /mcp` Streamable HTTP): `list_presets`, `validate_recipe`, `roll` (returns PNGs; `render` folded in), `save_recipe`, `list_recipes`, `get_recipe`, `list_rolls`, `star_roll`, `get_roll_image`, `upgrade_recipe`, `upgrade_roll`; roll PNG/SVG resources and `resource_link` blocks; `make-art` prompt; project `.cursor/mcp.json`. `variations` deferred
- [ ] Minimal `/lab` route showing latest rolls in a grid
- [x] Acceptance: recreate the top-left piece of `ig-grid-random-fields.jpg` + convincing new variations on refresh (`fixtures/recipes/v1/green-field.json`; owner to confirm the look)

## Ship checklist (owner can use it day to day)

- [x] Make art from Cursor chat (MCP) and the terminal (CLI); usage guide [`docs/recipes.md`](../recipes.md); agent skill `make-art`
- [x] Keep work: revisions, saved rolls at full size, stars, print-size export (`export-roll -w`, `get_roll_image width`)
- [ ] Merge the PR stack into `main` in order: plan/engine → stack upgrades → store → MCP
- [ ] Owner smoke test on their machine: `nvm use && npm install`, enable **triangle** in Cursor → Customize → MCP, run the `docs/recipes.md` chat examples; confirm the green-field look (acceptance)
- [x] Browse/star/export stored rolls outside chat: `/rolls` recency feed (PAT-123). `/lab` stays the canvas editor (PAT-71)
- [x] Share one roll on an unlisted `/s/<slug>` link that works signed out; signed-in list at `/shares` (PAT-94). Rolls only until collections merge
- [ ] Optional: Cloud Agents run Node 24 by default (S-06) so cloud agents can use the MCP server too

**Engine layout** (`packages/triangle-core/src/`): `version.ts` (engine/scene/schema versions), `engines/` (frozen per-SemVer implementations), `engines.ts` (dispatcher), `recipe/schema-v1.ts` (public v1 barrel; live subschemas in `schema-*.ts` under `recipe/`; additive bases allowed), `recipe/parse-recipe.ts` (boundary parser + migration chain), `random.ts` (seeded streams), `generate.ts`, `render/render-svg.ts`, `render/render-png.ts` (Node-only, `/png` subpath), `store/` (Node-only `/store` subpath: recipe/roll Drizzle `schema.ts`, `recipe-store.ts` facade over `recipe-revision-store.ts` + `roll-store.ts`; generated SQL in `../migrations/`). Hosted Studio/auth/share/saved-design persistence lives in `server/persistence/` (`openAppStore`, PAT-245 / T-48) on the same SQLite file. `cli.ts` (program entry) + `cli/` (per-command modules and shared helpers).

Follow `.cursor/rules/file-naming.mdc` (kebab-case) and run `npm run typecheck`.

## Later (not v1)

- Recipe-level shared designs that layers inherit and override
- `size.basis: "position-y"` with a curve (top-small/bottom-large fades in `ig-grid-random-fields.jpg`)
- Hosted `assets` table / upload / MCP upload for images (engine 1.4.0 embeds a PNG data URI; photo mosaic look is in `poster-mosaic-*`)
- Hex and isometric lattices, mirror/kaleidoscope symmetry, and seeded per-cell subdivision for `tessellate` (PAT-96 follow-ups)
- Nested/inset repeats, chevron/path shapes (`ig-grid-layered-stroke.jpg`, `ig-grid-patterns.jpg`); per-layer clip/mask, more blend modes, frame-relative size/line bases (`frame-width` / `frame-height`)
- ~~Importer from existing `sketches/*.json` (`sketch-document-to-recipe.ts`)~~ — shipped (PAT-78): pure `sketchDocumentToRecipe(doc)` plus `triangle import <file-or-dir>` (`--save`, `--out-dir`), with named warnings for legacy-only features. Pixel/image embedding stays in PAT-76.
- Three.js renderer + `depth` design (D6)

## Open questions

Technical questions are tracked in [`docs/tech-decisions.md`](../tech-decisions.md). Resolved 2026-10-17: package location (T-01), SQLite driver (T-10), DB file (T-13), seeds and PRNG (T-04, T-05), units (T-12). Accepted by the owner: storage via Drizzle (T-16), Vitest-only tests, Node 24, Biome, TS 7 (T-17–T-20). Engine pinning is T-29 (was X-02). Still open there: S-06 (Cloud Agent Node 24), X-01.

## Decision log

| Date | Decision |
| ---- | -------- |
| 2026-10-17 | Initial plan (D1–D8) from planning conversation. Spike alongside existing app; one layer first; SQLite with JSON blob; `schemaVersion` + migrations + permanent fixtures; random by default with saved seed per roll; 3D deferred. |
| 2026-10-17 | Agent workflow: root `AGENTS.md` as a short routing index; `versioning`, `verify`, `engineering-principles` skills (pstack subset); `npm run verify` and `check:structure` (kebab-case + headless import boundary) as the definition-of-done gate. Six distinct "version" terms: `schemaVersion`, `engineVersion` (semver), `sceneVersion`, DB migration, tool contract, revision. |
| 2026-10-17 | Engine slice built (engine 1.0.0, schema 1, scene 1). Technical choices recorded in `docs/tech-decisions.md`. v1 design names: rotate list bases are `values-random` / `values-loop` / `values-loop-reverse` (original's `visible-*` named a UI concept); fill/stroke `none` is a basis; stroke shrinks size like the original. |
| 2026-10-18 | Store slice (DB migration `0000_init`). Store lives in `triangle-core` as a Node-only `/store` subpath (same pattern as `/png`) so the CLI and later MCP share one entry point; the pure engine (`.`) has no DB code. Recipes are keyed by unique `name`; `save` appends a revision only when the JSON differs (deep equal) and stores the JSON **as given**, migrating on read. Rolls store the PNG (at `--width` or canvas width), seed, engine version, item count; no scene JSON (X-02 lean). Default rollback journal (not WAL) so the `.sqlite` stays a single portable file. Plan's `recipe new` became `save` (upsert). |
| 2026-10-18 | MCP slice. Targets the current spec revision `2026-07-28` (stateless, no `initialize`, `server/discover`) with the official v2 TypeScript SDK; legacy clients are still served. Own package `packages/triangle-mcp` so the engine stays free of MCP deps. `render` folded into `roll` (every roll returns PNG previews); stored rolls are full canvas size, previews default to 512px. Recipe inputs advertise the full JSON Schema but are validated by `parseRecipe` and stored exactly as given. `variations` deferred. |
| 2026-11-07 | Hosted Streamable HTTP (PAT-80). `createMcpHandler(() => createServer({ dbPath: ART_DB_PATH }))` at `POST /mcp` on the Express app, in front of the browser auth gate. Static Bearer (`MCP_BEARER_TOKEN`); canonical Origin allowlist; fail closed if the secret is unset. Stdio + `.cursor/mcp.json` unchanged. |
| 2026-11-07 | PAT-99: hosted browser gate is GitHub OAuth (allowlisted numeric user id). Auth tables (`users`, `connections`, `sessions`) live in `art.sqlite` via Drizzle migration `0001_auth-tables`. |
| 2026-11-07 | PAT-98: stopped vendoring `reference/` (Dependabot was scanning lockfiles there). Inspiration notes: [`docs/reference-inspiration.md`](../reference-inspiration.md). |
| 2026-11-07 | PAT-83 Slice A (interim) + PAT-100: engine 1.1.0 adds fill `match-stroke` (no schemaVersion bump). Resize re-render uses explicit certified pairs (`1.0.0` → `1.1.0`) with frozen scene/SVG goldens; unverified pairs keep the stored PNG. Certified pairs do not close PAT-83 — exact engine pinning with retained historical engines is a follow-up. |
| 2026-11-07 | PAT-83 full pinning (T-29): retained engines `1.0.0` and `1.1.0`, dispatcher, exact pin on revisions and rolls, missing-version errors, opt-in `upgrade` / `upgrade-roll`. Certified-pair gate removed. |
| 2026-11-07 | PAT-74: engine 1.2.0 minor. `schemaVersion` 1 stays; `layers` is 1–8 with optional `opacity` / `blend` (`normal` \| `multiply` \| `screen`). Scene `layers` metadata and SVG group wrappers are omitted for default single-layer recipes so existing goldens stay byte-identical. Item cap 200,000 is the sum across layers. Layout placement goes through `resolveLayerLayoutFrame` (today: full canvas at 0,0) so a later bounds/offset ticket does not rewrite `resolvePosition`. |
| 2026-11-07 | PAT-74 hold: the 200k item-sum is an engine 1.2.0 / new-art budget (`assertItemBudget` on generate, validate, and save/upgrade onto 1.2.0+), not a `parseRecipe` schema refinement. Pinned 1.0.0 / 1.1.0 revisions still load, roll, and resize historically valid grids (up to 1000×1000). SVG 1.2.0 joins item markup in a loop so a cap-sized scene does not spread past V8's argument limit. |
| 2026-11-07 | PAT-115: engine 1.3.0 minor. `schemaVersion` 1 stays; optional `layers[].frame` (`x`, `y`, `width`, `height`, `format` percent\|pixel). Omitted frame takes the 1.2.0 full-canvas path verbatim (existing goldens byte-identical). Explicit `{x:0,y:0,width:100,height:100}` matches omitted. Negative/oversized frames allowed; clipping is the outer canvas viewBox only. No scene `frame` field — item `x`/`y` already record placement. Tessellate (PAT-96) not landed; whichever merges second wires frame into that layout. |
| 2026-11-07 | PAT-76: engine 1.4.0 minor, rebased onto PAT-115 (#73). Additive `designs.image` + fill/stroke `pixel` on `schemaVersion` 1. `pngjs` decode of an embedded PNG data URI; cover/contain/fill; nearest centre sample; no new RNG stream. Image fit maps over the full canvas, not the layout frame. Engine 1.4.0 keeps 1.3.0 frame resolution. Existing recipes + seeds stay byte-identical. Decoder HOLD: parse a single valid IHDR (spec depth/colour-type, no duplicates) and reject >1024px / interlaced before inflate; bound IDAT with `zlib.maxOutputLength`. |
| 2026-11-13 | PAT-123: hosted `/rolls` recency feed (newest first) plus `/rolls/:rollId`, with `view`, `recipe`, `engine`, `q`, and an opaque keyset `cursor`. Star and PNG/SVG export use the roll's exact pinned engine. Authenticated `/` redirects to `/rolls`. MCP `roll` `save` now defaults to true; `save: false` is the throwaway preview. No schema, engine, or DB migration. |
| 2026-11-10 | PAT-96: engine 1.5.0 minor. Additive layout `{ style: "tessellate", columns: 2..1000 }` on `schemaVersion` 1 (`applied-defaults.json` unchanged). `s = 2·W/columns`, `h = s·√3/2`, `rows = ceil(H/h)`, centres `x = k·s/2` for k in [0, columns]; `(k + r)` even is up (rotation 0, centroid `r·h + 2h/3`), odd is down (180, `r·h + h/3`). Row-major; no position/size/rotate draws; fill/stroke/line use their streams; stroke-fit still applies (grout). `size` is required but ignored; `rotate` other than omitted / `defined` 0 is a schema error. Per-layer `(columns + 1)·rows ≤ 200,000` is checked in `parseRecipe` (no historical recipe can hold tessellate, so this does not break old pins) and counts toward the cross-layer budget. Frame rule (PAT-115 merged first): W/H/offset are the layer frame; `pixel` sampling still maps over the full canvas. 1.0.0–1.4.0 throw on tessellate. Frozen `v1-5-0` / `rng-v1-5-0` / `svg-v1-5-0` (SVG identical to 1.4.0, copied because `check:structure` requires the trio). Scene goldens that were stamped 1.4.0 stay byte-identical: their tests now pin `generate(..., '1.4.0')` and assert 1.5.0 artwork matches. Frozen 1.4.0 compat goldens added (`offset-grids`, `poster-mosaic-grid`). |
| 2026-11-13 | PAT-102: engine 1.6.0 minor. `schemaVersion` 1 stays (`applied-defaults.json` unchanged). `line.width` is `number \| { min, max }` (finite, `min >= 0`, `max >= min`). A number draws nothing. A range samples each triangle uniformly on [min, max) from a new stream `seed:layerN:line` only; other streams stay put. `format` and `basis` apply to the sampled value; `basis: "size"` is that triangle's sampled side. `{ min: x, max: x }` matches fixed `x`. 1.0.0–1.5.0 throw on a range and still emit byte-identical scenes for fixed widths. `sampleLineWidth` is the hook later position/field modulators replace. Frozen `v1-6-0` / `rng-v1-6-0` / `svg-v1-6-0` (SVG copied from 1.5.0). Tessellate scene goldens stay stamped 1.5.0. |
| 2026-11-13 | PAT-103: engine 1.7.0 minor. `schemaVersion` 1 stays (`applied-defaults.json` unchanged). Fill and/or stroke `{ basis: "range", from, to }` (`#rrggbb`). One `t` uniform on [0, 1) from the existing `fill` or `stroke` stream, only when that basis is used. OKLCH short-way hue (equal 180° arcs increase hue). Chroma below `1e-4` (`ACHROMATIC_CHROMA`) uses the other endpoint's hue; both achromatic is a lightness ramp. Gamut is pure JS: OKLab (Ottosson 2021) → linear sRGB, clip [0, 1], IEC 61966-2-1, `Math.round` 8-bit lowercase hex. `t=0`/`t=1` and `from==to` return the endpoint with no conversion. `match-stroke` still copies the sampled stroke and draws no fill `t`. 1.0.0–1.6.0 throw on the basis. No new dependency. Frozen `v1-7-0` / `rng-v1-7-0` / `svg-v1-7-0` / `color-v1-7-0` (RNG and SVG copied from 1.6.0). Line-width scene goldens stay stamped 1.6.0. |
| 2026-11-13 | PAT-127: engine 2.0.0 major. `schemaVersion` 1 stays. Fill `match-stroke` with a `range` stroke copies that sampled hex onto every triangle and still draws no fill `t`. Engine 1.7.0 only copied a stroke whose hex was in `colors`, so interpolated samples stayed `fill: null` (hollow outlines). Discrete strokes (`defined`, `palette-random`, and the rest) still fill only when the hex is listed, so `cyan-outlines` and every earlier golden stay byte-identical. 1.7.0 remains frozen and hollow for this pair; it is not a 1.7.1 patch because a patch must not change output, and the same recipe + seed now generates a different scene. 1.5.0 and 1.6.0 cannot express `range` and already fill discrete matches. Frozen `v2-0-0` / `rng-v2-0-0` / `svg-v2-0-0` (RNG and SVG copied from 1.7.0; color math still `color-v1-7-0`). |
| 2026-11-14 | PAT-126: MCP `roll` still saves by default. An inline recipe with no name is stored as `untitled-` plus 16 hex chars of sha256 of the parsed recipe (schema key order, defaults applied), so the same recipe stays one stored recipe. `save: false` stays a throwaway. Unknown `/api` paths, including `/api/rolls/*`, return JSON `{ message: "Not found." }` before the SPA handler. No schema, engine, or DB change. |
| 2026-11-14 | PAT-92: nullable `rolls.parent_roll_id` (migration `0004_parent-roll-id`, on delete restrict). A child roll is a new row. `upgrade_roll` sets the parent to the source and keeps the source seed. Re-roll on the site uses a new seed; `engine: "current"` appends a linear revision at the current pin when the roll's pin differs and does not rewrite the parent. No recipe schema bump and no engine bump. |
| 2026-11-14 | PAT-71: `POST /api/rolls` `{ recipe, seed, engineVersion, parentRollId?, name? }` re-validates, `saveRecipe` (no-op when the JSON is unchanged), then `addRoll`. Lab's live preview is client `generate` + `renderSvg`. No schema, engine, scene, or DB change. Pixel decode stays on the server. |
| 2026-11-14 | PAT-116: engine 2.1.0 minor. `schemaVersion` 1 stays (`applied-defaults.json` unchanged). Optional `designs.placement` `{ when, action: "skip" \| "retry", maxAttempts? }` requires `designs.image`. `when` is the shared `PixelCondition` (color ΔE_OK, channel range including hue wrap, alpha, invert) that PAT-117 reuses. Sampling is full-canvas fit, floor, edge clamp; contain-outside is no-sample and never matches. Omitted alpha rejects a < 128 before invert. `skip` drops a match after the usual draws. `retry` (random layout only) draws up to `maxAttempts` (default 4) positions from a new stream `seed:layerN:placement` inside the layer frame and drops the item if every attempt matches. A relocated item keeps size, rotation, and line; `pixel` fill/stroke is re-sampled. Output count ≤ layout count. 1.0.0–2.0.0 throw `does not support placement`. Recipes without the field stay byte-identical. Frozen `v2-1-0` / `rng-v2-1-0` / `svg-v2-1-0` / `image-v2-1-0` / `pixel-condition-v2-1-0` (RNG and SVG copied from 2.0.0; SVG draw string unchanged). |
| 2026-11-15 | PAT-133: `triangle sequence` rotoscopes a PNG directory, or a video/GIF when ffmpeg is on PATH, into one layer (`--layer`, default 0) at one seed and an exact `--engine` pin. Recipe JSON still has no pin, and this command does not read or write the store, so `--engine` is required and is passed to `generate` with no latest-engine fallback. Each frame is downscaled to the image limits (≤1024 px per edge, ≤512 KiB decoded PNG bytes as of PAT-118 / engine 2.3.0) and injected as that layer's `designs.image` (existing `fit` kept). Output is local `frame-NNNN.png` files plus `sequence.json`. Default 12 fps, hard cap 240 frames. `placement.action: "retry"` on any layer is an error. No schema, engine, scene, or DB change at land; PAT-118 later changed the size units. |
| 2026-11-22 | PAT-134: engine 2.2.0 minor. `schemaVersion` 1 stays. Optional `recipe.base: { scene, lock, ids? }` locks `position` / `size` / `rotation` / `fill` / `stroke` / `line` from an inline resolved scene. Stable item ids `${seed}:L${layer}:I${index}`; match by id / layer+index slot. Count mismatch drops excess base items and generates fresh beyond the base. Stream rule (skip): locked traits do not consume their stream. Migration `0005_roll-scene-json` stores nullable `rolls.scene_json` on save. CLI `--base` / `--lock` / `--scene-out`; sequence `--chain-base first|previous` with `--lock` (MCP sequence mirrors). 1.0.0–2.1.0 throw `does not support base`. Absent `base` matches 2.1.0 geometry/colours (ids aside). Hosted `base.rollId` is a follow-up. |
| 2026-11-22 | PAT-139: hosted `recipe.base.rollId`. `roll`, `sequence`, `save_recipe`, and `POST /api/rolls` resolve `{ rollId, lock, ids? }` to the stored roll's `scene_json` at the boundary, then pass canonical `base.scene` to generate. Exactly one of `scene` / `rollId`; a missing roll is 404 / MCP `isError`, a roll saved before 2.2.0 has no scene, and a pre-2.2.0 pin still throws `does not support base`. No schema, engine, scene, or DB change; `getRollScene` now distinguishes a missing roll from one without a scene. |
| 2026-11-26 | PAT-84: remote-safe MCP lists and payload budgets. `list_rolls` and `list_recipes` take an app-level opaque `cursor` and return `nextCursor`; the keyset shape matches the `/rolls` feed (`createdAt`+`id`, or `updatedAt`+`id`), decoded by the store, and an invalid/tampered cursor is an `isError`. `roll` rejects `count × width` > 8192 preview pixels before rendering; remote HTTP previews default to 384px (stdio stays 512). Hosted `sequence` stops at 8 MiB of rendered output (PNG frames or GIF). No schema, engine, scene, or DB change. |
| 2026-11-27 | PAT-149: `validate_recipe` (and `triangle validate`) add an additive `warnings` array of `{ path, message }` next to `ok` / `schemaVersion` / `name`. The first warning fires for a layer with `placement` and `designs.image.fit: "contain"` whose PNG aspect ratio differs from the canvas: the contain margins never match the condition, so triangles can land in the letterbox. It is not an error; recipes still validate and generate. Core entry point `validateRecipe` (`recipeWarnings` + `parseRecipe` + `assertItemBudget`). No schema, engine, scene, or DB change; goldens stay byte-identical. |
| 2026-11-27 | PAT-164: Starred is a real route at `/rolls/starred`; `view` is no longer a feed query param. `RollFilters.starred` comes from the path (`?starred=true` on `/api/rolls`), `rollFeedHref` emits the route instead of `?view=starred`, and old `/rolls?view=starred` URLs 302 to `/rolls/starred` keeping the other query params. Static `starred` is registered before `/rolls/:rollId`. No schema, engine, scene, DB, or API write change. |
| 2026-11-27 | PAT-156: document the hosted MCP request-body cap instead of raising it. The MCP SDK's default `maxRequestBodySize` (4 MiB) answers `POST /mcp` with 413 before any tool runs; `packages/triangle-mcp/src/http.ts` leaves the option unset. The `sequence` tool description and docs separate that transport cap from the 48-frame / 2 MiB / 32 MiB decoded budgets and the 8 MiB output budget, and steer larger frame sets to https URL frames (fetched server-side, outside the body; PAT-88 stored references later). Tests: an HTTP POST over 4 MiB asserts 413 with `sequence` never reached, and 48 https URL frames pass the decoded and output budgets. No schema, engine, golden, DB, or infra change. |
| 2026-11-30 | PAT-151: set `maxRequestBodySize` (4 MiB via `MCP_HTTP_MAX_REQUEST_BODY_BYTES`) and `maxToolInputElements` (300000 via `MCP_MAX_TOOL_INPUT_ELEMENTS`) explicitly on the hosted MCP server (GHSA-46jr-4wx8-v453). `sequence` description/schema state the 4 MiB inline body cap and point larger frames at https URLs; 32 MiB remains the decoded total for fetched frames. Element cap sits above an inline `base.scene` that still fits the body. Tests: over-limit body → 413, over-limit tool-input elements → clear `isError`, at-limit `sequence` succeeds. Bearer still checked before body parse. No engine, golden, DB, or infra change. |
| 2026-11-28 | PAT-117 + PAT-118: engine 2.3.0 minor. `schemaVersion` 1 stays (`applied-defaults.json` unchanged). Optional `designs.tone` `{ when, targets?, mode?, amount }` reuses PAT-116 `PixelCondition`; after colours and placement, matched centres shift OKLCH L (`shift` or `proportional`); no RNG; `match-stroke` binds untoned then tone applies. 1.0.0–2.2.0 throw `does not support tone`. PAT-118 freezes the old base64-length PNG decoder as `engines/png-v1-4-0.ts` for 1.4.0–2.2.0; live decode/schema use ≤512 KiB decoded (outer guard 699052 chars) with engine-aware upgrade errors for oversized payloads on older pins. Recipes without `tone` stay byte-identical. Frozen `v2-3-0` / `rng-v2-3-0` / `svg-v2-3-0` / `image-v2-3-0` / `pixel-condition-v2-3-0` / `color-v2-3-0`. |
| 2026-11-28 | PAT-132: engine 2.4.0 minor. `schemaVersion` 1 stays. Optional `placement.sample` `centroid` \| `vertices` \| `all` (omit = centroid). A triangle matches when any sampled point matches `when`. Contain-fit letterbox samples are transparent alpha 0 (older pins keep no-sample). Default `maxAttempts` stays 4; `validate_recipe` hints when retry omits it. 2.1.0–2.3.0 throw `does not support placement sample`. Recipes without `sample` and without letterboxed contain placement stay byte-identical to 2.3.0. Frozen `v2-4-0` / `rng-v2-4-0` / `svg-v2-4-0` / `image-v2-4-0` / `pixel-condition-v2-4-0` / `color-v2-4-0`. Docs/errors for `when` / missing `alpha.max` already landed via PAT-147–149. |
| 2026-11-28 | PAT-168: schema + evaluator slice for engine 2.5.0 fields (PAT-89, PAT-75 folded in as `linear`). Optional `designs.fields[]` on `schemaVersion` 1 (1..8 entries, unique targets). Each entry: `type` `noise` \| `radial` \| `linear` \| `wave`; `target` `size` \| `rotation` \| `colour` \| `density`; output `range` `{ min, max }` finite with `max >= min`; `noise` `scale` (positive ≤ 1000) + `octaves` (1..8); `radial` `centre` (`x`,`y` in 0..1, default 0.5/0.5); `linear` and `wave` `angle` (degrees clockwise from up); `wave` `frequency` (positive, default 1) + `phase` (0..1 turn, default 0). Coordinates are normalized canvas space (`x`,`y` in 0..1, top-left origin). `src/fields/` is a pure deterministic evaluator with vendored value-noise/fBm (no npm noise lib); only `noise` reads the roll seed. Shared pin gate `assertFieldsForEngine` rejects fields on every pin before 2.5.0 with `requires engine 2.5.0`; it runs in generate and store save/upgrade, so frozen engines stay untouched. No engine 2.5.0, no render wiring, no scene/golden/DB/contract change; recipes without `fields` stay byte-identical. |
| 2026-11-28 | PAT-170: engine 2.5.0 minor wires `designs.fields` to `target: "size"` (PAT-89). The frozen evaluator is copied to `engines/field-v2-5-0.ts`. A size field samples at the triangle centre in normalized canvas space; its output is already in `designs.size` units, clamped to the existing min/max, then the usual `format`/`basis` conversion and stroke-fit apply. It replaces the `size`-stream draw (no draw from `seed:layerN:size`), and a locked `size` from `recipe.base` wins. Each field takes one salt from the new `seed:layerN:field` stream at layer start, created only for layers with fields; noise uses the salt. `rotation`, `colour`, and `density` parse but stay unwired. Tessellate ignores size fields like `size`. Recipes without fields are byte-identical to 2.4.0 (scene JSON apart from the engine stamp, and SVG). Pins before 2.5.0 still reject fields. Frozen `v2-5-0` / `rng-v2-5-0` / `svg-v2-5-0` / `field-v2-5-0`; 1.0.0–2.4.0 files and goldens untouched. |
| 2026-11-28 | PAT-171: engine 2.5.0 wires `designs.fields` to `target: "rotation"` (PAT-89). A rotation field samples at the triangle centre in normalized canvas space; its output is the angle in degrees clockwise from up, the same units as `designs.rotate`, and is used absolutely (not offset). It replaces the rotate draw (no draw from `seed:layerN:rotate`), and a locked `rotation` from `recipe.base` wins. Noise fields use their `seed:layerN:field` salt as size fields do. Tessellate fixes rotation, so it ignores rotation fields like `rotate`. `colour` and `density` stay unwired. Recipes without rotation fields (including size-only field recipes) stay byte-identical to PAT-170 behavior; pins before 2.5.0 still reject fields. 2.5.0 keeps its pin and is edited in place because the rotation target previously did nothing, so no accepted recipe's output changes; frozen 1.0.0–2.4.0 engines, the 2.5.0 RNG/SVG/evaluator copies, and their goldens are untouched. |
| 2026-11-28 | PAT-173: engine 2.5.0 wires `designs.fields` to `target: "density"` (PAT-173/PAT-89). The sampled value is a keep probability, clamped to [0, 1] (≤ 0 keeps none, ≥ 1 keeps all). The `seed:layerN:field` stream takes one salt per field at layer start, then one draw per generation slot; a slot is culled when its draw is below `1 - keep`. The draw and field sample happen after placement resolves (including retry relocations and `sample` vertices/all containment), so density is a pure post-placement cull: surviving items keep their positions, placement draws and retry accounting are unchanged, and a culled slot still counts against the declared item count and 200,000 budget. A pinned item with a locked `position` from `recipe.base` (the presence hook) is never culled. Density applies under tessellate, after its placement skip. Recipes without density fields (including size-only, rotation-only, and colour-only field recipes) stay byte-identical to PAT-172 behavior; pins before 2.5.0 still reject fields. 2.5.0 keeps its pin and is edited in place because the density target previously did nothing, so no previously meaningful recipe output changes; frozen 1.0.0–2.4.0 engines and their goldens, plus the 2.5.0 RNG/SVG/evaluator copies, are untouched. |
| 2026-11-28 | PAT-174: engine 2.5.0 field goldens, one showcase MCP preset, and docs (PAT-89). Adds five `fixtures/recipes/v1/fields-*` recipes: one per field type and target (`fields-noise-size`, `fields-radial-rotation`, `fields-linear-colour`, `fields-wave-density`) plus `fields-flow-gradient`, which combines all four types and targets as the coherent preset. Each has seed-`golden` scene/SVG/PNG goldens and is parsed/generated on pin 2.5.0; 2.4.0 still rejects fields. `fields-flow-gradient` appears through `list_presets()` and on the in-app Presets page. Docs spell out the grammar, normalized-canvas evaluator space, `seed:layerN:field` stream, target mappings, `base` lock precedence (PAT-134), and the 2.5.0 pin rule; `docs/web/glossary.md` gains a fields row at engine 2.5.0. No engine, schema, scene, DB, or tool-contract change; recipes without fields and every 1.0.0–2.4.0 golden stay byte-identical. |
| 2026-11-28 | PAT-194: engine 2.6.0 minor. `schemaVersion` 1 stays. Optional `designs.layout.jitter` (0..1) on `grid` and `tessellate`; omitted or 0 keeps the exact stable cell centre (recipes stay byte-identical to 2.5.0), and a positive value blends the centre toward a seeded random point inside the layer frame using `seed:layerN:position` only when jitter > 0. Triangle N keeps its stable cell index across frames and, at jitter 0, across seeds; colours, size, rotation, fields, placement, and tone are unchanged. `tessellate` is this repo's edge-sharing tessellation mesh (the ticket's "tessellation"); no duplicate alias was added because a new discriminated-union style would force edits to frozen 2.1.0–2.5.0 engines. Shared pin gate `assertLayoutForEngine` rejects `jitter` on every earlier pin with `requires engine 2.6.0`. MCP/CLI validate and roll accept the new params; presets `grid-jitter` and `tessellate-jitter` show them. Lab's default stays `random`. Frozen `v2-6-0` / `rng-v2-6-0` / `svg-v2-6-0` / `field-v2-6-0`; 1.0.0–2.5.0 files and goldens untouched. |
| 2026-12-08 | PAT-121: engine 2.7.0 minor. Stroke-less tessellate tiles store a same-colour 0.5 canvas-px hairline stroke without stroke-fit so neighbours cover the anti-aliased shared edge; SVG uses `stroke-linejoin="round"` on that hairline only. User-set tessellate strokes and all non-tessellate layouts stay byte-identical to 2.6.0. Existing 1.5.0/2.6.0 tessellate goldens stay frozen; new `__goldens__/v1/*.2-7-0.svg` (and scene) cover current-engine output. Frozen `v2-7-0` / `rng-v2-7-0` / `svg-v2-7-0` / `field-v2-7-0`. Out of scope: lattice spill (PAT-122), print-specific seam work (PAT-87). |
| 2026-12-08 | PAT-122: engine 2.8.0 minor. Framed tessellate layers emit an optional scene `clip` rect and SVG `clipPath` so overhanging lattice tiles do not spill past the layer frame; unframed tessellate and all non-tessellate layouts stay byte-identical to 2.7.0 (including the seam hairline). Compass `N` is accepted under tessellate as equal to rotation 0 (schema-only). New fixture `tessellate-framed` and `__goldens__/v1/tessellate-framed.2-8-0.*`. Frozen `v2-8-0` / `rng-v2-8-0` / `svg-v2-8-0` / `field-v2-8-0`. Out of scope: clipping non-tessellate layouts; PAT-87 print work. |
| 2026-12-09 | PAT-124: engine 2.9.0 minor (Option A). Optional `designs.layout.angle` on tessellate (degrees or compass, N=0) rotates the whole lattice about the layer frame centre; every tile gets the same angle addend so shared edges stay seamless. Tiles generate over the AABB of the rotated frame; framed layers reuse the 2.8.0 `clipPath`. Side still comes from `columns` × frame width; the 200k cap uses the expanded coverage size; pixel sampling stays at the tile centre in canvas space; the 2.7.0 same-colour hairline still applies. Omitted / 0 / N angle (and every non-angled recipe) stays byte-identical to 2.8.0. Shared pin gate `tessellate-angle` rejects the field before 2.9.0. Fixtures `tessellate-angle-0` / `tessellate-angle-ne` / `tessellate-angle-17` with `__goldens__/v1/*.2-9-0.*`. Lab exposes a tessellate Angle (°) control. Frozen `v2-9-0` / `rng-v2-9-0` / `svg-v2-9-0` / `field-v2-9-0`. Out of scope: generic per-layer rotate (PAT-251). |
| 2026-12-10 | PAT-251: engine 2.10.0 minor. Optional `layers[].transform.rotate` (degrees or compass, N=0) rotates any layout about the layer frame centre; filling layouts generate over the rotated frame AABB then clip via the 2.8.0 `clipPath`. Composition: layer rotate **adds** to tessellate `layout.angle`; per-item `designs.rotate` / rotation field is local in the rotated frame (`final = localRotation + transform.rotate`). Pixel sampling stays at item centres in canvas space; 200k cap uses expanded tessellate coverage when angle and/or layer rotate expand the lattice. Omitted / 0 / N stays byte-identical to 2.9.0. Shared pin gate `layer-transform-rotate` rejects before 2.10.0. Fixtures `layer-rotate-{grid,tessellate,scatter}-{0,45,17}` with `__goldens__/v1/*.2-10-0.*`. Lab exposes Layer rotate (°). Frozen `v2-10-0` / `rng-v2-10-0` / `svg-v2-10-0` / `field-v2-10-0`. |
| 2026-12-12 | PAT-262: engine 2.11.0 minor. Optional `designs.fills[]` / `designs.strokes[]` (1–8) with per-paint `opacity`, `hidden`, and optional `id`. Index 0 is bottom; fills then strokes; each visible paint is its own SVG polygon on one triangle inset by the widest visible stroke. Streams `seed:layerN:<kind>:<id\|index>`; singular recipes stay byte-identical to 2.10.0. Item budget and Lab live-preview ceiling count visible paint polygons. Shared pin gate `paint-lists` rejects before 2.11.0. Interactions: `match-stroke` copies the topmost visible stroke; `tone` shifts every paint of a targeted role; colour `fields` offset every fill; `base.lock` fill/stroke/line apply only when that side has no list. Fixture `paint-stack` with `__goldens__/v1/paint-stack.2-11-0.svg`. Lab default tracks `ENGINE_VERSION` (2.11.0); inspector paint-list UI is a follow-up. Frozen `v2-11-0` / `rng-v2-11-0` / `svg-v2-11-0` / `field-v2-11-0`. |
| 2026-12-13 | PAT-264: engine 2.12.0 minor. Optional single-valued design lists `layouts[]`, `sizes[]`, `palettes[]`, `rotates[]`, `lines[]`, `tones[]`, `placements[]`, `images[]` (1–8) with `id`, `label`, `hidden`. Index 0 is bottom (same as paints); **topmost visible wins** and replaces the singular field; all-hidden falls back to the singular. Hidden entries do not change RNG or output. Paint lists keep 2.11.0 stacking; optional `label` added on paints too. `fields` stays multi-target (not variants). Shared pin gate `design-lists` rejects before 2.12.0. Fixture `design-stack` with `__goldens__/v1/design-stack.2-12-0.svg`. Lab default tracks `ENGINE_VERSION` (2.12.0); inspector stack UI across all design types is PAT-265. Frozen `v2-12-0` / `rng-v2-12-0` / `svg-v2-12-0` / `field-v2-12-0`. |
| 2026-11-28 | PAT-87: export-only print sizes. `export-roll --size` maps `8x10`, `11x14`, `16x20`, `18x24`, `a4`, `a3` through inches (or mm/25.4) × DPI to PNG pixels, with `--dpi` (default 300), optional 0.125 in `--bleed`, and `--crop-marks`; `--format png|svg|both` writes a real-unit SVG (`width="18in"`). The hosted roll PNG/SVG endpoints take `?size=&dpi=&bleed=&crop=`; the roll detail UI exposes the same presets, bleed, and marks on phone and desktop. `renderPrintSvg` wraps the frozen engine SVG (art fitted 'contain' inside trim, background extended through the margin) without editing any frozen engine, schema, scene, or DB migration. Print exports use the roll's pinned engine and cap at the recipe canvas maximum (20,000 px per side); the generic `width` export keeps its 4096 cap. Stored rolls and non-print exports stay byte-identical. No schema, engine, scene, or DB change. |
| 2026-12-06 | PAT-238: one export-only print-size normalizer. `resolvePrintSize` now also accepts a custom `[width, height]`, a `PrintSizeSpec`, `units` (`in`/`mm`), and `orientation` (`portrait`/`landscape`, which swaps the trim), while every preset id (including `12x18`) keeps its current default pixels. CLI `export-roll --size` accepts `WxH` plus `--units`/`--orientation`; the HTTP query adapter (`shared/rolls/print.ts`) stays a thin alias parser over the helper; MCP `get_roll_image` adds the same optional print inputs. `PrintSize` now carries `id`/`label`/`orientation` and a nullable `preset` for custom sizes. Existing DPI/bleed/crop defaults, the 20,000 px cap, and the print SVG behavior are unchanged; `generate()`, scenes, frozen engines, and stored PNGs are untouched. |
| 2026-12-06 | PAT-237: unified `exportRoll()` orchestrator. CLI `roll` / `export-roll`, hosted roll-feed PNG/SVG (and Lab export), and MCP `get_roll_image` / roll preview assembly all produce artifacts through one Node-only helper (`@canvas-sketch-vibe/triangle-core/png`) on top of `renderSvg` / `renderPrintSvg` / `renderPlotSvg` / `renderPng`. The duplicated `svgAtWidth` / `sizedSvg` regexes are replaced by `sizeSvg` / `svgAtPixelWidth`. Generic pixel width uses one `parseExportPixelWidth` (64–4096) shared by CLI, HTTP, and MCP; print caps stay on `resolvePrintSize`. Omit-width still returns stored PNG bytes; resize still uses `generatePinned`. No schema, engine, scene, DB, or frozen-file change. |
| 2026-11-28 | PAT-191: app-layer Lab flipbook for a roll thread. `GET /lab?rollId=X` returns `threadFrames` (ancestors root-to-parent, then the focused roll and its replies, each with stored canvas size), and `ThreadFlipbook` loops those existing `/api/rolls/:id.png` images with play/pause, fps, loop, scrub, and step. It never re-rolls or renders frames; a one-roll thread shows a still and disables playback. Roll detail links to `?rollId=X&flipbook=1`. No schema, engine, scene, DB, or MCP contract change. |
| 2026-11-28 | PAT-95: additive `renderPlotSvg(scene, options)` plotter / print-separation export. V1 is outlines only (no hatch fills): each triangle contributes its three edges in one ink (`stroke`, else `fill`), one `<g inkscape:groupmode="layer">` per ink colour, shared edges deduped within an ink on a snap grid (`tolerance`, default 0.01 px), and trails stitched straight-first then ordered by nearest endpoint. No hidden-line/occlusion removal, so random overlaps show stacked outlines; grids and tessellation are the intended audience. Default pixel units; `widthIn` / `heightIn` set physical `in` attributes while the viewBox stays canvas pixels. CLI `roll --plot` and `export-roll --plot`; fixture `plot-tessellate` plus a plot golden. No schema, engine, scene, DB, or existing golden change. |
| 2026-11-28 | PAT-91: `triangle sweep` holds one seed and replaces one dot-separated recipe path across a list of values, writing one full-canvas PNG per value plus a labeled `contact-sheet.png` (320 px thumbnails, up to 4 columns, labels drawn as SVG rects because resvg runs without system fonts). The core helper `sweep(recipe, seed, path, values, { engineVersion? })` generates every scene and both PNG kinds in memory; the CLI writes only after all values validate, so an invalid path/value leaves no output directory. Values coerce to the existing recipe value's type (number/boolean/string), and the path must end at a primitive. It reads a stored recipe name (using that revision's pin) but never opens the store for a file and never saves rolls or revisions. 1D only; 2D and MCP/`/lab` surfaces are deferred. No schema, engine, scene, DB, or frozen-file change. |
| 2026-11-30 | PAT-86: MCP tool-contract audit. `openWorldHint` already set explicitly on every tool (`false` except `sequence` = `true`, PAT-150). Added a per-tool success/`isError` matrix on stdio and hosted `createMcpHandler` (thrown `RecipeError` → `isError: true`). D8 `variations` stays deferred: it is composable from edit-recipe + `roll` count 3–4 (`make-art`); revisit only with a new ticket. Versioning skill checklist now requires the advertised recipe JSON Schema (`z.unknown().meta(...)` / `generationRecipeInput`) to stay in sync with `parseRecipe` on schema or engine bumps. No schema, engine, golden, or DB change. |
| 2026-11-28 | PAT-94: opt-in unlisted share links for rolls. DB migration `0008_roll-shares` adds `roll_shares` (`slug` PK, unique `roll_id` FK cascade, `include_recipe`, timestamps) after `0007_collections-keywords`. `ShareStore.publish` creates a 128-bit base64url slug or updates the same row's opt-in; `revoke` deletes it. `/s/:slug` and `/s/:slug/image.png` are GET/HEAD-only and bypass the GitHub gate; `/s` is added to the Vite Express-owned skip list. The page serves the stored PNG with OG meta; seed and recipe JSON are omitted unless `includeRecipe`. Signed-in `/shares` lists live links, and roll detail publishes, copies, opts in, and revokes. Publishing never writes `rolls`; revoking makes the slug 404. No schema, engine, scene, MCP, or CLI change. |
| 2026-12-01 | PAT-212: named palettes as saved designs v1. DB migration `0009_saved-designs` adds typed `saved_designs` (`kind` starts as `palette` only; later `design-group` / `layer` / `layer-group` share the table) and `saved_design_links` (recipe layer → saved design). Apply modes: unlinked copy (default) and live link. Live bindings stay outside the recipe schema so no engine/schema bump is needed; apply always snapshots `#rrggbb` into `designs.palette`, and overwrite of a linked palette pushes new revisions without rewriting old rolls. CLI/MCP: `palettes`/`list_palettes`, `palette`/`get_palette`, `save-palette`/`save_palette`, `rename-palette`/`rename_palette`, `delete-palette`/`delete_palette`, `apply-palette`/`apply_palette`. HTTP: `/api/saved-designs`. Lab UI stays on PAT-213. |
| 2026-12-01 | PAT-213 Part A: Lab Save / Apply / Overwrite for named palettes on the layer being edited. Apply opens a sheet/drawer with swatch previews; unlinked copy is the default; link live uses `/api/saved-designs/:id/apply`. Overwrite confirms before replacing a named palette the layer came from; Save as is always available. No `/saved-designs` pages or Library nav yet (Part B). No schema, engine, scene, or DB migration change. |
| 2026-12-01 | PAT-213 Part B: `/saved-designs` list and `/saved-designs/:id` detail (rename/delete, swatch + hex preview, clear 404). Library nav link on desktop; under More on phones (no new bottom tab). Real routes only — never `?view=`. No Lab component edits; no schema/engine/DB change. |
| 2026-12-02 | PAT-239: replace the growing `assert*ForEngine` helpers with a declarative `ENGINE_FEATURE_GATES` table in `parse-recipe.ts` (feature → minimum pin → applies → checker). `assertEngineFeatureGates` runs the registry once from `generate`/`generatePinned` and from recipe-revision store `saveRecipe` / `upgradeRevision` / `copyRevisionAtEngine`. Exact prior `RecipeError` messages and issue paths stay; thin public wrappers remain for tests. Fixes the store drift that omitted the layout-jitter gate on pre-2.6.0 save/upgrade. No schema, engine, scene, DB, or frozen-file change. |
