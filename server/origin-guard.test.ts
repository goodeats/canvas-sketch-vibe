import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, it } from 'vitest';
import { type App, createApp } from './app.js';
import { GITHUB_TOKEN_URL, GITHUB_USER_URL } from './auth/github.js';
import { PRODUCTION_ORIGIN, STAGING_ORIGIN } from './auth/origins.js';
import { reactRouterAfterRoutes } from './test/react-router-handler.js';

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

function githubFetch(): typeof fetch {
  return async (input, init) => {
    const url = String(input);
    if (url === GITHUB_TOKEN_URL) {
      const body = String(init?.body ?? '');
      if (!body.includes('code_verifier=')) {
        return Response.json({ error: 'invalid_request' }, { status: 400 });
      }
      return Response.json({ access_token: 'gho_test', token_type: 'bearer', scope: '' });
    }
    if (url === GITHUB_USER_URL) {
      return Response.json({ id: 3760184, login: 'goodeats', name: 'Pat Needham', email: null });
    }
    throw new Error(`unexpected fetch ${url}`);
  };
}

async function serve(
  env: Partial<Record<(typeof envKeys)[number], string>> = {},
  options: Parameters<typeof createApp>[0] = {}
): Promise<string> {
  setEnv({
    ART_DB_PATH: join(mkdtempSync(join(tmpdir(), 'origin-guard-')), 'art.sqlite'),
    MCP_BEARER_TOKEN: 'mcp-test-token',
    ...githubEnv,
    ...env
  });
  let created!: App;
  const rrRoutes = await reactRouterAfterRoutes(() => created);
  created = createApp({
    fetch: githubFetch(),
    ...options,
    // Custom stubs first (e.g. fake /new action); React Router handles auth routes.
    afterRoutes: [...(options.afterRoutes ?? []), ...rrRoutes]
  });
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

function githubAuthorizeUrl(refreshHeader: string | null, html: string) {
  const fromRefresh = refreshHeader ? /url=(.*)$/i.exec(refreshHeader)?.[1] : undefined;
  const fromHtml = /href="(https:\/\/github\.com\/login\/oauth\/authorize[^"]+)"/.exec(html)?.[1];
  const raw = fromRefresh ?? fromHtml?.replaceAll('&amp;', '&');
  assert.ok(raw, 'POST /auth/github should send a GitHub authorize URL');
  return new URL(raw);
}

async function signIn(base: string) {
  const origin = new URL(base).origin;
  const loginPage = await fetch(`${base}/login`);
  const started = await fetch(`${base}/auth/github`, {
    method: 'POST',
    redirect: 'manual',
    headers: {
      cookie: sessionCookie(loginPage),
      origin,
      'sec-fetch-site': 'same-origin',
      'content-type': 'application/x-www-form-urlencoded'
    },
    body: new URLSearchParams({ next: '/' })
  });
  const html = await started.text();
  const authorize = githubAuthorizeUrl(started.headers.get('refresh'), html);
  const state = authorize.searchParams.get('state') ?? '';
  const completed = await fetch(
    `${base}/auth/github/callback?code=test-code&state=${encodeURIComponent(state)}`,
    { redirect: 'manual', headers: { cookie: sessionCookie(started) } }
  );
  assert.equal(completed.status, 303);
  return { origin, cookie: sessionCookie(completed) };
}

function jsonHeaders(origin: string, extra: Record<string, string> = {}) {
  return {
    origin,
    'sec-fetch-site': 'same-origin',
    accept: 'application/json',
    'content-type': 'application/json',
    ...extra
  };
}

describe('origin guard (PAT-110)', () => {
  it('allows same-origin API mutations and blocks cross-site and foreign hosted origins', async () => {
    const base = await serve();
    const origin = new URL(base).origin;
    const allowed = await fetch(`${base}/api/sketches`, {
      method: 'POST',
      headers: jsonHeaders(origin),
      body: '{}'
    });
    assert.equal(allowed.status, 401);

    const hosted = await fetch(`${base}/api/sketches`, {
      method: 'POST',
      headers: jsonHeaders(PRODUCTION_ORIGIN),
      body: '{}'
    });
    assert.equal(hosted.status, 403);

    const evil = await fetch(`${base}/api/sketches`, {
      method: 'POST',
      redirect: 'manual',
      headers: jsonHeaders('https://evil.example'),
      body: '{}'
    });
    assert.equal(evil.status, 403);
    assert.deepEqual(await evil.json(), { error: 'Cross-origin request blocked' });

    const crossSite = await fetch(`${base}/api/sketches`, {
      method: 'POST',
      headers: jsonHeaders(origin, { 'sec-fetch-site': 'cross-site' }),
      body: '{}'
    });
    assert.equal(crossSite.status, 403);
    for (const path of ['/api/batches/x/triage', '/api/rolls/x/triage']) {
      assert.equal(
        (
          await fetch(base + path, {
            method: 'POST',
            headers: jsonHeaders(origin, { 'sec-fetch-site': 'cross-site' }),
            body: '{}'
          })
        ).status,
        403
      );
    }
  });

  it('falls back to Referer; allows Origin: null with same-origin; rejects null without it', async () => {
    const base = await serve();
    const origin = new URL(base).origin;
    const viaReferer = await fetch(`${base}/api/sketches`, {
      method: 'POST',
      headers: {
        referer: `${origin}/sketches/abc?next=/secret`,
        accept: 'application/json',
        'content-type': 'application/json'
      },
      body: '{}'
    });
    assert.equal(viaReferer.status, 401);

    const opaqueSameOrigin = await fetch(`${base}/api/sketches`, {
      method: 'POST',
      headers: jsonHeaders('null'),
      body: '{}'
    });
    assert.equal(opaqueSameOrigin.status, 401);

    const opaqueNoFetchSite = await fetch(`${base}/api/sketches`, {
      method: 'POST',
      headers: {
        origin: 'null',
        accept: 'application/json',
        'content-type': 'application/json'
      },
      body: '{}'
    });
    assert.equal(opaqueNoFetchSite.status, 403);
  });

  it('logs sanitized origins and never the Referer query', async () => {
    const base = await serve();
    const origin = new URL(base).origin;
    const secret = 'secret-token-xyz';
    const warnings: string[] = [];
    const originalWarn = console.warn;
    console.warn = (message?: unknown) => {
      if (typeof message === 'string') warnings.push(message);
    };
    try {
      await fetch(`${base}/api/sketches`, {
        method: 'POST',
        headers: {
          referer: `${origin}/login?next=/private&token=${secret}`,
          origin: `${origin}/login?token=${secret}`,
          accept: 'application/json',
          'content-type': 'application/json'
        },
        body: '{}'
      });
    } finally {
      console.warn = originalWarn;
    }
    const log = warnings
      .map((line) => JSON.parse(line) as Record<string, unknown>)
      .find((line) => line.msg === 'origin-guard');
    assert.equal(log?.event, 'blocked');
    assert.equal(log?.origin, origin);
    assert.equal(log?.refererOrigin, origin);
    const dumped = JSON.stringify(log);
    assert.equal(dumped.includes(secret), false);
    assert.equal(dumped.includes('next=/private'), false);
    assert.equal(dumped.includes('?'), false);

    warnings.length = 0;
    console.warn = (message?: unknown) => {
      if (typeof message === 'string') warnings.push(message);
    };
    try {
      await fetch(`${base}/api/sketches`, {
        method: 'POST',
        headers: {
          origin: `%%%${secret}`,
          accept: 'application/json',
          'content-type': 'application/json'
        },
        body: '{}'
      });
    } finally {
      console.warn = originalWarn;
    }
    const junk = warnings
      .map((line) => JSON.parse(line) as Record<string, unknown>)
      .find((line) => line.msg === 'origin-guard');
    assert.equal(junk?.origin, undefined);
    assert.equal(JSON.stringify(junk).includes(secret), false);
  });

  it('does not apply to GET /healthz, GET /sentry-config, GET OAuth callback, or POST /mcp', async () => {
    const base = await serve({ COMMIT_SHA: 'abc123' });
    const health = await fetch(`${base}/healthz`);
    assert.equal(health.status, 200);

    const sentryConfig = await fetch(`${base}/sentry-config`);
    assert.equal(sentryConfig.status, 200);
    assert.equal(((await sentryConfig.json()) as { dsn: unknown }).dsn, null);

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

  it('rejects the other hosted origin, missing Origin, and malformed Origin in production', async () => {
    const staging = await serve({ NODE_ENV: 'production', APP_ORIGIN: STAGING_ORIGIN });
    const missing = await fetch(`${staging}/api/sketches`, {
      method: 'POST',
      headers: { accept: 'application/json', 'content-type': 'application/json' },
      body: '{}'
    });
    assert.equal(missing.status, 403);

    const prodOnStaging = await fetch(`${staging}/api/sketches`, {
      method: 'POST',
      headers: jsonHeaders(PRODUCTION_ORIGIN),
      body: '{}'
    });
    assert.equal(prodOnStaging.status, 403);

    const okStaging = await fetch(`${staging}/api/sketches`, {
      method: 'POST',
      headers: jsonHeaders(STAGING_ORIGIN),
      body: '{}'
    });
    assert.equal(okStaging.status, 401);

    const nullSameOrigin = await fetch(`${staging}/api/sketches`, {
      method: 'POST',
      headers: jsonHeaders('null'),
      body: '{}'
    });
    assert.equal(nullSameOrigin.status, 401);

    for (const origin of ['::::', `${STAGING_ORIGIN}, ${PRODUCTION_ORIGIN}`]) {
      const denied = await fetch(`${staging}/api/sketches`, {
        method: 'POST',
        headers: jsonHeaders(origin),
        body: '{}'
      });
      assert.equal(denied.status, 403, origin);
    }

    const nullNoFetchSite = await fetch(`${staging}/api/sketches`, {
      method: 'POST',
      headers: {
        origin: 'null',
        accept: 'application/json',
        'content-type': 'application/json'
      },
      body: '{}'
    });
    assert.equal(nullNoFetchSite.status, 403);

    const logoutGet = await fetch(`${staging}/logout`, {
      redirect: 'manual',
      headers: { accept: 'application/json' }
    });
    assert.equal(logoutGet.status, 405);
    assert.equal(logoutGet.headers.get('allow'), 'POST');
  });

  it('rejects the staging origin on production and allows only https://traingles.com', async () => {
    const prod = await serve({ NODE_ENV: 'production', APP_ORIGIN: PRODUCTION_ORIGIN });
    const stagingOnProd = await fetch(`${prod}/api/sketches`, {
      method: 'POST',
      headers: jsonHeaders(STAGING_ORIGIN),
      body: '{}'
    });
    assert.equal(stagingOnProd.status, 403);
    const okProd = await fetch(`${prod}/api/sketches`, {
      method: 'POST',
      headers: jsonHeaders(PRODUCTION_ORIGIN),
      body: '{}'
    });
    assert.equal(okProd.status, 401);
  });

  it('lets an authenticated same-origin route action, API write, PATCH, DELETE, and logout through, and denies cross-site writes', async () => {
    const base = await serve(
      {},
      {
        afterRoutes: [
          (request, response, next) => {
            if (request.method === 'POST' && request.path === '/new') {
              response.status(200).json({ ok: true, via: 'route-action' });
              return;
            }
            next();
          }
        ]
      }
    );
    const { origin, cookie } = await signIn(base);
    const auth = { cookie, ...jsonHeaders(origin) };

    const created = await fetch(`${base}/api/sketches`, {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({ name: 'Origin Guard', type: 'triangleField' })
    });
    assert.equal(created.status, 201);
    const sketch = (await created.json()) as { id: string; name: string };
    assert.equal(sketch.name, 'Origin Guard');

    const patched = await fetch(`${base}/api/generation/library/${encodeURIComponent(sketch.id)}`, {
      method: 'PATCH',
      headers: auth,
      body: JSON.stringify({ starred: true })
    });
    assert.notEqual(patched.status, 403);

    const action = await fetch(`${base}/new`, {
      method: 'POST',
      headers: {
        cookie,
        origin,
        'sec-fetch-site': 'same-origin',
        accept: 'application/json',
        'content-type': 'application/x-www-form-urlencoded'
      },
      body: new URLSearchParams({
        intent: 'create',
        payload: JSON.stringify({ name: 'From Action', type: 'triangleField' })
      })
    });
    assert.equal(action.status, 200);
    assert.deepEqual(await action.json(), { ok: true, via: 'route-action' });

    const deleted = await fetch(`${base}/api/sketches/${encodeURIComponent(sketch.id)}`, {
      method: 'DELETE',
      headers: auth
    });
    assert.equal(deleted.status, 204);

    const crossWrite = await fetch(`${base}/api/sketches`, {
      method: 'POST',
      headers: { ...auth, origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' },
      body: JSON.stringify({ name: 'Cross', type: 'triangleField' })
    });
    assert.equal(crossWrite.status, 403);

    const crossDelete = await fetch(`${base}/api/sketches/${encodeURIComponent(sketch.id)}`, {
      method: 'DELETE',
      headers: { ...auth, origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' }
    });
    assert.equal(crossDelete.status, 403);

    const crossPatch = await fetch(`${base}/api/generation/library/x`, {
      method: 'PATCH',
      headers: { ...auth, origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' },
      body: '{}'
    });
    assert.equal(crossPatch.status, 403);

    const logout = await fetch(`${base}/logout`, {
      method: 'POST',
      redirect: 'manual',
      headers: {
        cookie,
        origin,
        'sec-fetch-site': 'same-origin',
        'content-type': 'application/x-www-form-urlencoded'
      }
    });
    assert.equal(logout.status, 303);
    assert.equal(logout.headers.get('location'), '/login');
    const after = await fetch(`${base}/api/sketches`, { headers: { cookie: sessionCookie(logout) } });
    assert.equal(after.status, 401);
  });
});
