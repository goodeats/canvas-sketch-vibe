import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildSketchDraft } from './defaults.js';
import { createDesignRow, migrateLayerFromSketchDesignRows } from './design-rows.js';

test('migrateLayerFromSketchDesignRows copies sketch design rows onto layer 0', () => {
  const draft = buildSketchDraft('triangleField');
  draft.designRows = {
    layout: [createDesignRow({ triangleCount: 5000 }, true)]
  };

  const layer0 = draft.layers[0]!;
  assert.equal(layer0.designRows?.layout, undefined);

  const migrated = migrateLayerFromSketchDesignRows(
    draft.type,
    draft.params,
    layer0,
    draft.designRows
  );

  assert.equal(migrated.designRows?.layout?.[0]?.params.triangleCount, 5000);
});

test('migrateLayerFromSketchDesignRows is a no-op when layer already has design rows', () => {
  const draft = buildSketchDraft('triangleField');
  const layer0 = {
    ...draft.layers[0]!,
    designRows: {
      layout: [createDesignRow({ triangleCount: 8 }, true)]
    }
  };

  const migrated = migrateLayerFromSketchDesignRows(
    draft.type,
    draft.params,
    layer0,
    { layout: [createDesignRow({ triangleCount: 5000 }, true)] }
  );

  assert.equal(migrated.designRows?.layout?.[0]?.params.triangleCount, 8);
});
