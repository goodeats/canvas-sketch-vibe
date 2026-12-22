# Recipes

A **recipe** is JSON that describes a triangle piece: a canvas plus one to eight
layers of design rules and ranges. Every **roll** re-randomizes positions, sizes,
colors, and rotations inside those ranges. A roll's **seed** reproduces it
exactly with the same **pinned engine**.

This page is the full reference for recipe JSON, `schemaVersion` 1. For a
starting point, open a [preset](/docs/presets) in [Lab](/lab), or read the
[Glossary](/docs/glossary) for the short definitions.

## The shape of a recipe

```json
{
  "schemaVersion": 1,
  "name": "green-field",
  "canvas": { "width": 1080, "height": 1080, "background": "#2e7d32" },
  "layers": [
    {
      "designs": {
        "layout": { "style": "random", "count": 2500 },
        "size": { "min": 1.5, "max": 5, "format": "percent", "basis": "canvas-width" },
        "palette": ["#2e7d32", "#2e7d32", "#2e7d32", "#e9877f"],
        "fill": { "basis": "palette-random" },
        "stroke": { "basis": "defined", "color": "#ffffff" },
        "line": { "width": 5, "format": "percent", "basis": "size" },
        "rotate": { "basis": "random" }
      }
    }
  ]
}
```

Only `schemaVersion`, `canvas`, and `layers` are required. Unknown keys are
rejected, so a typo fails validation instead of being ignored.

## Field reference

| Field | Options | Notes |
| ----- | ------- | ----- |
| `schemaVersion` | `1` | Required. The recipe shape, not the engine version. New fields are added without bumping it. |
| `name` | string | Optional for a one-off roll. A stored recipe needs one so it can be found again. |
| `canvas` | `width`, `height` in px; `background` as `#rrggbb` | Required. The canvas is the default clipping boundary; framed tessellate on engine 2.8.0+ also clips to the layer frame. |
| `layers` | 1–8, each self-contained (no inheritance) | Optional per layer: `name`, `opacity` (0–1, default 1), `blend` (`normal`, `multiply`, `screen`, default `normal`), `frame`, and `region`. Layers paint bottom to top. Streams are `seed:layerN:*` by **index**, so appending a layer never reshuffles earlier ones; reordering layers does. Engine 1.2.0 and later cap the sum of drawn polygons across layers at 200,000. A singular fill and stroke is one polygon per triangle. On engine 2.11.0 each visible paint in `fills` or `strokes` adds a polygon, and Lab's 20,000-item inline-SVG threshold uses the same count; above it Lab previews a server PNG up to the 200,000 budget. Pinned 1.0.0 / 1.1.0 revisions still load, roll, and resize their historically valid grids (up to 1000×1000). |
| `frame` | `{ x, y, width, height, format }` | Optional, engine 1.3.0. The layout rectangle. `format` is `percent` (default, of canvas width/height) or `pixel`. Defaults: `x`/`y` 0, `width`/`height` 100. Negative and oversized values are allowed; a frame entirely off-canvas is valid and draws nothing visible. Only the outer canvas clips for most layouts; framed tessellate on engine 2.8.0+ also clips to the frame. Size and line percent bases still use the canvas. |
| `region` | Optional layer clip, engine 2.17.0+ | Applies to every layout in SVG and PNG after placement. It intersects any frame clip and leaves item counts and random draws unchanged. Use canvas percentages (0–100) from the top left. Add `"invert":true` to keep the outside. See examples below. |
| `layout` | `{ style: "random", count }`, `{ style: "grid", rows, columns, jitter? }`, `{ style: "tessellate", columns, jitter?, angle? }`, or `{ style: "sierpinski", depth? }` | `grid` outer points lie on the frame edges; `random` fills the frame. Omitted `frame` is the full canvas. `tessellate` (engine 1.5.0) is an edge-sharing tessellation of alternating up/down equilateral triangles and needs 2–1000 `columns`. It fixes side and rotation: `size` is ignored and `rotate` must be omitted or `{ basis: "defined", value: 0 }` (compass `N` equals 0). Engine **2.9.0** optional `angle` (degrees or compass, N=0) rotates the whole lattice about the frame centre. Engine **2.8.0** clips framed tessellate to the layer frame. With stroke `none` it is gap-free; a stroke shrinks each tile (stroke-fit) and leaves grout. Start from a `tessellate-*` preset. `sierpinski` (engine **2.15.0**) is a classic gasket: one equilateral root fitted to the frame, depth-first cells (top, bottom-left, bottom-right), item count `3^depth` (default depth 4; depth above 11 exceeds the 200k budget). It also fixes side and rotation. Pins before 2.15.0 reject it. Start from `sierpinski-depth-0`, `sierpinski-depth-3`, or `sierpinski-palette-loop`. Grid and tessellation give triangle N a **stable cell index**: it keeps that cell across frames and, at jitter 0, across seeds. Engine **2.6.0** adds optional `jitter` (0..1, omitted = 0): 0 is exact cell placement; a positive value blends the cell centre toward a seeded random point in the frame, drawn from `seed:layerN:position` only when jitter is above 0. Only position changes; N, colours, size, rotation, and fields stay the same. Pins before 2.6.0 reject `jitter`. Start from `grid-jitter` or `tessellate-jitter`. |
| `size` | `min`, `max`; `format` `percent` (default) or `pixel`; `basis` `canvas-width` (default) or `canvas-height` | Side length of the triangle, sampled between `min` and `max`. Still required and validated under `tessellate` and `sierpinski`, but ignored there. |
| `palette` | list of `#rrggbb` or `{ color, weight }` | Colors for the `palette-*` bases. Plain hex counts as weight 1. `{ color, weight }` (positive finite weight, engine **2.13.0**) lets `palette-random` favour ground colours without repeating hex; `palette-selected` / `palette-loop*` use color order and ignore weights. Pins before 2.13.0 reject object entries. Repeating a hex remains a valid equal-weight shorthand. |
| `fill`, `stroke` | `basis`: `none`, `defined` (+ `color`), `random`, `palette-selected` (first color), `palette-random`, `palette-loop`, `palette-loop-reverse`, `pixel`, `range` (+ `from`, `to`); fill also `match-stroke` (+ `colors`) | `stroke` defaults to `none`. `match-stroke` fills with the sampled outline when that hex is in `colors`, else draws no fill. A `range` stroke is copied onto the fill for every triangle on engine 2.0.0; engine 1.7.0 applied `colors` to the interpolated hexes and left the interiors empty. `pixel` samples the layer `image` at the triangle centre (nearest pixel, edge clamp; `contain` outside and alpha below 128 are none). `range` (engine 1.7.0) draws one `t` uniform on [0, 1) from `seed:layerN:fill` or `seed:layerN:stroke` only when that side uses it, and mixes `from`→`to` in OKLCH (short-way hue; chroma below `1e-4` uses the other endpoint's hue). `t=0` is `from`, `t=1` is `to`; equal endpoints stay that color. Engines 1.0.0–1.6.0 reject `range`. |
| `fills`, `strokes` | Arrays of the same bases as `fill` and `stroke` (1–8). Each paint may set `opacity` (0–1, default 1), `hidden`, `id`, and `label` (2.12.0). A stroke paint may also set `line`. | Optional, engine **2.11.0**. Index 0 is the bottom paint. Visible fills draw first, then visible strokes, each as its own polygon on one triangle inset by the widest visible stroke. `hidden: true` and `basis: "none"` are skipped and do not draw a random number. A list replaces that side, so set `fill` or `stroke` to `{basis:"none"}`. Omit every `id` to key streams by array index (`seed:layerN:fill:0`); set `id` on every paint (unique, `[A-Za-z0-9_-]`, 1–64) so a reorder keeps each stream. A one-element list is not the singular slot. `match-stroke` copies the topmost visible stroke only, including a pixel miss. `tone` shifts every paint of each targeted role after placement. A colour `field` applies one lightness offset, sampled once, to every fill. `base.lock` of `fill` applies only when `fills` is absent; `stroke` and `line` apply only when `strokes` is absent. Pins before 2.11.0 reject the fields. Start from `paint-stack`. |
| `layouts`, `sizes`, `palettes`, `rotates`, `lines`, `tones`, `placements`, `images` | Arrays (1–8) of the same shapes as the singular fields; each entry may set `id`, `label`, and `hidden`. `palettes` entries use `{ colors: (#rrggbb \| { color, weight })[] }` (weights need engine **2.13.0**). | Optional, engine **2.12.0**. Index 0 is the bottom of the stack (same as paints). The **topmost visible** entry wins and replaces that singular field for generation; hidden entries stay stored for toggling and import/duplicate and do not change RNG streams or output. When every entry is hidden the singular field is used (`layout` / `size` / `palette` stay required as that fallback). Paint lists keep bottom-to-top stacking. `fields` stays a multi-target list, not variants. Pins before 2.12.0 reject these lists. Start from `design-stack`. |
| `image` | `{ source: { type: "data-uri", uri }, fit }` | Optional. Required when fill, stroke, or a paint in `fills` / `strokes` is `pixel`, and when `placement` or `tone` is set. `uri` is a PNG `data:image/png;base64,…` of at most 1024×1024 px, non-interlaced. Engine 2.3.0 and later cap it at 512 KiB **decoded**; older pins cap base64 character length at 524288. `fit` is `cover` (default), `contain`, or `fill`, mapped over the full canvas. A missing or undecodable image is a hard error. |
| `placement` | `{ when, action, maxAttempts?, sample? }` | Optional, engine **2.1.0**. Samples `image` and acts on a triangle whose sampled points match. `when.match` is `{ type: "color", color, tolerance }` (OKLab ΔE ≤ tolerance, 0..1) or `{ type: "channel", channel, min, max }`. Channels: `luminance`, `hsl-h`, `hsl-s`, `hsl-l`, `oklch-l`, `oklch-c`, `oklch-h`. Hue wraps when min > max (330..30). `when.alpha` is `{ min, max }` in 0..255; omitted alpha skips the match below alpha 128. `when.invert` defaults to false and flips the rule. `action: "skip"` drops a match. `action: "retry"` (random layout only) draws a new centre from `seed:layerN:placement` up to `maxAttempts` (default 4, range 1..16), then drops the triangle. Engine 2.4.0 adds `sample`: `centroid` (default), `vertices` (three corners), or `all` (centre plus corners); a triangle matches when any sampled point matches. Before 2.4.0, a point outside a `contain` image never matches; from 2.4.0 it is transparent. Start from `placement-skip-quadrant`, `placement-retry-subject`, or `placement-sample-vertices`. |
| `tone` | `{ when, targets?, mode?, amount }` | Optional, engine **2.3.0**. After colors resolve (and after `placement`), samples `image` at the triangle centre with the same condition grammar as `placement`. On a match, shifts OKLCH lightness on each targeted non-null color. `targets` defaults to `["fill"]`; also `stroke`, or both. `mode` `shift` (default) does `L' = clamp(L + amount, 0, 1)`; `proportional` does `L' = clamp(L + amount·Lp, 0, 1)` where `Lp` is the sampled pixel's lightness. `amount` is finite, non-zero, and −1..1. Chroma and hue are kept; null colors stay null. No random draw. `match-stroke` binds against the untoned stroke, then tone applies. Engines before 2.3.0 reject the field. Start from `tone-darken-quadrant`. |
| `fields` | non-empty array (max 8) of `{ type, target, range, ... }` | Optional, engine **2.5.0**. `type` is `noise`, `radial`, `linear`, or `wave`; `target` is `size`, `rotation`, `colour`, or `density`; `range` is `{ min, max }`. Samples one scalar per triangle at its normalized centre (`x`, `y` in 0..1, top-left origin), using the full canvas (`x / canvas.width`, `y / canvas.height`), not canvas pixels or the layer frame. `noise` adds `scale` (positive, ≤ 1000) and `octaves` (1..8). `radial` adds `centre`. `linear` and `wave` add `angle` in degrees clockwise from up; `wave` also takes `frequency` and `phase`. Engine 2.14.0 adds optional `easing: "smootherstep"` for slower changes near the minimum and maximum values. Targets must be unique per layer. One salt per field comes from `seed:layerN:field` (only when fields exist); noise uses it, then a density field draws one per slot from the same stream. `size` sets the side in `size` units, clamped to `size.min`/`size.max`, then converted by `format`/`basis` (stroke-fit still applies). `rotation` sets the absolute angle in degrees and replaces the rotate draw (no `seed:layerN:rotate` draw). `colour` adds an OKLCH lightness offset in `tone.amount` units to the fill through tone's 2.3.0 shift mapping; null fills stay null and a matching `tone` applies on top. `density` is a keep probability clamped to [0, 1], culled after placement with one draw per slot from `seed:layerN:field`. Locked traits from `base` (`base.lock`, PAT-134) always win: locked `size`, `rotation`, or `fill` overrides its field, and a locked `position` is never density-culled. Tessellate ignores size and rotation fields but applies colour and density. Pins before 2.5.0 reject fields. Start from `fields-flow-gradient` (all four types and targets) or the focused `fields-noise-size`, `fields-radial-rotation`, `fields-linear-colour`, and `fields-wave-density` presets. Lab has no field controls yet; edit the recipe through MCP. |
| `base` | `{ scene, lock, ids? }` or hosted `{ rollId, lock, ids? }` | Optional, engine **2.2.0**. Starts generate from a previous resolved scene and copies the locked traits: `position`, `size`, `rotation`, `fill`, `stroke`, `line`. Match by stable item `id` / `L${layer}:I${index}` slot, never array position alone. A locked trait skips its random draw; unlocked traits generate as usual. Items beyond the new count are dropped and slots beyond the base generate fresh. Optional `ids` locks only those base item ids. Rolls saved before 2.2.0 have no stored scene, and older pins reject `base`. |
| `line` | `width` (a number, or `{ min, max }`); `format` `pixel` (default) or `percent`; `basis` `size` (default), `canvas-width`, `canvas-height` | Stroke width; triangles shrink so outlines fit. `{ min, max }` (engine 1.6.0) samples each triangle on [min, max) from `seed:layerN:line` without moving any other draw. `min` and `max` are finite, `min >= 0`, `max >= min`; `min === max` matches a fixed width. Percent of `size` uses that triangle's sampled side. A fixed number draws nothing from the line stream. Engines 1.0.0–1.5.0 reject a range. Start from `stroke-width-range`. |
| `rotate` | `defined` (+ `value`), `random` (`min` = 0, `max` = 360), `values-random`, `values-loop`, `values-loop-reverse` (+ `values`) | Degrees clockwise from pointing up (the apex), or a compass point: `N`, `NE`, `E`, `SE`, `S`, `SW`, `W`, `NW`. Equilateral triangles have 3-fold symmetry, so only rotation mod 120° is visible and the largest apparent tilt is 30° (NE looks like an inverted triangle tilted ~15°). For an obvious tilt use 15°, 30°, or 90°; pair rotation with a non-symmetric cue for a readable direction. |
| `template` | `{ "shape": "triangle" }` (default) | The triangle shape. Only `triangle` today. |

## Layer regions

Put one of these objects in `layers[].region`. Use `validate_recipe` to check the bounds before rolling.

- `{"shape":"inset","margin":5}` leaves 5% on each edge. Margin must be below 50.
- `{"shape":"circle","x":50,"y":50,"radius":40}` uses the shorter canvas side for its radius.
- `{"shape":"ellipse","x":50,"y":50,"rx":40,"ry":25}` uses width for rx and height for ry. All radii must be positive.
- `{"shape":"polygon","points":[[50,0],[100,100],[0,100]]}` makes a triangle. Supply 3–256 pairs in outline order.
- `{"shape":"band","axis":"y","start":20,"end":40,"invert":true}` cuts out a horizontal strip. Use x for vertical. Start must be below end.

## Layers and streams

Each layer is independent: it does not inherit designs from the layer below.
That keeps edits local — changing the top layer never moves the base.

Random draws are keyed by layer index, so `seed:layer0:fill` and
`seed:layer1:fill` are different streams. Appending a layer leaves earlier
layers alone; reordering layers swaps their streams and changes the piece.

A two-layer example: a filled field under a translucent stroke-only haze.

```json
{
  "schemaVersion": 1,
  "name": "layered-stroke",
  "canvas": { "width": 1080, "height": 1080, "background": "#e85d4c" },
  "layers": [
    {
      "name": "fill",
      "designs": {
        "layout": { "style": "random", "count": 420 },
        "size": { "min": 3, "max": 9 },
        "palette": ["#e85d4c", "#1b2a4a", "#f4a261", "#2a9d8f"],
        "fill": { "basis": "palette-random" }
      }
    },
    {
      "name": "stroke",
      "opacity": 0.6,
      "blend": "normal",
      "designs": {
        "layout": { "style": "random", "count": 380 },
        "size": { "min": 4, "max": 11 },
        "palette": ["#ffffff", "#1b2a4a"],
        "fill": { "basis": "none" },
        "stroke": { "basis": "palette-random" },
        "line": { "width": 8, "format": "percent", "basis": "size" }
      }
    }
  ]
}
```

## Pins and portable JSON

Recipe JSON is portable: `schemaVersion`, canvas, layers. It does **not** include
`engineVersion`. The pin is store metadata on the revision and on each roll.

- Rolling a stored recipe by name uses that revision's pin, even after the app's
  engine has moved on.
- Exporting a recipe and saving it on another host pins **that** host's current
  engine.
- **Upgrade** copies a revision or roll onto a newer pin. The original is never
  changed, and an upgraded roll keeps the source seed.
- A revision whose pin cannot be inferred is `unresolved` and will not generate
  until it is upgraded.

The same recipe, seed, and pinned engine always draw the same piece. See
[Engine pins](/docs/lab/engines) for why old rolls stay frozen.

## Validate and fix

Unknown keys fail validation. Over MCP, `validate_recipe` returns
`{ ok, schemaVersion, name, warnings }`; warnings flag footguns the schema
allows, such as a `contain` image that letterboxes under `placement`, or a
`placement` retry with no `maxAttempts`.

`fields`, `placement`, and `tone` are newer than the oldest pins. If a recipe
uses one, choose a pin that supports it or the preview and **Save roll** stay
disabled.

## Related

- [Presets](/docs/presets) — ready-made recipes to start from.
- [MCP server](/docs/mcp) — validate, roll, save, and list from an agent.
- [Engine pins](/docs/lab/engines) — what a pin freezes and when to upgrade.
- [Glossary](/docs/glossary) — the same fields in one line each.
