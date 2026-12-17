---
name: image-upload
description: >-
  Image upload, compression, layer sourceImages, and sketch asset storage in canvas-sketch-vibe.
  Use when adding upload UX, fixing asset API errors, extending layer image metadata, compression,
  multi-image stacks, or planning upload/sampling improvements.
---

# Image Upload

Two intake paths share one photo acceptance + normalize pipeline (`shared/photo/`,
`src/lib/normalize-photo.ts`, `server/services/normalize-photo-service.ts`):

| Path | Input | Output |
| ---- | ----- | ------ |
| **Lab** (recipe embed) | HEIC / JPEG / WebP / PNG (any phone size ≤15 MB) | `data:image/png;base64,…` ≤512 KiB / ≤1024 edge |
| **Sketch editor** (disk asset) | Same formats | JPEG/PNG/WebP under `sketches/assets/{id}/` ≤3 MB |

Sketch-owned assets live on disk under `sketches/assets/{sketchId}/`. Layer entries reference them by relative `path` (`{sketchId}/{filename}`). Pixel sampling composites **visible `sourceImages` bottom → top** onto the layer frame before triangle colors are read. Lab never writes those files — it embeds the PNG in the recipe.

## Lab flow (PAT-266)

```
User picks photo (Start → From an image, or inspector Attach photo)
  → normalizePhotoToPngDataUri (createImageBitmap + canvas fit; EXIF orientation)
  → HEIC decode failure on desktop → POST /api/lab/normalize-image (heic-decode + sharp)
  → data:image/png;base64,… ≤512 KiB / ≤1024 px
  → setImage / startCanvas (pixel fill)
```

UI copy: “Sample colors from any photo — auto-converted and resized.” Status: “Converting photo…”.

## Sketch flow

```
User picks file (+ in Image panel)
  → prepareSketchImageForUpload (HEIC → PNG via shared pipeline; compress if > 3MB)
  → uploadSketchAsset (FormData POST)
  → sketchAssetService.uploadAsset (Busboy up to 15 MB for HEIC; convert HEIC → PNG; else ≤3 MB)
  → writeSketchAsset …
```

**Requires saved sketch:** upload API needs a real `sketchId`. Toast *"Save the sketch before uploading"* if missing.

## Limits & compression

| Constant | Value | Location |
| -------- | ----- | -------- |
| `RECIPE_PNG_MAX_BYTES` / edge | 512 KiB / 1024 | `shared/photo/limits.ts` |
| `PHOTO_UPLOAD_MAX_BYTES` | 15 MB | same (raw phone photo before convert) |
| `MAX_SKETCH_ASSET_MB` | 3 | `shared/sketch/assets.ts` |
| `MAX_SKETCH_ASSET_COMPRESS_DIMENSION` | 4096 | same |
| Allowed photo MIME / empty+ext | PNG JPEG WebP HEIC HEIF | `shared/photo/accept.ts` |

Client sketch compress: `browser-image-compression` in `prepare-sketch-image-upload.ts`.

- Files **≤ 3MB** (non-HEIC) pass through (filename still normalized via `buildSketchAssetFilename`).
- Files **> 3MB** compress in-browser; failure throws before upload.
- HEIC always converts first (browser or `/api/lab/normalize-image` with sketch maxBytes/maxEdge).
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
| Shared accept / limits | `shared/photo/` |
| Browser normalize | `src/lib/normalize-photo.ts` |
| Lab read helper | `src/features/lab/lab-png.ts` |
| Lab start / inspector | `lab-start.tsx`, `controls/layer-image-fields.tsx` |
| Server normalize | `server/services/normalize-photo-service.ts` (`heic-decode` + `sharp`) |
| Lab normalize API | `POST /api/lab/normalize-image` → `src/routes/api.lab.normalize-image.ts` |
| Sketch upload prep | `src/features/sketches/lib/prepare-sketch-image-upload.ts` |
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
- [ ] prepareSketchImageForUpload preserves filename + metadata; HEIC goes through shared normalize
- [ ] Lab + sketch pickers use PHOTO_FILE_ACCEPT from shared/photo
- [ ] Server MAX_SKETCH_ASSET_* matches shared/sketch/assets.ts; PHOTO_UPLOAD_MAX_* for raw HEIC
- [ ] validatePixelSamplingLayers uses layerHasVisibleSourceImages
- [ ] Preview composite order matches inspector order (layer-image-sample.ts)
- [ ] npm run typecheck
- [ ] npm run test:unit (shared/photo, normalize-photo-service, sourceImages, sketchAssetFilename)
- [ ] Manual: Lab From an image with JPEG/HEIC; sketch save → upload large file → reorder/hide → save → reload
- [ ] Update this skill or roadmap.md if behavior changed
```

## Meta-maintenance

| Change | Also update |
| ------ | ----------- |
| Upload limits / compression | `shared/photo/`, `shared/sketch/assets.ts`, `prepare-sketch-image-upload.ts`, Lab copy |
| New layer image field | `types.ts`, `schemas.ts`, `source-images.ts`, `LayerSourceImageRow` gear popover |
| Asset API shape | `sketch-client.ts`, `sketch-asset-service.ts`, `docs/plans/image-sampling-roadmap.md` API section |
| New example behavior | `sketches/examples/`, roadmap living-example table |
| Sampling coupling | `.cursor/skills/add-sketch-type/SKILL.md` mosaic section, `layer-image-sample.ts` |

## Related docs & skills

- Sampling pipeline (complete): `docs/plans/image-sampling-roadmap.md`
- Future upload work: [roadmap.md](roadmap.md)
- Project orientation: `.cursor/skills/canvas-sketch-vibe/SKILL.md`
- New sketch types using images: `.cursor/skills/add-sketch-type/SKILL.md`
- Lab user docs: `docs/web/lab.md`, `docs/web/lab-images.md`

## Quick debug

| Symptom | Likely cause |
| ------- | ------------- |
| "Only PNG images are supported" | Stale Lab client — should use shared photo accept |
| "Image must be 3MB or smaller" | File not compressed client-side, or compression failed silently — check `prepareSketchImageForUpload` ran |
| Asset saved as `blob` | Missing `withUploadFileName` after compression |
| Desktop HEIC fails | Browser decode failed and `/api/lab/normalize-image` / `heic-decode` path errored |
| Pixel fill but no colors | No visible `sourceImages`, or fill basis not `pixel` |
| Save blocked | `validatePixelSamplingLayers` — visible layer needs at least one source image |
| 404 on preview image | Wrong `path`, sketch not saved, or asset deleted from disk |

Manual curl (dev server on :3001):

```bash
curl -X POST -F "file=@sketches/assets/example-image-mosaic/poster.png" \
  http://localhost:3001/api/sketches/example-image-mosaic/assets

curl -X POST -F "file=@photo.heic" -F "maxBytes=524288" -F "maxEdge=1024" \
  http://localhost:3001/api/lab/normalize-image
```
