import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, it } from 'vitest';
import { type App, createApp } from './app.js';
import { reactRouterAfterRoutes } from './test/react-router-handler.js';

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
