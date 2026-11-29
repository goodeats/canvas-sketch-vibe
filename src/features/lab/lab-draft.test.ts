import assert from 'node:assert/strict';
import { parseRecipe, RELEASED_ENGINE_VERSIONS } from '@canvas-sketch-vibe/triangle-core';
import { DEFAULT_CANVAS_HEIGHT, DEFAULT_CANVAS_WIDTH } from '@shared/sketch';
import { describe, it } from 'vitest';
import {
  blankLayer,
  blankRecipe,
  defaultTone,
  engineSupportsTone,
  MAX_IMAGE_DECODED_BYTES,
  pngFileError,
  removeImage,
  setFillBasis,
  setImage,
  setImageFit,
  setStrokeBasis,
  setTone,
  setToneAmount,
  setToneHueRange,
  setToneMode,
  setTonePreset,
  setToneTarget,
  snapToneAmount,
  tonePresetOf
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

describe('lab blank recipe', () => {
  it('starts at the 9:16 iPhone portrait canvas (1080×1920)', () => {
    const recipe = blankRecipe();

    assert.equal(recipe.canvas.width, DEFAULT_CANVAS_WIDTH);
    assert.equal(recipe.canvas.height, DEFAULT_CANVAS_HEIGHT);
    assert.deepEqual([recipe.canvas.width, recipe.canvas.height], [1080, 1920]);
    assert.equal(recipe.layers.length, 1);
  });

  it('parses as a recipeV1 document', () => {
    assert.doesNotThrow(() => parseRecipe(blankRecipe()));
  });
});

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
    layer.designs.tone = defaultTone();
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

describe('lab draft tone helpers', () => {
  function toneLayer() {
    const layer = blankLayer();
    setImage(layer, PNG_URI);
    setTone(layer, true);
    return layer;
  }

  it('engineSupportsTone starts at 2.3.0 in the released list', () => {
    assert.equal(engineSupportsTone('2.3.0'), true);
    assert.equal(engineSupportsTone(RELEASED_ENGINE_VERSIONS.at(-1) ?? ''), true);
    assert.equal(engineSupportsTone('2.2.0'), false);
    assert.equal(engineSupportsTone('1.7.0'), false);
    assert.equal(engineSupportsTone('unresolved'), false);
  });

  it('setTone(true) writes the shadows + fill + shift default and parses', () => {
    const layer = toneLayer();

    assert.deepEqual(layer.designs.tone, {
      when: { match: { type: 'channel', channel: 'luminance', min: 0, max: 0.4 } },
      targets: ['fill'],
      mode: 'shift',
      amount: -0.2
    });
    assert.doesNotThrow(() => parseRecipe(recipeWith(layer)));
  });

  it('setTone(false) removes designs.tone', () => {
    const layer = toneLayer();
    setTone(layer, false);

    assert.equal(layer.designs.tone, undefined);
    assert.doesNotThrow(() => parseRecipe(recipeWith(layer)));
  });

  it('presets map to the pixel condition grammar and parse', () => {
    const layer = toneLayer();

    setTonePreset(layer, 'highlights');
    assert.deepEqual(layer.designs.tone?.when.match, {
      type: 'channel',
      channel: 'luminance',
      min: 0.6,
      max: 1
    });

    setTonePreset(layer, 'hue-range');
    assert.deepEqual(layer.designs.tone?.when.match, {
      type: 'channel',
      channel: 'oklch-h',
      min: 200,
      max: 260
    });
    setToneHueRange(layer, 'min', 180);
    setToneHueRange(layer, 'max', 250);
    assert.deepEqual(layer.designs.tone?.when.match, {
      type: 'channel',
      channel: 'oklch-h',
      min: 180,
      max: 250
    });

    setTonePreset(layer, 'shadows');
    assert.deepEqual(layer.designs.tone?.when.match, {
      type: 'channel',
      channel: 'luminance',
      min: 0,
      max: 0.4
    });
    assert.doesNotThrow(() => parseRecipe(recipeWith(layer)));
  });

  it('targets stay unique and never empty', () => {
    const layer = toneLayer();

    setToneTarget(layer, 'stroke', true);
    setToneTarget(layer, 'stroke', true);
    assert.deepEqual(layer.designs.tone?.targets, ['fill', 'stroke']);

    setToneTarget(layer, 'fill', false);
    assert.deepEqual(layer.designs.tone?.targets, ['stroke']);

    setToneTarget(layer, 'stroke', false);
    assert.deepEqual(layer.designs.tone?.targets, ['stroke']);
    assert.doesNotThrow(() => parseRecipe(recipeWith(layer)));
  });

  it('mode writes shift and proportional', () => {
    const layer = toneLayer();
    setToneMode(layer, 'proportional');
    assert.equal(layer.designs.tone?.mode, 'proportional');
    assert.doesNotThrow(() => parseRecipe(recipeWith(layer)));
  });

  it('amount snaps away from zero toward its previous sign and parses', () => {
    const layer = toneLayer();

    setToneAmount(layer, 0.5);
    assert.equal(layer.designs.tone?.amount, 0.5);

    setToneAmount(layer, 0);
    assert.equal(layer.designs.tone?.amount, 0.01);

    setToneAmount(layer, -0.4);
    setToneAmount(layer, 0);
    assert.equal(layer.designs.tone?.amount, -0.01);

    assert.equal(snapToneAmount(2, 0.2), 1);
    assert.equal(snapToneAmount(-2, -0.2), -1);
    assert.notEqual(layer.designs.tone?.amount, 0);
    assert.doesNotThrow(() => parseRecipe(recipeWith(layer)));
  });

  it('tonePresetOf reports imported conditions as custom', () => {
    const layer = toneLayer();
    const tone = layer.designs.tone;
    assert.ok(tone);
    assert.equal(tonePresetOf(tone), 'shadows');

    tone.when.match = { type: 'color', color: '#ffffff', tolerance: 0 };
    assert.equal(tonePresetOf(tone), 'custom');
    assert.doesNotThrow(() => parseRecipe(recipeWith(layer)));
  });
});
