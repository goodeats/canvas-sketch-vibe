# Experimental composer JSON

Import `compileComposerToRecipe` directly from `packages/triangle-core/src/composer.ts`. Pass a parsed JSON object. The function returns a parsed v1 recipe or throws on invalid input, unsupported features or excessive item counts. Keep the recipe, seed and exported `COMPOSER_ENGINE_VERSION` (2.19.0) together for replay. Use `generate(recipe, seed, COMPOSER_ENGINE_VERSION)`. The composer format may change and has no automatic integration.

Each of one to eight layers uses a core layout and the shared palette. Paint defaults to solid. Outline uses a one-pixel stroke and no fill. Optional opacity runs from 0 to 1. Random triangles rotate freely with sides 2–8% of canvas width. Grid sides measure 80% of canvas width divided by column count. Tessellate and Sierpinski determine their own geometry.

## Grid with scattered outlines

```json
{
  "canvas": { "width": 400, "height": 300, "background": "#112233" },
  "palette": ["#ff8844", "#eeeeee"],
  "layers": [
    { "layout": { "style": "grid", "rows": 6, "columns": 8 } },
    { "layout": { "style": "random", "count": 120 }, "paint": "outline" }
  ]
}
```

## Gasket over a mesh

```json
{
  "canvas": { "width": 400, "height": 300, "background": "#112233" },
  "palette": ["#ff8844", "#eeeeee"],
  "layers": [
    { "layout": { "style": "tessellate", "columns": 12 }, "opacity": 0.25 },
    { "layout": { "style": "sierpinski", "depth": 3 } }
  ]
}
```

## Size check

Measured with `Buffer.byteLength(JSON.stringify(value))` on each parsed example and its compiled recipe. The grid example used 212 versus 775 bytes and the mesh example used 209 versus 781 bytes. Both inputs were about 73% smaller. This measures UTF-8 bytes only. No model calls or token estimates were involved.
