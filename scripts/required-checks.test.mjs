import { describe, expect, it } from 'vitest';
import { classifyRequiredChecks } from './required-checks.mjs';

const gates = ['verify + build', 'branch flow', 'pr-guard', 'GitGuardian Security Checks'];

function passed(extra = []) {
  return [...gates.map((name) => ({ name, state: 'SUCCESS', bucket: 'pass' })), ...extra];
}

describe('required checks', () => {
  it('passes when the four gates succeeded and ignores every other check', () => {
    const result = classifyRequiredChecks(
      passed([
        { name: 'squash-merge labeled PR', state: 'IN_PROGRESS', bucket: 'pending' },
        { name: 'something else', state: 'SKIPPED', bucket: 'skipping' },
        { name: 'unrelated', state: 'NEUTRAL', bucket: 'skipping' },
        { name: 'also unrelated', state: 'FAILURE', bucket: 'fail' }
      ])
    );
    expect(result.status).toBe('pass');
  });

  it('treats skipped and neutral on a required gate as not passed', () => {
    const skipped = classifyRequiredChecks(
      passed().map((check) =>
        check.name === 'pr-guard' ? { ...check, state: 'SKIPPED', bucket: 'skipping' } : check
      )
    );
    expect(skipped.status).toBe('blocked');
    expect(skipped.detail).toContain('pr-guard is SKIPPED');

    const neutral = classifyRequiredChecks(
      passed().map((check) =>
        check.name === 'GitGuardian Security Checks' ? { ...check, state: 'NEUTRAL', bucket: 'pass' } : check
      )
    );
    expect(neutral.status).toBe('blocked');
    expect(neutral.detail).toContain('GitGuardian Security Checks is NEUTRAL');
  });

  it('waits while a required gate is still running or missing', () => {
    const running = classifyRequiredChecks(
      passed().map((check) =>
        check.name === 'verify + build' ? { ...check, state: 'IN_PROGRESS', bucket: 'pending' } : check
      )
    );
    expect(running.status).toBe('wait');
    expect(running.detail).toBe('verify + build');

    const missing = classifyRequiredChecks(passed().filter((check) => check.name !== 'branch flow'));
    expect(missing.status).toBe('wait');
    expect(missing.detail).toBe('branch flow');
  });

  it('blocks immediately when a required gate failed, even if another is still running', () => {
    const checks = passed().map((check) => {
      if (check.name === 'verify + build') return { ...check, state: 'FAILURE', bucket: 'fail' };
      if (check.name === 'pr-guard') return { ...check, state: 'QUEUED', bucket: 'pending' };
      return check;
    });
    const result = classifyRequiredChecks(checks);
    expect(result.status).toBe('blocked');
    expect(result.detail).toContain('verify + build is FAILURE');
  });
});
