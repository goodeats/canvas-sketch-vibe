import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'vitest';
import { buildSketchDraft } from './defaults.js';
import { DEFAULT_NEW_SKETCH_LAYER_ID } from './layers.js';
import { parsePersistedSketchDocument } from './schemas.js';

const REF_DATE = new Date('2026-05-30T12:00:00.000Z');
const EXAMPLE_PATH = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../sketches/examples/default-new-sketch.json'
);

const SYNC_HINT =
  'Golden /new example is stale. Run: npm run sync:default-new-sketch — then commit sketches/examples/default-new-sketch.json';

function expectedNewSketchDraft() {
  return buildSketchDraft('triangleField', { sketchCount: 1, date: REF_DATE });
}

test('default-new-sketch.json matches buildSketchDraft triangleField defaults', () => {
  try {
    const raw = JSON.parse(readFileSync(EXAMPLE_PATH, 'utf8'));
    const parsed = parsePersistedSketchDocument(raw);
    const expected = expectedNewSketchDraft();

    assert.equal(parsed.type, expected.type, SYNC_HINT);
    assert.equal(parsed.editorMode, expected.editorMode, SYNC_HINT);
    assert.equal(parsed.script, expected.script, SYNC_HINT);
    assert.deepEqual(parsed.params, expected.params, SYNC_HINT);
    assert.deepEqual(parsed.designRows, expected.designRows, SYNC_HINT);
    assert.equal(parsed.activeLayerId, DEFAULT_NEW_SKETCH_LAYER_ID, SYNC_HINT);
    assert.equal(parsed.layers?.[0]?.id, DEFAULT_NEW_SKETCH_LAYER_ID, SYNC_HINT);
    assert.equal(expected.activeLayerId, DEFAULT_NEW_SKETCH_LAYER_ID, SYNC_HINT);
    assert.equal(expected.layers[0]?.id, DEFAULT_NEW_SKETCH_LAYER_ID, SYNC_HINT);
    assert.ok(parsed.layers, SYNC_HINT);
    assert.equal(parsed.layers.length, 1, SYNC_HINT);
    assert.deepEqual(parsed.layers[0]?.params, expected.layers[0]?.params, SYNC_HINT);
    assert.deepEqual(parsed.layers[0]?.overrides, expected.layers[0]?.overrides, SYNC_HINT);
    assert.deepEqual(parsed.export, expected.export, SYNC_HINT);
  } catch (error) {
    if (error instanceof assert.AssertionError && !error.message.includes('sync:default-new-sketch')) {
      error.message = `${error.message}\n\n${SYNC_HINT}`;
    }

    throw error;
  }
});
