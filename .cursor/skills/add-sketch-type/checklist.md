# Add sketch type — detailed file map

## shared/sketch/

| File | Purpose |
|------|---------|
| `constants.ts` | `sketchTypes` registry with `label`, `description`, `layered` |
| `types.ts` | `SketchParams`, `SketchType`, document interfaces |
| `schemas.ts` | Zod validation — `sketchTypeSchema` auto-includes new keys |
| `defaults.ts` | `getDefaultSketchParams(type)`, `buildDefaultScript(type)` |
| `utils.ts` | `mergeSketchParams`, `normalizeSketchId` |

## Preview runtime

| File | Purpose |
|------|---------|
| `preview/model/resolve-sketch.ts` | Script merge — usually no change |
| `preview/runtime/evaluate-sketch-script.ts` | Script sandbox — usually no change |
| `preview/runtime/triangle-generation.ts` | Parametric triangle placement |
| `preview/runtime/triangle-scene.ts` | Three.js mount, fog, animation loop |
| `preview/components/sketch-canvas.tsx` | Container for mountSketch |

For a **new renderer**, add e.g. `preview/runtime/image-mosaic-scene.ts` and branch in `SketchCanvas` or `mountSketch` by type.

## Editor

| File | Purpose |
|------|---------|
| `editor/components/sketch-metadata-popover.tsx` | Scene preset (gear popover) |
| `editor/components/sketch-form-fields.tsx` | Param controls |
| `editor/components/sketch-editor.tsx` | Form + script tabs |

Add conditional fields: `sketch.type === 'yourType' && (...)`.

## Server

Usually **no change** for new types — persistence is schema-driven. Change server only if new asset storage (e.g. uploaded images) is required.

## `/new` golden example (triangleField defaults)

If you change `getDefaultSketchParams('triangleField')`, `buildSketchDraft`, or `buildSketchTypeState` for the default new-sketch path:

1. `npm run sync:default-new-sketch`
2. Commit `sketches/examples/default-new-sketch.json` with the code change
3. `npm run test:unit` — `default-new-sketch.test.ts` fails until step 1 is done

Do not use `triangle-field-v1.json` / `v2` to calibrate `/new`; use `default-new-sketch.json`.

## Tests

| File | When |
|------|------|
| `shared/sketch/default-new-sketch.test.ts` | `/new` example JSON drift |
| `e2e/preview-mode.spec.ts` | Preview UI regressions |
| New spec | Stable flows for new type |

## Docs & skills

- `docs/user-guide.md` — user-facing type descriptions
- `README.md` — built-in types list if maintained there
- `.cursor/skills/canvas-sketch-vibe/architecture.md` — if extension points change
