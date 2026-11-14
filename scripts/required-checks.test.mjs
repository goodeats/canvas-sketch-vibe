import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { checksFromRest, classifyRequiredChecks } from './required-checks.mjs';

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

function restRuns(overrides = {}) {
  return {
    check_runs: gates.map((name) => ({
      name,
      status: 'completed',
      conclusion: 'success',
      ...overrides[name]
    }))
  };
}

describe('checks from REST', () => {
  it('passes when the four check runs succeeded and ignores other runs', () => {
    const payload = restRuns();
    payload.check_runs.push({ name: 'squash-merge labeled PR', status: 'in_progress', conclusion: null });
    const result = classifyRequiredChecks(checksFromRest(payload, { statuses: [] }));
    expect(result.status).toBe('pass');
  });

  it('waits on an unfinished check run and blocks a skipped or neutral one', () => {
    const running = classifyRequiredChecks(
      checksFromRest(restRuns({ 'verify + build': { status: 'in_progress', conclusion: null } }), {
        statuses: []
      })
    );
    expect(running.status).toBe('wait');
    expect(running.detail).toBe('verify + build');

    const skipped = classifyRequiredChecks(
      checksFromRest(restRuns({ 'pr-guard': { status: 'completed', conclusion: 'skipped' } }), {
        statuses: []
      })
    );
    expect(skipped.status).toBe('blocked');
    expect(skipped.detail).toContain('pr-guard is SKIPPED');

    const neutral = classifyRequiredChecks(
      checksFromRest(restRuns({ 'GitGuardian Security Checks': { conclusion: 'neutral' } }), { statuses: [] })
    );
    expect(neutral.status).toBe('blocked');
    expect(neutral.detail).toContain('GitGuardian Security Checks is NEUTRAL');
  });

  it('uses a commit status only when no check run has that name', () => {
    const runs = restRuns();
    runs.check_runs = runs.check_runs.filter((run) => run.name !== 'GitGuardian Security Checks');
    const fromStatus = classifyRequiredChecks(
      checksFromRest(runs, { statuses: [{ context: 'GitGuardian Security Checks', state: 'success' }] })
    );
    expect(fromStatus.status).toBe('pass');

    const checkWins = classifyRequiredChecks(
      checksFromRest(restRuns({ 'pr-guard': { conclusion: 'failure' } }), {
        statuses: [{ context: 'pr-guard', state: 'success' }]
      })
    );
    expect(checkWins.status).toBe('blocked');
    expect(checkWins.detail).toContain('pr-guard is FAILURE');
  });

  it('treats a finished stale check as blocked', () => {
    const result = classifyRequiredChecks(
      checksFromRest(restRuns({ 'branch flow': { conclusion: 'stale' } }), { statuses: [] })
    );
    expect(result.status).toBe('blocked');
    expect(result.detail).toContain('branch flow is STALE_CHECK');
  });

  it('classifies REST files from the CLI', () => {
    const dir = mkdtempSync(join(tmpdir(), 'required-checks-'));
    try {
      const runs = join(dir, 'runs.json');
      const status = join(dir, 'status.json');
      writeFileSync(runs, JSON.stringify(restRuns()));
      writeFileSync(status, JSON.stringify({ statuses: [] }));
      const script = fileURLToPath(new URL('./required-checks.mjs', import.meta.url));
      const out = execFileSync(process.execPath, [script, '--check-runs', runs, '--status', status], {
        encoding: 'utf8'
      });
      expect(out).toBe('pass\n');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
