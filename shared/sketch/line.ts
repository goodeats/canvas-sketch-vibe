import type { LayerFrameBasis } from './frame.js';
import { resolveLayerFrameBasisDimensions } from './frame.js';
import type { LineBasis, LineFormat, SketchParams } from './types.js';

export function isLineFormat(value: unknown): value is LineFormat {
  return value === 'pixel' || value === 'percent';
}

export function isLineBasis(value: unknown): value is LineBasis {
  return (
    value === 'size' ||
    value === 'canvasWidth' ||
    value === 'canvasHeight' ||
    value === 'width' ||
    value === 'height'
  );
}

/** Resolve the basis length used for percent → pixel line width conversion. */
export function getLineBasisLength(
  params: SketchParams,
  triangleSize: number,
  layerFrame?: LayerFrameBasis
): number {
  const frame = resolveLayerFrameBasisDimensions(params, layerFrame);

  switch (params.lineBasis) {
    case 'size':
      return triangleSize;
    case 'canvasWidth':
      return params.canvasWidth;
    case 'canvasHeight':
      return params.canvasHeight;
    case 'width':
      return frame.width;
    case 'height':
      return frame.height;
    default:
      return triangleSize;
  }
}

/** Convert line width param (px or %) to pixels. Returns 0 when width is disabled. */
export function resolveLineWidthInPixels(
  params: SketchParams,
  triangleSize: number,
  layerFrame?: LayerFrameBasis
): number {
  if (params.lineWidth <= 0) {
    return 0;
  }

  if (params.lineFormat === 'pixel') {
    return params.lineWidth;
  }

  return getLineBasisLength(params, triangleSize, layerFrame) * (params.lineWidth / 100);
}
