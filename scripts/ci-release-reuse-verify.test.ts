import { describe, expect, it } from 'vitest';
import {
  decideReleaseCiReuse,
  isDevToMainReleasePr,
  findSuccessfulVerify as releaseFindSuccessfulVerify,
  VERIFY_CHECK_NAME
} from './ci-release-reuse-verify.js';
import { findSuccessfulVerify as deployFindSuccessfulVerify } from './deploy-reuse-verify.js';

function successRun(extra = {}) {
  return {
    name: VERIFY_CHECK_NAME,
    status: 'completed',
    conclusion: 'success',
    html_url: 'https://example.test/check/1',
    id: 1,
    ...extra
  };
}

describe('isDevToMainReleasePr', () => {
  it('is true only for base main and head dev', () => {
    expect(isDevToMainReleasePr('main', 'dev')).toBe(true);
    expect(isDevToMainReleasePr('dev', 'feature')).toBe(false);
    expect(isDevToMainReleasePr('main', 'feature')).toBe(false);
    expect(isDevToMainReleasePr('dev', 'dev')).toBe(false);
    expect(isDevToMainReleasePr('', 'dev')).toBe(false);
    expect(isDevToMainReleasePr(null, null)).toBe(false);
  });
});

describe('findSuccessfulVerify parity with deploy', () => {
  it('accepts and rejects the same check-run shapes as deploy-reuse-verify', () => {
    const cases = [
      [successRun()],
      [{ name: VERIFY_CHECK_NAME, status: 'completed', conclusion: 'failure' }],
      [{ name: VERIFY_CHECK_NAME, status: 'in_progress', conclusion: null }],
      [{ name: VERIFY_CHECK_NAME, status: 'completed', conclusion: '' }],
      [{ name: 'branch flow', status: 'completed', conclusion: 'success' }],
      []
    ];
    for (const checkRuns of cases) {
      expect(releaseFindSuccessfulVerify(checkRuns).ok).toBe(deployFindSuccessfulVerify(checkRuns).ok);
    }
  });
});

describe('decideReleaseCiReuse', () => {
  it('reuses when a release PR head SHA already has a green verify + build', () => {
    const result = decideReleaseCiReuse({
      baseRef: 'main',
      headRef: 'dev',
      checkRuns: [successRun()]
    });
    expect(result.reused).toBe(true);
    expect(result.reason).toMatch(/exact head SHA already has a green/);
  });

  it('does not reuse for a normal PR into dev even with a green check', () => {
    const result = decideReleaseCiReuse({
      baseRef: 'dev',
      headRef: 'cursor/feature',
      checkRuns: [successRun()]
    });
    expect(result.reused).toBe(false);
    expect(result.reason).toMatch(/not a dev → main release PR/);
  });

  it('does not reuse a release PR when verify + build failed or is still running', () => {
    expect(
      decideReleaseCiReuse({
        baseRef: 'main',
        headRef: 'dev',
        checkRuns: [{ name: VERIFY_CHECK_NAME, status: 'completed', conclusion: 'failure' }]
      }).reused
    ).toBe(false);

    expect(
      decideReleaseCiReuse({
        baseRef: 'main',
        headRef: 'dev',
        checkRuns: [{ name: VERIFY_CHECK_NAME, status: 'in_progress', conclusion: null }]
      }).reused
    ).toBe(false);
  });

  it('does not reuse when conclusion is empty even if status is completed', () => {
    const result = decideReleaseCiReuse({
      baseRef: 'main',
      headRef: 'dev',
      checkRuns: [{ name: VERIFY_CHECK_NAME, status: 'completed', conclusion: '' }]
    });
    expect(result.reused).toBe(false);
    expect(result.reason).toMatch(/running verify/);
  });

  it('does not reuse a differently named successful check on a release PR', () => {
    const result = decideReleaseCiReuse({
      baseRef: 'main',
      headRef: 'dev',
      checkRuns: [{ name: 'branch flow', status: 'completed', conclusion: 'success' }]
    });
    expect(result.reused).toBe(false);
  });
});
