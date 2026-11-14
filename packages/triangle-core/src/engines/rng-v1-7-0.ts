import { uniformFloat64 } from 'pure-rand/distribution/uniformFloat64';
import { xoroshiro128plus } from 'pure-rand/generator/xoroshiro128plus';

/**
 * Frozen with engine 1.7.0. Independent of rng-v1-6-0.ts even when the bytes match.
 * Color `range` draws `float()` on the existing `fill` / `stroke` streams; no new key.
 * Do not edit; a stream-construction change is a new engine file.
 */
export type StreamName = 'position' | 'size' | 'fill' | 'stroke' | 'rotate' | 'line';

export interface RandomStream {
  /** Uniform in [0, 1). */
  float(): number;
  /** Uniform in [min, max). */
  range(min: number, max: number): number;
  /** Uniform integer in [min, max]. */
  int(min: number, max: number): number;
  pick<T>(items: readonly T[]): T;
}

/** FNV-1a, 32-bit. Part of the 1.7.0 engine contract. */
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
    pick: (items) => items[Math.floor(float() * items.length)] as (typeof items)[number]
  };
}
