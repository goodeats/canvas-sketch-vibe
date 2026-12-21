import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { blankRecipe } from './lab-draft';
import { createLabHistory, LAB_HISTORY_COALESCE_MS, type LabHistorySnapshot } from './lab-history';

function snap(overrides: Partial<LabHistorySnapshot> = {}): LabHistorySnapshot {
  const recipe = blankRecipe();
  const layerKeys = ['layer-a'];
  return {
    recipe,
    seed: 'seed-1',
    engineVersion: '2.0.0',
    layerKeys,
    hidden: [false],
    swatchHidden: [{ palette: [], fill: [] }],
    selectedLayerKey: layerKeys[0] ?? null,
    ...overrides
  };
}

describe('lab history', () => {
  it('pushes, undoes, and redoes a snapshot', () => {
    const history = createLabHistory();
    const before = snap({ seed: 'a' });
    const after = snap({ seed: 'b' });
    history.push(before);
    assert.equal(history.canUndo(), true);
    assert.equal(history.canRedo(), false);

    const undone = history.undo(after);
    assert.equal(undone?.seed, 'a');
    assert.equal(history.canRedo(), true);

    const redone = history.redo(undone!);
    assert.equal(redone?.seed, 'b');
  });

  it('coalesces continuous edits that share a key within the window', () => {
    const history = createLabHistory();
    const t0 = 1_000;
    history.push(snap({ seed: '1' }), { coalesceKey: 'seed', now: t0 });
    history.push(snap({ seed: '12' }), { coalesceKey: 'seed', now: t0 + 100 });
    history.push(snap({ seed: '123' }), { coalesceKey: 'seed', now: t0 + 200 });
    assert.equal(history.size(), 1);

    history.push(snap({ seed: 'other' }), {
      coalesceKey: 'seed',
      // Measured from the previous coalesced push (t0+200), not the first.
      now: t0 + 200 + LAB_HISTORY_COALESCE_MS + 50
    });
    assert.equal(history.size(), 2);
  });

  it('coalesces while dragging even past the time window', () => {
    const history = createLabHistory();
    const t0 = 1_000;
    history.push(snap({ seed: '1' }), { coalesceKey: 'layer:a:opacity', now: t0 });
    history.push(snap({ seed: '2' }), {
      coalesceKey: 'layer:a:opacity',
      now: t0 + LAB_HISTORY_COALESCE_MS + 5_000,
      dragging: true
    });
    assert.equal(history.size(), 1);
  });

  it('never coalesces discrete actions without a key', () => {
    const history = createLabHistory();
    history.push(snap({ seed: '1' }), { coalesceKey: null, now: 1 });
    history.push(snap({ seed: '2' }), { coalesceKey: null, now: 2 });
    assert.equal(history.size(), 2);
  });

  it('drops the oldest entry past the bound', () => {
    const history = createLabHistory(3);
    history.push(snap({ seed: '1' }), { now: 1 });
    history.push(snap({ seed: '2' }), { now: 2 });
    history.push(snap({ seed: '3' }), { now: 3 });
    history.push(snap({ seed: '4' }), { now: 4 });
    assert.equal(history.size(), 3);
    const undone = history.undo(snap({ seed: 'current' }));
    assert.equal(undone?.seed, '4');
  });

  it('clears the redo branch after a new push', () => {
    const history = createLabHistory();
    history.push(snap({ seed: '1' }));
    history.undo(snap({ seed: '2' }));
    assert.equal(history.canRedo(), true);
    history.push(snap({ seed: '3' }));
    assert.equal(history.canRedo(), false);
  });
});
