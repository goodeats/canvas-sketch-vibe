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
| Frame W/H | `params.canvasWidth/Height`, Frame panel | ✅ Default now 1080×1920 |
| Layout random | `placementMode: scatter`, `triangleCount` | Missing layout style enum; no grid |
| Palette rows | `params.palette[]` textarea in Fill popover | Single array, not per-row CRUD |
| Size basis | `sizeMin`/`sizeMax` pixels | No % of canvas / basis enum |
| Fill basis | `fillColor` + palette index modulo | No basis enum; no per-triangle palette pick |
| Stroke/Line | — | Not in runtime |
| Rotate basis | `rotationRange`, `tiltRange` | Random only; no defined/compass/loop |
| Template | Equilateral in `triangleGeneration.ts` | ✅ |
| Layers | Single param set | No layer stack |
| Design CRUD | Flat `SketchParams` | No linked-list designs per type |

Inspector: compact panels (Agent 5) map flat params — **UI shell only**, not full pppaaattt semantics.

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
Phase A — Schema (no UI yet)
- [ ] fillBasis, strokeBasis enums + runtime resolver (port build-layer-draw-fill pattern)
- [ ] sizeFormat + sizeBasis (percent vs pixel, canvas-width basis)
- [ ] rotateBasis (defined, random, N/NE/…)
- [ ] layoutStyle: random | grid (+ rows/columns)

Phase B — Inspector panels (extend panels/*)
- [ ] Palette panel: list of swatches, add/remove/reorder rows (local state → params.palette[])
- [ ] Fill panel: inline basis select + preview swatch; popover value/style
- [ ] Rotate panel: basis select + degrees when defined
- [ ] Size panel: format + basis icons like reference

Phase C — Runtime
- [ ] resolveTriangleColor(index, params) using fillBasis
- [ ] resolveTriangleRotation(index, params) using rotateBasis
- [ ] Grid layout placement mode

Phase D — Layers (larger)
- [ ] Layer list in left sidebar
- [ ] Per-layer param overrides
- [ ] Per-layer palette attachment
```

## Implementation conventions (this repo)

- Shared types/schemas: `shared/sketch/`
- Inspector panels: `src/features/editor/components/panels/`
- Preview: `src/features/preview/runtime/triangleGeneration.ts`, `triangleScene.ts`
- Reference UI: `reference/epic-pppaaattt.xyz/app/components/templates/panel/dashboard-entity-panel.values.design.*`
- Reference schemas: `reference/epic-pppaaattt.xyz/app/schema/fill.ts`, `rotate.ts`, `layout.ts`, `size.ts`
- Do **not** copy Prisma/fetcher/API layer verbatim — map to react-hook-form draft + existing JSON CRUD unless adding real-time PATCH endpoints

## When implementing a single design type

1. Read reference schema + draw service for that type.
2. Add fields to `SketchParams` + Zod + defaults (merge for legacy JSON).
3. Resolve at triangle generation time (not just UI).
4. Add panel row: inline primary + popover secondary.
5. Unit test resolver with 2–3 basis modes.
6. Update `docs/user-guide.md` if user-facing.

## Additional resources

- Gap detail and file map: [gap-analysis.md](gap-analysis.md)
- Inspector roadmap: `docs/plans/inspector-sidebar-roadmap.md`
- Project orientation: `.cursor/skills/canvas-sketch-vibe/SKILL.md`
