import assert from 'node:assert/strict';
import { test } from 'vitest';
import { DEFAULT_TEMPLATE_SKETCH_PARAM } from './defaults.js';
import { resolveGridPosition, resolveTriangleCount } from './layout.js';
import { paletteFromColors } from './palette.js';
import type { SketchParams } from './types.js';

const baseParams = {
  canvasWidth: 1080,
  canvasHeight: 1920,
  triangleCount: 72,
  layoutStyle: 'random',
  layoutRows: 8,
  layoutColumns: 9,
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

test('resolveTriangleCount uses triangleCount for random layout', () => {
  assert.equal(resolveTriangleCount(baseParams), 72);
});

test('resolveTriangleCount uses rows times columns for grid layout', () => {
  assert.equal(
    resolveTriangleCount({ ...baseParams, layoutStyle: 'grid', layoutRows: 6, layoutColumns: 12 }),
    72
  );
});

test('resolveGridPosition places corners on canvas edges', () => {
  const topLeft = resolveGridPosition(0, {
    ...baseParams,
    layoutStyle: 'grid',
    layoutRows: 2,
    layoutColumns: 2
  });
  assert.equal(topLeft.x, -540);
  assert.equal(topLeft.y, 960);

  const bottomRight = resolveGridPosition(3, {
    ...baseParams,
    layoutStyle: 'grid',
    layoutRows: 2,
    layoutColumns: 2
  });
  assert.equal(bottomRight.x, 540);
  assert.equal(bottomRight.y, -960);
});

test('resolveGridPosition centers a single cell', () => {
  const center = resolveGridPosition(0, {
    ...baseParams,
    layoutStyle: 'grid',
    layoutRows: 1,
    layoutColumns: 1
  });
  assert.equal(center.x, 0);
  assert.equal(center.y, 0);
});

test('resolveGridPosition respects a partial layer frame', () => {
  const params = { ...baseParams, layoutStyle: 'grid' as const, layoutRows: 2, layoutColumns: 2 };
  const frame = { x: 270, y: 480, width: 540, height: 960 };

  const topLeft = resolveGridPosition(0, params, frame);
  assert.equal(topLeft.x, -270);
  assert.equal(topLeft.y, 480);

  const bottomRight = resolveGridPosition(3, params, frame);
  assert.equal(bottomRight.x, 270);
  assert.equal(bottomRight.y, -480);
});
