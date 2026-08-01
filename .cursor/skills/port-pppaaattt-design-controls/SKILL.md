---
name: port-pppaaattt-design-controls
description: >-
  Ports generative-art iteration patterns from reference/epic-pppaaattt.xyz into
  canvas-sketch-vibe: design-type panels (layout, palette, size, fill, stroke, line,
  rotate), basis enums, per-layer palette/fill selection, and sidebar UX. Use when
  extending the inspector, adding palette-basis fill, rotation modes, design CRUD rows,
  or planning what remains to bring over from the old project.
---

# Port pppaaattt Design Controls

Guide for extending **canvas-sketch-vibe** using patterns from **reference/epic-pppaaattt.xyz** (formerly `.repos/epic-pppaaattt.xyz`).

## Mental model (old project)

An **artwork version** is a canvas frame (default **1080×1920**, 9:16). **Layers** draw triangles; each layer merges **selected design types** over version defaults.

Design types are **linked-list rows** in the right sidebar — multiple entries per type, reorderable, visibility/select toggles. Each row has:

- **Inline control** — primary value (count, hex, degrees, width)
- **Gear popover** — basis, format, style
- **Actions** — visibility, select, duplicate, delete

Panel order (`designsByTypeToPanelArray`):

1. Layout → 2. Palette → 3. Size → 4. Fill → 5. Stroke → 6. Line → 7. Rotate → 8. Template

Version-level panels above designs: **Frame** (W/H), Background, Watermark, Assets.

## Iteration workflow (how users create)

1. Set **Frame** to target export (9:16 for IG Story).
2. Add **Palette** rows — each row is one swatch; many colors = many linked palette designs.
3. **Layout**: `random` + count (scatter) or `grid` + rows/columns.
4. **Size**: percent of canvas/layer basis → pixel at draw time (`sizePercentToPixel`).
5. **Fill** + **Stroke**: pick **basis** so each triangle resolves color at draw time:
   - `defined` — fixed hex
   - `random` — random hex
   - `palette-selected` — first visible palette
   - `palette-random` — random palette row
   - `palette-loop` / `palette-loop-reverse` — cycle palette by triangle index
   - `pixel` — sample color under triangle (image layers)
6. **Rotate**: `defined` degrees, `random`, compass (N/NE/E…), or pick from visible rotate designs (`visible-random`, `visible-loop`).
7. **Template**: `triangle` (equilateral via `size / sqrt(3)` circumradius).
8. **Layers** (left sidebar): override any design type per layer; layer can attach its own palette list.

Live updates: each control is a small **fetcher form** POSTing to `/resources/api.v1/design.type.*` — no full-page save.

Key draw resolution: `reference/epic-pppaaattt.xyz/app/services/canvas/layer/build/build-layer-draw-fill.service.ts`

## What canvas-sketch-vibe has today

| Old type | Current equivalent | Gap |
|----------|-------------------|-----|
| Frame W/H | `params.canvasWidth/Height`, Frame panel | ✅ Default 1080×1920 |
| Layout | `layoutStyle` random/grid, `placementMode`, count or rows×cols | ✅ |
| Palette rows | `params.palette[]`, Palette panel (add/remove/reorder) | Not linked-list design rows |
| Size basis | `sizeMin`/`sizeMax` + format + basis, percent sliders | ✅ |
| Fill basis | `fillBasis` + `resolveTriangleFillColor()` | ✅ includes `pixel` sampling |
| Stroke/Line | `strokeBasis`, `lineWidth`/`lineFormat`/`lineBasis`, geometry strokes | ✅ |
| Rotate basis | `rotateBasis`, compass, loop modes, `rotations[]` editor | ✅ |
| Template | Equilateral + templates workspace | Custom path editor still evolving |
| Layers | Multi-layer stack, composited preview, group inherit/override | ✅ group toggles; no per-field attach |
| Design CRUD | Flat `SketchParams` + design rows per group | No linked-list designs per type |
| Board | Focus + Board modes, pan/zoom canvas | ✅ |

Inspector: compact panels map flat params to pppaaattt-style rows (inline + gear popover). Layers panel edits the active layer; Frame and Background stay sketch-level.

## Default canvas

Use **9:16** for social vertical export:

```ts
// shared/sketch/constants.ts
DEFAULT_CANVAS_WIDTH = 1080;
DEFAULT_CANVAS_HEIGHT = 1920;
```

## Recommended port phases

Copy this checklist when scoping work:

```
Phase A — Schema ✅
- [x] fillBasis, strokeBasis enums + runtime resolver
- [x] sizeFormat + sizeBasis (percent vs pixel, canvas-width basis)
- [x] rotateBasis (defined, random, N/NE/…, visible-loop modes)
- [x] layoutStyle: random | grid (+ rows/columns)
- [x] lineWidth, lineFormat, lineBasis

Phase B — Inspector panels ✅
- [x] Palette panel: swatch list, add/remove/reorder
- [x] Fill panel: inline basis select; popover defined color, opacity
- [x] Stroke + Line panels: basis, width, format, percent sliders
- [x] Rotate panel: basis select + rotation list editor
- [x] Size panel: format + basis; percent sliders for min/max
- [ ] Format/basis icons like reference (optional polish)

Phase C — Runtime ✅
- [x] resolveTriangleFillColor(index, params) using fillBasis
- [x] resolveTriangleStrokeColor + resolveLineWidthInPixels
- [x] resolveTriangleRotationZ(index, params) using rotateBasis
- [x] Grid layout placement mode
- [x] Geometry stroke meshes in triangle-scene.ts

Phase D — Layers ✅ (group inherit/override)
- [x] Layer list in inspector (Layers panel)
- [x] Per-layer params, rename, reorder, visibility, save/load
- [x] Composited multi-layer preview, seeded RNG, debounced regen
- [x] Per-layer inherit/override per design group (link/unlink toggles)
- [ ] Full linked-list design CRUD / multiple designs per type (deferred)

Phase E — Board ✅
- [x] Board mode grid + Focus drill-in
- [x] Pan/zoom canvas (TransformWrapper)
```

## Implementation conventions (this repo)

- Shared types/schemas: `shared/sketch/`
- Inspector panels: `src/features/editor/components/panels/`
- Preview: `src/features/preview/runtime/triangle-generation.ts`, `triangle-scene.ts`
- Reference UI: `reference/epic-pppaaattt.xyz/app/components/templates/panel/dashboard-entity-panel.values.design.*`
- Reference schemas: `reference/epic-pppaaattt.xyz/app/schema/fill.ts`, `rotate.ts`, `layout.ts`, `size.ts`
- Do **not** copy Prisma/fetcher/API layer verbatim — map to react-hook-form draft + existing JSON CRUD unless adding real-time PATCH endpoints

## When implementing a single design type

1. Read reference schema + draw service for that type.
2. Add fields to `SketchParams` + Zod + defaults (merge for legacy JSON).
3. Resolve at triangle generation time (not just UI).
4. Add panel row using the inspector UI recipe below.
5. Unit test resolver with 2–3 basis modes.
6. Update `docs/user-guide.md` if user-facing.

## Inspector UI recipe (required)

Every inspector section is one of three kinds — see Storybook `Sidebar/Overview/Panel Kinds`:

| Kind | Shell | Examples |
|------|--------|----------|
| **A · Sketch-level** | `SidebarPanel` + `DesignVariantFieldGroup` | Frame, Template, Background |
| **B · Design type** | `ListDesignPanel` + `DesignRowChrome` | Layout, Size, Palette, Fill, Stroke, Line, Rotate |
| **C · Entity list** | `SidebarPanel` + `DesignVariantRow` | Layers, Image rows |

For **B** (and compact **A** rows), decide these slots before writing UI:

| Slot | Rule | Examples |
|------|------|----------|
| **Primary** | Value tweaked most — always visible | count, min size, basis, hex |
| **Secondary** | Optional companion cell | max size, opacity %, degrees |
| **Popover** | Basis / format / advanced — never inline labels | layout style, size basis |
| **Header actions** | Only Link (inherit) + Plus (add variant) | no third icon type |

Rules:

- Always reserve the gear slot (`DesignRowChrome` / `reserveTrailingSlot`).
- Header Link/Plus stay quiet until panel hover (shell handles this).
- Do **not** invent a fourth layout (stacked labeled forms, full-width CTAs in the body, etc.).
- Wire forms in `src/features/editor/components/panels/`; presentation shells live in `src/components/sidebar/`.
- Legacy `design-types/*DesignPanel` helpers are Storybook/demo leftovers where still present — new work uses `DesignRowChrome`.
- Scaffolding catalog: shadcn registry item `design-inspector` (`npm run registry:build` → `public/r/design-inspector.json`).

## Additional resources

- Gap detail and file map: [gap-analysis.md](gap-analysis.md)
- Inspector roadmap: `docs/plans/inspector-sidebar-roadmap.md`
- Project orientation: `.cursor/skills/canvas-sketch-vibe/SKILL.md`
