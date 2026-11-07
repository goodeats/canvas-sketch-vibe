# Inspector Sidebar Roadmap

Checklist plan to align canvas-sketch-vibe's right sidebar with design-type control patterns from [goodeats/epic-pppaaattt](https://github.com/goodeats/epic-pppaaattt). Remaining linked-list notes: [`docs/reference-inspiration.md`](../reference-inspiration.md).

## Current status (July 2026)

| Area | Status |
| ---- | ------ |
| Agents 1–4 (metadata, W×H, scatter default, equilateral) | **Done** |
| Agent 5 compact panels (Frame, Layout, Size, Fill, Rotate, Palette, Background) | **Done** |
| pppaaattt port: fill/size/rotate basis, grid layout, rotation lists | **Done** |
| Layers Phase 1 (multi-layer params, composited preview, save/load) | **Done** |
| Layers Phase 2 (rename, reorder, seeded preview, debounced regen) | **Done** |
| Board mode (sketch grid + focus drill-in) | **Done** |
| Board pan/zoom canvas | **Done** |
| Stroke / line outline | **Done** (basis + width params, geometry stroke meshes, percent sliders) |
| Per-layer inherit/override (design groups) | **Done** (link/unlink toggles per layout, palette, size, fill, stroke, line, rotate) |
| Full pppaaattt design CRUD (linked-list designs) | **Deferred** |

## Summary

| Agent | Feature | Parallel? | Blocks |
| ----- | ------- | --------- | ------ |
| **1** | Metadata auto-defaults + popover | ✅ Run anytime | Agent 5 (UI integration) |
| **2** | Canvas dimensions (W × H) | ✅ Run anytime | Agent 5 (Frame panel) |
| **3** | Default random scatter sketch | ✅ Run anytime | Agent 5 (Layout panel defaults) |
| **4** | Equilateral triangles | ✅ Run anytime | Agent 5 (Size panel semantics) |
| **5** | Compact design-type panels | ✅ **Done** | — |

**Parallel:** Agents **1, 2, 3, and 4** are independent and can run simultaneously.

**Blocking:** Agent **5** depended on **1–4** — all merged. Remaining work is **Out of Scope** (full design-type CRUD / linked lists).

**Soft overlap:** Agents 2 and 4 both touch `triangle-scene.ts` — coordinate or merge carefully if run in parallel.

---

## Agent 1 — Metadata Auto-Defaults + Popover

**Parallel:** ✅ Independent  
**Blocks:** Agent 5

### Feature checklist

- [x] **Auto-generated sketch metadata on create**
- [x] **Metadata moved out of main sidebar into a popover**
- [x] **Slim action toolbar replaces large header card**

### Tasks

**Defaults**

- [x] Add `buildDefaultSketchMetadata({ sketchCount, date? })` in `shared/sketch/`
- [x] Name format: date + sequence, e.g. `Sketch 2026-05-25 #6`
- [x] Description: empty string or short templated default
- [x] Call from `createEmptyDraft()` and `useSketchDraft.startNewSketch()`
- [x] Pass sketch count from `useSketchList` / workspace (existing count + 1)

**Inspector UI**

- [x] Remove the full **Metadata** card from default sidebar scroll area
- [x] Add compact row: display name (truncated) + `Unsaved` / filename badge
- [x] Add gear **Popover** with: Name, Description, Editor Mode (Form / Script)
- [x] Popover edits still flow through react-hook-form / `onDraftChange`

**Actions toolbar**

- [x] Collapse **Create Sketch** header card into a slim toolbar (Reset, Create/Save, Delete/Duplicate/Rename when editing)
- [x] Remove or shorten instructional paragraph copy

**Validation & behavior**

- [x] **Create Sketch** enabled immediately on `/new` (no empty-name blocker)
- [x] Existing rename/duplicate dialogs still work for saved sketches
- [ ] Preview panel title reflects draft name (optional but nice)

**Primary files:** `sketch-editor.tsx`, `use-sketch-draft.ts`, `sketch-draft.ts`, `defaults.ts`

---

## Agent 2 — Default Canvas Dimensions (W × H)

**Parallel:** ✅ Independent (soft overlap with Agent 4 on `triangle-scene.ts`)  
**Blocks:** Agent 5

### Feature checklist

- [x] **Sketch has explicit width and height**
- [x] **New sketches get sensible defaults**
- [x] **Preview and placement use sketch dimensions, not just container size**

### Tasks

**Schema & persistence**

- [x] Add `canvasWidth` and `canvasHeight` to `SketchParams` (or draft top-level if preferred)
- [x] Add to `sketchParamsSchema`, `SketchDocument`, `SketchDraft`
- [x] Set defaults in `getDefaultSketchParams()` / `buildSketchDraft()` (e.g. 1080 × 1080 or 1080 × 1920)
- [x] Merge defaults for existing JSON files via `mergeSketchParams()`
- [x] Update starter sketch JSON files if needed

**Runtime**

- [x] `triangle-scene.ts`: orthographic camera and triangle placement use `canvasWidth` / `canvasHeight`
- [x] `buildGeneratedTriangle()`: scatter/burst/bands spread relative to sketch dimensions
- [x] `FocusCanvasView` / canvas frame: respect aspect ratio or letterbox to sketch dimensions

**Inspector UI (minimal — full panel shell is Agent 5)**

- [x] Expose W/H as form fields bound to draft (can live in temporary card until Agent 5)

**Tests**

- [x] Update or add e2e assertion that new sketch preview uses default dimensions
- [x] Unit test default merge for legacy sketches missing W/H

**Primary files:** `shared/sketch/types.ts`, `schemas.ts`, `defaults.ts`, `triangle-scene.ts`, `triangle-generation.ts`, `focus-canvas-view.tsx`

**Reference:** `.repos/epic-pppaaattt.xyz/app/routes/editor+/.../sidebars.panel.artwork-version.frame.tsx`

---

## Agent 3 — Default Sketch Type = Random Scatter

**Parallel:** ✅ Independent  
**Blocks:** Agent 5

**UI approach (documented):** Option A — no type picker in the main sidebar; scene preset `Select` in `SketchMetadataPopover` (gear). Saved sketches show a read-only type badge in the inspector header.

### Feature checklist

- [x] **New sketch opens ready to preview — no type picker required**
- [x] **Default scene: triangles scattered randomly across full canvas**
- [x] **Sketch type selection demoted from primary sidebar**

### Tasks

**Defaults**

- [x] Change `buildSketchDraft()` default type: `layeredTriangleField` → `triangleField`
- [x] Default `placementMode: 'scatter'`
- [x] Tune scatter-friendly params: `triangleCount`, `spread: 1`, moderate `sizeMin` / `sizeMax`
- [x] Remove layered-only defaults (fog, drift) from the new-sketch path

**UI**

- [x] Remove type picker from main sidebar on `/new` (choose one approach and document it):
  - [x] **Option A:** hide entirely; expose preset switch in metadata popover or script mode
  - [ ] **Option B:** move to collapsed "Scene preset" inside popover *(not used — Option A implemented via popover Select)*
- [x] Keep type visible (read-only badge) for saved sketches if useful
- [x] Ensure switching type still resets params via existing `updateType()` when exposed

**Behavior**

- [x] `/new` loads with live preview immediately (no validation gate from type selection)
- [x] Reset on new sketch restores scatter defaults, not layered field

**Primary files:** `defaults.ts`, `sketch-metadata-popover.tsx`, `sketch-editor.tsx`, `constants.ts`

**Reference:** pppaaattt `layout.style = random`, `template.style = triangle`

---

## Agent 4 — Equilateral Triangles

**Parallel:** ✅ Independent (soft overlap with Agent 2 on `triangle-scene.ts`)  
**Blocks:** Agent 5

### Feature checklist

- [x] **All generated triangles are equilateral**
- [x] **Single size drives geometry (not independent width/height)**
- [x] **Matches pppaaattt circumradius model**

### Tasks

**Geometry**

- [x] Replace `createTriangleGeometry(width, height)` with equilateral geometry from one `size`
- [x] Use pppaaattt model: `radius = size / Math.sqrt(3)` for circumradius
- [x] Build three vertices via rotation (π/3 steps), not asymmetric width/height ratios

**Generation**

- [x] In `triangle-scene.ts`, stop applying independent random multipliers to width vs height
- [x] Use one `baseSize` from `sizeMin`–`sizeMax` range per triangle
- [x] Decide `ScriptTriangleSpec` shape:
  - [x] Keep `width`/`height` but set equal, **or**
  - [x] Add `size` field and deprecate unequal width/height in script API (document breaking change if any)

**Visual verification**

- [ ] Manual check: triangles differ in scale/rotation/position only, not shape
- [ ] No obvious isosceles/scalene artifacts at various rotations

**Out of scope for this agent**

- Stroke / outline rendering — **Done** (separate stroke/line port; geometry stroke meshes in preview)
- Canvas 2D path drawing (we use Three.js meshes)

**Primary files:** `triangle-generation.ts`, `triangle-scene.ts`, `shared/sketch/types.ts` (if spec changes)

**Reference:** `.repos/epic-pppaaattt.xyz/app/services/canvas/layer/draw/templates/draw-layer-item-template-triangle.service.ts`

---

## Agent 5 — Compact Design-Type Panels

**Parallel:** ✅ **Done** (after Agents 1–4)  
**Blocks:** Nothing downstream in this plan

### Feature checklist

- [x] **Right sidebar is a stack of compact panels, not large cards**
- [x] **Each panel: title + inline primary control + gear popover for secondary fields**
- [x] **Existing `SketchParams` mapped to panels (no DB design CRUD yet)**
- [x] **Integrates outputs from Agents 1–4**

### Tasks

**Shell & layout**

- [x] Create panel components under `src/features/editor/components/panels/`
- [x] Replace `SketchFormFields` card stack with ordered panel list
- [x] Slim inspector: action toolbar (Agent 1) → design panels → script fields when in script mode
- [x] Use existing shadcn `Popover` (or adapt pppaaattt `SidebarPanelPopover` pattern)

**Panel mapping (Phase A — flat params, no CRUD)**

- [x] **Layers** — select, rename, reorder, show/hide, add/remove (per-layer params)
- [x] **Frame** — inline: `canvasWidth`, `canvasHeight` (Agent 2)
- [x] **Layout** — inline: count or rows/cols; popover: `layoutStyle`, `placementMode`, `bandCount`
- [x] **Size** — inline: `sizeMin`, `sizeMax` with percent sliders when format is `%`; popover: format, basis, `spread`
- [x] **Palette** — swatch list with add/remove
- [x] **Fill** — inline: basis select; popover: defined color, opacity range
- [x] **Stroke** — inline: basis select; popover: defined stroke color
- [x] **Line** — inline: width with percent slider when format is `%`; popover: format, basis
- [x] **Rotate** — inline: basis + value/list; popover: tilt, depth, rotation list editor
- [x] **Background** — inline: top/bottom; popover: fog/lighting if layered type

**Remove / relocate**

- [x] Remove old Layout / Geometry / Motion / Color card sections from `sketch-form-fields.tsx`
- [x] Remove Metadata card (Agent 1) and SketchType radio cards (Agent 3) from main flow
- [x] Keep **Script Mode** fields accessible when editor mode is script

**Polish (Phase B)**

- [x] Panel row layout: label area + inline control + gear trigger
- [x] Popover groups labeled fields (Value, Basis, Style pattern from pppaaattt where applicable)
- [x] Consistent spacing so above-the-fold shows Frame + Layout + Size
- [x] Percent sliders for size min/max and line width when format is `%`

**Deferred (Phase C — out of scope)**

- [ ] Multiple designs per type with linked-list ordering
- [ ] Fetcher-based per-field API updates
- [ ] Reorder handles and per-design visibility/select actions

**Integration checks**

- [x] New sketch (`/new`): auto metadata (1), default W/H (2), scatter preview (3), equilateral shapes (4)
- [x] Saved sketch: panels load persisted params; save round-trips JSON
- [x] Live preview updates on inline and popover edits (debounced WebGL regen)

**Primary files:** `sketch-editor.tsx`, `sketch-form-fields.tsx`, new `panels/*`

**Reference:** `.repos/epic-pppaaattt.xyz/app/components/templates/panel/dashboard-entity-panel.values.design.*`

---

## Acceptance (full plan done)

- [x] New sketch: no empty name required; metadata editable via popover
- [x] New sketch: default dimensions, random scatter, equilateral triangles visible immediately
- [x] Right sidebar top is compact; design controls are panel-based with popovers
- [x] Save/create persists all new fields; existing sketches remain loadable
- [x] Multi-layer sketches: rename, reorder, show/hide, per-layer params, JSON round-trip
- [x] Board mode grid for comparing saved sketches; click eye to open Focus view
- [x] Board pan/zoom canvas for navigating many sketches at once
- [x] Stroke / line panels (basis + width; geometry stroke meshes when width &gt; 0; percent sliders)
- [x] Per-layer inherit/override toggles for design param groups
- [x] Palette swatch drag-reorder (plus up/down arrows)

## Out of Scope (later)

- [ ] Full design-type CRUD (linked lists, multiple fills/strokes per sketch)
- [ ] Template panel (pppaaattt parity) — templates workspace exists; full pppaaattt panel parity deferred
- [ ] Left sidebar or preview header redesign
- [ ] Script mode panel re-layout beyond current access
- [x] Board mode pan/zoom canvas (grid tiles on infinite pan/zoom surface)
