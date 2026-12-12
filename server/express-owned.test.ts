import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { expressOwned } from './express-owned.js';

describe('expressOwned (Vite combined-server skip list)', () => {
  it.each([
    '/healthz',
    '/mcp',
    '/r',
    '/r/registry.json',
    '/r/roll-card.json',
    '/sentry-config',
    '/debug-sentry',
    '/hooks/sentry',
    '/s',
    '/s/abcdefghijklmnopqrstuv',
    '/s/abcdefghijklmnopqrstuv/image.png',
    '/o',
    '/o/calm-nursery',
    '/o/calm-nursery/image.png',
    '/go',
    '/go/pub_abc',
    '/api/sketches',
    '/sketches/assets/x.png'
  ])('skips %s', (path) => {
    assert.equal(expressOwned.test(path), true);
  });

  it.each([
    '/',
    '/sketches/foo',
    '/new',
    '/login',
    '/logout',
    '/logout-everywhere',
    '/auth/github',
    '/auth/github/callback',
    '/debug-sentry-nope',
    '/hooks/other'
  ])('lets Vite/React Router handle %s', (path) => {
    assert.equal(expressOwned.test(path), false);
  });
});
