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
    seed: 'share-seed',
    engineVersion: ENGINE_VERSION,
    itemCount: 4,
    png: Buffer.from('stored-png-bytes'),
    pngWidth: revision.recipe.canvas.width
  });
  return { store, roll };
}

describe('share store', () => {
  it('publishes an unguessable slug and keeps the roll bytes untouched', () => {
    const { store, roll } = seedOneRoll();
    try {
      const share = store.shares.publish(roll.id, false);
      expect(share.slug).toMatch(/^[A-Za-z0-9_-]{22}$/);
      expect(share).toMatchObject({
        rollId: roll.id,
        recipe: 'green-field',
        revision: 1,
        seed: 'share-seed',
        includeRecipe: false
      });
      expect(store.shares.getBySlug(share.slug)?.slug).toBe(share.slug);
      expect(store.shares.findForRoll(roll.id)?.slug).toBe(share.slug);
      expect(store.getRollPng(roll.id).png).toEqual(Buffer.from('stored-png-bytes'));
    } finally {
      store.close();
    }
  });

  it('republishing keeps the slug and updates only the recipe opt-in', () => {
    const { store, roll } = seedOneRoll();
    try {
      const first = store.shares.publish(roll.id, false);
      const second = store.shares.publish(roll.id, true);
      expect(second.slug).toBe(first.slug);
      expect(second.includeRecipe).toBe(true);
      expect(store.shares.list()).toHaveLength(1);
      expect(store.shares.list()[0]).toMatchObject({ slug: first.slug, includeRecipe: true });
    } finally {
      store.close();
    }
  });

  it('revokes the slug and leaves the roll in the library', () => {
    const { store, roll } = seedOneRoll();
    try {
      const share = store.shares.publish(roll.id, true);
      expect(store.shares.revoke(roll.id)).toBe(true);
      expect(store.shares.getBySlug(share.slug)).toBeNull();
      expect(store.shares.revoke(roll.id)).toBe(false);
      expect(store.getRollPng(roll.id).png).toEqual(Buffer.from('stored-png-bytes'));
    } finally {
      store.close();
    }
  });

  it('refuses to publish a missing roll', () => {
    const store = openAppStore(':memory:');
    try {
      expect(() => store.shares.publish('missing', false)).toThrow(StoreError);
    } finally {
      store.close();
    }
  });
});
