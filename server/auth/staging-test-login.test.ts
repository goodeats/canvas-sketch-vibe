import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import http, { type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generate, renderSvg } from '@canvas-sketch-vibe/triangle-core';
import { renderPng } from '@canvas-sketch-vibe/triangle-core/png';
import { afterEach, describe, it } from 'vitest';
import { type App, createApp } from '../app.js';
import {
  STAGING_TEST_PROVIDER,
  STAGING_TEST_PROVIDER_ID,
  STAGING_TEST_USERNAME
} from '../persistence/index.js';
import { reactRouterAfterRoutes } from '../test/react-router-handler.js';
import { stagingTestArtDbPath, stagingTestLoginEnabled } from './staging-test-login.js';

const envKeys = [
  'MCP_BEARER_TOKEN',
  'NODE_ENV',
  'GITHUB_CLIENT_ID',
  'GITHUB_CLIENT_SECRET',
  'ALLOWED_GITHUB_USER_ID',
  'SESSION_SECRET',
  'APP_ORIGIN',
  'FLY_APP_NAME',
  'COMMIT_SHA',
  'ART_DB_PATH',
  'STAGING_TEST_LOGIN_TOKEN',
  'STAGING_TEST_ART_DB_PATH',
  'SENTRY_ENVIRONMENT'
] as const;
const savedEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
const ownerId = '3760184';
const githubEnv = {
  GITHUB_CLIENT_ID: 'test-client-id',
  GITHUB_CLIENT_SECRET: 'test-client-secret',
  ALLOWED_GITHUB_USER_ID: ownerId,
  SESSION_SECRET: 'test-session-secret'
};
const token = 'staging-test-secret-token';
const greenField = join(process.cwd(), 'packages/triangle-core/fixtures/recipes/v1/green-field.json');

let app: App | undefined;
let server: Server | undefined;
let dbPath = '';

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
  dbPath = join(mkdtempSync(join(tmpdir(), 'staging-test-login-')), 'art.sqlite');
  setEnv({ ...githubEnv, ART_DB_PATH: dbPath, ...env });
  let created!: App;
  const afterRoutes = await reactRouterAfterRoutes(() => created);
  created = createApp({ afterRoutes });
  app = created;
  server = await new Promise<Server>((resolve) => {
    const listening = created.listen(0, () => resolve(listening));
  });
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

const sessionCookie = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');

function rawRequest(
  url: string,
  options: { method?: string; headers?: Record<string, string>; body?: string } = {}
): Promise<{
  status: number;
  location?: string;
  setCookie: string[];
  body: string;
  headers: IncomingHttpHeaders;
}> {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const request = http.request(
      {
        agent: false,
        hostname: parsed.hostname,
        port: parsed.port,
        path: `${parsed.pathname}${parsed.search}`,
        method: options.method ?? 'GET',
        headers: options.headers
      },
      (response) => {
        const chunks: Buffer[] = [];
        response.on('data', (chunk) => chunks.push(chunk as Buffer));
        response.on('end', () => {
          resolve({
            status: response.statusCode ?? 0,
            location: response.headers.location,
            setCookie: response.headers['set-cookie'] ?? [],
            body: Buffer.concat(chunks).toString('utf8'),
            headers: response.headers
          });
        });
      }
    );
    request.on('error', reject);
    if (options.body) request.write(options.body);
    request.end();
  });
}

describe('stagingTestLoginEnabled', () => {
  it('requires the token and only enables on staging', () => {
    assert.equal(stagingTestLoginEnabled({}), false);
    assert.equal(
      stagingTestLoginEnabled({
        STAGING_TEST_LOGIN_TOKEN: token,
        FLY_APP_NAME: 'canvas-sketch-vibe'
      }),
      false
    );
    assert.equal(
      stagingTestLoginEnabled({
        STAGING_TEST_LOGIN_TOKEN: token,
        FLY_APP_NAME: 'canvas-sketch-vibe-staging'
      }),
      true
    );
    assert.equal(
      stagingTestLoginEnabled({
        STAGING_TEST_LOGIN_TOKEN: token,
        SENTRY_ENVIRONMENT: 'staging'
      }),
      true
    );
  });

  it('derives a sibling art DB path beside ART_DB_PATH', () => {
    assert.equal(stagingTestArtDbPath({ ART_DB_PATH: '/data/art.sqlite' }), '/data/staging-test-art.sqlite');
    assert.equal(stagingTestArtDbPath({ ART_DB_PATH: ':memory:' }), ':memory:');
  });
});

describe('GET /auth/staging-test-login', () => {
  it('404s in production even when the secret and correct bearer are present', async () => {
    const base = await serve({
      FLY_APP_NAME: 'canvas-sketch-vibe',
      STAGING_TEST_LOGIN_TOKEN: token
    });
    const response = await fetch(`${base}/auth/staging-test-login`, {
      redirect: 'manual',
      headers: { authorization: `Bearer ${token}` }
    });
    assert.equal(response.status, 404);
    assert.equal(app?.stagingTestStore, undefined);
  });

  it('404s when staging is on but the secret is unset', async () => {
    const base = await serve({ FLY_APP_NAME: 'canvas-sketch-vibe-staging' });
    const response = await fetch(`${base}/auth/staging-test-login`, {
      redirect: 'manual',
      headers: { authorization: `Bearer ${token}` }
    });
    assert.equal(response.status, 404);
  });

  it('rejects missing or wrong tokens on staging with 401', async () => {
    const base = await serve({
      FLY_APP_NAME: 'canvas-sketch-vibe-staging',
      STAGING_TEST_LOGIN_TOKEN: token
    });

    const missing = await fetch(`${base}/auth/staging-test-login`, { redirect: 'manual' });
    assert.equal(missing.status, 401);

    const wrong = await fetch(`${base}/auth/staging-test-login`, {
      redirect: 'manual',
      headers: { authorization: 'Bearer nope' }
    });
    assert.equal(wrong.status, 401);
  });

  it('signs in the seeded tester, isolates art data from the owner, and keeps owner gates', async () => {
    const base = await serve({
      FLY_APP_NAME: 'canvas-sketch-vibe-staging',
      STAGING_TEST_LOGIN_TOKEN: token
    });
    assert.ok(app);
    const created = app;
    const testStore = created.stagingTestStore;
    assert.ok(testStore);

    const recipe = JSON.parse(readFileSync(greenField, 'utf8'));
    const { revision } = created.store.saveRecipe(recipe);
    const { recipe: parsed } = created.store.getRevision(revision.name, revision.revision);
    const scene = generate(parsed, 'owner-seed');
    const ownerRoll = created.store.addRoll({
      revisionId: revision.revisionId,
      seed: 'owner-seed',
      engineVersion: scene.engineVersion,
      itemCount: scene.items.length,
      png: renderPng(renderSvg(scene)),
      pngWidth: parsed.canvas.width,
      scene
    });

    const signedIn = await fetch(`${base}/auth/staging-test-login?next=/rolls`, {
      redirect: 'manual',
      headers: { authorization: `Bearer ${token}` }
    });
    assert.equal(signedIn.status, 303);
    assert.equal(signedIn.headers.get('location'), '/rolls');
    const cookie = sessionCookie(signedIn);
    assert.match(cookie, /csv_session=/);

    const tester = created.store.auth.findConnection(STAGING_TEST_PROVIDER, STAGING_TEST_PROVIDER_ID);
    assert.ok(tester);
    assert.equal(created.store.auth.findConnection('github', ownerId), undefined);
    assert.equal(created.store.auth.countUsers(), 1);
    assert.equal(created.store.auth.ensureStagingTestUser().username, STAGING_TEST_USERNAME);
    assert.notEqual(tester.userId, ownerRoll.id);

    const rolls = await fetch(`${base}/api/rolls`, { headers: { cookie } });
    assert.equal(rolls.status, 200);
    const payload = (await rolls.json()) as { rolls: unknown[] };
    assert.deepEqual(payload.rolls, []);

    const ownerRollGet = await fetch(`${base}/api/rolls/${ownerRoll.id}`, { headers: { cookie } });
    assert.equal(ownerRollGet.status, 404);

    const mcpToken = await rawRequest(`${base}/api/mcp-token/create`, {
      method: 'POST',
      headers: {
        cookie,
        origin: new URL(base).origin,
        'sec-fetch-site': 'same-origin',
        'content-type': 'application/json'
      },
      body: '{}'
    });
    assert.equal(mcpToken.status, 403);

    const { revision: testerRevision } = testStore.saveRecipe(recipe);
    const { recipe: testerParsed } = testStore.getRevision(testerRevision.name, testerRevision.revision);
    const testerScene = generate(testerParsed, 'tester-seed');
    const testerRoll = testStore.addRoll({
      revisionId: testerRevision.revisionId,
      seed: 'tester-seed',
      engineVersion: testerScene.engineVersion,
      itemCount: testerScene.items.length,
      png: renderPng(renderSvg(testerScene)),
      pngWidth: testerParsed.canvas.width,
      scene: testerScene
    });

    const testerList = await fetch(`${base}/api/rolls`, { headers: { cookie } });
    assert.equal(testerList.status, 200);
    const testerPayload = (await testerList.json()) as { rolls: { id: string }[] };
    assert.equal(testerPayload.rolls.length, 1);
    assert.equal(testerPayload.rolls[0]?.id, testerRoll.id);
    assert.notEqual(testerRoll.id, ownerRoll.id);
  });
});
