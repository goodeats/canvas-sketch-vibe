import { test } from 'vitest';
import assert from 'node:assert/strict';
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
