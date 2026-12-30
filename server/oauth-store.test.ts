import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { digest } from './auth/config.js';
import { oauthStore } from './oauth-store.js';

const auth = {
  appOrigin: 'http://localhost:5173',
  allowedGitHubUserId: '1',
  sessionSecret: 'test',
  clientId: 'test',
  clientSecret: 'test'
};
it('expires OAuth codes after a minute and access after one hour', () => {
  const store = oauthStore(':memory:', auth);
  vi.useFakeTimers();
  try {
    const client = store.client('triangle-test', 'http://127.0.0.1:8765/callback');
    if (!client) throw Error('missing test client');
    const verifier = 'a'.repeat(64);
    const issue = () => store.issue(client, digest(verifier).toString('base64url'), ['read', 'edit']);
    const redeem = (code: string) => store.exchange(code, client.id, client.redirect, verifier);
    const expired = issue();
    vi.advanceTimersByTime(60000);
    expect(redeem(expired)).toBeUndefined();
    const tokens = redeem(issue());
    if (!tokens) throw Error('exchange failed');
    expect(store.authorize(tokens.refresh_token)).toBeUndefined();
    const replay = redeem(issue());
    if (!replay) throw Error();
    const next = store.rotate(replay.refresh_token, client.id);
    if (!next) throw Error();
    expect(store.authorize(next.access_token)).toContain('read');
    expect(store.rotate(replay.refresh_token, client.id)).toBeUndefined();
    expect(store.authorize(next.access_token)).toBeUndefined();
    expect(store.rotate(next.refresh_token, client.id)).toBeUndefined();
    vi.advanceTimersByTime(3599999);
    expect(store.authorize(tokens.access_token)).toEqual(['read', 'edit']);
    vi.advanceTimersByTime(1);
    expect(store.authorize(tokens.access_token)).toBeUndefined();
    const day = 86400000;
    const idle = redeem(issue());
    if (!idle) throw Error();
    let current = tokens;
    for (let i = 0; i < 3; i++) {
      vi.advanceTimersByTime(29 * day);
      const next = store.rotate(current.refresh_token, client.id);
      if (!next) throw Error('early expiry');
      current = next;
    }
    expect(store.rotate(idle.refresh_token, client.id)).toBeUndefined();
    vi.advanceTimersByTime(3 * day);
    expect(store.rotate(current.refresh_token, client.id)).toBeUndefined();
  } finally {
    vi.useRealTimers();
    store.close();
  }
});

it('expires only unused registrations at 24 hours', () => {
  vi.useFakeTimers();
  const store = oauthStore(':memory:', auth);
  try {
    const redirect = 'https://example.org/cb';
    const unused = store.register('unused', [redirect]);
    const approved = store.register('approved', [redirect]);
    vi.advanceTimersByTime(86400000 - 1);
    expect(store.client(unused, redirect)).toBeDefined();
    const recent = store.register('recent', [redirect]);
    const verifier = 'x'.repeat(64);
    const code = store.issue(
      { id: approved, name: 'approved', redirect },
      digest(verifier).toString('base64url'),
      ['read']
    );
    vi.advanceTimersByTime(1);
    expect(store.client(unused, redirect)).toBeUndefined();
    expect(store.client(recent, redirect)).toBeDefined();
    const tokens = store.exchange(code, approved, redirect, verifier);
    if (!tokens) throw Error('exchange failed');
    vi.advanceTimersByTime(86400000);
    expect(store.client(approved, redirect)).toBeDefined();
    expect(store.rotate(tokens.refresh_token, approved)).toBeDefined();
  } finally {
    store.close();
    vi.useRealTimers();
  }
});

it('removes test clients and credentials once on staging only', () => {
  const dir = mkdtempSync(join(tmpdir(), 'oauth-'));
  const path = join(dir, 'oauth.sqlite');
  vi.stubEnv('FLY_APP_NAME', 'app');
  let store = oauthStore(path, auth);
  try {
    const verifier = 'v'.repeat(64);
    const connect = (name: string, redirect: string) => {
      const id = store.register(name, [redirect]);
      const issue = () =>
        store.issue({ name, id, redirect }, digest(verifier).toString('base64url'), ['read']);
      const tokens = store.exchange(issue(), id, redirect, verifier);
      if (!tokens) throw Error('exchange failed');
      return { id, redirect, tokens, code: issue() };
    };
    const targets = [
      connect('test', 'https://example.com/cb'),
      connect('smoke-test', 'https://example.org/cb')
    ];
    const keep = connect('keep', 'https://example.org/cb');
    const reopen = () => {
      store.close();
      store = oauthStore(path, auth);
    };
    reopen();
    for (const target of targets) expect(store.authorize(target.tokens.access_token)).toEqual(['read']);
    vi.stubEnv('FLY_APP_NAME', 'app-staging');
    reopen();
    for (const { id, redirect, tokens, code } of targets) {
      expect(store.client(id, redirect)).toBeUndefined();
      expect(store.authorize(tokens.access_token)).toBeUndefined();
      expect(store.rotate(tokens.refresh_token, id)).toBeUndefined();
      expect(store.exchange(code, id, redirect, verifier)).toBeUndefined();
    }
    const future = connect('smoke-test', 'https://example.com/cb');
    reopen();
    for (const target of [keep, future])
      expect(store.authorize(target.tokens.access_token)).toEqual(['read']);
  } finally {
    store.close();
    vi.unstubAllEnvs();
    rmSync(dir, { recursive: true, force: true });
  }
});
