/** Number of vertices on an equilateral triangle drawn from its circumcircle. */
export const EQUILATERAL_TRIANGLE_SIDES = 3;

/** Circumradius for an equilateral triangle with the given side length (pppaaattt model). */
export function getEquilateralCircumradius(sideLength: number): number {
  return sideLength / Math.sqrt(3);
}

/**
 * Flat equilateral triangle centered at the origin with its normal on +Z.
 * Walks the circumcircle in π/3 steps, matching the old pppaaattt canvas template.
 */
export function getEquilateralTriangleVertices(sideLength: number): Float32Array {
  const radius = getEquilateralCircumradius(sideLength);
  const step = (2 * Math.PI) / EQUILATERAL_TRIANGLE_SIDES;
  const vertices = new Float32Array(EQUILATERAL_TRIANGLE_SIDES * 3);

  for (let i = 0; i < EQUILATERAL_TRIANGLE_SIDES; i++) {
    const angle = Math.PI / 2 + i * step;
    vertices[i * 3] = radius * Math.cos(angle);
    vertices[i * 3 + 1] = radius * Math.sin(angle);
    vertices[i * 3 + 2] = 0;
  }

  return vertices;
}

export function distance2D(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}
