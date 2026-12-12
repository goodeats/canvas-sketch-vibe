import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ENGINE_VERSION } from '@canvas-sketch-vibe/triangle-core';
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

function seedRolls() {
  const store = openAppStore(':memory:');
  const revision = store.saveRecipe(JSON.parse(readFileSync(greenField, 'utf8'))).revision;
  const add = (seed: string) =>
    store.addRoll({
      revisionId: revision.revisionId,
      seed,
      engineVersion: ENGINE_VERSION,
      itemCount: 4,
      png: Buffer.from(seed),
      pngWidth: revision.recipe.canvas.width
    });
  return { store, alpha: add('alpha-seed'), beta: add('beta-seed') };
}

const baseInput = {
  name: 'Nursery pack',
  description: 'Print-at-home set.',
  format: 'digital' as const,
  license: 'personal' as const,
  sizeSet: ['5x7', '8x10'],
  complianceStatus: null as string | null,
  basePriceCents: 1299,
  currency: 'usd'
};

describe('offer store', () => {
  it('creates, edits, lists, and deletes an offer without deleting rolls', () => {
    const { store, alpha } = seedRolls();
    try {
      const created = store.artwork.createOffer(baseInput, [alpha.id]);
      expect(created).toMatchObject({
        ...baseInput,
        artworkCount: 1,
        artworks: [expect.objectContaining({ id: alpha.id, seed: 'alpha-seed' })]
      });
      expect(store.artwork.listOffers()).toEqual([
        expect.objectContaining({ id: created.id, artworkCount: 1, basePriceCents: 1299 })
      ]);
      expect(() => store.artwork.createOffer({ ...baseInput, name: 'Nursery pack' }, [alpha.id])).toThrow(
        /already exists/
      );

      const renamed = store.artwork.updateOffer(created.id, {
        ...baseInput,
        name: 'Nursery digital',
        license: 'commercial',
        complianceStatus: 'pending_review',
        basePriceCents: 1999,
        sizeSet: ['8x10']
      });
      expect(renamed).toMatchObject({
        name: 'Nursery digital',
        license: 'commercial',
        complianceStatus: 'pending_review',
        basePriceCents: 1999,
        sizeSet: ['8x10'],
        artworkCount: 1
      });

      store.artwork.deleteOffer(created.id);
      expect(store.artwork.listOffers()).toEqual([]);
      expect(store.getRollPng(alpha.id).png).toEqual(Buffer.from('alpha-seed'));
    } finally {
      store.close();
    }
  });

  it('requires at least one artwork and keeps that invariant on remove', () => {
    const { store, alpha, beta } = seedRolls();
    try {
      expect(() => store.artwork.createOffer(baseInput, [])).toThrow(/at least one artwork/);
      expect(() => store.artwork.createOffer(baseInput, ['missing'])).toThrow(/no roll/);

      const offer = store.artwork.createOffer(baseInput, [alpha.id, beta.id]);
      expect(offer.artworkCount).toBe(2);
      // Assigning twice is harmless.
      store.artwork.addRollToOffer(offer.id, alpha.id);
      expect(store.artwork.getOffer(offer.id).artworkCount).toBe(2);

      store.artwork.removeRollFromOffer(offer.id, alpha.id);
      expect(store.artwork.getOffer(offer.id).artworks.map((artwork) => artwork.id)).toEqual([beta.id]);
      expect(() => store.artwork.removeRollFromOffer(offer.id, beta.id)).toThrow(/at least one artwork/);
      expect(store.artwork.getArtwork(alpha.id).offers.map((row) => row.name)).toEqual([]);
      expect(store.artwork.getArtwork(beta.id).offers.map((row) => row.name)).toEqual(['Nursery pack']);
    } finally {
      store.close();
    }
  });

  it('reports missing offers and rolls', () => {
    const { store, alpha } = seedRolls();
    try {
      expect(() => store.artwork.getOffer('missing')).toThrow(/no offer/);
      expect(() => store.artwork.deleteOffer('missing')).toThrow(/no offer/);
      expect(() => store.artwork.updateOffer('missing', baseInput)).toThrow(/no offer/);
      expect(() => store.artwork.addRollToOffer('missing', alpha.id)).toThrow(/no offer/);

      const offer = store.artwork.createOffer({ ...baseInput, name: 'Lone pack' }, [alpha.id]);
      expect(() => store.artwork.addRollToOffer(offer.id, 'missing')).toThrow(/no roll/);
      expect(() => store.artwork.removeRollFromOffer(offer.id, 'missing')).toThrow(/no roll/);
    } finally {
      store.close();
    }
  });
});
