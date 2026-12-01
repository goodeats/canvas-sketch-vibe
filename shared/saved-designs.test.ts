import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import {
  paletteLinkLabel,
  parseApplyPaletteBody,
  parsePatchPaletteBody,
  parseRenamePaletteForm,
  parseSavedDesignId,
  parseSavePaletteBody,
  SAVED_DESIGNS_API_PATH,
  SAVED_DESIGNS_PATH,
  SavedDesignInputError,
  savedDesignPagePath,
  savedDesignPath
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

  it('keeps API and page paths distinct and parses rename forms', () => {
    assert.equal(SAVED_DESIGNS_API_PATH, '/api/saved-designs');
    assert.equal(SAVED_DESIGNS_PATH, '/saved-designs');
    assert.equal(savedDesignPath('p1'), '/api/saved-designs/p1');
    assert.equal(savedDesignPagePath('p1'), '/saved-designs/p1');
    assert.equal(parseSavedDesignId(' abc '), 'abc');
    assert.deepEqual(parseRenamePaletteForm({ name: ' Dusk ' }), { name: 'Dusk' });
    assert.equal(paletteLinkLabel(0), '0 live links');
    assert.equal(paletteLinkLabel(1), '1 live link');
    assert.throws(() => parseSavedDesignId(''), SavedDesignInputError);
    assert.throws(() => parseRenamePaletteForm({ name: '' }), SavedDesignInputError);
  });
});
