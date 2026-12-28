import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, it } from 'vitest';
import { type App, createApp } from './app.js';

const envKeys = [
  'NODE_ENV',
  'COMMIT_SHA',
  'GITHUB_CLIENT_ID',
  'GITHUB_CLIENT_SECRET',
  'ALLOWED_GITHUB_USER_ID',
  'SESSION_SECRET',
  'APP_ORIGIN',
  'ART_DB_PATH',
  'MCP_BEARER_TOKEN',
  'REGISTRY_TOKEN',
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

async function serve(env: Partial<Record<(typeof envKeys)[number], string>> = {}): Promise<string> {
  setEnv(env);
  const created = createApp();
  app = created;
  server = await new Promise<Server>((resolve) => {
    const listening = created.listen(0, () => resolve(listening));
  });
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

describe('private shadcn registry /r/* (PAT-187)', () => {
  it('returns 401 JSON when REGISTRY_TOKEN is unset', async () => {
    const base = await serve({});
    const response = await fetch(`${base}/r/registry.json`, { redirect: 'manual' });
    assert.equal(response.status, 401);
    assert.equal(response.headers.get('www-authenticate'), 'Bearer');
    assert.equal(response.headers.get('location'), null);
    assert.deepEqual(await response.json(), { error: 'Registry is not configured' });
  });

  it('returns 401 JSON without a Bearer token', async () => {
    const base = await serve({ REGISTRY_TOKEN: 'registry-test-token' });
    const response = await fetch(`${base}/r/roll-card.json`, { redirect: 'manual' });
    assert.equal(response.status, 401);
    assert.equal(response.headers.get('www-authenticate'), 'Bearer');
    assert.equal(response.headers.get('location'), null);
    assert.deepEqual(await response.json(), { error: 'Unauthorized' });
  });

  it('returns 401 JSON with a wrong Bearer token', async () => {
    const base = await serve({ REGISTRY_TOKEN: 'registry-test-token' });
    const response = await fetch(`${base}/r/registry.json`, {
      headers: { authorization: 'Bearer wrong-token' }
    });
    assert.equal(response.status, 401);
    assert.equal(response.headers.get('www-authenticate'), 'Bearer');
    assert.deepEqual(await response.json(), { error: 'Unauthorized' });
  });

  it('returns 200 catalog JSON with a valid Bearer token', async () => {
    const base = await serve({ REGISTRY_TOKEN: 'registry-test-token' });
    const response = await fetch(`${base}/r/registry.json`, {
      headers: { authorization: 'Bearer registry-test-token' }
    });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type')?.includes('application/json'), true);
    const body = (await response.json()) as {
      name?: string;
      homepage?: string;
      items?: Array<{ name?: string }>;
    };
    assert.equal(body.name, 'traingles');
    assert.equal(body.homepage, 'https://traingles.com');
    assert.ok(Array.isArray(body.items));
    const names = new Set((body.items ?? []).map((item) => item.name));
    for (const expected of [
      'sketch-workspace',
      'lab-sidebar',
      'roll-card',
      'contact-sheet',
      'app-header',
      'app-shell',
      'library-layout',
      'editor-layout',
      'section-header',
      'field-row',
      'control-group',
      'theme'
    ]) {
      assert.ok(names.has(expected), `missing item ${expected}`);
    }
  });

  it('returns 200 item JSON with name, type, and files', async () => {
    const base = await serve({ REGISTRY_TOKEN: 'registry-test-token' });
    const response = await fetch(`${base}/r/roll-card.json`, {
      headers: { authorization: 'Bearer registry-test-token' }
    });
    assert.equal(response.status, 200);
    const body = (await response.json()) as {
      name?: string;
      type?: string;
      title?: string;
      files?: Array<{ path?: string; type?: string; content?: string }>;
      registryDependencies?: string[];
    };
    assert.equal(body.name, 'roll-card');
    assert.equal(body.type, 'registry:component');
    assert.ok(typeof body.title === 'string' && body.title.length > 0);
    assert.ok(Array.isArray(body.files) && body.files.length > 0);
    for (const file of body.files ?? []) {
      assert.ok(typeof file.path === 'string' && file.path.length > 0);
      assert.ok(typeof file.type === 'string' && file.type.length > 0);
      assert.ok(typeof file.content === 'string' && file.content.length > 0);
    }
    assert.ok(Array.isArray(body.registryDependencies));
  });

  it('leaves /healthz public while /r stays gated', async () => {
    const base = await serve({ REGISTRY_TOKEN: 'registry-test-token', COMMIT_SHA: 'reg123' });
    const health = await fetch(`${base}/healthz`);
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), { ok: true, commit: 'reg123' });

    const blocked = await fetch(`${base}/r/registry.json`);
    assert.equal(blocked.status, 401);
  });
});
