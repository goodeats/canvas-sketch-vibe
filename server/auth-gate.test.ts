import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import http, { type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, describe, it, vi } from 'vitest';
import { type App, createApp } from './app.js';
import { digest, readAuthConfig } from './auth/config.js';
import { GITHUB_TOKEN_URL, GITHUB_USER_URL } from './auth/github.js';
import { authPageHeaders } from './auth/pages.js';
import { reactRouterAfterRoutes } from './test/react-router-handler.js';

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
  let created!: App;
  const afterRoutes = await reactRouterAfterRoutes(() => created);
  created = createApp({ fetch: githubFetch(user), afterRoutes });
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

function parseAuthLogs(lines: string[]) {
  const parsed: Record<string, unknown>[] = [];
  for (const line of lines) {
    try {
      const value = JSON.parse(line) as { msg?: string };
      if (value.msg === 'auth-gate') parsed.push(value);
    } catch {
      // ignore non-JSON warnings
    }
  }
  return parsed;
}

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
        // Avoid reusing a socket from a previous test when a port is recycled.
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

function cookieHeader(setCookie: string[]) {
  return setCookie.map((cookie) => cookie.split(';')[0]).join('; ');
}

function githubAuthorizeUrl(refreshHeader: string | string[] | undefined, html: string, location?: string) {
  const refresh = Array.isArray(refreshHeader) ? refreshHeader[0] : refreshHeader;
  const fromRefresh = refresh ? /url=(.*)$/i.exec(refresh)?.[1] : undefined;
  const fromHtml = /href="(https:\/\/github\.com\/login\/oauth\/authorize[^"]+)"/.exec(html)?.[1];
  const raw = fromRefresh ?? location ?? fromHtml?.replaceAll('&amp;', '&');
  assert.ok(raw, 'POST /auth/github should send a GitHub authorize URL');
  return new URL(raw);
}

async function startOAuth(base: string, next = '/') {
  const loginPage = await fetch(`${base}/login?next=${encodeURIComponent(next)}`);
  const started = await fetch(`${base}/auth/github`, {
    method: 'POST',
    redirect: 'manual',
    headers: {
      cookie: sessionCookie(loginPage),
      origin: new URL(base).origin,
      'sec-fetch-site': 'same-origin',
      'content-type': 'application/x-www-form-urlencoded'
    },
    body: new URLSearchParams({ next })
  });
  const body = await started.text();
  const authorize = githubAuthorizeUrl(
    started.headers.get('refresh') ?? undefined,
    body,
    started.headers.get('location') ?? undefined
  );
  return {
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
    assert.equal((await fetch(`${base}/api/batches`)).status, 401);
    assert.equal((await fetch(`${base}/api/saved-designs?kind=style`)).status, 401);
    assert.equal((await fetch(`${base}/api/rolls/x.thumb.webp?w=320`)).status, 401);
    assert.deepEqual(await api.json(), { error: 'Sign in required', login: '/login' });

    const loginPage = await fetch(`${base}/login?next=/sketches/abc`);
    assert.equal(loginPage.status, 200);
    assert.equal(loginPage.headers.get('x-frame-options'), 'DENY');
    const html = await loginPage.text();
    assert.match(html, /Sign in with GitHub/);
    assert.match(html, /name="next" value="\/sketches\/abc"/);
    assert.match(html, /name="website"/);
    assert.doesNotMatch(html, /name="csrf"/);
  });

  it('downloads a consistent private database only after sign-in', async () => {
    const base = await serve();
    const url = `${base}/api/backup/art.sqlite`;
    assert.equal((await fetch(url)).status, 401);
    const ok = await completeOAuth(base, await startOAuth(base, '/'));
    const response = await fetch(url, { headers: { cookie: sessionCookie(ok) } });
    assert.equal(response.status, 200);
    assert.match(response.headers.get('cache-control') ?? '', /no-store/);
    assert.match(response.headers.get('content-disposition') ?? '', /attachment/);
    const path = `${dbPath}.restored`;
    writeFileSync(path, Buffer.from(await response.arrayBuffer()));
    const restored = new Database(path, { readonly: true });
    try {
      assert.equal(restored.pragma('integrity_check', { simple: true }), 'ok');
      assert.equal(restored.prepare('select username from users').pluck().get(), owner.login);
      assert.equal(restored.prepare('select count(*) from rolls').pluck().get(), 0);
    } finally {
      restored.close();
    }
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
      headers: {
        cookie,
        origin: new URL(base).origin,
        'sec-fetch-site': 'same-origin',
        'content-type': 'application/x-www-form-urlencoded'
      }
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
    assert.match(html, /personal studio/);
    assert.match(html, /Browse the gallery/);
    assert.match(html, /href="\/o"/);
    assert.doesNotMatch(html, /[Rr]equest access/);
    assert.doesNotMatch(html, /No account was created/);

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
      headers: {
        cookie: cookieTwo,
        origin: new URL(base).origin,
        'sec-fetch-site': 'same-origin',
        'content-type': 'application/x-www-form-urlencoded'
      }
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

  it('rejects a filled login honeypot and logs honeypot', async () => {
    const base = await serve();
    const warnings: string[] = [];
    const originalWarn = console.warn;
    console.warn = (message?: unknown) => {
      if (typeof message === 'string') warnings.push(message);
    };
    try {
      const loginPage = await fetch(`${base}/login`);
      const denied = await fetch(`${base}/auth/github`, {
        method: 'POST',
        redirect: 'manual',
        headers: {
          cookie: sessionCookie(loginPage),
          origin: new URL(base).origin,
          'content-type': 'application/x-www-form-urlencoded'
        },
        body: new URLSearchParams({ next: '/', website: 'https://spam.example' })
      });
      assert.equal(denied.status, 403);
      assert.match(await denied.text(), /Sign-in could not be verified\. Try again\./);
      const log = parseAuthLogs(warnings).find((line) => line.event === 'oauth_start_rejected');
      assert.equal(log?.reason, 'honeypot');
    } finally {
      console.warn = originalWarn;
    }
  });

  it('rejects a reused OAuth attempt (single-use)', async () => {
    const base = await serve();
    const started = await startOAuth(base);
    const first = await completeOAuth(base, started);
    assert.equal(first.status, 303);
    const second = await completeOAuth(base, started);
    assert.equal(second.status, 400);
  });

  it('forwards a GitHub callback that landed on GET /auth/github and logs the misdirect', async () => {
    const base = await serve();
    const warnings: string[] = [];
    const originalWarn = console.warn;
    console.warn = (message?: unknown) => {
      if (typeof message === 'string') warnings.push(message);
    };
    try {
      const started = await startOAuth(base);
      const misplaced = await fetch(
        `${base}/auth/github?code=test-code&state=${encodeURIComponent(started.state)}`,
        { redirect: 'manual', headers: { cookie: started.cookie } }
      );
      assert.equal(misplaced.status, 303);
      assert.equal(
        misplaced.headers.get('location'),
        `/auth/github/callback?code=test-code&state=${encodeURIComponent(started.state)}`
      );
      const log = parseAuthLogs(warnings).find((line) => line.event === 'misdirected_oauth_callback');
      assert.equal(log?.reason, 'code_on_authorize_path');

      const completed = await fetch(new URL(misplaced.headers.get('location') ?? '', base), {
        redirect: 'manual',
        headers: { cookie: started.cookie }
      });
      assert.equal(completed.status, 303);
      assert.equal(completed.headers.get('location'), '/');
    } finally {
      console.warn = originalWarn;
    }
  });

  it('logs missing_cookie when the callback has code and state but no session cookie', async () => {
    const base = await serve();
    const warnings: string[] = [];
    const originalWarn = console.warn;
    console.warn = (message?: unknown) => {
      if (typeof message === 'string') warnings.push(message);
    };
    try {
      const response = await fetch(`${base}/auth/github/callback?code=test-code&state=abc`);
      assert.equal(response.status, 400);
      assert.match(await response.text(), /Start again from the login page/);
      const log = parseAuthLogs(warnings).find((line) => line.event === 'oauth_callback_rejected');
      assert.equal(log?.reason, 'missing_cookie');
      assert.equal(log?.hasCode, true);
    } finally {
      console.warn = originalWarn;
    }
  });

  it('logs missing_oauth_state when the cookie is present but has no in-flight OAuth fields', async () => {
    const base = await serve();
    const warnings: string[] = [];
    const originalWarn = console.warn;
    console.warn = (message?: unknown) => {
      if (typeof message === 'string') warnings.push(message);
    };
    try {
      const started = await startOAuth(base);
      const signedIn = await completeOAuth(base, started);
      const response = await fetch(`${base}/auth/github/callback?code=test-code&state=abc`, {
        headers: { cookie: sessionCookie(signedIn) }
      });
      assert.equal(response.status, 400);
      const log = parseAuthLogs(warnings).find((line) => line.event === 'oauth_callback_rejected');
      assert.equal(log?.reason, 'missing_oauth_state');
    } finally {
      console.warn = originalWarn;
    }
  });

  it('logs state_mismatch when the callback state does not match the cookie', async () => {
    const base = await serve();
    const warnings: string[] = [];
    const originalWarn = console.warn;
    console.warn = (message?: unknown) => {
      if (typeof message === 'string') warnings.push(message);
    };
    try {
      const started = await startOAuth(base);
      const response = await fetch(`${base}/auth/github/callback?code=test-code&state=not-the-state`, {
        headers: { cookie: started.cookie }
      });
      assert.equal(response.status, 400);
      const log = parseAuthLogs(warnings).find((line) => line.event === 'oauth_callback_rejected');
      assert.equal(log?.reason, 'state_mismatch');
    } finally {
      console.warn = originalWarn;
    }
  });

  it('logs cookie_unreadable when the session cookie is present but not valid', async () => {
    const base = await serve();
    const warnings: string[] = [];
    const originalWarn = console.warn;
    console.warn = (message?: unknown) => {
      if (typeof message === 'string') warnings.push(message);
    };
    try {
      const response = await fetch(`${base}/auth/github/callback?code=test-code&state=abc`, {
        headers: { cookie: 'csv_session=not-a-valid-payload; csv_session.sig=nope' }
      });
      assert.equal(response.status, 400);
      const log = parseAuthLogs(warnings).find((line) => line.event === 'oauth_callback_rejected');
      assert.equal(log?.reason, 'cookie_unreadable');
    } finally {
      console.warn = originalWarn;
    }
  });

  it('sets Secure cookies and builds redirect_uri from APP_ORIGIN, not Host', async () => {
    const appOrigin = 'https://staging.traingles.com';
    const base = await serve({ NODE_ENV: 'production', APP_ORIGIN: appOrigin });
    const health = await fetch(base + '/healthz', { headers: { 'x-forwarded-proto': 'https' } });
    assert.equal(health.headers.get('strict-transport-security'), 'max-age=31536000');
    const loginPage = await rawRequest(`${base}/login`, {
      headers: {
        host: 'evil.example',
        'x-forwarded-proto': 'https',
        'x-forwarded-host': 'evil.example'
      }
    });
    assert.equal(loginPage.status, 200);
    const body = new URLSearchParams({ next: '/' }).toString();
    const started = await rawRequest(`${base}/auth/github`, {
      method: 'POST',
      headers: {
        host: 'evil.example',
        origin: appOrigin,
        'x-forwarded-proto': 'https',
        'x-forwarded-host': 'evil.example',
        cookie: cookieHeader(loginPage.setCookie),
        'content-type': 'application/x-www-form-urlencoded',
        'content-length': String(Buffer.byteLength(body))
      },
      body
    });
    assert.equal(started.status, 200);
    const setCookie = started.setCookie.join('\n');
    assert.match(setCookie, /Secure/i);
    assert.match(setCookie, /samesite=lax/i);
    assert.doesNotMatch(setCookie, /samesite=strict/i);
    assert.match(setCookie, /path=\//i);
    assert.doesNotMatch(setCookie, /domain=/i);
    const authorize = githubAuthorizeUrl(started.headers.refresh, started.body, started.location);
    assert.equal(authorize.searchParams.get('redirect_uri'), `${appOrigin}/auth/github/callback`);
    assert.doesNotMatch(authorize.searchParams.get('redirect_uri') ?? '', /evil\.example/);
  });

  it('uses the X-Forwarded-For client IP when trust proxy is on', async () => {
    const base = await serve({ NODE_ENV: 'production' });
    const warnings: string[] = [];
    const originalWarn = console.warn;
    console.warn = (message?: unknown) => {
      if (typeof message === 'string') warnings.push(message);
    };
    try {
      const publicHost = 'staging.traingles.com';
      const clientIp = '203.0.113.50';
      await rawRequest(`${base}/auth/github/callback?code=test-code&state=abc`, {
        headers: {
          host: publicHost,
          'x-forwarded-proto': 'https',
          'x-forwarded-for': clientIp,
          'fly-client-ip': clientIp
        }
      });
      const log = parseAuthLogs(warnings).find((line) => line.event === 'oauth_callback_rejected');
      assert.equal(log?.reason, 'missing_cookie');
      assert.equal(log?.ip, clientIp);
      assert.equal(log?.flyClientIp, clientIp);
    } finally {
      console.warn = originalWarn;
    }
  });

  it('lets PWA and client assets past the gate without a session and leaves /healthz alone', async () => {
    const base = await serve();
    for (const path of [
      '/sw.js',
      '/manifest.webmanifest',
      '/offline.html',
      '/icons/icon-192.png',
      '/assets/root.css'
    ]) {
      const response = await fetch(`${base}${path}`, { redirect: 'manual', headers: { accept: '*/*' } });
      assert.notEqual(response.status, 303, path);
      assert.equal(response.headers.get('location'), null, path);
    }
    const login = await fetch(`${base}/login`);
    assert.equal(login.headers.get('content-security-policy'), authPageHeaders['Content-Security-Policy']);
    const health = await fetch(`${base}/healthz`);
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), { ok: true, commit: 'dev' });
  });

  it('emits PWA install tags on /login only for installable hosts', async () => {
    const base = await serve();
    const installable = await rawRequest(`${base}/login`, {
      headers: { accept: 'text/html' }
    });
    assert.equal(installable.status, 200);
    for (const tag of [
      'rel="manifest" href="/manifest.webmanifest"',
      'rel="apple-touch-icon" href="/icons/apple-touch-icon.png"',
      'name="mobile-web-app-capable" content="yes"',
      'name="apple-mobile-web-app-capable" content="yes"',
      'name="apple-mobile-web-app-status-bar-style" content="black-translucent"',
      'name="apple-mobile-web-app-title" content="trAIngles"',
      'name="theme-color"'
    ]) {
      assert.ok(installable.body.includes(tag), `installable /login is missing ${tag}`);
    }

    const fly = await rawRequest(`${base}/login`, {
      headers: { host: 'agent-build.fly.dev', accept: 'text/html' }
    });
    assert.equal(fly.status, 200);
    assert.doesNotMatch(fly.body, /rel="manifest"/);
    assert.doesNotMatch(fly.body, /rel="apple-touch-icon"/);
    assert.doesNotMatch(fly.body, /apple-mobile-web-app/);
    assert.doesNotMatch(fly.body, /mobile-web-app-capable/);
  });

  it('lets GET/HEAD /o past the gate without a login redirect (PAT-231)', async () => {
    const base = await serve();
    for (const path of ['/o/calm-nursery', '/o/calm-nursery/image.png', '/o/does-not-exist']) {
      const get = await fetch(`${base}${path}`, {
        redirect: 'manual',
        headers: { accept: 'text/html,application/xhtml+xml' }
      });
      assert.notEqual(get.status, 303, `GET ${path}`);
      assert.equal(get.headers.get('location'), null, `GET ${path}`);
      // Unknown/unpublished landings 404 in the route — never bounce to /login.
      assert.equal(get.status, 404, `GET ${path}`);

      const head = await fetch(`${base}${path}`, {
        method: 'HEAD',
        redirect: 'manual',
        headers: { accept: 'text/html,application/xhtml+xml' }
      });
      assert.notEqual(head.status, 303, `HEAD ${path}`);
      assert.equal(head.headers.get('location'), null, `HEAD ${path}`);
    }
  });

  it('stays open locally when GitHub auth is not configured', async () => {
    setEnv({});
    let created!: App;
    const afterRoutes = await reactRouterAfterRoutes(() => created);
    created = createApp({ afterRoutes });
    app = created;
    server = await new Promise<Server>((resolve) => {
      const listening = created.listen(0, () => resolve(listening));
    });
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const response = await fetch(`${base}/api/sketches`);
    assert.equal(response.status, 200);
  });
});

it('restricts personal MCP access to same-origin owner actions and enforces bearer lifetime', async () => {
  const base = await serve({ MCP_BEARER_TOKEN: undefined });
  const post = (
    action: string,
    cookie = '',
    origin = base,
    payload: object = { name: 'reader', scopes: ['read'], expiresAt: Date.now() + 3600000 }
  ) =>
    fetch(`${base}/api/mcp-token/${action}`, {
      method: 'POST',
      headers: { cookie, origin, 'content-type': 'application/json' },
      body: JSON.stringify(payload)
    });
  assert.equal((await post('generate')).status, 401);
  const cookie = sessionCookie(await completeOAuth(base, await startOAuth(base)));
  const page = await fetch(`${base}/settings/mcp`, { headers: { cookie } });
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.ok(
    html.includes('Connected apps') && html.includes('Create token') && !html.includes('shared-test-value')
  );
  for (const action of ['generate', 'revoke', 'apps', 'disconnect'])
    assert.equal((await post(action, cookie, 'https://example.org')).status, 403);
  const ping = async (token: string) =>
    (
      await fetch(`${base}/mcp`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token}`,
          accept: 'application/json, text/event-stream',
          'content-type': 'application/json'
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' })
      })
    ).status;
  const issued = await post('generate', cookie);
  assert.equal(issued.headers.get('cache-control'), 'no-store');
  type Issued = {
    grant: { id: string; token: string; expiresAt: number };
    tokens: { lastUsed: number | null }[];
  };
  const { grant } = (await issued.json()) as Issued;
  assert.equal(await ping(grant.token), 200);
  const call = mcpCall(base);
  const tools = await call(grant.token, 'tools/list');
  assert.match(tools, /list_batches/);
  assert.doesNotMatch(tools, /"(delete_palette|run_batch|roll|draft_recipe|save_recipe|star_roll)"/);
  assert.match(
    await call(grant.token, 'tools/call', { name: 'run_batch', arguments: {} }),
    /not found|unknown tool|not available/i
  );
  const { grant: next, tokens } = (await (
    await post('generate', cookie, base, {
      name: 'batch',
      scopes: ['read', 'batch'],
      expiresAt: Date.now() + 86400000 * 90
    })
  ).json()) as Issued;
  assert.equal(tokens.length, 2);
  assert.ok(tokens[1].lastUsed);
  assert.match(await call(next.token, 'tools/list'), /run_batch/);
  assert.doesNotMatch(await call(grant.token, 'tools/list'), /run_batch/);
  const metadata = await (await post('list', cookie)).text();
  assert.ok(!metadata.includes(grant.token) && !metadata.includes(next.token) && !metadata.includes('hash'));
  assert.equal((await post('revoke', cookie, base, { id: grant.id })).status, 200);
  assert.equal(await ping(grant.token), 401);
  assert.equal(await ping(next.token), 200);
  const clock = vi.spyOn(Date, 'now').mockReturnValue(next.expiresAt);
  try {
    assert.equal(await ping(next.token), 401);
  } finally {
    clock.mockRestore();
  }
});
const mcpCall =
  (base: string) =>
  async (token: string, method: string, params: object = {}) => {
    const result = await fetch(base + '/mcp', {
      method: 'POST',
      headers: {
        authorization: 'Bearer ' + token,
        accept: 'application/json, text/event-stream',
        'content-type': 'application/json'
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 2, method, params })
    });
    assert.equal(result.status, 200);
    return result.text();
  };

it('binds MCP authorization to owner consent, S256, audience and single-use codes', async () => {
  const base = await serve();
  const resource = app?.authConfig?.appOrigin + '/mcp';
  const client = { client_id: 'triangle-test', redirect_uri: 'http://127.0.0.1:8765/callback', resource };
  const code_verifier = 'v'.repeat(64);
  const url =
    base +
    '/oauth/authorize?' +
    new URLSearchParams({
      ...client,
      response_type: 'code',
      code_challenge_method: 'S256',
      code_challenge: digest(code_verifier).toString('base64url'),
      scope: 'read batch',
      state: 'test'
    });
  assert.match((await fetch(url, { redirect: 'manual' })).headers.get('location') ?? '', /^\/login\?next=/);
  const cookie = sessionCookie(await completeOAuth(base, await startOAuth(base)));
  const page = await (await fetch(url, { headers: { cookie } })).text();
  const csrf = page.match(/name="csrf" value="([^"]+)"/)?.[1];
  assert.ok(csrf, page);
  const decide = (decision: string, proof = csrf) =>
    fetch(url, {
      method: 'POST',
      redirect: 'manual',
      headers: { cookie, origin: base },
      body: new URLSearchParams({ decision, csrf: proof })
    });
  assert.equal((await decide('approve', 'fake')).status, 403);
  assert.equal(
    (await decide('deny')).headers.get('location'),
    client.redirect_uri + '?state=test&error=access_denied'
  );
  const code = new URL((await decide('approve')).headers.get('location') ?? '').searchParams.get('code');
  assert.ok(code);
  const db = new Database(dbPath + '.mcp.sqlite');
  const stored = db.prepare('SELECT hash FROM oauth_codes').get() as { hash: Buffer };
  assert.deepEqual(stored.hash, digest(code));
  const redeem = (extra: Record<string, string> = {}) =>
    fetch(base + '/oauth/token', {
      method: 'POST',
      body: new URLSearchParams({
        ...client,
        grant_type: 'authorization_code',
        code,
        code_verifier,
        ...extra
      })
    });
  assert.equal((await redeem({ code_verifier: 'x'.repeat(64) })).status, 400);
  assert.equal((await redeem({ resource: 'https://wrong.test/mcp' })).status, 400);
  const tokens = (await (await redeem()).json()) as {
    access_token: string;
    refresh_token: string;
    scope: string;
  };
  assert.equal(tokens.scope, 'read');
  assert.match(tokens.access_token, /^tro_/);
  assert.match(tokens.refresh_token, /^trr_/);
  for (const token of [tokens.access_token, tokens.refresh_token])
    assert.ok(db.prepare('SELECT 1 FROM oauth_tokens WHERE hash=?').get(digest(token)));
  assert.equal((await redeem()).status, 400);
  const call = mcpCall(base);
  const tools = await call(tokens.access_token, 'tools/list');
  assert.match(tools, /list_batches/);
  assert.doesNotMatch(tools, /run_batch/);
  assert.match(
    await call(tokens.access_token, 'tools/call', { name: 'run_batch', arguments: {} }),
    /not found|unknown tool|not available/i
  );
  const manageApp = (action: string) =>
    fetch(base + '/api/mcp-token/' + action, {
      method: 'POST',
      headers: { cookie, origin: base, 'content-type': 'application/json' },
      body: JSON.stringify({ id: client.client_id })
    });
  assert.partialDeepStrictEqual(await (await manageApp('apps')).json(), [
    { id: client.client_id, scopes: 'read' }
  ]);
  const post = (path: string, params: Record<string, string>) =>
    fetch(base + '/oauth/' + path, {
      method: 'POST',
      body: new URLSearchParams({ client_id: client.client_id, ...params })
    });
  const refresh = () => post('token', { grant_type: 'refresh_token', refresh_token: tokens.refresh_token });
  const rotated = (await (await refresh()).json()) as typeof tokens;
  assert.notEqual(rotated.refresh_token, tokens.refresh_token);
  assert.match(await call(rotated.access_token, 'tools/list'), /list_batches/);
  assert.equal((await refresh()).status, 400);
  const denied = async (token: string) =>
    assert.equal(
      (await fetch(base + '/mcp', { method: 'POST', headers: { authorization: 'Bearer ' + token } })).status,
      401
    );
  await denied(rotated.access_token);
  const connect = async () => {
    const next = new URL((await decide('approve')).headers.get('location') ?? '').searchParams.get('code');
    assert.ok(next);
    return (await (await redeem({ code: next })).json()) as typeof tokens;
  };
  const second = await connect();
  assert.equal((await post('revoke', { token: second.refresh_token })).status, 200);
  await denied(second.access_token);
  const third = await connect();
  assert.match(await call(third.access_token, 'tools/list'), /list_batches/);
  assert.deepEqual(await (await manageApp('disconnect')).json(), []);
  await denied(third.access_token);
  db.close();
  assert.equal(
    (
      await fetch(base + '/mcp', {
        method: 'POST',
        headers: { authorization: 'Bearer ' + tokens.access_token }
      })
    ).status,
    401
  );
  const art = new Database(dbPath);
  assert.equal(art.prepare("SELECT name FROM sqlite_master WHERE name='oauth_tokens'").get(), undefined);
  art.exec('DELETE FROM connections');
  art.close();
  assert.equal((await decide('approve')).status, 403);
});

it('limits public registrations and rejects confidential clients', async () => {
  const base = await serve();
  const register = (method = 'none') =>
    fetch(base + '/oauth/register', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        token_endpoint_auth_method: method,
        redirect_uris: ['http://localhost:9000/cb']
      })
    });
  assert.equal((await register('client_secret_post')).status, 400);
  const result = await register();
  assert.equal(result.status, 201);
  assert.ok(((await result.json()) as { client_id: string }).client_id);
  for (let i = 0; i < 8; i++) assert.equal((await register()).status, 201);
  assert.equal((await register()).status, 429);
});
