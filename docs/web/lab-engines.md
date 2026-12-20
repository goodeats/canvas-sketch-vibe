# Engine pins

A **pinned engine** is the exact engine version stored on a revision and on
every roll. The engine is the code that turns a recipe plus a seed into
triangles. The pin is store metadata, not part of portable recipe JSON.

## What the pin does

- Lab's **Engine** dropdown chooses the pin for the preview and the next save.
- A saved roll keeps the pin it was made with. Exporting that roll re-renders
  with the same pin.
- A stored recipe keeps the pin on each **revision**. Rolling the stored name
  uses that revision's pin, even after the app's engine has moved on.

If the app cannot find a pin, it refuses to draw rather than guessing. An
`unresolved` revision has no trustworthy pin and needs an explicit upgrade.

## Why old rolls stay frozen

The same recipe and seed must always produce the same piece. A new engine can
change geometry, colours, or draw order, so swapping it under an existing roll
would silently change the art. Existing pins never move; a new engine is a new
opt-in choice.

Engine versions follow SemVer, and `schemaVersion` stays 1 when a field is
added. Lab marks the latest engine in the picker, and older pins remain available.
Engine 2.15.0 adds layout style `sierpinski`: a classic gasket fitted to the
layer frame with stable depth-first cell indices (item count `3^depth`, default
depth 4). Pins before 2.15.0 reject it.
Engine 2.13.0 lets palette slots use `{ color, weight }` so `palette-random`
can favour ground colours without repeating hex values (works in singular
`palette` and stacked `palettes[]`). Engine 2.12.0 adds stackable lists for
every other design type (`layouts`, `sizes`, `palettes`, `rotates`, `lines`,
`tones`, `placements`, `images`) where the topmost visible entry wins; paint
lists keep bottom-to-top stacking. Engine 2.11.0 adds stackable `fills` and
`strokes` paint lists with per-paint opacity and visibility. Engine 2.10.0
adds per-layer rotation for every layout.
Engine 2.9.0 adds optional tessellate `layout.angle` (degrees or compass, N=0)
so the lattice can point NE and still stay edge-to-edge. Engine 2.8.0 clips
framed tessellate layers to their layer frame; unframed tessellate and other
layouts match 2.7.0. Engine 2.7.0 covers anti-aliased seams on stroke-less
tessellate tiles with a same-colour hairline; user strokes
and other layouts match 2.6.0. Engine 2.6.0 adds structured-layout jitter and
stable cell indices for `grid` and `tessellate`; recipes that do not set
`jitter` look exactly as they did on 2.5.0. The [Glossary](/docs/glossary) lists
what each engine version added.

## When to upgrade

Upgrade when you want a newer engine's behaviour or need a field that the old
pin rejects. Upgrade is an opt-in **copy**:

- `npm run triangle -- upgrade <recipe> --to <version>` copies a revision
  forward.
- `npm run triangle -- upgrade-roll <rollId> --to <version>` copies a roll
  forward and keeps the source seed.
- MCP exposes `upgrade_recipe` and `upgrade_roll`.

The original revision or roll stays where it was, and the new roll is a child of
the source. On the site, re-roll offers **Use latest engine** when the roll's pin
is older; that makes a new child roll instead of changing the original.

The picker marks pins that are incompatible with the current draft and
links each release to its notes. If a recipe uses a field the chosen pin does
not support, the preview shows the error. Move the pin forward or remove the
field.

For a machine-readable catalog, run `npm run triangle -- engines --json`
or read `triangle://engines` through MCP.

## Related

- [Lab](/docs/lab) — the Engine dropdown and save flow.
- [Rolls](/docs/rolls) — re-roll and export with the stored pin.
- [Releases](/docs/releases) — plain-English notes for each engine version.
- [Glossary](/docs/glossary) — pinned engine, revision, roll, and upgrade.
