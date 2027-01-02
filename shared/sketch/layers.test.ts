import assert from 'node:assert/strict';
import { test } from 'vitest';
import { getDefaultSketchParams } from './defaults.js';
import { createDefaultLayerOverrides, resolveLayerParams } from './layer-overrides.js';
import {
  createSketchLayer,
  normalizeSketchLayers,
  reorderSketchLayers,
  resolveLayerPlacementFrame,
  resolveVisibleLayers
} from './layers.js';
import { paletteFromColors } from './palette.js';
import { parsePersistedSketchDocument } from './schemas.js';

test('normalizeSketchLayers creates a default layer from legacy params', () => {
  const params = getDefaultSketchParams('triangleField');
  const normalized = normalizeSketchLayers('triangleField', params);

  assert.equal(normalized.layers.length, 1);
  assert.equal(normalized.layers[0]?.name, 'Layer 1');
  assert.equal(normalized.layers[0]?.id, 'legacy-layer');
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
  const layer1 = createSketchLayer('Back', 'triangleField');
  const layer2 = createSketchLayer('Front', 'triangleField', {
    overrides: {
      ...createDefaultLayerOverrides(false),
      layout: true
    },
    params: { triangleCount: 12 }
  });

  const visible = resolveVisibleLayers({
    type: 'triangleField',
    params,
    layers: [layer1, layer2]
  });

  assert.deepEqual(
    visible.map((layer) => layer.name),
    ['Back', 'Front']
  );
});

test('reorderSketchLayers swaps adjacent layers', () => {
  const layers = [
    createSketchLayer('Layer 1', 'triangleField'),
    createSketchLayer('Layer 2', 'triangleField'),
    createSketchLayer('Layer 3', 'triangleField')
  ];

  const movedDown = reorderSketchLayers(layers, 0, 'down');
  assert.deepEqual(
    movedDown.map((layer) => layer.name),
    ['Layer 2', 'Layer 1', 'Layer 3']
  );

  const movedUp = reorderSketchLayers(movedDown, 2, 'up');
  assert.deepEqual(
    movedUp.map((layer) => layer.name),
    ['Layer 2', 'Layer 3', 'Layer 1']
  );
});

test('parsePersistedSketchDocument round-trips multi-layer sketches', () => {
  const params = getDefaultSketchParams('triangleField');
  const layer1 = createSketchLayer('Background', 'triangleField');
  const layer2 = createSketchLayer('Foreground', 'triangleField', {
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
  assert.deepEqual(parsed.layers?.[1]?.params.palette, paletteFromColors(['#ffffff', '#000000']));
});

test('parsePersistedSketchDocument merges stroke and line defaults into saved layers', () => {
  const params = getDefaultSketchParams('triangleField');
  const layer = createSketchLayer('Layer 1', 'triangleField', {
    overrides: createDefaultLayerOverrides(true),
    params: {
      triangleCount: 12
    }
  });
  const {
    strokeBasis: _strokeBasis,
    strokeColor: _strokeColor,
    lineWidth: _lineWidth,
    lineFormat: _lineFormat,
    lineBasis: _lineBasis,
    ...legacyLayerParams
  } = layer.params;

  const parsed = parsePersistedSketchDocument({
    id: 'legacy-layers',
    name: 'Legacy layers',
    type: 'triangleField',
    params,
    layers: [{ ...layer, params: legacyLayerParams }],
    activeLayerId: layer.id
  });

  assert.equal(parsed.layers?.[0]?.params.strokeBasis, undefined);
  assert.equal(parsed.layers?.[0]?.overrides?.layout, true);
  assert.equal(parsed.layers?.[0]?.overrides?.stroke, true);
  assert.equal(resolveLayerParams('triangleField', parsed.params, parsed.layers![0]).strokeBasis, 'defined');
  assert.equal(resolveLayerParams('triangleField', parsed.params, parsed.layers![0]).lineWidth, 0);
  assert.equal(parsed.layers?.[0]?.params.triangleCount, 12);
});

test('createSketchLayer defaults to implicit full frame without serializing frame fields', () => {
  const layer = createSketchLayer('Layer 1', 'triangleField');
  const params = getDefaultSketchParams('triangleField');

  assert.equal(layer.frameX, undefined);
  assert.deepEqual(resolveLayerPlacementFrame(params, layer), {
    x: 0,
    y: 0,
    width: params.canvasWidth,
    height: params.canvasHeight
  });
});

test('parsePersistedSketchDocument preserves layer frame and sourceImage fields', () => {
  const params = getDefaultSketchParams('imageTriangleMosaic');
  const layer = createSketchLayer('Poster', 'imageTriangleMosaic', {});
  const layerWithImage = {
    ...layer,
    frameX: 25,
    frameY: 25,
    frameWidth: 50,
    frameHeight: 50,
    sourceImage: {
      path: 'example-image-mosaic/poster.png',
      width: 540,
      height: 960
    },
    imageFit: 'cover' as const
  };

  const parsed = parsePersistedSketchDocument({
    id: 'frame-layer-test',
    name: 'Frame layer test',
    type: 'imageTriangleMosaic',
    params,
    layers: [layerWithImage],
    activeLayerId: layerWithImage.id
  });

  assert.equal(parsed.layers?.[0]?.frameX, 25);
  assert.equal(parsed.layers?.[0]?.frameWidth, 50);
  assert.equal(parsed.layers?.[0]?.sourceImages?.[0]?.path, 'example-image-mosaic/poster.png');
  assert.equal(parsed.layers?.[0]?.sourceImage, undefined);
});
