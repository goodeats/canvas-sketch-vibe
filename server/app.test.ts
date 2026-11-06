import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, it } from 'vitest';
import { createApp } from './app.js';

const envKeys = ['NODE_ENV', 'BASIC_AUTH_USER', 'BASIC_AUTH_PASSWORD', 'COMMIT_SHA'] as const;
const savedEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
let server: Server | undefined;

afterEach(() => {
  server?.close();
  server = undefined;
  for (const key of envKeys) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
});

async function serve(env: Partial<Record<(typeof envKeys)[number], string>>): Promise<string> {
  for (const key of envKeys) delete process.env[key];
  Object.assign(process.env, env);
  const app = createApp();
  server = await new Promise<Server>((resolve) => {
    const listening = app.listen(0, () => resolve(listening));
  });
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

const basic = (user: string, pass: string) => `Basic ${Buffer.from(`${user}:${pass}`).toString('base64')}`;

describe('hosted server gate', () => {
  it('refuses to start in production without a password', () => {
    for (const key of envKeys) delete process.env[key];
    process.env.NODE_ENV = 'production';
    assert.throws(() => createApp(), /BASIC_AUTH_PASSWORD must be set/);
  });

  it('serves /healthz without credentials and reports the commit', async () => {
    const base = await serve({ BASIC_AUTH_PASSWORD: 'secret', COMMIT_SHA: 'abc123' });
    const response = await fetch(`${base}/healthz`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: true, commit: 'abc123' });
  });

  it('requires the configured user and password for the API', async () => {
    const base = await serve({ BASIC_AUTH_USER: 'pat', BASIC_AUTH_PASSWORD: 'secret' });

    const anonymous = await fetch(`${base}/api/sketches`);
    assert.equal(anonymous.status, 401);
    assert.match(anonymous.headers.get('www-authenticate') ?? '', /^Basic realm=/);

    const wrongPassword = await fetch(`${base}/api/sketches`, {
      headers: { authorization: basic('pat', 'nope') }
    });
    assert.equal(wrongPassword.status, 401);

    const wrongUser = await fetch(`${base}/api/sketches`, {
      headers: { authorization: basic('owner', 'secret') }
    });
    assert.equal(wrongUser.status, 401);

    const ok = await fetch(`${base}/api/sketches`, { headers: { authorization: basic('pat', 'secret') } });
    assert.equal(ok.status, 200);
    assert.ok(Array.isArray(await ok.json()));
  });

  it('stays open locally when no password is set', async () => {
    const base = await serve({});
    const response = await fetch(`${base}/api/sketches`);
    assert.equal(response.status, 200);
  });
});

describe('sketch asset upload', () => {
  it('rejects a file part without a filename as a missing upload', async () => {
    const base = await serve({});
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
