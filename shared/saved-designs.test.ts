import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import {
  parseApplyPaletteBody,
  parsePatchPaletteBody,
  parseSavePaletteBody,
  SavedDesignInputError
} from './saved-designs.js';

describe('saved-designs contracts', () => {
  it('parses create, patch, and apply bodies', () => {
    assert.deepEqual(parseSavePaletteBody({ name: ' Sunset ', colors: ['#aabbcc'] }), {
      kind: 'palette',
      name: 'Sunset',
      colors: ['#aabbcc']
    });
    assert.deepEqual(parsePatchPaletteBody({ name: 'Dusk' }), { name: 'Dusk' });
    assert.deepEqual(parseApplyPaletteBody({ recipe: 'field', mode: 'link' }), {
      recipe: 'field',
      layerIndex: 0,
      mode: 'link'
    });
  });

  it('rejects invalid colors and empty patches', () => {
    assert.throws(() => parseSavePaletteBody({ name: 'x', colors: ['red'] }), SavedDesignInputError);
    assert.throws(() => parsePatchPaletteBody({}), SavedDesignInputError);
    assert.throws(() => parseApplyPaletteBody({ recipe: '' }), SavedDesignInputError);
  });
});
