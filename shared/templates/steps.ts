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

export interface ArcStepOptions {
  idPrefix: string;
  /** 1 = clockwise, -1 = counter-clockwise in canvas space. */
  direction: 1 | -1;
  /** Number of full turns (0.5 = semicircle). */
  turns: number;
  segments: number;
  /** Multiplier on circumradius for arc chords. */
  radiusFactor: number;
}

function pushArcSteps(steps: TemplateDrawStep[], options: ArcStepOptions): void {
  const { idPrefix, direction, turns, segments, radiusFactor } = options;
  const angleStep = (direction * turns * 2 * Math.PI) / segments;

  for (let i = 0; i < segments; i++) {
    steps.push({
      id: `${idPrefix}-rot-${i}`,
      type: 'rotate',
      visible: true,
      angleRad: angleStep
    });
    steps.push({
      id: `${idPrefix}-line-${i}`,
      type: 'lineTo',
      visible: true,
      x: 0,
      yFactor: radiusFactor
    });
  }
}

/**
 * Equilateral triangle with a semicircle bowing off each sloped side and a short
 * line extending from the opposite end of each side (top stub + bottom corner tails).
 */
export function buildPretzelTriangleDrawSteps(): TemplateDrawStep[] {
  const side = Math.PI / 3;
  const cornerTurn = side / 2;
  const tailFactor = 0.24;
  const semicircle = { segments: 10, radiusFactor: 0.48 };
  const steps: TemplateDrawStep[] = [];

  // Top vertex.
  steps.push({ id: 'pz-top', type: 'lineTo', visible: true, x: 0, yFactor: 1 });

  // Stub out from the top — opposite end of both sloped sides.
  steps.push({ id: 'pz-top-tail-rot', type: 'rotate', visible: true, angleRad: -cornerTurn });
  steps.push({ id: 'pz-top-tail', type: 'lineTo', visible: true, x: 0, yFactor: tailFactor });
  steps.push({ id: 'pz-top-tail-back', type: 'rotate', visible: true, angleRad: cornerTurn });

  // Right sloped side → midpoint.
  steps.push({ id: 'pz-right-rot-a', type: 'rotate', visible: true, angleRad: side });
  steps.push({ id: 'pz-right-mid', type: 'lineTo', visible: true, x: 0, yFactor: 'inset' });

  // Semicircle bowing outward from the right edge.
  pushArcSteps(steps, {
    idPrefix: 'pz-right-arc',
    direction: 1,
    turns: 0.5,
    segments: semicircle.segments,
    radiusFactor: semicircle.radiusFactor
  });

  // Finish right side at bottom-right corner.
  steps.push({ id: 'pz-right-rot-b', type: 'rotate', visible: true, angleRad: side });
  steps.push({ id: 'pz-br', type: 'lineTo', visible: true, x: 0, yFactor: 1 });

  // Tail out from bottom-right (far end of the right sloped side).
  steps.push({ id: 'pz-br-tail-rot', type: 'rotate', visible: true, angleRad: cornerTurn });
  steps.push({ id: 'pz-br-tail', type: 'lineTo', visible: true, x: 0, yFactor: 1 + tailFactor });

  // Flat bottom edge (no semicircle).
  steps.push({ id: 'pz-bottom-rot-a', type: 'rotate', visible: true, angleRad: cornerTurn });
  steps.push({ id: 'pz-bottom-mid', type: 'lineTo', visible: true, x: 0, yFactor: 'inset' });
  steps.push({ id: 'pz-bottom-rot-b', type: 'rotate', visible: true, angleRad: side });
  steps.push({ id: 'pz-bl', type: 'lineTo', visible: true, x: 0, yFactor: 1 });

  // Tail out from bottom-left (far end of the left sloped side).
  steps.push({ id: 'pz-bl-tail-rot', type: 'rotate', visible: true, angleRad: cornerTurn });
  steps.push({ id: 'pz-bl-tail', type: 'lineTo', visible: true, x: 0, yFactor: 1 + tailFactor });

  // Left sloped side → midpoint.
  steps.push({ id: 'pz-left-rot-a', type: 'rotate', visible: true, angleRad: cornerTurn });
  steps.push({ id: 'pz-left-mid', type: 'lineTo', visible: true, x: 0, yFactor: 'inset' });

  // Semicircle bowing outward from the left edge.
  pushArcSteps(steps, {
    idPrefix: 'pz-left-arc',
    direction: -1,
    turns: 0.5,
    segments: semicircle.segments,
    radiusFactor: semicircle.radiusFactor
  });

  // Back up to the top vertex.
  steps.push({ id: 'pz-left-rot-b', type: 'rotate', visible: true, angleRad: side });
  steps.push({ id: 'pz-close', type: 'closePath', visible: true });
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
