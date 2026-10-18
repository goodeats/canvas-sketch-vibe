import assert from 'node:assert/strict';
import { test } from 'vitest';
import { createTemplateLayer } from './layers.js';
import {
  addTemplateFieldEntry,
  applyTemplateFieldEntries,
  listTemplateFieldEntries,
  removeTemplateFieldEntry
} from './field-variants.js';

test('listTemplateFieldEntries synthesizes a row from scalar fields', () => {
  const layer = createTemplateLayer('Test', {
    kind: 'triangle',
    size: 95,
    inset: 0.5,
    sides: 3,
    rotationDeg: 0,
    steps: []
  });

  const entries = listTemplateFieldEntries(layer, 'size');
  assert.equal(entries.length, 1);
  assert.equal(entries[0]?.value, 95);
  assert.equal(entries[0]?.visible, true);
});

test('addTemplateFieldEntry keeps scalar in sync with first visible row', () => {
  const layer = createTemplateLayer('Test', {
    kind: 'triangle',
    size: 95,
    inset: 0.5,
    sides: 3,
    rotationDeg: 0,
    steps: []
  });

  const next = addTemplateFieldEntry(layer, 'size', 120);
  assert.equal(next.size, 95);
  assert.equal(listTemplateFieldEntries(next, 'size').length, 2);

  const hiddenPrimary = applyTemplateFieldEntries(next, 'size', [
    { id: 'a', value: 95, visible: false },
    { id: 'b', value: 120, visible: true }
  ]);
  assert.equal(hiddenPrimary.size, 120);
});

test('removeTemplateFieldEntry requires at least one row', () => {
  const layer = createTemplateLayer('Test', {
    kind: 'triangle',
    size: 95,
    inset: 0.5,
    sides: 3,
    rotationDeg: 0,
    steps: []
  });

  const entryId = listTemplateFieldEntries(layer, 'size')[0]!.id;
  const removed = removeTemplateFieldEntry(layer, 'size', entryId);
  assert.equal(removed.size, 95);
  assert.equal(listTemplateFieldEntries(removed, 'size').length, 1);
});
