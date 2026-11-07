import assert from 'node:assert/strict';
import * as Sentry from '@sentry/react';
import { afterEach, describe, it, vi } from 'vitest';
import { initBrowserSentry, SENTRY_CONFIG_FETCH_TIMEOUT_MS } from './sentry';

vi.mock('@sentry/react', () => ({
  init: vi.fn(),
  reactErrorHandler: () => () => {}
}));

const config = { dsn: 'https://public@o0.ingest.sentry.io/1', environment: 'staging', release: null };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.mocked(Sentry.init).mockReset();
});

describe('initBrowserSentry', () => {
  it('aborts /sentry-config after the timeout and still resolves false', async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init?: RequestInit) => {
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
          });
        });
      })
    );

    const pending = initBrowserSentry();
    await vi.advanceTimersByTimeAsync(SENTRY_CONFIG_FETCH_TIMEOUT_MS);
    assert.equal(await pending, false);
    assert.equal(vi.mocked(Sentry.init).mock.calls.length, 0);
  });

  it('swallows Sentry.init failures so hydration can proceed', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(config), { status: 200 }))
    );
    vi.mocked(Sentry.init).mockImplementation(() => {
      throw new Error('init failed');
    });
    assert.equal(await initBrowserSentry(), false);
  });
});
