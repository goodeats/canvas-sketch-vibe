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

describe('collection store', () => {
  it('creates, edits, lists, and deletes a collection with tags and keywords', () => {
    const { store, alpha } = seedRolls();
    try {
      const created = store.artwork.createCollection({
        name: 'Nursery palette',
        description: 'Soft prints for a nursery.',
        tags: ['nursery', 'botanical'],
        keywords: ['neutral printable', 'woodland animal print']
      });
      expect(created).toMatchObject({
        name: 'Nursery palette',
        description: 'Soft prints for a nursery.',
        tags: ['nursery', 'botanical'],
        keywords: ['neutral printable', 'woodland animal print'],
        artworkCount: 0,
        artworks: []
      });
      expect(store.artwork.listCollections()).toEqual([
        expect.objectContaining({ id: created.id, artworkCount: 0 })
      ]);
      expect(() =>
        store.artwork.createCollection({
          name: 'Nursery palette',
          description: '',
          tags: [],
          keywords: []
        })
      ).toThrow(/already exists/);

      store.artwork.addRollToCollection(created.id, alpha.id);
      const renamed = store.artwork.updateCollection(created.id, {
        name: 'Nursery prints',
        description: '',
        tags: ['nursery'],
        keywords: []
      });
      expect(renamed).toMatchObject({ name: 'Nursery prints', tags: ['nursery'], keywords: [] });
      expect(renamed.artworks.map((artwork) => artwork.id)).toEqual([alpha.id]);

      store.artwork.deleteCollection(created.id);
      expect(store.artwork.listCollections()).toEqual([]);
      expect(store.getRollPng(alpha.id).png).toEqual(Buffer.from('alpha-seed'));
    } finally {
      store.close();
    }
  });

  it('assigns many artworks to many collections and removes assignments by id', () => {
    const { store, alpha, beta } = seedRolls();
    try {
      const first = store.artwork.createCollection({
        name: 'First',
        description: '',
        tags: [],
        keywords: []
      });
      const second = store.artwork.createCollection({
        name: 'Second',
        description: '',
        tags: [],
        keywords: []
      });

      store.artwork.addRollToCollection(first.id, alpha.id);
      store.artwork.addRollToCollection(first.id, beta.id);
      store.artwork.addRollToCollection(second.id, alpha.id);
      // Assigning twice is harmless.
      store.artwork.addRollToCollection(first.id, alpha.id);

      expect(store.artwork.getCollection(first.id).artworkCount).toBe(2);
      expect(store.artwork.getCollection(second.id).artworks.map((artwork) => artwork.seed)).toEqual([
        'alpha-seed'
      ]);
      expect(store.artwork.getArtwork(alpha.id).collections.map((collection) => collection.name)).toEqual([
        'First',
        'Second'
      ]);

      const afterRemove = store.artwork.removeRollFromCollection(first.id, alpha.id);
      expect(afterRemove.artworks.map((artwork) => artwork.id)).toEqual([beta.id]);
      expect(store.artwork.getArtwork(alpha.id).collections.map((collection) => collection.name)).toEqual([
        'Second'
      ]);
      expect(store.artwork.getCollection(second.id).artworkCount).toBe(1);
    } finally {
      store.close();
    }
  });

  it('reports missing collections and rolls', () => {
    const { store, alpha } = seedRolls();
    try {
      expect(() => store.artwork.getCollection('missing')).toThrow(/no collection/);
      expect(() => store.artwork.deleteCollection('missing')).toThrow(/no collection/);
      expect(() =>
        store.artwork.updateCollection('missing', {
          name: 'Nope',
          description: '',
          tags: [],
          keywords: []
        })
      ).toThrow(/no collection/);

      const collection = store.artwork.createCollection({
        name: 'Set',
        description: '',
        tags: [],
        keywords: []
      });
      expect(() => store.artwork.addRollToCollection(collection.id, 'missing')).toThrow(/no roll/);
      expect(() => store.artwork.removeRollFromCollection(collection.id, 'missing')).toThrow(/no roll/);
      expect(store.artwork.getArtwork(alpha.id).collections).toEqual([]);
    } finally {
      store.close();
    }
  });
});
