import { paletteColorsForRender } from './palette.js';
import type { RandomFn } from './random.js';
import type { FillBasis, SketchParams } from './types.js';

export interface TriangleColorOptions {
  /** Pre-sampled hex when fillBasis/strokeBasis is `pixel` (from offscreen ImageData). */
  pixelHex?: string;
}

function randomHexColor(random: RandomFn): string {
  const value = Math.floor(random() * 0xffffff);
  return `#${value.toString(16).padStart(6, '0')}`;
}

function paletteIndex(index: number, length: number, reverse: boolean): number {
  if (length <= 0) {
    return 0;
  }

  const normalized = ((index % length) + length) % length;
  return reverse ? length - 1 - normalized : normalized;
}

/** Resolve triangle fill color from sketch params and triangle index. */
export function resolveTriangleFillColor(
  index: number,
  params: SketchParams,
  random: RandomFn = Math.random,
  options: TriangleColorOptions = {}
): string {
  const { fillBasis, fillColor } = params;

  if (fillBasis === 'pixel') {
    return options.pixelHex ?? fillColor;
  }

  const palette = paletteColorsForRender(params, fillColor);

  if (palette.length === 0) {
    return fillColor;
  }

  switch (fillBasis) {
    case 'defined':
      return fillColor;
    case 'random':
      return randomHexColor(random);
    case 'paletteSelected':
      return palette[0];
    case 'paletteRandom':
      return palette[Math.floor(random() * palette.length)];
    case 'paletteLoopReverse':
      return palette[paletteIndex(index, palette.length, true)];
    case 'paletteLoop':
    default:
      return palette[paletteIndex(index, palette.length, false)];
  }
}

export function isFillBasis(value: unknown): value is FillBasis {
  return (
    typeof value === 'string' &&
    value in
      {
        defined: true,
        random: true,
        paletteSelected: true,
        paletteRandom: true,
        paletteLoop: true,
        paletteLoopReverse: true,
        pixel: true
      }
  );
}
