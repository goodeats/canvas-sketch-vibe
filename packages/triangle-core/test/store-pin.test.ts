import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { describe, expect, it } from 'vitest';
import { generate, MissingEngineError, parseRecipe, UnresolvedEnginePinError } from '../src/index.js';
import { renderPng } from '../src/render/render-png.js';
import { renderSvg } from '../src/render/render-svg.js';
import { openStore } from '../src/store/index.js';

const greenField = JSON.parse(
  readFileSync(join(import.meta.dirname, '..', 'fixtures', 'recipes', 'v1', 'green-field.json'), 'utf8')
) as unknown;

describe('library engine pins', () => {
  it('rejects an unreleased pin on save and upgrade', () => {
    const store = openStore(':memory:');
    expect(() => store.saveRecipe(greenField, { engineVersion: '9.9.9' })).toThrow(MissingEngineError);
    const { revision } = store.saveRecipe(greenField, { engineVersion: '1.0.0' });
    expect(revision.engineVersion).toBe('1.0.0');
    expect(() => store.upgradeRevision(revision.name, { engineVersion: '9.9.9' })).toThrow(
      MissingEngineError
    );
    store.close();
  });

  it('dedupes upgrade onto an existing identical JSON + pin', () => {
    const store = openStore(':memory:');
    store.saveRecipe(greenField, { engineVersion: '1.0.0' });
    const first = store.upgradeRevision('green-field', { engineVersion: '1.1.0' });
    expect(first.created).toBe(true);
    expect(first.revision.revision).toBe(2);
    const second = store.upgradeRevision('green-field', { revision: 1, engineVersion: '1.1.0' });
    expect(second.created).toBe(false);
    expect(second.revision.revisionId).toBe(first.revision.revisionId);
    store.close();
  });

  it('wraps upgradeRoll revision insert, roll insert, and latest-pointer in one transaction', () => {
    const store = openStore(':memory:');
    const saved = store.saveRecipe(greenField, { engineVersion: '1.0.0' });
    const scene = generate(saved.revision.recipe, 'golden', '1.0.0');
    const png = renderPng(renderSvg(scene));
    const source = store.addRoll({
      revisionId: saved.revision.revisionId,
      seed: 'golden',
      engineVersion: '1.0.0',
      itemCount: scene.items.length,
      png,
      pngWidth: saved.revision.recipe.canvas.width
    });
    const upgraded = store.upgradeRoll({
      rollId: source.id,
      engineVersion: '1.1.0',
      itemCount: scene.items.length,
      png,
      pngWidth: saved.revision.recipe.canvas.width
    });
    expect(upgraded.createdRevision).toBe(true);
    expect(upgraded.revision.engineVersion).toBe('1.1.0');
    expect(upgraded.roll.engineVersion).toBe('1.1.0');
    expect(upgraded.roll.id).not.toBe(source.id);
    expect(upgraded.originalRevision.engineVersion).toBe('1.0.0');
    expect(store.getRevision('green-field', 1).engineVersion).toBe('1.0.0');
    expect(store.getRevision('green-field').revision).toBe(upgraded.revision.revision);
    expect(store.getRollPng(source.id).png.equals(png)).toBe(true);
    store.close();
  });

  it('rolls back the new revision when the upgraded roll insert fails', () => {
    const dir = mkdtempSync(join(tmpdir(), 'triangle-upgrade-tx-'));
    const dbPath = join(dir, 'art.sqlite');
    const store = openStore(dbPath);
    const saved = store.saveRecipe(greenField, { engineVersion: '1.0.0' });
    const scene = generate(saved.revision.recipe, 'golden', '1.0.0');
    const png = renderPng(renderSvg(scene));
    const source = store.addRoll({
      revisionId: saved.revision.revisionId,
      seed: 'golden',
      engineVersion: '1.0.0',
      itemCount: scene.items.length,
      png,
      pngWidth: saved.revision.recipe.canvas.width
    });
    const updatedAt = store.listRecipes()[0]?.updatedAt;
    store.close();

    const sqlite = new Database(dbPath);
    sqlite.exec(`
      CREATE TRIGGER fail_roll_insert BEFORE INSERT ON rolls
      BEGIN
        SELECT RAISE(ABORT, 'injected roll-insert failure');
      END;
    `);
    sqlite.close();

    const reopened = openStore(dbPath);
    expect(() =>
      reopened.upgradeRoll({
        rollId: source.id,
        engineVersion: '1.1.0',
        itemCount: scene.items.length,
        png,
        pngWidth: saved.revision.recipe.canvas.width
      })
    ).toThrow(/injected roll-insert failure/);
    expect(reopened.getRevision('green-field').revision).toBe(1);
    expect(reopened.getRevision('green-field').engineVersion).toBe('1.0.0');
    expect(reopened.listRolls()).toHaveLength(1);
    expect(reopened.listRolls()[0]?.id).toBe(source.id);
    expect(reopened.listRecipes()[0]?.updatedAt).toBe(updatedAt);
    reopened.close();
  });

  it('errors when generating an unresolved historical pin', () => {
    expect(() => generate(parseRecipe(greenField), 'golden', 'unresolved')).toThrow(UnresolvedEnginePinError);
  });
});
