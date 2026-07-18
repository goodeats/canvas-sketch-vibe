---
name: add-sketch-type
description: >-
  Add a new built-in sketch type to canvas-sketch-vibe end-to-end — constants, Zod schema,
  defaults, renderer, form fields, and sample JSON. Use when adding sketch types, renderers,
  generative art variants, image-to-triangle mosaics, or extending SketchParams.
---

# Add Sketch Type

Follow this checklist whenever introducing a new `sketchTypes` entry. Do not skip steps — missing one causes silent preview bugs or save failures.

## Decision gate

Before coding, decide:

1. **Type key** — camelCase, e.g. `imageTriangleMosaic`
2. **Layered?** — `layered: true` → fog, depth scaling, motion in `triangle-scene.ts`
3. **Renderer** — reuse Three.js triangle pipeline, or new 2D canvas path?
4. **Params** — extend `SketchParams` or add type-specific optional fields?
5. **Editor** — form fields only, script mode, or both from day one?
6. **Sample sketch** — ship `sketches/{kebab-id}.json` for demo?

For **image → equilateral triangle** art: use a dedicated type with 2D rendering unless 3D depth is intentional.

## Checklist

```
Task progress:
- [ ] 1. Register type in shared/sketch/constants.ts (label, description, layered)
- [ ] 2. Extend SketchParams + sketchParamsSchema if new params needed
- [ ] 3. Add defaults in shared/sketch/defaults.ts (params + buildDefaultScript)
- [ ] 4. Wire renderer (triangleScene or new runtime module)
- [ ] 5. Add form fields in src/features/editor/ if user-editable
- [ ] 6. Create sketches/example-{type}.json
- [ ] 7. npm run typecheck
- [ ] 8. Manual preview: create, edit, save, reload
- [ ] 9. Update docs/user-guide.md (type list)
- [ ] 10. Update .cursor/skills/ if patterns changed
```

Full file map: [checklist.md](checklist.md).

## File touch list (minimum)

| File | Change |
|------|--------|
| `shared/sketch/constants.ts` | New `sketchTypes` entry |
| `shared/sketch/schemas.ts` | Schema picks up type enum automatically; extend params if needed |
| `shared/sketch/defaults.ts` | Default params + script template |
| `shared/sketch/types.ts` | Extend `SketchParams` interface if needed |
| `src/features/preview/runtime/` | Generation or mount logic |
| `src/features/editor/components/` | New form sections if needed |
| `sketches/*.json` | At least one example |

## Script mode contract

Scripts receive `(defaults, helpers)` and return:

```javascript
return {
  type: 'yourType',           // optional override
  params: { triangleCount: 500 },  // merged partial
  triangles: [ { x, y, z, width, height, rotationX, rotationY, rotationZ, color, opacity } ]
};
```

Helpers: `random(min,max)`, `pick(array)`, `radians(deg)`, `range(n, fn)`.

Explicit `triangles[]` bypasses parametric generation — use for image sampling layouts.

## Image mosaic pattern (implemented)

The **`imageTriangleMosaic`** type uses the shared runtime pipeline — not script-only triangles:

1. **Layer fields** (top-level on `SketchLayer`): `sourceImages[]`, `frameX/Y/Width/Height`, `imageFit`, `imageHideInOutput`
2. **Upload** via inspector Image panel → compress if needed → `POST /api/sketches/:id/assets` → `sketchAssetUrl(path)` — see `.cursor/skills/image-upload/SKILL.md`
3. **Sampling** in `src/features/preview/runtime/layer-image-sample.ts` — offscreen canvas sized to layer frame, `drawImage` with `resolveImageDrawRect`
4. **Fill/stroke** basis `pixel` → `applyPixelColorsToTriangle`; grid layouts use `buildColorGrid` in `shared/sketch/image-sample.ts`
5. **Examples:** `sketches/examples/example-image-mosaic.json`, `example-image-mosaic-half-frame.json`, `example-image-stack.json`
6. **Save guard:** `validatePixelSamplingLayers` blocks pixel basis without visible `sourceImages`

See `docs/plans/image-sampling-roadmap.md` for sampling phases. Upload/compression/multi-image: `.cursor/skills/image-upload/SKILL.md`. For a new image-driven type, extend this pipeline rather than duplicating sampling logic.

Legacy script-only approach (explicit `triangles[]` from `getImageData` in script) still works but is not the primary path.

Params to consider for future types: `sampleStep`, median/bilinear sampling, visible source under triangles.

## Verification

```bash
npm run typecheck
npm run dev
# Create sketch of new type → tweak params → Save → refresh page → confirm persistence
```

## Anti-patterns

- Adding a type key without defaults → create fails or empty preview
- Extending params without Zod → server rejects saves
- Renderer checks only one type branch → other types fall through broken
- Editing shared example JSON in place → duplicate first
