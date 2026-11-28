# Placement (stub)

> **Stub.** This page records what is already in recipes. Lab has no placement
> controls yet, and the Lab follow-ups for engine 2.4.0 are still coming. It is
> not a full placement guide.

## What is in recipes today

Since engine **2.1.0**, a layer can carry optional `designs.placement` next to
its `image`. It looks at the image and decides what to do with a triangle that
lands on matching pixels:

- `action: "skip"` drops the triangle.
- `action: "retry"` (random layout only) draws a new centre a few times before
  skipping.
- `when` describes the pixels to match, and `invert` flips the rule.

Placement needs an attached image. The exact keys and conditions are under
`placement` in the [Glossary](/docs/glossary). Until Lab has controls, edit the
recipe JSON or use MCP/CLI. Lab keeps a placement block it finds in a recipe it
opens, but it does not show the block.

## What engine 2.4.0 adds

The current engine pin is **2.5.0**. Engine 2.4.0 added `placement.sample`
(`centroid`, `vertices`, or `all`) so the whole triangle can be tested inside the
subject, and `contain` letterbox points now count as transparent. Recipes
without `sample` keep their earlier output.

The engine changes have landed; the Lab follow-ups that expose them are not
shipped. Do not expect a placement panel in the app yet.

## Related

- [Lab](/docs/lab) — the controls that do exist today.
- [Images and pixel fill](/docs/lab/images) — attach the image placement reads.
- [Glossary](/docs/glossary) — the schema fields.
