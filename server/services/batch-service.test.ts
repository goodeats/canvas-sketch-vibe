import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { openAppStore } from '../persistence/index.js';
import { createBatches } from './batch-service.js';

it('saves a prompt batch and rotates a saved roll with one fixed seed', async () => {
  const store = openAppStore(':memory:');
  try {
    const batches = createBatches(store);
    const create = (rollId?: string) =>
      batches.create(
        {
          prompt: 'A green field',
          aspect: 'square',
          count: 6,
          variation: rollId ? 'angle' : 'seeds',
          rollId
        },
        new AbortController().signal
      );
    vi.stubEnv('DEEPSEEK_API_KEY', '');
    expect((await create()).status).toBe(503);
    expect(store.listBatches()).toHaveLength(0);
    const recipe = JSON.parse(
      readFileSync('packages/triangle-core/fixtures/recipes/v1/green-field.json', 'utf8')
    );
    recipe.layers[0].designs.layout.count = 10;
    vi.stubEnv('DEEPSEEK_API_KEY', 'test');
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
      const payload = JSON.parse(JSON.parse(String(init.body)).messages[1].content);
      const content = JSON.stringify(
        payload.recipe ? { recipe: payload.recipe, summary: 'Kept green' } : recipe
      );
      return Response.json({ choices: [{ message: { content } }] });
    });
    const draft = (await (await create()).json()) as { batchId: string };
    const first = store.listBatchRolls(draft.batchId, { limit: 10 }).rolls;
    expect(new Set(first.map((r) => r.seed)).size).toBe(6);
    const edit = (await (await create(first[0].id)).json()) as { batchId: string };
    const second = store.listBatchRolls(edit.batchId, { limit: 10 }).rolls;
    expect(new Set(second.map((r) => r.seed)).size).toBe(1);
    expect(new Set(second.map((r) => JSON.stringify(r.paramDiff))).size).toBe(6);
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    store.close();
  }
});
