import { readFileSync } from 'node:fs';
import { InvalidArgumentError } from 'commander';
import { RecipeError } from '../index.js';
import { MAX_LOOP_HOURS, MAX_LOOP_REPEATS } from '../sequence/encode-youtube.js';
import { SEQUENCE_FRAME_CAP } from '../sequence/run-sequence.js';
import type { SeedMode } from '../sequence/seed-mode.js';

export function readJson(file: string): unknown {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    throw new RecipeError(`could not read ${file}: ${(error as Error).message}`);
  }
}

export function positiveInt(value: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) throw new InvalidArgumentError('expected a positive integer');
  return parsed;
}

export function layerIndex(value: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new InvalidArgumentError('expected a layer index (0 or greater)');
  }
  return parsed;
}

export function positiveFps(value: string): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) throw new InvalidArgumentError('expected a positive number');
  return parsed;
}

export function loopHoursArg(value: string): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0 || parsed > MAX_LOOP_HOURS) {
    throw new InvalidArgumentError(`expected hours above 0 and at most ${MAX_LOOP_HOURS}`);
  }
  return parsed;
}

export function loopRepeatsArg(value: string): number {
  const parsed = positiveInt(value);
  if (parsed > MAX_LOOP_REPEATS) throw new InvalidArgumentError(`cannot exceed ${MAX_LOOP_REPEATS}`);
  return parsed;
}

export function maxFramesArg(value: string): number {
  const parsed = positiveInt(value);
  if (parsed > SEQUENCE_FRAME_CAP) {
    throw new InvalidArgumentError(`cannot exceed ${SEQUENCE_FRAME_CAP}`);
  }
  return parsed;
}

export function sweepValues(value: string): string[] {
  const parts = value.split(',').map((part) => part.trim());
  if (parts.length === 0 || parts.some((part) => part.length === 0)) {
    throw new InvalidArgumentError('expected a comma-separated list of values');
  }
  return parts;
}

export const LOCK_TRAITS = ['position', 'size', 'rotation', 'fill', 'stroke', 'line'] as const;

export function parseLockList(value: string): Array<(typeof LOCK_TRAITS)[number]> {
  const parts = value
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
  if (parts.length === 0) throw new InvalidArgumentError('expected at least one lock trait');
  const allowed = new Set<string>(LOCK_TRAITS);
  for (const part of parts) {
    if (!allowed.has(part)) {
      throw new InvalidArgumentError(`unknown lock trait "${part}" (expected ${LOCK_TRAITS.join(', ')})`);
    }
  }
  return parts as Array<(typeof LOCK_TRAITS)[number]>;
}

export function seedModeArg(value: string): SeedMode {
  if (value === 'stable' || value === 'boil') return value;
  throw new InvalidArgumentError('expected stable or boil');
}

export function chainBaseMode(value: string): 'first' | 'previous' {
  if (value === 'first' || value === 'previous') return value;
  throw new InvalidArgumentError('expected first or previous');
}

export function paletteColorsArg(value: string): string[] {
  const parts = value
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
  if (parts.length === 0) throw new InvalidArgumentError('expected a comma-separated #rrggbb list');
  return parts;
}

export const print = (value: unknown) => console.log(JSON.stringify(value));
