import type { TemplateDrawCommandType, TemplateDrawStep } from './types.js';

export function createTemplateDrawStep(type: TemplateDrawCommandType, id?: string): TemplateDrawStep {
  const stepId = id ?? `step-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  if (type === 'lineTo') {
    return { id: stepId, type, visible: true, x: 0, yFactor: 1 };
  }

  if (type === 'rotate') {
    return { id: stepId, type, visible: true, angleRad: Math.PI / 3 };
  }

  return { id: stepId, type: 'closePath', visible: true };
}

/** Unrolled circumcircle walk from draw-layer-item-template-triangle.service.ts */
export function buildTriangleDrawSteps(sides: number): TemplateDrawStep[] {
  const stepAngle = Math.PI / sides;
  const steps: TemplateDrawStep[] = [];

  for (let i = 0; i < sides; i++) {
    steps.push({
      id: `tri-${i}-vertex`,
      type: 'lineTo',
      visible: true,
      x: 0,
      yFactor: 1
    });
    steps.push({
      id: `tri-${i}-rotate-a`,
      type: 'rotate',
      visible: true,
      angleRad: stepAngle
    });
    steps.push({
      id: `tri-${i}-inset`,
      type: 'lineTo',
      visible: true,
      x: 0,
      yFactor: 'inset'
    });
    steps.push({
      id: `tri-${i}-rotate-b`,
      type: 'rotate',
      visible: true,
      angleRad: stepAngle
    });
  }

  steps.push({ id: 'tri-close', type: 'closePath', visible: true });
  return steps;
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
