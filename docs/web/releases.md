# Releases

What shipped to production at [traingles.com](https://traingles.com), and what
each `triangle-core` engine version added. Staging deploys from `dev` are not
listed here — only promotions to `main` / production, plus the engine library
changelog.

When a new production release lands, add a row under **Production releases**.
When a new engine version freezes, add a row under **Engine and library**.

## Production releases

Promotions of `dev` → `main` that deploy to `traingles.com`. Each entry is a
date, a short id (release PR or merge commit), and plain-English notes. No
secrets, no operator runbooks.

### 2026-12-01 — Release #221 (`127a290`)

Studio added offers, publication tracking, and a dashboard that rolls up
revenue, orders, and listings. Lab added named palettes and a saved-designs
library. The phone tab bar and in-app docs navigation were updated. Engine
**2.6.0** stayed current for this promotion.

### 2026-11-28 — Release #196 (`714afe0`)

Engine **2.1.0 → 2.6.0**. Stable grid and tessellate layouts with optional
jitter, a flipbook for roll threads, an infinite Lab canvas with pinch-zoom and
drag-pan, print-ready and plotter SVG export, and opt-in public share links.
Also: in-app docs and guides, a better phone Rolls gallery, pixel-conditional
tone and placement, field-driven size / rotation / colour / density, MCP
improvements, Studio artworks and collections, and a parameter-sweep contact
sheet.

### 2026-11-21 — Release #94 (`67d7f87`)

GitHub login fix for production (same-origin form posts with a null Origin),
engine **2.1.0** pixel-conditional placement, `triangle sequence` for
rotoscoping frames, `triangle encode` for GIF/MP4 from those frames, and a
stricter automerge gate when PR checks cannot be read.

### 2026-11-14 — Release #87 (`a0fadfa`)

Engines **1.2.0 through 2.0.0**, gallery-grade light and dark UI, mobile-first
shell and installable PWA, Lab v1 recipe controls with live preview, hosted
Rolls feed, and roll threads with parent links and re-roll. Also: React Router
framework mode on Express, Sentry exception capture, CSRF/origin protection,
and engine pinning so old rolls keep their exact generator.

### 2026-11-06 — Release #65 (`15a8d8b`)

Replaced the PIN gate with GitHub OAuth owner login, plus the OAuth callback
cookie fix so production sign-in works end to end.

### 2026-11-06 — Release #59 (`4e55bf0`)

First production release. Fly hosting with Litestream backups, CI (`verify` +
`build`), hosted MCP at `POST /mcp`, and the initial triangle engine on the
public site.

## Engine and library

`triangle-core` versions are independent of app deploys. A roll stores the
exact engine that made it; older pins stay frozen. Current engine:
**2.22.0**. See [Engine pins](/docs/lab/engines) for why pins matter.

Newest first. Filenames in the repo use kebab SemVer (`v2-6-0.ts`).
Dates use UTC and record when each retained implementation first landed on
`dev`. The initial two implementations were retained together.

### 2.22.0

**Surface textures** · 2026-12-30

Apply grain, eight-by-eight Bayer palette dithering and ribbed glass in recipe order. Textured SVGs embed a canvas-resolution PNG.

### 2.21.0

**Parametric shapes** · 2026-12-30

Choose nested triangles, chevrons or regular polygons in designs.template. Omit the template for triangles.

### 2.20.0

**Flow layout** · 2026-12-29

Place shapes along seeded flow fields and optionally turn them along the current.

### 2.19.0

**Shared layer designs** · 2026-12-23

Recipes can share design defaults and reference another layer by name or index.

Set `designs` at the recipe root to supply defaults. A local singular design replaces an inherited stack. A local stack uses the shared singular fallback when all entries are hidden. Fill and stroke lists replace their singular paints.

Use `"palette": {"$ref": {"layer": "base"}}` to copy the visible palette of a uniquely named layer, or use a zero-based layer index. Use `palettes` to reference the stack itself. References can chain. Missing targets, self-references and cycles are errors. Edit the source JSON and parse again to change inherited values.

### 2.18.0

**Independent palette skips** · 2026-12-23

Set skip to true on individual fills or strokes to add an empty slot to palette loops and random draws. For random draws, skipWeight defaults to 1.

### 2.17.0

**Layer regions** · 2026-12-22

Clip any layer to an inset box, circle, ellipse, polygon or band in canvas percentages. Set invert to keep the outside.

### 2.16.0

**Seeded cell skipping** · 2026-12-22

Grid, tessellate and Sierpinski layouts can skip cells with skipRatio (0–1, default 0). Set the same skipSeed string and ratio on matching layouts to share gaps across layers and rolls. Omit skipSeed to vary gaps by roll and layer.

### 2.15.0

**Sierpinski gasket layout** · 2026-12-19

Adds layout style sierpinski: a classic recursive gasket fitted to the layer frame, with stable depth-first cell indices and no extra RNG.

`layout.style: "sierpinski"` with optional `depth` (integer, default 4; depth 0 is
the root triangle alone). Item count is `3^depth` and must stay within the 200k
budget (depth above 11 is rejected). The root is one equilateral triangle fitted
to the layer frame and centered; cells are numbered depth-first as top,
bottom-left, bottom-right. Size is ignored and rotate must stay defined 0 (or
compass N). Recipes without sierpinski stay byte-identical to 2.14.0. Pins before
2.15.0 reject the style. Presets: `sierpinski-depth-0`, `sierpinski-depth-3`,
`sierpinski-palette-loop`.

### 2.14.0

**Eased wave fields** · 2026-12-14

Wave fields can ease into peaks and troughs, so triangles on a fixed grid can grow and shrink in a seamless loop.

Set `easing: "smootherstep"` on a wave field to slow the change near its
minimum and maximum values. The breathing-grid recipe uses a size field and
advances its phase through one cycle with `triangle loop`. Engine pins before
2.14.0 reject the easing option.

### 2.13.0

**Weighted palette entries** · 2026-12-13

Lets palette slots use { color, weight } so palette-random can favour ground colours without repeating hex values.

Singular `designs.palette` and stacked `designs.palettes[].colors` accept
`#rrggbb` (weight 1) or `{ color, weight }` with a positive finite weight.
`palette-random` (fills and strokes, including paint lists) picks by cumulative
weight with one RNG draw, so equal-weight and plain-hex palettes stay
byte-identical to 2.12.0. `palette-selected` and `palette-loop*` use color
order and ignore weights. Pins before 2.13.0 reject object entries. Preset:
`weighted-palette`. Named palette library and OKLCH ramps/jitter stay parked
(see PAT-212 / PAT-90 remainder).

### 2.12.0

**Stackable design lists** · 2026-12-13

Lets every layer design type store stacked variants with eye toggles; topmost visible wins except paints.

Optional `layouts`, `sizes`, `palettes`, `rotates`, `lines`, `tones`,
`placements`, and `images` (1–8 entries each, index 0 on the bottom) keep
hidden variants in the recipe for toggling and import/duplicate. The topmost
visible entry replaces that singular field for generation; all-hidden lists
fall back to the singular. Paint lists (`fills` / `strokes`) keep Figma-style
bottom-to-top stacking from 2.11.0. Optional `label` on every list entry
(including paints). Absent lists stay byte-identical to 2.11.0. Older pins
reject the new lists. Preset: `design-stack`.

### 2.11.0

**Stackable fills and strokes** · 2026-12-12

Lets a layer stack multiple fills and strokes with per-paint opacity and visibility.

Optional `designs.fills` and `designs.strokes` (1–8 paints each, index 0 on the
bottom) replace that side's singular slot. Visible paints draw bottom to top
(fills, then strokes), each as its own polygon on one triangle inset by the
widest visible stroke. Per-paint `opacity`, `hidden`, and optional `id` keep
streams stable (`seed:layerN:fill:<id|index>`). Absent lists stay byte-identical
to 2.10.0. The 200,000 item budget and Lab's 20,000-item inline-SVG threshold
count visible paint polygons. Older pins reject the lists.

### 2.10.0

**Per-layer rotate** · 2026-12-10

Rotates any layout around its layer frame center.

Optional `layers[].transform.rotate` (degrees or compass, N=0) rotates any
layout about the layer frame centre. Filling layouts generate over the rotated
frame AABB and clip to the frame. Layer rotate adds to tessellate `layout.angle`;
per-item `designs.rotate` is local in the rotated frame. Omitted / 0 / N stays
byte-identical to 2.9.0.

### 2.9.0

**Rotatable tessellate lattice** · 2026-12-09

Rotates the whole tessellate lattice while keeping the frame filled.

Optional `layout.angle` on tessellate (degrees or compass, N=0) rotates the
whole lattice about the layer frame centre so tiles stay edge-to-edge. Tiles
generate over the rotated frame AABB; framed layers keep the 2.8.0 `clipPath`.
Omitted / 0 / N angle stays byte-identical to 2.8.0, including the seam hairline.

### 2.8.0

**Framed tessellate clip** · 2026-12-08

Clips fitted tessellations to the layer frame and accepts compass N.

Framed tessellate layers clip to their layer frame via an SVG `clipPath`, so
the lattice fills the frame without spilling past it. Compass `N` is accepted
under tessellate as rotation 0. Unframed tessellate and other layouts stay
byte-identical to 2.7.0, including the seam hairline.

### 2.7.0

**Tessellate seam hairline** · 2026-12-08

Covers anti-aliasing seams between tiles that have no stroke.

Stroke-less tessellate tiles get a same-colour 0.5px hairline stroke (no
stroke-fit shrink) so neighbouring fills cover the anti-aliased shared edge.
User strokes and non-tessellate layouts stay byte-identical to 2.6.0.

### 2.6.0

**Stable layouts with jitter** · 2026-11-28

Keeps grid and tessellate cell indices stable while allowing seeded offsets.

Optional `layout.jitter` (0..1) on grid and tessellate. Triangle N keeps a
stable cell across frames; at jitter 0 the centres match 2.5.0. A positive
value blends toward a seeded random point. Lab's default layout stays
`random`.

### 2.5.0

**Seeded fields** · 2026-11-28

Varies size, rotation, lightness, and density across the canvas.

Optional `designs.fields` drive size, rotation, fill lightness (OKLCH L
offset), and density (keep probability) from noise, radial, linear, or wave
evaluators. Locked traits from a base scene still win. See
[Fields](/docs/lab/fields).

### 2.4.0

**Placement sample points** · 2026-11-28

Checks triangle centers, vertices, or both for pixel-conditional placement.

`placement.sample` can check the centroid, the vertices, or all of those.
Contain-fit letterbox samples read as transparent. See
[Placement](/docs/lab/placement).

### 2.3.0

**Tone and PNG limits** · 2026-11-28

Changes lightness where a pixel condition matches and caps decoded PNGs at 512 KiB.

Optional `designs.tone` shifts fill or stroke lightness when a pixel condition
matches. Decoded PNG payloads cap at 512 KiB. See [Tone](/docs/lab/tone).

### 2.2.0

**Trait lock from a base scene** · 2026-11-22

Keeps selected triangle traits from an earlier scene.

`recipe.base` locks position, size, rotation, fill, stroke, or line from an
inline scene (or a stored roll id at the API/MCP boundary). Rolls store
`scene_json` so threads and re-rolls can chain.

### 2.1.0

**Pixel-conditional placement** · 2026-11-14

Skips or retries triangle placement based on pixels in a layer image.

Optional `designs.placement` skips or retries triangles when a pixel condition
matches (needs a layer image). `skip` drops the item; `retry` redraws positions
up to `maxAttempts`.

### 2.0.0

**Match-stroke for color ranges** · 2026-11-13

Fills each triangle with the color sampled for its range-based stroke.

Fill `match-stroke` copies a `range` stroke sample onto every triangle so
interpolated outlines get a solid interior. Discrete strokes still honor the
palette list.

### 1.7.0

**OKLCH color ranges** · 2026-11-13

Samples fill and stroke colors between two endpoints.

Per-triangle fill and stroke can use `{ basis: "range", from, to }` on the
existing color streams.

### 1.6.0

**Line width ranges** · 2026-11-13

Gives each triangle a seeded line width within a range.

Per-triangle stroke width `{ min, max }` draws from `seed:layerN:line`.

### 1.5.0

**Tessellate layout** · 2026-11-10

Tiles the canvas with triangles that share edges.

Edge-sharing triangle mesh layout (`columns`). Size is ignored; shared edges
line up for grout / plotter work.

### 1.4.0

**Pixel fill and stroke** · 2026-11-10

Samples an embedded PNG to color triangle fills and outlines.

Sample an embedded PNG for fill or stroke (`cover` / `contain` / `fill`). See
[Images and pixel fill](/docs/lab/images).

### 1.3.0

**Per-layer layout frames** · 2026-11-07

Positions and sizes each layer inside its own rectangle.

Optional `layers[].frame` places a layer in a sub-rectangle of the canvas
(percent or pixel).

### 1.2.0

**Multi-layer recipes** · 2026-11-07

Composites up to eight layers with per-layer opacity and blend.

One to eight layers with optional opacity and blend. Item budget is the sum
across layers.

### 1.1.0

**Match-stroke fill** · 2026-11-07

Lets a triangle use its outline color as its fill.

Fill can copy the stroke color (`match-stroke`). Exact engine pinning for
revisions and rolls lands with this line of work.

### 1.0.0

**First frozen engine** · 2026-11-07

Draws seeded triangle layouts from recipe JSON.

Initial headless generator: recipe JSON in, scene JSON and SVG/PNG out, with
seeded streams per design.

## Related

- [Tech stack](/docs/tech-stack) — how production promotions work.
- [Engine pins](/docs/lab/engines) — why old rolls stay frozen.
- [Glossary](/docs/glossary) — recipe, roll, seed, revision, and the six kinds
  of version.
- [Recipes](/docs/recipes) — every schema field and its engine gate.
