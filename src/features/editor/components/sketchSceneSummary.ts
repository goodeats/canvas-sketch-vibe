import { layoutStyles, placementModes, sketchTypes } from '@shared/sketch';
import type { SketchParams, SketchType } from '@shared/sketch';

export function formatSketchSceneSummary(
  type: SketchType,
  params: Pick<SketchParams, 'layoutStyle' | 'placementMode'>
): string {
  const typeLabel = sketchTypes[type].label;
  const layoutLabel = layoutStyles[params.layoutStyle];
  const placementLabel = placementModes[params.placementMode];
  return `${typeLabel} · ${layoutLabel} · ${placementLabel}`;
}
