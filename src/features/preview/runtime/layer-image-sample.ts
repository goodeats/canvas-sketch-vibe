import { applyToneHex, pixelConditionMatches, srgb8ToOklab } from '@canvas-sketch-vibe/triangle-core/tone';
import {
  buildSampleImageData,
  DEFAULT_IMAGE_FIT,
  layerHasVisibleSourceImages,
  type PixelSampleBuffer,
  resolveImageDrawRect,
  resolveLayerFramePixels,
  resolveLayerSourceImages,
  resolveTriangleFillColor,
  resolveTriangleStrokeColor,
  type SketchDocument,
  type SketchLayer,
  type SketchParams,
  type SketchTone,
  sampleToHex,
  sketchAssetUrl,
  sketchToSampleCoords,
  visibleLayerSourceImages
} from '@shared/sketch';
import { loadSketchImage } from './load-sketch-image';

function hexToRgbaPixel(hex: string) {
  const value = hex.trim().replace(/^#/, '');
  const expanded =
    value.length === 3 ? [...value].map((character) => `${character}${character}`).join('') : value;
  const channel = (start: number) => {
    const parsed = Number.parseInt(expanded.slice(start, start + 2), 16);
    return Number.isFinite(parsed) ? parsed : 0;
  };
  const alpha = expanded.length >= 8 ? channel(6) : 255;

  return { r: channel(0), g: channel(2), b: channel(4), a: alpha };
}

/** True when a sampled `#rrggbb` pixel satisfies the tone's `when` condition. */
export function toneMatchesSample(sampleHex: string, tone: SketchTone): boolean {
  return pixelConditionMatches(
    hexToRgbaPixel(sampleHex),
    tone.when as Parameters<typeof pixelConditionMatches>[1]
  );
}

/** Shift one resolved color by the tone, using triangle-core's OKLCH maths. */
export function applyToneToSampledHex(color: string, tone: SketchTone, sampleHex: string): string {
  const amount = Number(tone.amount);
  if (!Number.isFinite(amount) || amount === 0 || !toneMatchesSample(sampleHex, tone)) {
    return color;
  }

  const pixelL = srgb8ToOklab(hexToRgbaPixel(sampleHex)).l;
  return applyToneHex(color, tone.mode ?? 'shift', amount, pixelL);
}

function applyToneToTriangle(
  triangle: { color: string; strokeColor?: string },
  tone: SketchTone,
  pixelHex: string
): void {
  const amount = Number(tone.amount);
  if (!Number.isFinite(amount) || amount === 0 || !toneMatchesSample(pixelHex, tone)) {
    return;
  }

  const pixelL = srgb8ToOklab(hexToRgbaPixel(pixelHex)).l;
  const mode = tone.mode ?? 'shift';
  const targets = tone.targets ?? ['fill'];

  if (targets.includes('fill')) {
    triangle.color = applyToneHex(triangle.color, mode, amount, pixelL);
  }
  if (targets.includes('stroke') && triangle.strokeColor) {
    triangle.strokeColor = applyToneHex(triangle.strokeColor, mode, amount, pixelL);
  }
}

export function layerNeedsPixelSampling(
  layer: SketchLayer,
  params: Pick<SketchParams, 'fillBasis' | 'strokeBasis'>
): boolean {
  if (!layerHasVisibleSourceImages(layer)) {
    return false;
  }

  return params.fillBasis === 'pixel' || params.strokeBasis === 'pixel';
}

export async function buildLayerSampleBuffer(
  layer: SketchLayer,
  params: Pick<SketchParams, 'canvasWidth' | 'canvasHeight'>
): Promise<PixelSampleBuffer | null> {
  const stack = visibleLayerSourceImages(resolveLayerSourceImages(layer));
  if (stack.length === 0) {
    return null;
  }

  const frame = resolveLayerFramePixels(params, layer);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(frame.width));
  canvas.height = Math.max(1, Math.round(frame.height));

  const context = canvas.getContext('2d');
  if (!context) {
    return null;
  }

  const fit = layer.imageFit ?? DEFAULT_IMAGE_FIT;

  for (const entry of stack) {
    const image = await loadSketchImage(sketchAssetUrl(entry.path));
    const drawRect = resolveImageDrawRect({
      boxWidth: canvas.width,
      boxHeight: canvas.height,
      imageWidth: entry.width,
      imageHeight: entry.height,
      fit
    });

    context.globalAlpha = entry.opacity ?? 1;
    context.drawImage(image, drawRect.x, drawRect.y, drawRect.width, drawRect.height);
  }

  context.globalAlpha = 1;
  return buildSampleImageData({ ctx: context });
}

export function resolvePixelHexAtSketchPosition(
  sketchX: number,
  sketchY: number,
  params: Pick<SketchParams, 'canvasWidth' | 'canvasHeight'>,
  layer: SketchLayer,
  sampleBuffer: PixelSampleBuffer
): string {
  const frame = resolveLayerFramePixels(params, layer);
  const { x, y } = sketchToSampleCoords(sketchX, sketchY, frame, params.canvasWidth, params.canvasHeight);

  return sampleToHex(sampleBuffer, Math.round(x), Math.round(y));
}

export async function loadSampleBuffersForSketch(
  sketch: SketchDocument,
  layerParamsById: Map<string, SketchParams>
): Promise<Map<string, PixelSampleBuffer>> {
  const buffers = new Map<string, PixelSampleBuffer>();
  const layers = sketch.layers ?? [];

  await Promise.all(
    layers.map(async (layer) => {
      const params = layerParamsById.get(layer.id);
      if (!params || !layerNeedsPixelSampling(layer, params)) {
        return;
      }

      const buffer = await buildLayerSampleBuffer(layer, params);
      if (buffer) {
        buffers.set(layer.id, buffer);
      }
    })
  );

  return buffers;
}

export function applyPixelColorsToTriangle(
  triangle: { x: number; y: number; color: string; strokeColor?: string; lineWidth?: number },
  params: SketchParams,
  layer: SketchLayer,
  index: number,
  sampleBuffer: PixelSampleBuffer | undefined,
  random: () => number,
  pixelHexOverride?: string
): void {
  const pixelHex =
    pixelHexOverride ??
    (sampleBuffer
      ? resolvePixelHexAtSketchPosition(triangle.x, triangle.y, params, layer, sampleBuffer)
      : undefined);

  if (params.fillBasis === 'pixel') {
    triangle.color = resolveTriangleFillColor(index, params, random, { pixelHex });
  }

  if (params.strokeBasis === 'pixel' && triangle.lineWidth && triangle.lineWidth > 0) {
    triangle.strokeColor = resolveTriangleStrokeColor(index, params, random, { pixelHex });
  }

  if (layer.tone && pixelHex) {
    applyToneToTriangle(triangle, layer.tone, pixelHex);
  }
}
