import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveTriangleStrokeColor } from './stroke-color.js';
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
  sizeMin: 32,
  sizeMax: 88,
  sizeFormat: 'pixel',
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
  palette: paletteFromColors(['#ff0000', '#00ff00', '#0000ff']),
  fillBasis: 'paletteLoop',
  strokeBasis: 'paletteLoop',
  strokeColor: '#111111',
  lineWidth: 1,
  lineFormat: 'percent',
  lineBasis: 'size',
  backgroundTop: '#000000',
  backgroundBottom: '#000000',
  accentColor: '#ffffff',
  fillColor: '#abcdef',
  fogNear: 0,
  fogFar: 0,
  placementMode: 'scatter',
  bandCount: 1,
  ...DEFAULT_TEMPLATE_SKETCH_PARAM
} satisfies SketchParams;

test('resolveTriangleStrokeColor loops palette by index', () => {
  assert.equal(resolveTriangleStrokeColor(0, baseParams), '#ff0000');
  assert.equal(resolveTriangleStrokeColor(1, baseParams), '#00ff00');
});

test('resolveTriangleStrokeColor uses defined strokeColor', () => {
  assert.equal(
    resolveTriangleStrokeColor(0, { ...baseParams, strokeBasis: 'defined' }),
    '#111111'
  );
});

test('resolveTriangleStrokeColor pixel basis uses sampled hex', () => {
  assert.equal(
    resolveTriangleStrokeColor(0, { ...baseParams, strokeBasis: 'pixel' }, Math.random, { pixelHex: '#112233' }),
    '#112233'
  );
});

test('resolveTriangleStrokeColor pixel basis falls back to strokeColor', () => {
  assert.equal(
    resolveTriangleStrokeColor(0, { ...baseParams, strokeBasis: 'pixel' }),
    '#111111'
  );
});
