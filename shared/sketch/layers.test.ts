import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getDefaultSketchParams } from './defaults.js';
import { normalizeSketchLayers, resolveVisibleLayers } from './layers.js';

test('normalizeSketchLayers creates a default layer from legacy params', () => {
  const params = getDefaultSketchParams('triangleField');
  const normalized = normalizeSketchLayers('triangleField', params);

  assert.equal(normalized.layers.length, 1);
  assert.equal(normalized.layers[0]?.name, 'Layer 1');
  assert.equal(normalized.activeLayerId, normalized.layers[0]?.id);
  assert.equal(normalized.params.triangleCount, params.triangleCount);
});

test('resolveVisibleLayers skips hidden layers', () => {
  const params = getDefaultSketchParams('triangleField');
  const normalized = normalizeSketchLayers('triangleField', params);
  const layers = [
    { ...normalized.layers[0], visible: true },
    {
      ...normalized.layers[0],
      id: 'layer-2',
      name: 'Layer 2',
      visible: false
    }
  ];

  const visible = resolveVisibleLayers({
    type: 'triangleField',
    params,
    layers
  });

  assert.equal(visible.length, 1);
  assert.equal(visible[0]?.name, 'Layer 1');
});
