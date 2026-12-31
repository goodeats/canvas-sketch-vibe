import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Request } from 'express';
import { expect, it, vi } from 'vitest';
import type { App } from '../app.js';
import { createHostServices } from '../load-context.js';
import { openAppStore } from '../persistence/index.js';
import { createBatches } from './batch-service.js';

it('saves a prompt batch and rotates a saved roll with one fixed seed', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'batch-'));
  vi.stubEnv('ART_DB_PATH', join(dir, 'art.sqlite'));
  vi.stubEnv('DEEPSEEK_DAILY_REQUEST_CAP', '2');
  const store = openAppStore(':memory:');
  try {
    const batches = createBatches(store);
    const create = (rollId?: string) =>
      batches.create(
        {
          prompt: 'A green field',
          aspect: 'landscape',
          count: 6,
          variation: rollId ? 'angle' : 'seeds',
          rollId
        },
        new AbortController().signal
      );
    vi.stubEnv('DEEPSEEK_API_KEY', '');
    expect(batches.aiAvailable()).toBe(false);
    const unavailable = await create();
    expect(unavailable.status).toBe(503);
    expect(await unavailable.json()).toEqual({
      message: 'AI is unavailable. Choose a roll and leave the description blank to vary the seeds.'
    });
    expect(store.listBatches()).toHaveLength(0);
    const recipe = JSON.parse(
      readFileSync('packages/triangle-core/fixtures/recipes/v1/green-field.json', 'utf8')
    );
    recipe.canvas.width = 1440;
    recipe.canvas.height = 1080;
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
    const seedBatch = (count: number, rollId?: string) =>
      batches.create(
        { prompt: '  ', aspect: 'square', count, variation: 'seeds', rollId },
        new AbortController().signal
      );
    expect((await seedBatch(6)).status).toBe(400);
    const requests = vi.spyOn(globalThis, 'fetch');
    for (const count of [6, 12, 24]) {
      vi.stubEnv('DEEPSEEK_API_KEY', count === 6 ? '' : 'test');
      expect(batches.aiAvailable()).toBe(count !== 6);
      const response = await seedBatch(count, first[0].id);
      expect(response.status).toBe(200);
      const { batchId } = (await response.json()) as { batchId: string };
      const rolls = store.listBatchRolls(batchId, { limit: 30 }).rolls;
      expect(new Set(rolls.map((r) => r.seed)).size).toBe(count);
      const { roll } = store.getRollPng(rolls[0].id);
      expect(store.getRevision(roll.recipe, roll.revision).recipe).toEqual(
        store.getRevision(first[0].recipe, first[0].revision).recipe
      );
    }
    expect(requests).not.toHaveBeenCalled();
    requests.mockRestore();
    const edit = (await (await create(first[0].id)).json()) as { batchId: string };
    const second = store.listBatchRolls(edit.batchId, { limit: 10 }).rolls;
    expect(new Set(second.map((r) => r.seed)).size).toBe(1);
    expect(new Set(second.map((r) => JSON.stringify(r.paramDiff))).size).toBe(6);
    const blocked = await create();
    expect(blocked.status).toBe(429);
    expect(await blocked.json()).toMatchObject({ message: expect.stringContaining('daily') });
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

it('honors the demo header only for the configured GitHub owner and never bypasses quota', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'demo-'));
  const store = openAppStore(':memory:');
  try {
    vi.stubEnv('ART_DB_PATH', join(dir, 'art.sqlite'));
    vi.stubEnv('HF_TOKEN', 'hf-test');
    vi.stubEnv('DEEPSEEK_API_KEY', 'test');
    vi.stubEnv('HF_ROUTING_ENABLED', 'false');
    vi.stubEnv('HF_DAILY_REQUEST_CAP', '1');
    const request = vi.fn(async (_url: string) => new Response(null, { status: 429 }));
    vi.stubGlobal('fetch', request);
    const app = { store, authConfig: { allowedGitHubUserId: '1' } } as App;
    for (const providerId of ['2', '1']) {
      const user = store.auth.createUserWithConnection({
        providerId,
        username: `user${providerId}`,
        name: 'Test',
        email: null
      });
      const sessionId = store.auth.createSession(user.id, new Date(Date.now() + 60000)).id;
      const services = createHostServices(app, {
        session: { sessionId },
        get: (name: string) => (name === 'X-HF-Demo' ? 'true' : undefined)
      } as unknown as Request);
      const create = () =>
        services.batches.create(
          { prompt: 'green', aspect: 'square', count: 6, variation: 'seeds' },
          new AbortController().signal
        );
      await create();
      if (providerId === '1') await create();
    }
    expect(request.mock.calls.map(([url]) => new URL(url).hostname)).toEqual([
      'api.deepseek.com',
      'router.huggingface.co',
      'api.deepseek.com',
      'api.deepseek.com'
    ]);
  } finally {
    store.close();
    rmSync(dir, { recursive: true, force: true });
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});
