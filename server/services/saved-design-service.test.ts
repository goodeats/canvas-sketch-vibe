import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, it } from 'vitest';
import { type AppStore, openAppStore } from '../persistence/index.js';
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
  let store: AppStore | undefined;

  afterEach(() => {
    store?.close();
    store = undefined;
  });

  it('lists, creates, applies, patches, and deletes through the JSON API shape', () => {
    store = openAppStore(':memory:');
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

  it('rejects a conflicting create with 409 without propagating to live-linked recipes', () => {
    store = openAppStore(':memory:');
    store.saveRecipe(JSON.parse(readFileSync(greenField, 'utf8')));
    const api = createSavedDesigns(store);

    const created = api.createJson({ name: 'Race', colors: ['#aa0000'] });
    assert.equal(created.kind, 'json');
    assert.equal(created.status, 201);
    const id = (created.body as { design: { id: string } }).design.id;

    const applied = api.applyJson(id, { recipe: 'green-field', layerIndex: 0, mode: 'link' });
    assert.equal(applied.status, 200);
    const before = store.getRevision('green-field').revision;

    const conflict = api.createJson({ name: 'Race', colors: ['#00aa00'] });
    assert.equal(conflict.kind, 'json');
    assert.equal(conflict.status, 409);
    assert.match((conflict.body as { message: string }).message, /already exists/);
    assert.deepEqual(api.list()[0]?.colors, ['#aa0000']);
    assert.equal(store.getRevision('green-field').revision, before);

    const overwritten = api.patchJson(id, { colors: ['#00aa00'] });
    assert.equal(overwritten.kind, 'json');
    assert.equal(overwritten.status, 200);
    assert.equal((overwritten.body as { propagated: unknown[] }).propagated.length, 1);
    assert.ok(store.getRevision('green-field').revision > before);
  });

  it('lists, finds, renames, and deletes through the page helpers', () => {
    store = openAppStore(':memory:');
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
