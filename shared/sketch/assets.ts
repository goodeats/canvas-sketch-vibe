import type { SketchSourceImageMetadata } from './types.js';
import { normalizeSketchId } from './utils.js';

export interface SketchAssetUploadResult extends SketchSourceImageMetadata {
  path: string;
  width: number;
  height: number;
  mimeType: string;
}

/** Stored asset size limit (server multipart + git-friendly assets). */
export const MAX_SKETCH_ASSET_MB = 3;
export const MAX_SKETCH_ASSET_BYTES = 1024 * 1024 * MAX_SKETCH_ASSET_MB;

/** Resize cap before upload — keeps sampling sharp on large canvases without huge files. */
export const MAX_SKETCH_ASSET_COMPRESS_DIMENSION = 4096;

/** GET URL for a sketch-owned asset (preferred over static mount). */
export function sketchAssetApiUrl(sketchId: string, filename: string): string {
  return `/api/sketches/${encodeURIComponent(sketchId)}/assets/${encodeURIComponent(filename)}`;
}

/** Public URL for a stored asset path (`{sketchId}/{filename}`). */
export function sketchAssetUrl(relativePath: string): string {
  const normalized = relativePath.replace(/^\/+/, '');
  const slash = normalized.indexOf('/');

  if (slash > 0) {
    return sketchAssetApiUrl(normalized.slice(0, slash), normalized.slice(slash + 1));
  }

  return `/sketches/assets/${normalized}`;
}

/** Extract filename from `{sketchId}/{filename}` when it belongs to the given sketch. */
export function resolveSketchAssetFilename(relativePath: string, sketchId: string): string | null {
  const normalized = relativePath.replace(/^\/+/, '');
  const slash = normalized.indexOf('/');

  if (slash <= 0) {
    return null;
  }

  const pathSketchId = normalizeSketchId(normalized.slice(0, slash));
  if (pathSketchId !== normalizeSketchId(sketchId)) {
    return null;
  }

  const filename = normalized.slice(slash + 1).trim();
  return filename.length > 0 ? filename : null;
}
