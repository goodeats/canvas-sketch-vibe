# Image upload — future improvements

Shipped baseline is documented in [SKILL.md](SKILL.md). Image **sampling** phases 0–7 are complete (`docs/plans/image-sampling-roadmap.md`). This file tracks **upload UX, asset lifecycle, and metadata** work not yet built.

Update checkboxes when shipped; add new rows as ideas emerge.

---

## Shipped (recent)

- [x] Multi-image `sourceImages[]` per layer with reorder, eye, trash, gear
- [x] Compositing order affects pixel sampling
- [x] Client-side compression for files > 3MB (`browser-image-compression`)
- [x] Filename preservation (no more `blob` on disk)
- [x] Upload metadata on layer entries (`originalFileName`, sizes, `compressed`, `uploadedAt`)
- [x] Server filename sanitize + dedupe (`poster.jpg`, `poster-2.jpg`)
- [x] Negative layer frame X/Y for sample region offset
- [x] Example sketch `example-image-stack`

---

## Near-term (high value)

### Upload UX

- [ ] **Upload progress** — percent/spinner tied to compression + network (large files feel stuck today)
- [ ] **Drag-and-drop** onto Image panel or preview drop zone
- [ ] **Replace image** in gear popover without delete + re-add
- [ ] **Per-image fit** — today `imageFit` is layer-wide; stack may need `contain` base + `cover` overlay
- [ ] **Per-image frame offset** — rare but useful for collage stacks

### Asset lifecycle

- [x] **Delete asset on layer image remove** — trash deletes file when path belongs to current sketch
- [ ] **Orphan cleanup on save** — sweep unreferenced files under `sketches/assets/{id}/`
- [ ] **Duplicate sketch** copies asset folder or rewrites paths
- [ ] **Gitignore policy** — document which assets are committed vs user-local only

### Formats & quality

- [x] **HEIC intake** — Lab + sketch via shared normalize (browser decode; desktop HEIC → `heic-decode` server fallback). AVIF still open.
- [ ] **Smarter compress threshold** — compress when dimensions exceed canvas even if bytes < 3MB
- [ ] **Lossless PNG path** — skip JPEG re-encode when transparency matters
- [ ] **Server-side fallback resize** — safety net if client compression bypassed (curl uploads)

### Metadata & inspector

- [ ] **Show stored filename** in row subtitle when it differs from `originalFileName`
- [ ] **Copy path button** in gear popover (script/JSON workflows)
- [ ] **Import from URL** — fetch + upload (with CORS/proxy constraints documented)
- [ ] **Clipboard paste** image upload

---

## Medium-term

- [ ] **Asset library panel** — browse all assets for a sketch, bulk delete
- [ ] **Thumbnail cache** — small previews for large stacks without loading full PNG in inspector
- [ ] **Undo upload** — revert layer entry + optional file delete
- [ ] **Batch upload** — multi-select adds multiple `sourceImages` rows at once
- [ ] **Blend modes per stack entry** — multiply/screen for richer compositing before sampling
- [ ] **Export embeds source** — honor `imageHideInOutput`; optional flatten source into export PNG

---

## Long-term / research

- [ ] **Cloud storage** — S3/R2 instead of local `sketches/assets/` for deployed instances
- [ ] **Content-addressed storage** — dedupe identical uploads across sketches
- [ ] **Version history** — keep prior asset bytes when replacing an image
- [ ] **AI upscaling / denoise** pre-process hook before sampling
- [ ] **Video frame import** — sample single frame from short clip

---

## Integration notes

When implementing a roadmap item:

1. Decide if it touches **upload only**, **sampling only**, or **both** — update the right skill/doc.
2. Prefer extending `prepareSketchImageForUpload` + `LayerSourceImage` metadata before new ad-hoc fields.
3. Keep **3MB stored cap** unless product explicitly raises `MAX_SKETCH_ASSET_MB` everywhere (client, server, docs).
4. Add unit tests for pure helpers; e2e only for stable inspector flows.

Reference pattern for client compression: epic-web profile photo (`browser-image-compression`, rename before FormData submit).
