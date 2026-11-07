import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { expressOwned } from './express-owned.js';

describe('expressOwned (Vite combined-server skip list)', () => {
  it.each([
    '/healthz',
    '/mcp',
    '/sentry-config',
    '/debug-sentry',
    '/api/sketches',
    '/login',
    '/logout',
    '/logout-everywhere',
    '/auth/github',
    '/sketches/assets/x.png'
  ])('skips %s', (path) => {
    assert.equal(expressOwned.test(path), true);
  });

  it.each(['/', '/sketches/foo', '/new', '/debug-sentry-nope'])('lets Vite handle %s', (path) => {
    assert.equal(expressOwned.test(path), false);
  });
});
