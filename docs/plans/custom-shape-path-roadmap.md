# Custom Shape & Path Editor Roadmap

Plan to extend the **template workspace** (`#/templates/*`) with parametric custom shapes (starting with **pretzel-triangle**), scaffold-aware canvas overlays, and optional pen-tool editing — while keeping the precision of circumcircle walks (equilateral) and reducing example-list clutter.

**Related code today:**

| Area | Location |
| ---- | -------- |
| Draw-step execution | `shared/templates/execute-path.ts` |
| Circumcircle parametric model | `shared/templates/circumcircle-polygon.ts` |
| Bezier shape detection (teardrop) | `shared/templates/bezier-shapes.ts` |
| Pretzel scaffold + builder | `shared/templates/pretzel-path.ts` |
| Geometry helpers | `shared/templates/path-point.ts` |
| Template inspector | `src/features/templates/components/template-document-panel.tsx`, `template-steps-panel.tsx` |
| Preview canvas | `src/features/templates/components/template-preview-canvas.tsx` |
| Example registry | `shared/templates/constants.ts` → `TRIANGLE_TEMPLATE_EXAMPLES` |

**How to track:** Work through [Progress checklist](#progress-checklist-execution-order) top to bottom. Phases marked **‖** can overlap if agents coordinate on shared types.

---

## Current status

| Area | Status |
| ---- | ------ |
| Circumcircle walk (equilateral, hexagon, …) | **Done** — collapsed inspector, sides/inset/bow |
| Absolute-coordinate shapes (shield, rounded triangle, …) | **Done** — raw draw steps |
| Bezier shape detection (teardrop) | **Done** — collapsed path summary |
| Pretzel scaffold + progressive builder | **WIP** — `pretzel-path.ts`, 12-step attempts |
| Pretzel parametric inspector | **Not started** |
| Pretzel topology (crossing knot vs closed wrap) | **Not started** |
| Scaffold / handle overlay on preview | **Not started** |
| Example sidebar grouping | **Not started** |
| Pen-tool path editor | **Not started** |

---

## Problem statement

Two shape paradigms already coexist:

1. **Parametric models** — high-level params compile to draw steps (equilateral via circumcircle walk). Inspector edits the *model*, not individual coordinates. Feels precise.
2. **Absolute paths** — `moveTo`, `lineToAbs`, `bezierTo` in normalized radius units. Flexible but tedious to tune via number fields alone.

The **pretzel-triangle** sketch is a third case: a **triangle scaffold** plus **parametric lobes** that cross at the apex, with open legs below — closer to a knot/triquetra than a simple closed polygon. Current work encodes tuning in hardcoded progressive attempts and duplicates four sidebar examples (`pretz`, `pretzel-stage-0`, `pretzel-stage-1`, `pretzel-triangle`).

**Goal:** Make pretzel-triangle feel as precise as equilateral — scaffold + tunable params + visual feedback — then generalize the pattern for other custom shapes and optional canvas editing.

---

## Design principles

1. **Model first, steps second** — Named builders (`buildPretzelTriangleDrawSteps(tuning)`) are the source of truth; `steps[]` is compiled output (same as circumcircle walk).
2. **Detect and collapse** — When steps match a known model, collapse the step list and show shape-specific knobs (`detectPretzelShape`, mirroring `detectCircumcircleWalk` / `detectBezierShape`).
3. **Scaffold anchors** — Complex shapes declare explicit anchor points (triangle vertices, cross points, leg tips) derived from params, not hand-entered coords.
4. **Escape hatches** — Raw step list + JSON paste remain for one-offs and agent iteration; expanding collapsed steps breaks detection (existing teardrop/circumcircle behavior).
5. **Lab vs product** — Progressive WIP stages live in Storybook/scripts, not the product sidebar.

---

## Architecture

```mermaid
flowchart TD
  subgraph model [Parametric model]
    S[Scaffold anchors]
    T[Tuning params]
    B[Builder function]
  end
  subgraph compile [Compile]
    D[detectShape]
    R[rebuildSteps]
  end
  subgraph ui [Inspector]
    C[Collapsed knobs]
    E[Expanded step list]
  end
  subgraph preview [Preview]
    P[Stroke path]
    O[Scaffold overlay]
  end
  S --> B
  T --> B
  B --> steps[steps array]
  steps --> D
  D --> C
  C --> R
  R --> steps
  steps --> P
  S --> O
  T --> O
  E --> steps
```

---

## Phase map

| Phase | Focus | Parallel? | Blocks |
| ----- | ----- | --------- | ------ |
| **0** | Decisions + example cleanup | ✅ Start anytime | Phase 1 UX |
| **1** | Parametric pretzel model + inspector | ⛔ After 0 | Phase 2 overlay |
| **2** | Scaffold overlay on preview canvas | ⛔ After 1 | Phase 3 pen tool |
| **3** | General path editor (pen tool) | ⛔ After 2 | — |
| **4** | Shape library + docs | ✅ ‖ with 2–3 | — |

---

## Phase 0 — Decisions & example cleanup

**Goal:** Reduce sidebar clutter; lock pretzel topology and param schema before building UI.

### Decisions

- [ ] **Topology:** Pretzel is an **open self-intersecting stroke** (no `closePath` on the knot variant), OR two explicit subpaths — document choice with a reference screenshot vs `#/templates/pretzel-triangle`.
- [ ] **Param schema:** Confirm `PretzelLobeTuning` fields + `tailLength` + `crossAlong` (currently hardcoded `0.72`) as the v1 knob set.
- [ ] **Coordinate space:** Keep normalized radius units (−1…1, canvas y-down) — same as shield/rounded triangle.
- [ ] **Detection tolerance:** Reuse `COORD_PRECISION = 100` pattern from `bezier-shapes.ts`.

### Example list cleanup

- [ ] Group `TRIANGLE_TEMPLATE_EXAMPLES` by category (`polygons`, `stars`, `bezier`, `composites`, `lab`) — either nested objects or a `category` field on `TemplateExample`.
- [ ] **Ship one pretzel entry:** `pretzel-triangle` only in the product sidebar.
- [ ] **Move WIP stages** (`pretz`, `pretzel-stage-0`, `pretzel-stage-1`) to:
  - `template-inspector.stories.tsx` and/or
  - `scripts/screenshot-pretzel-attempts.mjs` (already exists)
- [ ] Update `TemplateExamplesSidebar` to render grouped sections with headings.
- [ ] Update `TemplateWorkspacePage` header subtitle if categories change.

**Primary files:** `shared/templates/constants.ts`, `shared/templates/types.ts`, `template-examples-sidebar.tsx`

---

## Phase 1 — Parametric pretzel model

**Goal:** `#/templates/pretzel-triangle` edits lobe/tail/cross params in a collapsed panel; steps rebuild automatically.

### Shared: `pretzelShape.ts`

Mirror `circumcircle-polygon.ts` / `bezier-shapes.ts`:

- [ ] `PretzelShapeConfig` — `{ tailLength, crossAlong, lobe: PretzelLobeTuning }`
- [ ] `DEFAULT_PRETZEL_CONFIG` — values matching current attempt 12
- [ ] `buildPretzelShapeSteps(config)` — refactor from `buildPretzelProgressiveDrawSteps(12)`; remove attempt-number branching from production path
- [ ] `detectPretzelShape(shape: TemplateLayerShape)` — step-sequence match with rounded coords
- [ ] `rebuildPretzelShapeSteps(shape, config)` — returns new `steps[]`
- [ ] `formatPretzelShapeSummary(config)` — e.g. `Triangle scaffold · 2 lobes · cross 72%`
- [ ] Unit tests: detection round-trip, rebuild preserves detection, param changes move cross point

### Topology fix

- [ ] Remove exterior `closePath` wrap if it prevents apex crossing (verify stroke matches reference sketch)
- [ ] Path order: legs → corners → left lobe → cross → top → right lobe → legs (adjust to match knot)
- [ ] Keep `buildPretzelProgressiveDrawSteps` for dev/Storybook only (or move to test fixtures)

### Inspector integration

- [ ] Extend `TemplateDocumentPanel` — when `detectPretzelShape` matches, show pretzel-specific fields (hide irrelevant circumcircle sides/inset if not used)
- [ ] Extend `TemplateStepsPanel` collapsed mode — third collapsible model alongside circumcircle walk and teardrop:
  - Knobs: `tailLength`, `crossAlong`, `edgeAlong`, `edgeOutward`, `outerAlong`, `outerPush`, `rightEndAlong`
  - Expand → raw step list (breaks detection on edit, same as teardrop)
- [ ] Export new module from `shared/templates/index.ts`

**Primary files:** `shared/templates/pretzelShape.ts`, `pretzel-path.ts`, `template-steps-panel.tsx`, `template-document-panel.tsx`

### Acceptance (Phase 1)

- [ ] Dragging `outerPush` visibly bulges lobes without editing individual bezier coords
- [ ] `crossAlong` moves where left/right strands meet
- [ ] Step hover highlight still works on rebuilt steps
- [ ] JSON panel round-trips pretzel document
- [ ] `npm run typecheck` + pretzel unit tests pass

---

## Phase 2 — Scaffold overlay on preview canvas

**Goal:** Visual debug layer matching the hand-drawn sketch — triangle scaffold, bezier handles, optional normals — then draggable handles that write back to pretzel params.

### 2a — Read-only overlay

- [ ] `traceTemplateScaffoldPoints(document)` — returns anchor points for active layer (pretzel scaffold + bezier endpoints + cp1/cp2)
- [ ] `TemplatePathOverlay` component — renders on top of `TemplatePreviewCanvas`:
  - Green: scaffold triangle edges (dashed)
  - Blue dots: path vertices
  - Orange dots/lines: bezier control handles
  - Optional: outward normals at lobe attachment points
- [ ] Toggle: "Show scaffold" in preview chrome (default on for pretzel, off for equilateral)
- [ ] Highlight active step: emphasize corresponding segment + handles

### 2b — Draggable handles (pretzel only initially)

- [ ] Hit-test handles in canvas space (account for center translate + radius scale)
- [ ] Drag scaffold-invariant handles → update `PretzelLobeTuning` (not raw x/y on steps)
- [ ] Drag cross point → update `crossAlong`
- [ ] Sync inspector number fields ↔ canvas drag
- [ ] Snap: scaffold vertices, edge midpoints, 15° angle snap on handle tangents (optional v1)

**Primary files:** `template-preview-canvas.tsx`, new `TemplatePathOverlay.tsx`, `pretzelShape.ts`, `execute-path.ts` (segment tracing)

### Acceptance (Phase 2)

- [ ] Overlay aligns with stroked path at multiple sizes
- [ ] Dragging outer lobe handle updates `outerPush` and rebuilds path live
- [ ] Equilateral example unchanged when overlay toggle off

---

## Phase 3 — General path editor (pen tool)

**Goal:** Lightweight drawing-app tools for shapes that don't warrant a parametric model yet.

**Scope:** Template workspace only — not the main sketch editor.

### Tools

| Tool | Action | Step emitted |
| ---- | ------ | ------------ |
| Select | Click point/handle; drag | Updates step coords or param ref |
| Pen | Click | `moveTo` / `lineToAbs` |
| Curve | Click-drag | `bezierTo` with symmetric handles |
| Close | Click start point | `closePath` |

### Behavior

- [ ] Tool palette in preview panel header (Select, Pen, Curve)
- [ ] Snap modes: grid (0.05 radius units), scaffold vertices, existing points
- [ ] New path starts `moveTo`; continuing path adds `lineToAbs` / `bezierTo`
- [ ] Undo/redo stack (in-memory, session scoped)
- [ ] On save: if shape matches known detector → offer "Promote to parametric model" (future)

### Non-goals (v1)

- Multi-layer simultaneous edit
- SVG import/export
- Boolean path operations
- Fill-rule editing for self-intersections

**Primary files:** new `src/features/templates/path-editor/*`, `template-preview-canvas.tsx`, `template-workspace-page.tsx`

---

## Phase 4 — Shape library & documentation

**Goal:** Repeatable pattern for adding custom shapes without sidebar sprawl.

### Shape registry pattern

- [ ] `TemplateShapeDefinition` interface:
  - `id`, `name`, `category`
  - `buildSteps(config)`, `detect(steps)`, `rebuild(layer, config)`
  - `defaultConfig`, `inspectorFields`
- [ ] Register: circumcircle polygon, teardrop, pretzel (migrate existing detectors)
- [ ] New shapes added via registry — not ad-hoc entries in `constants.ts`

### Documentation

- [ ] Add "Custom template shapes" section to `docs/user-guide.md`
- [ ] Add `.cursor/skills/custom-template-shape/SKILL.md` — checklist for new parametric shapes
- [ ] Update `canvas-sketch-vibe` skill architecture table with template path editor

### Future shape candidates (backlog)

| Shape | Model approach |
| ----- | -------------- |
| Shield | Migrate to `ShieldShapeConfig` (width, point height, curve tension) |
| Rounded triangle | `bow` per edge — already partially parametric via `offsetFromEdge` |
| Scallop flower | `petals`, `ring`, `tip` params |
| Celtic knot / triquetra | Multi-subpath or crossing-aware topology helper |

---

## Progress checklist (execution order)

```
Phase 0 — Cleanup & decisions
  [ ] 0.1  Lock pretzel topology (open/crossing vs closePath)
  [ ] 0.2  Group template examples; single pretzel sidebar entry
  [ ] 0.3  Move WIP stages to Storybook/script

Phase 1 — Parametric pretzel  ⛔ after 0.1
  [ ] 1.1  pretzelShape.ts (build, detect, rebuild, format)
  [ ] 1.2  Refactor pretzel-path.ts; fix topology
  [ ] 1.3  Inspector collapsed panel + tests
  [ ] 1.4  Acceptance on #/templates/pretzel-triangle

Phase 2 — Scaffold overlay  ⛔ after 1.4
  [ ] 2.1  Read-only overlay (scaffold + handles)
  [ ] 2.2  Toggle + step-linked highlight
  [ ] 2.3  Draggable handles → pretzel params
  [ ] 2.4  Acceptance: tune lobes by dragging

Phase 3 — Pen tool  ⛔ after 2.1 (read-only overlay helps hit-testing)  ‖ optional with 2.3
  [ ] 3.1  Select + hit-test infrastructure
  [ ] 3.2  Pen + curve tools
  [ ] 3.3  Snap + undo
  [ ] 3.4  Acceptance: draw shield-like shape from scratch

Phase 4 — Library & docs  ‖ anytime after 1.1
  [ ] 4.1  Shape registry abstraction
  [ ] 4.2  User guide + skill
  [ ] 4.3  Migrate teardrop/circumcircle to registry
```

---

## Agent split (optional parallel work)

| Agent | Scope | Notes |
| ----- | ----- | ----- |
| **A** | Phase 0 + example sidebar grouping | UI-only; unblocks product feel |
| **B** | Phase 1 shared `pretzelShape.ts` + tests | Core logic; no React |
| **C** | Phase 1 inspector panels | Depends on B exports |
| **D** | Phase 2 overlay (read-only) | Can start once B exposes scaffold trace API |
| **E** | Phase 2 drag + Phase 3 pen tool | Depends on D hit-testing |

**Soft overlap:** B and C both touch `template-steps-panel.tsx` — coordinate or sequence B first.

---

## Risks & mitigations

| Risk | Mitigation |
| ---- | ---------- |
| Self-intersecting fill breaks Three.js export | Templates stay stroke-first; document fill-rule limitation; flatten to segments for fill later |
| Too many pretzel params overwhelm inspector | Sensible defaults; "Simple / Advanced" fold; collapsed summary line |
| Detection false positives | Strict step-count + coord matching; explicit `kind` field on layer (future) |
| Pen tool scope creep | Phase 3 non-goals list; pretzel parametric path is the primary product bet |
| Example list grows again | Shape registry + categories required before adding shapes 6+ |

---

## Success criteria

1. **Pretzel-triangle** tunable via 5–7 inspector knobs with equilateral-level precision (no manual bezier coord editing for normal tuning).
2. Visual overlay shows *why* the path looks the way it does (scaffold + handles).
3. Template sidebar has **≤1 pretzel entry**; WIP iterations live outside product nav.
4. Clear extension path: new custom shape = scaffold + config + detect/rebuild + optional overlay — documented in skill/user-guide.
