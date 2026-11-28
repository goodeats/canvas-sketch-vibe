import type { RgbaBuffer } from '../image/png-data-uri.js';
import { type ImageFit, resolveImageDrawRect } from './image-v1-4-0.js';

/**
 * Frozen with engine 2.4.0. Same canvas mapping as `samplePixelColor` in
 * image-v1-4-0 (full canvas, the layer fit, floor, edge clamp). Returns raw
 * RGBA. Contain-outside is transparent `{ r:0, g:0, b:0, a:0 }` (PAT-132), not
 * no-sample; a degenerate rect stays no-sample (`null`). Alpha is left intact
 * so a condition can test it. Do not edit.
 */
export interface RgbaPixel {
  r: number;
  g: number;
  b: number;
  a: number;
}

/** Letterbox / pillarbox outside a contain-fit image (engine 2.4.0). */
export const TRANSPARENT_LETTERBOX: RgbaPixel = { r: 0, g: 0, b: 0, a: 0 };

function clamp(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

export function samplePixelRgba(
  buffer: RgbaBuffer,
  canvas: { width: number; height: number },
  fit: ImageFit,
  x: number,
  y: number
): RgbaPixel | null {
  const rect = resolveImageDrawRect({
    boxWidth: canvas.width,
    boxHeight: canvas.height,
    imageWidth: buffer.width,
    imageHeight: buffer.height,
    fit
  });

  if (
    fit === 'contain' &&
    (x < rect.x || x >= rect.x + rect.width || y < rect.y || y >= rect.y + rect.height)
  ) {
    return TRANSPARENT_LETTERBOX;
  }
  if (rect.width <= 0 || rect.height <= 0 || buffer.width < 1 || buffer.height < 1) {
    return null;
  }

  const u = ((x - rect.x) / rect.width) * buffer.width;
  const v = ((y - rect.y) / rect.height) * buffer.height;
  const px = clamp(Math.floor(u), 0, buffer.width - 1);
  const py = clamp(Math.floor(v), 0, buffer.height - 1);
  const index = (py * buffer.width + px) * 4;
  const r = buffer.data[index];
  const g = buffer.data[index + 1];
  const b = buffer.data[index + 2];
  const a = buffer.data[index + 3];
  if (r === undefined || g === undefined || b === undefined || a === undefined) return null;
  return { r, g, b, a };
}
