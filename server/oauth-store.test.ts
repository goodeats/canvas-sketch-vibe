import { expect, it, vi } from 'vitest';
import { digest } from './auth/config.js';
import { oauthStore } from './oauth-store.js';

it('expires OAuth codes after a minute and access after one hour', () => {
  const store = oauthStore(':memory:', {
    appOrigin: 'http://localhost:5173',
    allowedGitHubUserId: '1',
    sessionSecret: 'test',
    clientId: 'test',
    clientSecret: 'test'
  });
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
