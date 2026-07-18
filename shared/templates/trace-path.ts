import { flattenTemplatePathPoints } from './executePath.js';
import type { TemplateLayerDrawParams } from './types.js';

export type { TemplatePathPoint } from './pathPoint.js';

/** Trace template draw steps into a closed polygon (canvas 2D semantics). */
export function traceTemplatePathPoints(
  document: TemplateLayerDrawParams
) {
  return flattenTemplatePathPoints(document);
}
