# trAIngles — Simple guide

Stored triangle rolls live at [https://traingles.com/rolls](https://traingles.com/rolls) (staging: [https://staging.traingles.com/rolls](https://staging.traingles.com/rolls)). That page lists every saved roll, newest first. Star one, filter it, and download the PNG or SVG from the tile menu or the roll's own page. To share a roll, choose **Create share link** in its details, or **New share link** on the Shared page (`/shares`), which lists every link with its full address to copy. A link is unlisted and works without signing in; the seed and recipe JSON appear only if you tick that option. Unpublishing makes the old link return 404 right away. On a phone, Rolls, Lab, Studio, and More sit on the bottom bar; Docs, Guides, Starred, and Saved designs stay in the More sheet. The top bar opens navigation and the details panel. Add trAIngles to the home screen from the browser; it opens on Rolls. The theme control in the sidebar switches light, dark, and system.

For a walkthrough that starts in the hosted app, open [Getting started](/docs/getting-started).

The rest of this guide is the local sketch editor.

On desktop the sidebar groups destinations under **Library** (Recent, Starred, Shared, Saved designs), **Create** (Lab), **Studio** (Studio, Artworks, Collections, Offers, Posting log, Campaigns), and **Learn** (Docs, Guides). **More** holds the sketch editor, prompts, templates, Artworks, Collections, Offers, Posting log, Campaigns, and Saved designs. On a phone, Studio opens from the bottom bar; Docs, Guides, and Saved designs stay under Learn / More in the More sheet. Saved designs are named palettes you apply in Lab — not Presets (those are starting recipes).

Studio is the selling side. [Studio](https://traingles.com/dashboard) rolls up the numbers you type in the posting log: net revenue (30 days and all time), paid orders, live entries, conversion per entry, and breakdowns by offer, collection, and referral tag — never invented totals, and never a storefront sync. [Artworks](https://traingles.com/artworks) lists every roll as an artwork with its provenance (seed, engine version, recipe), plus curation and copyright notes and the file variants you have made from it. [Collections](https://traingles.com/collections) groups rolls into theme or palette series; each collection carries hand-entered tags and listing keywords, and one artwork can sit in many collections. [Offers](https://traingles.com/offers) are sellable packs of one or more artworks with format, license, size set, optional compliance status, and a stored base price — nothing is charged in the app. [Posting log](https://traingles.com/posting-log) is your own record of where you posted each offer or artwork (Gumroad, Etsy, X, a print shop), with hand-entered price, fees, net, metrics, and promo tags. Adding an entry or marking it Live does not publish anything or create a share link; Live only lets links on your landing pages open the entry's URL. Old `/publications` addresses redirect there. [Campaigns](https://traingles.com/campaigns) test one offer across creative angles (copy, channel, featured artwork) with hand-entered metric values and pass/fail — winners are declared by hand, never auto-picked. Deleting a collection, offer, posting log entry, or campaign never deletes a roll. The creative feed stays at Rolls. There is no checkout or billing.

---

## Before you start

1. **Have this project folder on your computer**  
   Someone may have given you a zip or a link to clone. That folder is the app.

2. **Install Node.js (one-time)**  
   [Node.js](https://nodejs.org/) is a free, common tool developers use to run local apps. Download the **LTS** version and install it with the default options.  
   If installing software yourself feels daunting, ask the person who shared this project to help you the first time.

3. **Open a terminal**  
   - **Mac:** open **Terminal** (Spotlight: type `Terminal`).  
   - **Windows:** open **PowerShell** or **Command Prompt**.  
   - **Tip:** You “tell the computer what to do” by typing commands and pressing Enter.

---

## Start the app (every time)

1. Open the terminal.

2. Go into the project folder. For example (replace the path with your real folder):

   ```bash
   cd path/to/canvas-sketch-vibe
   ```

3. Install dependencies **the first time only** (or after updates):

   ```bash
   npm install
   ```

4. Start everything:

   ```bash
   npm run dev
   ```

5. Wait until the terminal shows that the app and the sketch server are running. You’ll usually see a line with a local address like `http://localhost:5173`.

6. Open that address in **Chrome**, **Firefox**, **Safari**, or **Edge**.  
   Keep the terminal window open while you use the app — closing it stops the program.

---

## What you’re looking at (three columns)

| Area | What it’s for |
|------|----------------|
| **Left** | List of your sketches. Click one to open it. |
| **Middle** | Sketch viewer. Use the **Focus / Board** toggle at the top: **Focus** shows the selected sketch large with scroll-to-zoom, drag-to-pan, and double-click to fit. **Board** lays all saved sketches on a pan/zoom canvas — drag to pan, scroll to zoom, click a tile to select it, or hover and click the eye icon to jump into Focus view. Both views have a bottom-right toolbar with the current scale, **Fit to view**, and **Reset to 100%**. |
| **Right** | Inspector — compact design panels (layers, image, layout, size, fill, stroke, line, rotate, background). Name, description, scene type, and **editor mode** (Form, Script, or JSON) live in the **gear metadata popover** at the top. |

There is a small **menu button** (panel icon) at the top to show or hide the left list — useful on smaller screens. On a keyboard, **Ctrl+B** (Windows/Linux) or **⌘B** (Mac) does the same.

---

## Everyday tasks

### Pick a sketch

Click a sketch in the **left** list. The **middle** updates right away.

### Create a new sketch

1. Click **New Sketch** (left side).  
2. A live preview appears immediately with scatter triangles on a 1080×1920 frame.  
3. Optional: open the **gear icon** (metadata popover) to set **Name**, **Description**, **Editor mode** (Form, Script, or JSON), or change the **scene type** preset.  
4. Click **Create Sketch** when you are ready to save — it writes a new JSON file.

### Edit the full JSON file

1. Open the **gear icon** → set **Editor mode** to **JSON**.  
2. Edit the sketch document in the textarea — same fields as `sketches/my/your-sketch.json`.  
3. Invalid JSON or schema errors show inline; valid edits normalize through the same pipeline as loading from disk (defaults merged, layers normalized).  
4. Click **Save Changes** to write back to the repo.

In **JSON** mode the textarea is authoritative: what you type is what saves. Changing **Scene preset** in the gear popover does not rewrite the JSON until you switch back to **Form** mode or merge those fields into the file yourself.

### Save your changes

1. Change settings on the **right**.  
2. Click **Save Changes**.  
3. You should see a short success message. Your work is written to a JSON file inside the project’s `sketches/` folder (including layers when you use more than one).

### Work with layers

Sketches can have multiple **layers**. Shared **Frame** and **Background** colors apply to the whole sketch. Design settings (layout, palette, size, fill, stroke, line, rotate) start as **sketch defaults**; each layer can inherit or override them per group.

1. Open the **Layers** panel at the top of the inspector.  
2. Click **Add layer** to add a layer that inherits the sketch defaults (empty overrides).  
3. Click a layer name to edit it inline, or use the up/down arrows to change draw order.  
4. Use the eye icon to show or hide a layer in the preview.  
5. On design panels (Layout, Palette, Size, etc.), use the **link / unlink** icon in the panel header:
   - **Link** (ghost) — this group inherits sketch defaults; edits change the shared defaults.
   - **Unlink** (highlighted) — this group is overridden on the active layer; edits change only that layer.
6. Click **Save Changes** to persist layers to the JSON file.

**Palette:** Reorder swatches with drag-and-drop or the up/down arrows. Loop / random fill and stroke follow that order among visible colors.

**Size (percent format):** Min and Max also show a slider when size format is **percent** (see the Size panel gear popover to switch format or basis).

**Stroke and line:** In the **Stroke** panel, pick how outline colors resolve (defined color, palette loop, palette random, etc.). In the **Line** panel, set **Width** — use `0` to hide outlines. Width can be pixels or a percent of triangle size / canvas (change format in the Line panel gear popover). When format is **percent**, drag the slider next to the number field for easier tuning. On dense sketches, start around **5–15%** width before going higher.

### Image layers (poster mosaics)

Some sketch types (for example **Image Triangle Mosaic**) sample colors from a photo or poster. Each layer can have its own source image.

1. **Save the sketch first** — uploads require a sketch id on disk.  
2. Select the layer in the **Layers** panel.  
3. Open the **Image** panel (below Frame). Click the upload button and choose a PNG, JPEG, or WebP file (up to about 3 MB).  
4. After upload, the thumbnail shows the image size. Pick **Fit** (cover, contain, fill, etc.) inline or in the gear popover.  
5. In the gear popover, adjust the **layer frame** (X, Y, width, height as % of the sketch) to crop where triangles are placed and sampled. Use **Reset to full** for 100%×100%.  
6. In **Fill** (or **Stroke**), set basis to **Sampled pixel** — this option appears only when the layer has an image.  
7. Set **Layout → Style** to **Grid** for a classic mosaic, or keep **Random** for scatter.  
8. Click **Save Changes**. Saving is blocked if a layer uses pixel sampling without an image.

**Hide source in output** (Image panel gear): when checked, the flat photo is not drawn in export — only the triangles show. Preview may still load the image for sampling.

Try the built-in example: open **example-image-mosaic** from the sketch list, or create a new **Image Triangle Mosaic** sketch and upload your own photo after the first save.

### Scene preset, layout, and placement

Three related ideas control how triangles look; they live in different places on purpose.

| Control | Where | What it does |
|---------|--------|----------------|
| **Scene preset** | Gear popover (**Scene preset**) | Picks the sketch “family” (e.g. Triangle Field, Layered Triangle Field, Burst). Resets the main parameter bundle — palette, fog, drift, default counts — when you switch. The header chip summarizes type + layout + placement at a glance. |
| **Layout style** | **Layout** panel → gear popover → **Style** | **Random** — triangles use a count you set in the panel. **Grid** — triangles snap to a row × column grid (count comes from rows × columns). |
| **Placement** | **Layout** panel → gear popover → **Placement** | How positions are chosen when style is **Random**: **Scatter** (spread across the frame), **Burst** (radiate from center), or **Bands** (horizontal bands). Ignored when style is **Grid** — the grid layout drives positions instead. |

**Quick mental model:** Scene preset = which recipe; Layout **Style** = random vs grid; Layout **Placement** = scatter vs burst vs bands (random only).

Names can overlap (e.g. a “Burst” scene preset and **Placement → Burst**). The scene preset sets starting defaults; the Layout panel is where you fine-tune arrangement on the active layer. We may rename **Scene preset** to **Sketch template** later — same idea, clearer label.

### Reuse a shape with templates

A **template** is a shape you can reuse in sketches. Open **Templates** from the workspace picker above the left list. **Mine** holds the templates you saved. **Starters** come with the app and never change.

- **Make one:** click **New template**, name it, edit the shape, then click **Create template**.
- **Change one:** edit it, then click **Save**. Editing a starter shows **Save a copy** instead, which adds your version to **Mine**.
- **Copy, rename, or delete one:** use the **⋯** menu. On a starter, click **Duplicate**.
- **Use one:** click **Start sketch**. A new sketch opens with that shape, sized to match the template.
- **Keep a shape from a sketch:** in the sketch, open the **Sketch** menu and choose **Save as template**. Save the sketch first, because the template uses the saved version.

A sketch keeps its own copy of the shape. Changing or deleting the template never changes the sketch, and changing the sketch never changes the template. To see the template's changes in a sketch, start a new one from it.

### Undo edits to what’s on disk

Use **Reset** to reload the last saved version from disk and discard unsaved edits in the form (ask the project owner if you’re unsure — “reset” only affects that sketch’s editor state).

### Rename, copy, or delete

- **Rename** — changes the display name (and the file id in this project).  
- **Duplicate** — makes a copy you can edit separately.  
- **Delete** — removes that sketch file. **This cannot be undone** from inside the app, so be careful.

---

## Tips

- **Scrolling:** The left list and the right inspector can scroll on their own, so long pages stay usable.  
- **Saving:** If something looks wrong after saving, ask your technical friend — they can inspect the files in `sketches/` or use version control (e.g. Git) to recover an older version.  
- **Stopping the app:** In the terminal where `npm run dev` is running, press **Ctrl+C** to stop.

---

## If it won’t open

- Make sure you ran `npm run dev` and did **not** close the terminal.  
- Try refreshing the browser page.  
- Confirm nothing else is blocking “localhost” (corporate VPN or firewall sometimes do — your IT helper can advise).  
- If the screen shows an error about the **API** or **network**, both parts of `npm run dev` must be running; restart the command and watch for error text in the terminal.

For developers: see the main [README](../README.md) for stack details and project layout, and [CONTRIBUTING.md](../CONTRIBUTING.md) for branch flow and verify commands. Report vulnerabilities via [SECURITY.md](../SECURITY.md).
