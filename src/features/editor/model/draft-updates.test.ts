import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildSketchDraft,
  buildSketchTypeState,
  createDesignRow,
  getDefaultSketchParams,
  resolveLayerParams
} from '@shared/sketch';
import { updateType } from './draft-updates.js';

test('buildSketchTypeState seeds designRows from type defaults', () => {
  const layered = getDefaultSketchParams('layeredTriangleField');
  const state = buildSketchTypeState('layeredTriangleField');

  assert.equal(state.params.triangleCount, layered.triangleCount);
  assert.equal(state.designRows?.layout?.[0]?.params.triangleCount, layered.triangleCount);
  assert.equal(state.layers.length, 1);
  assert.equal(state.activeLayerId, state.layers[0]?.id);
});

test('updateType replaces stale sketch designRows when scene preset changes', () => {
  const draft = buildSketchDraft('triangleField');
  draft.designRows = {
    ...draft.designRows,
    layout: [createDesignRow({ triangleCount: 999 }, true)]
  };

  const next = updateType(draft, 'layeredTriangleField');
  const layered = getDefaultSketchParams('layeredTriangleField');

  assert.equal(next.params.triangleCount, layered.triangleCount);
  assert.equal(next.designRows?.layout?.[0]?.params.triangleCount, layered.triangleCount);
  assert.notEqual(next.designRows?.layout?.[0]?.params.triangleCount, 999);
});

test('updateType keeps resolved layer params aligned with reseeded designRows', () => {
  const draft = buildSketchDraft('triangleField');
  draft.designRows = {
    ...draft.designRows,
    layout: [createDesignRow({ triangleCount: 999 }, true)]
  };

  const next = updateType(draft, 'layeredTriangleField');
  const layer = next.layers[0];
  assert.ok(layer);

  const resolved = resolveLayerParams(next.type, next.params, layer, next.designRows);
  const layered = getDefaultSketchParams('layeredTriangleField');

  assert.equal(resolved.triangleCount, layered.triangleCount);
});

test('updateType preserves metadata and export settings', () => {
  const draft = buildSketchDraft('triangleField');
  draft.name = 'My Experiment';
  draft.description = 'Notes';
  draft.export = { ...draft.export, encoding: 'image/jpeg' };

  const next = updateType(draft, 'burstTriangleField');

  assert.equal(next.name, 'My Experiment');
  assert.equal(next.description, 'Notes');
  assert.equal(next.export.encoding, 'image/jpeg');
  assert.equal(next.type, 'burstTriangleField');
});
