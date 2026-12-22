import type { FieldDesign } from '../recipe/schema-v1.js';

/**
 * Frozen `designs.fields` evaluator for engine 2.17.0. Copied verbatim from
 * `src/fields/` (PAT-168) at the 2.17.0 freeze. Field maths changes the art, so
 * it needs a new engine version and another frozen copy. Do not edit.
 *
 * Seeded 2D value noise is vendored here (dependency-free, no npm noise package)
 * so field output is reproducible on every host.
 */

const TAU = Math.PI * 2;

/** FNV-1a 32-bit hash. The same seed string always yields the same integer. */
export function hashFieldSeedV2_17_0(seed: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Deterministic [0, 1) value at one integer lattice point. */
function hashLattice(seed: number, x: number, y: number): number {
  let hash = seed ^ Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1);
  hash = Math.imul(hash ^ (hash >>> 15), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  hash ^= hash >>> 16;
  return (hash >>> 0) / 4294967296;
}

/** Quintic smoothstep, so noise has a continuous first derivative across cells. */
function smootherstep(value: number): number {
  return value * value * value * (value * (value * 6 - 15) + 10);
}

/** One octave of 2D value noise in [0, 1]. */
export function valueNoise2DV2_17_0(seed: number, x: number, y: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const tx = smootherstep(x - x0);
  const ty = smootherstep(y - y0);
  const a = hashLattice(seed, x0, y0);
  const b = hashLattice(seed, x0 + 1, y0);
  const c = hashLattice(seed, x0, y0 + 1);
  const d = hashLattice(seed, x0 + 1, y0 + 1);
  const top = a + (b - a) * tx;
  const bottom = c + (d - c) * tx;
  return top + (bottom - top) * ty;
}

/** Fractal Brownian motion over value noise, normalized back to [0, 1]. */
export function fbmNoise2DV2_17_0(seed: number, x: number, y: number, octaves: number): number {
  let frequency = 1;
  let amplitude = 1;
  let total = 0;
  let normalization = 0;
  for (let octave = 0; octave < octaves; octave += 1) {
    const octaveSeed = (seed + Math.imul(octave, 0x9e3779b9)) >>> 0;
    total += valueNoise2DV2_17_0(octaveSeed, x * frequency, y * frequency) * amplitude;
    normalization += amplitude;
    frequency *= 2;
    amplitude *= 0.5;
  }
  return normalization === 0 ? 0 : total / normalization;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/**
 * Normalized position along a direction, 0..1, measured in canvas coordinates.
 * angle is degrees clockwise from pointing up, matching designs.rotate.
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
      return clamp01(
        fbmNoise2DV2_17_0(hashFieldSeedV2_17_0(seed), x * field.scale, y * field.scale, field.octaves)
      );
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
 * `x` and `y` are 0 at the top-left and 1 at the bottom-right. The return value is
 * always inside the field's `range`. Only `noise` uses `seed`.
 */
export function evaluateFieldV2_17_0(field: FieldDesign, x: number, y: number, seed = ''): number {
  const unit = unitValue(field, x, y, seed);
  return field.range.min + unit * (field.range.max - field.range.min);
}
