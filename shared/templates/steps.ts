import { buildPolygonDrawSteps } from './shapes.js';
import type { TemplateDrawCommandType, TemplateDrawStep } from './types.js';

export {
  buildPretzelStage0DrawSteps,
  buildPretzelStage1DrawSteps,
  buildPretzelTriangleDrawSteps
} from './pretzel-path.js';

export function createTemplateDrawStep(type: TemplateDrawCommandType, id?: string): TemplateDrawStep {
  const stepId = id ?? `step-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  if (type === 'lineTo') {
    return { id: stepId, type, visible: true, x: 0, yFactor: 1 };
  }

  if (type === 'rotate') {
    return { id: stepId, type, visible: true, angleRad: Math.PI / 3 };
  }

  if (type === 'moveTo' || type === 'lineToAbs') {
    return { id: stepId, type, visible: true, x: 0, y: 0 };
  }

  if (type === 'bezierTo') {
    return {
      id: stepId,
      type,
      visible: true,
      cp1x: 0,
      cp1y: -0.5,
      cp2x: 0.5,
      cp2y: -0.5,
      x: 0.5,
      y: 0
    };
  }

  return { id: stepId, type: 'closePath', visible: true };
}

/** Unrolled circumcircle walk from draw-layer-item-template-triangle.service.ts */
export function buildTriangleDrawSteps(sides: number): TemplateDrawStep[] {
  return buildPolygonDrawSteps(sides);
}

/** Pretz — same circumcircle walk as equilateral (lineTo + rotate). */
export function buildPretzDrawSteps(sides = 3): TemplateDrawStep[] {
  return buildTriangleDrawSteps(sides);
}

export function moveTemplateDrawStep(
  steps: TemplateDrawStep[],
  fromIndex: number,
  direction: -1 | 1
): TemplateDrawStep[] {
  const toIndex = fromIndex + direction;
  if (toIndex < 0 || toIndex >= steps.length) {
    return steps;
  }

  const next = [...steps];
  const [item] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, item);
  return next;
}
