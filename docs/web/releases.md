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
engine **2.10.0** pixel-conditional placement, `triangle sequence` for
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
**2.10.0**. See [Engine pins](/docs/lab/engines) for why pins matter.

Newest first. Filenames in the repo use kebab SemVer (`v2-6-0.ts`).

### 2.10.0 — Per-layer rotate transform

Optional `layers[].transform.rotate` (degrees or compass, N=0) rotates any
layout about the layer frame centre. Filling layouts generate over the rotated
frame AABB and clip to the frame. Layer rotate adds to tessellate `layout.angle`;
per-item `designs.rotate` is local in the rotated frame. Omitted / 0 / N stays
byte-identical to 2.9.0.

### 2.9.0 — Rotatable tessellate lattice

Optional `layout.angle` on tessellate (degrees or compass, N=0) rotates the
whole lattice about the layer frame centre so tiles stay edge-to-edge. Tiles
generate over the rotated frame AABB; framed layers keep the 2.8.0 `clipPath`.
Omitted / 0 / N angle stays byte-identical to 2.8.0, including the seam hairline.

### 2.8.0 — Framed tessellate clip

Framed tessellate layers clip to their layer frame via an SVG `clipPath`, so
the lattice fills the frame without spilling past it. Compass `N` is accepted
under tessellate as rotation 0. Unframed tessellate and other layouts stay
byte-identical to 2.7.0, including the seam hairline.

### 2.7.0 — Tessellate seam hairline

Stroke-less tessellate tiles get a same-colour 0.5px hairline stroke (no
stroke-fit shrink) so neighbouring fills cover the anti-aliased shared edge.
User strokes and non-tessellate layouts stay byte-identical to 2.6.0.

### 2.6.0 — Stable layouts with jitter

Optional `layout.jitter` (0..1) on grid and tessellate. Triangle N keeps a
stable cell across frames; at jitter 0 the centres match 2.5.0. A positive
value blends toward a seeded random point. Lab's default layout stays
`random`.

### 2.5.0 — Seeded fields

Optional `designs.fields` drive size, rotation, fill lightness (OKLCH L
offset), and density (keep probability) from noise, radial, linear, or wave
evaluators. Locked traits from a base scene still win. See
[Fields](/docs/lab/fields).

### 2.4.0 — Placement sample points

`placement.sample` can check the centroid, the vertices, or all of those.
Contain-fit letterbox samples read as transparent. See
[Placement](/docs/lab/placement).

### 2.3.0 — Tone and tighter PNG limits

Optional `designs.tone` shifts fill or stroke lightness when a pixel condition
matches. Decoded PNG payloads cap at 512 KiB. See [Tone](/docs/lab/tone).

### 2.2.0 — Trait lock from a base scene

`recipe.base` locks position, size, rotation, fill, stroke, or line from an
inline scene (or a stored roll id at the API/MCP boundary). Rolls store
`scene_json` so threads and re-rolls can chain.

### 2.1.0 — Pixel-conditional placement

Optional `designs.placement` skips or retries triangles when a pixel condition
matches (needs a layer image). `skip` drops the item; `retry` redraws positions
up to `maxAttempts`.

### 2.0.0 — Match-stroke fills range strokes

Fill `match-stroke` copies a `range` stroke sample onto every triangle so
interpolated outlines get a solid interior. Discrete strokes still honor the
palette list.

### 1.7.0 — OKLCH color ranges

Per-triangle fill and stroke can use `{ basis: "range", from, to }` on the
existing color streams.

### 1.6.0 — Line width ranges

Per-triangle stroke width `{ min, max }` draws from `seed:layerN:line`.

### 1.5.0 — Tessellate layout

Edge-sharing triangle mesh layout (`columns`). Size is ignored; shared edges
line up for grout / plotter work.

### 1.4.0 — Pixel fill and stroke from a PNG

Sample an embedded PNG for fill or stroke (`cover` / `contain` / `fill`). See
[Images and pixel fill](/docs/lab/images).

### 1.3.0 — Per-layer layout frames

Optional `layers[].frame` places a layer in a sub-rectangle of the canvas
(percent or pixel).

### 1.2.0 — Multi-layer recipes

One to eight layers with optional opacity and blend. Item budget is the sum
across layers.

### 1.1.0 — Match-stroke fill

Fill can copy the stroke color (`match-stroke`). Exact engine pinning for
revisions and rolls lands with this line of work.

### 1.0.0 — First frozen engine

Initial headless generator: recipe JSON in, scene JSON and SVG/PNG out, with
seeded streams per design.

## Related

- [Tech stack](/docs/tech-stack) — how production promotions work.
- [Engine pins](/docs/lab/engines) — why old rolls stay frozen.
- [Glossary](/docs/glossary) — recipe, roll, seed, revision, and the six kinds
  of version.
- [Recipes](/docs/recipes) — every schema field and its engine gate.
