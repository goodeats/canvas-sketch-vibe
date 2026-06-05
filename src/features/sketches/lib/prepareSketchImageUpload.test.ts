import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { MAX_SKETCH_ASSET_BYTES } from '@shared/sketch';
import {
  formatSketchImageBytes,
  shouldCompressSketchImage,
  sketchImageTooLargeError
} from './prepareSketchImageUpload';

describe('prepareSketchImageUpload helpers', () => {
  it('shouldCompressSketchImage is true only above the upload cap', () => {
    assert.equal(shouldCompressSketchImage(MAX_SKETCH_ASSET_BYTES), false);
    assert.equal(shouldCompressSketchImage(MAX_SKETCH_ASSET_BYTES + 1), true);
  });

  it('formatSketchImageBytes renders KB and MB', () => {
    assert.equal(formatSketchImageBytes(512_000), '500 KB');
    assert.match(formatSketchImageBytes(2_621_440), /^2\.5 MB$/);
  });

  it('sketchImageTooLargeError mentions the MB cap', () => {
    assert.match(sketchImageTooLargeError(), /3MB/i);
  });
});
