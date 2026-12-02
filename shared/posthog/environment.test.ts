import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import {
  DEFAULT_POSTHOG_HOST,
  posthogEnvironment,
  posthogHost,
  posthogProjectToken,
  resolvePostHogClientConfig
} from './environment.js';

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

describe('posthogProjectToken / posthogHost', () => {
  it('prefers VITE_PUBLIC_POSTHOG_PROJECT_TOKEN over POSTHOG_API_KEY', () => {
    assert.equal(
      posthogProjectToken({
        VITE_PUBLIC_POSTHOG_PROJECT_TOKEN: 'phc_vite',
        POSTHOG_API_KEY: 'phc_fly'
      }),
      'phc_vite'
    );
  });

  it('falls back to POSTHOG_API_KEY when the Vite public token is unset', () => {
    assert.equal(posthogProjectToken({ POSTHOG_API_KEY: 'phc_fly' }), 'phc_fly');
    assert.equal(posthogProjectToken({}), '');
  });

  it('defaults the host to US Cloud when unset', () => {
    assert.equal(posthogHost({}), DEFAULT_POSTHOG_HOST);
    assert.equal(
      posthogHost({ VITE_PUBLIC_POSTHOG_HOST: 'https://eu.i.posthog.com' }),
      'https://eu.i.posthog.com'
    );
  });
});

describe('resolvePostHogClientConfig', () => {
  it('returns token, host, and environment when the Vite public token is set', () => {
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

  it('accepts POSTHOG_API_KEY and defaults the host', () => {
    assert.deepEqual(
      resolvePostHogClientConfig({ POSTHOG_API_KEY: 'phc_fly' }, { hostname: 'traingles.com' }),
      {
        ok: true,
        token: 'phc_fly',
        host: DEFAULT_POSTHOG_HOST,
        environment: 'production'
      }
    );
  });

  it('reports a missing token and still derives environment from hostname', () => {
    assert.deepEqual(resolvePostHogClientConfig({}, { hostname: 'traingles.com' }), {
      ok: false,
      missing: 'token',
      environment: 'production'
    });
  });
});
