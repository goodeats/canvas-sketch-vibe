import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildSketchDraft, createDesignRow, resolveLayerParams } from '@shared/sketch';
import { applyLayerGroupOverride } from '@shared/sketch/layer-overrides.js';
import { ensureLayerGroupOverride } from './use-layer-group-params-prefix.js';

test('multi-layer layout edits use per-layer design rows after ensure override', () => {
  const draft = buildSketchDraft('triangleField');
  const layer2Base = draft.layers[0]!;
  const layer2DesignRows = {
    layout: [createDesignRow({ triangleCount: 2200 }, true)]
  };
  let layer2 = {
    ...layer2Base,
    id: 'layer-2',
    name: 'Layer 2',
    designRows: layer2DesignRows,
    ...applyLayerGroupOverride(draft.type, draft.params, layer2Base, 'layout', true)
  };

  const draftValues = {
    ...draft,
    layers: [draft.layers[0]!, layer2],
    designRows: {
      ...draft.designRows,
      layout: [createDesignRow({ triangleCount: 200 }, true)]
    }
  };

  const layers = [...draftValues.layers];
  const layer0 = layers[0]!;
  layers[0] = {
    ...layer0,
    designRows: {
      ...layer0.designRows,
      layout: [createDesignRow({ triangleCount: 200 }, true)]
    },
    ...applyLayerGroupOverride(draft.type, draft.params, layer0, 'layout', true)
  };

  const nextDraft = { ...draftValues, layers };
  const resolvedLayer0 = resolveLayerParams(
    nextDraft.type,
    nextDraft.params,
    nextDraft.layers[0]!,
    nextDraft.designRows
  );
  const resolvedLayer1 = resolveLayerParams(
    nextDraft.type,
    nextDraft.params,
    nextDraft.layers[1]!,
    nextDraft.designRows
  );

  assert.equal(resolvedLayer0.triangleCount, 200);
  assert.equal(resolvedLayer1.triangleCount, 2200);
});

test('ensureLayerGroupOverride enables layout override when multiple layers exist', () => {
  const draft = buildSketchDraft('triangleField');
  const layer2 = {
    ...draft.layers[0]!,
    id: 'layer-2',
    name: 'Layer 2'
  };
  const values: typeof draft = {
    ...draft,
    layers: [draft.layers[0]!, layer2]
  };

  const setCalls: Array<{ index: number; overrides: boolean }> = [];
  const setValue = (name: `layers.${number}`, layer: (typeof draft.layers)[number]) => {
    const index = Number(name.split('.')[1]);
    setCalls.push({ index, overrides: layer.overrides?.layout ?? false });
    values.layers[index] = layer;
  };

  ensureLayerGroupOverride(() => values, setValue, 0, 'layout');

  assert.equal(setCalls.length, 1);
  assert.equal(setCalls[0]?.index, 0);
  assert.equal(setCalls[0]?.overrides, true);
  assert.equal(values.layers[0]?.overrides?.layout, true);
});
