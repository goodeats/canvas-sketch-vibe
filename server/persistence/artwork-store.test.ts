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
  return { store, roll, revision };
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

it('isolates batch rolls until kept and preserves direct lookups and cursor order', () => {
  const { store, roll, revision } = seedOneRoll();
  try {
    const batch = store.createBatch({ name: 'Seeds', source: 'script', spec: { seeds: ['a', 'b', 'c'] } });
    expect(store.getBatch(batch.id).spec).toEqual({ seeds: ['a', 'b', 'c'] });
    const [a, b, c] = ['a', 'b', 'c'].map((seed) =>
      store.addRoll({
        revisionId: revision.revisionId,
        seed,
        engineVersion: ENGINE_VERSION,
        itemCount: 4,
        png: Buffer.from(seed),
        pngWidth: 120,
        batchId: batch.id,
        paramDiff: [{ path: 'seed', value: seed, base: 'original' }]
      })
    );
    expect(store.listRolls()).toEqual([roll]);
    const first = store.listBatchRolls(batch.id, { limit: 1 });
    const rest = store.listBatchRolls(batch.id, { cursor: first.nextCursor ?? undefined });
    expect(new Set([...first.rolls, ...rest.rolls].map((r) => r.id))).toEqual(new Set([a.id, b.id, c.id]));
    expect(store.getRollFeed(a.id).paramDiff).toEqual([{ path: 'seed', value: 'a', base: 'original' }]);
    store.setTriageStatusMany([a.id, b.id], 'rejected');
    store.setStarred(a.id, true);
    expect(store.setStarred(a.id, false).triageStatus).toBe('kept');
    expect(store.listBatches()[0].counts).toEqual({ total: 3, kept: 1, rejected: 1, unreviewed: 1 });
    expect(store.artwork.getArtwork(b.id).id).toBe(b.id);
    expect(store.artwork.listArtworks({ includeTriage: ['rejected'] }).map((r) => r.id)).toEqual([b.id]);
    for (const rows of [store.listRollFeed().rolls, store.listRolls(), store.artwork.listArtworks()]) {
      expect(rows.map((r) => r.id).sort()).toEqual([roll.id, a.id].sort());
    }
    expect(store.listRolls({ includeTriage: 'all' })).toHaveLength(4);
    expect(store.rejectUnreviewedInBatch(batch.id)).toBe(1);
    store.setStarred(c.id, true);
    store.keepStarredRejectRestInBatch(batch.id);
    expect(store.listBatchRolls(batch.id, { triage: 'kept' }).rolls.map((r) => r.id)).toEqual([c.id]);
    store.setTriageStatus(roll.id, 'rejected');
    expect(store.listRolls().map((r) => r.id)).toEqual([c.id]);
    store.setTriageStatus(roll.id, null);
    expect(store.listRolls()).toHaveLength(2);
  } finally {
    store.close();
  }
});

it('refuses rejection of an offer roll', () => {
  const { store, roll } = seedOneRoll();
  try {
    store.artwork.createOffer(
      {
        name: 'Print',
        description: '',
        format: 'digital',
        license: 'personal',
        sizeSet: [],
        complianceStatus: null,
        basePriceCents: null,
        currency: 'USD'
      },
      [roll.id]
    );
    expect(() => store.setTriageStatus(roll.id, 'rejected')).toThrow(StoreError);
    expect(() => store.setTriageStatusMany([roll.id], 'rejected')).toThrow(/offer/);
    expect(store.listRolls()).toEqual([roll]);
  } finally {
    store.close();
  }
});
