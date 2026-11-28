# Lab

[Lab](/lab) is the signed-in canvas where you make a piece. Open a preset, a
stored recipe, or a saved roll, change the recipe and seed, and watch the
preview. Lab changes nothing in the library until you choose **Save as roll** or
**Re-roll**.

## Open a starting point

The controls panel lists two ways in:

- **Presets** — ready-made recipes such as `green-field` or `grid-minimal`. See
  [Presets](/docs/presets) for what each one is for.
- **Stored recipes** — recipes you or an agent already saved.

From a saved roll, choose **Open in Lab** on the roll page. On a phone it is
under **More actions**. Lab loads that roll's recipe, seed, and pinned engine;
the saved roll stays exactly as it was.

If nothing is open, the preview asks you to pick a preset or a stored recipe.

## Preview, seed, and engine

The preview draws the current recipe with the current seed and engine pin. The
**Engine** dropdown chooses the exact engine version used for the preview and
the next save. A recipe that uses a newer field fails on an older pin; switch
the pin or open the roll that already uses it. See [Engine pins](/docs/lab/engines).

- Type a **seed** to return to an arrangement you know.
- Choose the dice button (**New seed**) for a fresh one.
- **Copy seed** puts the current seed on the clipboard.

The same recipe, seed, and pinned engine always draw the same piece, so a seed
is worth keeping.

## Save and re-roll

- **Save as roll** stores the current recipe, seed, pinned engine, and a
  full-size PNG. The roll appears at the top of [Rolls](/rolls) straight away.
- **Re-roll** makes a new seed and saves a child roll immediately. Open the
  parent roll later to see the whole **thread**.

Re-roll from a saved roll also offers **Use latest engine** when that roll's pin
is older than the app's engine. The original roll is not changed.

## Shape the piece

Each layer has its own controls for layout, size, palette, fill, stroke, and
line. Rotation is a recipe field today; Lab has no control for it yet. Optional
attachments add more:

- [Images and pixel fill](/docs/lab/images) — attach a PNG, choose a fit, and
  sample its pixels.
- [Tone](/docs/lab/tone) — shift fill or stroke lightness where the image
  matches a condition.
- [Placement](/docs/lab/placement) — stub; the recipe field exists, Lab controls
  are still coming.
- [Fields](/docs/lab/fields) — stub; seeded fields are in engine 2.5.0 and Lab
  controls are still coming.

The exact recipe keys and ranges are in the [Recipe reference](/docs/recipes).
Terms are defined in the [Glossary](/docs/glossary).

## Related

- [Rolls](/docs/rolls) — the feed, stars, filters, detail, and export.
- [Getting started](/docs/getting-started) — the first walkthrough.
