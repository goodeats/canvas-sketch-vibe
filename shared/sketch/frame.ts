import type { SketchLayer, SketchParams } from './types.js';

export interface FramePixels {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const DEFAULT_FRAME_X = 0;
export const DEFAULT_FRAME_Y = 0;
export const DEFAULT_FRAME_WIDTH = 100;
export const DEFAULT_FRAME_HEIGHT = 100;

/** Full-sketch frame (100% box). */
export function resolveFullSketchFrame(canvasWidth: number, canvasHeight: number): FramePixels {
  return { x: 0, y: 0, width: canvasWidth, height: canvasHeight };
}

export interface FrameSketchBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/** Layer frame bounds in centered sketch coordinates (Y up). Used for scatter/grid placement. */
export function resolveFrameSketchBounds(
  frame: FramePixels,
  canvasWidth: number,
  canvasHeight: number
): FrameSketchBounds {
  return {
    minX: frame.x - canvasWidth / 2,
    maxX: frame.x + frame.width - canvasWidth / 2,
    minY: canvasHeight / 2 - (frame.y + frame.height),
    maxY: canvasHeight / 2 - frame.y
  };
}

/** Resolve layer frame percent fields to pixel rect on the sketch canvas (top-left, Y down). */
export function resolveLayerFramePixels(
  params: Pick<SketchParams, 'canvasWidth' | 'canvasHeight'>,
  layer: Pick<
    SketchLayer,
    'frameX' | 'frameY' | 'frameWidth' | 'frameHeight'
  >
): FramePixels {
  const { canvasWidth, canvasHeight } = params;
  const frameX = layer.frameX ?? DEFAULT_FRAME_X;
  const frameY = layer.frameY ?? DEFAULT_FRAME_Y;
  const frameWidth = layer.frameWidth ?? DEFAULT_FRAME_WIDTH;
  const frameHeight = layer.frameHeight ?? DEFAULT_FRAME_HEIGHT;

  return {
    x: (frameX / 100) * canvasWidth,
    y: (frameY / 100) * canvasHeight,
    width: (frameWidth / 100) * canvasWidth,
    height: (frameHeight / 100) * canvasHeight
  };
}
