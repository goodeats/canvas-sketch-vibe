import type { FramePixels } from './frame.js';
import { resolveGridPosition, resolveTriangleCount } from './layout.js';
import type { SketchParams } from './types.js';

/** Minimal ImageData shape (avoids DOM lib in server typecheck). */
export interface PixelSampleBuffer {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

export interface SampleCoords {
  x: number;
  y: number;
}

export interface BuildSampleImageDataInput {
  /** Offscreen 2D context sized to the layer frame (Phase 3 consumer draws the image here). */
  ctx: {
    canvas: { width: number; height: number };
    getImageData(x: number, y: number, width: number, height: number): PixelSampleBuffer;
  };
}

/** Clamp sample coordinates to valid ImageData indices (pppaaattt edge behavior). */
export function clampSampleCoords(
  x: number,
  y: number,
  width: number,
  height: number
): SampleCoords {
  let clampedX = x;
  let clampedY = y;

  if (clampedX < 0) {
    clampedX = 0;
  }
  if (clampedX >= width) {
    clampedX = width - 1;
  }
  if (clampedY < 0) {
    clampedY = 0;
  }
  if (clampedY >= height) {
    clampedY = height - 1;
  }

  return { x: clampedX, y: clampedY };
}

/** Read RGBA at integer pixel coords from a buffer (caller must clamp first). */
export function sampleImageDataAt(imageData: PixelSampleBuffer, x: number, y: number): Uint8ClampedArray {
  const { width, data } = imageData;
  const index = (y * width + x) * 4;
  return data.subarray(index, index + 4);
}

function componentToHex(value: number): string {
  const hex = value.toString(16);
  return hex.length === 1 ? `0${hex}` : hex;
}

/** Convert RGB bytes to lowercase hex color (#rrggbb). */
export function rgbToHex(r: number, g: number, b: number): string {
  return `#${componentToHex(r)}${componentToHex(g)}${componentToHex(b)}`;
}

/** Sample a pixel from ImageData and return #rrggbb (edge-clamped). */
export function sampleToHex(imageData: PixelSampleBuffer, x: number, y: number): string {
  const { x: sx, y: sy } = clampSampleCoords(x, y, imageData.width, imageData.height);
  const rgba = sampleImageDataAt(imageData, sx, sy);
  return rgbToHex(rgba[0], rgba[1], rgba[2]);
}

/**
 * Convert centered sketch coords (origin center, Y up) to sample-buffer coords (top-left, Y down).
 *
 * Coordinate spaces:
 * - Sketch/preview triangles use centered origin with Y up (`sketchX`, `sketchY`).
 * - Layer frame and sample buffer use top-left origin with Y down (browser canvas).
 * - `frame.x` / `frame.y` are the frame top-left corner in sketch pixel space (Y down).
 *
 * Conversion: absX = sketchX + sketchWidth/2; absY = sketchHeight/2 - sketchY;
 * sampleX = absX - frame.x; sampleY = absY - frame.y.
 */
export function sketchToSampleCoords(
  sketchX: number,
  sketchY: number,
  frame: FramePixels,
  sketchWidth: number,
  sketchHeight: number
): SampleCoords {
  const absX = sketchX + sketchWidth / 2;
  const absY = sketchHeight / 2 - sketchY;
  return {
    x: absX - frame.x,
    y: absY - frame.y
  };
}

/** Snapshot the current offscreen frame buffer for per-triangle sampling (Phase 3). */
export function buildSampleImageData({ ctx }: BuildSampleImageDataInput): PixelSampleBuffer {
  const { width, height } = ctx.canvas;
  return ctx.getImageData(0, 0, width, height);
}

export interface BuildColorGridInput {
  sampleBuffer: PixelSampleBuffer;
  params: Pick<
    SketchParams,
    'layoutStyle' | 'layoutRows' | 'layoutColumns' | 'canvasWidth' | 'canvasHeight' | 'triangleCount'
  >;
  frame: FramePixels;
}

/**
 * Precompute sampled hex colors for each grid cell (Phase 6).
 * Use when `layoutStyle === 'grid'` to avoid per-triangle coordinate conversion.
 */
export function buildColorGrid({ sampleBuffer, params, frame }: BuildColorGridInput): string[] {
  const gridParams = params as SketchParams;
  const count = resolveTriangleCount(gridParams);
  const colors = new Array<string>(count);

  for (let index = 0; index < count; index += 1) {
    const { x, y } = resolveGridPosition(index, gridParams, frame);
    const { x: sampleX, y: sampleY } = sketchToSampleCoords(
      x,
      y,
      frame,
      params.canvasWidth,
      params.canvasHeight
    );
    colors[index] = sampleToHex(sampleBuffer, Math.round(sampleX), Math.round(sampleY));
  }

  return colors;
}
