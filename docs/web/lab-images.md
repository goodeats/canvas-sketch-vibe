# Images and pixel fill

Lab can attach one photo per layer. The image is embedded in the recipe as a
PNG data URI, not uploaded as a separate file. [Tone](/docs/lab/tone) and a
recipe's `placement` read the same image, and the `pixel` fill and stroke bases
sample its colours.

## Attach a photo

1. Open a layer in the Lab controls.
2. In **Image**, choose **Attach photo** and pick a file.
3. **Replace photo** swaps it; **Remove** clears it and the controls that need
   an image.

Pick HEIC, JPEG, WebP, or PNG (including iPhone Photos library files). The app
converts and resizes to a non-interlaced PNG at most 1024×1024 px and at most
512 KiB decoded before embedding. A recipe that still breaks the image limits
shows an error in the preview. A thumbnail appears after the image attaches.

## Choose a fit

**Image fit** maps the image over the full canvas:

- **cover** (default) fills the canvas and crops the overflow.
- **contain** fits the whole image inside the canvas and leaves letterbox
  space.
- **fill** stretches the image to the canvas, changing its proportions.

The fit also decides what pixel sampling sees outside a `contain` image: those
points are not part of the image.

## Use it as fill or stroke

With an image attached, **Fill** and **Stroke** gain the `pixel` basis. Lab
samples the image at the centre of each triangle:

- Transparent pixels and `contain` letterbox space produce no colour.
- The image is fixed in the recipe, so a saved roll always redraws the same
  way.

For every basis and the exact sampling rules, see `fill` / `stroke` and `image`
in the [Glossary](/docs/glossary).

## Related

- [Tone](/docs/lab/tone) — conditionally shift the sampled colours.
- [Placement](/docs/lab/placement) — stub for restricting where triangles land.
