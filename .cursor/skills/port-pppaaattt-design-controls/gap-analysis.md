# pppaaattt → canvas-sketch-vibe gap analysis

## Reference file map

| Concern | Reference path |
|---------|----------------|
| Panel shell | `app/components/templates/panel/dashboard-entity-panel.tsx` |
| Fill UI | `app/components/templates/panel/dashboard-entity-panel.values.design.fill.tsx` |
| Palette UI | `app/components/templates/panel/dashboard-entity-panel.values.design.palette.tsx` |
| Layout UI | `app/components/templates/panel/dashboard-entity-panel.values.design.layout.tsx` |
| Size UI | `app/components/templates/panel/dashboard-entity-panel.values.design.size.tsx` |
| Rotate UI | `app/components/templates/panel/dashboard-entity-panel.values.design.rotate.tsx` |
| Frame W/H | `app/routes/editor+/.../sidebars.panel.artwork-version.frame.tsx` |
| Fill resolver | `app/services/canvas/layer/build/build-layer-draw-fill.service.ts` |
| Stroke resolver | `app/services/canvas/layer/build/build-layer-draw-stroke.service.ts` |
| Position (random/grid) | `app/services/canvas/layer/build/build-layer-draw-position.service.ts` |
| Equilateral template | `app/services/canvas/layer/draw/templates/draw-layer-item-template-triangle.service.ts` |
| Layer merge | `app/services/artwork/version/generator/build.layers.service.ts` |
| Design utils | `app/utils/design.ts` |

## Fill basis enum (port target)

From `app/schema/fill.ts`:

- `defined`, `random`
- `palette-selected`, `palette-random`, `palette-loop`, `palette-loop-reverse`
- `pixel` (image sampling)

Current vibe: `params.palette[index % length]` in `buildGeneratedTriangle` — equivalent to **palette-loop** only.

## Palette model difference

**pppaaattt**: Each palette color is a **Design** row (linked list). Layer merges visible palette designs. Fill basis chooses *how* to index into that list per triangle.

**vibe**: Single `string[]` on `SketchParams`. Phase B can mimic rows in UI without DB — array CRUD in inspector.

## Size model difference

**pppaaattt**: `value` + `format` (percent | pixel) + `basis` (width | height | canvas-width | canvas-height). Converted in `app/utils/size.ts`.

**vibe**: `sizeMin`/`sizeMax` absolute pixels. Need basis-aware sizing for IG-story-relative triangles.

## Rotate model difference

**pppaaattt**: `basis` = defined | random | N/NE/E/SE/S/SW/W/NW | visible-random | visible-loop | visible-loop-reverse.

**vibe**: `rotationRange` + uniform random; `tiltRange` for 3D tilt. Port compass + loop modes before layer-level rotate stacks.

## Next step recommendation (priority order)

1. ~~**Palette panel + fill basis**~~ — Done
2. ~~**Size basis**~~ — Done
3. ~~**Rotate basis**~~ — Done
4. ~~**Layout grid**~~ — Done
5. ~~**Stroke/Line**~~ — Done (stroke basis, line width/format/basis, edge outlines in preview)
6. ~~**Layers**~~ — Phase 1 + Phase 2 done (rename, reorder, seeded preview)
7. ~~**Board pan/zoom**~~ — Done (TransformWrapper canvas with zoom controls)
8. **Per-layer inherit/override** — pppaaattt attach model; Phase C

Each item should follow: schema → resolver in `triangleGeneration.ts` → panel UI → test → docs.
