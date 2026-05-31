import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getDefaultSketchParams } from './defaults.js';
import { createSketchLayer, normalizeSketchLayers, reorderSketchLayers, resolveVisibleLayers } from './layers.js';
import { parsePersistedSketchDocument } from './schemas.js';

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

test('resolveVisibleLayers preserves layer order for compositing', () => {
  const params = getDefaultSketchParams('triangleField');
  const layer1 = createSketchLayer('Back', 'triangleField', params);
  const layer2 = createSketchLayer('Front', 'triangleField', {
    ...params,
    triangleCount: 12
  });

  const visible = resolveVisibleLayers({
    type: 'triangleField',
    params,
    layers: [layer1, layer2]
  });

  assert.deepEqual(visible.map((layer) => layer.name), ['Back', 'Front']);
});

test('reorderSketchLayers swaps adjacent layers', () => {
  const params = getDefaultSketchParams('triangleField');
  const layers = [
    createSketchLayer('Layer 1', 'triangleField', params),
    createSketchLayer('Layer 2', 'triangleField', params),
    createSketchLayer('Layer 3', 'triangleField', params)
  ];

  const movedDown = reorderSketchLayers(layers, 0, 'down');
  assert.deepEqual(movedDown.map((layer) => layer.name), ['Layer 2', 'Layer 1', 'Layer 3']);

  const movedUp = reorderSketchLayers(movedDown, 2, 'up');
  assert.deepEqual(movedUp.map((layer) => layer.name), ['Layer 2', 'Layer 3', 'Layer 1']);
});

test('parsePersistedSketchDocument round-trips multi-layer sketches', () => {
  const params = getDefaultSketchParams('triangleField');
  const layer1 = createSketchLayer('Background', 'triangleField', params);
  const layer2 = createSketchLayer('Foreground', 'triangleField', {
    ...params,
    triangleCount: 24,
    palette: ['#ffffff', '#000000']
  });

  const parsed = parsePersistedSketchDocument({
    id: 'layered-test',
    name: 'Layered test',
    type: 'triangleField',
    params,
    layers: [layer1, layer2],
    activeLayerId: layer2.id
  });

  assert.equal(parsed.layers?.length, 2);
  assert.equal(parsed.layers?.[0]?.name, 'Background');
  assert.equal(parsed.layers?.[1]?.name, 'Foreground');
  assert.equal(parsed.activeLayerId, layer2.id);
  assert.equal(parsed.layers?.[1]?.params.triangleCount, 24);
  assert.deepEqual(parsed.layers?.[1]?.params.palette, ['#ffffff', '#000000']);
});

test('parsePersistedSketchDocument merges stroke and line defaults into saved layers', () => {
  const params = getDefaultSketchParams('triangleField');
  const layer = createSketchLayer('Layer 1', 'triangleField', {
    ...params,
    triangleCount: 12
  });
  const { strokeBasis: _strokeBasis, strokeColor: _strokeColor, lineWidth: _lineWidth, lineFormat: _lineFormat, lineBasis: _lineBasis, ...legacyLayerParams } =
    layer.params;

  const parsed = parsePersistedSketchDocument({
    id: 'legacy-layers',
    name: 'Legacy layers',
    type: 'triangleField',
    params,
    layers: [{ ...layer, params: legacyLayerParams }],
    activeLayerId: layer.id
  });

  assert.equal(parsed.layers?.[0]?.params.strokeBasis, 'defined');
  assert.equal(parsed.layers?.[0]?.params.lineWidth, 0);
  assert.equal(parsed.layers?.[0]?.params.triangleCount, 12);
});
