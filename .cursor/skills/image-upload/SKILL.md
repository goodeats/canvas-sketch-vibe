---
name: image-upload
description: >-
  Image upload, compression, layer sourceImages, and sketch asset storage in canvas-sketch-vibe.
  Use when adding upload UX, fixing asset API errors, extending layer image metadata, compression,
  multi-image stacks, or planning upload/sampling improvements.
---

# Image Upload

Sketch-owned assets live on disk under `sketches/assets/{sketchId}/`. Layer entries reference them by relative `path` (`{sketchId}/{filename}`). Pixel sampling composites **visible `sourceImages` bottom → top** onto the layer frame before triangle colors are read.

## Current flow

```
User picks file (+ in Image panel)
  → prepareSketchImageForUpload (compress if > 3MB, preserve filename)
  → uploadSketchAsset (FormData POST)
  → sketchAssetService.uploadAsset (Busboy, validate MIME, read dimensions)
  → writeSketchAsset (sanitize name, dedupe poster-2.jpg)
  → buildLayerSourceImageUpload (merge metadata into layer entry)
  → React form: layers[].sourceImages[]
  → Save sketch JSON (paths only — no binary in git)
  → Preview: loadSampleBuffersForSketch → buildLayerSampleBuffer (composite stack)
```

**Requires saved sketch:** upload API needs a real `sketchId`. Toast *"Save the sketch before uploading"* if missing.

## Limits & compression

| Constant | Value | Location |
| -------- | ----- | -------- |
| `MAX_SKETCH_ASSET_MB` | 3 | `shared/sketch/assets.ts` |
| `MAX_SKETCH_ASSET_COMPRESS_DIMENSION` | 4096 | same |
| Allowed MIME | JPEG, PNG, WebP | `server/services/sketch-asset-service.ts` |

Client: `browser-image-compression` in `src/features/sketches/lib/prepare-sketch-image-upload.ts`.

- Files **≤ 3MB** pass through (filename still normalized via `buildSketchAssetFilename`).
- Files **> 3MB** compress in-browser; failure throws before upload.
- Compressed `File` objects from the library often named `blob` — **always** run `withUploadFileName` before upload.

## Data model

### Layer fields (`SketchLayer`, top-level)

| Field | Role |
| ----- | ---- |
| `sourceImages[]` | Ordered stack; compositing order matters |
| `sourceImage` | Legacy single image — migrated to `sourceImages` on load |
| `imageFit` | Shared fit for all images in stack (`cover`, `contain`, …) |
| `imageHideInOutput` | Omit source composite from export output |
| `tone` | Optional pixel-conditional OKLCH lightness shift on sampled fill/stroke (engine 2.3.0+). Cleared when the last image is removed. Helpers: `shared/sketch/tone.ts` |
| `frameX/Y/Width/Height` | Layer sample region (% of canvas, X/Y may be negative) |

### Per-image entry (`LayerSourceImage`)

Required: `id`, `path`, `width`, `height`, `visible`, `opacity?`

Metadata (optional, persisted in sketch JSON):

| Field | Meaning |
| ----- | ------- |
| `originalFileName` | Picker filename |
| `originalBytes` | Size before compression |
| `sizeBytes` | Stored file size |
| `compressed` | Client compression ran |
| `uploadedAt` | ISO timestamp |
| `mimeType` | Stored asset type |

Helpers: `shared/sketch/source-images.ts`, `shared/sketch/sketch-asset-filename.ts`.

## File map

| Layer | Path |
| ----- | ---- |
| Upload prep | `src/features/sketches/lib/prepare-sketch-image-upload.ts` |
| Client API | `src/features/sketches/api/sketch-client.ts` → `uploadSketchAsset` |
| Inspector UI | `src/features/editor/components/panels/layer-image-panel.tsx` |
| Tone panel | `src/features/editor/components/panels/layer-tone-panel.tsx` (order 0.55, only with a visible image) |
| Image rows | `layer-source-image-row.tsx`, `layer-source-image-metadata-details.tsx` |
| Server route | `src/routes/api.sketches.$id.assets.ts` → `POST /api/sketches/:id/assets` |
| Server service | `server/services/sketch-asset-service.ts` |
| Disk I/O | `server/repositories/file-sketch-asset-repository.ts` |
| URL helper | `shared/sketch/assets.ts` → `sketchAssetUrl` |
| Sampling | `src/features/preview/runtime/layer-image-sample.ts` |
| Save guard | `shared/sketch/validation.ts` → `validatePixelSamplingLayers` |
| Schemas | `shared/sketch/schemas.ts` (`layerSourceImageSchema`) |

## Example sketches

| Sketch | Purpose |
| ------ | ------- |
| `example-image-mosaic` | Single-image grid mosaic |
| `example-image-mosaic-half-frame` | 50% layer frame |
| `example-image-stack` | Two-image composited stack |

Assets: `sketches/assets/{sketch-id}/`. Open `http://localhost:5173/sketches/example-image-stack`.

## Change checklist

When touching upload or layer images:

```
- [ ] Shared types + Zod schemas stay aligned (types.ts, schemas.ts)
- [ ] normalizeLayerSourceImagesOnLayer still migrates legacy sourceImage
- [ ] Removing the last image also clears `layer.tone`
- [ ] prepareSketchImageForUpload preserves filename + metadata
- [ ] Server MAX_SKETCH_ASSET_* matches shared/sketch/assets.ts
- [ ] validatePixelSamplingLayers uses layerHasVisibleSourceImages
- [ ] Preview composite order matches inspector order (layer-image-sample.ts)
- [ ] npm run typecheck
- [ ] npm run test:unit (sourceImages, sketchAssetFilename, imageSamplingAcceptance)
- [ ] Manual: save sketch → upload large file → reorder/hide → save → reload
- [ ] Update this skill or roadmap.md if behavior changed
```

## Meta-maintenance

| Change | Also update |
| ------ | ----------- |
| Upload limits / compression | `shared/sketch/assets.ts`, `prepare-sketch-image-upload.ts`, user-facing toast copy |
| New layer image field | `types.ts`, `schemas.ts`, `source-images.ts`, `LayerSourceImageRow` gear popover |
| Asset API shape | `sketch-client.ts`, `sketch-asset-service.ts`, `docs/plans/image-sampling-roadmap.md` API section |
| New example behavior | `sketches/examples/`, roadmap living-example table |
| Sampling coupling | `.cursor/skills/add-sketch-type/SKILL.md` mosaic section, `layer-image-sample.ts` |

## Related docs & skills

- Sampling pipeline (complete): `docs/plans/image-sampling-roadmap.md`
- Future upload work: [roadmap.md](roadmap.md)
- Project orientation: `.cursor/skills/canvas-sketch-vibe/SKILL.md`
- New sketch types using images: `.cursor/skills/add-sketch-type/SKILL.md`

## Quick debug

| Symptom | Likely cause |
| ------- | ------------- |
| "Image must be 3MB or smaller" | File not compressed client-side, or compression failed silently — check `prepareSketchImageForUpload` ran |
| Asset saved as `blob` | Missing `withUploadFileName` after compression |
| Pixel fill but no colors | No visible `sourceImages`, or fill basis not `pixel` |
| Save blocked | `validatePixelSamplingLayers` — visible layer needs at least one source image |
| 404 on preview image | Wrong `path`, sketch not saved, or asset deleted from disk |

Manual curl (dev server on :3001):

```bash
curl -X POST -F "file=@sketches/assets/example-image-mosaic/poster.png" \
  http://localhost:3001/api/sketches/example-image-mosaic/assets
```
