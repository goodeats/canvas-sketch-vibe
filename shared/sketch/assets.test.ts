import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { resolveSketchAssetFilename } from './assets.js';

describe('sketch assets', () => {
  it('resolveSketchAssetFilename returns filename for matching sketch paths', () => {
    assert.equal(
      resolveSketchAssetFilename('example-image-stack/poster.jpg', 'example-image-stack'),
      'poster.jpg'
    );
  });

  it('resolveSketchAssetFilename rejects other sketch ids', () => {
    assert.equal(
      resolveSketchAssetFilename('other-sketch/poster.jpg', 'example-image-stack'),
      null
    );
  });
});
