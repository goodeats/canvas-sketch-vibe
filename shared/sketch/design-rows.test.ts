import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getDefaultSketchParams } from './defaults.js';
import {
  createDesignRow,
  duplicateDesignRow,
  reorderDesignRows,
  resolveActiveDesignRow,
  resolveDesignGroupParams
} from './design-rows.js';
import { createDefaultLayerOverrides, resolveLayerParams } from './layer-overrides.js';
import { createSketchLayer } from './layers.js';

test('resolveActiveDesignRow returns first visible row in order', () => {
  const rows = [
    createDesignRow({ fillBasis: 'defined' }, false),
    createDesignRow({ fillBasis: 'random' }, true),
    createDesignRow({ fillBasis: 'paletteLoop' }, true)
  ];

  assert.equal(resolveActiveDesignRow(rows)?.params.fillBasis, 'random');
});

test('resolveActiveDesignRow falls back to first row when none visible', () => {
  const rows = [
    createDesignRow({ fillBasis: 'defined' }, false),
    createDesignRow({ fillBasis: 'random' }, false)
  ];

  assert.equal(resolveActiveDesignRow(rows)?.params.fillBasis, 'defined');
});

test('resolveDesignGroupParams uses active design row values', () => {
  const params = getDefaultSketchParams('triangleField');
  const designRows = {
    fill: [
      createDesignRow({ fillBasis: 'defined', fillColor: '#112233' }, false),
      createDesignRow({ fillBasis: 'defined', fillColor: '#aabbcc' }, true)
    ]
  };

  const resolved = resolveDesignGroupParams('fill', designRows, params);

  assert.equal(resolved.fillBasis, 'defined');
  assert.equal(resolved.fillColor, '#aabbcc');
});

test('resolveLayerParams applies sketch design rows for inherited groups', () => {
  const sketchParams = getDefaultSketchParams('triangleField');
  const layer = createSketchLayer('Layer 1', 'triangleField');
  const designRows = {
    layout: [createDesignRow({ triangleCount: 42 }, true)]
  };

  const resolved = resolveLayerParams('triangleField', sketchParams, layer, designRows);

  assert.equal(resolved.triangleCount, 42);
});

test('resolveLayerParams applies layer design rows for overridden groups', () => {
  const sketchParams = getDefaultSketchParams('triangleField');
  const layer = createSketchLayer('Layer 1', 'triangleField', {
    overrides: {
      ...createDefaultLayerOverrides(false),
      fill: true
    },
    params: { fillBasis: 'random' },
    designRows: {
      fill: [createDesignRow({ fillBasis: 'defined', fillColor: '#ff00ff' }, true)]
    }
  });

  const resolved = resolveLayerParams('triangleField', sketchParams, layer);

  assert.equal(resolved.fillBasis, 'defined');
  assert.equal(resolved.fillColor, '#ff00ff');
});

test('reorderDesignRows swaps adjacent entries', () => {
  const rows = [
    createDesignRow({ fillBasis: 'defined' }),
    createDesignRow({ fillBasis: 'random' })
  ];

  const next = reorderDesignRows(rows, 1, 'up');

  assert.equal(next[0]?.params.fillBasis, 'random');
  assert.equal(next[1]?.params.fillBasis, 'defined');
});

test('duplicateDesignRow clones params with a new id', () => {
  const row = createDesignRow({ fillBasis: 'defined', fillColor: '#123456' });
  const copy = duplicateDesignRow(row);

  assert.notEqual(copy.id, row.id);
  assert.equal(copy.visible, true);
  assert.deepEqual(copy.params, row.params);
});
