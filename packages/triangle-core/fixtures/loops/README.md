# Starter loop recipes

Ready-made recipes for `triangle loop`. Recipes carry no engine pin, so each row
records the exact `--engine` and `--param` to use. Both start on engine 2.5.0,
the first engine that supports `designs.fields` (the wave phase is what walks).

| Recipe | Engine | Param | What moves |
| ------ | ------ | ----- | ---------- |
| `breathing-tessellation.json` | `2.5.0` | `layers.0.designs.fields.0.phase` | A triangular tiling breathes lighter and darker in slow vertical bands. |
| `slow-mood-shift.json` | `2.5.0` | `layers.0.designs.fields.0.phase` | A calm grid's palette drifts on one long diagonal wave. |

```bash
npm run triangle -- loop packages/triangle-core/fixtures/loops/breathing-tessellation.json \
  --engine 2.5.0 --param layers.0.designs.fields.0.phase \
  --frames 120 --fps 24 --seed ambient -o loop
npm run triangle -- encode loop --gif
```

The default walk is end-exclusive, so `phase` goes 0, 1/120, …, 119/120 and the
next cycle starts back at 0. That closes seamlessly for a periodic value. Add
`--width 3840` for 4K PNGs without a 4K canvas or committed binaries.

These files live outside `fixtures/recipes/v1/` on purpose: that directory feeds
`list_presets` and the golden fixture tests.
