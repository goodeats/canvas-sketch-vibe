import { resolveLayerParams } from './layer-overrides.js';
import { layerHasVisibleSourceImages } from './source-images.js';
import type { SketchDraft } from './types.js';

/** Layers using pixel fill/stroke must have a source image (Phase 5 save guard). */
export function validatePixelSamplingLayers(draft: SketchDraft): string[] {
  const errors: string[] = [];

  for (const layer of draft.layers ?? []) {
    if (!layer.visible) {
      continue;
    }

    const params = resolveLayerParams(draft.type, draft.params, layer, draft.designRows);
    const needsImage = params.fillBasis === 'pixel' || params.strokeBasis === 'pixel';

    if (needsImage && !layerHasVisibleSourceImages(layer)) {
      errors.push(`Layer “${layer.name}” uses pixel sampling but has no source image.`);
    }
  }

  return errors;
}
