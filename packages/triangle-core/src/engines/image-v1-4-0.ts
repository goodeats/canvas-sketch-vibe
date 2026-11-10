import type { RgbaBuffer } from '../image/png-data-uri.js';

/** Frozen with engine 1.4.0. Cover/contain/fill + nearest centre sampling. Do not edit. */
export type ImageFit = 'cover' | 'contain' | 'fill';

export interface ImageDrawRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function resolveImageDrawRect(input: {
  boxWidth: number;
  boxHeight: number;
  imageWidth: number;
  imageHeight: number;
  fit: ImageFit;
}): ImageDrawRect {
  const { boxWidth, boxHeight, imageWidth, imageHeight, fit } = input;
  if (fit === 'fill') {
    return { x: 0, y: 0, width: boxWidth, height: boxHeight };
  }

  const imageRatio = imageWidth / imageHeight;
  const boxRatio = boxWidth / boxHeight;
  let width = boxWidth;
  let height = boxHeight;
  if (fit === 'contain') {
    if (imageRatio > boxRatio) height = boxWidth / imageRatio;
    else width = boxHeight * imageRatio;
  } else if (imageRatio < boxRatio) {
    height = boxWidth / imageRatio;
  } else {
    width = boxHeight * imageRatio;
  }

  return {
    x: (boxWidth - width) / 2,
    y: (boxHeight - height) / 2,
    width,
    height
  };
}

function clamp(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function hexByte(value: number): string {
  return value.toString(16).padStart(2, '0');
}

/**
 * Map a scene centre (canvas pixels, origin top-left, +y down) through the fit
 * rectangle onto the nearest source pixel. Contain-outside and alpha < 128 are null.
 */
export function samplePixelColor(
  buffer: RgbaBuffer,
  canvas: { width: number; height: number },
  fit: ImageFit,
  x: number,
  y: number
): string | null {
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
    return null;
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
  if (a < 128) return null;
  return `#${hexByte(r)}${hexByte(g)}${hexByte(b)}`;
}
