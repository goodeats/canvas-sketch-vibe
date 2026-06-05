# Image Sampling & Layer Frames Roadmap

Multi-agent plan for **image-driven triangle colors** (pixel fill/stroke) in canvas-sketch-vibe, informed by [epic-pppaaattt.xyz](../../reference/epic-pppaaattt.xyz) and aligned with the **sketch frame + multi-layer** model.

**How to track:** Work through [Progress checklist (execution order)](#progress-checklist-execution-order) top to bottom. Check boxes as you go. Steps marked **‖** can run in parallel with the previous step if different agents coordinate on `shared/sketch/types.ts`.

---

## Current status

| Area | Status |
| ---- | ------ |
| Sketch frame (`canvasWidth` / `canvasHeight`) | **Done** |
| Multi-layer params, overrides, design rows, seeded preview | **Done** |
| Equilateral geometry + 2D export (`canvas2dExport`) | **Done** |
| Fill/stroke basis (palette, defined, random — no `pixel`) | **Done** |
| Layer-local frame, image assets, fit modes, pixel sampling | **Not started** |

Update this table when a **phase** below is complete.

| Phase | Done? |
| ----- | ----- |
| 0 — Decisions | [ ] |
| 1 — Shared core (`pixel`, fit, sample) | [ ] |
| 2 — Layer frame schema + layout | [ ] |
| 3 — Runtime wiring + example sketch | [ ] |
| 4 — Asset API | [ ] |
| 5 — Inspector UI | [ ] |
| 6 — Optimization + docs | [ ] |
| 7 — Acceptance | [ ] |

---

## Summary (agent map)

| Agent | Phase | Parallel? |
| ----- | ----- | --------- |
| **1** | 1 — Shared core | ✅ ‖ with Phase 2 |
| **3** | 2 — Layer frame | ✅ ‖ with Phase 1 |
| **2** | 3 — Runtime | ⛔ After 1 + 2 |
| **5** | 4 — Asset API | ⛔ After 2 (schema); ‖ with Phase 5 UI |
| **4** | 5 — Inspector | ⛔ After 1 + 2; upload needs 4 |
| **6** | 6 — Optimization | ⛔ After 3 |

---

## Goal

Enable **poster-style mosaics**: source image per layer → equilateral triangles (grid/scatter) → fill/stroke from **sampled pixels**, with sketch-level frame and **per-layer box** (default 100%×100%).

Improve on pppaaattt: offscreen sampling, seeded layout, layer-local fit box, optional grid precompute.

---

## Reference: pppaaattt pipeline

1. Canvas = artwork `width` × `height`.
2. If fill/stroke **basis = pixel** → `drawImage` with **fit** rect.
3. Per triangle: grid/random position → `getImageData(1,1)` → hex.
4. Redraw background (clears sample image on build ctx).
5. Draw pass: images (unless `hideOnDraw`) + triangle paths.

| Topic | Path |
| ----- | ---- |
| Fit modes | `reference/epic-pppaaattt.xyz/app/services/canvas/layer/build/build-layer-draw-image.fit.service.ts` |
| Pixel sample | `reference/epic-pppaaattt.xyz/app/services/canvas/layer/build/build-layer-draw-position.pixel.service.ts` |
| Positions | `reference/epic-pppaaattt.xyz/app/services/canvas/layer/build/build-layer-draw-position.service.ts` |
| Build loop | `reference/epic-pppaaattt.xyz/app/services/canvas/layer/build/build-draw-layers.layer.items.service.ts` |
| Container | `reference/epic-pppaaattt.xyz/app/definitions/artwork-generator.ts` |
| Fill `pixel` | `reference/epic-pppaaattt.xyz/app/schema/fill.ts` |

**Fit names to port:** `fill` | `contain` | `cover` | `none` | `scale-down`

---

## Architecture (target)

```
Sketch
  canvasWidth, canvasHeight
  layers[]
    SketchLayer
      frame*                         ← default 100% × 100%
      sourceImage*                   ← { path, width, height }
      imageFit*, imageHideInOutput*
      params                         ← fillBasis / strokeBasis may be `pixel`
```

| Space | Origin | Used for |
| ----- | ------ | -------- |
| Sketch / preview | Centered, Y up | Triangle `x`, `y` |
| Layer frame | Top-left, Y down | Sampling buffer |
| Image draw rect | Inside frame | `resolveImageDrawRect` |

**Rule:** Sample only on **offscreen 2D** — never WebGL `getImageData`.

---

## Progress checklist (execution order)

### Phase 0 — Decisions (do first)

- [ ] **0.1** Record choices in [Open decisions](#open-decisions) (check when resolved):
  - [ ] New sketch type `imageTriangleMosaic` vs reuse `triangleField` only
  - [ ] Frame on `SketchLayer` top-level vs `params.frame*`
  - [ ] `sourceImage` shape: `{ path, width, height }` (no data URLs in git)
  - [ ] Missing image + `pixel` basis: block vs fallback
  - [ ] Phase 4 API before Phase 5 UI vs manual asset drop first

---

### Phase 1 — Shared core (Agent 1) ‖ Phase 2

#### 1.1 Types & constants

- [ ] **1.1.1** Add `ImageFit` type + `imageFits` labels in `shared/sketch/constants.ts`
- [ ] **1.1.2** Add `pixel` to `fillBases` and `strokeBases`
- [ ] **1.1.3** Extend `FillBasis` / `StrokeBasis` in `types.ts`
- [ ] **1.1.4** Update `schemas.ts` (`fillBasisSchema`, `strokeBasisSchema`)
- [ ] **1.1.5** Update `utils.ts` merge defaults for legacy sketches (no `pixel` unless set)

#### 1.2 Image fit (pure math)

- [ ] **1.2.1** Create `shared/sketch/imageFit.ts`
  - [ ] `resolveImageDrawRect({ boxWidth, boxHeight, imageWidth, imageHeight, fit })`
  - [ ] Implement `fill`
  - [ ] Implement `contain`
  - [ ] Implement `cover`
  - [ ] Implement `none`
  - [ ] Implement `scale-down`
- [ ] **1.2.2** Add `shared/sketch/imageFit.test.ts` (known aspect ratios → rect)

#### 1.3 Color resolution

- [ ] **1.3.1** `fillColor.ts`: `case 'pixel'` using optional `pixelHex` (+ documented fallback)
- [ ] **1.3.2** `strokeColor.ts`: `case 'pixel'` using optional `pixelHex`
- [ ] **1.3.3** Export helpers if needed from `shared/sketch/index`
- [ ] **1.3.4** `fillColor.test.ts` / `strokeColor.test.ts` cases for `pixel`
- [ ] **1.3.5** `designFieldVisibility.ts`: fields when `fillBasis === 'pixel'` / stroke

#### 1.4 Sampling primitives

- [ ] **1.4.1** Create `shared/sketch/imageSample.ts`
  - [ ] `sketchToSampleCoords` / `sampleToHex` (document Y-flip vs centered sketch)
  - [ ] `sampleImageDataAt(imageData, x, y)` with edge clamp (pppaaattt adjust-pixel behavior)
  - [ ] `buildSampleImageData` helper signature for offscreen draw (consumer in Phase 3)
- [ ] **1.4.2** Create `shared/sketch/frame.ts` with `resolveFullSketchFrame()` stub (100% box) until Phase 2 lands
- [ ] **1.4.3** Add `shared/sketch/imageSample.test.ts` (solid-color fixture buffer)

#### 1.5 Phase 1 gate

- [ ] **1.5.1** `npm run typecheck` passes
- [ ] **1.5.2** Run new shared tests (`node --test` on added `*.test.ts` files)

---

### Phase 2 — Layer frame model (Agent 3) ‖ Phase 1

#### 2.1 Schema & persistence

- [ ] **2.1.1** Extend `SketchLayer` in `types.ts`:
  - [ ] `frameX`, `frameY`, `frameWidth`, `frameHeight` (percent of sketch; default 0, 0, 100, 100)
  - [ ] `sourceImage?: { path: string; width: number; height: number; mimeType?: string }`
  - [ ] `imageFit?: ImageFit` (default `cover` or `contain` — record in Open decisions)
  - [ ] `imageHideInOutput?: boolean` (pppaaattt `hideOnDraw` inverse)
- [ ] **2.1.2** Zod schemas for layer + image fields in `schemas.ts`
- [ ] **2.1.3** `normalizeSketchLayers` / `createSketchLayer` defaults (full frame, no image)
- [ ] **2.1.4** `parsePersistedSketchDocument` preserves new fields on load

#### 2.2 Frame resolution

- [ ] **2.2.1** Implement `resolveLayerFramePixels(sketch, layer)` in `frame.ts`
- [ ] **2.2.2** Replace full-frame stub from Phase 1.4.2
- [ ] **2.2.3** Add `frame.test.ts` (percent → pixel rect for 1080×1920 sketch)

#### 2.3 Layout uses frame

- [ ] **2.3.1** `layout.ts`: grid positions within layer frame (not full sketch unless 100%)
- [ ] **2.3.2** `triangleGeneration.ts` / placement: scatter & bands respect frame bounds
- [ ] **2.3.3** Document center-coordinate conversion in `imageSample.ts` comments

#### 2.4 Layer overrides

- [ ] **2.4.1** Add `frame` (or extend `layout`) group in `layerOverrides.ts` if frame is layer-scoped
- [ ] **2.4.2** `layerOverrides.test.ts` for frame override path

#### 2.5 Phase 2 gate

- [ ] **2.5.1** `npm run typecheck` passes
- [ ] **2.5.2** Existing layer tests still pass

---

### Phase 3 — Runtime wiring (Agent 2)

#### 3.1 Image loading

- [ ] **3.1.1** `loadSketchImage(src)` in `src/features/preview/runtime/` with in-memory cache
- [ ] **3.1.2** Resolve public URL from `sourceImage.path` (temporary: relative to sketch id until Phase 4 API)

#### 3.2 Sample pass in generation

- [ ] **3.2.1** `resolveTriangleSpecs.ts`: detect layer needs sampling (`pixel` fill/stroke + `sourceImage`)
- [ ] **3.2.2** Per layer: offscreen canvas sized to **layer frame pixels**
- [ ] **3.2.3** `drawImage` with `resolveImageDrawRect` inside frame
- [ ] **3.2.4** For each triangle: position → `pixelHex` → `buildGeneratedTriangle` / color resolvers
- [ ] **3.2.5** Layers without image unchanged (regression check)

#### 3.3 Sketch type & defaults

- [ ] **3.3.1** Add `imageTriangleMosaic` to `sketchTypes` **or** document `triangleField` + grid + `pixel` only
- [ ] **3.3.2** `getDefaultSketchParams` / `buildSketchDraft` preset for mosaic demo
- [ ] **3.3.3** `constants.ts` labels/descriptions

#### 3.4 Example content

- [ ] **3.4.1** Add committed asset under `sketches/assets/...`
- [ ] **3.4.2** Add `sketches/example-image-mosaic.json` (grid, pixel fill, layer frame 100%)
- [ ] **3.4.3** Manual: Focus preview shows recognizable mosaic

#### 3.5 Tests

- [ ] **3.5.1** Unit test: `resolveTriangleSpecs` + mocked `ImageData` → expected colors on grid
- [ ] **3.5.2** (Optional) Playwright: open example sketch, canvas non-empty

#### 3.6 Phase 3 gate

- [ ] **3.6.1** `npm run typecheck` passes
- [ ] **3.6.2** Save/reload example sketch preserves sampling fields

---

### Phase 4 — Asset storage & API (Agent 5)

#### 4.1 Conventions

- [ ] **4.1.1** Document path pattern in this file: `sketches/assets/{sketchId}/{filename}`
- [ ] **4.1.2** `.gitignore` rules if needed (ignore user uploads vs commit examples)

#### 4.2 Server

- [ ] **4.2.1** POST upload route (multipart)
- [ ] **4.2.2** GET asset route (serve file)
- [ ] **4.2.3** (Optional) DELETE asset route
- [ ] **4.2.4** Validate mime (jpeg, png, webp) and max size (~3MB)
- [ ] **4.2.5** Persist intrinsic `width` / `height` on upload response

#### 4.3 Client

- [ ] **4.3.1** `uploadSketchAsset` + `sketchAssetUrl` in `sketchClient.ts`
- [ ] **4.3.2** Point Phase 3 loader at API URLs

#### 4.4 Phase 4 gate

- [ ] **4.4.1** Upload image → set `sourceImage` on layer → preview samples correctly

---

### Phase 5 — Inspector UI (Agent 4)

#### 5.1 Layer image

- [ ] **5.1.1** Image row/section on layer (name, preview thumbnail)
- [ ] **5.1.2** File input wired to Phase 4 upload (or path display until upload exists)
- [ ] **5.1.3** Show intrinsic dimensions after load

#### 5.2 Fit & visibility

- [ ] **5.2.1** Fit select in popover: fill, contain, cover, none, scale-down
- [ ] **5.2.2** Toggle `imageHideInOutput` (label: hide source in output / show only triangles)

#### 5.3 Frame

- [ ] **5.3.1** Frame controls: X, Y, W, H (%)
- [ ] **5.3.2** “Reset to full frame” action (0, 0, 100, 100)
- [ ] **5.3.3** Match Size panel patterns (inline + popover sliders if useful)

#### 5.4 Fill / stroke

- [ ] **5.4.1** Pixel option in Fill basis when layer has `sourceImage`
- [ ] **5.4.2** Pixel option in Stroke basis when layer has `sourceImage`
- [ ] **5.4.3** Warn or disable Pixel when no image selected

#### 5.5 Docs

- [ ] **5.5.1** `docs/user-guide.md` — “Image layers” section (fit, frame, pixel basis)
- [ ] **5.5.2** Script API note in `SketchScriptFields.tsx` if scripts can set `sourceImage`

#### 5.6 Phase 5 gate

- [ ] **5.6.1** Create mosaic from UI on `/new` or saved sketch without hand-editing JSON

---

### Phase 6 — Optimization & hardening (Agent 6)

- [ ] **6.1** `buildColorGrid` in `imageSample.ts` for `layoutStyle === 'grid'`
- [ ] **6.2** Random/scatter keeps per-triangle sample (or document perf limit)
- [ ] **6.3** Add perf note in this doc when `triangleCount` > 2000
- [ ] **6.4** Playwright e2e: example mosaic stable in CI
- [ ] **6.5** Update `.cursor/skills/add-sketch-type/SKILL.md` (image mosaic path)
- [ ] **6.6** Update `.cursor/skills/canvas-sketch-vibe/SKILL.md` (art direction status)

---

### Phase 7 — Acceptance (full plan done)

- [ ] **7.1** Example sketch: grid + pixel fill → recognizable mosaic in Focus preview
- [ ] **7.2** Export PNG colors match preview (2D export)
- [ ] **7.3** Layer at 50% frame samples only that region
- [ ] **7.4** Fit `cover` vs `contain` visibly changes non-square image
- [ ] **7.5** `pixel` basis without image: clear UI error (no silent random hex)
- [ ] **7.6** Save/reload: frame, fit, image path, basis fields
- [ ] **7.7** Seeded preview: same sketch → same colors/positions

---

## Out of scope (later)

- [ ] Multiple images per layer
- [ ] CSS `object-position`
- [ ] pppaaattt design inherit/override per field
- [ ] Bilinear / median / perceptual sampling
- [ ] WebGL texture sampling
- [ ] Source image visible under triangles in preview
- [ ] AI palette extraction

---

## Agent handoff notes

1. Use the [Progress checklist](#progress-checklist-execution-order) — not agent sections below (removed to avoid duplicate tracking).
2. Mark the [Phase table](#current-status) when a whole phase completes.
3. `npm run typecheck` + relevant `node --test` before calling a phase done.
4. Centered coords on triangles; convert only in `imageSample.ts` / `frame.ts`.
5. Coordinate parallel work: Phase 1 ‖ Phase 2 on `types.ts` — merge carefully.

**Related:** [inspector-sidebar-roadmap.md](./inspector-sidebar-roadmap.md)  
**Skills:** `.cursor/skills/add-sketch-type/SKILL.md`, `.cursor/skills/canvas-sketch-vibe/SKILL.md`

---

## Open decisions

| # | Question | Recommendation | Choice (fill in) |
| - | -------- | -------------- | ---------------- |
| D1 | New type `imageTriangleMosaic`? | Yes | [ ] |
| D2 | Frame on `SketchLayer` vs `params`? | Top-level `SketchLayer` | [ ] |
| D3 | `sourceImage` shape | `{ path, width, height }` | [ ] |
| D4 | `pixel` without image | UI error, block save | [ ] |
| D5 | API before upload UI | API first | [ ] |
| D6 | Default `imageFit` | `cover` | [ ] |

When resolved, check **0.1** sub-items and note choice in the **Choice** column.
