# Upstream inspiration (no vendored trees)

This repo used to vendor two read-only trees under `reference/` (~40 MB). GitHub still scanned their lockfiles and opened Dependabot PRs that automerge correctly skipped ([PAT-98](https://linear.app/patndev/issue/PAT-98/audit-remaining-inspiration-in-reference-and-remove-vendored-reference)). The trees are gone from `dev`; git history still has them. Read the public sources. Do not copy code from them into this repo.

Hosted URLs stay `https://traingles.com` and `https://staging.traingles.com`.

## Drawing app: pppaaattt

Source: [goodeats/epic-pppaaattt](https://github.com/goodeats/epic-pppaaattt) (Remix + Prisma, Epic Stack). Auth patterns come from [epicweb-dev/epic-stack](https://github.com/epicweb-dev/epic-stack/blob/main/docs/authentication.md) (PAT-82), not from this tree.

Ported design vocabulary, resolvers, and inspector panels: `.cursor/skills/port-pppaaattt-design-controls/`. Headless lessons already live in [`plans/headless-recipe-engine.md`](plans/headless-recipe-engine.md).

### Still useful (ideas, not files)

**Linked-list design rows** (PAT-79, recipe-shape work). Each design type is its own ordered list. `selected` is the row that drives generation (exactly one per type, or the canvas shows a missing-type message). `visible` rows still feed palette-loop and rotate-loop arrays. Create appends to the tail; reorder rewires prev/next. A layer merges its *selected* designs over version defaults, but an empty layer palette does **not** wipe the version palette. The portable spec is generator input `{ selected row per type, visible palettes[], visible rotates[] }`, not Prisma pointers. The headless plan already says not to repeat list ceremony in SQLite.

**Watermark** is a version/export overlay (on/off + color), drawn last: bottom-right, about `width/20` margin and `height/50` type, text from the owner's Instagram handle or a fallback string. Not a design row. This repo has no watermark yet.

**Frame** is numeric width × height only (default 1080×1920). No paper presets, safe zone, or bleed in that app. Aspect-ratio chips would be new here.

**2D item pipeline.** Build resolved props per triangle, then draw in a fixed order: save → position → rotation → path → fill → line width → stroke → restore. Equilateral triangles use circumradius `size / sqrt(3)` and an `inset` bow (0.5 = flat sides). Pixel-fill sampling draws the image, samples, then redraws the background so the source photo is not in the export.

**Template shapes.** Upstream `style` is only `triangle`. There is no custom path editor and no SVG-path template. Custom shapes belong to [`plans/custom-shape-path-roadmap.md`](plans/custom-shape-path-roadmap.md).

**Palette.** Each hex is a design row, not a named preset library. “Add Sunset” bundles would be new UX here. Layer-local palettes override version palettes only when the layer has visible palette rows.

### Not worth keeping

Auth, users, Prisma/LiteFS, Remix/Fly hosting, marketing/admin, shadcn copies, fetcher-per-field resource routes (already deferred in [`plans/inspector-sidebar-roadmap.md`](plans/inspector-sidebar-roadmap.md)).

## Print and plotter: canvas-sketch

Source: [mattdesl/canvas-sketch](https://github.com/mattdesl/canvas-sketch). Helpers often live in [canvas-sketch-util](https://github.com/mattdesl/canvas-sketch-util) (`penplot`), not in the core repo.

Noted on [PAT-87](https://linear.app/patndev/issue/PAT-87/print-ready-output-physical-sizesdpi-margins-and-bleed-seam-free-fills) and [PAT-95](https://linear.app/patndev/issue/PAT-95/plotterprint-separation-svg-export-ink-layers-by-color-shared-edge).

### PAT-87 (physical size, DPI, bleed)

- `dimensions` + `units` (in/cm/mm) plus `pixelsPerInch` (72 web / 300 print) size the backing store. Export pixel ratio 1 keeps PNG pixels = physical × PPI. Docs: [physical-units.md](https://github.com/mattdesl/canvas-sketch/blob/master/docs/physical-units.md), [api.md](https://github.com/mattdesl/canvas-sketch/blob/master/docs/api.md).
- Paper name presets (ISO A/B/C, US letter, photo “r” sizes) with `orientation`. Data: [lib/paper-sizes.js](https://github.com/mattdesl/canvas-sketch/blob/master/lib/paper-sizes.js).
- `bleed` pads both axes; `trimWidth` / `trimHeight` keep the pre-bleed trim. Dev-only trim guide when not exporting. Example: [canvas-dot-flower.js](https://github.com/mattdesl/canvas-sketch/blob/master/examples/canvas-dot-flower.js). Content margins are manual, not a global setting.
- Huge rasters: Node + `node-canvas`, documented in [exporting-artwork.md](https://github.com/mattdesl/canvas-sketch/blob/master/docs/exporting-artwork.md).
- Seam-free adjacent fills are **not** covered. Closest pattern is per-ink offscreen buffers (risograph example): multiply composite for proof, export one B&W mask PNG per ink plus JSON metadata — screen separation, not trap/spread.

### PAT-95 (plotter SVG)

- Workflow: polyline-first art, dual export PNG preview + SVG plot, AxiDraw-oriented. Overview: [other-topics.md](https://github.com/mattdesl/canvas-sketch/blob/master/docs/other-topics.md#developing-pen-plotter-artwork). Essays: [pen-plotter-1](https://mattdesl.svbtle.com/pen-plotter-1), [pen-plotter-2](https://mattdesl.svbtle.com/pen-plotter-2).
- In-tree SVG helpers use width/height in **cm**, stroke in cm, Inkscape-ish user units (~90–96 DPI comments). Circles are two 180° arcs (a full 360° elliptical arc can self-cancel).
- Render callbacks can return a layer array (`{ data, extension }[]`) so one frame writes PNG + SVG + JSON.
- **Not in this library:** per-color SVG ink layers, shared-edge dedupe, or travel-optimized path ordering. Vector plot examples are usually one stroke color and draw-order polylines. Those three are the actual PAT-95 work.

Do not take the library runtime, hot reload, or generic WebGL/P5 examples.

## Recovering the old trees

```bash
git log --oneline -- reference/
git show <commit>:reference/epic-pppaaattt.xyz/<path>
```
