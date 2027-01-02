import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { MISSING_POSTHOG_TOKEN_MESSAGE, resolveBrowserPostHogBoot } from './client-boot.js';
import { resolvePostHogClientConfig } from './environment.js';

describe('resolveBrowserPostHogBoot', () => {
  it('skips init with a warning message when the project token is missing', () => {
    const config = resolvePostHogClientConfig({}, { hostname: 'localhost' });
    assert.equal(config.ok, false);
    assert.deepEqual(resolveBrowserPostHogBoot(config), {
      init: false,
      reason: 'missing-token',
      message: MISSING_POSTHOG_TOKEN_MESSAGE,
      environment: 'development'
    });
  });

  it('boots init when a project token is present', () => {
    const config = resolvePostHogClientConfig(
      {
        VITE_PUBLIC_POSTHOG_PROJECT_TOKEN: 'phc_present',
        VITE_PUBLIC_POSTHOG_HOST: 'https://eu.i.posthog.com'
      },
      { hostname: 'traingles.com' }
    );
    assert.deepEqual(resolveBrowserPostHogBoot(config), {
      init: true,
      token: 'phc_present',
      host: 'https://eu.i.posthog.com',
      environment: 'production'
    });
  });
});
