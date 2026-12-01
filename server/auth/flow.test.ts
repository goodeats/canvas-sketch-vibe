import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openStore } from '@canvas-sketch-vibe/triangle-core/store';
import { afterEach, describe, it } from 'vitest';
import { HONEYPOT_FIELD } from './constants.js';
import {
  authRequestMeta,
  honeypotFilled,
  misdirectedGithubCallbackParams,
  signedIn,
  startGithubOAuth
} from './flow.js';

const githubEnv = {
  clientId: 'test-client-id',
  clientSecret: 'test-client-secret',
  allowedGitHubUserId: '3760184',
  sessionSecret: 'test-session-secret',
  appOrigin: 'http://127.0.0.1:5173'
};

describe('auth flow helpers', () => {
  let close: (() => void) | undefined;

  afterEach(() => {
    close?.();
    close = undefined;
  });

  it('detects a filled honeypot and ignores an empty one', () => {
    assert.equal(honeypotFilled({ [HONEYPOT_FIELD]: 'https://spam.example' }), true);
    assert.equal(honeypotFilled(new URLSearchParams({ [HONEYPOT_FIELD]: '  ' })), false);
    assert.equal(honeypotFilled(new FormData()), false);
  });

  it('builds sanitized request meta without raw query strings', () => {
    const meta = authRequestMeta({
      method: 'POST',
      path: '/auth/github',
      origin: 'https://staging.traingles.com/login?token=secret',
      cookie: 'csv_session=x'
    });
    assert.equal(meta.origin, 'https://staging.traingles.com');
    assert.equal(meta.hasCookieHeader, true);
  });

  it('starts GitHub OAuth with PKCE and stores an opaque attempt id on the session', () => {
    const dbPath = join(mkdtempSync(join(tmpdir(), 'auth-flow-')), 'art.sqlite');
    process.env.ART_DB_PATH = dbPath;
    const store = openStore();
    close = () => store.close();
    const session: { oauthAttemptId?: string } = {};
    const result = startGithubOAuth({
      store,
      config: githubEnv,
      session,
      next: '/rolls',
      form: new URLSearchParams({ next: '/rolls' }),
      meta: authRequestMeta({ method: 'POST', path: '/auth/github', cookie: 'x' })
    });
    assert.equal(result.kind, 'redirect');
    if (result.kind !== 'redirect') return;
    const url = new URL(result.authorizeUrl);
    assert.equal(url.origin, 'https://github.com');
    assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
    assert.ok(url.searchParams.get('code_challenge'));
    assert.equal(url.searchParams.get('allow_signup'), 'false');
    assert.equal(url.searchParams.get('redirect_uri'), 'http://127.0.0.1:5173/auth/github/callback');
    assert.ok(session.oauthAttemptId);
    assert.equal(signedIn(store, session), undefined);
  });

  it('forwards misdirected GitHub callbacks and ignores bare authorize GETs', () => {
    assert.equal(misdirectedGithubCallbackParams(new URLSearchParams()), null);
    const params = misdirectedGithubCallbackParams(
      new URLSearchParams({ code: 'abc', state: 'xyz', error_description: 'nope' })
    );
    assert.ok(params);
    assert.equal(params.get('code'), 'abc');
    assert.equal(params.get('state'), 'xyz');
    assert.equal(params.get('error_description'), 'nope');
  });
});
