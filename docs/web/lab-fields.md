# Fields (stub)

> **Stub.** Seeded fields are in the recipe schema but not in Lab yet. Engine
> **2.5.0** supports them; this page will grow into a how-to when Lab exposes
> them.

Since engine **2.5.0**, a recipe can vary size or rotation across the canvas
from a deterministic field instead of per-triangle randomness. `fields` takes up
to eight `{ type, target, range, ... }` entries. `type` is `noise`, `radial`,
`linear`, or `wave`; `target` is `size`, `rotation`, `colour`, or `density`.

The 2.5.0 engine wires `size` and `rotation`. `colour` and `density` parse but do
nothing until their own engines wire them. Tessellate ignores size and rotation
fields the same way it ignores `size` and `rotate`.

Lab does not show a fields panel yet. To try one, edit the recipe through
[MCP](/docs/mcp), choose the **2.5.0** pin, and preview it. The exact keys and
ranges are under `fields` in the [Recipe reference](/docs/recipes).

Until Lab has controls, keep using the layout, size, palette, fill, stroke, line,
and rotate controls in [Lab](/docs/lab).

## Related

- [Lab](/docs/lab) — what you can edit today.
- [Recipe reference](/docs/recipes) — the `fields` schema.
- [Engine pins](/docs/lab/engines) — how a new engine version reaches a roll.
