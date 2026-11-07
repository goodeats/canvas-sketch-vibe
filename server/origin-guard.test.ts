import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, it } from 'vitest';
import { type App, createApp } from './app.js';
import { PRODUCTION_ORIGIN, STAGING_ORIGIN } from './auth/origins.js';

const envKeys = [
  'NODE_ENV',
  'GITHUB_CLIENT_ID',
  'GITHUB_CLIENT_SECRET',
  'ALLOWED_GITHUB_USER_ID',
  'SESSION_SECRET',
  'APP_ORIGIN',
  'FLY_APP_NAME',
  'ART_DB_PATH',
  'MCP_BEARER_TOKEN',
  'COMMIT_SHA'
] as const;
const savedEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
const githubEnv = {
  GITHUB_CLIENT_ID: 'test-client-id',
  GITHUB_CLIENT_SECRET: 'test-client-secret',
  ALLOWED_GITHUB_USER_ID: '3760184',
  SESSION_SECRET: 'test-session-secret'
};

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

async function serve(env: Partial<Record<(typeof envKeys)[number], string>> = {}): Promise<string> {
  setEnv({
    ART_DB_PATH: join(mkdtempSync(join(tmpdir(), 'origin-guard-')), 'art.sqlite'),
    MCP_BEARER_TOKEN: 'mcp-test-token',
    ...githubEnv,
    ...env
  });
  const created = createApp();
  app = created;
  server = await new Promise<Server>((resolve) => {
    const listening = created.listen(0, () => resolve(listening));
  });
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

describe('origin guard (PAT-110)', () => {
  it('allows same-origin API mutations and hosted Origins, and blocks cross-site ones', async () => {
    const base = await serve();
    const allowed = await fetch(`${base}/api/sketches`, {
      method: 'POST',
      headers: {
        origin: new URL(base).origin,
        'sec-fetch-site': 'same-origin',
        'content-type': 'application/json',
        accept: 'application/json'
      },
      body: '{}'
    });
    assert.equal(allowed.status, 401);

    const hosted = await fetch(`${base}/api/sketches`, {
      method: 'POST',
      headers: { origin: PRODUCTION_ORIGIN, accept: 'application/json', 'content-type': 'application/json' },
      body: '{}'
    });
    assert.equal(hosted.status, 401);

    const evil = await fetch(`${base}/api/sketches`, {
      method: 'POST',
      redirect: 'manual',
      headers: {
        origin: 'https://evil.example',
        accept: 'application/json',
        'content-type': 'application/json'
      },
      body: '{}'
    });
    assert.equal(evil.status, 403);
    assert.deepEqual(await evil.json(), { error: 'Cross-origin request blocked' });

    const crossSite = await fetch(`${base}/api/sketches`, {
      method: 'POST',
      headers: {
        origin: PRODUCTION_ORIGIN,
        'sec-fetch-site': 'cross-site',
        accept: 'application/json',
        'content-type': 'application/json'
      },
      body: '{}'
    });
    assert.equal(crossSite.status, 403);
  });

  it('falls back to Referer and rejects Origin: null', async () => {
    const base = await serve();
    const viaReferer = await fetch(`${base}/api/sketches`, {
      method: 'POST',
      headers: {
        referer: `${STAGING_ORIGIN}/sketches/abc`,
        accept: 'application/json',
        'content-type': 'application/json'
      },
      body: '{}'
    });
    assert.equal(viaReferer.status, 401);

    const opaque = await fetch(`${base}/api/sketches`, {
      method: 'POST',
      headers: { origin: 'null', accept: 'application/json', 'content-type': 'application/json' },
      body: '{}'
    });
    assert.equal(opaque.status, 403);
  });

  it('does not apply to GET /healthz, GET OAuth callback, or POST /mcp', async () => {
    const base = await serve({ COMMIT_SHA: 'abc123' });
    const health = await fetch(`${base}/healthz`);
    assert.equal(health.status, 200);

    const callback = await fetch(`${base}/auth/github/callback?code=x&state=y`, {
      headers: { origin: 'https://github.com', 'sec-fetch-site': 'cross-site' }
    });
    assert.notEqual(callback.status, 403);

    const mcp = await fetch(`${base}/mcp`, {
      method: 'POST',
      redirect: 'manual',
      headers: {
        origin: 'https://evil.example',
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream'
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' })
    });
    assert.equal(mcp.status, 403);
    assert.equal(mcp.headers.get('location'), null);
    assert.deepEqual(await mcp.json(), { error: 'Origin not allowed' });

    const mcpNoOrigin = await fetch(`${base}/mcp`, {
      method: 'POST',
      redirect: 'manual',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        authorization: 'Bearer mcp-test-token'
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' })
    });
    assert.notEqual(mcpNoOrigin.status, 403);
  });

  it('requires Origin in production and leaves GET /logout as 405', async () => {
    const base = await serve({ NODE_ENV: 'production', APP_ORIGIN: STAGING_ORIGIN });
    const missing = await fetch(`${base}/api/sketches`, {
      method: 'POST',
      headers: { accept: 'application/json', 'content-type': 'application/json' },
      body: '{}'
    });
    assert.equal(missing.status, 403);

    const logoutGet = await fetch(`${base}/logout`, {
      redirect: 'manual',
      headers: { accept: 'application/json' }
    });
    assert.equal(logoutGet.status, 405);
    assert.equal(logoutGet.headers.get('allow'), 'POST');
  });
});
