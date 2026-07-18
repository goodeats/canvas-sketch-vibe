import { getTemplateDrawRadius } from './draw-radius.js';
import type { TemplateDrawStep, TemplateLayerDrawParams } from './types.js';
import type { TemplatePathPoint } from './path-point.js';

interface PolarMatrix {
  a: number;
  b: number;
  c: number;
  d: number;
}

function identityMatrix(): PolarMatrix {
  return { a: 1, b: 0, c: 0, d: 1 };
}

function rotateMatrix(matrix: PolarMatrix, radians: number): PolarMatrix {
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);

  return {
    a: matrix.a * cos + matrix.c * sin,
    b: matrix.b * cos + matrix.d * sin,
    c: -matrix.a * sin + matrix.c * cos,
    d: -matrix.b * sin + matrix.d * cos
  };
}

function applyPolarMatrix(matrix: PolarMatrix, x: number, y: number): TemplatePathPoint {
  return {
    x: matrix.a * x + matrix.c * y,
    y: matrix.b * x + matrix.d * y
  };
}

function resolveLineToY(radius: number, inset: number, yFactor: TemplateDrawStep['yFactor']): number {
  const multiplier = yFactor === 'inset' ? inset : yFactor ?? 1;
  return -radius * multiplier;
}

function rotatePoint(point: TemplatePathPoint, radians: number): TemplatePathPoint {
  if (radians === 0) {
    return point;
  }

  const cos = Math.cos(radians);
  const sin = Math.sin(radians);

  return {
    x: point.x * cos + point.y * sin,
    y: -point.x * sin + point.y * cos
  };
}

function scalePoint(point: TemplatePathPoint, radius: number): TemplatePathPoint {
  return { x: point.x * radius, y: point.y * radius };
}

function sampleCubicBezier(
  start: TemplatePathPoint,
  cp1: TemplatePathPoint,
  cp2: TemplatePathPoint,
  end: TemplatePathPoint,
  segments: number
): TemplatePathPoint[] {
  const points: TemplatePathPoint[] = [];

  for (let i = 1; i <= segments; i++) {
    const t = i / segments;
    const u = 1 - t;
    points.push({
      x:
        u * u * u * start.x +
        3 * u * u * t * cp1.x +
        3 * u * t * t * cp2.x +
        t * t * t * end.x,
      y:
        u * u * u * start.y +
        3 * u * u * t * cp1.y +
        3 * u * t * t * cp2.y +
        t * t * t * end.y
    });
  }

  return points;
}

function resolveAbsolutePoint(
  step: TemplateDrawStep,
  radius: number,
  rotationRad: number
): TemplatePathPoint | undefined {
  if (step.x === undefined || step.y === undefined) {
    return undefined;
  }

  return rotatePoint(scalePoint({ x: step.x, y: step.y }, radius), rotationRad);
}

function resolveControlPoint(
  step: TemplateDrawStep,
  radius: number,
  rotationRad: number,
  prefix: 'cp1' | 'cp2'
): TemplatePathPoint | undefined {
  const x = step[`${prefix}x`];
  const y = step[`${prefix}y`];

  if (x === undefined || y === undefined) {
    return undefined;
  }

  return rotatePoint(scalePoint({ x, y }, radius), rotationRad);
}

interface TemplatePathContext {
  beginPath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  bezierCurveTo(
    cp1x: number,
    cp1y: number,
    cp2x: number,
    cp2y: number,
    x: number,
    y: number
  ): void;
  closePath(): void;
}
export function applyTemplatePathSteps(
  ctx: TemplatePathContext,
  document: TemplateLayerDrawParams
): void {
  const radius = getTemplateDrawRadius(document.size);
  const rotationRad = (document.rotationDeg * Math.PI) / 180;
  let matrix = rotateMatrix(identityMatrix(), rotationRad);
  let current: TemplatePathPoint | undefined;
  let pathStarted = false;

  for (const step of document.steps) {
    if (!step.visible) {
      continue;
    }

    if (step.type === 'moveTo') {
      const point = resolveAbsolutePoint(step, radius, rotationRad);
      if (!point) {
        continue;
      }

      if (!pathStarted) {
        ctx.beginPath();
        pathStarted = true;
      }

      ctx.moveTo(point.x, point.y);
      current = point;
      continue;
    }

    if (step.type === 'lineToAbs') {
      const point = resolveAbsolutePoint(step, radius, rotationRad);
      if (!point) {
        continue;
      }

      if (!pathStarted) {
        ctx.beginPath();
        ctx.moveTo(point.x, point.y);
        pathStarted = true;
      } else {
        ctx.lineTo(point.x, point.y);
      }

      current = point;
      continue;
    }

    if (step.type === 'bezierTo') {
      const end = resolveAbsolutePoint(step, radius, rotationRad);
      const cp1 = resolveControlPoint(step, radius, rotationRad, 'cp1');
      const cp2 = resolveControlPoint(step, radius, rotationRad, 'cp2');

      if (!current || !end || !cp1 || !cp2) {
        continue;
      }

      if (!pathStarted) {
        ctx.beginPath();
        ctx.moveTo(current.x, current.y);
        pathStarted = true;
      }

      ctx.bezierCurveTo(cp1.x, cp1.y, cp2.x, cp2.y, end.x, end.y);
      current = end;
      continue;
    }

    if (step.type === 'lineTo') {
      const localX = step.x ?? 0;
      const localY = resolveLineToY(radius, document.inset, step.yFactor);
      const point = applyPolarMatrix(matrix, localX, localY);

      if (!pathStarted) {
        ctx.beginPath();
        ctx.moveTo(point.x, point.y);
        pathStarted = true;
      } else {
        ctx.lineTo(point.x, point.y);
      }

      current = point;
      continue;
    }

    if (step.type === 'rotate') {
      matrix = rotateMatrix(matrix, step.angleRad ?? 0);
      continue;
    }

    if (step.type === 'closePath' && pathStarted) {
      ctx.closePath();
    }
  }
}

export interface ExecuteTemplatePathOptions {
  bezierSegments?: number;
}

export interface TemplatePathSegmentBase {
  stepIndex: number;
  from: TemplatePathPoint;
}

export interface TemplateLineSegment extends TemplatePathSegmentBase {
  kind: 'line' | 'close';
  to: TemplatePathPoint;
}

export interface TemplateBezierSegment extends TemplatePathSegmentBase {
  kind: 'bezier';
  cp1: TemplatePathPoint;
  cp2: TemplatePathPoint;
  to: TemplatePathPoint;
}

export type TemplatePathSegment = TemplateLineSegment | TemplateBezierSegment;

/** Map each drawable step to the segment it adds to the path. */
export function traceTemplateStepSegments(
  document: TemplateLayerDrawParams
): TemplatePathSegment[] {
  const radius = getTemplateDrawRadius(document.size);
  const rotationRad = (document.rotationDeg * Math.PI) / 180;
  let matrix = rotateMatrix(identityMatrix(), rotationRad);
  const segments: TemplatePathSegment[] = [];
  let current: TemplatePathPoint | undefined;
  let subpathStart: TemplatePathPoint | undefined;
  let pathStarted = false;

  document.steps.forEach((step, stepIndex) => {
    if (!step.visible) {
      return;
    }

    if (step.type === 'moveTo') {
      const point = resolveAbsolutePoint(step, radius, rotationRad);
      if (!point) {
        return;
      }

      pathStarted = true;
      subpathStart = point;
      current = point;
      return;
    }

    if (step.type === 'lineToAbs') {
      const point = resolveAbsolutePoint(step, radius, rotationRad);
      if (!point) {
        return;
      }

      if (!pathStarted) {
        pathStarted = true;
        subpathStart = point;
        current = point;
        return;
      }

      if (current) {
        segments.push({ kind: 'line', stepIndex, from: current, to: point });
      }

      current = point;
      return;
    }

    if (step.type === 'bezierTo') {
      const end = resolveAbsolutePoint(step, radius, rotationRad);
      const cp1 = resolveControlPoint(step, radius, rotationRad, 'cp1');
      const cp2 = resolveControlPoint(step, radius, rotationRad, 'cp2');

      if (!current || !end || !cp1 || !cp2) {
        return;
      }

      if (!pathStarted) {
        pathStarted = true;
        subpathStart = current;
      }

      segments.push({ kind: 'bezier', stepIndex, from: current, cp1, cp2, to: end });
      current = end;
      return;
    }

    if (step.type === 'lineTo') {
      const localX = step.x ?? 0;
      const localY = resolveLineToY(radius, document.inset, step.yFactor);
      const point = applyPolarMatrix(matrix, localX, localY);

      if (!pathStarted) {
        pathStarted = true;
        subpathStart = point;
        current = point;
        return;
      }

      if (current) {
        segments.push({ kind: 'line', stepIndex, from: current, to: point });
      }

      current = point;
      return;
    }

    if (step.type === 'rotate') {
      matrix = rotateMatrix(matrix, step.angleRad ?? 0);
      return;
    }

    if (step.type === 'closePath' && current && subpathStart) {
      segments.push({ kind: 'close', stepIndex, from: current, to: subpathStart });
    }
  });

  return segments;
}

export function executeTemplatePathSteps(
  ctx: TemplatePathContext & {
    save(): void;
    restore(): void;
    translate(x: number, y: number): void;
  },
  document: TemplateLayerDrawParams,
  centerX: number,
  centerY: number
): void {
  ctx.save();
  ctx.translate(centerX, centerY);
  applyTemplatePathSteps(ctx, document);
  ctx.restore();
}

export function flattenTemplatePathPoints(
  document: TemplateLayerDrawParams,
  options: ExecuteTemplatePathOptions = {}
): TemplatePathPoint[] {
  const radius = getTemplateDrawRadius(document.size);
  const rotationRad = (document.rotationDeg * Math.PI) / 180;
  const bezierSegments = options.bezierSegments ?? 16;
  let matrix = rotateMatrix(identityMatrix(), rotationRad);
  const points: TemplatePathPoint[] = [];
  let current: TemplatePathPoint | undefined;

  for (const step of document.steps) {
    if (!step.visible) {
      continue;
    }

    if (step.type === 'moveTo') {
      const point = resolveAbsolutePoint(step, radius, rotationRad);
      if (!point) {
        continue;
      }

      points.length = 0;
      points.push(point);
      current = point;
      continue;
    }

    if (step.type === 'lineToAbs') {
      const point = resolveAbsolutePoint(step, radius, rotationRad);
      if (!point) {
        continue;
      }

      points.push(point);
      current = point;
      continue;
    }

    if (step.type === 'bezierTo') {
      const end = resolveAbsolutePoint(step, radius, rotationRad);
      const cp1 = resolveControlPoint(step, radius, rotationRad, 'cp1');
      const cp2 = resolveControlPoint(step, radius, rotationRad, 'cp2');

      if (!current || !end || !cp1 || !cp2) {
        continue;
      }

      points.push(...sampleCubicBezier(current, cp1, cp2, end, bezierSegments));
      current = end;
      continue;
    }

    if (step.type === 'lineTo') {
      const localX = step.x ?? 0;
      const localY = resolveLineToY(radius, document.inset, step.yFactor);
      const point = applyPolarMatrix(matrix, localX, localY);
      points.push(point);
      current = point;
      continue;
    }

    if (step.type === 'rotate') {
      matrix = rotateMatrix(matrix, step.angleRad ?? 0);
      continue;
    }

    if (step.type === 'closePath' && points.length > 0) {
      points.push({ ...points[0] });
    }
  }

  return points;
}
