export interface PathPoint {
  x: number;
  y: number;
}

export type TemplatePathPoint = PathPoint;

export function lerpPoint(a: PathPoint, b: PathPoint, amount: number): PathPoint {
  return {
    x: a.x + (b.x - a.x) * amount,
    y: a.y + (b.y - a.y) * amount
  };
}

export function addPoint(a: PathPoint, b: PathPoint): PathPoint {
  return { x: a.x + b.x, y: a.y + b.y };
}

export function scalePoint(point: PathPoint, scale: number): PathPoint {
  return { x: point.x * scale, y: point.y * scale };
}

/** Unit vector aimed from `from` to `to`. */
export function edgeUnit(from: PathPoint, to: PathPoint): PathPoint {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy) || 1;
  return { x: dx / length, y: dy / length };
}

/** Outward normal for a counter-clockwise triangle edge in canvas y-down space. */
export function outwardNormal(from: PathPoint, to: PathPoint): PathPoint {
  const unit = edgeUnit(from, to);
  return { x: unit.y, y: -unit.x };
}

export function offsetFromEdge(from: PathPoint, to: PathPoint, along: number, outward: number): PathPoint {
  const unit = edgeUnit(from, to);
  const normal = outwardNormal(from, to);
  return addPoint(addPoint(from, scalePoint(unit, along)), scalePoint(normal, outward));
}
