# Placement

Placement uses an image to decide where triangles land. Attach a PNG under
**Image**, then open **Placement** and enable it or add a stack entry.

## Choose pixels to avoid

- Choose **Channel** to set minimum and maximum values. Hue wraps through zero,
  so 330 to 30 selects reds.
- Choose **Color** to pick a color and set how close a pixel must be to match.
  A larger tolerance includes more colors.
- Use **Filter by alpha** to limit either match to an opacity range from
  0 (transparent) to 255 (opaque). Choose **Alpha only** to ignore color.
- Turn on **Invert condition** to keep triangles on matching pixels.

## Choose what happens on a match

**Skip** drops the triangle. With a random layout, **Retry** draws a new
position. Set **Max attempts** from 1 to 16. The default is 4.

Placement requires engine **2.1.0** or later. From **2.4.0**, **Sample** can
test the centroid, the vertices, or all four points. A match at any sampled
point triggers the action. With **Contain**, points outside the image count
as transparent from **2.4.0** onward.

Use **Remove placement** to clear the rule and keep the image.

## Related

- [Images and pixel fill](/docs/lab/images)
- [Tone](/docs/lab/tone)
- [Glossary](/docs/glossary)
