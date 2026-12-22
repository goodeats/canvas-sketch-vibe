/**
 * Seeded 2D value noise for `designs.fields` (engine 2.5.0). Vendored, dependency-free,
 * and pure so field output is reproducible on every host. Do not swap in an npm noise
 * package: a changed implementation changes the art and needs a new engine version.
 */

/** FNV-1a 32-bit hash. The same seed string always yields the same integer. */
export function hashFieldSeed(seed: string): number {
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
export function smootherstep(value: number): number {
  return value * value * value * (value * (value * 6 - 15) + 10);
}

/**
 * One octave of 2D value noise in [0, 1]. Lattice cells are one unit across, so
 * `x` and `y` are the already-scaled noise coordinates.
 */
export function valueNoise2D(seed: number, x: number, y: number): number {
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

/**
 * Fractal Brownian motion over value noise, normalized back to [0, 1]. Each octave
 * doubles frequency and halves amplitude; the per-octave seed offset keeps layers
 * independent instead of repeating the same lattice.
 */
export function fbmNoise2D(seed: number, x: number, y: number, octaves: number): number {
  let frequency = 1;
  let amplitude = 1;
  let total = 0;
  let normalization = 0;
  for (let octave = 0; octave < octaves; octave += 1) {
    const octaveSeed = (seed + Math.imul(octave, 0x9e3779b9)) >>> 0;
    total += valueNoise2D(octaveSeed, x * frequency, y * frequency) * amplitude;
    normalization += amplitude;
    frequency *= 2;
    amplitude *= 0.5;
  }
  return normalization === 0 ? 0 : total / normalization;
}
