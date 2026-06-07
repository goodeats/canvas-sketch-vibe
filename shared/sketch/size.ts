import type { SizeBasis, SizeFormat, SketchParams } from './types.js';

export function isSizeFormat(value: unknown): value is SizeFormat {
  return value === 'pixel' || value === 'percent';
}

export function isSizeBasis(value: unknown): value is SizeBasis {
  return (
    value === 'canvasWidth' ||
    value === 'canvasHeight' ||
    value === 'width' ||
    value === 'height'
  );
}

/** Resolve the basis edge length used for percent → pixel conversion. */
export function getSizeBasisLength(params: SketchParams): number {
  switch (params.sizeBasis) {
    case 'canvasWidth':
      return params.canvasWidth;
    case 'canvasHeight':
      return params.canvasHeight;
    case 'width':
      return params.canvasWidth;
    case 'height':
      return params.canvasHeight;
    default:
      return params.canvasHeight;
  }
}

/** Convert a size param value (px or %) to pixels for triangle generation. */
export function resolveSizeInPixels(value: number, params: SketchParams): number {
  if (params.sizeFormat === 'pixel') {
    return value;
  }

  return getSizeBasisLength(params) * (value / 100);
}

export function resolveSizeRangeInPixels(params: SketchParams): { min: number; max: number } {
  return {
    min: resolveSizeInPixels(params.sizeMin, params),
    max: resolveSizeInPixels(params.sizeMax, params)
  };
}
