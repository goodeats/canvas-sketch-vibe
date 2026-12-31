import type { SketchDocument } from '@shared/sketch';

export const SKETCH_THUMBNAIL_MAX_EDGE_PX = 320;

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalize);
  }
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return Object.fromEntries(
      Object.keys(record)
        .sort()
        .map((key) => [key, canonicalize(record[key])])
    );
  }
  return value;
}

/**
 * Cache key for everything that affects the rendered artwork, independent of
 * object property order. Name, description, and export settings do not change
 * the thumbnail.
 */
export function sketchThumbnailKey(sketch: SketchDocument): string {
  return JSON.stringify(
    canonicalize({
      id: sketch.id,
      type: sketch.type,
      editorMode: sketch.editorMode,
      script: sketch.script,
      params: sketch.params,
      layers: sketch.layers ?? null,
      designRows: sketch.designRows ?? null
    })
  );
}

export function resolveSketchThumbnailSize(
  canvasWidth: number,
  canvasHeight: number,
  maxEdge = SKETCH_THUMBNAIL_MAX_EDGE_PX
): { width: number; height: number } {
  const width = Math.max(1, Math.round(canvasWidth));
  const height = Math.max(1, Math.round(canvasHeight));
  const scale = Math.min(1, Math.max(1, maxEdge) / Math.max(width, height));

  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale))
  };
}
