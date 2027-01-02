import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  type AppStore,
  GITHUB_PROVIDER,
  openAppStore,
  STAGING_TEST_PROVIDER,
  STAGING_TEST_PROVIDER_ID,
  STAGING_TEST_USERNAME
} from './index.js';

describe('AuthStore', () => {
  let store: AppStore | undefined;

  afterEach(() => {
    store?.close();
    store = undefined;
  });

  function open() {
    const dir = mkdtempSync(join(tmpdir(), 'triangle-auth-'));
    store = openAppStore(join(dir, 'art.sqlite'));
    return store;
  }

  const profile = {
    providerId: '3760184',
    username: 'goodeats',
    name: 'Pat Needham',
    email: null as string | null
  };

  it('creates a user with a GitHub connection and a session that can expire', () => {
    const auth = open().auth;
    const user = auth.createUserWithConnection(profile);
    expect(user.username).toBe('goodeats');
    expect(auth.findConnection(GITHUB_PROVIDER, '3760184')).toMatchObject({ userId: user.id });
    expect(auth.countUsers()).toBe(1);

    const session = auth.createSession(user.id, new Date(Date.now() + 60_000));
    expect(auth.getValidSession(session.id)?.user.username).toBe('goodeats');
    expect(auth.getValidSession(session.id, new Date(Date.now() + 120_000))).toBeUndefined();

    auth.deleteSession(session.id);
    expect(auth.getValidSession(session.id)).toBeUndefined();
  });

  it('updates the profile on later sign-in and logout-everywhere drops every session', () => {
    const auth = open().auth;
    const user = auth.createUserWithConnection(profile);
    const first = auth.createSession(user.id, new Date(Date.now() + 60_000));
    const second = auth.createSession(user.id, new Date(Date.now() + 60_000));
    const updated = auth.updateUserProfile(user.id, {
      username: 'goodeats',
      name: 'Pat',
      email: 'pat@example.com'
    });
    expect(updated).toMatchObject({ name: 'Pat', email: 'pat@example.com' });

    auth.deleteSessionsForUser(user.id);
    expect(auth.getValidSession(first.id)).toBeUndefined();
    expect(auth.getValidSession(second.id)).toBeUndefined();
    expect(auth.countUsers()).toBe(1);
  });

  it('seeds the staging test user once and reuses the same connection', () => {
    const auth = open().auth;
    const first = auth.ensureStagingTestUser();
    const second = auth.ensureStagingTestUser();
    expect(first).toMatchObject({ id: second.id, username: STAGING_TEST_USERNAME });
    expect(auth.findConnection(STAGING_TEST_PROVIDER, STAGING_TEST_PROVIDER_ID)).toMatchObject({
      userId: first.id
    });
    expect(auth.countUsers()).toBe(1);
  });

  it('stores OAuth attempts for 10 minutes, single-use, and drops expired rows', () => {
    const auth = open().auth;
    const start = new Date('2026-11-07T12:00:00.000Z');
    const created = auth.createOAuthAttempt({
      state: 'state-1',
      codeVerifier: 'verifier-1',
      nextPath: '/sketches/abc',
      at: start
    });
    expect(created.expirationDate).toBe('2026-11-07T12:10:00.000Z');

    const first = auth.takeOAuthAttempt(created.id, new Date(start.getTime() + 60_000));
    expect(first).toMatchObject({
      id: created.id,
      state: 'state-1',
      codeVerifier: 'verifier-1',
      nextPath: '/sketches/abc'
    });
    expect(auth.takeOAuthAttempt(created.id, new Date(start.getTime() + 60_000))).toBeUndefined();

    const expired = auth.createOAuthAttempt({
      state: 'state-2',
      codeVerifier: 'verifier-2',
      nextPath: '/',
      at: start
    });
    expect(auth.takeOAuthAttempt(expired.id, new Date(start.getTime() + 10 * 60 * 1000))).toBeUndefined();
  });
});
