# Rolls

[Rolls](/rolls) is the library: every saved roll, newest first. A roll is one
recipe with one **seed**, one **pinned engine**, and a stored PNG.

Rolls saved with `retile_gif` play on the roll page and on its shared page. Pause animation shows the first frame. Play animation restarts playback. With reduced motion enabled, playback waits until you press Play animation.

## Recent and Starred

- **Recent** is the full feed, with root rolls and child rolls together.
- **Starred** is your keeper list at [Starred](/rolls/starred). On desktop it is
  in the sidebar; on a phone it is under **More**.

The bottom bar on a phone has **Rolls**, **Lab**, **Studio**, and **More**.
Docs stays under **More**.

## Find a roll

Choose **Search** (or press `/` on a keyboard) to open **Find rolls**.

- **Search** matches the recipe name, seed, or roll id.
- **Recipe** narrows to one recipe name.
- **Engine** narrows to one pinned engine version.
- **Apply** runs the filters and **Clear** removes them. Active filters appear
  as chips you can remove one at a time.

The feed uses real paths: a filtered view is still `/rolls` (or
`/rolls/starred`). Paging uses **Older rolls** and **Newer**.

## Open a roll

Choose a tile to open `/rolls/<rollId>`. On desktop the detail sits beside the
feed; on a phone it is a full page.

- Tap the large preview to open it fullscreen. On a phone, the expand button
  also opens a roll directly from the feed or a batch contact sheet. Use
  **Previous roll** and **Next roll** to browse the current list. **JSON** shows
  the saved recipe, and **Copy** copies it to the clipboard. Closing the viewer
  returns you to the same place in the list.
- **Back to Rolls** returns from the detail page to the feed.
- **Star** adds or removes the roll from Starred.
- **Re-roll** makes a child roll with a new seed. When the roll's pin is older
  than the app engine, the menu offers **Use latest engine**.
- **Thread** shows ancestors and children. **Other branches** expands side
  branches.

The detail also shows the engine pin, creation time, triangle count, stored PNG
width, and the roll id with a **Copy** button.

## Export

- **Download** saves the PNG at its stored size. On phones (iOS Safari and
  Chrome) this opens the native share sheet so you can tap **Save Image** into
  Photos instead of saving to Files; desktop keeps the direct file download.
  If the share sheet opens too late after a server render, a **Ready to save**
  sheet offers a fresh one-tap **Save to Photos** button, the image for
  long-press saving, and a **Download file** fallback.
- **SVG** is under the same menu, or under **More actions** on a phone. SVG
  stays sharp at any size.
- **Export** opens the shared sheet (also on Lab, Studio Artwork / Offer, and
  public `/s/:slug` / `/o/:slug` artwork views).
  Under **Print Export**, pick a Printful master (poster/canvas 12×18, 18×24,
  16×20, 24×36; mug wrap; iPhone case; 5×5 sticker) or a paper size (8×10,
  11×14, A4, A3). Each row shows physical size, aspect ratio, exact pixels, and
  a 300 DPI badge, with one-click **PNG** or **Master SVG**. Downloads use
  descriptive names like `…-poster-18x24-300dpi.png`. Optional 0.125 in bleed
  and crop marks apply to any print size. Leave the sheet on **Canvas scale** or
  **Custom width** to re-render at a pixel width with the roll's pinned engine.
  If that engine is no longer retained, export without a width still returns the
  stored PNG. Print rasters never upscale the stored `1080×1920` preview.

Every export keeps the recipe, seed, and pinned engine, so a later resize
redraws the same piece. Print sizes are an export transform only; the stored
recipe and canvas never change. See [Engine pins](/docs/lab/engines).

## Related

- [Lab](/docs/lab) — open a roll in Lab and re-roll from there.
- [Getting started](/docs/getting-started) — save your first roll.

## Prompt a batch

Open **New batch** on `/batches`. Start with art direction and a canvas size, or
choose **From roll** to edit a recent saved recipe. The server sends the prompt
and any selected recipe to DeepSeek using its configured `DEEPSEEK_API_KEY`.
Choose 6, 12 or 24 rolls with different seeds or a fixed seed and a first-layer
rotation sweep. The contact sheet opens when all rolls are saved.

## Share artwork

Open a roll fullscreen in Rolls or Batches and choose **Share**. In Lab, use
**Share** on the preview. Choose **Add a frame** for a white border and a small
traingles.com mark. Leave it off for just the artwork. Download the PNG, copy
the image where supported, or send it through your device’s share sheet.

Sharing an image doesn't publish a roll. To include an unlisted link, use
**Share image…** in the roll details after creating the link. Public roll and live
offer pages also include their link.
