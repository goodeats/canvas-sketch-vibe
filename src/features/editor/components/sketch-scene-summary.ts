import type { SketchDraft, SketchParams, SketchType } from '@shared/sketch';
import {
  layoutStyles,
  placementModes,
  resolveActiveLayerIndex,
  resolveLayerParams,
  sketchTypes
} from '@shared/sketch';

export function resolveSketchSceneSummary(
  sketch: Pick<SketchDraft, 'type' | 'params' | 'designRows'> & {
    layers?: SketchDraft['layers'];
    activeLayerId?: SketchDraft['activeLayerId'];
  }
): string {
  const layers = sketch.layers ?? [];
  const index = resolveActiveLayerIndex({
    layers,
    activeLayerId: sketch.activeLayerId ?? layers[0]?.id
  });
  const layer = layers[index];
  const params = layer
    ? resolveLayerParams(sketch.type, sketch.params, layer, sketch.designRows)
    : sketch.params;

  return formatSketchSceneSummary(sketch.type, params);
}

export function formatSketchSceneSummary(
  type: SketchType,
  params: Pick<SketchParams, 'layoutStyle' | 'placementMode'>
): string {
  const typeLabel = sketchTypes[type].label;
  const layoutLabel = layoutStyles[params.layoutStyle];
  const placementLabel = placementModes[params.placementMode];
  return `${typeLabel} · ${layoutLabel} · ${placementLabel}`;
}
