import { createHash } from 'node:crypto';
import type { Recipe } from '@canvas-sketch-vibe/triangle-core';

/** 64 bits of sha256. A personal library will not collide; the name stays short in /rolls. */
const HASH_HEX = 16;

/**
 * Store name for an inline recipe that has no `name`.
 * The hash is the parsed recipe (schema key order, defaults applied), so key order and
 * omitted defaults stay one stored recipe. A random id would create a new recipe on every roll.
 */
export function untitledRecipeName(parsed: Recipe): string {
  const digest = createHash('sha256').update(JSON.stringify(parsed)).digest('hex').slice(0, HASH_HEX);
  return `untitled-${digest}`;
}
