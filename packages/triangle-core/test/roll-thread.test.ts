import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { describe, expect, it } from 'vitest';
import { openStore, StoreError } from '../src/store/index.js';
import { summarizeRollChange } from '../src/store/roll-thread-summary.js';

function tiny(name: string, fill = '#ff00aa') {
  return {
    schemaVersion: 1,
    name,
    canvas: { width: 64, height: 64, background: '#111111' },
    layers: [
      {
        designs: {
          layout: { style: 'random', count: 1 },
          size: { min: 10, max: 10, format: 'percent', basis: 'canvas-width' },
          palette: [fill],
          fill: { basis: 'defined', color: fill }
        }
      }
    ]
  };
}

function harness() {
  const path = join(mkdtempSync(join(tmpdir(), 'roll-thread-')), 'art.sqlite');
  const store = openStore(path);
  const saved = store.saveRecipe(tiny('field-notes'), { engineVersion: '1.0.0' });
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
  const add = (seed: string, parentRollId?: string, revisionId = saved.revision.revisionId) =>
    store.addRoll({
      revisionId,
      seed,
      engineVersion: '1.0.0',
      itemCount: 1,
      png,
      pngWidth: 64,
      parentRollId
    });
  return { path, store, saved, png, add };
}

describe('roll threads', () => {
  it('stores a child and leaves the parent row unchanged', () => {
    const { store, add, png } = harness();
    const parent = add('root-seed');
    const before = store.getRollPng(parent.id);
    const child = add('child-seed', parent.id);
    expect(child.parentRollId).toBe(parent.id);
    expect(child.seed).toBe('child-seed');
    expect(child.id).not.toBe(parent.id);
    const after = store.getRollPng(parent.id);
    expect(after.roll).toMatchObject({
      seed: 'root-seed',
      engineVersion: '1.0.0',
      revision: parent.revision,
      parentRollId: null
    });
    expect(after.png.equals(png)).toBe(true);
    expect(before.png.equals(after.png)).toBe(true);
    expect(store.listRollFeed().rolls.map((roll) => roll.parentRollId)).toEqual([parent.id, null]);
    expect(store.getRollFeed(child.id).parentRollId).toBe(parent.id);
    store.close();
  });

  it('rejects a missing parent, a self-parent, and a cycle without inserting', () => {
    const { path, store, saved, add } = harness();
    const revisionId = saved.revision.revisionId;
    const parent = add('root-seed');
    const child = add('child-seed', parent.id);
    expect(store.listRolls()).toHaveLength(2);

    expect(() => add('orphan', 'missing-roll')).toThrow(StoreError);
    expect(() => add('orphan', 'missing-roll')).toThrow(/no parent roll with id "missing-roll"/);
    expect(() =>
      store.addRoll({
        id: 'same-id',
        revisionId,
        seed: 'self',
        engineVersion: '1.0.0',
        itemCount: 1,
        png: Buffer.from('png'),
        pngWidth: 64,
        parentRollId: 'same-id'
      })
    ).toThrow(/cannot be its own parent/);
    expect(store.listRolls()).toHaveLength(2);

    store.close();
    const sqlite = new Database(path);
    sqlite.prepare('UPDATE rolls SET parent_roll_id = ? WHERE id = ?').run(child.id, parent.id);
    sqlite.close();
    const reopened = openStore(path);
    expect(() =>
      reopened.addRoll({
        revisionId,
        seed: 'cycle',
        engineVersion: '1.0.0',
        itemCount: 1,
        png: Buffer.from('png'),
        pngWidth: 64,
        parentRollId: parent.id
      })
    ).toThrow(/would cycle/);
    expect(reopened.listRolls()).toHaveLength(2);
    reopened.close();
  });

  it('upgradeRoll parents the new roll on the source and keeps the source seed', () => {
    const { store, add, png } = harness();
    const source = add('kept-seed');
    const upgraded = store.upgradeRoll({
      rollId: source.id,
      engineVersion: '1.1.0',
      itemCount: 1,
      png,
      pngWidth: 64
    });
    expect(upgraded.roll.parentRollId).toBe(source.id);
    expect(upgraded.roll.seed).toBe('kept-seed');
    expect(upgraded.roll.id).not.toBe(source.id);
    expect(store.getRollFeed(source.id)).toMatchObject({
      seed: 'kept-seed',
      engineVersion: '1.0.0',
      parentRollId: null,
      revision: source.revision
    });
    store.close();
  });

  it('returns the thread with newest-first children and compact summaries', () => {
    const { path, store, add } = harness();
    const root = add('root-seed');
    const older = add('older-seed', root.id);
    const newer = add('newer-seed', root.id);
    store.close();
    const sqlite = new Database(path);
    sqlite.prepare('UPDATE rolls SET created_at = ? WHERE id = ?').run('2026-10-01T00:00:00.000Z', root.id);
    sqlite.prepare('UPDATE rolls SET created_at = ? WHERE id = ?').run('2026-10-02T00:00:00.000Z', older.id);
    sqlite.prepare('UPDATE rolls SET created_at = ? WHERE id = ?').run('2026-10-03T00:00:00.000Z', newer.id);
    sqlite.close();

    const reopened = openStore(path);
    const thread = reopened.getRollThread(root.id);
    expect(thread.rootId).toBe(root.id);
    expect(thread.ancestors).toEqual([]);
    expect(thread.roll).toMatchObject({ id: root.id, parentRollId: null, summary: null, children: [] });
    expect(thread.children.map((node) => node.id)).toEqual([newer.id, older.id]);
    expect(thread.children[0]?.summary).toBe('new seed');

    const fromChild = reopened.getRollThread(older.id);
    expect(fromChild.rootId).toBe(root.id);
    expect(fromChild.ancestors.map((node) => node.id)).toEqual([root.id]);
    expect(fromChild.ancestors[0]?.children.map((node) => node.id)).toEqual([newer.id]);
    expect(fromChild.roll.id).toBe(older.id);
    expect(fromChild.roll.summary).toBe('new seed');
    expect(fromChild.children).toEqual([]);

    const tweaked = tiny('field-notes', '#00ffaa');
    const next = reopened.saveRecipe(tweaked, { engineVersion: '1.0.0' }).revision;
    const edited = reopened.addRoll({
      revisionId: next.revisionId,
      seed: 'edited-seed',
      engineVersion: '1.1.0',
      itemCount: 1,
      png: Buffer.from('png'),
      pngWidth: 64,
      parentRollId: older.id
    });
    const nested = reopened.getRollThread(older.id);
    expect(nested.children[0]).toMatchObject({
      id: edited.id,
      summary: 'new seed · engine 1.0.0 → 1.1.0 · fill, palette'
    });
    expect(() => reopened.getRollThread('missing')).toThrow(/no roll with id "missing"/);
    reopened.close();
  });
});

describe('summarizeRollChange', () => {
  it('names a new seed, an engine change, and a short field diff', () => {
    const recipe = tiny('field-notes');
    expect(
      summarizeRollChange(
        { seed: 'b', engineVersion: '1.0.0', recipe },
        { seed: 'a', engineVersion: '1.0.0', recipe }
      )
    ).toBe('new seed');
    expect(
      summarizeRollChange(
        { seed: 'a', engineVersion: '2.0.0', recipe },
        { seed: 'a', engineVersion: '1.0.0', recipe }
      )
    ).toBe('engine 1.0.0 → 2.0.0');
    expect(summarizeRollChange({ seed: 'a', engineVersion: '1.0.0', recipe }, null)).toBeNull();
  });
});
