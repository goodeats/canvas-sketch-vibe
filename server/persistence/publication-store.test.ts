import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ENGINE_VERSION } from '@canvas-sketch-vibe/triangle-core';
import { openMigratedSqlite } from '@canvas-sketch-vibe/triangle-core/store';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { describe, expect, it } from 'vitest';
import {
  AppStore,
  fullSchema,
  openAppStore,
  type PublicationInputRow,
  type PublicationSummaryRow
} from './index.js';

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

function openCountingStore() {
  const sqlite = openMigratedSqlite(':memory:');
  let queries = 0;
  const db = drizzle(sqlite, {
    schema: fullSchema,
    logger: {
      logQuery: () => {
        queries += 1;
      }
    }
  });
  const store = new AppStore(db, sqlite);
  return {
    store,
    sqlite,
    countQueries<T>(run: () => T): { result: T; queries: number } {
      queries = 0;
      const result = run();
      return { result, queries };
    }
  };
}

type MixedKind = 0 | 1 | 2 | 3;

const mixedLabels: Record<MixedKind, { subjectLabel: string; targetOfferLabel: string | null }> = {
  0: { subjectLabel: 'Nursery pack', targetOfferLabel: null },
  1: { subjectLabel: 'green-field · alpha-seed', targetOfferLabel: 'Bundle' },
  2: { subjectLabel: 'green-field · beta-seed', targetOfferLabel: null },
  3: { subjectLabel: 'Bundle', targetOfferLabel: 'Nursery pack' }
};

function seedMixedPublications(count: number) {
  const { store, sqlite, countQueries } = openCountingStore();
  const revision = store.saveRecipe(JSON.parse(readFileSync(greenField, 'utf8'))).revision;
  const rolls = ['alpha-seed', 'beta-seed'].map((seed) =>
    store.addRoll({
      revisionId: revision.revisionId,
      seed,
      engineVersion: ENGINE_VERSION,
      itemCount: 4,
      png: Buffer.from(seed),
      pngWidth: revision.recipe.canvas.width
    })
  );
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
    [rolls[0].id]
  );
  const target = store.artwork.createOffer(
    {
      name: 'Bundle',
      description: 'Two-pack bundle.',
      format: 'digital',
      license: 'personal',
      sizeSet: ['8x10'],
      complianceStatus: null,
      basePriceCents: 1999,
      currency: 'usd'
    },
    [rolls[1].id]
  );
  const created: Array<{ id: string; kind: MixedKind }> = [];
  for (let i = 0; i < count; i += 1) {
    const kind = ((i + 1) % 4) as MixedKind;
    let input: PublicationInputRow;
    if (kind === 0) {
      input = { ...saleInput, offerId: offer.id };
    } else if (kind === 1) {
      input = {
        ...saleInput,
        type: 'promo',
        priceCents: null,
        feesCents: null,
        netCents: null,
        rollId: rolls[0].id,
        targetOfferId: target.id
      };
    } else if (kind === 2) {
      input = { ...saleInput, rollId: rolls[1].id };
    } else {
      input = {
        ...saleInput,
        type: 'promo',
        priceCents: null,
        feesCents: null,
        netCents: null,
        offerId: target.id,
        targetOfferId: offer.id
      };
    }
    const publication = store.artwork.createPublication(input);
    const createdAt = new Date(Date.UTC(2026, 0, 1, 0, 0, i)).toISOString();
    sqlite.prepare('UPDATE publications SET created_at = ? WHERE id = ?').run(createdAt, publication.id);
    created.push({ id: publication.id, kind });
  }
  const measured = countQueries(() => store.artwork.listPublications());
  return { store, created, listed: measured.result, queryCount: measured.queries };
}

function assertMixedPublications(
  listed: PublicationSummaryRow[],
  created: Array<{ id: string; kind: MixedKind }>
) {
  expect(listed.map((row) => row.id)).toEqual(created.map((entry) => entry.id).reverse());
  const kinds = new Map(created.map((entry) => [entry.id, entry.kind]));
  for (const row of listed) {
    const kind = kinds.get(row.id);
    expect(kind).toBeDefined();
    expect({ subjectLabel: row.subjectLabel, targetOfferLabel: row.targetOfferLabel }).toEqual(
      mixedLabels[kind as MixedKind]
    );
  }
}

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

  it('resolves mixed publication labels in bulk without growing query count on 1 vs 100 rows', () => {
    const one = seedMixedPublications(1);
    try {
      const hundred = seedMixedPublications(100);
      try {
        expect(hundred.queryCount).toBe(one.queryCount);
        expect(one.queryCount).toBeLessThanOrEqual(3);
        expect(new Set(hundred.created.map((entry) => entry.kind)).size).toBe(4);
        assertMixedPublications(one.listed, one.created);
        assertMixedPublications(hundred.listed, hundred.created);
      } finally {
        hundred.store.close();
      }
    } finally {
      one.store.close();
    }
  });

  it('keeps fallback labels when a publication points at missing rows or nothing', () => {
    const { store, sqlite } = openCountingStore();
    try {
      const insert = sqlite.prepare(
        `INSERT INTO publications
          (id, type, channel, status, roll_id, offer_id, target_offer_id, created_at, updated_at)
         VALUES (?, ?, ?, 'draft', ?, ?, ?, ?, ?)`
      );
      sqlite.pragma('foreign_keys = OFF');
      insert.run(
        'offer-missing',
        'promo',
        'x',
        null,
        'missing-offer',
        'missing-target',
        '2026-01-03T00:00:00.000Z',
        '2026-01-03T00:00:00.000Z'
      );
      insert.run(
        'roll-missing',
        'sale',
        'x',
        'missing-roll',
        null,
        null,
        '2026-01-02T00:00:00.000Z',
        '2026-01-02T00:00:00.000Z'
      );
      insert.run(
        'no-subject',
        'sale',
        'x',
        null,
        null,
        null,
        '2026-01-01T00:00:00.000Z',
        '2026-01-01T00:00:00.000Z'
      );
      sqlite.pragma('foreign_keys = ON');

      expect(
        store.artwork
          .listPublications()
          .map(({ id, subjectLabel, targetOfferLabel }) => ({ id, subjectLabel, targetOfferLabel }))
      ).toEqual([
        { id: 'offer-missing', subjectLabel: 'Unknown offer', targetOfferLabel: 'Unknown offer' },
        { id: 'roll-missing', subjectLabel: 'Unknown artwork', targetOfferLabel: null },
        { id: 'no-subject', subjectLabel: 'Unknown item', targetOfferLabel: null }
      ]);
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
