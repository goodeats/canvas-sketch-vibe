import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildDefaultSketchMetadata,
  formatSketchMetadataDate,
  resolveNextSketchSequence
} from './defaults.js';

const may30_2026 = new Date(2026, 4, 30, 15, 30);

test('formatSketchMetadataDate uses local calendar date', () => {
  assert.equal(formatSketchMetadataDate(may30_2026), '2026-05-30');
});

test('buildDefaultSketchMetadata uses local date and sequence', () => {
  assert.deepEqual(
    buildDefaultSketchMetadata({ sketchCount: 6, date: may30_2026 }),
    {
      name: 'Sketch 2026-05-30 #6',
      description: ''
    }
  );
});

test('resolveNextSketchSequence picks max auto-generated sequence for the date', () => {
  const sketches = [
    { name: 'Sketch 2026-05-30 #3' },
    { name: 'Sketch 2026-05-30 #6' },
    { name: 'Manual Name' },
    { name: 'Sketch 2026-05-29 #99' }
  ];

  assert.equal(resolveNextSketchSequence(sketches, may30_2026), 7);
});

test('resolveNextSketchSequence starts at 1 when no names match the date', () => {
  assert.equal(
    resolveNextSketchSequence([{ name: 'Triangle Study' }], may30_2026),
    1
  );
});
