import type { FieldDesign } from '../recipe/schema-v1.js';
import { fbmNoise2D, hashFieldSeed, smootherstep } from './noise.js';

const TAU = Math.PI * 2;

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/**
 * Normalized position along a direction, 0..1, measured in canvas coordinates.
 * angle is degrees clockwise from pointing up, matching designs.rotate. Angle 0
 * increases upward (0 at the bottom edge, 1 at the top), 180 increases downward,
 * and 90 increases left to right. Dividing by the largest corner projection keeps
 * every point of the unit square inside [0, 1].
 */
function directionPosition(angle: number, x: number, y: number): number {
  const radians = (angle * Math.PI) / 180;
  const sine = Math.sin(radians);
  const cosine = Math.cos(radians);
  const extent = Math.abs(sine) + Math.abs(cosine);
  if (extent === 0) return 0.5;
  const along = (x - 0.5) * sine - (y - 0.5) * cosine;
  return clamp01(0.5 + along / extent);
}

/** Distance from `centre` divided by the farthest canvas corner. */
function radialPosition(centre: { x: number; y: number }, x: number, y: number): number {
  const farthest = Math.max(
    Math.hypot(centre.x, centre.y),
    Math.hypot(1 - centre.x, centre.y),
    Math.hypot(centre.x, 1 - centre.y),
    Math.hypot(1 - centre.x, 1 - centre.y)
  );
  if (farthest === 0) return 0;
  return clamp01(Math.hypot(x - centre.x, y - centre.y) / farthest);
}

/** The field's normalized 0..1 sample before `range` maps it. */
function unitValue(field: FieldDesign, x: number, y: number, seed: string): number {
  switch (field.type) {
    case 'noise':
      return clamp01(fbmNoise2D(hashFieldSeed(seed), x * field.scale, y * field.scale, field.octaves));
    case 'radial':
      return radialPosition(field.centre, x, y);
    case 'linear':
      return directionPosition(field.angle, x, y);
    case 'wave': {
      const position = directionPosition(field.angle, x, y);
      // An eased wave treats phase 1 as exactly phase 0. Keep the old arithmetic for plain waves.
      const phase = field.easing === 'smootherstep' ? field.phase % 1 : field.phase;
      const unit = clamp01(0.5 + 0.5 * Math.sin(TAU * (field.frequency * position + phase)));
      return field.easing === 'smootherstep' ? clamp01(smootherstep(unit)) : unit;
    }
  }
}

/**
 * Sample a `designs.fields` entry at a point in **normalized canvas space**:
 * `x` and `y` are 0 at the top-left and 1 at the bottom-right. Points outside that
 * square are allowed; radial, linear, and wave clamp into [0, 1], while noise keeps
 * sampling its lattice. The return value is always inside the field's `range`.
 *
 * Pure and deterministic: the same field, point, and seed always produce the same
 * number. Only `noise` uses `seed`; the other types are position maths.
 */
export function evaluateField(field: FieldDesign, x: number, y: number, seed = ''): number {
  const unit = unitValue(field, x, y, seed);
  return field.range.min + unit * (field.range.max - field.range.min);
}

/** Bind a field and seed once, then sample it repeatedly. Still pure per call. */
export function createFieldEvaluator(field: FieldDesign, seed = ''): (x: number, y: number) => number {
  return (x, y) => evaluateField(field, x, y, seed);
}
