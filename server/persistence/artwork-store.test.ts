import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ENGINE_VERSION } from '@canvas-sketch-vibe/triangle-core';
import { StoreError } from '@canvas-sketch-vibe/triangle-core/store';
import { describe, expect, it } from 'vitest';
import { openAppStore } from './index.js';

const greenField = join(
  import.meta.dirname,
  '..',
  '..',
  'packages',
  'triangle-core',
  'fixtures',
  'recipes',
  'v1',
  'green-field.json'
);

function seedOneRoll() {
  const store = openAppStore(':memory:');
  const revision = store.saveRecipe(JSON.parse(readFileSync(greenField, 'utf8'))).revision;
  const roll = store.addRoll({
    revisionId: revision.revisionId,
    seed: 'artwork-seed',
    engineVersion: ENGINE_VERSION,
    itemCount: 4,
    png: Buffer.from('png'),
    pngWidth: revision.recipe.canvas.width
  });
  return { store, roll };
}

describe('artwork store', () => {
  it('lists every roll as an artwork with its provenance untouched', () => {
    const { store, roll } = seedOneRoll();
    try {
      const [artwork] = store.artwork.listArtworks();
      expect(artwork).toMatchObject({
        id: roll.id,
        recipe: 'green-field',
        revision: 1,
        seed: 'artwork-seed',
        engineVersion: ENGINE_VERSION,
        curationNotes: '',
        variants: []
      });
      expect(store.artwork.getArtwork(roll.id).recipeJson).toMatchObject({ name: 'green-field' });
    } finally {
      store.close();
    }
  });

  it('saves curation notes and variants, and deleting a variant keeps the roll', () => {
    const { store, roll } = seedOneRoll();
    try {
      store.artwork.saveCurationNotes(roll.id, 'Selected for the nursery set.\n© Pat.');
      const variant = store.artwork.addVariant(roll.id, {
        label: 'Print at home',
        pixelWidth: 5400,
        pixelHeight: 7200,
        aspectRatio: '3:4',
        printSize: '18 × 24 in',
        dpi: 300
      });

      expect(store.artwork.getArtwork(roll.id)).toMatchObject({
        curationNotes: 'Selected for the nursery set.\n© Pat.',
        variants: [{ id: variant.id, pixelWidth: 5400, pixelHeight: 7200, dpi: 300 }]
      });

      store.artwork.deleteVariant(roll.id, variant.id);
      const after = store.artwork.getArtwork(roll.id);
      expect(after.variants).toEqual([]);
      expect(store.getRollPng(roll.id).png).toEqual(Buffer.from('png'));
    } finally {
      store.close();
    }
  });

  it('reports a missing artwork and a variant on the wrong roll', () => {
    const { store, roll } = seedOneRoll();
    try {
      expect(() => store.artwork.getArtwork('missing')).toThrow(StoreError);
      const variant = store.artwork.addVariant(roll.id, { pixelWidth: 100, pixelHeight: 100 });
      expect(() => store.artwork.deleteVariant('missing', variant.id)).toThrow(/no variant/);
      expect(() => store.artwork.addVariant('missing', { pixelWidth: 100, pixelHeight: 100 })).toThrow(
        /no roll/
      );
      expect(store.artwork.getArtwork(roll.id).variants).toHaveLength(1);
    } finally {
      store.close();
    }
  });
});
