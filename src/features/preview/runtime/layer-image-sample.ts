import {
  DEFAULT_IMAGE_FIT,
  buildSampleImageData,
  resolveImageDrawRect,
  layerHasVisibleSourceImages,
  resolveLayerFramePixels,
  resolveLayerSourceImages,
  resolveTriangleFillColor,
  resolveTriangleStrokeColor,
  sampleToHex,
  sketchAssetUrl,
  sketchToSampleCoords,
  visibleLayerSourceImages,
  type PixelSampleBuffer,
  type SketchDocument,
  type SketchLayer,
  type SketchParams
} from '@shared/sketch';
import { loadSketchImage } from './load-sketch-image';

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
  const { x, y } = sketchToSampleCoords(
    sketchX,
    sketchY,
    frame,
    params.canvasWidth,
    params.canvasHeight
  );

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
}
