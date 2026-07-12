import type { LayerFrameBasis } from './frame.js';
import { resolveLayerFrameBasisDimensions } from './frame.js';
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
export function getSizeBasisLength(params: SketchParams, layerFrame?: LayerFrameBasis): number {
  const frame = resolveLayerFrameBasisDimensions(params, layerFrame);

  switch (params.sizeBasis) {
    case 'canvasWidth':
      return params.canvasWidth;
    case 'canvasHeight':
      return params.canvasHeight;
    case 'width':
      return frame.width;
    case 'height':
      return frame.height;
    default:
      return frame.height;
  }
}

/** Convert a size param value (px or %) to pixels for triangle generation. */
export function resolveSizeInPixels(
  value: number,
  params: SketchParams,
  layerFrame?: LayerFrameBasis
): number {
  if (params.sizeFormat === 'pixel') {
    return value;
  }

  return getSizeBasisLength(params, layerFrame) * (value / 100);
}

export function resolveSizeRangeInPixels(
  params: SketchParams,
  layerFrame?: LayerFrameBasis
): { min: number; max: number } {
  return {
    min: resolveSizeInPixels(params.sizeMin, params, layerFrame),
    max: resolveSizeInPixels(params.sizeMax, params, layerFrame)
  };
}
