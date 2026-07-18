import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getDefaultSketchParams } from './defaults.js';
import {
  createDefaultLayerOverrides,
  deriveLayerOverrides,
  resolveLayerParams,
  seedLayerGroupFromSketch
} from './layer-overrides.js';
import { paletteFromColors } from './palette.js';
import { mergeSketchParams } from './utils.js';
import { createSketchLayer } from './layers.js';

test('resolveLayerParams uses sketch defaults when layer inherits all groups', () => {
  const sketchParams = getDefaultSketchParams('triangleField');
  const layer = createSketchLayer('Layer 1', 'triangleField');

  const resolved = resolveLayerParams('triangleField', sketchParams, layer);

  assert.equal(resolved.triangleCount, sketchParams.triangleCount);
  assert.deepEqual(resolved.palette, sketchParams.palette);
  assert.equal(resolved.fillBasis, sketchParams.fillBasis);
});

test('resolveLayerParams applies layer overrides for selected groups', () => {
  const sketchParams = getDefaultSketchParams('triangleField');
  const layer = createSketchLayer('Layer 2', 'triangleField', {
    overrides: {
      ...createDefaultLayerOverrides(false),
      layout: true,
      palette: true
    },
    params: {
      triangleCount: 24,
      palette: paletteFromColors(['#ffffff', '#000000'])
    }
  });

  const resolved = resolveLayerParams('triangleField', sketchParams, layer);

  assert.equal(resolved.triangleCount, 24);
  assert.deepEqual(resolved.palette, paletteFromColors(['#ffffff', '#000000']));
  assert.equal(resolved.fillBasis, sketchParams.fillBasis);
});

test('deriveLayerOverrides marks only groups that differ from sketch defaults', () => {
  const sketchParams = getDefaultSketchParams('triangleField');
  const mergedLayer = mergeSketchParams('triangleField', {
    ...sketchParams,
    triangleCount: 24,
    palette: paletteFromColors(['#ffffff', '#000000'])
  });

  const derived = deriveLayerOverrides('triangleField', sketchParams, {
    params: mergedLayer
  });

  assert.equal(derived.overrides?.layout, true);
  assert.equal(derived.overrides?.palette, true);
  assert.equal(derived.overrides?.size, false);
  assert.equal(derived.params.triangleCount, 24);
  assert.deepEqual(derived.params.palette, paletteFromColors(['#ffffff', '#000000']));
  assert.equal(derived.params.sizeMin, undefined);
});

test('deriveLayerOverrides keeps explicit overrides object', () => {
  const sketchParams = getDefaultSketchParams('triangleField');
  const overrides = {
    ...createDefaultLayerOverrides(false),
    layout: true
  };

  const derived = deriveLayerOverrides('triangleField', sketchParams, {
    overrides,
    params: { triangleCount: 12 }
  });

  assert.equal(derived.overrides?.layout, true);
  assert.equal(derived.params.triangleCount, 12);
});

test('seedLayerGroupFromSketch copies sketch defaults for a group', () => {
  const sketchParams = getDefaultSketchParams('triangleField');
  const seeded = seedLayerGroupFromSketch('triangleField', sketchParams, 'size');

  assert.equal(seeded.sizeMin, sketchParams.sizeMin);
  assert.equal(seeded.sizeMax, sketchParams.sizeMax);
  assert.equal(seeded.sizeFormat, sketchParams.sizeFormat);
});
