import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, it } from 'vitest';
import { type App, createApp } from './app.js';
import { closeSentry, initSentry, SENTRY_PROBE_MESSAGE, shouldHandleExpressError } from './sentry.js';

const envKeys = [
  'NODE_ENV',
  'COMMIT_SHA',
  'GITHUB_CLIENT_ID',
  'GITHUB_CLIENT_SECRET',
  'ALLOWED_GITHUB_USER_ID',
  'SESSION_SECRET',
  'ART_DB_PATH',
  'ACCESS_PIN',
  'SENTRY_DSN',
  'SENTRY_ENVIRONMENT',
  'SENTRY_PROBE_TOKEN',
  'FLY_APP_NAME',
  'MCP_BEARER_TOKEN'
] as const;
const savedEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
const fakeDsn = 'https://public@o0.ingest.sentry.io/1';
let app: App | undefined;
let server: Server | undefined;

afterEach(async () => {
  server?.close();
  server = undefined;
  app?.closeStore();
  if (app) await app.closeMcp();
  app = undefined;
  await closeSentry();
  for (const key of envKeys) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
});

function setEnv(env: Partial<Record<(typeof envKeys)[number], string>>) {
  for (const key of envKeys) delete process.env[key];
  Object.assign(process.env, env);
}

async function serve(env: Partial<Record<(typeof envKeys)[number], string>> = {}): Promise<string> {
  setEnv(env);
  const created = createApp();
  app = created;
  server = await new Promise<Server>((resolve) => {
    const listening = created.listen(0, () => resolve(listening));
  });
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

describe('shouldHandleExpressError', () => {
  it('skips 4xx AppError-shaped errors and captures 5xx / unknown', () => {
    assert.equal(shouldHandleExpressError({ statusCode: 400 }), false);
    assert.equal(shouldHandleExpressError({ status: 404 }), false);
    assert.equal(shouldHandleExpressError({ statusCode: 500 }), true);
    assert.equal(shouldHandleExpressError({}), true);
  });
});

describe('Sentry public routes', () => {
  it('no-ops when SENTRY_DSN is unset: healthz and mcp unchanged, probe absent', async () => {
    const base = await serve({ COMMIT_SHA: 'abc123', MCP_BEARER_TOKEN: 'mcp-test-token' });

    const health = await fetch(`${base}/healthz`);
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), { ok: true, commit: 'abc123' });

    const config = await fetch(`${base}/sentry-config`);
    assert.equal(config.status, 200);
    assert.deepEqual(await config.json(), { dsn: null, environment: 'development', release: 'abc123' });

    const probe = await fetch(`${base}/debug-sentry`);
    assert.equal(probe.status, 404);

    const mcp = await fetch(`${base}/mcp`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}'
    });
    assert.equal(mcp.status, 401);
  });

  it('exposes the public DSN at /sentry-config and keeps /healthz byte-stable', async () => {
    const base = await serve({
      SENTRY_DSN: fakeDsn,
      FLY_APP_NAME: 'canvas-sketch-vibe-staging',
      COMMIT_SHA: 'deadbeef'
    });

    const health = await fetch(`${base}/healthz`);
    assert.deepEqual(await health.json(), { ok: true, commit: 'deadbeef' });

    const config = await fetch(`${base}/sentry-config`);
    assert.deepEqual(await config.json(), {
      dsn: fakeDsn,
      environment: 'staging',
      release: 'deadbeef'
    });
  });

  it('404s the probe on production even when a token is set', async () => {
    const base = await serve({
      SENTRY_DSN: fakeDsn,
      SENTRY_PROBE_TOKEN: 'probe-secret',
      FLY_APP_NAME: 'canvas-sketch-vibe'
    });
    const probe = await fetch(`${base}/debug-sentry`, { headers: { authorization: 'Bearer probe-secret' } });
    assert.equal(probe.status, 404);
  });

  it('404s the probe locally and on unknown Fly apps even with DSN and token', async () => {
    const local = await serve({
      SENTRY_DSN: fakeDsn,
      SENTRY_PROBE_TOKEN: 'probe-secret'
    });
    const localProbe = await fetch(`${local}/debug-sentry`, {
      headers: { authorization: 'Bearer probe-secret' }
    });
    assert.equal(localProbe.status, 404);

    server?.close();
    server = undefined;
    app?.closeStore();
    if (app) await app.closeMcp();
    app = undefined;

    const unknown = await serve({
      SENTRY_DSN: fakeDsn,
      SENTRY_PROBE_TOKEN: 'probe-secret',
      FLY_APP_NAME: 'canvas-sketch-vibe-preview'
    });
    const unknownProbe = await fetch(`${unknown}/debug-sentry`, {
      headers: { authorization: 'Bearer probe-secret' }
    });
    assert.equal(unknownProbe.status, 404);
  });

  it('requires the probe bearer token on staging and reports a flushed event', async () => {
    setEnv({
      SENTRY_DSN: fakeDsn,
      SENTRY_PROBE_TOKEN: 'probe-secret',
      SENTRY_ENVIRONMENT: 'staging',
      COMMIT_SHA: 'cafe123'
    });
    const envelopes: unknown[] = [];
    assert.equal(
      initSentry({
        transport: () => ({
          send: async (envelope) => {
            envelopes.push(envelope);
            return { statusCode: 200 };
          },
          flush: async () => true
        })
      }),
      true
    );

    const created = createApp();
    app = created;
    server = await new Promise<Server>((resolve) => {
      const listening = created.listen(0, () => resolve(listening));
    });
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    const missing = await fetch(`${base}/debug-sentry`);
    assert.equal(missing.status, 401);

    const wrong = await fetch(`${base}/debug-sentry`, { headers: { authorization: 'Bearer nope' } });
    assert.equal(wrong.status, 401);

    const ok = await fetch(`${base}/debug-sentry`, { headers: { authorization: 'Bearer probe-secret' } });
    assert.equal(ok.status, 200);
    assert.deepEqual(await ok.json(), {
      ok: true,
      flushed: true,
      environment: 'staging',
      release: 'cafe123'
    });
    assert.ok(envelopes.length > 0);
    assert.match(JSON.stringify(envelopes), new RegExp(SENTRY_PROBE_MESSAGE));
  });
});
