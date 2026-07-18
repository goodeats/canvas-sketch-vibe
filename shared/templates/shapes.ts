import type { TemplateDrawStep } from './types.js';
import { offsetFromEdge, type PathPoint } from './path-point.js';

/** Inner/outer radius ratio for a regular n-point star (circumcircle walk). */
export function starInnerFactor(points: number): number {
  return Math.sin(Math.PI / (2 * points)) / Math.sin((3 * Math.PI) / (2 * points));
}

/** Regular polygon via circumcircle walk — same model as equilateral. */
export function buildPolygonDrawSteps(sides: number): TemplateDrawStep[] {
  const stepAngle = Math.PI / sides;
  const steps: TemplateDrawStep[] = [];

  for (let i = 0; i < sides; i++) {
    steps.push({
      id: `poly-${i}-vertex`,
      type: 'lineTo',
      visible: true,
      x: 0,
      yFactor: 1
    });
    steps.push({
      id: `poly-${i}-rotate-a`,
      type: 'rotate',
      visible: true,
      angleRad: stepAngle
    });
    steps.push({
      id: `poly-${i}-inset`,
      type: 'lineTo',
      visible: true,
      x: 0,
      yFactor: 'inset'
    });
    steps.push({
      id: `poly-${i}-rotate-b`,
      type: 'rotate',
      visible: true,
      angleRad: stepAngle
    });
  }

  steps.push({ id: 'poly-close', type: 'closePath', visible: true });
  return steps;
}

/** Alternating outer/inner radii — classic star without absolute coordinates. */
export function buildStarDrawSteps(points: number, innerFactor: number): TemplateDrawStep[] {
  const stepAngle = Math.PI / points;
  const steps: TemplateDrawStep[] = [];

  for (let i = 0; i < points; i++) {
    steps.push({
      id: `star-${i}-outer`,
      type: 'lineTo',
      visible: true,
      x: 0,
      yFactor: 1
    });
    steps.push({
      id: `star-${i}-rotate-a`,
      type: 'rotate',
      visible: true,
      angleRad: stepAngle
    });
    steps.push({
      id: `star-${i}-inner`,
      type: 'lineTo',
      visible: true,
      x: 0,
      yFactor: innerFactor
    });
    steps.push({
      id: `star-${i}-rotate-b`,
      type: 'rotate',
      visible: true,
      angleRad: stepAngle
    });
  }

  steps.push({ id: 'star-close', type: 'closePath', visible: true });
  return steps;
}

function pushMoveTo(steps: TemplateDrawStep[], id: string, point: PathPoint): void {
  steps.push({ id, type: 'moveTo', visible: true, x: point.x, y: point.y });
}

function pushLineToAbs(steps: TemplateDrawStep[], id: string, point: PathPoint): void {
  steps.push({ id, type: 'lineToAbs', visible: true, x: point.x, y: point.y });
}

function pushBezierTo(
  steps: TemplateDrawStep[],
  id: string,
  cp1: PathPoint,
  cp2: PathPoint,
  end: PathPoint
): void {
  steps.push({
    id,
    type: 'bezierTo',
    visible: true,
    cp1x: cp1.x,
    cp1y: cp1.y,
    cp2x: cp2.x,
    cp2y: cp2.y,
    x: end.x,
    y: end.y
  });
}

/** Equilateral triangle with cubic corners — demonstrates absolute coords + beziers. */
export function buildRoundedTriangleDrawSteps(): TemplateDrawStep[] {
  const sqrt3 = Math.sqrt(3);
  const top: PathPoint = { x: 0, y: -1 };
  const bottomRight: PathPoint = { x: sqrt3 / 2, y: 0.5 };
  const bottomLeft: PathPoint = { x: -sqrt3 / 2, y: 0.5 };
  const bow = 0.22;
  const steps: TemplateDrawStep[] = [];

  pushMoveTo(steps, 'rt-move-top', top);
  pushBezierTo(
    steps,
    'rt-curve-right',
    offsetFromEdge(top, bottomRight, 0.35, bow),
    offsetFromEdge(top, bottomRight, 0.65, bow),
    bottomRight
  );
  pushBezierTo(
    steps,
    'rt-curve-base',
    offsetFromEdge(bottomRight, bottomLeft, 0.35, -bow * 0.35),
    offsetFromEdge(bottomRight, bottomLeft, 0.65, -bow * 0.35),
    bottomLeft
  );
  pushBezierTo(
    steps,
    'rt-curve-left',
    offsetFromEdge(bottomLeft, top, 0.35, bow),
    offsetFromEdge(bottomLeft, top, 0.65, bow),
    top
  );
  steps.push({ id: 'rt-close', type: 'closePath', visible: true });
  return steps;
}

/** Heraldic shield — straight base, mirrored cubic curves to a point. */
export function buildShieldDrawSteps(): TemplateDrawStep[] {
  const steps: TemplateDrawStep[] = [];

  pushMoveTo(steps, 'sh-move-bl', { x: -0.58, y: 0.48 });
  pushLineToAbs(steps, 'sh-line-br', { x: 0.58, y: 0.48 });
  pushBezierTo(
    steps,
    'sh-curve-right',
    { x: 0.58, y: -0.15 },
    { x: 0.28, y: -0.92 },
    { x: 0, y: -1.05 }
  );
  pushBezierTo(
    steps,
    'sh-curve-left',
    { x: -0.28, y: -0.92 },
    { x: -0.58, y: -0.15 },
    { x: -0.58, y: 0.48 }
  );
  steps.push({ id: 'sh-close', type: 'closePath', visible: true });
  return steps;
}

/** Eight-petal flower — repeating outward beziers from a ring. */
export function buildScallopFlowerDrawSteps(petals = 8): TemplateDrawStep[] {
  const steps: TemplateDrawStep[] = [];
  const ring = 0.42;
  const tip = 1;
  const cpPull = 0.55;

  for (let i = 0; i < petals; i++) {
    const angle = (i / petals) * Math.PI * 2 - Math.PI / 2;
    const nextAngle = ((i + 1) / petals) * Math.PI * 2 - Math.PI / 2;
    const midAngle = (angle + nextAngle) / 2;

    const start: PathPoint = {
      x: Math.cos(angle) * ring,
      y: Math.sin(angle) * ring
    };
    const end: PathPoint = {
      x: Math.cos(nextAngle) * ring,
      y: Math.sin(nextAngle) * ring
    };
    const peak: PathPoint = {
      x: Math.cos(midAngle) * tip,
      y: Math.sin(midAngle) * tip
    };
    const cp1: PathPoint = {
      x: start.x + (peak.x - start.x) * cpPull,
      y: start.y + (peak.y - start.y) * cpPull
    };
    const cp2: PathPoint = {
      x: end.x + (peak.x - end.x) * cpPull,
      y: end.y + (peak.y - end.y) * cpPull
    };

    if (i === 0) {
      pushMoveTo(steps, `fl-move-${i}`, start);
    }

    pushBezierTo(steps, `fl-petal-${i}`, cp1, cp2, end);
  }

  steps.push({ id: 'fl-close', type: 'closePath', visible: true });
  return steps;
}

/** Half-diagonal for a square rotated 45°: vertex distance on each axis = side ÷ √2. */
export function diamondSquareHalfDiagonal(side = Math.SQRT2): number {
  return side / Math.SQRT2;
}

function appendCircularArcBezier(
  steps: TemplateDrawStep[],
  id: string,
  from: PathPoint,
  to: PathPoint,
  center: PathPoint,
  radius: number,
  clockwise: boolean
): void {
  const a0 = Math.atan2(from.y - center.y, from.x - center.x);
  const a1 = Math.atan2(to.y - center.y, to.x - center.x);
  let sweep = a1 - a0;

  if (clockwise && sweep > 0) {
    sweep -= 2 * Math.PI;
  }

  if (!clockwise && sweep < 0) {
    sweep += 2 * Math.PI;
  }

  const k = (4 / 3) * Math.tan(Math.abs(sweep) / 4);
  const sign = sweep > 0 ? 1 : -1;
  const t0x = -Math.sin(a0) * sign;
  const t0y = Math.cos(a0) * sign;
  const t1x = -Math.sin(a1) * sign;
  const t1y = Math.cos(a1) * sign;

  pushBezierTo(
    steps,
    id,
    { x: from.x + t0x * k * radius, y: from.y + t0y * k * radius },
    { x: to.x - t1x * k * radius, y: to.y - t1y * k * radius },
    to
  );
}

/** Semicircle on chord `from→to`, bulging in the outward direction. */
function appendSemicircleArc(
  steps: TemplateDrawStep[],
  idBase: string,
  from: PathPoint,
  to: PathPoint,
  outwardX: number,
  outwardY: number
): void {
  const center = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  const radius = Math.hypot(to.x - from.x, to.y - from.y) / 2;
  const outwardLength = Math.hypot(outwardX, outwardY) || 1;
  const apex = {
    x: center.x + (outwardX / outwardLength) * radius,
    y: center.y + (outwardY / outwardLength) * radius
  };

  appendCircularArcBezier(steps, `${idBase}-a`, from, apex, center, radius, true);
  appendCircularArcBezier(steps, `${idBase}-b`, apex, to, center, radius, true);
}

/**
 * Perfect square rotated 45° (diamond). Side length in radius units; vertices sit at side ÷ √2
 * on each axis: (0, ±h), (±h, 0) where h = side / √2.
 */
export function buildDiamondSquareDrawSteps(side = Math.SQRT2): TemplateDrawStep[] {
  const h = diamondSquareHalfDiagonal(side);
  const steps: TemplateDrawStep[] = [];

  pushMoveTo(steps, 'sq-move-bottom', { x: 0, y: h });
  pushLineToAbs(steps, 'sq-line-right', { x: h, y: 0 });
  pushLineToAbs(steps, 'sq-line-top', { x: 0, y: -h });
  pushLineToAbs(steps, 'sq-line-left', { x: -h, y: 0 });
  steps.push({ id: 'sq-close', type: 'closePath', visible: true });
  return steps;
}

/**
 * Upper semicircle on the rotated square: diameter = left ↔ right vertices, arc peaks at the
 * top vertex (0, -h). This is the square's original top side after the 45° rotation.
 */
export function buildDiamondTopSemicircleSteps(side = Math.SQRT2): TemplateDrawStep[] {
  const h = diamondSquareHalfDiagonal(side);
  const steps: TemplateDrawStep[] = [];

  pushMoveTo(steps, 'top-arc-move-left', { x: -h, y: 0 });
  appendSemicircleArc(
    steps,
    'top-arc',
    { x: -h, y: 0 },
    { x: h, y: 0 },
    0,
    -1
  );
  return steps;
}

export { buildTeardropDrawSteps } from './bezier-shapes.js';
