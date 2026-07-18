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
| Layer-local frame, image assets, fit modes, pixel sampling | **Done** |
| Multi-image `sourceImages[]`, compression, upload metadata | **Done** (see `.cursor/skills/image-upload/SKILL.md`) |

Update this table when a **phase** below is complete.

| Phase | Done? |
| ----- | ----- |
| 0 — Decisions | [x] |
| 1 — Shared core (`pixel`, fit, sample) | [x] |
| 2 — Layer frame schema + layout | [x] |
| 3 — Runtime wiring + example sketch | [x] |
| 4 — Asset API | [x] |
| 5 — Inspector UI | [x] |
| 6 — Optimization + docs | [x] |
| 7 — Acceptance | [x] |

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
      sourceImages[]*                  ← ordered stack; legacy sourceImage migrates on load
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

- [x] **0.1** Record choices in [Open decisions](#open-decisions) (check when resolved):
  - [x] New sketch type `imageTriangleMosaic` vs reuse `triangleField` only
  - [x] Frame on `SketchLayer` top-level vs `params.frame*`
  - [x] `sourceImage` shape: `{ path, width, height }` (no data URLs in git)
  - [x] Missing image + `pixel` basis: block vs fallback
  - [x] Phase 4 API before Phase 5 UI vs manual asset drop first

---

### Phase 1 — Shared core (Agent 1) ‖ Phase 2

#### 1.1 Types & constants

- [x] **1.1.1** Add `ImageFit` type + `imageFits` labels in `shared/sketch/constants.ts`
- [x] **1.1.2** Add `pixel` to `fillBases` and `strokeBases`
- [x] **1.1.3** Extend `FillBasis` / `StrokeBasis` in `types.ts`
- [x] **1.1.4** Update `schemas.ts` (`fillBasisSchema`, `strokeBasisSchema`)
- [x] **1.1.5** Update `utils.ts` merge defaults for legacy sketches (no `pixel` unless set)

#### 1.2 Image fit (pure math)

- [x] **1.2.1** Create `shared/sketch/image-fit.ts`
  - [x] `resolveImageDrawRect({ boxWidth, boxHeight, imageWidth, imageHeight, fit })`
  - [x] Implement `fill`
  - [x] Implement `contain`
  - [x] Implement `cover`
  - [x] Implement `none`
  - [x] Implement `scale-down`
- [x] **1.2.2** Add `shared/sketch/image-fit.test.ts` (known aspect ratios → rect)

#### 1.3 Color resolution

- [x] **1.3.1** `fill-color.ts`: `case 'pixel'` using optional `pixelHex` (+ documented fallback)
- [x] **1.3.2** `stroke-color.ts`: `case 'pixel'` using optional `pixelHex`
- [x] **1.3.3** Export helpers if needed from `shared/sketch/index`
- [x] **1.3.4** `fill-color.test.ts` / `stroke-color.test.ts` cases for `pixel`
- [x] **1.3.5** `design-field-visibility.ts`: fields when `fillBasis === 'pixel'` / stroke

#### 1.4 Sampling primitives

- [x] **1.4.1** Create `shared/sketch/image-sample.ts`
  - [x] `sketchToSampleCoords` / `sampleToHex` (document Y-flip vs centered sketch)
  - [x] `sampleImageDataAt(imageData, x, y)` with edge clamp (pppaaattt adjust-pixel behavior)
  - [x] `buildSampleImageData` helper signature for offscreen draw (consumer in Phase 3)
- [x] **1.4.2** Create `shared/sketch/frame.ts` with `resolveFullSketchFrame()` stub (100% box) until Phase 2 lands
- [x] **1.4.3** Add `shared/sketch/image-sample.test.ts` (solid-color fixture buffer)

#### 1.5 Phase 1 gate

- [x] **1.5.1** `npm run typecheck` passes
- [x] **1.5.2** Run new shared tests (`node --test` on added `*.test.ts` files)

---

### Phase 2 — Layer frame model (Agent 3) ‖ Phase 1

#### 2.1 Schema & persistence

- [x] **2.1.1** Extend `SketchLayer` in `types.ts`:
  - [x] `frameX`, `frameY`, `frameWidth`, `frameHeight` (percent of sketch; default 0, 0, 100, 100)
  - [x] `sourceImage?: { path: string; width: number; height: number; mimeType?: string }`
  - [x] `imageFit?: ImageFit` (default `cover` or `contain` — record in Open decisions)
  - [x] `imageHideInOutput?: boolean` (pppaaattt `hideOnDraw` inverse)
- [x] **2.1.2** Zod schemas for layer + image fields in `schemas.ts`
- [x] **2.1.3** `normalizeSketchLayers` / `createSketchLayer` defaults (full frame, no image)
- [x] **2.1.4** `parsePersistedSketchDocument` preserves new fields on load

#### 2.2 Frame resolution

- [x] **2.2.1** Implement `resolveLayerFramePixels(sketch, layer)` in `frame.ts`
- [x] **2.2.2** Replace full-frame stub from Phase 1.4.2
- [x] **2.2.3** Add `frame.test.ts` (percent → pixel rect for 1080×1920 sketch)

#### 2.3 Layout uses frame

- [x] **2.3.1** `layout.ts`: grid positions within layer frame (not full sketch unless 100%)
- [x] **2.3.2** `triangle-generation.ts` / placement: scatter & bands respect frame bounds
- [x] **2.3.3** Document center-coordinate conversion in `image-sample.ts` comments

#### 2.4 Layer overrides

- [x] **2.4.1** Add `frame` (or extend `layout`) group in `layer-overrides.ts` if frame is layer-scoped
- [x] **2.4.2** `layer-overrides.test.ts` for frame override path

#### 2.5 Phase 2 gate

- [x] **2.5.1** `npm run typecheck` passes
- [x] **2.5.2** Existing layer tests still pass

---

### Phase 3 — Runtime wiring (Agent 2)

#### 3.1 Image loading

- [x] **3.1.1** `loadSketchImage(src)` in `src/features/preview/runtime/` with in-memory cache
- [x] **3.1.2** Resolve public URL from `sourceImage.path` (temporary: relative to sketch id until Phase 4 API)

#### 3.2 Sample pass in generation

- [x] **3.2.1** `resolve-triangle-specs.ts`: detect layer needs sampling (`pixel` fill/stroke + `sourceImage`)
- [x] **3.2.2** Per layer: offscreen canvas sized to **layer frame pixels**
- [x] **3.2.3** `drawImage` with `resolveImageDrawRect` inside frame
- [x] **3.2.4** For each triangle: position → `pixelHex` → `buildGeneratedTriangle` / color resolvers
- [x] **3.2.5** Layers without image unchanged (regression check)

#### 3.3 Sketch type & defaults

- [x] **3.3.1** Add `imageTriangleMosaic` to `sketchTypes` **or** document `triangleField` + grid + `pixel` only
- [x] **3.3.2** `getDefaultSketchParams` / `buildSketchDraft` preset for mosaic demo
- [x] **3.3.3** `constants.ts` labels/descriptions

#### 3.4 Example content

- [x] **3.4.1** Add committed asset under `sketches/assets/...`
- [x] **3.4.2** Add `sketches/examples/example-image-mosaic.json` (grid, pixel fill, layer frame 100%)
- [x] **3.4.3** Manual: Focus preview shows recognizable mosaic

#### 3.5 Tests

- [x] **3.5.1** Unit test: `resolveTriangleSpecs` + mocked `ImageData` → expected colors on grid
- [ ] **3.5.2** (Optional) Playwright: open example sketch, canvas non-empty

#### 3.6 Phase 3 gate

- [x] **3.6.1** `npm run typecheck` passes
- [x] **3.6.2** Save/reload example sketch preserves sampling fields

---

### Phase 4 — Asset storage & API (Agent 5)

#### 4.1 Conventions

- [x] **4.1.1** Document path pattern in this file: `sketches/assets/{sketchId}/{filename}`
- [x] **4.1.2** `.gitignore` rules if needed (ignore user uploads vs commit examples)

#### 4.2 Server

- [x] **4.2.1** POST upload route (multipart)
- [x] **4.2.2** GET asset route (serve file)
- [x] **4.2.3** (Optional) DELETE asset route
- [x] **4.2.4** Validate mime (jpeg, png, webp) and max size (~3MB)
- [x] **4.2.5** Persist intrinsic `width` / `height` on upload response

#### 4.3 Client

- [x] **4.3.1** `uploadSketchAsset` + `sketchAssetUrl` in `sketch-client.ts`
- [x] **4.3.2** Point Phase 3 loader at API URLs

#### 4.4 Phase 4 gate

- [x] **4.4.1** Upload image → append to layer `sourceImages` → preview samples correctly (inspector + compression)

---

### Phase 5 — Inspector UI (Agent 4)

#### 5.1 Layer image

- [x] **5.1.1** Image row/section on layer (name, preview thumbnail)
- [x] **5.1.2** File input wired to Phase 4 upload (or path display until upload exists)
- [x] **5.1.3** Show intrinsic dimensions after load

#### 5.2 Fit & visibility

- [x] **5.2.1** Fit select in popover: fill, contain, cover, none, scale-down
- [x] **5.2.2** Toggle `imageHideInOutput` (label: hide source in output / show only triangles)

#### 5.3 Frame

- [x] **5.3.1** Frame controls: X, Y, W, H (%)
- [x] **5.3.2** “Reset to full frame” action (0, 0, 100, 100)
- [x] **5.3.3** Match Size panel patterns (inline + popover sliders if useful)

#### 5.4 Fill / stroke

- [x] **5.4.1** Pixel option in Fill basis when layer has `sourceImage`
- [x] **5.4.2** Pixel option in Stroke basis when layer has `sourceImage`
- [x] **5.4.3** Warn or disable Pixel when no image selected

#### 5.5 Docs

- [x] **5.5.1** `docs/user-guide.md` — “Image layers” section (fit, frame, pixel basis)
- [x] **5.5.2** Script API note in `sketch-script-fields.tsx` if scripts can set `sourceImage`

#### 5.6 Phase 5 gate

- [x] **5.6.1** Create mosaic from UI on `/new` or saved sketch without hand-editing JSON

---

### Phase 6 — Optimization & hardening (Agent 6)

- [x] **6.1** `buildColorGrid` in `image-sample.ts` for `layoutStyle === 'grid'`
- [x] **6.2** Random/scatter keeps per-triangle sample (or document perf limit)
- [x] **6.3** Add perf note in this doc when `triangleCount` > 2000
- [x] **6.4** Playwright e2e: example mosaic stable in CI
- [x] **6.5** Update `.cursor/skills/add-sketch-type/SKILL.md` (image mosaic path)
- [x] **6.6** Update `.cursor/skills/canvas-sketch-vibe/SKILL.md` (art direction status)

#### Performance notes

| Layout | Sampling strategy | Guidance |
| ------ | ----------------- | -------- |
| **Grid** | `buildColorGrid` precomputes one hex per cell before triangle generation | Preferred for poster mosaics (e.g. 24×18 = 432 samples once) |
| **Random / scatter / burst / bands** | Per-triangle `sampleToHex` at placement time | Fine up to ~2000 triangles; above that expect slower preview reloads on large source images |

Grid precompute does **not** change colors — it only avoids repeated coordinate math and buffer reads for deterministic grid indices.

---

### Phase 7 — Acceptance (full plan done)

- [x] **7.1** Example sketch: grid + pixel fill → recognizable mosaic in Focus preview
- [x] **7.2** Export PNG colors match preview (2D export)
- [x] **7.3** Layer at 50% frame samples only that region
- [x] **7.4** Fit `cover` vs `contain` visibly changes non-square image
- [x] **7.5** `pixel` basis without image: clear UI error (no silent random hex)
- [x] **7.6** Save/reload: frame, fit, image path, basis fields
- [x] **7.7** Seeded preview: same sketch → same colors/positions

Automated coverage: `src/features/preview/runtime/image-sampling-acceptance.test.ts` (unit) and `e2e/image-sampling-acceptance.spec.ts` (browser gates).

---

## Out of scope (later)

- [x] Multiple images per layer (`sourceImages[]` stacks)
- [ ] CSS `object-position`
- [x] Per-layer design-group inherit/override (link/unlink); per-field attach still deferred
- [ ] Bilinear / median / perceptual sampling
- [ ] WebGL texture sampling
- [ ] Source image visible under triangles in preview
- [ ] AI palette extraction

---

## Agent handoff notes

1. Use the [Progress checklist](#progress-checklist-execution-order) — not agent sections below (removed to avoid duplicate tracking).
2. Mark the [Phase table](#current-status) when a whole phase completes.
3. `npm run typecheck` + relevant `node --test` before calling a phase done.
4. Centered coords on triangles; convert only in `image-sample.ts` / `frame.ts`.
5. Coordinate parallel work: Phase 1 ‖ Phase 2 on `types.ts` — merge carefully.

**Related:** [inspector-sidebar-roadmap.md](./inspector-sidebar-roadmap.md)  
**Skills:** `.cursor/skills/add-sketch-type/SKILL.md`, `.cursor/skills/canvas-sketch-vibe/SKILL.md`

---

## Living example sketch

One committed example tracks image-sampling progress in the app. Update the **Phase demo** column below whenever the example gains new behavior.

| Item | Location |
| ---- | -------- |
| Full-frame sketch | `sketches/examples/example-image-mosaic.json` |
| Half-frame sketch (Phase 2) | `sketches/examples/example-image-mosaic-half-frame.json` |
| Multi-image stack | `sketches/examples/example-image-stack.json` |
| Source image | `sketches/assets/example-image-mosaic/poster.png` |
| Open full frame | `http://localhost:5173/#/sketches/example-image-mosaic` |
| Open half frame | `http://localhost:5173/#/sketches/example-image-mosaic-half-frame` |

### What to look for (by phase)

| Phase | Example should show |
| ----- | ------------------- |
| **1** | JSON / JSON editor: `fillBasis: "pixel"`, layer `sourceImages`, `imageFit`, frame % fields |
| **2** | Compare full vs half-frame examples: mosaic fills canvas vs centered 50% box with dark margins |
| **3** | Focus preview: horizontal color bands from `poster.png` as a triangle grid mosaic (seeded) |
| **4** | Upload via API (`curl` or browser console); assets served at `/api/sketches/:id/assets/:file` |
| **5** | Inspector: image row, fit select, frame controls, pixel basis — no hand-editing |
| **6** | Grid precompute perf; stable in CI e2e |
| **7** | Export PNG matches Focus preview; 50% frame crops sampling region; acceptance tests green |

**Current demo (after this chunk):** Phase **7 complete** — image sampling roadmap done. Example mosaics, inspector UI, grid precompute, and acceptance tests cover the full pipeline.

Acceptance tests:

```bash
npm run test:unit   # image-sampling-acceptance.test.ts
npm run test:e2e -- e2e/image-mosaic.spec.ts e2e/image-sampling-acceptance.spec.ts
```

### Try upload (inspector UI)

1. Open or create an **Image Triangle Mosaic** sketch and **save** it once.  
2. In the inspector **Image** panel, upload a PNG/JPEG/WebP.  
3. Set **Fill → Sampled pixel** and **Layout → Grid**.  
4. Focus preview should show a recognizable mosaic.

Legacy curl upload still works:

```bash
# Requires dev server (npm run dev:server or npm run dev)
curl -X POST \
  -F "file=@sketches/assets/example-image-mosaic/poster.png" \
  http://localhost:3001/api/sketches/example-image-mosaic/assets
```

Response includes `{ path, width, height, mimeType, sizeBytes? }` — paste `path` into a layer's `sourceImages[].path` in JSON editor, save, and preview updates.

Or pick a file from the browser console (while `npm run dev` is running):

```js
const input = document.createElement('input');
input.type = 'file';
input.accept = 'image/png,image/jpeg,image/webp';
input.onchange = async () => {
  const file = input.files?.[0];
  if (!file) return;
  const body = new FormData();
  body.append('file', file);
  const response = await fetch('/api/sketches/example-image-mosaic/assets', { method: 'POST', body });
  console.log(await response.json());
};
input.click();
```

---

## Open decisions

| # | Question | Recommendation | Choice (fill in) |
| - | -------- | -------------- | ---------------- |
| D1 | New type `imageTriangleMosaic`? | Yes | Yes — new `imageTriangleMosaic` sketch type (Phase 3) |
| D2 | Frame on `SketchLayer` vs `params`? | Top-level `SketchLayer` | Top-level `SketchLayer` fields |
| D3 | `sourceImage` shape | `{ path, width, height }` | `{ path, width, height, mimeType? }` |
| D4 | `pixel` without image | UI error, block save | UI error + block save; resolver falls back to `fillColor`/`strokeColor` only in tests |
| D5 | API before upload UI | API first | API first (Phase 4 before upload UI) |
| D6 | Default `imageFit` | `cover` | `cover` |

When resolved, check **0.1** sub-items and note choice in the **Choice** column.
