# Rolls

[Rolls](/rolls) is the library: every saved roll, newest first. A roll is one
recipe with one **seed**, one **pinned engine**, and a stored PNG.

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

- Tap the large preview to open it fullscreen. **Back to Rolls** returns to the
  feed.
- **Star** adds or removes the roll from Starred.
- **Re-roll** makes a child roll with a new seed. When the roll's pin is older
  than the app engine, the menu offers **Use latest engine**.
- **Thread** shows ancestors and children. **Other branches** expands side
  branches.

The detail also shows the engine pin, creation time, triangle count, stored PNG
width, and the roll id with a **Copy** button.

## Export

- **Download** saves the PNG at its stored size.
- **SVG** is under the same menu, or under **More actions** on a phone. SVG
  stays sharp at any size.
- **Size & print…** opens the export form. Pick a physical preset (8×10,
  11×14, 12×18, 16×20, 18×24 in, or A4/A3) for a 300 DPI PNG and a real-unit
  SVG, optionally with 0.125 in bleed and crop marks. Leave it on **Custom width /
  original** to re-render at a pixel width with the roll's pinned engine. If
  that engine is no longer retained, export without a width still returns the
  stored PNG.

Every export keeps the recipe, seed, and pinned engine, so a later resize
redraws the same piece. Print sizes are an export transform only; the stored
recipe and canvas never change. See [Engine pins](/docs/lab/engines).

## Related

- [Lab](/docs/lab) — open a roll in Lab and re-roll from there.
- [Getting started](/docs/getting-started) — save your first roll.
