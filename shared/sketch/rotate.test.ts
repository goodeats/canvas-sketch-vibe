import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveTriangleRotationZ } from './rotate.js';
import type { SketchParams } from './types.js';

const baseParams = {
  canvasWidth: 1080,
  canvasHeight: 1920,
  triangleCount: 10,
  layoutStyle: 'random',
  layoutRows: 2,
  layoutColumns: 5,
  sizeMin: 2,
  sizeMax: 5,
  sizeFormat: 'percent',
  sizeBasis: 'canvasHeight',
  spread: 1,
  depthMin: 0,
  depthMax: 0,
  rotationRange: 360,
  tiltRange: 0,
  rotateBasis: 'random',
  rotationValue: 0,
  rotations: [0, 90, 180, 270],
  opacityMin: 1,
  opacityMax: 1,
  ambientLight: 1,
  keyLightIntensity: 1,
  fillLightIntensity: 1,
  driftSpeed: 0,
  palette: ['#ff0000'],
  fillBasis: 'paletteLoop',
  backgroundTop: '#000000',
  backgroundBottom: '#000000',
  accentColor: '#ffffff',
  fillColor: '#abcdef',
  fogNear: 0,
  fogFar: 0,
  placementMode: 'scatter',
  bandCount: 5
} satisfies SketchParams;

test('resolveTriangleRotationZ uses defined degrees', () => {
  assert.equal(
    resolveTriangleRotationZ(0, { ...baseParams, rotateBasis: 'defined', rotationValue: 90 }),
    Math.PI / 2
  );
});

test('resolveTriangleRotationZ maps compass directions', () => {
  assert.equal(resolveTriangleRotationZ(0, { ...baseParams, rotateBasis: 'N' }), 0);
  assert.equal(resolveTriangleRotationZ(0, { ...baseParams, rotateBasis: 'E' }), Math.PI / 2);
  assert.equal(resolveTriangleRotationZ(0, { ...baseParams, rotateBasis: 'S' }), Math.PI);
});

test('resolveTriangleRotationZ random stays within rotation range', () => {
  const rotation = resolveTriangleRotationZ(0, { ...baseParams, rotateBasis: 'random', rotationRange: 180 });
  assert.ok(rotation >= 0);
  assert.ok(rotation <= Math.PI);
});

test('resolveTriangleRotationZ loops rotations array by index', () => {
  const params = {
    ...baseParams,
    rotateBasis: 'visibleLoop',
    rotations: [0, 90, 180]
  } satisfies SketchParams;

  assert.equal(resolveTriangleRotationZ(0, params), 0);
  assert.equal(resolveTriangleRotationZ(1, params), Math.PI / 2);
  assert.equal(resolveTriangleRotationZ(2, params), Math.PI);
  assert.equal(resolveTriangleRotationZ(3, params), 0);
});

test('resolveTriangleRotationZ reverses rotations loop', () => {
  const params = {
    ...baseParams,
    rotateBasis: 'visibleLoopReverse',
    rotations: [0, 90, 180]
  } satisfies SketchParams;

  assert.equal(resolveTriangleRotationZ(0, params), Math.PI);
  assert.equal(resolveTriangleRotationZ(1, params), Math.PI / 2);
  assert.equal(resolveTriangleRotationZ(2, params), 0);
});

test('resolveTriangleRotationZ visible random picks from rotations', () => {
  const params = {
    ...baseParams,
    rotateBasis: 'visibleRandom',
    rotations: [90]
  } satisfies SketchParams;

  assert.equal(resolveTriangleRotationZ(0, params), Math.PI / 2);
});
