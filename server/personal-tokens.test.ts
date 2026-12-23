import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { personalTokens } from './personal-tokens.js';

const auth = {
  allowedGitHubUserId: '1',
  appOrigin: 'https://example.test',
  clientId: 'test',
  clientSecret: 'test',
  sessionSecret: 'test'
};
it('persists only scoped access for the issuing environment and owner', () => {
  const path = join(mkdtempSync(join(tmpdir(), 'personal-')), 'test.sqlite');
  const initial = personalTokens(path, auth);
  const payload = { name: 'client', scopes: ['read', 'generate'], expiresAt: Date.now() + 86400000 };
  const grant = initial.issue(payload);
  if (!grant) throw Error('creation failed');
  initial.close();
  for (const other of [
    { ...auth, appOrigin: 'https://another.test' },
    { ...auth, allowedGitHubUserId: '2' }
  ]) {
    const isolated = personalTokens(path, other);
    expect(isolated.authorize(grant.token)).toBeUndefined();
    expect(isolated.list()).toEqual([]);
    isolated.revoke(grant.id);
    isolated.close();
  }
  const reopened = personalTokens(path, auth);
  expect(reopened.authorize(grant.token)).toEqual(payload.scopes);
  reopened.revoke(grant.id);
  expect(reopened.authorize(grant.token)).toBeUndefined();
  reopened.close();
});
it('rejects missing or invented scopes, unbounded dates and empty names', () => {
  const store = personalTokens(':memory:', auth);
  for (const bad of [
    { name: ' ' },
    { scopes: [] },
    { scopes: ['batch'] },
    { scopes: ['read', 'admin'] },
    { expiresAt: 0 },
    { expiresAt: Date.now() + 366 * 86400000 }
  ]) {
    expect(
      store.issue({ name: 'test', scopes: ['read'], expiresAt: Date.now() + 86400000, ...bad })
    ).toBeUndefined();
  }
  expect(store.list()).toEqual([]);
  store.close();
});
