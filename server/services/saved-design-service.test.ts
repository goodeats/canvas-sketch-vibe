import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { generate, renderSvg } from '@canvas-sketch-vibe/triangle-core';
import { renderPng } from '@canvas-sketch-vibe/triangle-core/png';
import { afterEach, describe, it } from 'vitest';
import { type AppStore, openAppStore } from '../persistence/index.js';
import { createSavedDesigns } from './saved-design-service.js';
import { createShares } from './share-service.js';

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
  it('snapshots styles, updates links and redacts public recipes without changing saved rolls', () => {
    store = openAppStore(':memory:');
    const recipe = 'green-field';
    const source = JSON.parse(readFileSync(greenField, 'utf8'));
    source.canvas.width = source.canvas.height = 64;
    source.layers[0].designs.layout.count = 5;
    store.saveRecipe(source);
    store.saveRecipe(source, { name: 'older', engineVersion: '2.21.0' });
    const api = createSavedDesigns(store);
    const input = { kind: 'style', name: 'Test', surface: [{ type: 'grain' }], palette: 'Sample' };
    assert.equal(api.createJson(input).status, 404);
    api.createJson({ name: 'Sample', colors: ['#123456'] });
    for (const invalid of [
      { script: 'run()' },
      { surface: [] },
      { surface: [{ type: 'grain', code: 'eval()' }] },
      { surface: [{ type: 'script' }] }
    ]) {
      assert.equal(api.createJson({ ...input, ...invalid }).status, 400);
    }
    const saved = api.createJson(input);
    assert.equal(saved.kind, 'json');
    assert.equal(saved.status, 201);
    const { id } = (saved.body as { design: { id: string } }).design;
    assert.equal(api.createJson(input).status, 409);
    assert.equal(api.getJson(id).status, 200);
    const listed = api.listJson(new URL('http://localhost/api/saved-designs?kind=style'));
    assert.equal(listed.kind, 'json');
    assert.deepEqual(listed.body, { designs: [store.savedDesigns.getStyle(id)] });
    assert.equal(api.applyJson(id, { recipe: 'older' }).status, 400);
    assert.equal(store.getRevision('older').revision, 1);
    assert.equal(api.applyJson(id, { recipe }).status, 200);
    const snapshot = store.getRevision(recipe);
    assert.deepEqual(snapshot.recipe.layers[0]?.designs.palette, ['#123456']);
    assert.equal(snapshot.recipe.style?.id, id);
    const roll = store.addRoll({
      revisionId: snapshot.revisionId,
      seed: 'test',
      engineVersion: snapshot.engineVersion,
      itemCount: 1,
      png: renderPng(renderSvg(generate(snapshot.recipe, 'test', snapshot.engineVersion))),
      pngWidth: 64
    });
    const share = store.shares.publish(roll.id, true);
    const published = createShares(store).publicShare(share.slug)?.recipeJson;
    assert.ok(
      published && typeof published === 'object' && !('surface' in published) && !('style' in published)
    );
    assert.equal(api.patchJson(id, { surface: [{ type: 'ribbed' }] }).status, 200);
    assert.equal(store.getRevision(recipe).revision, snapshot.revision);
    assert.equal(api.applyJson(id, { recipe, mode: 'link' }).status, 200);
    assert.equal(api.patchJson(id, { surface: [{ type: 'dither' }] }).status, 200);
    const last = store.getRevision(recipe);
    assert.equal(last.recipe.surface?.[0]?.type, 'dither');
    store.savedDesigns.deletePalette('Sample');
    assert.equal(api.applyJson(id, { recipe }).status, 404);
    assert.equal(api.deleteJson(id).status, 204);
    assert.equal(api.getJson(id).status, 404);
    assert.equal(store.getRevision(recipe).revision, last.revision);
    const original = store.getRevision(recipe, snapshot.revision);
    assert.deepEqual(
      renderPng(renderSvg(generate(original.recipe, roll.seed, original.engineVersion))),
      store.getRollPng(roll.id).png
    );
    assert.deepEqual(JSON.parse(store.shares.getBySlug(share.slug)?.recipeJson ?? 'null'), snapshot.json);
  });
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
