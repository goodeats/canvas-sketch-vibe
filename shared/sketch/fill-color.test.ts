import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveTriangleFillColor } from './fill-color.js';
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
  bandCount: 1,
  ...DEFAULT_TEMPLATE_SKETCH_PARAM
} satisfies SketchParams;

test('resolveTriangleFillColor loops palette by index', () => {
  assert.equal(resolveTriangleFillColor(0, baseParams), '#ff0000');
  assert.equal(resolveTriangleFillColor(1, baseParams), '#00ff00');
  assert.equal(resolveTriangleFillColor(2, baseParams), '#0000ff');
  assert.equal(resolveTriangleFillColor(3, baseParams), '#ff0000');
});

test('resolveTriangleFillColor uses defined fillColor', () => {
  assert.equal(
    resolveTriangleFillColor(0, { ...baseParams, fillBasis: 'defined' }),
    '#abcdef'
  );
});

test('resolveTriangleFillColor reverses palette loop', () => {
  assert.equal(
    resolveTriangleFillColor(0, { ...baseParams, fillBasis: 'paletteLoopReverse' }),
    '#0000ff'
  );
  assert.equal(
    resolveTriangleFillColor(1, { ...baseParams, fillBasis: 'paletteLoopReverse' }),
    '#00ff00'
  );
});

test('resolveTriangleFillColor uses first palette for paletteSelected', () => {
  assert.equal(
    resolveTriangleFillColor(99, { ...baseParams, fillBasis: 'paletteSelected' }),
    '#ff0000'
  );
});

test('resolveTriangleFillColor random basis returns hex color', () => {
  const color = resolveTriangleFillColor(0, { ...baseParams, fillBasis: 'random' });
  assert.match(color, /^#[0-9a-f]{6}$/i);
});

test('resolveTriangleFillColor pixel basis uses sampled hex', () => {
  assert.equal(
    resolveTriangleFillColor(0, { ...baseParams, fillBasis: 'pixel' }, Math.random, { pixelHex: '#aabbcc' }),
    '#aabbcc'
  );
});

test('resolveTriangleFillColor pixel basis falls back to fillColor', () => {
  assert.equal(
    resolveTriangleFillColor(0, { ...baseParams, fillBasis: 'pixel' }),
    '#abcdef'
  );
});
