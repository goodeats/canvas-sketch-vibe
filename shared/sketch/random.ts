export type RandomFn = () => number;

/** Stable numeric seed from arbitrary strings (e.g. sketch + layer + triangle index). */
export function hashStringToSeed(input: string): number {
  let hash = 2166136261;

  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }

  return hash >>> 0;
}

/** Mulberry32 PRNG — deterministic for a given seed. */
export function createSeededRandom(seed: number): RandomFn {
  let state = seed >>> 0;

  return () => {
    state += 0x6d2b79f5;
    let value = Math.imul(state ^ (state >>> 15), state | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function resolveTriangleSeed(sketchId: string, layerId: string, index: number): number {
  return hashStringToSeed(`${sketchId}:${layerId}:${index}`);
}

export function randomInRange(random: RandomFn, min: number, max: number): number {
  return min + random() * (max - min);
}
