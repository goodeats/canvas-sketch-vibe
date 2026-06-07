import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_CANVAS_HEIGHT, DEFAULT_CANVAS_WIDTH } from './constants.js';
import { parsePersistedSketchDocument } from './schemas.js';
import { mergeSketchParams } from './utils.js';

test('mergeSketchParams fills canvas dimensions for legacy sketches', () => {
  const merged = mergeSketchParams('triangleField', {
    triangleCount: 10
  });

  assert.equal(merged.canvasWidth, DEFAULT_CANVAS_WIDTH);
  assert.equal(merged.canvasHeight, DEFAULT_CANVAS_HEIGHT);
  assert.equal(merged.triangleCount, 10);
  assert.equal(merged.fillBasis, 'paletteLoop');
});

test('mergeSketchParams keeps pixel size format for legacy sketches', () => {
  const merged = mergeSketchParams('triangleField', {
    sizeMin: 32,
    sizeMax: 88
  });

  assert.equal(merged.sizeFormat, 'pixel');
  assert.equal(merged.sizeMin, 32);
  assert.equal(merged.sizeMax, 88);
});

test('mergeSketchParams applies percent defaults for new sketches', () => {
  const merged = mergeSketchParams('triangleField');

  assert.equal(merged.sizeFormat, 'percent');
  assert.equal(merged.sizeBasis, 'canvasHeight');
});

test('mergeSketchParams keeps random rotate basis for legacy sketches', () => {
  const merged = mergeSketchParams('triangleField', {
    rotationRange: 180
  });

  assert.equal(merged.rotateBasis, 'random');
  assert.equal(merged.rotationRange, 180);
});

test('mergeSketchParams keeps random layout style for legacy sketches', () => {
  const merged = mergeSketchParams('triangleField', {
    triangleCount: 42
  });

  assert.equal(merged.layoutStyle, 'random');
  assert.equal(merged.triangleCount, 42);
});

test('mergeSketchParams fills default rotations for legacy sketches', () => {
  const merged = mergeSketchParams('triangleField', {
    triangleCount: 10
  });

  assert.equal(merged.rotations.length, 8);
  assert.equal(merged.rotations[0], 'N');
});

test('mergeSketchParams fills stroke and line defaults for legacy sketches', () => {
  const merged = mergeSketchParams('triangleField', {
    triangleCount: 10
  });

  assert.equal(merged.strokeBasis, 'defined');
  assert.equal(merged.strokeColor, '#0f172a');
  assert.equal(merged.lineWidth, 0);
  assert.equal(merged.lineFormat, 'percent');
  assert.equal(merged.lineBasis, 'size');
});

test('parsePersistedSketchDocument merges canvas dimensions from sketch type defaults', () => {
  const document = parsePersistedSketchDocument({
    id: 'legacy-sketch',
    name: 'Legacy Sketch',
    type: 'triangleField',
    params: {
      triangleCount: 42
    }
  });

  assert.equal(document.params.canvasWidth, DEFAULT_CANVAS_WIDTH);
  assert.equal(document.params.canvasHeight, DEFAULT_CANVAS_HEIGHT);
  assert.equal(document.params.triangleCount, 42);
});
