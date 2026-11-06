import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, it } from 'vitest';
import { createApp } from './app.js';

const envKeys = ['NODE_ENV', 'ACCESS_PIN', 'SESSION_SECRET', 'COMMIT_SHA'] as const;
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

function setEnv(env: Partial<Record<(typeof envKeys)[number], string>>) {
  for (const key of envKeys) delete process.env[key];
  Object.assign(process.env, env);
}

async function serve(env: Partial<Record<(typeof envKeys)[number], string>>): Promise<string> {
  setEnv(env);
  const app = createApp();
  server = await new Promise<Server>((resolve) => {
    const listening = app.listen(0, () => resolve(listening));
  });
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

const login = (base: string, pin: string, next = '/') =>
  fetch(`${base}/login`, {
    method: 'POST',
    redirect: 'manual',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ pin, next })
  });

const sessionCookie = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');

describe('hosted server PIN gate', () => {
  it('refuses to start in production without a valid PIN and session secret', () => {
    setEnv({ NODE_ENV: 'production' });
    assert.throws(() => createApp(), /ACCESS_PIN must be set/);
    setEnv({ NODE_ENV: 'production', ACCESS_PIN: '2468' });
    assert.throws(() => createApp(), /SESSION_SECRET must be set/);
    setEnv({ ACCESS_PIN: '12ab' });
    assert.throws(() => createApp(), /ACCESS_PIN must be 4 to 8 digits/);
  });

  it('serves /healthz without a PIN and reports the commit', async () => {
    const base = await serve({ ACCESS_PIN: '2468', COMMIT_SHA: 'abc123' });
    const response = await fetch(`${base}/healthz`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: true, commit: 'abc123' });
  });

  it('sends pages to the PIN page and answers the API with 401', async () => {
    const base = await serve({ ACCESS_PIN: '2468' });

    const pageRequest = await fetch(`${base}/sketches/abc?x=1`, {
      redirect: 'manual',
      headers: { accept: 'text/html' }
    });
    assert.equal(pageRequest.status, 303);
    assert.equal(pageRequest.headers.get('location'), '/login?next=%2Fsketches%2Fabc%3Fx%3D1');

    const api = await fetch(`${base}/api/sketches`, { headers: { accept: 'text/html' } });
    assert.equal(api.status, 401);
    assert.deepEqual(await api.json(), { error: 'PIN required', login: '/login' });

    const loginPage = await fetch(`${base}/login?next=/sketches/abc`);
    assert.equal(loginPage.status, 200);
    assert.equal(loginPage.headers.get('x-frame-options'), 'DENY');
    const html = await loginPage.text();
    assert.match(html, /Enter your 4-digit PIN/);
    assert.match(html, /name="next" value="\/sketches\/abc"/);
  });

  it('signs in with the right PIN, keeps the session, and signs out', async () => {
    const base = await serve({ ACCESS_PIN: '2468' });

    const wrong = await login(base, '1111');
    assert.equal(wrong.status, 401);
    assert.match(await wrong.text(), /Wrong PIN/);

    const ok = await login(base, '2468', '/sketches/abc');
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

    const logout = await fetch(`${base}/logout`, { method: 'POST', redirect: 'manual', headers: { cookie } });
    assert.equal(logout.headers.get('location'), '/login');
    const after = await fetch(`${base}/api/sketches`, { headers: { cookie: sessionCookie(logout) } });
    assert.equal(after.status, 401);
  });

  it('only redirects to same-site paths after sign-in', async () => {
    const base = await serve({ ACCESS_PIN: '2468' });
    for (const next of ['//evil.example', 'https://evil.example', '/\\evil.example', '/login?next=/x']) {
      const response = await login(base, '2468', next);
      assert.equal(response.headers.get('location'), '/', next);
    }
  });

  it('locks a client out after five wrong PINs, even for the right one', async () => {
    const base = await serve({ ACCESS_PIN: '2468' });
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      const response = await login(base, '0000');
      assert.equal(response.status, 401);
      if (attempt === 4) assert.match(await response.text(), /1 try left/);
    }
    const locked = await login(base, '2468');
    assert.equal(locked.status, 429);
    assert.match(await locked.text(), /Too many wrong PINs/);
  });

  it('signs everyone out when the PIN changes', async () => {
    const base = await serve({ ACCESS_PIN: '2468', SESSION_SECRET: 'fixed-secret' });
    const cookie = sessionCookie(await login(base, '2468'));
    server?.close();

    const rotated = await serve({ ACCESS_PIN: '1357', SESSION_SECRET: 'fixed-secret' });
    const response = await fetch(`${rotated}/api/sketches`, { headers: { cookie } });
    assert.equal(response.status, 401);
  });

  it('stays open locally when no PIN is set', async () => {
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
