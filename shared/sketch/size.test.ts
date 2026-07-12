import assert from 'node:assert/strict';
import { test } from 'node:test';
import { paletteFromColors } from './palette.js';
import { resolveSizeInPixels, resolveSizeRangeInPixels } from './size.js';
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
  fillColor: '#ffffff',
  fogNear: 0,
  fogFar: 0,
  placementMode: 'scatter',
  bandCount: 1,
  ...DEFAULT_TEMPLATE_SKETCH_PARAM
} satisfies SketchParams;

test('resolveSizeInPixels returns pixel values unchanged', () => {
  assert.equal(
    resolveSizeInPixels(48, { ...baseParams, sizeFormat: 'pixel', sizeMin: 48, sizeMax: 96 }),
    48
  );
});

test('resolveSizeInPixels converts percent of canvas height', () => {
  assert.equal(resolveSizeInPixels(5, baseParams), 96);
});

test('resolveSizeInPixels converts percent of canvas width', () => {
  assert.equal(
    resolveSizeInPixels(10, { ...baseParams, sizeBasis: 'canvasWidth' }),
    108
  );
});

test('resolveSizeRangeInPixels converts min and max', () => {
  const range = resolveSizeRangeInPixels(baseParams);
  assert.equal(range.min, 38.4);
  assert.equal(range.max, 96);
});

test('resolveSizeInPixels uses layer frame height for height basis', () => {
  const layerFrame = { width: 540, height: 960 };
  assert.equal(
    resolveSizeInPixels(5, { ...baseParams, sizeBasis: 'height' }, layerFrame),
    48
  );
});

test('resolveSizeInPixels uses layer frame width for width basis', () => {
  const layerFrame = { width: 540, height: 960 };
  assert.equal(
    resolveSizeInPixels(10, { ...baseParams, sizeBasis: 'width' }, layerFrame),
    54
  );
});

test('resolveSizeInPixels keeps canvas basis independent of layer frame', () => {
  const layerFrame = { width: 540, height: 960 };
  assert.equal(resolveSizeInPixels(5, baseParams, layerFrame), 96);
});
