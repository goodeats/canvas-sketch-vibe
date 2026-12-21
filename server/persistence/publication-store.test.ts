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

function seed() {
  const store = openAppStore(':memory:');
  const revision = store.saveRecipe(JSON.parse(readFileSync(greenField, 'utf8'))).revision;
  const roll = store.addRoll({
    revisionId: revision.revisionId,
    seed: 'alpha-seed',
    engineVersion: ENGINE_VERSION,
    itemCount: 4,
    png: Buffer.from('alpha-seed'),
    pngWidth: revision.recipe.canvas.width
  });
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
  return { store, roll, offer };
}

const saleInput = {
  type: 'sale' as const,
  channel: 'Gumroad',
  url: 'https://gumroad.com/l/pack',
  status: 'live' as const,
  publishedAt: '2026-03-15',
  priceCents: 1299,
  feesCents: 180,
  netCents: 1119,
  visits: 100,
  favorites: 4,
  orders: 2,
  clicks: 10,
  referralTag: 'utm_source=x',
  renewsAt: '2027-03-15',
  notes: 'Direct listing.',
  rollId: null as string | null,
  offerId: null as string | null,
  targetOfferId: null as string | null
};

describe('publication store', () => {
  it('creates, edits, lists, and deletes a publication without deleting offers or rolls', () => {
    const { store, roll, offer } = seed();
    try {
      const created = store.artwork.createPublication({
        ...saleInput,
        offerId: offer.id
      });
      expect(created).toMatchObject({
        ...saleInput,
        offerId: offer.id,
        rollId: null,
        subjectLabel: 'Nursery pack',
        targetOfferLabel: null
      });
      expect(store.artwork.listPublications()).toEqual([
        expect.objectContaining({ id: created.id, channel: 'Gumroad', visits: 100 })
      ]);

      const renamed = store.artwork.updatePublication(created.id, {
        ...saleInput,
        channel: 'Etsy',
        status: 'paused',
        visits: 250,
        feesCents: 220,
        netCents: 1079,
        offerId: offer.id
      });
      expect(renamed).toMatchObject({
        channel: 'Etsy',
        status: 'paused',
        visits: 250,
        feesCents: 220,
        offerId: offer.id
      });

      store.artwork.deletePublication(created.id);
      expect(store.artwork.listPublications()).toEqual([]);
      expect(store.artwork.getOffer(offer.id).name).toBe('Nursery pack');
      expect(store.getRollPng(roll.id).png).toEqual(Buffer.from('alpha-seed'));
    } finally {
      store.close();
    }
  });

  it('requires exactly one published item and a target offer for promos', () => {
    const { store, roll, offer } = seed();
    try {
      expect(() => store.artwork.createPublication({ ...saleInput, rollId: null, offerId: null })).toThrow(
        /exactly one/
      );
      expect(() =>
        store.artwork.createPublication({ ...saleInput, rollId: roll.id, offerId: offer.id })
      ).toThrow(/exactly one/);
      expect(() =>
        store.artwork.createPublication({
          ...saleInput,
          type: 'promo',
          rollId: roll.id,
          offerId: null,
          targetOfferId: null
        })
      ).toThrow(/target offer/);
      expect(() =>
        store.artwork.createPublication({
          ...saleInput,
          type: 'sale',
          offerId: offer.id,
          targetOfferId: offer.id
        })
      ).toThrow(/only a promo/);

      const promo = store.artwork.createPublication({
        ...saleInput,
        type: 'promo',
        channel: 'X',
        status: 'live',
        priceCents: null,
        feesCents: null,
        netCents: null,
        rollId: roll.id,
        offerId: null,
        targetOfferId: offer.id,
        referralTag: 'ref=x-post',
        clicks: 42
      });
      expect(promo).toMatchObject({
        type: 'promo',
        rollId: roll.id,
        targetOfferId: offer.id,
        subjectLabel: expect.stringContaining('alpha-seed'),
        targetOfferLabel: 'Nursery pack'
      });

      expect(store.artwork.getOffer(offer.id).publications.map((row) => row.id)).toEqual([promo.id]);
      expect(store.artwork.getArtwork(roll.id).publications.map((row) => row.id)).toContain(promo.id);
    } finally {
      store.close();
    }
  });

  it('keeps tracked increments when saving notes from an older publication form', () => {
    const { store, offer } = seed();
    try {
      const input = { ...saleInput, offerId: offer.id, clicks: 4 };
      const publication = store.artwork.createPublication(input);

      expect(store.artwork.incrementPublicationClicks(publication.id)).toBe(5);
      const saved = store.artwork.updatePublication(publication.id, { ...input, notes: 'Updated notes.' });
      expect(saved).toMatchObject({ clicks: 5, notes: 'Updated notes.' });
      expect(store.artwork.incrementPublicationClicks(publication.id)).toBe(6);
      expect(store.artwork.getPublication(publication.id).clicks).toBe(6);
    } finally {
      store.close();
    }
  });

  it('rejects a stale manual click correction before saving any changes', () => {
    const { store, offer } = seed();
    try {
      const input = { ...saleInput, offerId: offer.id, clicks: 4 };
      const publication = store.artwork.createPublication(input);
      store.artwork.incrementPublicationClicks(publication.id);
      const edited = { ...input, notes: 'Updated notes.' };

      expect(() =>
        store.artwork.updatePublication(publication.id, edited, { expected: 4, value: 0 })
      ).toThrow(/click count changed/i);
      expect(store.artwork.getPublication(publication.id)).toMatchObject({ clicks: 5, notes: input.notes });

      expect(
        store.artwork.updatePublication(publication.id, edited, { expected: 5, value: 0 })
      ).toMatchObject({ clicks: 0, notes: 'Updated notes.' });
      expect(store.artwork.incrementPublicationClicks(publication.id)).toBe(1);
    } finally {
      store.close();
    }
  });

  it('reports missing publications, offers, and rolls', () => {
    const { store, offer } = seed();
    try {
      expect(() => store.artwork.getPublication('missing')).toThrow(/no publication/);
      expect(() => store.artwork.deletePublication('missing')).toThrow(/no publication/);
      expect(() => store.artwork.updatePublication('missing', { ...saleInput, offerId: offer.id })).toThrow(
        /no publication/
      );
      expect(() => store.artwork.createPublication({ ...saleInput, offerId: 'missing-offer' })).toThrow(
        /no offer/
      );
      expect(() =>
        store.artwork.createPublication({ ...saleInput, offerId: null, rollId: 'missing-roll' })
      ).toThrow(/no roll/);
    } finally {
      store.close();
    }
  });
});
