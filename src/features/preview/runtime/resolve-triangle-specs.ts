import {
  buildColorGrid,
  createSeededRandom,
  resolveLayerFramePixels,
  resolveLayerParams,
  resolveSizeRangeInPixels,
  resolveTriangleCount,
  resolveTriangleSeed,
  resolveVisibleLayers,
  sketchTypes,
  type PixelSampleBuffer,
  type ScriptTriangleSpec,
  type SketchDocument,
  type SketchParams
} from '@shared/sketch';
import { resolveSketch } from '../model/resolve-sketch';
import {
  applyPixelColorsToTriangle,
  layerNeedsPixelSampling,
  loadSampleBuffersForSketch
} from './layer-image-sample';
import { buildGeneratedTriangle, randomRange } from './triangle-generation';

function buildDrawParams(
  resolvedSketch: SketchDocument,
  layerParams: SketchParams,
  canvasWidth: number,
  canvasHeight: number
): SketchParams {
  return {
    ...layerParams,
    canvasWidth,
    canvasHeight,
    backgroundTop: resolvedSketch.params.backgroundTop,
    backgroundBottom: resolvedSketch.params.backgroundBottom,
    accentColor: resolvedSketch.params.accentColor,
    fillColor: resolvedSketch.params.fillColor,
    ambientLight: resolvedSketch.params.ambientLight,
    keyLightIntensity: resolvedSketch.params.keyLightIntensity,
    fillLightIntensity: resolvedSketch.params.fillLightIntensity,
    fogNear: resolvedSketch.params.fogNear,
    fogFar: resolvedSketch.params.fogFar,
    driftSpeed: resolvedSketch.params.driftSpeed
  };
}

function generateTriangles(
  resolvedSketch: SketchDocument,
  sampleBuffers: Map<string, PixelSampleBuffer>
): ScriptTriangleSpec[] {
  const { canvasWidth, canvasHeight } = resolvedSketch.params;
  const layers = resolveVisibleLayers(resolvedSketch);
  let triangleIndex = 0;

  return layers.flatMap((layer) => {
    const layerParams = resolveLayerParams(
      resolvedSketch.type,
      resolvedSketch.params,
      layer,
      resolvedSketch.designRows
    );
    const drawParams = buildDrawParams(resolvedSketch, layerParams, canvasWidth, canvasHeight);
    const sampleBuffer = sampleBuffers.get(layer.id);
    const placementFrame = resolveLayerFramePixels(drawParams, layer);
    const triangleCount = resolveTriangleCount(drawParams);
    const usesPixelGrid =
      drawParams.layoutStyle === 'grid' && layerNeedsPixelSampling(layer, drawParams) && sampleBuffer;
    const colorGrid = usesPixelGrid
      ? buildColorGrid({ sampleBuffer, params: drawParams, frame: placementFrame })
      : undefined;

    return Array.from({ length: triangleCount }, (_, localIndex) => {
      const random = createSeededRandom(
        resolveTriangleSeed(resolvedSketch.id, layer.id, triangleIndex)
      );
      const depth = randomRange(drawParams.depthMin, drawParams.depthMax, random);
      const depthScale = sketchTypes[resolvedSketch.type].layered
        ? 0.7 + ((depth - drawParams.depthMin) / (drawParams.depthMax - drawParams.depthMin || 1)) * 0.55
        : 1;
      const { min: sizeMinPx, max: sizeMaxPx } = resolveSizeRangeInPixels(drawParams, placementFrame);
      const baseSize = randomRange(sizeMinPx, sizeMaxPx, random) * depthScale;
      const size = baseSize * randomRange(0.75, 1.35, random);
      const positionIndex = drawParams.layoutStyle === 'grid' ? localIndex : triangleIndex;
      const triangle = buildGeneratedTriangle(size, positionIndex, drawParams, random, placementFrame);

      if (layerNeedsPixelSampling(layer, drawParams)) {
        applyPixelColorsToTriangle(
          triangle,
          drawParams,
          layer,
          triangleIndex,
          sampleBuffer,
          random,
          colorGrid?.[localIndex]
        );
      }

      triangleIndex += 1;
      return triangle;
    });
  });
}

export function resolveTriangleSpecs(sketch: SketchDocument): ScriptTriangleSpec[] {
  const resolved = resolveSketch(sketch);
  if (resolved.triangles) {
    return resolved.triangles;
  }

  return generateTriangles(resolved.sketch, new Map());
}

export async function resolveTriangleSpecsAsync(sketch: SketchDocument): Promise<ScriptTriangleSpec[]> {
  const resolved = resolveSketch(sketch);
  if (resolved.triangles) {
    return resolved.triangles;
  }

  const layers = resolveVisibleLayers(resolved.sketch);
  const layerParamsById = new Map(
    layers.map((layer) => [
      layer.id,
      resolveLayerParams(
        resolved.sketch.type,
        resolved.sketch.params,
        layer,
        resolved.sketch.designRows
      )
    ])
  );

  const sampleBuffers = await loadSampleBuffersForSketch(resolved.sketch, layerParamsById);
  return generateTriangles(resolved.sketch, sampleBuffers);
}

/** Test and tooling hook: resolve triangles with pre-built sample buffers (no image fetch). */
export function resolveTriangleSpecsWithSampleBuffers(
  sketch: SketchDocument,
  sampleBuffers: Map<string, PixelSampleBuffer>
): ScriptTriangleSpec[] {
  const resolved = resolveSketch(sketch);
  if (resolved.triangles) {
    return resolved.triangles;
  }

  return generateTriangles(resolved.sketch, sampleBuffers);
}
