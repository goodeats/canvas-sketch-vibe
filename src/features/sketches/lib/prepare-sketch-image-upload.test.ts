import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { MAX_SKETCH_ASSET_BYTES } from '@shared/sketch';
import {
  normalizeOriginalFileName,
  shouldCompressSketchImage,
  sketchImageTooLargeError
} from './prepare-sketch-image-upload';

describe('prepareSketchImageUpload helpers', () => {
  it('shouldCompressSketchImage is true only above the upload cap', () => {
    assert.equal(shouldCompressSketchImage(MAX_SKETCH_ASSET_BYTES), false);
    assert.equal(shouldCompressSketchImage(MAX_SKETCH_ASSET_BYTES + 1), true);
  });

  it('normalizeOriginalFileName falls back for empty names', () => {
    assert.equal(normalizeOriginalFileName('  '), 'image');
    assert.equal(normalizeOriginalFileName(' portrait.jpg '), 'portrait.jpg');
  });

  it('sketchImageTooLargeError mentions the MB cap', () => {
    assert.match(sketchImageTooLargeError(), /3MB/i);
  });
});
