import { getTemplateDrawRadius } from './drawRadius.js';
import type { TemplateDocument, TemplateDrawStep } from './types.js';

export interface TemplatePathPoint {
  x: number;
  y: number;
}

interface AffineMatrix {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
}

function identityMatrix(): AffineMatrix {
  return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
}

function rotateMatrix(matrix: AffineMatrix, radians: number): AffineMatrix {
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);

  return {
    a: matrix.a * cos + matrix.c * sin,
    b: matrix.b * cos + matrix.d * sin,
    c: -matrix.a * sin + matrix.c * cos,
    d: -matrix.b * sin + matrix.d * cos,
    e: matrix.e,
    f: matrix.f
  };
}

function applyMatrix(matrix: AffineMatrix, x: number, y: number): TemplatePathPoint {
  return {
    x: matrix.a * x + matrix.c * y + matrix.e,
    y: matrix.b * x + matrix.d * y + matrix.f
  };
}

function resolveLineToY(radius: number, inset: number, yFactor: TemplateDrawStep['yFactor']): number {
  const multiplier = yFactor === 'inset' ? inset : yFactor ?? 1;
  return -radius * multiplier;
}

/** Trace template draw steps into a closed polygon (canvas 2D semantics). */
export function traceTemplatePathPoints(
  document: Pick<TemplateDocument, 'size' | 'inset' | 'rotationDeg' | 'steps'>
): TemplatePathPoint[] {
  const radius = getTemplateDrawRadius(document.size);
  let matrix = rotateMatrix(identityMatrix(), (document.rotationDeg * Math.PI) / 180);
  const points: TemplatePathPoint[] = [];

  for (const step of document.steps) {
    if (!step.visible) {
      continue;
    }

    if (step.type === 'lineTo') {
      const localX = step.x ?? 0;
      const localY = resolveLineToY(radius, document.inset, step.yFactor);
      points.push(applyMatrix(matrix, localX, localY));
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
