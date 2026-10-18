import assert from 'node:assert/strict';
import { test } from 'vitest';
import { formatSketchSceneSummary } from './sketch-scene-summary.js';

test('formatSketchSceneSummary joins type, layout, and placement labels', () => {
  assert.equal(
    formatSketchSceneSummary('triangleField', {
      layoutStyle: 'random',
      placementMode: 'scatter'
    }),
    'Triangle Field · Random · Scatter'
  );
});
