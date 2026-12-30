import { z } from 'zod';

// Coordinates use the original triangle's circumradius as one unit.
type Point = (x: number, y: number) => string;
const normalized: Point = (x, y) => `${x},${y}`;
function polygon(sides: number, radius: number, point: Point) {
  return (
    'M' +
    Array.from({ length: sides }, (_, i) => {
      const angle = (2 * Math.PI * i) / sides;
      return point(radius * Math.sin(angle), -radius * Math.cos(angle));
    }).join('L') +
    'Z'
  );
}

const nestedParams = z.strictObject({
  count: z.int().min(2).max(16),
  inset: z.number().gt(0).lt(1).describe('Total fractional radius reduction to the innermost triangle')
});
const chevronParams = z.strictObject({ thickness: z.number().gt(0).lt(1) });
const polygonParams = z.strictObject({ sides: z.int().min(3).max(64) });

export const nested = {
  id: 'nested-triangle',
  params: nestedParams,
  toPath({ count, inset }: z.infer<typeof nestedParams>, point = normalized) {
    return Array.from({ length: count }, (_, i) => polygon(3, 1 - (inset * i) / (count - 1), point)).join('');
  }
} as const;
export const chevron = {
  id: 'chevron',
  params: chevronParams,
  toPath({ thickness }: z.infer<typeof chevronParams>, point = normalized) {
    const h = thickness * 1.5;
    const w = Math.sqrt(3) / 2;
    return (
      'M' +
      [
        point(0, -1),
        point(w, 0.5 - h),
        point(w, 0.5),
        point(0, h - 1),
        point(-w, 0.5),
        point(-w, 0.5 - h)
      ].join('L') +
      'Z'
    );
  }
} as const;
export const regular = {
  id: 'regular-polygon',
  params: polygonParams,
  toPath({ sides }: z.infer<typeof polygonParams>, point = normalized) {
    return polygon(sides, 1, point);
  }
} as const;
export const shapes = [nested, chevron, regular] as const;
