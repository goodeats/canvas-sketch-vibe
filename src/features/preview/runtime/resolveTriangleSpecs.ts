import {
  createSeededRandom,
  resolveLayerParams,
  resolveSizeRangeInPixels,
  resolveTriangleCount,
  resolveTriangleSeed,
  resolveVisibleLayers,
  sketchTypes
} from '@shared/sketch';
import type { ScriptTriangleSpec, SketchDocument } from '@shared/sketch';
import { resolveSketch } from '../model/resolveSketch';
import { buildGeneratedTriangle, randomRange } from './triangleGeneration';

export function resolveTriangleSpecs(sketch: SketchDocument): ScriptTriangleSpec[] {
  const resolved = resolveSketch(sketch);
  const { sketch: resolvedSketch, triangles } = resolved;
  const { canvasWidth, canvasHeight } = resolvedSketch.params;

  if (triangles) {
    return triangles;
  }

  const layers = resolveVisibleLayers(resolvedSketch);
  let triangleIndex = 0;

  return layers.flatMap((layer) => {
    const layerParams = resolveLayerParams(
      resolvedSketch.type,
      resolvedSketch.params,
      layer,
      resolvedSketch.designRows
    );

    const drawParams = {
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

    return Array.from({ length: resolveTriangleCount(drawParams) }, () => {
      const random = createSeededRandom(
        resolveTriangleSeed(resolvedSketch.id, layer.id, triangleIndex)
      );
      const depth = randomRange(drawParams.depthMin, drawParams.depthMax, random);
      const depthScale = sketchTypes[resolvedSketch.type].layered
        ? 0.7 + ((depth - drawParams.depthMin) / (drawParams.depthMax - drawParams.depthMin || 1)) * 0.55
        : 1;
      const { min: sizeMinPx, max: sizeMaxPx } = resolveSizeRangeInPixels(drawParams);
      const baseSize = randomRange(sizeMinPx, sizeMaxPx, random) * depthScale;
      const size = baseSize * randomRange(0.75, 1.35, random);
      const triangle = buildGeneratedTriangle(size, triangleIndex, drawParams, random);
      triangleIndex += 1;
      return triangle;
    });
  });
}
