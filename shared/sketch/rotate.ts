import { compassDirections } from './constants.js';
import type { RandomFn } from './random.js';
import type { CompassDirection, RotateBasis, RotationEntry, SketchParams } from './types.js';

const PI = Math.PI;

const COMPASS_RADIANS: Record<CompassDirection, number> = {
  N: 0,
  NE: 0.25 * PI,
  E: 0.5 * PI,
  SE: 0.75 * PI,
  S: PI,
  SW: 1.25 * PI,
  W: 1.5 * PI,
  NW: 1.75 * PI
};

function degreesToRadians(degrees: number): number {
  return degrees * (PI / 180);
}

function randomRotation(maxDegrees: number, random: RandomFn): number {
  return degreesToRadians(random() * maxDegrees);
}

function rotationIndex(index: number, length: number, reverse: boolean): number {
  if (length <= 0) {
    return 0;
  }

  const normalized = ((index % length) + length) % length;
  return reverse ? length - 1 - normalized : normalized;
}

export function isCompassDirection(value: unknown): value is CompassDirection {
  return typeof value === 'string' && value in compassDirections;
}

export function normalizeRotationEntry(value: unknown): RotationEntry | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === 'string') {
    if (isCompassDirection(value)) {
      return value;
    }

    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }

  return null;
}

export function formatRotationEntry(entry: RotationEntry): string {
  return typeof entry === 'number' ? `${entry}°` : entry;
}

export function resolveCompassRadians(direction: CompassDirection): number {
  return COMPASS_RADIANS[direction];
}

export function resolveRotationEntryRadians(entry: RotationEntry): number {
  if (typeof entry === 'number') {
    return degreesToRadians(entry);
  }

  return resolveCompassRadians(entry);
}

function resolveRotationEntryAtIndex(index: number, params: SketchParams, reverse: boolean): RotationEntry {
  const { rotations } = params;
  if (rotations.length === 0) {
    return 0;
  }

  return rotations[rotationIndex(index, rotations.length, reverse)];
}

/** Resolve triangle Z rotation in radians from sketch params and triangle index. */
export function resolveTriangleRotationZ(
  index: number,
  params: SketchParams,
  random: RandomFn = Math.random
): number {
  switch (params.rotateBasis) {
    case 'defined':
      return degreesToRadians(params.rotationValue);
    case 'random':
      return randomRotation(params.rotationRange, random);
    case 'visibleRandom': {
      const { rotations } = params;
      if (rotations.length === 0) {
        return 0;
      }

      const entry = rotations[Math.floor(random() * rotations.length)];
      return resolveRotationEntryRadians(entry);
    }
    case 'visibleLoop':
      return resolveRotationEntryRadians(resolveRotationEntryAtIndex(index, params, false));
    case 'visibleLoopReverse':
      return resolveRotationEntryRadians(resolveRotationEntryAtIndex(index, params, true));
    case 'N':
    case 'NE':
    case 'E':
    case 'SE':
    case 'S':
    case 'SW':
    case 'W':
    case 'NW':
      return resolveCompassRadians(params.rotateBasis);
    default:
      return randomRotation(params.rotationRange, random);
  }
}

export function isRotateBasis(value: unknown): value is RotateBasis {
  return (
    typeof value === 'string' &&
    value in
      {
        defined: true,
        random: true,
        N: true,
        NE: true,
        E: true,
        SE: true,
        S: true,
        SW: true,
        W: true,
        NW: true,
        visibleRandom: true,
        visibleLoop: true,
        visibleLoopReverse: true
      }
  );
}

export function isArrayRotateBasis(basis: RotateBasis): boolean {
  return basis === 'visibleRandom' || basis === 'visibleLoop' || basis === 'visibleLoopReverse';
}

export const COMPASS_DIRECTION_LIST = Object.keys(compassDirections) as CompassDirection[];
