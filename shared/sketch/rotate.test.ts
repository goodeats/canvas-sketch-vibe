import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveTriangleRotationZ } from './rotate.js';
import { paletteFromColors } from './palette.js';
import { DEFAULT_TEMPLATE_SKETCH_PARAM } from './defaults.js';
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
  rotations: ['NE', 'SW'],
  opacityMin: 1,
  opacityMax: 1,
  ambientLight: 1,
  keyLightIntensity: 1,
  fillLightIntensity: 1,
  driftSpeed: 0,
  palette: paletteFromColors(['#ff0000']),
  fillBasis: 'paletteLoop',
  strokeBasis: 'defined',
  strokeColor: '#111111',
  lineWidth: 0,
  lineFormat: 'percent',
  lineBasis: 'size',
  backgroundTop: '#000000',
  backgroundBottom: '#000000',
  accentColor: '#ffffff',
  fillColor: '#abcdef',
  fogNear: 0,
  fogFar: 0,
  placementMode: 'scatter',
  bandCount: 5,
  ...DEFAULT_TEMPLATE_SKETCH_PARAM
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

test('resolveTriangleRotationZ loops compass entries by index', () => {
  const params = {
    ...baseParams,
    rotateBasis: 'visibleLoop',
    rotations: ['NE', 'SW']
  } satisfies SketchParams;

  assert.equal(resolveTriangleRotationZ(0, params), 0.25 * Math.PI);
  assert.equal(resolveTriangleRotationZ(1, params), 1.25 * Math.PI);
  assert.equal(resolveTriangleRotationZ(2, params), 0.25 * Math.PI);
});

test('resolveTriangleRotationZ reverses compass loop', () => {
  const params = {
    ...baseParams,
    rotateBasis: 'visibleLoopReverse',
    rotations: ['NE', 'SW']
  } satisfies SketchParams;

  assert.equal(resolveTriangleRotationZ(0, params), 1.25 * Math.PI);
  assert.equal(resolveTriangleRotationZ(1, params), 0.25 * Math.PI);
});

test('resolveTriangleRotationZ loops numeric degrees by index', () => {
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

test('resolveTriangleRotationZ reverses numeric loop', () => {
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

test('resolveTriangleRotationZ visible random picks compass entries', () => {
  const ne = resolveTriangleRotationZ(0, {
    ...baseParams,
    rotateBasis: 'visibleRandom',
    rotations: ['NE']
  });
  const sw = resolveTriangleRotationZ(0, {
    ...baseParams,
    rotateBasis: 'visibleRandom',
    rotations: ['SW']
  });

  assert.equal(ne, 0.25 * Math.PI);
  assert.equal(sw, 1.25 * Math.PI);
});
