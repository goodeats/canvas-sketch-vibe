# Lab

[Lab](/lab) is the signed-in canvas where you make a piece. Open a preset, a
stored recipe, or a saved roll, change the recipe and seed, and watch the
preview. Lab changes nothing in the library until you choose **Save roll** or
**Save & re-roll**.

## Open a starting point

Open [Lab](/lab) and choose how to start:

- **Blank canvas** opens a 1080×1920 canvas in the default 9:16 aspect ratio.
- **From a preset** opens the searchable gallery. Use **Presets** to open it
  from the editor. See [Presets](/docs/presets) for what each one is for.
- **From an image** opens any common photo (HEIC, JPEG, WebP, or PNG). The app
  converts and resizes it to an embedded PNG (at most 512 KiB and 1024×1024
  pixels) in a new canvas. The first layer samples its colors using pixel fill
  and the latest engine.
- **Animation** opens the [MCP sequence walkthrough](/docs/mcp#sequences-over-mcp).
  To play saved frames in Lab, open a roll from a thread and choose **Flipbook**.
- **Open a saved recipe** lets you continue from a recipe in your library.

Choose **New** in the editor to return to the start screen. If you started
with a blank canvas or photo, **Resume canvas** returns to that draft in the
same session. **Help** opens the [Guides](/guides).

From a saved roll, choose **Open in Lab** on the roll page. On a phone it is
under **More actions**. Lab loads that roll's recipe, seed, and pinned engine;
the saved roll stays exactly as it was. On a phone, the expand button opens
that saved roll fullscreen. Choose **JSON** to view or copy its saved recipe.

## Canvas size and aspect

The **Canvas** section has aspect chips: **9:16** (1080×1920, the default),
**1:1** (1080×1080), **4:5** (1080×1350), and **16:9** (1920×1080). Choosing a
chip writes `canvas.width` and `canvas.height` only. Typing a width or height
keeps whatever size you enter, including sizes that match no chip. Aspect is a
UI shortcut; recipes have no aspect field.

## Navigate the preview

The preview opens fitted to the stage on an infinite board. Drag to pan,
Space+drag when you would rather keep the click free, or middle-drag with a
mouse. Scroll to zoom a wheel, pinch on a trackpad or with two fingers on a
phone, and double-click to fit again. The controls at the bottom right show the
current scale: zoom out, zoom in, **Fit to view**, and **Reset to 100%**.
Changing an aspect chip fits the new frame.

Zoom and pan only change what you see. Save, re-roll, and export still use the
recipe's canvas size — 1080×1920 for the default 9:16 — not the zoomed size on
screen.

## Compare frames in a thread

Open a roll from a thread and turn on **Onion skin** in the preview to see the
stored still before and after that roll. Choose **Flipbook** to step or scrub
through the frames. The toggle carries over between the preview and flipbook,
where the overlays follow the frame on screen. On a phone, **Flipbook** sits in
the top bar next to More — not only inside the menu.

The previous still is slightly stronger than the next. At either end of the
thread, you see only the adjacent still, even with playback looping. Onion skin
starts off and is available for threads with at least two frames. Saves and
exports use the recipe at its original resolution and exclude the overlays.

In the flipbook, **Ping-pong** plays forward then backward so the loop has no
hard jump back to the first frame. A six-frame thread plays
0,1,2,3,4,5,4,3,2,1 and repeats. The endpoints are not repeated. Manual step and
scrub still move through the real thread frames, and the option is disabled for
threads with two or fewer stills. **Add frame** saves a new variation into the
thread (Save & re-roll). **Smooth motion** interpolates compatible numeric
recipe changes between adjacent frames at a stable seed; when frames are not
compatible it stays on the stored stills and says why. Reduced-motion
preferences keep the player from autoplaying.

## Preview, seed, and engine

The preview draws the current recipe with the current seed and engine pin. The
**Engine** dropdown chooses the exact engine version used for the preview and
the next save. A recipe that uses a newer field fails on an older pin; switch
the pin or open the roll that already uses it. See [Engine pins](/docs/lab/engines).

Lab draws recipes with up to **20,000 items** (polygons summed across layers) as
an inline SVG in the browser, and recipes with an embedded PNG request a server
SVG in that range. Above 20,000 items, Lab fetches a debounced server PNG
(capped at 1080 px wide) and shows it in the same pan/zoom frame, so
high-density recipes stay live up to the engine's 200,000-item budget. A small
**Updating preview…** badge appears while the raster preview refreshes, and the
last preview stays on screen. Recipes that exceed the engine's 200,000-item
budget show the item-budget error instead. **Save roll** and **Export** still
render at the recipe's full canvas size on the server.

- The **Seed** is the variation number: same recipe + same seed always draws
  the same piece. It lives in **Piece → Variation**. The help control next to
  the label explains this in one sentence (hover on desktop, tap on phone).
- Type a seed to return to an arrangement you know.
- **New seed** (dice) rolls a fresh seed in the editor without saving. New
  seed only changes the preview; use **Save roll** to keep it.
- **Copy seed** puts the current seed on the clipboard so you can reuse or
  share that exact variation. The button swaps to a check mark briefly and
  shows “Seed copied. Paste it into Seed to get this exact piece back.”
- **Save roll** stores the current recipe with this exact seed.
- **Save & re-roll** picks a new seed and saves that variation as a child roll right
  away. That is different from **New seed**, which stays local until you save.

## Document shortcuts

Lab uses classic document chords (Cmd on macOS, Ctrl elsewhere), registered in
`src/features/lab/lab-hotkeys.ts` through TanStack Hotkeys:

| Action | Shortcut |
| ------ | -------- |
| Undo | Mod+Z |
| Redo | Mod+Shift+Z (Mac) / Mod+Y (elsewhere); both chords work on every platform |
| Copy layer or recipe | Mod+C |
| Paste layer or recipe | Mod+V |
| Duplicate layer | Mod+D |
| Quick export | Mod+S |
| Find a control | Mod+K (and `/` when not typing in a field) |

Undo and Redo also appear as header buttons (≥44px) for touch. Copy and Paste
are in each layer row’s **•••** menu. Mod+V uses the browser’s native `paste`
event, so pasting a Lab layer or recipe never asks for clipboard-read permission;
opening the layer menu never reads the clipboard. Menu **Paste** uses the last
layer or recipe copied in Lab first, then falls back to the system clipboard.
Inside inputs, textareas, and selected page text, Mod+C / Mod+V / Mod+Z keep
native browser behavior. The undo stack is local to the Lab session (up to 100
steps) and survives Save roll.

## Find a control

Lab's command palette finds the controls you already have. Open it with
**⌘K** / **Ctrl+K**, `/`, or the search button in the header. There is no
permanent search bar under the canvas. Type a word such as `palette`, `line`,
`seed`, or `recipe json`; press **Enter** or tap a suggestion to jump to that
control, focus it, and ring it briefly. Nothing in the recipe changes.

With an empty query the palette lists recent jumps and grouped suggestions
(Selected layer, Layers, Canvas, Engine, Actions). A bare design word prefers
the **selected layer** first, then shows other layers as secondary results. Add
a layer number to address one explicitly: `layer 2 fill`, `2 fill`, and
`l2 fill` all work. `layer 2` on its own selects the second layer. You can also
jump to a specific field with a search like `layer 2 size max`. The inspector
opens its section and focuses the field. If the field depends on a setting,
such as a custom frame, Lab jumps to the setting that makes the field
available.

On a phone the palette is a bottom sheet, and the controls live in the
**Details** sheet, so choosing a suggestion opens Details first. **Esc** clears
the query, then closes the palette. Text with no match says **No control
matches** without changing anything. `/` does not open the palette while you
are typing in an input.

## Save and re-roll

On a phone, **Save roll**, **Save & re-roll**, and **Export** stay pinned to the bottom of
the **Controls** sheet, above the on-screen keyboard and the safe-area inset, so
you never have to scroll back up to save.

- **Save roll** stores the current recipe, this exact seed, the pinned
  engine, and a full-size PNG. The roll appears at the top of [Rolls](/rolls)
  straight away.
- **Save & re-roll** picks a new seed and saves a child roll immediately (a new
  variation on the thread). Open the parent roll later to see the whole
  **thread**. Prefer **New seed** when you only want to preview another
  variation before saving.
- A roll needs a name. If **Name** is empty, saving points at the field with
  **Add a name before saving.** and focuses it instead of sending the request.
  A fresh blank canvas starts with a real seed, so the first save works without
  picking one first.

Re-roll from a saved roll also offers **Use latest engine** when that roll's pin
is older than the app's engine. The original roll is not changed.

## Layers

At 1280px and wider, the layer list stays beside the inspector. Select the piece name and background swatch above the list to edit Piece settings, or select a layer to edit it. On smaller screens, switch between the Piece and Layers tabs.

Each layer has a compact row with a drag handle, an eye toggle, the layer
name (or **Layer N**), a design summary, and a **•••** menu.

- Drag the handle to an insertion line to reorder layers. On a phone, you can
  also use **Move up** and **Move down** from the menu, which works by keyboard
  too. The moved row stays in view. Reordering can change the generated pattern
  because each position has its own random seed stream.
- **Duplicate** inserts a copy right after the layer, starting visible
  (also Mod+D).
- **Copy layer** / **Paste** put a layer (or whole recipe) on the system
  clipboard as versioned JSON, and paste it back after the row. Paste validates
  the clipboard when you click it (not when the menu opens) and shows an error
  toast if the text is not a Lab layer or recipe.
- **Delete** removes the layer. It is disabled when only one layer remains.
  **Add layer** is disabled at eight layers.
- The eye hides that layer from the live preview only. Hidden layers stay in
  the recipe: **Save roll**, **Export**, and **Recipe JSON** still use every
  layer. A hidden layer still counts toward the eight-layer limit.
- If every layer is hidden, the preview shows **All layers hidden** instead of
  the last drawing. Turn an eye back on to preview again.

Click **Opacity** to open a popover with an autofocused numeric input and a
0–1 slider. Type a decimal such as `0.3` or drag the slider; the value updates
the layer as you type. **Blend** sets how the layer mixes with the layers below:
**Normal** draws over them, **Multiply** darkens like overlapping ink, and
**Screen** lightens like overlapping light. The help control next to **Blend**
explains the modes on hover or tap.

## Shape the piece

Select a layer row to show its inspector below the list. Layer and Layout are
open to start. Open a section to see its fields. Sections stay open or closed
as you switch layers or close and reopen Details in the same editor session.
On wide screens, related fields such as minimum and maximum size share a row.
**Save roll**, **Save & re-roll**, and **Export** stay at the top as you scroll.
**Seed** lives in **Piece → Variation**.

In **Rotate**, choose **Cycle list** to repeat angles in order. Enter one angle
per row in degrees (45, 225) or compass directions (NE, SW). Switching to
**Random from list** or **Cycle list (reverse)** keeps your angles.

Palette modes in **Fill** and **Stroke** use the selected layer’s colors.
Select **Uses this layer’s Palette** to open them.

### Stackable design lists

On engine **2.11.0+** (fills and strokes) and **2.12.0+** (layout, size,
palette, rotate, line, tone, placement, and image), each design section is a
Figma-style stack:

- **+** adds a variant (or duplicates the expanded one).
- Drag the handle to reorder. The eye hides an entry without deleting it.
- **−** removes an entry. Required designs (layout, size, palette) keep at
  least one visible entry.
- Click a row to expand its controls without opening every field at once.

**Fills and strokes** draw every visible paint, bottom to top. **Other
designs** use the topmost visible entry on the canvas; lower rows stay ready
to swap. Importing a preset such as `design-stack` or `paint-stack`, opening a
roll, or **Duplicate** on a layer keeps every stacked entry — including hidden
ones — so you can toggle and tweak immediately.

### Layer frame

**Frame** is **Full canvas** by default (the recipe omits `frame`). Choose
**Custom** to edit `x`, `y`, `width`, and `height` in **percent** of the canvas
or in **pixel** units. The frame is the layer's layout rectangle: grid points
land on its edges and random triangles fill it. Negative and oversized values
are allowed; the outer canvas still clips. Framed tessellate on engine 2.8.0+
also clips to the frame. Percent bases for size and line still use the canvas.

### Mute palette swatches

Each palette swatch (and each Fill `match-stroke` color) has an eye toggle
beside the trash button. Clicking it dims the row and mutes that color from the
live preview without deleting it, so you can turn it back on in place. At least
one swatch stays visible: the eye and trash buttons disable for the last visible
swatch. Muted swatches follow the layer when you duplicate or reorder it, and
stay muted while inspector sections are collapsed. Like the layer eye, the mute
state is local to the Lab session: **Save roll**, **Export**, and **Recipe
JSON** still include every color.

### Saved palettes

On the layer you are editing, **Apply palette**, **Save palette**, **Save as**,
and **Overwrite** talk to the named-palette library (`/api/saved-designs`). Do
not call these Presets — presets are the built-in starting recipes.

- **Save palette** asks for a name and stores this layer's `#rrggbb` colors.
- **Apply palette** opens a sheet (drawer on a phone) of saved palettes with
  swatch previews. **Unlinked copy** is the default: it pastes colors into the
  layer and does not stay linked. **Link live** keeps the layer pointed at the
  named palette in the store (the recipe needs a name). Apply is an action in
  Lab, not a separate page.
- **Save as** is always available and only creates a new palette. If the name
  is already taken it shows a conflict and leaves the existing palette alone.
- **Overwrite** appears, with a confirmation, when this layer's palette came
  from a named palette. It explicitly replaces that palette and pushes new
  revisions to live-linked recipes.

Manage names and deletes on [Saved designs](/saved-designs) (Library nav on
desktop; under **More** on a phone). Lab does not use `?view=` for this flow.

Optional attachments add more:

- [Images and pixel fill](/docs/lab/images) — attach a PNG, choose a fit, and
  sample its pixels.
- [Tone](/docs/lab/tone) — shift fill or stroke lightness where the image
  matches a condition.
- [Placement](/docs/lab/placement) — skip or retry triangles from the attached
  image; stackable on engine 2.12.0+.
- [Fields](/docs/lab/fields) — stub; seeded fields are in engine 2.5.0 and Lab
  controls are still coming.

## Edit the recipe JSON

At the bottom of the Piece tab, **Recipe JSON** edits the working recipe
directly. Valid JSON replaces the draft, so the preview and the grouped controls
follow. Invalid JSON shows the parse error and leaves the recipe unchanged.
Schema errors list under the textarea as `path: message` and still point at the
matching field. Seed and engine are not in this JSON; they keep their own
controls. Control edits refresh the textarea, except while it is focused with
uncommitted typing.

**Copy** copies the current text, including uncommitted edits, and confirms with
**Copied**. **Expand** opens the same editor in a larger dialog on desktop and
iPad, or a full-screen sheet on a phone, with the same validation messages,
**Copy**, and **Close**. Both editors stay in sync; **Esc** closes the expanded
view and returns focus to **Expand**.

The exact recipe keys and ranges are in the [Recipe reference](/docs/recipes).
Terms are defined in the [Glossary](/docs/glossary).

## Related

- [Rolls](/docs/rolls) — the feed, stars, filters, detail, and export.
- [Getting started](/docs/getting-started) — the first walkthrough.

## Shared designs

On engine 2.19.0 and later, select **Overall** above the layers to edit shared designs.
New layers inherit these defaults. Existing local settings stay in place until you choose
**Reset to Overall** in a section. Choose **Override** to edit an independent copy,
or **Link to layer** to follow another layer. Moving or hiding the source keeps the link.
Deleting the source keeps its last design as a local copy.
