import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildSketchDraft } from './defaults.js';
import { createDesignRow, seedSketchDesignRows } from './design-rows.js';
import { createDefaultLayerOverrides, ensureMultiLayerDesignRows } from './layer-overrides.js';
import { createSketchLayer } from './layers.js';

test('ensureMultiLayerDesignRows seeds missing layer rows and enables overrides', () => {
  const draft = buildSketchDraft('triangleField');
  draft.designRows = {
    ...seedSketchDesignRows(draft.type, draft.params),
    layout: [createDesignRow({ triangleCount: 777 }, true)]
  };

  const layer0 = {
    ...createSketchLayer('Layer 1', draft.type),
    overrides: createDefaultLayerOverrides(false),
    params: {}
  };
  const layer1 = {
    ...createSketchLayer('Layer 2', draft.type),
    overrides: { ...createDefaultLayerOverrides(false), layout: true, palette: true },
    params: {
      triangleCount: 77,
      palette: [{ id: 'palette-legacy-0', color: '#ff0067', visible: true }]
    }
  };

  const layers = ensureMultiLayerDesignRows(draft.type, draft.params, [layer0, layer1], draft.designRows);

  assert.equal(layers[0]?.designRows?.layout?.[0]?.params.triangleCount, 777);
  assert.equal(layers[0]?.overrides?.layout, true);
  assert.equal(layers[0]?.overrides?.palette, true);
  assert.ok((layers[0]?.designRows?.size?.length ?? 0) > 0);

  assert.equal(layers[1]?.designRows?.layout?.[0]?.params.triangleCount, 77);
  assert.equal(layers[1]?.overrides?.layout, true);
  assert.equal(layers[1]?.designRows?.palette?.[0]?.params.palette?.[0]?.color, '#ff0067');
});

test('ensureMultiLayerDesignRows is a no-op for single-layer stacks', () => {
  const draft = buildSketchDraft('triangleField');
  const layers = ensureMultiLayerDesignRows(
    draft.type,
    draft.params,
    draft.layers,
    draft.designRows ?? seedSketchDesignRows(draft.type, draft.params)
  );

  assert.equal(layers, draft.layers);
});
