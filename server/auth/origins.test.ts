import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import {
  canonicalAppOrigin,
  checkMutatingOrigin,
  PRODUCTION_ORIGIN,
  parseExactOrigin,
  readOriginConfig,
  STAGING_ORIGIN,
  sanitizeLoggedOrigin
} from './origins.js';
import { authPageHeaders } from './pages.js';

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

describe('sanitizeLoggedOrigin', () => {
  it('keeps scheme+host and strips path and query', () => {
    assert.equal(sanitizeLoggedOrigin(`${STAGING_ORIGIN}/login?next=/secret&token=abc`), STAGING_ORIGIN);
    assert.equal(sanitizeLoggedOrigin(PRODUCTION_ORIGIN), PRODUCTION_ORIGIN);
    assert.equal(sanitizeLoggedOrigin('null'), undefined);
    assert.equal(sanitizeLoggedOrigin('not a url token=abc'), undefined);
    assert.equal(sanitizeLoggedOrigin(undefined), undefined);
  });
});

describe('parseExactOrigin', () => {
  it('rejects null, lists, paths, and junk', () => {
    assert.equal(parseExactOrigin(PRODUCTION_ORIGIN), PRODUCTION_ORIGIN);
    assert.equal(parseExactOrigin('null'), undefined);
    assert.equal(parseExactOrigin(`${PRODUCTION_ORIGIN}, ${STAGING_ORIGIN}`), undefined);
    assert.equal(parseExactOrigin(`${PRODUCTION_ORIGIN} ${STAGING_ORIGIN}`), undefined);
    assert.equal(parseExactOrigin(`${PRODUCTION_ORIGIN}/login`), undefined);
    assert.equal(parseExactOrigin(`${PRODUCTION_ORIGIN}?next=/x`), undefined);
    assert.equal(parseExactOrigin('::::'), undefined);
  });
});

describe('checkMutatingOrigin', () => {
  const prod = readOriginConfig({ APP_ORIGIN: PRODUCTION_ORIGIN }, true);
  const staging = readOriginConfig({ APP_ORIGIN: STAGING_ORIGIN }, true);
  const local = readOriginConfig({}, false);

  it('trusts only this deploy’s canonical origin', () => {
    assert.equal(checkMutatingOrigin({ origin: PRODUCTION_ORIGIN }, prod).ok, true);
    const stagingOnProd = checkMutatingOrigin({ origin: STAGING_ORIGIN }, prod);
    assert.equal(stagingOnProd.ok, false);
    if (!stagingOnProd.ok) assert.equal(stagingOnProd.reason, 'origin_mismatch');

    assert.equal(checkMutatingOrigin({ origin: STAGING_ORIGIN }, staging).ok, true);
    const prodOnStaging = checkMutatingOrigin({ origin: PRODUCTION_ORIGIN }, staging);
    assert.equal(prodOnStaging.ok, false);
    if (!prodOnStaging.ok) assert.equal(prodOnStaging.reason, 'origin_mismatch');

    assert.equal(checkMutatingOrigin({ origin: 'http://127.0.0.1:4173' }, local).ok, true);
    assert.equal(checkMutatingOrigin({ origin: 'http://localhost:5173' }, local).ok, true);
    assert.equal(checkMutatingOrigin({ origin: PRODUCTION_ORIGIN }, local).ok, false);
    assert.equal(checkMutatingOrigin({ origin: STAGING_ORIGIN }, local).ok, false);

    const loopbackInProd = checkMutatingOrigin({ origin: 'http://127.0.0.1:5173' }, prod);
    assert.equal(loopbackInProd.ok, false);
    if (!loopbackInProd.ok) assert.equal(loopbackInProd.reason, 'origin_mismatch');
  });

  it('rejects Sec-Fetch-Site: cross-site', () => {
    const cross = checkMutatingOrigin({ origin: PRODUCTION_ORIGIN, secFetchSite: 'cross-site' }, prod);
    assert.equal(cross.ok, false);
    if (!cross.ok) assert.equal(cross.reason, 'cross_site');
  });

  it('rejects malformed, null, and multi-value Origin in production', () => {
    for (const origin of [
      'null',
      '::::',
      `${PRODUCTION_ORIGIN}, ${STAGING_ORIGIN}`,
      `${PRODUCTION_ORIGIN}/login`,
      `${PRODUCTION_ORIGIN}?next=/secret`
    ]) {
      const result = checkMutatingOrigin({ origin }, prod);
      assert.equal(result.ok, false, origin);
      if (!result.ok) assert.equal(result.reason, 'origin_invalid', origin);
    }
  });

  it('allows Origin: null when Sec-Fetch-Site is same-origin', () => {
    assert.equal(checkMutatingOrigin({ origin: 'null', secFetchSite: 'same-origin' }, prod).ok, true);
    assert.equal(checkMutatingOrigin({ secFetchSite: 'same-origin' }, prod).ok, true);
  });

  it('rejects Origin: null without Sec-Fetch-Site, and with cross-site or same-site', () => {
    const noFetchSite = checkMutatingOrigin({ origin: 'null' }, prod);
    assert.equal(noFetchSite.ok, false);
    if (!noFetchSite.ok) assert.equal(noFetchSite.reason, 'origin_invalid');

    const cross = checkMutatingOrigin({ origin: 'null', secFetchSite: 'cross-site' }, prod);
    assert.equal(cross.ok, false);
    if (!cross.ok) assert.equal(cross.reason, 'cross_site');

    const sameSite = checkMutatingOrigin({ origin: 'null', secFetchSite: 'same-site' }, prod);
    assert.equal(sameSite.ok, false);
    if (!sameSite.ok) assert.equal(sameSite.reason, 'origin_invalid');
  });

  it('falls back to Referer when Origin is missing, and does not fall back when Origin is invalid', () => {
    assert.equal(checkMutatingOrigin({ referer: `${PRODUCTION_ORIGIN}/login?next=/` }, prod).ok, true);
    const evil = checkMutatingOrigin({ referer: 'https://evil.example/login' }, prod);
    assert.equal(evil.ok, false);
    if (!evil.ok) assert.equal(evil.reason, 'origin_mismatch');

    const nullPlusReferer = checkMutatingOrigin(
      { origin: 'null', referer: `${PRODUCTION_ORIGIN}/login` },
      prod
    );
    assert.equal(nullPlusReferer.ok, false);
    if (!nullPlusReferer.ok) assert.equal(nullPlusReferer.reason, 'origin_invalid');
  });

  it('requires Origin or Referer in production and allows a missing origin locally', () => {
    const missingProd = checkMutatingOrigin({}, prod);
    assert.equal(missingProd.ok, false);
    if (!missingProd.ok) assert.equal(missingProd.reason, 'origin_missing');
    assert.equal(checkMutatingOrigin({}, local).ok, true);
  });
});

describe('authPageHeaders', () => {
  it('uses Referrer-Policy: same-origin so same-origin form POSTs keep a Referer', () => {
    assert.equal(authPageHeaders['Referrer-Policy'], 'same-origin');
  });
});
