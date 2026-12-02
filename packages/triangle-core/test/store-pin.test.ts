import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { describe, expect, it } from 'vitest';
import {
  generate,
  generatePinned,
  MissingEngineError,
  parseRecipe,
  RecipeError,
  UnresolvedEnginePinError
} from '../src/index.js';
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

  it('loads, rolls, and resizes a 1.0.0-pinned grid over the 1.2.0 item budget', () => {
    const overBudget = {
      schemaVersion: 1,
      name: 'old-over-budget',
      canvas: { width: 32, height: 32, background: '#000000' },
      layers: [
        {
          designs: {
            layout: { style: 'grid', rows: 500, columns: 500 },
            size: { min: 2, max: 2, format: 'pixel' },
            palette: ['#ffffff'],
            fill: { basis: 'defined', color: '#ffffff' }
          }
        }
      ]
    };
    const store = openStore(':memory:');
    const { revision } = store.saveRecipe(overBudget, { engineVersion: '1.0.0' });
    expect(revision.engineVersion).toBe('1.0.0');

    const loaded = store.getRevision('old-over-budget');
    expect(loaded.recipe.layers[0]?.designs.layout).toEqual({ style: 'grid', rows: 500, columns: 500 });
    expect(() => store.saveRecipe(overBudget, { engineVersion: '1.2.0' })).toThrow(RecipeError);
    expect(() => store.upgradeRevision('old-over-budget', { engineVersion: '1.2.0' })).toThrow(RecipeError);

    const rolled = generate(loaded.recipe, 'golden', loaded.engineVersion);
    expect(rolled.engineVersion).toBe('1.0.0');
    expect(rolled.items).toHaveLength(250_000);

    const resized = generatePinned(loaded.recipe, 'golden', loaded.engineVersion, {
      rollId: 'old-over-budget-roll',
      width: 64,
      recoveryHint: 'Drop --width for the stored PNG.'
    });
    expect(resized.engineVersion).toBe('1.0.0');
    expect(resized.items).toHaveLength(250_000);
    expect(resized.items[0]).toEqual(rolled.items[0]);
    expect(resized.items[249_999]).toEqual(rolled.items[249_999]);
    expect(() => generate(loaded.recipe, 'golden')).toThrow(RecipeError);
    store.close();
  });

  it('rejects structured-layout jitter on save and upgrade before 2.6.0', () => {
    const withJitter = {
      schemaVersion: 1,
      name: 'store-jitter-gate',
      canvas: { width: 300, height: 200, background: '#101014' },
      layers: [
        {
          designs: {
            layout: { style: 'grid', rows: 3, columns: 4, jitter: 0.5 },
            size: { min: 2, max: 6, format: 'percent', basis: 'canvas-width' },
            palette: ['#ffffff'],
            fill: { basis: 'palette-random' },
            stroke: { basis: 'none' }
          }
        }
      ]
    };
    const store = openStore(':memory:');
    expect(() => store.saveRecipe(withJitter, { engineVersion: '2.5.0' })).toThrow(RecipeError);
    expect(() => store.saveRecipe(withJitter, { engineVersion: '2.5.0' })).toThrow(/requires engine 2\.6\.0/);

    const { revision } = store.saveRecipe(withJitter, { engineVersion: '2.6.0' });
    expect(revision.engineVersion).toBe('2.6.0');
    // Copying a jitter recipe onto a pre-2.6.0 pin must fail the same way generate does.
    expect(() => store.upgradeRevision('store-jitter-gate', { engineVersion: '2.5.0' })).toThrow(
      /requires engine 2\.6\.0/
    );
    expect(() => generate(revision.recipe, 'golden', '2.5.0')).toThrow(/requires engine 2\.6\.0/);
    store.close();
  });
});
