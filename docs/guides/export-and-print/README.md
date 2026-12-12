# Export and print

A saved roll keeps its recipe, seed, and **pinned engine**. That means you can
download it today at web size, then come back later and render the same piece at
print size. This guide covers both sizes from the hosted app, with the CLI as an
alternate.

Start from a roll you already starred. If you do not have one yet, finish [Make
your first image in Lab](/guides/first-image) first.

## 1080 px for the web

1080 × 1080 is the size the app stores for a saved roll, and it is enough for
Instagram, a phone wallpaper, or a quick share.

1. Open [Rolls](/rolls) and choose your roll.
2. Choose **Download PNG**.
3. The file downloads at the roll's stored width, normally 1080 px.

On a phone, **Download PNG** and **Download SVG** sit under **More actions** on
the roll page.

- **PNG** is the quick share and the exact stored image.
- **SVG** is vector: it stays sharp at any size and is the better file if you
  want to place the piece in a layout.

## Print size

Print wants many more pixels than a screen. A 4000 px wide PNG covers a 13-inch
print at roughly 300 dpi, and it gives you room to crop.

1. Open the same roll.
2. Choose **Custom width…** (under **More actions** on a phone).
3. Enter `4000` and download the PNG.

The app re-renders from the roll's seed and recipe with its pinned engine, so the
composition does not change. It is not an upscale of the 1080 px file; the
triangles are drawn again at the larger size.

Pick a width once and keep it for a series. A consistent long edge makes a set
of prints feel deliberate.

## Alternate: export from the CLI

The CLI writes the same files from the local library. The first command shows
your starred rolls; copy the id you want.

```bash
npm run triangle -- rolls --starred
npm run triangle -- export-roll <rollId> -o out
npm run triangle -- export-roll <rollId> -w 4000 -o out
npm run triangle -- export-roll <rollId> --size 18x24 -o out
npm run triangle -- export-roll <rollId> --size 8.5x11 --orientation landscape -o out
npm run triangle -- export-roll <rollId> --size 210x297 --units mm -o out
```

- With no `-w`, `export-roll` writes the stored PNG (same `exportRoll` path as HTTP and MCP).
- Generic `-w` / `?width=` / MCP `width` share the 64–4096 bounds; paper sizes use `--size` / `size` instead.
- With `-w 4000`, it re-renders at that width using the roll's pinned engine.
- With `--size`, it writes a print PNG and a real-unit SVG. `--size` takes a
  preset (`8x10`, `11x14`, `12x18`, `16x20`, `18x24`, `a4`, `a3`) or custom
  `WxH`; `--units in|mm` and `--orientation portrait|landscape` refine a custom
  size, and `--dpi`, `--bleed`, `--crop-marks` work as in the app.
- Files land in `out/`, named with the recipe, revision, seed, and width.

## If a resize fails

A very old roll may point at an engine version this build no longer keeps. The
app then refuses the new width and says so; **Download PNG** with no width still
returns the stored image. Open the roll's page to see its pin, and see [Engine
pins](/docs/lab/engines) for why old rolls stay frozen.

## Where next

- [Rolls reference](/docs/rolls) — the feed, stars, filters, and export.
- [Make your first image in Lab](/guides/first-image) — if you need a roll.
- [Engine pins](/docs/lab/engines) — why resize uses the roll's own engine.
- [Glossary](/docs/glossary) — recipe, roll, seed, revision, and pin.
