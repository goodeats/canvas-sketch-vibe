export interface SketchAssetUploadResult {
  path: string;
  width: number;
  height: number;
  mimeType: string;
}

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
