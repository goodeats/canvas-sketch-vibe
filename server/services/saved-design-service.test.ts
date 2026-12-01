import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { openStore, type RecipeStore } from '@canvas-sketch-vibe/triangle-core/store';
import { afterEach, describe, it } from 'vitest';
import { createSavedDesigns } from './saved-design-service.js';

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

describe('saved-design service', () => {
  let store: RecipeStore | undefined;

  afterEach(() => {
    store?.close();
    store = undefined;
  });

  it('lists, creates, applies, patches, and deletes through the JSON API shape', () => {
    store = openStore(':memory:');
    store.saveRecipe(JSON.parse(readFileSync(greenField, 'utf8')));
    const api = createSavedDesigns(store);

    const listed = api.listJson(new URL('http://localhost/api/saved-designs'));
    assert.equal(listed.kind, 'json');
    assert.equal(listed.status, 200);
    assert.deepEqual(listed.body, { designs: [] });

    const created = api.createJson({ name: 'Ink', colors: ['#111111', '#eeeeee'] });
    assert.equal(created.kind, 'json');
    assert.equal(created.status, 201);
    const id = (created.body as { design: { id: string } }).design.id;

    const applied = api.applyJson(id, { recipe: 'green-field', layerIndex: 0, mode: 'link' });
    assert.equal(applied.kind, 'json');
    assert.equal(applied.status, 200);
    assert.equal((applied.body as { apply: { mode: string } }).apply.mode, 'link');

    const patched = api.patchJson(id, { colors: ['#222222'] });
    assert.equal(patched.kind, 'json');
    assert.equal(
      (patched.body as { design: { colors: string[] }; propagated: unknown[] }).design.colors[0],
      '#222222'
    );
    assert.equal((patched.body as { propagated: unknown[] }).propagated.length, 1);

    const deleted = api.deleteJson(id);
    assert.equal(deleted.kind, 'empty');
    assert.equal(deleted.status, 204);
    assert.equal(api.getJson(id).status, 404);
  });

  it('lists, finds, renames, and deletes through the page helpers', () => {
    store = openStore(':memory:');
    const api = createSavedDesigns(store);
    assert.deepEqual(api.list(), []);

    const created = api.createJson({ name: 'Ink', colors: ['#111111', '#eeeeee'] });
    assert.equal(created.kind, 'json');
    const id = (created.body as { design: { id: string } }).design.id;

    assert.equal(api.list().length, 1);
    assert.equal(api.find(id)?.name, 'Ink');
    assert.equal(api.find('missing'), null);

    const renamed = api.rename(id, 'Night ink');
    assert.equal(renamed.name, 'Night ink');
    assert.equal(api.find(id)?.name, 'Night ink');

    api.delete(id);
    assert.equal(api.find(id), null);
    assert.deepEqual(api.list(), []);
  });
});
