import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import {
  isHeicLikePhoto,
  isSupportedPhotoFile,
  PHOTO_FILE_ACCEPT,
  photoExtension,
  unsupportedPhotoMessage
} from './accept.js';

describe('photo accept', () => {
  it('accepts PNG, JPEG, WebP, HEIC, and HEIF by MIME', () => {
    assert.equal(isSupportedPhotoFile({ type: 'image/png', name: 'a.bin' }), true);
    assert.equal(isSupportedPhotoFile({ type: 'image/jpeg', name: 'a.bin' }), true);
    assert.equal(isSupportedPhotoFile({ type: 'image/webp', name: 'a.bin' }), true);
    assert.equal(isSupportedPhotoFile({ type: 'image/heic', name: 'a.bin' }), true);
    assert.equal(isSupportedPhotoFile({ type: 'image/heif', name: 'a.bin' }), true);
  });

  it('accepts empty or octet-stream MIME when the extension is a photo', () => {
    assert.equal(isSupportedPhotoFile({ type: '', name: 'IMG_0001.HEIC' }), true);
    assert.equal(isSupportedPhotoFile({ type: '', name: 'photo.heif' }), true);
    assert.equal(isSupportedPhotoFile({ type: '', name: 'photo.JPG' }), true);
    assert.equal(isSupportedPhotoFile({ type: '', name: 'photo.jpeg' }), true);
    assert.equal(isSupportedPhotoFile({ type: '', name: 'photo.webp' }), true);
    assert.equal(isSupportedPhotoFile({ type: '', name: 'photo.png' }), true);
    assert.equal(isSupportedPhotoFile({ type: 'application/octet-stream', name: 'from-iphone.heic' }), true);
  });

  it('rejects unsupported types even with a .png name', () => {
    assert.equal(isSupportedPhotoFile({ type: 'image/gif', name: 'photo.png' }), false);
    assert.equal(isSupportedPhotoFile({ type: 'text/plain', name: 'photo.heic' }), false);
    assert.equal(isSupportedPhotoFile({ type: '', name: 'photo.gif' }), false);
    assert.equal(isSupportedPhotoFile({ type: '', name: 'photo' }), false);
  });

  it('detects HEIC-like files including empty MIME + .heic', () => {
    assert.equal(isHeicLikePhoto({ type: 'image/heic', name: 'a.jpg' }), true);
    assert.equal(isHeicLikePhoto({ type: 'image/heif', name: 'a.jpg' }), true);
    assert.equal(isHeicLikePhoto({ type: '', name: 'IMG.HEIC' }), true);
    assert.equal(isHeicLikePhoto({ type: 'application/octet-stream', name: 'x.heif' }), true);
    assert.equal(isHeicLikePhoto({ type: 'image/jpeg', name: 'x.heic' }), false);
    assert.equal(isHeicLikePhoto({ type: '', name: 'x.jpg' }), false);
  });

  it('exposes a file input accept list covering MIME and extensions', () => {
    assert.match(PHOTO_FILE_ACCEPT, /image\/heic/);
    assert.match(PHOTO_FILE_ACCEPT, /\.heic/);
    assert.match(PHOTO_FILE_ACCEPT, /image\/jpeg/);
    assert.match(PHOTO_FILE_ACCEPT, /image\/webp/);
    assert.equal(photoExtension('path/to/Photo.Heic'), '.heic');
    assert.match(unsupportedPhotoMessage(), /HEIC/);
  });
});
