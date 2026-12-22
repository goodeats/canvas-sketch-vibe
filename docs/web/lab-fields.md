# Fields (stub)

> **Stub.** Seeded fields are in the recipe schema but not in Lab yet. Engine
> **2.5.0** supports them; this page will grow into a how-to when Lab exposes
> them.

Since engine **2.5.0**, a recipe can vary size, rotation, fill lightness, or
density across the canvas from a deterministic field instead of per-triangle
randomness. `fields` takes up to eight `{ type, target, range, ... }` entries.
`type` is `noise`, `radial`, `linear`, or `wave`; `target` is `size`, `rotation`,
`colour`, or `density`. Fields sample the full canvas in normalized coordinates
(`x / canvas.width`, `y / canvas.height`), not canvas pixels or the layer frame.

Engine 2.5.0 wires all four targets: `size` clamps the sampled value to the
declared size range, `rotation` sets the absolute angle, `colour` shifts the
fill's OKLCH lightness, and `density` culls triangles by a keep probability.
Tessellate ignores size and rotation fields the same way it ignores `size` and
`rotate`. Locked traits from `base` override the field.

Lab does not show a fields panel yet. To try one, open a fields preset in
[Presets](/docs/presets), choose the **2.5.0** pin, or edit the recipe through
[MCP](/docs/mcp) and preview it. The exact keys and ranges are under `fields` in
the [Recipe reference](/docs/recipes).

Until Lab has controls, keep using the layout, frame, size, palette, fill,
stroke, line, and rotate controls in [Lab](/docs/lab).

## Related

- [Lab](/docs/lab) — what you can edit today.
- [Recipe reference](/docs/recipes) — the `fields` schema.
- [Engine pins](/docs/lab/engines) — how a new engine version reaches a roll.
