import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveLineWidthInPixels } from './line.js';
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

test('resolveLineWidthInPixels returns 0 when line width is disabled', () => {
  assert.equal(resolveLineWidthInPixels(baseParams, 48), 0);
});

test('resolveLineWidthInPixels converts percent of triangle size', () => {
  assert.equal(
    resolveLineWidthInPixels({ ...baseParams, lineWidth: 10, lineFormat: 'percent', lineBasis: 'size' }, 100),
    10
  );
});

test('resolveLineWidthInPixels uses pixel width directly', () => {
  assert.equal(
    resolveLineWidthInPixels({ ...baseParams, lineWidth: 2, lineFormat: 'pixel' }, 100),
    2
  );
});

test('resolveLineWidthInPixels converts percent of canvas height', () => {
  assert.equal(
    resolveLineWidthInPixels(
      { ...baseParams, lineWidth: 1, lineFormat: 'percent', lineBasis: 'canvasHeight' },
      100
    ),
    19.2
  );
});

test('resolveLineWidthInPixels uses layer frame height for height basis', () => {
  const layerFrame = { width: 540, height: 960 };
  assert.equal(
    resolveLineWidthInPixels(
      { ...baseParams, lineWidth: 1, lineFormat: 'percent', lineBasis: 'height' },
      100,
      layerFrame
    ),
    9.6
  );
});

test('resolveLineWidthInPixels uses layer frame width for width basis', () => {
  const layerFrame = { width: 540, height: 960 };
  assert.equal(
    resolveLineWidthInPixels(
      { ...baseParams, lineWidth: 10, lineFormat: 'percent', lineBasis: 'width' },
      100,
      layerFrame
    ),
    54
  );
});
