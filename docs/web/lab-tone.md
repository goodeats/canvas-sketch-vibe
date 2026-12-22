# Tone

**Tone** shifts the lightness of a layer's fill or stroke where an attached
image matches a condition. It is optional per layer and needs engine **2.3.0**
or later.

## Turn it on

1. Attach a PNG under **Image**. The Tone box appears only after a layer has an
   image.
2. Tick **Enable tone**.
3. Pick a **Condition**, the **Targets**, a **Mode**, and drag **Amount**.

With an older engine pin, the Tone box is disabled and says **Tone needs engine
2.3.0 or later. Switch the Engine dropdown above to edit it.** Move the
**Engine** dropdown forward, or leave the recipe on a pin that supports tone.

## Choose what to change

- **Condition** — start with Shadows, Highlights, or Hue range. Edit any
  condition, including imported custom rules, with the same channel, color,
  alpha, and invert fields as [Placement](/docs/lab/placement).
- **Targets** — `fill`, `stroke`, or both. At least one stays on.
- **Mode** — `shift` adds the amount directly to OKLCH lightness.
  `proportional` scales the shift by the sampled pixel's lightness, so darker
  pixels move less.
- **Amount** — from −1 to 1, never 0. Negative darkens; positive lightens.

Tone samples the image at each triangle's centre, after the fill and stroke
colours are chosen. It makes no random choices: the seed does not change and the
same roll redraws identically. A saved roll keeps the tone settings and the
image.

## Where the details live

The exact condition fields, `match-stroke` behaviour, and the engine gate are
under `tone` in the [Glossary](/docs/glossary).

## Related

- [Images and pixel fill](/docs/lab/images) — attach the PNG and choose a fit.
- [Engine pins](/docs/lab/engines) — why tone needs a recent pin.
