# Sketch-to-recipe importer: first safe extraction (PAT-343)

Analysis only; no production code or golden fixture changed. Source:
[`packages/triangle-core/src/import/sketch-document-to-recipe.ts`](../../packages/triangle-core/src/import/sketch-document-to-recipe.ts)
(947 lines, one public function, pure TypeScript with no Node imports).

## Conversion stage map

| Stage | Lines | Functions | Input → output | Shared state |
| ----- | ----- | --------- | -------------- | ------------ |
| Constants and legacy defaults | 29–260 | `LEGACY_TYPES`, `GROUP_KEYS`, `SKETCH_LEVEL_KEYS`, `THREE_D_PARAMS`, `KNOWN_PARAMS`, `DEFAULT_ROTATIONS`, `legacyDefaults(type)` | legacy `type` → full default param record | none (constant data) |
| Scalar parsing and warning helpers | 262–311 | `isRecord`, `isFiniteNumber`, `warnInvalid`, `numeric`, `integer`, `hexOr`, `enumOr` | raw value + path → validated value or fallback | appends through the `WarningSink` callback |
| Legacy param merge and inheritance | 313–372 | `mergeLegacyParams(type, raw)`, `activeRowParams(rows)`, `pickGroup(params, group)`, `effectiveParams(type, merged, sharedRows, layer)` | legacy type + document/layer params/design rows → resolved effective params | none (pure) |
| Document-level loss warnings | 374–414 | `warnDroppedDocumentParams(rawParams, ctx)` | raw document params → `dropped-*` / `unmapped-param` warnings | warning sink |
| Design-field mapping | 416–667 | `mapPalette`, `mapSize`, `mapColorBasis`, `mapLine`, `rotationValues`, `mapRotate` | one resolved params record + path → `size`, `palette`, `fill`, `stroke`, `line`, `rotate` | warning sink only; no cross-layer state |
| Layout mapping and item budget | 669–744 | `mapLayout(params, ctx, path, remaining)` | resolved params + remaining budget → `layout` and `count` | pure per call, but coupled to the caller's shared `remaining` |
| Layer frame mapping | 746–766 | `mapLayerFrame(layer, ctx, path)` | raw layer → optional recipe `frame` | warning sink |
| Orchestration, envelope and validation | 768–947 | `sketchDocumentToRecipe(doc)` | JSON document → `SketchImportResult` | mutable `warnings[]`, mutable `remaining`, `sourceLayers` selection/cap, final `validateRecipe` gate |

The only state shared across layers is the warning list and the item-budget counter
(`remaining = ITEM_BUDGET`, decremented by each layer's `count`). Everything else is a
deterministic transform of `doc`.

## Proposed first extraction

**Boundary:** the per-layer design-field mapping stage — everything in a recipe layer's
`designs` except `layout` and the fixed `template: { shape: 'triangle' }`.

Move `mapPalette`, `mapSize`, `mapColorBasis`, `mapLine`, `rotationValues`, `mapRotate`,
their value helpers/constants (`HEX_COLOR`, `COMPASS`, `COMPASS_SET`, `RotationValue`,
`isFiniteNumber`, `warnInvalid`, `numeric`, `integer`, `hexOr`, `enumOr`, `FillDesign`,
`StrokeDesign`) and the `WarningSink` type into a new internal module
`packages/triangle-core/src/import/sketch-design-fields.ts`. Expose one stage entry point:

```ts
mapSketchDesignFields(params, ctx, path): {
  size;
  palette;
  fill;
  stroke;
  line;
  rotate;
}
```

`sketchDocumentToRecipe` keeps document validation, `effectiveParams`, `warnDroppedDocumentParams`,
layer selection/cap, `mapLayout` (called before design mapping so layout warnings stay first),
`mapLayerFrame`, budget accounting, the recipe envelope and `validateRecipe`. It composes
`{ template, layout, ...mapSketchDesignFields(params, ctx, path) }` so key order is unchanged.
The remaining local `mapLayout` / `mapLayerFrame` can import `numeric`/`integer` back from the
new module until they are extracted later. The new module is not re-exported from
`packages/triangle-core/src/index.ts`; the public API stays `sketchDocumentToRecipe`,
`SketchImportResult` and `SketchImportWarning`.

Why this stage first:

| Candidate | Shared state | Why not first |
| --------- | ------------ | ------------- |
| **Design-field mapping** | warning sink only | **Chosen:** self-contained, no budget/layer coupling, isolates the largest warning-heavy branch cluster, and has a clean per-layer input/output boundary. |
| Param merge/inheritance (`effectiveParams`) | none | Also pure and safe later, but owns `legacyDefaults` and param-key tables shared with document warnings and layout; better as a second extraction once the value helpers have moved. |
| Layout mapping + budget | caller's `remaining` counter | Budget interaction is the main cross-layer shared state; leave it with the orchestrator for now. |
| Frame mapping | warning sink | Pure but tiny; can travel with layer assembly later. |
| Orchestrator | warnings array, remaining budget, validation | The public boundary; extract last. |

## Behavior to preserve

- Public signature `sketchDocumentToRecipe(doc: unknown): SketchImportResult`, the
  `ok`/`reason`/`warnings` discriminated union, warning codes/paths/messages, and the
  browser-safe headless module boundary (no Node, `three`, React or app aliases).
- Exact stage and warning order: layout warnings first, then `size`, `palette`, `fill`,
  `stroke`, `line`, `rotate`; warnings are append-only (no dedupe), with paths like
  `layers[0].sizeMin`. JSON key order of `designs` stays `template`, `layout`, `size`,
  `palette`, `fill`, `stroke`, `line`, `rotate`.
- `mapSize`: min/max floor `0.0001`, defaults `2`/`5`; `sizeMax < sizeMin` clamps to min with
  `invalid-value` at `.sizeMax`; `sizeFormat` only `percent`/`pixel` (default `percent`);
  bases `canvasWidth`/`canvas-width` → `canvas-width`, `canvasHeight`/`canvas-height` →
  `canvas-height`, `width`/`height` → closest canvas basis with `unmapped-basis`, unknown
  non-undefined values warn and fall back to `canvas-height`; omitted basis stays silent.
- `mapPalette`: accepts hex strings and `{ color, visible }` objects; drops hidden entries
  silently; malformed/invalid entries warn `invalid-value` at `.palette[i]`; no visible valid
  color warns `empty-palette` at `.palette` and returns `['#ffffff']`.
- `mapColorBasis` (fill/stroke): mapping names (`defined`, `random`, `palette-selected`,
  `palette-random`, `palette-loop`, `palette-loop-reverse`, `pixel`); `pixel` warns
  `pixel-basis-not-embedded` and falls back to `palette-loop` (fill) / `defined` (stroke);
  `defined` validates color with fallbacks `#ffffff` (fill) / `#000000` (stroke); unknown
  basis warns `unsupported-basis` and falls back to `palette-loop` (fill) / `none` (stroke).
- `mapLine`: width default `0`, negative clamps to `0` with `invalid-value` at `.lineWidth`;
  format `percent`/`pixel` default `percent`; basis default `size`, canvas aliases as above,
  `width`/`height` map with `unmapped-basis`, unknown non-`size` values warn `unmapped-basis`.
- `mapRotate`: `defined` numeric (default `0`), compass letter as defined compass value,
  `random` with `max = max(0, rotationRange ?? 360)`, `visibleRandom` / `visibleLoop` /
  `visibleLoopReverse` → `values-random` / `values-loop` / `values-loop-reverse` using
  `rotationValues`; non-array, empty-valid and mixed-invalid rotation lists emit the existing
  `invalid-value` warnings and [0] / dropped-entry fallbacks; unknown basis warns
  `unsupported-basis` and returns random `0..360`.
- Value helpers keep their exact warnings: `numeric` rejects non-finite numbers with
  `invalid-value`, `integer` rounds then clamps, `hexOr` requires `#rrggbb`, `enumOr` uses
  `unsupported value ...; using ...`.
- No change to `shared/sketch/defaults.ts` copying, warning text, fallback colors, or
  validation gating. Extraction is behavior-preserving, not a chance to fix importer quirks.

## Comparison against representative sketches and current fixtures

### Legacy sketches

Ran `sketchDocumentToRecipe` over all 9 tracked `sketches/examples/*.json` and both
`sketches/my/*.json`, plus `triangle import sketches/examples`. All 11 return `ok: true` and
all 9 examples still validate and generate. Coverage spans all five legacy types; warnings
across the 9 examples are `mapped-sketch-type` 7, `dropped-param` 13, `dropped-3d-param` 108,
`gradient-background-flattened` 6, `image-layer-not-embedded` 3, `pixel-basis-not-embedded` 3,
`dropped-script` 1. The two `sketches/my` files import with `dropped-param` (1),
`dropped-3d-param` (12), `gradient-background-flattened` (1).

Output shapes exercised by those examples:

| Sketch group | Layout | Size format / basis | Fill / stroke / line | Rotate | Frame |
| ------------ | ------ | ------------------- | -------------------- | ------ | ----- |
| `triangle-field-v1/v2`, `burst`, `bands`, `scripted-starburst`, `default-new-sketch` | random | `pixel`/`canvas-height` for pre-format sketches; `percent`/`canvas-height` for `default-new-sketch` | `palette-loop` / `defined` / `percent:size` | `random` | none |
| Three `imageTriangleMosaic` examples | grid `24 × 18` | `percent`/`canvas-height` | `palette-loop` (pixel fallback) / `defined` / `percent:size` | `values-loop` | `100 × 100` or centered `50 × 50` |

### Current recipe fixtures

`packages/triangle-core/fixtures/recipes/v1/` has 52 hand-authored/golden recipe fixtures.
After normalizing away names/descriptions, none of the 9 example import outputs matches a
current recipe fixture by canvas + layer designs/frame.

| Feature | Importer examples emit | Current v1 fixtures cover |
| ------- | ---------------------- | ------------------------- |
| Layouts | `grid`, `random` | `grid`, `random`, `sierpinski`, `tessellate` |
| Size bases | `canvas-height` (defaults implicit in schema tests) | `canvas-width`, `canvas-height`, default |
| Fill bases | `palette-loop` | `defined`, `match-stroke`, `none`, `palette-loop`, `palette-random`, `palette-selected`, `pixel`, `range` |
| Stroke bases | `defined` | `defined`, `none`, `palette-random`, `range` |
| Line | `percent:size` | `percent:canvas-width`, `percent:size`, `pixel:size` |
| Rotate | `random`, `values-loop` | `defined`, `random`, `values-loop`, `values-random` |
| Other | none | stackable design lists, `fields`, `image`, `placement`, `tone`, layer `transform` / `opacity` / `blend` |

So the recipe fixture sweep proves the engine supports many more shapes than the importer
emits, but it does not act as a characterization test for importer output. Importer behavior
is pinned only by `sketch-import.test.ts` (9 example validity/generation checks plus selected
field/warning assertions) and `sketch-import.e2e.test.ts` (CLI smoke checks).

### Invalid inputs

Existing tests feed 10 unusable documents (`null`, `undefined`, array, string, number, `{}`,
missing params, array params, string layers, unknown type) and assert `ok: false` without
throwing; one wrong-typed params sketch asserts defaults. Probing those plus 30 additional
malformed cases showed:

- Document-gate inputs fail with `ok: false` and a reason (`expected a sketch document
  object`, missing type/params, layers must be array, unsupported type).
- Empty `layers`, all-non-record layers or a single non-record layer fall back to one layer
  from shared params silently; an all-hidden layer list warns `no-visible-layers`; hidden
  layers do not count toward the 8-layer cap after filtering.
- Malformed design values never throw: they either warn and fall back (`invalid-value`,
  `unsupported-basis`, `empty-palette`, `pixel-basis-not-embedded`, `unmapped-basis`) or
  coerce to defaults. Examples probed: negative sizes clamp to `0.0001`, negative line width
  to `0`, canvas out of range to `1..20000`, invalid grid rows clamp to `2`, bad palette
  entries drop, invalid rotations drop, bad frame dimensions become `100 × 100`.
- `layers.length === 0` (`sketch produced no layers`) appears unreachable through public
  input: `sourceLayers` is always a non-empty array and `ITEM_BUDGET` starts positive, so the
  first layer is always pushed. Do not treat that branch as an exercised invariant.

## Missing cases

Behavior that is currently unpinned (and should be before moving code):

1. **No importer characterization fixture:** no golden/snapshot recipes for imported examples
   or synthesized legacy documents; existing v1 fixtures are not importer outputs.
2. **Design-field branches not in tests or examples:**
   - `mapSize`: `sizeMax < sizeMin` clamp, negative floor, invalid `sizeFormat`, and
     `sizeBasis` `width` / `height` / unknown / `canvasWidth` branches.
   - `mapLine`: negative width, `pixel` format, and all basis aliases / unknown branch.
   - `mapRotate`: numeric `defined`, compass `defined`, `visibleRandom`,
     `visibleLoopReverse`, negative `rotationRange`, invalid/non-array/empty-valid rotations,
     unsupported basis.
   - `mapColorBasis`: fill `defined` valid/invalid color, stroke `pixel`, all palette bases,
     unknown fill/stroke basis.
   - `mapPalette`: non-string/non-object entries, invalid hex, hidden-only object fallback,
     omitted palette default.
3. **Document and layer branches:** `spread` / non-scatter `placementMode` / bands `bandCount`
   / unknown-key warnings, `editorMode` omitted with non-empty script fallback, layer `tone`
   warning, layer override with its own `designRows` row, sketch-level keys overriding layer
   params, invalid/partial frame fields, item-budget exhaustion dropping a later layer, grid
   budget clamping and the `remaining < 4` random fallback, grid `triangleCount` mismatch
   warning, description propagation, and warning order/path assertions.
4. **Invalid-input matrix:** only the document gate is tested; add cases for non-record layer
   entries, empty/all-hidden layers, malformed design rows/overrides, malformed palette and
   rotation arrays, and `params: null` / non-string type.
5. **Index quirk observed:** layer warning paths use the filtered `sourceLayers` index rather
   than the original array index when non-record entries are skipped. Preserve current
   behavior in the extraction; if that is a bug, fix it in its own ticket with a test.

## Bounded follow-up

Extraction is safe once its observable contract is pinned. Keep it to two small PRs:

1. **Characterization tests only** (no production code, no golden file changes): add
   table-driven tests around `sketchDocumentToRecipe` covering the design-field branches and
   invalid inputs listed above, asserting exact recipe design fragments plus warning
   `code`/`path`/`message` and order. Use the existing `sketch()` helper and
   `sketches/examples`; do not add engine goldens.
2. **Extract `sketch-design-fields.ts`:** move the design-field mappers and value helpers,
   keep the public exports and warning/key order identical, and prove parity by diffing
   `triangle import sketches/examples` output and `npm run test:core` before/after, then run
   `npm run verify`. Further extractions (`effectiveParams`, layout/frame, orchestrator) stay
   separate later tickets.

If those characterization tests are not added first, keep the current single-file structure:
the existing example-validity assertions alone are too coarse to protect warning text/paths
and design field edge cases during a move.
