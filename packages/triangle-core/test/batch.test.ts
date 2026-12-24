import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import Database from 'better-sqlite3';
import { expect, it } from 'vitest';
import { type BatchSpec, runBatch } from '../src/batch/index.js';
import { planBatch } from '../src/batch/run-batch.js';
import { openStore } from '../src/store/index.js';

const base = JSON.parse(
  readFileSync(join(import.meta.dirname, '../fixtures/recipes/v1/green-field.json'), 'utf8')
);
base.canvas.width = base.canvas.height = 128;
base.layers[0].designs.layout.count = 10;
const axes = [
  { path: 'canvas.width', values: [128, 256] },
  { path: 'canvas.height', range: { from: 128, to: 192, steps: 2 } }
];
const spec: BatchSpec = { name: 'test', base, axes, mode: 'grid', seeds: { mode: 'fixed', seed: 'a' } };
function expand(options: Partial<BatchSpec> = {}) {
  return planBatch({ ...spec, ...options }, () => {
    throw new Error('unexpected database access');
  }).changes;
}
it('crosses grid axes, pairs zip axes and appends standalone overrides', () => {
  const grid = expand();
  expect(grid.map(Object.values)).toEqual([
    [128, 128],
    [128, 192],
    [256, 128],
    [256, 192]
  ]);
  expect(expand({ mode: 'zip', overrides: [{ 'canvas.width': 300 }] })).toEqual([
    grid[0],
    grid[3],
    { 'canvas.width': 300 }
  ]);
  expect(() => expand({ mode: 'zip', axes: [...axes, { path: 'name', values: ['x'] }] })).toThrow(/equal/);
});
it('samples the same grid points for a given seed', () => {
  const sample = (seed: string) => expand({ mode: 'random', randomSample: { seed, count: 20 } });
  const rows = sample('a');
  expect(rows).toHaveLength(20);
  expect(rows).toEqual(sample('a'));
  expect(rows).not.toEqual(sample('b'));
  for (const row of rows) expect(expand()).toContainEqual(row);
});
it('rejects oversized plans and bad paths before writing', () => {
  expect(() => expand({ max: 3 })).toThrow('{"error":"too_many_variants","combos":4,"max":3}');
  expect(() => expand({ max: 1001 })).toThrow();
  expect(() => expand({ axes: [{ path: 'canvas.width', range: { from: 1, to: 1e9, steps: 1e9 } }] })).toThrow(
    /too_many_variants/
  );
  expect(() => expand({ overrides: [{ 'canvas.typo': 3 }] })).toThrow(/canvas.typo/);
});
it('validates stdin without rendering and prints only changed values', () => {
  const output = execFileSync(
    process.execPath,
    ['--import', 'tsx', join(import.meta.dirname, '../src/cli.ts'), 'batch', '-', '--dry-run'],
    { input: JSON.stringify(spec), encoding: 'utf8' }
  );
  expect(output.trim().split('\n')).toHaveLength(1);
  expect(JSON.parse(output)).toEqual({
    count: 4,
    skipped: 0,
    sampleDiffs: [
      [],
      [{ path: 'canvas.height', base: 128, value: 192 }],
      [{ path: 'canvas.width', base: 128, value: 256 }],
      expect.any(Array)
    ]
  });
});
it('pins the requested revision, skips invalid widths and stores only valid rolls', async () => {
  const store = openStore(':memory:');
  try {
    store.saveRecipe(base, { name: 'test' });
    store.saveRecipe({ ...base, canvas: { ...base.canvas, width: 400 } }, { name: 'test' });
    const result = await runBatch(store, {
      ...spec,
      base: 'test@1',
      axes: [{ path: 'canvas.width', values: [-1, -2, -3, -4, -5, -6, '256'] }]
    });
    expect(result).toMatchObject({ count: 1, skipped: 6 });
    expect(result.skippedSample).toHaveLength(5);
    expect(result.skippedSample.every((s) => s.reason.length <= 120)).toBe(true);
    expect(store.listBatchRolls(result.batchId).rolls).toMatchObject([
      { triageStatus: 'unreviewed', paramDiff: [{ path: 'canvas.width', base: 128, value: 256 }] }
    ]);
    expect(store.getRevision('test').revision).toBe(2);
  } finally {
    store.close();
  }
});

it('prints one compact summary for 200 rendered rolls', () => {
  const input = {
    ...spec,
    axes: [{ path: 'layers.0.designs.size.max', range: { from: 5, to: 80, steps: 200 } }]
  };
  const output = execFileSync(
    process.execPath,
    [
      '--import',
      'tsx',
      join(import.meta.dirname, '../src/cli.ts'),
      '--db',
      ':memory:',
      'batch',
      '-',
      '--name',
      'night'
    ],
    { input: JSON.stringify(input), encoding: 'utf8' }
  );
  expect(output.length).toBeLessThan(500);
  const result = JSON.parse(output);
  expect(result).toEqual({
    batchId: expect.any(String),
    name: 'night',
    count: 200,
    skipped: 0,
    skippedSample: [],
    reviewUrl: expect.stringContaining(`/batches/${result.batchId}`)
  });
}, 15000);

it('stops between variants when the progress callback aborts', async () => {
  const store = openStore(':memory:');
  const controller = new AbortController();
  try {
    await expect(
      runBatch(store, spec, { signal: controller.signal, onProgress: () => controller.abort() })
    ).rejects.toMatchObject({ name: 'AbortError' });
    const [batch] = store.listBatches();
    expect(batch && store.listBatchRolls(batch.id).rolls).toHaveLength(1);
  } finally {
    store.close();
  }
});

it('waits for a competing writer and persists all 24 variants during periodic writes', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'batch-'));
  const file = join(dir, 'art.sqlite');
  const store = openStore(file);
  const ticks = new Int32Array(new SharedArrayBuffer(4));
  const writer = new Worker(join(import.meta.dirname, 'concurrent-writer.ts'), {
    workerData: { file, ticks }
  });
  try {
    await once(writer, 'message');
    const start = performance.now();
    store.saveRecipe(base, { name: 'contended' });
    expect(performance.now() - start).toBeGreaterThan(500);
    const result = await runBatch(
      store,
      {
        ...spec,
        axes: [{ path: 'canvas.width', range: { from: 128, to: 151, steps: 24 } }]
      },
      {
        onProgress(completed) {
          // Fast batches can finish between timer ticks. Wait for a write at each checkpoint.
          if (completed === 8 || completed === 16) {
            expect(Atomics.wait(ticks, 0, Atomics.load(ticks, 0), 2000)).not.toBe('timed-out');
          }
        }
      }
    );
    expect(store.listBatchRolls(result.batchId).rolls).toHaveLength(24);
    const reader = new Database(file, { readonly: true });
    try {
      expect(reader.pragma('journal_mode', { simple: true })).toBe('wal');
      expect(
        reader.prepare('SELECT count(*) FROM ticks WHERE roll_count BETWEEN 1 AND 23').pluck().get()
      ).toBeGreaterThan(1);
    } finally {
      reader.close();
    }
  } finally {
    await writer.terminate();
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
