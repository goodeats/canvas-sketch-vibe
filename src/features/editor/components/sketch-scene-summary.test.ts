import test from 'node:test';
import assert from 'node:assert/strict';
import { formatSketchSceneSummary } from './sketchSceneSummary.js';

test('formatSketchSceneSummary joins type, layout, and placement labels', () => {
  assert.equal(
    formatSketchSceneSummary('triangleField', {
      layoutStyle: 'random',
      placementMode: 'scatter'
    }),
    'Triangle Field · Random · Scatter'
  );
});
