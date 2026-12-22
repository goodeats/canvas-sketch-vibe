import { uniformFloat64 } from 'pure-rand/distribution/uniformFloat64';
import { xoroshiro128plus } from 'pure-rand/generator/xoroshiro128plus';

/**
 * Frozen with engine 2.11.0. Copied from rng-v2-5-0.ts. The hash and the
 * position/size/fill/stroke/rotate/line streams match 2.0.0; placement retries
 * use `seed:layerN:placement`. `designs.fields` adds the key `field`
 * (`seed:layerN:field`), consumed only when a layer has fields. Structured-layout
 * jitter reuses `position` (`seed:layerN:position`) only when jitter > 0.
 * Paint lists (PAT-262) add per-paint keys `fill:<id>`, `stroke:<id>`, and
 * `line:<id>` (the id is the paint's `id`, or its array index when ids are
 * omitted). Those keys are hashed the same way as the singular names.
 */
export type StreamName = 'position' | 'size' | 'fill' | 'stroke' | 'rotate' | 'line' | 'placement' | 'field';

export interface RandomStream {
  /** Uniform in [0, 1). */
  float(): number;
  /** Uniform in [min, max). */
  range(min: number, max: number): number;
  /** Uniform integer in [min, max]. */
  int(min: number, max: number): number;
  pick<T>(items: readonly T[]): T;
}

/** FNV-1a, 32-bit. Part of the 2.11.0 engine contract (same function as 2.0.0). */
export function hashSeed(input: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function createStream(seed: string, layerIndex: number, name: string): RandomStream {
  const rng = xoroshiro128plus(hashSeed(`${seed}:${layerIndex}:${name}`));
  const float = () => uniformFloat64(rng);
  return {
    float,
    range: (min, max) => min + float() * (max - min),
    int: (min, max) => min + Math.floor(float() * (max - min + 1)),
    pick: (items) => items[Math.floor(float() * items.length)] as (typeof items)[number]
  };
}
