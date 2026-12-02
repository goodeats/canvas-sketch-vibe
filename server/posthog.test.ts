import assert from 'node:assert/strict';
import { getPostHogCookieName } from 'posthog-node';
import { afterEach, describe, it } from 'vitest';
import {
  captureServerEvent,
  distinctIdFromRequestCookie,
  hasServerPostHogClientForTests,
  resetServerPostHogForTests,
  setServerCaptureForTests
} from './posthog.js';

const envKeys = [
  'POSTHOG_API_KEY',
  'VITE_PUBLIC_POSTHOG_PROJECT_TOKEN',
  'VITE_PUBLIC_POSTHOG_HOST',
  'POSTHOG_ENVIRONMENT'
] as const;
const savedEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));

afterEach(() => {
  setServerCaptureForTests(undefined);
  resetServerPostHogForTests();
  for (const key of envKeys) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
});

describe('server PostHog helper', () => {
  it('no-ops capture when no project token is configured', () => {
    for (const key of envKeys) delete process.env[key];
    captureServerEvent({ distinctId: 'anon', event: 'order_logged', properties: { orders_delta: 1 } });
    assert.equal(hasServerPostHogClientForTests(), false);
  });

  it('reads distinct_id from the PostHog js cookie', () => {
    const token = 'phc_cookie_test';
    process.env.VITE_PUBLIC_POSTHOG_PROJECT_TOKEN = token;
    const header = `${getPostHogCookieName(token)}=${encodeURIComponent(JSON.stringify({ distinct_id: 'cookie-user' }))}`;
    assert.equal(distinctIdFromRequestCookie(header), 'cookie-user');
    assert.equal(distinctIdFromRequestCookie(undefined), undefined);
  });

  it('honors the test capture override', () => {
    const seen: string[] = [];
    setServerCaptureForTests((input) => {
      seen.push(input.event);
    });
    captureServerEvent({ distinctId: 'x', event: 'storefront_click_out' });
    assert.deepEqual(seen, ['storefront_click_out']);
  });
});
