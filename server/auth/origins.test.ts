import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import {
  canonicalAppOrigin,
  checkMutatingOrigin,
  PRODUCTION_ORIGIN,
  readOriginConfig,
  STAGING_ORIGIN
} from './origins.js';

describe('canonicalAppOrigin', () => {
  it('uses APP_ORIGIN and never invents an origin from a Host header', () => {
    assert.equal(
      canonicalAppOrigin(
        { APP_ORIGIN: 'https://staging.traingles.com', FLY_APP_NAME: 'canvas-sketch-vibe' },
        true
      ),
      STAGING_ORIGIN
    );
    assert.throws(() => canonicalAppOrigin({ APP_ORIGIN: 'not-an-origin' }, true), /absolute origin/);
  });

  it('maps Fly app names and local defaults', () => {
    assert.equal(canonicalAppOrigin({ FLY_APP_NAME: 'canvas-sketch-vibe-staging' }, true), STAGING_ORIGIN);
    assert.equal(canonicalAppOrigin({ FLY_APP_NAME: 'canvas-sketch-vibe' }, true), PRODUCTION_ORIGIN);
    assert.equal(canonicalAppOrigin({}, true), PRODUCTION_ORIGIN);
    assert.equal(canonicalAppOrigin({ PORT: '5173' }, false), 'http://localhost:5173');
  });
});

describe('checkMutatingOrigin', () => {
  const hosted = readOriginConfig({ APP_ORIGIN: STAGING_ORIGIN }, true);
  const local = readOriginConfig({}, false);

  it('allows hosted origins and local loopback, and rejects everything else', () => {
    assert.equal(checkMutatingOrigin({ origin: PRODUCTION_ORIGIN }, hosted).ok, true);
    assert.equal(checkMutatingOrigin({ origin: STAGING_ORIGIN }, hosted).ok, true);
    assert.equal(checkMutatingOrigin({ origin: 'http://127.0.0.1:4173' }, local).ok, true);
    assert.equal(checkMutatingOrigin({ origin: 'http://localhost:5173' }, local).ok, true);

    const evil = checkMutatingOrigin({ origin: 'https://evil.example' }, hosted);
    assert.equal(evil.ok, false);
    if (!evil.ok) assert.equal(evil.reason, 'origin_mismatch');

    const loopbackInProd = checkMutatingOrigin({ origin: 'http://127.0.0.1:5173' }, hosted);
    assert.equal(loopbackInProd.ok, false);
    if (!loopbackInProd.ok) assert.equal(loopbackInProd.reason, 'origin_mismatch');
  });

  it('rejects Sec-Fetch-Site: cross-site and Origin: null', () => {
    const cross = checkMutatingOrigin({ origin: STAGING_ORIGIN, secFetchSite: 'cross-site' }, hosted);
    assert.equal(cross.ok, false);
    if (!cross.ok) assert.equal(cross.reason, 'cross_site');

    const opaque = checkMutatingOrigin({ origin: 'null' }, hosted);
    assert.equal(opaque.ok, false);
    if (!opaque.ok) assert.equal(opaque.reason, 'origin_mismatch');
  });

  it('falls back to Referer when Origin is missing', () => {
    assert.equal(checkMutatingOrigin({ referer: `${STAGING_ORIGIN}/login?next=/` }, hosted).ok, true);
    const evil = checkMutatingOrigin({ referer: 'https://evil.example/login' }, hosted);
    assert.equal(evil.ok, false);
    if (!evil.ok) assert.equal(evil.reason, 'origin_mismatch');
  });

  it('requires Origin or Referer in production and allows a missing origin locally', () => {
    const missingProd = checkMutatingOrigin({}, hosted);
    assert.equal(missingProd.ok, false);
    if (!missingProd.ok) assert.equal(missingProd.reason, 'origin_missing');
    assert.equal(checkMutatingOrigin({}, local).ok, true);
  });
});
