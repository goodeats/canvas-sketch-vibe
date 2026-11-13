import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { describe, expect, it } from 'vitest';
import { openStore, type RecipeStore } from '../src/store/index.js';

function tiny(name: string, width = 64, height = 64) {
  return {
    schemaVersion: 1,
    name,
    canvas: { width, height, background: '#111111' },
    layers: [
      {
        designs: {
          layout: { style: 'random', count: 1 },
          size: { min: 10, max: 10, format: 'percent', basis: 'canvas-width' },
          palette: ['#ff00aa'],
          fill: { basis: 'palette-selected' }
        }
      }
    ]
  };
}

function stamp(path: string, updates: { id: string; createdAt: string; engine?: string; seed?: string }[]) {
  const sqlite = new Database(path);
  try {
    const statement = sqlite.prepare(
      'UPDATE rolls SET created_at = @createdAt, engine_version = coalesce(@engine, engine_version), seed = coalesce(@seed, seed) WHERE id = @id'
    );
    for (const update of updates) statement.run({ engine: null, seed: null, ...update });
  } finally {
    sqlite.close();
  }
}

describe('roll recency feed', () => {
  it('lists newest first and filters by starred, recipe, engine, text, and cursor', () => {
    const path = join(mkdtempSync(join(tmpdir(), 'roll-feed-')), 'art.sqlite');
    const store = openStore(path);
    const field = store.saveRecipe(tiny('field-notes', 120, 80)).revision;
    const night = store.saveRecipe(tiny('night-grid')).revision;
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
    const add = (revisionId: string, seed: string, pngWidth: number) =>
      store.addRoll({
        revisionId,
        seed,
        engineVersion: field.engineVersion,
        itemCount: 1,
        png,
        pngWidth
      });
    const older = add(field.revisionId, 'alpha-seed', 120);
    const starred = add(field.revisionId, 'beta-seed', 120);
    const enginePinned = add(night.revisionId, 'gamma-seed', 64);
    const newest = add(night.revisionId, 'delta-seed', 64);
    store.setStarred(starred.id, true);
    store.close();
    stamp(path, [
      { id: older.id, createdAt: '2026-11-01T00:00:00.000Z' },
      { id: starred.id, createdAt: '2026-11-02T00:00:00.000Z' },
      { id: enginePinned.id, createdAt: '2026-11-03T00:00:00.000Z', engine: '1.0.0' },
      { id: newest.id, createdAt: '2026-11-04T00:00:00.000Z', engine: '9.9.9' }
    ]);

    const reopened: RecipeStore = openStore(path);
    const all = reopened.listRollFeed({ limit: 2 });
    expect(all.rolls.map((roll) => roll.id)).toEqual([newest.id, enginePinned.id]);
    expect(all.nextCursor).toEqual(expect.any(String));
    expect(all.rolls[0]).toMatchObject({ engineVersion: '9.9.9' });
    expect(all.rolls[1]).toMatchObject({ canvasWidth: 64, canvasHeight: 64, engineVersion: '1.0.0' });

    const rest = reopened.listRollFeed({ limit: 2, cursor: all.nextCursor ?? undefined });
    expect(rest.rolls.map((roll) => roll.id)).toEqual([starred.id, older.id]);
    expect(rest.rolls[1]).toMatchObject({ canvasWidth: 120, canvasHeight: 80 });
    expect(rest.nextCursor).toBeNull();

    expect(reopened.listRollFeed({ starred: true }).rolls.map((roll) => roll.id)).toEqual([starred.id]);
    expect(reopened.listRollFeed({ recipe: 'night-grid' }).rolls.map((roll) => roll.seed)).toEqual([
      'delta-seed',
      'gamma-seed'
    ]);
    expect(reopened.listRollFeed({ engine: '1.0.0' }).rolls.map((roll) => roll.id)).toEqual([
      enginePinned.id
    ]);
    expect(reopened.listRollFeed({ q: 'ALPHA' }).rolls.map((roll) => roll.id)).toEqual([older.id]);
    expect(reopened.listRollFeed({ q: newest.id.slice(0, 8) }).rolls.map((roll) => roll.id)).toEqual([
      newest.id
    ]);
    expect(reopened.listRollEngines()).toEqual(['1.0.0', '9.9.9', field.engineVersion].sort());
    expect(() => reopened.listRollFeed({ cursor: 'not-a-cursor' })).toThrow(/invalid rolls cursor/);
    reopened.close();
  });
});
