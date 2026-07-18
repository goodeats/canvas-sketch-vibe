import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildSketchAssetFilename,
  dedupeSketchAssetFilename,
  formatSketchImageBytes,
  sanitizeSketchAssetBasename
} from './sketch-asset-filename.js';

describe('sketchAssetFilename', () => {
  it('buildSketchAssetFilename replaces blob and normalizes extension', () => {
    assert.equal(buildSketchAssetFilename('blob', 'image/jpeg'), 'image.jpg');
    assert.equal(buildSketchAssetFilename('Vacation Photo.HEIC', 'image/jpeg'), 'Vacation-Photo.jpg');
  });

  it('sanitizeSketchAssetBasename strips path segments', () => {
    assert.equal(sanitizeSketchAssetBasename('/Users/me/DSC_0001.JPG'), 'DSC_0001.JPG');
    assert.equal(sanitizeSketchAssetBasename('blob'), 'image');
  });

  it('dedupeSketchAssetFilename appends numeric suffixes', () => {
    const taken = new Set(['poster.jpg', 'poster-2.jpg']);
    assert.equal(dedupeSketchAssetFilename('poster.jpg', taken), 'poster-3.jpg');
  });

  it('formatSketchImageBytes renders KB and MB', () => {
    assert.equal(formatSketchImageBytes(512_000), '500 KB');
    assert.match(formatSketchImageBytes(2_621_440), /^2\.5 MB$/);
  });
});
