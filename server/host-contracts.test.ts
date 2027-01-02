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
  'MCP_BEARER_TOKEN',
  'REGISTRY_TOKEN',
  'ACCESS_PIN'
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

async function serve(
  env: Partial<Record<(typeof envKeys)[number], string>> = {},
  options: Parameters<typeof createApp>[0] = {}
): Promise<string> {
  setEnv(env);
  const created = createApp(options);
  app = created;
  server = await new Promise<Server>((resolve) => {
    const listening = created.listen(0, () => resolve(listening));
  });
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

describe('host contracts (PAT-106)', () => {
  it('GET /healthz is public and reports the commit', async () => {
    const base = await serve({ ...githubEnv, COMMIT_SHA: 'abc123' });
    const response = await fetch(`${base}/healthz`);
    assert.equal(response.headers.get('x-powered-by'), null);
    assert.equal(response.headers.get('strict-transport-security'), null);
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.match(
      response.headers.get('content-security-policy') ?? '',
      /default-src 'self'.*object-src 'none'.*base-uri 'self'.*frame-ancestors 'none'/
    );
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type')?.includes('application/json'), true);
    assert.deepEqual(await response.json(), { ok: true, commit: 'abc123' });
  });

  it('publishes MCP discovery before login using the configured origin', async () => {
    const issuer = 'https://traingles.com';
    const base = await serve({ ...githubEnv, APP_ORIGIN: issuer });
    const scopes = ['read', 'generate', 'batch', 'edit', 'delete'];
    for (const [path, expected] of [
      [
        'oauth-protected-resource/mcp',
        { authorization_servers: [issuer], bearer_methods_supported: ['header'] }
      ],
      [
        'oauth-authorization-server',
        {
          issuer,
          authorization_endpoint: issuer + '/oauth/authorize',
          token_endpoint: issuer + '/oauth/token',
          response_types_supported: ['code'],
          registration_endpoint: issuer + '/oauth/register',
          revocation_endpoint: issuer + '/oauth/revoke',
          client_id_metadata_document_supported: true,
          grant_types_supported: ['authorization_code', 'refresh_token'],
          code_challenge_methods_supported: ['S256'],
          token_endpoint_auth_methods_supported: ['none']
        }
      ]
    ] as const) {
      const response = await fetch(base + '/.well-known/' + path, { redirect: 'manual' });
      assert.equal(response.status, 200);
      assert.match(response.headers.get('content-type') ?? '', /^application\/json/);
      assert.partialDeepStrictEqual(await response.json(), {
        ...expected,
        resource: issuer + '/mcp',
        scopes_supported: scopes
      });
    }
  });

  it('POST /mcp without a Bearer token is 401 JSON, not a login redirect', async () => {
    const base = await serve({
      ...githubEnv,
      APP_ORIGIN: 'https://staging.traingles.com',
      MCP_BEARER_TOKEN: 'mcp-test-token'
    });
    const response = await fetch(`${base}/mcp`, {
      method: 'POST',
      redirect: 'manual',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream'
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' })
    });
    assert.equal(response.status, 401);
    assert.equal(
      response.headers.get('www-authenticate'),
      'Bearer resource_metadata="https://staging.traingles.com/.well-known/oauth-protected-resource/mcp"'
    );
    assert.equal(response.headers.get('location'), null);
    assert.deepEqual(await response.json(), { error: 'Unauthorized' });
  });

  it('lets a signed-out GET of a share link through to the React Router handler', async () => {
    const base = await serve(githubEnv, {
      afterRoutes: [
        (request, response) => {
          response.status(200).type('html').send(`public ${request.path}`);
        }
      ]
    });

    const share = await fetch(`${base}/s/abcdefghijklmnopqrstuv`, {
      redirect: 'manual',
      headers: { accept: 'text/html' }
    });
    assert.equal(share.status, 200);
    assert.match(await share.text(), /public \/s\/abcdefghijklmnopqrstuv/);

    const image = await fetch(`${base}/s/abcdefghijklmnopqrstuv/image.png`);
    assert.equal(image.status, 200);

    const post = await fetch(`${base}/s/abcdefghijklmnopqrstuv/image.png`, {
      method: 'POST',
      headers: {
        origin: new URL(base).origin,
        'sec-fetch-site': 'same-origin',
        'content-type': 'application/json'
      },
      body: '{}'
    });
    assert.equal(post.status, 401);
  });

  it('lets a signed-out GET of a landing page through to the React Router handler (PAT-231)', async () => {
    const base = await serve(githubEnv, {
      afterRoutes: [
        (request, response) => {
          response.status(200).type('html').send(`public ${request.path}`);
        }
      ]
    });

    const landing = await fetch(`${base}/o/calm-nursery`, {
      redirect: 'manual',
      headers: { accept: 'text/html' }
    });
    assert.equal(landing.status, 200);
    assert.match(await landing.text(), /public \/o\/calm-nursery/);

    const image = await fetch(`${base}/o/calm-nursery/image.png`);
    assert.equal(image.status, 200);

    const post = await fetch(`${base}/o/calm-nursery`, {
      method: 'POST',
      headers: {
        origin: new URL(base).origin,
        'sec-fetch-site': 'same-origin',
        'content-type': 'application/json'
      },
      body: '{}'
    });
    assert.equal(post.status, 401);
  });

  it('GET /r/registry.json without a Bearer token is 401 JSON, not a login redirect', async () => {
    const base = await serve({ ...githubEnv, REGISTRY_TOKEN: 'registry-test-token' });
    const response = await fetch(`${base}/r/registry.json`, { redirect: 'manual' });
    assert.equal(response.status, 401);
    assert.equal(response.headers.get('www-authenticate'), 'Bearer');
    assert.equal(response.headers.get('location'), null);
    assert.deepEqual(await response.json(), { error: 'Unauthorized' });
  });

  it('unauthenticated HTML pages redirect to /login and GET /login is the GitHub page', async () => {
    setEnv(githubEnv);
    let created!: App;
    const afterRoutes = await reactRouterAfterRoutes(() => created);
    created = createApp({ afterRoutes });
    app = created;
    server = await new Promise<Server>((resolve) => {
      const listening = created.listen(0, () => resolve(listening));
    });
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    const home = await fetch(`${base}/`, {
      redirect: 'manual',
      headers: { accept: 'text/html' }
    });
    assert.equal(home.status, 303);
    assert.equal(home.headers.get('location'), '/login?next=%2F');

    const lab = await fetch(`${base}/lab`, { redirect: 'manual', headers: { accept: 'text/html' } });
    assert.equal(lab.status, 303);
    assert.equal(lab.headers.get('location'), '/login?next=%2Flab');

    const login = await fetch(`${base}/login?next=/`);
    assert.equal(login.status, 200);
    assert.equal(login.headers.get('content-type')?.includes('text/html'), true);
    assert.ok(login.headers.get('content-security-policy'));
    const html = await login.text();
    assert.match(html, /Sign in with GitHub/);
    assert.match(html, /personal studio/);
    assert.match(html, /Browse the gallery/);
    assert.match(html, /Sign in with GitHub/);
    assert.doesNotMatch(html, /[Rr]equest access/);
    assert.doesNotMatch(html, /Canvas Sketch Vibe listening/);
  });

  it('unknown /api paths return JSON 404, not the React Router handler', async () => {
    let routerHits = 0;
    const base = await serve(
      {},
      {
        afterRoutes: [
          (_request, response) => {
            routerHits += 1;
            response.status(200).type('html').send('<html><body>rr</body></html>');
          }
        ]
      }
    );

    for (const path of [
      '/api/does-not-exist',
      '/api/rolls/does-not-exist/x',
      '/api/recipes/nope',
      '/api/rolls/a/b/c',
      '/api/generation/nope',
      '/api/generation/library/assets/a/b',
      '/api/sketches/nope/extra',
      '/api/sketches/a/assets/from-library/x/y'
    ]) {
      const missing = await fetch(`${base}${path}`, { headers: { accept: 'text/html' } });
      assert.equal(missing.status, 404, path);
      assert.equal(missing.headers.get('content-type')?.includes('application/json'), true, path);
      assert.deepEqual(await missing.json(), { message: 'Not found.' });
    }
    assert.equal(routerHits, 0);

    for (const path of [
      '/api/rolls',
      '/api/recipes',
      '/api/rolls/abc',
      '/api/rolls/abc.png',
      '/api/rolls/abc.svg',
      '/api/rolls/abc/star',
      '/api/rolls/abc/thread',
      '/api/rolls/abc/reroll',
      '/api/generation/models',
      '/api/generation/credits',
      '/api/generation/library',
      '/api/generation/library/assets/sample.png',
      '/api/generation/library/item-1',
      '/api/generation/images',
      '/api/sketches',
      '/api/sketches/abc',
      '/api/sketches/abc/duplicate',
      '/api/sketches/abc/rename',
      '/api/sketches/abc/assets',
      '/api/sketches/abc/assets/file.png',
      '/api/sketches/abc/assets/from-library/lib-1'
    ]) {
      const forwarded = await fetch(`${base}${path}`);
      assert.equal(forwarded.status, 200, path);
      assert.equal(await forwarded.text(), '<html><body>rr</body></html>', path);
    }

    const page = await fetch(`${base}/new`);
    assert.equal(page.status, 200);
    assert.equal(await page.text(), '<html><body>rr</body></html>');
    assert.equal(routerHits, 22);
  });
});
