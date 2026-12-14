# Presets

A **preset** is a ready-made recipe to start from. Open one in [Lab](/lab),
change the seed, and edit the layers. Presets are starting points, not locked
templates. A blank Lab canvas defaults to **1080×1920 (9:16 iPhone portrait)**;
presets keep their own canvas size.

Choose **From a preset** on the Lab start screen or **Presets** in the editor
to open the gallery. **Featured** shows a small set of starting points. Browse
by category or search across every preset by title, fixture name, or
description. **More** includes presets outside the curated categories.

Thumbnails draw with a fixed seed and the latest engine, which Lab also uses
when opening a preset. The editor starts with a fresh seed. A preset without
a thumbnail is still available to open.

The names below are the files in
`packages/triangle-core/fixtures/recipes/v1/`; MCP `list_presets` returns the
same list. The version in parentheses is the **oldest** pin that accepts the
preset. Newer pins also roll it, and may draw it differently. If the **Engine**
dropdown is older than the version shown, the preset fails validation — move the
pin forward or pick a simpler preset.

## Fields and grids

- **iphone-portrait** — a 1080×1920 (9:16) random field sized for an iPhone frame
  or IG Story; the same canvas new work starts from.
- **green-field** — a dense green field with a few coral triangles; the simplest
  random field.
- **grid-minimal** — a small, tidy two-color grid with four fixed directions.
- **grid-jitter** — an 8×8 grid whose cells keep their indices but drift on a
  seeded jitter (2.6.0, layout `jitter`).
- **layered-stroke** — a filled field under a translucent stroke-only haze for
  depth (1.2.0, layer opacity).
- **offset-grids** — two oversized grids that sit slightly off-register and
  bleed past the canvas (1.3.0, layout frames).
- **undersized-centered-grid** — a grid inset 20% from every canvas edge, with a
  wide border (1.3.0, layout frames).
- **multiply-over-light** — a light ground with red overlaps that darken like
  ink (1.2.0, `multiply` blend).
- **screen-over-dark** — a dark ground with cyan and gold overlaps that glow
  (1.2.0, `screen` blend).

## Seeded fields

Fields sample one scalar per triangle at its normalized canvas position and use
it to modulate size, rotation, fill lightness, or density (engine 2.5.0).

- **fields-flow-gradient** — a coherent flow piece with all four field types and
  targets: noise sizes, a wave turn, a linear lightness ramp, and a radial
  density falloff (2.5.0).
- **fields-noise-size** — fractal noise clouds drive triangle size across a grid
  (2.5.0, noise → size).
- **fields-radial-rotation** — triangles turn by their distance from the centre,
  making rings of rotation (2.5.0, radial → rotation).
- **fields-linear-colour** — a downward ramp from dark to light fill, with no hue
  shift (2.5.0, linear → colour).
- **fields-wave-density** — a wave keeps triangles in vertical bands and thins
  them between (2.5.0, wave → density).

## Color and stroke

- **color-range** — a grid whose fills sweep the OKLCH arc from magenta to
  orange (1.7.0, `range` fill).
- **color-range-stroke** — bright cyan-to-gold outlines around dark triangles
  (1.7.0, `range` stroke).
- **color-range-lightness** — a black-to-white lightness ramp with no hue shift
  (1.7.0, achromatic `range`).
- **cyan-outlines** — a dense outline field where only the cyan outlines get a
  matching cyan fill (1.1.0, `match-stroke`).
- **match-stroke-defined** — every fill matches the outline's defined color
  (1.1.0, `match-stroke`).
- **match-stroke-palette-random** — fill and stroke agree on a random palette
  color (1.1.0, `match-stroke`).
- **match-stroke-range** — a range stroke is copied into the fill, so no
  triangle is left with an empty interior (2.0.0).
- **stroke-width-range** — outline weight varies per triangle from 0.5% to 2% of
  the canvas width (1.6.0, `line` range).
- **paint-stack** — two fills and two strokes stacked on each triangle, with a
  hidden paint that is not drawn (2.11.0, `fills` / `strokes`).
- **design-stack** — stacked layout, size, palette, and rotate variants with
  hidden entries ready to toggle (2.12.0); topmost visible wins.
- **weighted-palette** — dominant cool ground with rare warm accents via
  `{ color, weight }` palette entries (2.13.0); no hex repetition.

## Tiling

- **tessellate-palette-loop** — an ordered diagonal march of four palette colors
  across a triangular tiling (1.5.0).
- **tessellate-palette-random** — a gap-free triangular tiling with a random
  warm or cool tile color (1.5.0).
- **tessellate-grout** — a full-bleed tiling with dark outlines that read as
  grout lines (1.5.0).
- **tessellate-framed** — a 14-column tessellation inside a 15/30/70/40% frame on
  a portrait canvas; engine 2.8.0 clips tiles to that frame
- **tessellate-angle-0** — explicit `layout.angle` 0 on an unframed lattice
  (2.9.0; matches omitted-angle output)
- **tessellate-angle-ne** — framed lattice rotated NE / 45° about the frame
  centre (2.9.0)
- **tessellate-angle-17** — framed lattice at an arbitrary 17° (2.9.0)
- **tessellate-jitter** — an edge-sharing tessellation whose mesh cells keep
  their indices but drift on a small seeded jitter (2.6.0, layout `jitter`).
- **plot-tessellate** — a one-ink tessellation with line width 0, built for
  plotter / print-separation SVG export (`--plot`).

## Images and pixels

- **poster-mosaic-grid** — an even grid mosaic sampled from a poster; swap the
  embedded image for your own (1.4.0, pixel fill).
- **poster-mosaic-random** — a looser, scattered mosaic from an image (1.4.0,
  pixel fill).
- **placement-skip-quadrant** — a grid mosaic that skips one region of the image
  (2.1.0, placement `skip`).
- **placement-retry-subject** — scatter that retries off the background and lands
  on the subject (2.1.0, placement `retry`).
- **placement-sample-vertices** — a mosaic that keeps the whole triangle inside
  the subject, not just its centre (2.4.0, `sample: "vertices"`).
- **tone-darken-quadrant** — a grid mosaic that darkens its fill over one region
  of the image (2.3.0, tone).

## Related

- [Recipes](/docs/recipes) — the full recipe field reference.
- [Lab](/docs/lab) — open a preset, change the seed, and save a roll.
- [Images and pixel fill](/docs/lab/images) — attach your own PNG.
- [Placement](/docs/lab/placement) — what the image-aware presets do.
- [Tone](/docs/lab/tone) — conditional lightness on fill or stroke.
