import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createDefaultLayerOverrides, createSketchLayer, getDefaultSketchParams } from '@shared/sketch';
import { buildDraftFromSketch } from './sketch-draft.js';

test('buildDraftFromSketch seeds multi-layer design rows for legacy sketches', () => {
  const type = 'triangleField' as const;
  const params = {
    ...getDefaultSketchParams(type),
    triangleCount: 777
  };

  const draft = buildDraftFromSketch({
    id: 'yoyo-like',
    name: 'yoyo-like',
    description: '',
    type,
    editorMode: 'form',
    script: '',
    createdAt: '2026-05-31T00:00:00.000Z',
    updatedAt: '2026-05-31T00:00:00.000Z',
    params,
    layers: [
      {
        ...createSketchLayer('Layer 1', type),
        overrides: createDefaultLayerOverrides(false),
        params: {}
      },
      {
        ...createSketchLayer('red 2', type),
        overrides: { ...createDefaultLayerOverrides(false), layout: true },
        params: { triangleCount: 77 }
      }
    ],
    activeLayerId: undefined
  });

  assert.ok((draft.layers[0]?.designRows?.layout?.length ?? 0) > 0);
  assert.equal(draft.layers[0]?.overrides?.layout, true);
  assert.equal(draft.layers[0]?.designRows?.layout?.[0]?.params.triangleCount, 777);
  assert.equal(draft.layers[1]?.designRows?.layout?.[0]?.params.triangleCount, 77);
  assert.ok((draft.layers[0]?.designRows?.size?.length ?? 0) > 0);
  assert.ok((draft.layers[0]?.designRows?.palette?.length ?? 0) > 0);
});
