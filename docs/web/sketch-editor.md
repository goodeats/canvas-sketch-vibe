# Sketch editor (legacy)

The sketch editor is the older Three.js document editor. A **sketch** is its own
document and lives in the app's `sketches/` folder. It is a different thing from
a [recipe](/docs/recipes): sketches are not rolled, not saved to the Rolls
library, and do not have a pinned engine.

New work happens in [Lab](/lab). The sketch editor is still available for
existing sketches:

- On a phone, open **More → Sketch editor**. On desktop, use **Sketch editor** in the Create group.
- [`/new`](/new) creates a sketch.
- `/sketches/<sketchId>` edits an existing one.

The sketch editor uses the same app shell as Lab. Lab stays a separate route.

## What you're looking at

| Area | What it's for |
| ---- | ------------- |
| **App navigation** | Shared left nav on desktop, bottom tabs plus **More** on a phone. This is how you leave the editor for Rolls, Lab, or Studio. |
| **Preview** | The live sketch. Use the **Focus / Board** toggle at the top. **Focus** shows the selected sketch large with scroll-to-zoom, drag-to-pan, and double-click to fit. **Board** lays every saved sketch on a pan/zoom canvas; drag to pan, scroll to zoom, choose a tile to select it, or hover and use the eye icon to jump into Focus. |
| **Inspector** | Compact design panels for layers, image, layout, size, fill, stroke, line, rotate, and background. Name, description, scene type, and **editor mode** live in the gear metadata popover at the top. On a phone, open **Open inspector** under the preview. |
| **Controls** | The sketch list and the **Workspace** switcher (Sketches, Prompts, Templates). On desktop this is the right panel. On a phone, open **Controls** in the header. |

The panel button at the top shows or hides the app navigation. On a keyboard,
**Ctrl+B** (Windows/Linux) or **⌘B** (Mac) does the same. **Ctrl+.** / **⌘.**
opens or closes Controls.

## Create a sketch

1. Open **Controls** and choose **New Sketch**.
2. A live preview appears immediately with scatter triangles on a 1080×1920
   frame (9:16 iPhone portrait). The **Frame** panel has 9:16, 1:1, 4:5, and
   16:9 chips; choosing one sets width and height.
3. Optionally open the **gear icon** to set **Name**, **Description**, **Editor
   mode** (Form, Script, or JSON), or change the **scene type** preset.
4. Choose **Create Sketch** to save it. This writes a new sketch file.

## Pick and edit a sketch

Open **Controls** and choose a sketch in the list. The preview updates right away, and edits go to
that sketch only.

The gear icon also holds the scene type and editor mode. Changing **Scene
preset** resets the main parameter bundle — palette, fog, drift, default counts —
so switch it before you fine-tune a piece.

## Edit the full JSON

1. Open the **gear icon** and set **Editor mode** to **JSON**.
2. Edit the sketch document in the textarea. It uses the same fields as a
   `sketches/my/<name>.json` file.
3. Invalid JSON or schema errors show inline. Valid edits normalize through the
   same pipeline as loading from disk (defaults merged, layers normalized).
4. Choose **Save Changes** to write it back.

In **JSON** mode the textarea is authoritative: what you type is what saves.
Changing **Scene preset** in the gear popover does not rewrite the JSON until you
switch back to **Form** mode or merge those fields into the file yourself.

## Save your changes

1. Change settings on the right.
2. Choose **Save Changes**.
3. A short success message confirms the write.

Saving is blocked when a layer uses pixel sampling without an image. Choose
**Reset** to reload the last saved version from disk and discard unsaved form
edits. Reset only affects that sketch's editor state.

## Work with layers

Sketches can have multiple **layers**. Shared **Frame** and **Background** colors
apply to the whole sketch. Design settings (layout, palette, size, fill, stroke,
line, rotate) start as **sketch defaults**; each layer can inherit or override
them per group.

1. Open the **Layers** panel at the top of the inspector.
2. Choose **Add layer** to add one that inherits the sketch defaults.
3. Choose a layer name to rename it inline, or use the up/down arrows to change
   draw order.
4. Use the eye icon to show or hide a layer in the preview.
5. On a design panel, use the link/unlink icon in the panel header. **Link**
   (ghost) means the group inherits sketch defaults; edits change the shared
   defaults. **Unlink** (highlighted) means the active layer overrides the group;
   edits change only that layer.
6. Choose **Save Changes** to persist the layers.

**Palette:** reorder swatches with drag-and-drop or the arrows. Loop and random
fill and stroke follow that order among visible colors.

**Size (percent format):** Min and Max also show a slider. Use the Size panel's
gear popover to switch format or basis.

**Stroke and line:** in **Stroke**, choose how outline colors resolve (defined,
palette loop, palette random, and so on). In **Line**, set **Width** — `0` hides
outlines. Width can be pixels or a percent of triangle size or canvas. On dense
sketches, start around 5–15% width before going higher.

## Image layers (poster mosaics)

Some sketch types, such as **Image Triangle Mosaic**, sample colors from a photo
or poster. Each layer can have its own source image.

1. **Save the sketch first.** Uploads require a saved sketch id.
2. Select the layer in **Layers**.
3. Open the **Image** panel below Frame. Upload a PNG, JPEG, WebP, or HEIC
   photo (HEIC is converted first; stored assets stay at most about 3 MB).
4. The thumbnail shows the image size. Pick **Fit** (cover, contain, fill, and
   so on) inline or in the gear popover.
5. In the gear popover, adjust the **layer frame** (X, Y, width, height as % of
   the sketch) to crop where triangles are placed and sampled. Use **Reset to
   full** for 100%×100%.
6. In **Fill** (or **Stroke**), set the basis to **Sampled pixel**. This option
   appears only when the layer has an image.
7. Set **Layout → Style** to **Grid** for a classic mosaic, or keep **Random**
   for scatter.
8. Choose **Save Changes**.

**Hide source in output** (Image panel gear) keeps the flat photo out of the
export; only the triangles show. The preview may still load the image for
sampling.

Try the built-in **example-image-mosaic** from the sketch list, or create a new
**Image Triangle Mosaic** sketch and upload your own photo after the first save.

## Scene preset, layout, and placement

Three related ideas control how triangles look. They live in different places on
purpose.

| Control | Where | What it does |
| ------- | ----- | ------------ |
| **Scene preset** | Gear popover | Picks the sketch family, such as Triangle Field, Layered Triangle Field, or Burst. Switching resets the main parameter bundle. The header chip summarizes type, layout, and placement. |
| **Layout style** | Layout panel → gear popover → **Style** | **Random** uses a count you set. **Grid** snaps triangles to a row × column grid. |
| **Placement** | Layout panel → gear popover → **Placement** | How positions are chosen when style is **Random**: **Scatter**, **Burst** (from the centre), or **Bands** (horizontal). Ignored when style is **Grid**. |

Quick mental model: scene preset = which recipe; layout **Style** = random vs
grid; layout **Placement** = scatter vs burst vs bands, random only.

Names can overlap. A **Burst** scene preset and **Placement → Burst** are
different controls: the preset sets starting defaults, and the Layout panel
fine-tunes arrangement on the active layer.

## Rename, copy, or delete

- **Rename** changes the display name and the file id.
- **Duplicate** makes a copy you can edit separately.
- **Delete** removes that sketch. It cannot be undone from inside the app.

## Related

- [Lab](/lab) — where new work happens now.
- [Recipes](/docs/recipes) — the recipe JSON that Lab and rolls use.
- [Rolls](/docs/rolls) — the saved-roll library.
- [Glossary](/docs/glossary) — recipe, roll, sketch, and seed.
