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

describe('dashboard metrics store source', () => {
  it('exposes publication fields plus offer and collection membership for rollups', () => {
    const store = openAppStore(':memory:');
    try {
      const revision = store.saveRecipe(JSON.parse(readFileSync(greenField, 'utf8'))).revision;
      const roll = store.addRoll({
        revisionId: revision.revisionId,
        seed: 'alpha-seed',
        engineVersion: ENGINE_VERSION,
        itemCount: 4,
        png: Buffer.from('alpha-seed'),
        pngWidth: revision.recipe.canvas.width
      });
      const collection = store.artwork.createCollection({
        name: 'nursery-palette',
        description: 'Soft prints.',
        tags: ['nursery'],
        keywords: ['printable']
      });
      store.artwork.addRollToCollection(collection.id, roll.id);
      const offer = store.artwork.createOffer(
        {
          name: 'Nursery pack',
          description: 'Print-at-home set.',
          format: 'digital',
          license: 'personal',
          sizeSet: ['5x7'],
          complianceStatus: null,
          basePriceCents: 1299,
          currency: 'usd'
        },
        [roll.id]
      );
      const publication = store.artwork.createPublication({
        type: 'sale',
        channel: 'gumroad',
        url: null,
        status: 'live',
        publishedAt: '2026-11-20',
        priceCents: 1299,
        feesCents: 180,
        netCents: 1119,
        visits: 40,
        favorites: 0,
        orders: 2,
        clicks: 0,
        referralTag: 'utm_source=x',
        renewsAt: null,
        notes: null,
        rollId: null,
        offerId: offer.id,
        targetOfferId: null
      });
      store.artwork.createPublication({
        type: 'promo',
        channel: 'x-post',
        url: null,
        status: 'draft',
        publishedAt: null,
        priceCents: null,
        feesCents: null,
        netCents: null,
        visits: 0,
        favorites: 0,
        orders: 0,
        clicks: 3,
        referralTag: 'spring-sale',
        renewsAt: null,
        notes: null,
        rollId: roll.id,
        offerId: null,
        targetOfferId: offer.id
      });

      const source = store.artwork.getDashboardMetricsSource();
      expect(source.publications).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: publication.id,
            channel: 'gumroad',
            netCents: 1119,
            visits: 40,
            orders: 2,
            referralTag: 'utm_source=x',
            offerId: offer.id
          }),
          expect.objectContaining({
            channel: 'x-post',
            type: 'promo',
            visits: 0,
            referralTag: 'spring-sale',
            targetOfferId: offer.id,
            offerId: null
          })
        ])
      );
      expect(source.offerNames[offer.id]).toBe('Nursery pack');
      expect(source.offerRolls[offer.id]).toEqual([roll.id]);
      expect(source.collections).toEqual([
        { id: collection.id, name: 'nursery-palette', rollIds: [roll.id] }
      ]);
    } finally {
      store.close();
    }
  });

  it('returns empty publications when nothing is tracked', () => {
    const store = openAppStore(':memory:');
    try {
      const source = store.artwork.getDashboardMetricsSource();
      expect(source.publications).toEqual([]);
      expect(source.collections).toEqual([]);
    } finally {
      store.close();
    }
  });
});
