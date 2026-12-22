import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { ENGINE_VERSION } from '@canvas-sketch-vibe/triangle-core';
import type { Request as ExpressRequest } from 'express';
import { createRequestHandler } from 'react-router';
import sharp from 'sharp';
import { afterEach, describe, it, vi } from 'vitest';
import type { BatchCounts, BatchDetail, BatchListPage, BatchRollPage } from '../shared/rolls/batches.js';
import { type App, createApp } from './app.js';
import { createHostServices } from './load-context.js';
import { loadServerBuild, reactRouterAfterRoutes } from './test/react-router-handler.js';

const envKeys = [
  'NODE_ENV',
  'COMMIT_SHA',
  'GITHUB_CLIENT_ID',
  'GITHUB_CLIENT_SECRET',
  'ALLOWED_GITHUB_USER_ID',
  'SESSION_SECRET',
  'APP_ORIGIN',
  'ART_DB_PATH',
  'ACCESS_PIN'
] as const;
const savedEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
let app: App | undefined;
let server: Server | undefined;

afterEach(async () => {
  server?.close();
  server = undefined;
  app?.closeStore();
  if (app) await app.closeMcp();
  app = undefined;
  for (const key of envKeys) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
});

function setEnv(env: Partial<Record<(typeof envKeys)[number], string>>) {
  for (const key of envKeys) delete process.env[key];
  Object.assign(process.env, env);
}

describe('sketch asset upload', () => {
  it('rejects a file part without a filename as a missing upload', async () => {
    setEnv({});
    let created!: App;
    const afterRoutes = await reactRouterAfterRoutes(() => created);
    created = createApp({ afterRoutes });
    app = created;
    server = await new Promise<Server>((resolve) => {
      const listening = created.listen(0, () => resolve(listening));
    });
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    const boundary = 'test-boundary';
    // busboy treats an octet-stream part as a file even without a filename, and reports filename as undefined.
    const body = [
      `--${boundary}`,
      'Content-Disposition: form-data; name="file"',
      'Content-Type: application/octet-stream',
      '',
      'not-an-image',
      `--${boundary}--`,
      ''
    ].join('\r\n');

    const response = await fetch(`${base}/api/sketches/default-new-sketch/assets`, {
      method: 'POST',
      headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
      body
    });

    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { message: 'Missing file upload.' });
  });
});

it('pages batches, triages only selected rolls and caches private thumbnails across requests', async () => {
  setEnv({ ART_DB_PATH: ':memory:' });
  const created = createApp({});
  app = created;
  const handle = createRequestHandler(await loadServerBuild());
  const base = 'http://localhost/api';
  const send = (url: string, options?: RequestInit) =>
    handle(new Request(url, options), createHostServices(created, {} as ExpressRequest));
  const get = (path: string) => send(base + path);
  const post = (path: string, body: unknown) =>
    send(base + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: new URL(base).origin },
      body: JSON.stringify(body)
    });
  const { store } = created;
  const { revision } = store.saveRecipe(
    JSON.parse(readFileSync('packages/triangle-core/fixtures/recipes/v1/green-field.json', 'utf8'))
  );
  const batch = store.createBatch({ name: 'test', source: 'script', spec: {} });
  const other = store.createBatch({ name: 'other', source: 'script', spec: {} });
  const png = await sharp({ create: { width: 640, height: 320, channels: 3, background: 'green' } })
    .png()
    .toBuffer();
  const add = (seed: string, batchId?: string) =>
    store.addRoll({
      revisionId: revision.revisionId,
      seed,
      engineVersion: ENGINE_VERSION,
      itemCount: 4,
      png,
      pngWidth: 640,
      batchId
    });
  const a = add('a', batch.id),
    b = add('b', batch.id),
    single = add('single');
  const path = `/batches/${batch.id}`;
  assert.equal((await get('/batches/missing')).status, 404);
  const first = (await (await get('/batches?limit=1')).json()) as BatchListPage;
  const second = (await (await get(`/batches?cursor=${first.nextCursor}`)).json()) as BatchListPage;
  assert.deepEqual(new Set([first.batches[0].id, second.batches[0].id]), new Set([batch.id, other.id]));
  assert.equal(((await (await get(path)).json()) as BatchDetail).counts.unreviewed, 2);
  const page = (await (await get(`${path}/rolls?limit=1&triage=unreviewed`)).json()) as BatchRollPage;
  assert.equal(page.rolls[0].canvasWidth, revision.recipe.canvas.width);
  assert.equal(page.rolls.length, 1);
  assert.notEqual(
    ((await (await get(`${path}/rolls?cursor=${page.nextCursor}`)).json()) as BatchRollPage).rolls[0].id,
    page.rolls[0].id
  );
  const bulk = (action: string, extra = {}) => post(`${path}/triage`, { action, ...extra });
  assert.equal((await bulk('set', { rollIds: [a.id, single.id], status: 'kept' })).status, 400);
  assert.equal(
    ((await (await bulk('set', { rollIds: [a.id], status: 'kept' })).json()) as BatchCounts).kept,
    1
  );
  assert.deepEqual(await (await bulk('reject-unreviewed')).json(), {
    total: 2,
    unreviewed: 0,
    kept: 1,
    rejected: 1
  });
  store.setStarred(b.id, true);
  assert.equal(((await (await bulk('keep-starred-reject-rest')).json()) as BatchCounts).rejected, 1);
  assert.equal(store.getRollFeed(a.id).triageStatus, 'rejected');
  const triage = (status: string | null) => post(`/rolls/${single.id}/triage`, { status });
  assert.equal((await triage('rejected')).status, 200);
  assert.equal((await triage(null)).status, 200);
  store.artwork.createOffer(
    {
      name: 'Print',
      description: '',
      format: 'digital',
      license: 'personal',
      sizeSet: [],
      complianceStatus: null,
      basePriceCents: null,
      currency: 'USD'
    },
    [single.id]
  );
  assert.equal((await triage('rejected')).status, 409);
  const thumb = `/rolls/${a.id}.thumb.webp?w=`;
  assert.equal((await get(`${thumb}321`)).status, 400);
  const reads = vi.spyOn(store, 'getRollPng');
  const response = await get(`${thumb}320`);
  assert.equal(response.headers.get('content-type'), 'image/webp');
  assert.equal(response.headers.get('cache-control'), 'private, max-age=31536000, immutable');
  assert.ok(response.headers.get('etag')?.includes(a.id));
  const bytes = Buffer.from(await response.arrayBuffer());
  assert.equal((await sharp(bytes).metadata()).width, 320);
  assert.deepEqual(Buffer.from(await (await get(`${thumb}320`)).arrayBuffer()), bytes);
  assert.equal(reads.mock.calls.length, 1);
});
