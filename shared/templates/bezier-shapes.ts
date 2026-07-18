import type { TemplateDrawStep, TemplateLayerShape } from './types.js';

export type BezierShapeKind = 'teardrop';

export interface BezierShapeDetection {
  kind: BezierShapeKind;
}

const COORD_PRECISION = 100;

function roundCoord(value: number): number {
  return Math.round(value * COORD_PRECISION) / COORD_PRECISION;
}

function pushMoveTo(steps: TemplateDrawStep[], id: string, x: number, y: number): void {
  steps.push({ id, type: 'moveTo', visible: true, x: roundCoord(x), y: roundCoord(y) });
}

function pushBezierTo(
  steps: TemplateDrawStep[],
  id: string,
  cp1x: number,
  cp1y: number,
  cp2x: number,
  cp2y: number,
  x: number,
  y: number
): void {
  steps.push({
    id,
    type: 'bezierTo',
    visible: true,
    cp1x: roundCoord(cp1x),
    cp1y: roundCoord(cp1y),
    cp2x: roundCoord(cp2x),
    cp2y: roundCoord(cp2y),
    x: roundCoord(x),
    y: roundCoord(y)
  });
}

function stepsMatchBezierShape(steps: TemplateDrawStep[], expected: TemplateDrawStep[]): boolean {
  if (steps.length !== expected.length) {
    return false;
  }

  return steps.every((step, index) => {
    const ref = expected[index];

    if (step.type !== ref.type || step.visible !== ref.visible) {
      return false;
    }

    if (step.type === 'closePath') {
      return true;
    }

    const keys = ['x', 'y', 'cp1x', 'cp1y', 'cp2x', 'cp2y'] as const;

    return keys.every((key) => {
      const value = step[key];
      const reference = ref[key];

      if (value === undefined && reference === undefined) {
        return true;
      }

      if (typeof value !== 'number' || typeof reference !== 'number') {
        return value === reference;
      }

      return roundCoord(value) === roundCoord(reference);
    });
  });
}

/** Asymmetric teardrop — single smooth loop, good bezier tuning reference. */
export function buildTeardropDrawSteps(): TemplateDrawStep[] {
  const steps: TemplateDrawStep[] = [];

  pushMoveTo(steps, 'td-move-top', 0, -1);
  pushBezierTo(steps, 'td-right', 0.72, -0.55, 0.78, 0.35, 0, 0.92);
  pushBezierTo(steps, 'td-left', -0.78, 0.35, -0.72, -0.55, 0, -1);
  steps.push({ id: 'td-close', type: 'closePath', visible: true });
  return steps;
}

export function isTeardropDrawSteps(steps: TemplateDrawStep[]): boolean {
  return stepsMatchBezierShape(steps, buildTeardropDrawSteps());
}

export function detectBezierShape(shape: TemplateLayerShape): BezierShapeDetection | null {
  if (isTeardropDrawSteps(shape.steps)) {
    return { kind: 'teardrop' };
  }

  return null;
}

export function formatBezierShapeSummary(detection: BezierShapeDetection): string {
  if (detection.kind === 'teardrop') {
    return '2 curves · top to bottom';
  }

  return '';
}

export function rebuildBezierShapeSteps(
  _shape: TemplateLayerShape,
  detection: BezierShapeDetection
): TemplateDrawStep[] {
  if (detection.kind === 'teardrop') {
    return buildTeardropDrawSteps();
  }

  return [];
}
