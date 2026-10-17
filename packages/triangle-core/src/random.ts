import { uniformFloat64 } from 'pure-rand/distribution/uniformFloat64';
import { xoroshiro128plus } from 'pure-rand/generator/xoroshiro128plus';

/** One independent stream per layer and design, so changing how one design draws never shifts another. */
export type StreamName = 'position' | 'size' | 'fill' | 'stroke' | 'rotate';

export interface RandomStream {
  /** Uniform in [0, 1). */
  float(): number;
  /** Uniform in [min, max). */
  range(min: number, max: number): number;
  /** Uniform integer in [min, max]. */
  int(min: number, max: number): number;
  pick<T>(items: readonly T[]): T;
}

/** FNV-1a, 32-bit. Part of the engine contract: changing it changes every roll (engine major). */
export function hashSeed(input: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function createStream(seed: string, layerIndex: number, name: StreamName): RandomStream {
  const rng = xoroshiro128plus(hashSeed(`${seed}:${layerIndex}:${name}`));
  const float = () => uniformFloat64(rng);
  return {
    float,
    range: (min, max) => min + float() * (max - min),
    int: (min, max) => min + Math.floor(float() * (max - min + 1)),
    pick: (items) => items[Math.floor(float() * items.length)] as (typeof items)[number],
  };
}

const seedAlphabet = '0123456789abcdefghijklmnopqrstuvwxyz';

/** 8 base-36 characters from the platform CSPRNG (Node and browsers). */
export function newSeed(): string {
  const bytes = globalThis.crypto.getRandomValues(new Uint32Array(8));
  return Array.from(bytes, (value) => seedAlphabet[value % seedAlphabet.length]).join('');
}
