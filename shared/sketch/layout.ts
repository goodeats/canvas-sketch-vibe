import type { FramePixels } from './frame.js';
import { resolveFullSketchFrame, resolveFrameSketchBounds } from './frame.js';
import { randomInRange, type RandomFn } from './random.js';
import type { LayoutStyle, SketchParams } from './types.js';

export function isLayoutStyle(value: unknown): value is LayoutStyle {
  return value === 'random' || value === 'grid';
}

/** Triangle count: grid uses rows × columns; random uses triangleCount. */
export function resolveTriangleCount(params: SketchParams): number {
  if (params.layoutStyle === 'grid') {
    return Math.max(1, params.layoutRows) * Math.max(1, params.layoutColumns);
  }

  return Math.max(1, params.triangleCount);
}

/** Grid cell position in centered canvas coordinates (edges align with frame). */
export function resolveGridPosition(
  index: number,
  params: SketchParams,
  frame?: FramePixels
): { x: number; y: number } {
  const placementFrame = frame ?? resolveFullSketchFrame(params.canvasWidth, params.canvasHeight);
  const rows = Math.max(1, params.layoutRows);
  const columns = Math.max(1, params.layoutColumns);
  const rowIndex = Math.floor(index / columns);
  const columnIndex = index % columns;

  const absX =
    columns <= 1
      ? placementFrame.x + placementFrame.width / 2
      : placementFrame.x + (columnIndex / (columns - 1)) * placementFrame.width;
  const absY =
    rows <= 1
      ? placementFrame.y + placementFrame.height / 2
      : placementFrame.y + (rowIndex / (rows - 1)) * placementFrame.height;

  return {
    x: absX - params.canvasWidth / 2,
    y: params.canvasHeight / 2 - absY
  };
}

/** Random position within a layer frame (scatter placement). */
export function resolveScatterPosition(
  params: SketchParams,
  frame: FramePixels,
  random: RandomFn
): { x: number; y: number } {
  const bounds = resolveFrameSketchBounds(frame, params.canvasWidth, params.canvasHeight);
  const centerX = (bounds.minX + bounds.maxX) / 2;
  const centerY = (bounds.minY + bounds.maxY) / 2;
  const halfWidth = ((bounds.maxX - bounds.minX) / 2) * params.spread;
  const halfHeight = ((bounds.maxY - bounds.minY) / 2) * params.spread;

  return {
    x: randomInRange(random, centerX - halfWidth, centerX + halfWidth),
    y: randomInRange(random, centerY - halfHeight, centerY + halfHeight)
  };
}

/** Horizontal band position constrained to a layer frame. */
export function resolveBandsPosition(
  params: SketchParams,
  frame: FramePixels,
  random: RandomFn
): { x: number; y: number } {
  const bandCount = Math.max(1, params.bandCount);
  const bounds = resolveFrameSketchBounds(frame, params.canvasWidth, params.canvasHeight);
  const bandIndex = Math.floor(random() * bandCount);
  const bandHeight = (bounds.maxY - bounds.minY) / bandCount;
  const centerX = (bounds.minX + bounds.maxX) / 2;
  const halfSpreadWidth = ((bounds.maxX - bounds.minX) / 2) * params.spread;
  const bandCenterY = bounds.minY + bandHeight * bandIndex + bandHeight * 0.5;
  const jitter = randomInRange(random, -bandHeight * 0.25, bandHeight * 0.25);

  return {
    x: randomInRange(random, centerX - halfSpreadWidth, centerX + halfSpreadWidth),
    y: bandCenterY + jitter
  };
}

/** Radial burst from the center of a layer frame. */
export function resolveBurstPosition(
  params: SketchParams,
  frame: FramePixels,
  random: RandomFn
): { x: number; y: number } {
  const bounds = resolveFrameSketchBounds(frame, params.canvasWidth, params.canvasHeight);
  const centerX = (bounds.minX + bounds.maxX) / 2;
  const centerY = (bounds.minY + bounds.maxY) / 2;
  const maxRadius =
    Math.min(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY) * 0.45 * params.spread;
  const radius = Math.pow(random(), 0.5) * maxRadius;
  const angle = randomInRange(random, 0, Math.PI * 2);

  return {
    x: centerX + Math.cos(angle) * radius,
    y: centerY + Math.sin(angle) * radius
  };
}
