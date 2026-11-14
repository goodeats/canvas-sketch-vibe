import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import { isFontRequest, isHtmlNavigation, isShellAsset, shouldBypassServiceWorker } from './cache-policy.js';

const cases: Array<[string, string, boolean]> = [
  ['/api/rolls', 'GET', true],
  ['/api/rolls/abc.png', 'GET', true],
  ['/api', 'GET', true],
  ['/mcp', 'POST', true],
  ['/mcp/messages', 'GET', true],
  ['/auth/github', 'GET', true],
  ['/auth/github/callback', 'GET', true],
  ['/login', 'POST', true],
  ['/login', 'GET', true],
  ['/logout', 'POST', true],
  ['/healthz', 'GET', true],
  ['/rolls', 'POST', true],
  ['/rolls', 'GET', false],
  ['/rolls/abc', 'GET', false],
  ['/lab', 'GET', false],
  ['/offline.html', 'GET', false],
  ['/manifest.webmanifest', 'GET', false]
];

describe('service worker cache policy', () => {
  for (const [pathname, method, bypass] of cases) {
    it(`${method} ${pathname} ${bypass ? 'bypasses' : 'may be handled'}`, () => {
      assert.equal(shouldBypassServiceWorker(pathname, method), bypass);
    });
  }

  it('treats navigations as HTML and fonts as fonts', () => {
    assert.equal(isHtmlNavigation('navigate', null, 'GET'), true);
    assert.equal(isHtmlNavigation('cors', 'text/html', 'GET'), true);
    assert.equal(isHtmlNavigation('cors', 'application/json', 'GET'), false);
    assert.equal(isHtmlNavigation('navigate', null, 'POST'), false);
    assert.equal(isFontRequest('/assets/geist.woff2', ''), true);
    assert.equal(isFontRequest('/rolls', 'font'), true);
    assert.equal(isFontRequest('/rolls', ''), false);
    assert.equal(isShellAsset('/icons/icon-192.png'), true);
    assert.equal(isShellAsset('/rolls'), false);
  });

  it('keeps public/sw.js on the same bypass rules', () => {
    const source = readFileSync(new URL('../../public/sw.js', import.meta.url), 'utf8');
    const match = source.match(/function shouldBypass\(pathname, method\) \{[\s\S]*?\n\}/);
    assert.ok(match, 'sw.js shouldBypass was not found');
    const shouldBypass = new Function(`${match[0]}; return shouldBypass;`)() as (
      pathname: string,
      method: string
    ) => boolean;
    for (const [pathname, method, bypass] of cases) {
      assert.equal(shouldBypass(pathname, method), bypass, `${method} ${pathname}`);
    }
  });
});
