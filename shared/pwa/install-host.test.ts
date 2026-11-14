import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { isInstallableHost } from './install-host.js';

describe('installable hosts', () => {
  it('allows the public hosts and loopback only', () => {
    assert.equal(isInstallableHost('traingles.com'), true);
    assert.equal(isInstallableHost('staging.traingles.com'), true);
    assert.equal(isInstallableHost('localhost'), true);
    assert.equal(isInstallableHost('127.0.0.1'), true);
    assert.equal(isInstallableHost('canvas-sketch-vibe.fly.dev'), false);
    assert.equal(isInstallableHost('fly.dev'), false);
    assert.equal(isInstallableHost('example.com'), false);
  });
});
