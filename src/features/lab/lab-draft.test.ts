import assert from 'node:assert/strict';
import { parseRecipe } from '@canvas-sketch-vibe/triangle-core';
import { describe, it } from 'vitest';
import {
  blankLayer,
  MAX_IMAGE_DECODED_BYTES,
  pngFileError,
  removeImage,
  setFillBasis,
  setImage,
  setImageFit,
  setStrokeBasis
} from './lab-draft';

/** 2×2 PNG from fixtures/recipes/v1/tone-darken-quadrant.json. */
const PNG_URI =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAGUlEQVR4AQXBAQ0AAAzDIJbcv+UeRNJNwgM+/wYAjSzeDQAAAABJRU5ErkJggg==';

function recipeWith(layer: ReturnType<typeof blankLayer>) {
  return {
    schemaVersion: 1,
    canvas: { width: 200, height: 200, background: '#ffffff' },
    layers: [layer]
  };
}

describe('lab draft image helpers', () => {
  it('setImage writes the recipeV1 data-uri object and keeps fit', () => {
    const layer = blankLayer();
    setImage(layer, PNG_URI, 'contain');

    assert.deepEqual(layer.designs.image, {
      source: { type: 'data-uri', uri: PNG_URI },
      fit: 'contain'
    });
  });

  it('setImage defaults fit to cover', () => {
    const layer = blankLayer();
    setImage(layer, PNG_URI);

    assert.equal(layer.designs.image?.fit, 'cover');
  });

  it('setImageFit changes only the fit', () => {
    const layer = blankLayer();
    setImage(layer, PNG_URI, 'cover');
    setImageFit(layer, 'fill');

    assert.deepEqual(layer.designs.image, {
      source: { type: 'data-uri', uri: PNG_URI },
      fit: 'fill'
    });
  });

  it('setFillBasis writes a pixel basis instead of ignoring it', () => {
    const layer = blankLayer();
    setImage(layer, PNG_URI);
    setFillBasis(layer, 'pixel');

    assert.deepEqual(layer.designs.fill, { basis: 'pixel' });
    assert.doesNotThrow(() => parseRecipe(recipeWith(layer)));
  });

  it('setStrokeBasis writes a pixel basis', () => {
    const layer = blankLayer();
    setImage(layer, PNG_URI);
    setStrokeBasis(layer, 'pixel');

    assert.deepEqual(layer.designs.stroke, { basis: 'pixel' });
    assert.doesNotThrow(() => parseRecipe(recipeWith(layer)));
  });

  it('removeImage drops image, tone, and placement and resets pixel bases', () => {
    const layer = blankLayer();
    setImage(layer, PNG_URI);
    setFillBasis(layer, 'pixel');
    setStrokeBasis(layer, 'pixel');
    layer.designs.tone = { amount: -0.2 };
    layer.designs.placement = { action: 'skip' };

    removeImage(layer);

    assert.equal(layer.designs.image, undefined);
    assert.equal(layer.designs.tone, undefined);
    assert.equal(layer.designs.placement, undefined);
    assert.deepEqual(layer.designs.fill, { basis: 'palette-random' });
    assert.deepEqual(layer.designs.stroke, { basis: 'palette-random' });
    assert.doesNotThrow(() => parseRecipe(recipeWith(layer)));
  });

  it('removeImage leaves non-pixel fill and stroke bases alone', () => {
    const layer = blankLayer();
    setImage(layer, PNG_URI);
    setFillBasis(layer, 'range');
    setStrokeBasis(layer, 'defined');

    removeImage(layer);

    assert.equal(layer.designs.fill.basis, 'range');
    assert.equal(layer.designs.stroke?.basis, 'defined');
  });

  it('pngFileError accepts PNGs at or under the decoded cap', () => {
    assert.equal(pngFileError({ type: 'image/png', name: 'photo.png', size: 100 }), null);
    assert.equal(pngFileError({ type: '', name: 'photo.PNG', size: 100 }), null);
    assert.equal(pngFileError({ type: 'image/png', name: 'edge.png', size: MAX_IMAGE_DECODED_BYTES }), null);
  });

  it('pngFileError rejects non-PNG files and oversized PNGs', () => {
    assert.match(pngFileError({ type: 'image/jpeg', name: 'photo.jpg', size: 100 }) ?? '', /PNG/);
    assert.match(pngFileError({ type: 'image/webp', name: 'photo.webp', size: 100 }) ?? '', /PNG/);
    assert.match(pngFileError({ type: 'image/jpeg', name: 'photo.png', size: 100 }) ?? '', /PNG/);
    assert.match(
      pngFileError({ type: 'image/png', name: 'big.png', size: MAX_IMAGE_DECODED_BYTES + 1 }) ?? '',
      /512/
    );
  });
});
