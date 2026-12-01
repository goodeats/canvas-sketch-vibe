import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { posthogEnvironment, resolvePostHogClientConfig } from './environment.js';

describe('posthogEnvironment', () => {
  it('prefers an explicit PostHog environment over Fly app name and hostname', () => {
    assert.equal(
      posthogEnvironment(
        {
          VITE_PUBLIC_POSTHOG_ENVIRONMENT: 'staging',
          FLY_APP_NAME: 'canvas-sketch-vibe'
        },
        { hostname: 'traingles.com' }
      ),
      'staging'
    );
    assert.equal(
      posthogEnvironment(
        {
          POSTHOG_ENVIRONMENT: 'development',
          FLY_APP_NAME: 'canvas-sketch-vibe-staging'
        },
        { hostname: 'staging.traingles.com' }
      ),
      'development'
    );
  });

  it('maps Fly staging and production app names when no hostname is needed', () => {
    assert.equal(posthogEnvironment({ FLY_APP_NAME: 'canvas-sketch-vibe-staging' }), 'staging');
    assert.equal(posthogEnvironment({ FLY_APP_NAME: 'canvas-sketch-vibe' }), 'production');
  });

  it('falls back to public hostnames for the browser (shared Docker image)', () => {
    assert.equal(posthogEnvironment({}, { hostname: 'staging.traingles.com' }), 'staging');
    assert.equal(posthogEnvironment({}, { hostname: 'traingles.com' }), 'production');
    assert.equal(posthogEnvironment({}, { hostname: 'www.traingles.com' }), 'production');
    assert.equal(posthogEnvironment({}, { hostname: 'localhost' }), 'development');
    assert.equal(posthogEnvironment({}, { hostname: '127.0.0.1' }), 'development');
  });

  it('is development when not on Fly and hostname is unknown', () => {
    assert.equal(posthogEnvironment({ NODE_ENV: 'production' }), 'development');
    assert.equal(posthogEnvironment({}, { hostname: 'preview.example.com' }), 'development');
  });
});

describe('resolvePostHogClientConfig', () => {
  it('returns token, host, and environment when both public vars are set', () => {
    assert.deepEqual(
      resolvePostHogClientConfig(
        {
          VITE_PUBLIC_POSTHOG_PROJECT_TOKEN: 'phc_test',
          VITE_PUBLIC_POSTHOG_HOST: 'https://us.i.posthog.com',
          FLY_APP_NAME: 'canvas-sketch-vibe-staging'
        },
        { hostname: 'staging.traingles.com' }
      ),
      {
        ok: true,
        token: 'phc_test',
        host: 'https://us.i.posthog.com',
        environment: 'staging'
      }
    );
  });

  it('reports which public var is missing and still derives environment from hostname', () => {
    assert.deepEqual(resolvePostHogClientConfig({}, { hostname: 'traingles.com' }), {
      ok: false,
      missing: 'token',
      environment: 'production'
    });
    assert.deepEqual(
      resolvePostHogClientConfig(
        { VITE_PUBLIC_POSTHOG_PROJECT_TOKEN: 'phc_test' },
        { hostname: 'staging.traingles.com' }
      ),
      {
        ok: false,
        missing: 'host',
        environment: 'staging'
      }
    );
  });
});
