import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, describe, it } from 'vitest';
import { type App, createApp } from './app.js';
import { readAuthConfig } from './auth/config.js';
import { GITHUB_TOKEN_URL, GITHUB_USER_URL } from './auth/github.js';

const envKeys = [
  'NODE_ENV',
  'GITHUB_CLIENT_ID',
  'GITHUB_CLIENT_SECRET',
  'ALLOWED_GITHUB_USER_ID',
  'SESSION_SECRET',
  'COMMIT_SHA',
  'ART_DB_PATH'
] as const;
const savedEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
const ownerId = '3760184';
type GitHubTestUser = { id: number; login: string; name: string | null; email: string | null };
const owner: GitHubTestUser = { id: 3760184, login: 'goodeats', name: 'Pat Needham', email: null };
const githubEnv = {
  GITHUB_CLIENT_ID: 'test-client-id',
  GITHUB_CLIENT_SECRET: 'test-client-secret',
  ALLOWED_GITHUB_USER_ID: ownerId,
  SESSION_SECRET: 'test-session-secret'
};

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

function githubFetch(user: GitHubTestUser): typeof fetch {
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
      return Response.json(user);
    }
    throw new Error(`unexpected fetch ${url}`);
  };
}

async function serve(
  env: Partial<Record<(typeof envKeys)[number], string>> = {},
  user: GitHubTestUser = owner
): Promise<string> {
  dbPath = join(mkdtempSync(join(tmpdir(), 'auth-gate-')), 'art.sqlite');
  setEnv({ ...githubEnv, ART_DB_PATH: dbPath, ...env });
  const created = createApp({ fetch: githubFetch(user) });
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

function csrfFrom(html: string): string {
  const match = /name="csrf" value="([^"]+)"/.exec(html);
  assert.ok(match, 'login page should include a csrf field');
  return match[1];
}

async function startOAuth(base: string, next = '/') {
  const loginPage = await fetch(`${base}/login?next=${encodeURIComponent(next)}`);
  const html = await loginPage.text();
  const csrf = csrfFrom(html);
  const started = await fetch(`${base}/auth/github`, {
    method: 'POST',
    redirect: 'manual',
    headers: {
      cookie: sessionCookie(loginPage),
      'content-type': 'application/x-www-form-urlencoded'
    },
    body: new URLSearchParams({ csrf, next })
  });
  const location = started.headers.get('location');
  assert.ok(location, 'POST /auth/github should redirect to GitHub');
  const authorize = new URL(location);
  return {
    csrf,
    cookie: sessionCookie(started),
    state: authorize.searchParams.get('state') ?? '',
    authorize
  };
}

async function completeOAuth(base: string, started: { cookie: string; state: string }, code = 'test-code') {
  return fetch(
    `${base}/auth/github/callback?code=${encodeURIComponent(code)}&state=${encodeURIComponent(started.state)}`,
    {
      redirect: 'manual',
      headers: { cookie: started.cookie }
    }
  );
}

describe('readAuthConfig', () => {
  it('refuses to start in production without GitHub secrets and SESSION_SECRET', () => {
    assert.throws(
      () => readAuthConfig({ NODE_ENV: 'production' }, true),
      /GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET, ALLOWED_GITHUB_USER_ID, SESSION_SECRET must be set/
    );
    assert.throws(
      () =>
        readAuthConfig(
          { GITHUB_CLIENT_ID: 'id', GITHUB_CLIENT_SECRET: 'secret', ALLOWED_GITHUB_USER_ID: '1' },
          true
        ),
      /SESSION_SECRET must be set/
    );
    assert.throws(
      () =>
        readAuthConfig(
          {
            GITHUB_CLIENT_ID: 'id',
            GITHUB_CLIENT_SECRET: 'secret',
            ALLOWED_GITHUB_USER_ID: 'goodeats',
            SESSION_SECRET: 'x'
          },
          true
        ),
      /numeric GitHub user id/
    );
  });

  it('stays off locally when GitHub env is unset, and rejects a partial config', () => {
    assert.equal(readAuthConfig({}, false), undefined);
    assert.throws(() => readAuthConfig({ GITHUB_CLIENT_ID: 'id' }, false), /partially configured/);
  });
});

describe('hosted GitHub OAuth gate', () => {
  it('refuses to start createApp in production without GitHub secrets', () => {
    setEnv({ NODE_ENV: 'production' });
    assert.throws(() => createApp(), /GITHUB_CLIENT_ID/);
  });

  it('serves /healthz without a session and reports the commit', async () => {
    const base = await serve({ COMMIT_SHA: 'abc123' });
    const response = await fetch(`${base}/healthz`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: true, commit: 'abc123' });
  });

  it('sends pages to the login page and answers the API with 401', async () => {
    const base = await serve();

    const pageRequest = await fetch(`${base}/sketches/abc?x=1`, {
      redirect: 'manual',
      headers: { accept: 'text/html' }
    });
    assert.equal(pageRequest.status, 303);
    assert.equal(pageRequest.headers.get('location'), '/login?next=%2Fsketches%2Fabc%3Fx%3D1');

    const api = await fetch(`${base}/api/sketches`, { headers: { accept: 'text/html' } });
    assert.equal(api.status, 401);
    assert.deepEqual(await api.json(), { error: 'Sign in required', login: '/login' });

    const loginPage = await fetch(`${base}/login?next=/sketches/abc`);
    assert.equal(loginPage.status, 200);
    assert.equal(loginPage.headers.get('x-frame-options'), 'DENY');
    const html = await loginPage.text();
    assert.match(html, /Sign in with GitHub/);
    assert.match(html, /name="next" value="\/sketches\/abc"/);
    assert.match(html, /name="csrf"/);
  });

  it('signs in the allowlisted GitHub user, keeps the session, and signs out', async () => {
    const base = await serve();
    const started = await startOAuth(base, '/sketches/abc');
    assert.equal(started.authorize.origin, 'https://github.com');
    assert.equal(started.authorize.searchParams.get('code_challenge_method'), 'S256');
    assert.ok(started.authorize.searchParams.get('code_challenge'));
    assert.equal(started.authorize.searchParams.get('allow_signup'), 'false');
    assert.ok(started.state);

    const ok = await completeOAuth(base, started);
    assert.equal(ok.status, 303);
    assert.equal(ok.headers.get('location'), '/sketches/abc');
    const cookie = sessionCookie(ok);
    assert.match(cookie, /csv_session=/);

    const api = await fetch(`${base}/api/sketches`, { headers: { cookie } });
    assert.equal(api.status, 200);
    assert.ok(Array.isArray(await api.json()));

    const alreadyIn = await fetch(`${base}/login?next=/sketches/abc`, {
      redirect: 'manual',
      headers: { cookie }
    });
    assert.equal(alreadyIn.headers.get('location'), '/sketches/abc');

    const sqlite = new Database(dbPath, { readonly: true });
    assert.equal((sqlite.prepare('SELECT count(*) AS n FROM users').get() as { n: number }).n, 1);
    sqlite.close();

    const logout = await fetch(`${base}/logout`, {
      method: 'POST',
      redirect: 'manual',
      headers: { cookie, 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ csrf: started.csrf })
    });
    assert.equal(logout.headers.get('location'), '/login');
    const after = await fetch(`${base}/api/sketches`, { headers: { cookie: sessionCookie(logout) } });
    assert.equal(after.status, 401);
  });

  it('returns 403 and creates no account for a GitHub user who is not allowlisted', async () => {
    const base = await serve({}, { id: 1, login: 'stranger', name: null, email: null });
    const started = await startOAuth(base);
    const denied = await completeOAuth(base, started);
    assert.equal(denied.status, 403);
    const html = await denied.text();
    assert.match(html, /Access denied/);
    assert.match(html, /No account was created/);

    const sqlite = new Database(dbPath, { readonly: true });
    assert.equal((sqlite.prepare('SELECT count(*) AS n FROM users').get() as { n: number }).n, 0);
    assert.equal((sqlite.prepare('SELECT count(*) AS n FROM connections').get() as { n: number }).n, 0);
    assert.equal((sqlite.prepare('SELECT count(*) AS n FROM sessions').get() as { n: number }).n, 0);
    sqlite.close();

    const api = await fetch(`${base}/api/sketches`, { headers: { cookie: sessionCookie(denied) } });
    assert.equal(api.status, 401);
  });

  it('rejects a missing or mismatched OAuth state', async () => {
    const base = await serve();
    const started = await startOAuth(base);

    const missing = await fetch(`${base}/auth/github/callback?code=test-code`, {
      redirect: 'manual',
      headers: { cookie: started.cookie }
    });
    assert.equal(missing.status, 400);
    assert.match(await missing.text(), /could not be verified/);

    const wrong = await fetch(`${base}/auth/github/callback?code=test-code&state=not-the-state`, {
      redirect: 'manual',
      headers: { cookie: started.cookie }
    });
    assert.equal(wrong.status, 400);
  });

  it('treats an expired session as signed out', async () => {
    const base = await serve();
    const started = await startOAuth(base);
    const cookie = sessionCookie(await completeOAuth(base, started));
    const before = await fetch(`${base}/api/sketches`, { headers: { cookie } });
    assert.equal(before.status, 200);

    const sqlite = new Database(dbPath);
    sqlite.prepare("UPDATE sessions SET expiration_date = '2000-01-01T00:00:00.000Z'").run();
    sqlite.close();

    const api = await fetch(`${base}/api/sketches`, { headers: { cookie } });
    assert.equal(api.status, 401);

    const page = await fetch(`${base}/sketches/abc`, {
      redirect: 'manual',
      headers: { accept: 'text/html', cookie }
    });
    assert.equal(page.status, 303);
    assert.equal(page.headers.get('location'), '/login?next=%2Fsketches%2Fabc');
  });

  it('logout-everywhere invalidates every session for the owner', async () => {
    const base = await serve();
    const first = await startOAuth(base);
    const cookieOne = sessionCookie(await completeOAuth(base, first));
    const second = await startOAuth(base);
    const cookieTwo = sessionCookie(await completeOAuth(base, second));

    assert.equal((await fetch(`${base}/api/sketches`, { headers: { cookie: cookieOne } })).status, 200);
    assert.equal((await fetch(`${base}/api/sketches`, { headers: { cookie: cookieTwo } })).status, 200);

    const logout = await fetch(`${base}/logout-everywhere`, {
      method: 'POST',
      redirect: 'manual',
      headers: { cookie: cookieTwo, 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ csrf: second.csrf })
    });
    assert.equal(logout.headers.get('location'), '/login');
    assert.equal((await fetch(`${base}/api/sketches`, { headers: { cookie: cookieOne } })).status, 401);
    assert.equal((await fetch(`${base}/api/sketches`, { headers: { cookie: cookieTwo } })).status, 401);
  });

  it('only redirects to same-site paths after sign-in', async () => {
    const base = await serve();
    for (const next of ['//evil.example', 'https://evil.example', '/\\evil.example', '/login?next=/x']) {
      const started = await startOAuth(base, next);
      const response = await completeOAuth(base, started);
      assert.equal(response.headers.get('location'), '/', next);
    }
  });

  it('rejects logout without a CSRF token', async () => {
    const base = await serve();
    const started = await startOAuth(base);
    const cookie = sessionCookie(await completeOAuth(base, started));
    const logout = await fetch(`${base}/logout`, {
      method: 'POST',
      redirect: 'manual',
      headers: { cookie, 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ csrf: 'nope' })
    });
    assert.equal(logout.status, 403);
    assert.equal((await fetch(`${base}/api/sketches`, { headers: { cookie } })).status, 200);
  });

  it('stays open locally when GitHub auth is not configured', async () => {
    setEnv({});
    const created = createApp();
    app = created;
    server = await new Promise<Server>((resolve) => {
      const listening = created.listen(0, () => resolve(listening));
    });
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const response = await fetch(`${base}/api/sketches`);
    assert.equal(response.status, 200);
  });
});
