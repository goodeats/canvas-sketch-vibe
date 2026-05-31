import type { RotateBasis, SketchParams } from './types.js';

const PI = Math.PI;

function degreesToRadians(degrees: number): number {
  return degrees * (PI / 180);
}

function randomRotation(maxDegrees: number): number {
  return degreesToRadians(Math.random() * maxDegrees);
}

/** Resolve triangle Z rotation in radians from sketch params and triangle index. */
export function resolveTriangleRotationZ(index: number, params: SketchParams): number {
  void index;

  switch (params.rotateBasis) {
    case 'defined':
      return degreesToRadians(params.rotationValue);
    case 'random':
      return randomRotation(params.rotationRange);
    case 'N':
      return 0;
    case 'NE':
      return 0.25 * PI;
    case 'E':
      return 0.5 * PI;
    case 'SE':
      return 0.75 * PI;
    case 'S':
      return PI;
    case 'SW':
      return 1.25 * PI;
    case 'W':
      return 1.5 * PI;
    case 'NW':
      return 1.75 * PI;
    default:
      return randomRotation(params.rotationRange);
  }
}

export function isRotateBasis(value: unknown): value is RotateBasis {
  return typeof value === 'string' && value in {
    defined: true,
    random: true,
    N: true,
    NE: true,
    E: true,
    SE: true,
    S: true,
    SW: true,
    W: true,
    NW: true
  };
}
