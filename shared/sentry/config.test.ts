import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { publicSentryConfig, sentryEnvironment, sentryProbeEnabled, sentryRelease } from './config.js';

describe('sentryEnvironment', () => {
  it('prefers SENTRY_ENVIRONMENT over Fly app name', () => {
    assert.equal(
      sentryEnvironment({ SENTRY_ENVIRONMENT: 'staging', FLY_APP_NAME: 'canvas-sketch-vibe' }),
      'staging'
    );
  });

  it('maps Fly staging and production app names', () => {
    assert.equal(sentryEnvironment({ FLY_APP_NAME: 'canvas-sketch-vibe-staging' }), 'staging');
    assert.equal(sentryEnvironment({ FLY_APP_NAME: 'canvas-sketch-vibe' }), 'production');
  });

  it('is development when not on Fly', () => {
    assert.equal(sentryEnvironment({ NODE_ENV: 'production' }), 'development');
  });
});

describe('sentryRelease', () => {
  it('uses COMMIT_SHA and skips placeholders', () => {
    assert.equal(sentryRelease({ COMMIT_SHA: 'abc123' }), 'abc123');
    assert.equal(sentryRelease({ COMMIT_SHA: 'dev' }), undefined);
    assert.equal(sentryRelease({ COMMIT_SHA: 'unknown' }), undefined);
    assert.equal(sentryRelease({}), undefined);
  });
});

describe('sentryProbeEnabled', () => {
  const dsnAndToken = {
    SENTRY_DSN: 'https://public@o0.ingest.sentry.io/1',
    SENTRY_PROBE_TOKEN: 'secret'
  };

  it('is on only for the staging Fly app or an explicit staging env', () => {
    assert.equal(sentryProbeEnabled({ ...dsnAndToken, FLY_APP_NAME: 'canvas-sketch-vibe-staging' }), true);
    assert.equal(sentryProbeEnabled({ ...dsnAndToken, SENTRY_ENVIRONMENT: 'staging' }), true);
  });

  it('is off locally, on production, and on unknown Fly apps', () => {
    assert.equal(sentryProbeEnabled(dsnAndToken), false);
    assert.equal(sentryProbeEnabled({ ...dsnAndToken, FLY_APP_NAME: 'canvas-sketch-vibe' }), false);
    assert.equal(sentryProbeEnabled({ ...dsnAndToken, FLY_APP_NAME: 'canvas-sketch-vibe-preview' }), false);
    assert.equal(
      sentryProbeEnabled({
        ...dsnAndToken,
        FLY_APP_NAME: 'other-staging',
        SENTRY_ENVIRONMENT: 'staging'
      }),
      false
    );
    assert.equal(
      sentryProbeEnabled({
        SENTRY_DSN: 'https://public@o0.ingest.sentry.io/1',
        SENTRY_ENVIRONMENT: 'staging'
      }),
      false
    );
  });
});

describe('publicSentryConfig', () => {
  it('returns a null DSN when unset', () => {
    assert.deepEqual(publicSentryConfig({ COMMIT_SHA: 'abc' }), {
      dsn: null,
      environment: 'development',
      release: 'abc'
    });
  });
});
