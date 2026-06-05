import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildSketchDraft } from './defaults.js';
import { createSketchLayer } from './layers.js';
import { validatePixelSamplingLayers } from './validation.js';

test('validatePixelSamplingLayers passes when pixel basis has source image', () => {
  const draft = buildSketchDraft('imageTriangleMosaic');
  const layer = draft.layers[0]!;

  draft.layers = [
    {
      ...layer,
      sourceImages: [
        {
          id: 'img-poster',
          path: 'example-image-mosaic/poster.png',
          width: 540,
          height: 960,
          visible: true,
          opacity: 1
        }
      ]
    }
  ];

  assert.deepEqual(validatePixelSamplingLayers(draft), []);
});

test('validatePixelSamplingLayers errors when pixel basis lacks source image', () => {
  const draft = buildSketchDraft('imageTriangleMosaic');
  draft.layers = [createSketchLayer('Poster', 'imageTriangleMosaic')];

  const errors = validatePixelSamplingLayers(draft);
  assert.equal(errors.length, 1);
  assert.match(errors[0]!, /pixel sampling/i);
});
