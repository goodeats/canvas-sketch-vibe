import type { TriangleColorOptions } from './fill-color.js';
import { paletteColorsForRender } from './palette.js';
import type { RandomFn } from './random.js';
import type { SketchParams, StrokeBasis } from './types.js';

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

/** Resolve triangle stroke color from sketch params and triangle index. */
export function resolveTriangleStrokeColor(
  index: number,
  params: SketchParams,
  random: RandomFn = Math.random,
  options: TriangleColorOptions = {}
): string {
  const { strokeBasis, strokeColor } = params;

  if (strokeBasis === 'pixel') {
    return options.pixelHex ?? strokeColor;
  }

  const palette = paletteColorsForRender(params, strokeColor);

  if (palette.length === 0) {
    return strokeColor;
  }

  switch (strokeBasis) {
    case 'defined':
      return strokeColor;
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

export function isStrokeBasis(value: unknown): value is StrokeBasis {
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
