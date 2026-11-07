import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { GITHUB_PROVIDER, openStore, type RecipeStore } from '../src/store/index.js';

describe('AuthStore', () => {
  let store: RecipeStore | undefined;

  afterEach(() => {
    store?.close();
    store = undefined;
  });

  function open() {
    const dir = mkdtempSync(join(tmpdir(), 'triangle-auth-'));
    store = openStore(join(dir, 'art.sqlite'));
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
});
